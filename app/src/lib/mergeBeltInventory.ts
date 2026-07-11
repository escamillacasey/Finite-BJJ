import type { GameData, Position, Transition, Submission, Technique } from '../types'
import {
  parseBeltInventory,
  looksLikeBeltInventory,
  type BeltTechnique,
  type BeltInventoryParseResult,
} from './beltInventory'

export interface BeltMergeReport {
  parse: BeltInventoryParseResult
  updatedPositions: number
  addedTransitions: number
  addedSubmissions: number
  techniqueCount: number
}

function avg(nums: number[]): number {
  if (!nums.length) return 0
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10
}

function upsertTransition(
  transitions: Transition[],
  keys: Set<string>,
  from: string,
  to: string,
  name: string,
  source: string,
): boolean {
  const key = `${from}|${to}|${name}`
  if (keys.has(key)) return false
  keys.add(key)
  transitions.push({
    id: `${from}-${to}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80),
    name,
    from,
    to,
    successRate: null,
    fromRole: null,
    source,
  })
  return true
}

function upsertSubmission(
  submissions: Submission[],
  keys: Set<string>,
  from: string,
  name: string,
  source: string,
): boolean {
  const key = `${from}|${name}`
  if (keys.has(key)) return false
  keys.add(key)
  submissions.push({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60),
    name,
    category: 'Personal inventory',
    from,
    fromPositions: [from],
    successRate: null,
    isTerminal: true,
    source,
  })
  return true
}

function toTechnique(t: BeltTechnique): Technique {
  return {
    id: t.id,
    name: t.name,
    family: t.family,
    familyBelt: t.familyBelt,
    belt: t.belt,
    proficiency: t.proficiency,
    confidence: t.confidence,
    kind: t.kind,
    from: t.from,
    to: t.to,
    isTerminal: t.isTerminal,
    source: t.source,
  }
}

function applyPositionRatings(
  positions: Position[],
  techniques: BeltTechnique[],
  familyRatings: BeltInventoryParseResult['familyRatings'],
): number {
  const byId = new Map(positions.map((p) => [p.id, p]))
  const scores = new Map<string, number[]>()

  const push = (id: string, score: number) => {
    if (!byId.has(id)) return
    if (!scores.has(id)) scores.set(id, [])
    scores.get(id)!.push(score)
  }

  for (const t of techniques) {
    for (const id of [...t.from, ...t.to]) {
      if (id === 'game-over') continue
      push(id, t.proficiency)
    }
  }

  for (const f of familyRatings) {
    const fam = f.family.toLowerCase()
    if (/takedown/.test(fam)) {
      push('standing-position', f.proficiency)
      push('clinch', f.proficiency)
    } else if (/pass/.test(fam)) {
      push('side-control', f.proficiency)
      push('headquarters-position', f.proficiency)
      push('open-guard', Math.max(1, f.proficiency - 1))
    } else if (/sweep/.test(fam)) {
      push('closed-guard', f.proficiency)
      push('half-guard', f.proficiency)
      push('butterfly-guard', f.proficiency)
      push('deep-half-guard', f.proficiency)
    } else if (/submission/.test(fam)) {
      push('back-control', f.proficiency)
      push('mount', f.proficiency)
    }
  }

  let updated = 0
  for (const [id, vals] of scores) {
    const pos = byId.get(id)!
    const next = Math.max(pos.proficiency, Math.round(avg(vals)))
    const conf = Math.max(pos.confidence, Math.round(avg(vals)))
    const inventoryLines = techniques
      .filter((t) => t.from.includes(id) || t.to.includes(id))
      .map((t) => `${t.name} (${t.belt})`)
    const block = inventoryLines.length
      ? `[Belt inventory]\n${inventoryLines.join('\n')}`
      : ''
    const notes =
      block && !pos.notes.includes('[Belt inventory]')
        ? pos.notes
          ? `${pos.notes}\n\n${block}`
          : block
        : pos.notes

    if (next !== pos.proficiency || conf !== pos.confidence || notes !== pos.notes) {
      pos.proficiency = next
      pos.confidence = conf
      pos.notes = notes
      if (!pos.source.includes('personal-belt-inventory')) {
        pos.source = `${pos.source}+personal-belt-inventory`
      }
      updated++
    }
  }

  return updated
}

export function mergeBeltInventoryIntoGame(
  data: GameData,
  text: string,
  source = 'personal-belt-inventory',
): { data: GameData; report: BeltMergeReport } {
  const parse = parseBeltInventory(text, source)
  const positions = data.positions.map((p) => ({ ...p }))
  const transitions = [...data.transitions]
  const submissions = [...data.submissions]
  const tKeys = new Set(transitions.map((t) => `${t.from}|${t.to}|${t.name}`))
  const sKeys = new Set(submissions.map((s) => `${s.from}|${s.name}`))

  let addedTransitions = 0
  let addedSubmissions = 0

  for (const tech of parse.techniques) {
    if (tech.isTerminal || tech.kind === 'submission') {
      for (const from of tech.from) {
        if (upsertSubmission(submissions, sKeys, from, tech.name, source)) addedSubmissions++
      }
      for (const from of tech.from) {
        for (const to of tech.to) {
          if (to === 'game-over') continue
          if (upsertTransition(transitions, tKeys, from, to, tech.name, source)) addedTransitions++
        }
      }
    } else {
      for (const from of tech.from) {
        for (const to of tech.to) {
          if (upsertTransition(transitions, tKeys, from, to, tech.name, source)) addedTransitions++
        }
      }
    }
  }

  const updatedPositions = applyPositionRatings(positions, parse.techniques, parse.familyRatings)

  const existing = data.techniques ?? []
  const byTechId = new Map(existing.map((t) => [t.id, t]))
  for (const t of parse.techniques) byTechId.set(t.id, toTechnique(t))

  const next: GameData = {
    ...data,
    positions,
    transitions,
    submissions,
    techniques: [...byTechId.values()].sort(
      (a, b) => a.family.localeCompare(b.family) || a.name.localeCompare(b.name),
    ),
    meta: {
      ...data.meta,
      positionCount: positions.length,
      transitionCount: transitions.length,
      submissionCount: submissions.length,
      sources: data.meta.sources.some((s) => s.name === source)
        ? data.meta.sources
        : [...data.meta.sources, { name: source, role: 'Personal belt-rated technique inventory' }],
    },
  }

  return {
    data: next,
    report: {
      parse,
      updatedPositions,
      addedTransitions,
      addedSubmissions,
      techniqueCount: parse.techniques.length,
    },
  }
}

export { looksLikeBeltInventory, parseBeltInventory }

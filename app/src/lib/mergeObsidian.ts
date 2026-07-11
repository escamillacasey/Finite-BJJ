import type { GameData, Position, Transition, Submission } from '../types'
import {
  enrichFromNotes,
  parseVaultFiles,
  resolvePositionId,
  buildPositionIndex,
  slugify,
  type IngestResult,
  type ObsidianEnrichment,
} from './obsidian'

export interface MergeReport {
  ingest: IngestResult
  updatedPositions: number
  addedTransitions: number
  addedSubmissions: number
  sourceLabel: string
}

function aspectFromPath(path: string, title: string): Position['aspect'] {
  const p = `${path} ${title}`.toLowerCase()
  if (/bottom|guard|turtle|sweep/.test(p) && !/pass|mount|side control|back control/.test(p)) return 'bottom'
  if (/top|mount|side|pass|back control|knee on/.test(p)) return 'top'
  return 'neutral'
}

function categoryFromPath(path: string, title: string): string {
  const p = `${path} ${title}`.toLowerCase()
  if (/submission|choke|armbar|triangle|kimura|hook|lock/.test(p)) return 'submission'
  if (/guard/.test(p)) return 'guard'
  if (/mount/.test(p)) return 'mount'
  if (/side|north.?south|kesa|knee.on/.test(p)) return 'side'
  if (/back|crucifix/.test(p)) return 'back'
  if (/stand|clinch/.test(p)) return 'standing'
  if (/leg|ashi|honey|sankaku|50/.test(p)) return 'legs'
  return 'other'
}

export function mergeObsidianIntoGame(
  data: GameData,
  files: { path: string; content: string }[],
  sourceLabel = 'obsidian-vault',
): { data: GameData; report: MergeReport } {
  const notes = parseVaultFiles(files)
  const ingest = enrichFromNotes(notes, data.positions)
  const index = buildPositionIndex(data.positions)

  const positions = data.positions.map((p) => ({ ...p }))
  const byId = new Map(positions.map((p) => [p.id, p]))
  let updatedPositions = 0
  let addedTransitions = 0
  let addedSubmissions = 0

  const transitions = [...data.transitions]
  const transitionKeys = new Set(transitions.map((t) => `${t.from}|${t.to}|${t.name}`))
  const submissions = [...data.submissions]
  const submissionKeys = new Set(submissions.map((s) => `${s.from}|${s.name}`))

  const applyEnrichment = (e: ObsidianEnrichment) => {
    let pos = byId.get(e.positionId)
    if (!pos) return

    const noteBlock = e.notes
      ? `[Obsidian: ${e.title}]\n${e.notes}`
      : `[Obsidian: ${e.title}]`
    const mergedNotes = pos.notes?.includes('[Obsidian:')
      ? `${pos.notes}\n\n${noteBlock}`
      : pos.notes
        ? `${pos.notes}\n\n${noteBlock}`
        : noteBlock

    pos = {
      ...pos,
      notes: mergedNotes.slice(0, 4000),
      focus: e.focus || pos.focus,
      proficiency: e.proficiency ?? pos.proficiency,
      confidence: e.confidence ?? pos.confidence,
      source: pos.source.includes(sourceLabel) ? pos.source : `${pos.source}+${sourceLabel}`,
    }
    byId.set(pos.id, pos)
    updatedPositions++

    for (const tr of e.transitions) {
      const toId = resolvePositionId(tr.toTitle, index)
      if (!toId || toId === pos.id) continue
      const name = tr.name.slice(0, 120)
      const key = `${pos.id}|${toId}|${name}`
      if (transitionKeys.has(key)) continue
      transitionKeys.add(key)
      transitions.push({
        id: `${slugify(name)}-${pos.id}-${toId}`.slice(0, 80),
        name,
        from: pos.id,
        to: toId,
        successRate: null,
        fromRole: null,
        source: sourceLabel,
      })
      addedTransitions++
    }

    for (const subName of e.submissions) {
      const key = `${pos.id}|${subName}`
      if (submissionKeys.has(key)) continue
      submissionKeys.add(key)
      submissions.push({
        id: slugify(subName).slice(0, 60),
        name: subName,
        category: 'From notes',
        type: undefined,
        from: pos.id,
        fromPositions: [pos.id],
        successRate: null,
        isTerminal: true,
        source: sourceLabel,
      })
      addedSubmissions++
    }
  }

  for (const e of ingest.enrichments) applyEnrichment(e)

  // Create stub positions for frequently linked unmatched titles that look like positions
  for (const title of ingest.unmatched) {
    if (!/guard|mount|control|turtle|clinch|pass|ashi|sankaku|half|side|back|standing/i.test(title)) continue
    const id = slugify(title)
    if (byId.has(id)) continue
    if (id.length < 4) continue
    const stub: Position = {
      id,
      name: title,
      aspect: aspectFromPath(title, title),
      category: categoryFromPath(title, title),
      intent: 'neutral',
      proficiency: 1,
      confidence: 1,
      notes: `[Obsidian stub] Mentioned in vault as [[${title}]]. Needs flows mapped.`,
      focus: `Define entries and exits for ${title}`,
      source: sourceLabel,
    }
    byId.set(id, stub)
    index.set(slugify(title), id)
    updatedPositions++
  }

  const nextPositions = [...byId.values()]
  const next: GameData = {
    ...data,
    positions: nextPositions,
    transitions,
    submissions,
    meta: {
      ...data.meta,
      positionCount: nextPositions.length,
      transitionCount: transitions.length,
      submissionCount: submissions.length,
      sources: data.meta.sources.some((s) => s.name === sourceLabel)
        ? data.meta.sources
        : [
            ...data.meta.sources,
            { name: sourceLabel, role: 'Obsidian notebook enrichment' },
          ],
    },
  }

  return {
    data: next,
    report: {
      ingest,
      updatedPositions,
      addedTransitions,
      addedSubmissions,
      sourceLabel,
    },
  }
}

export type { IngestResult, Transition, Submission }

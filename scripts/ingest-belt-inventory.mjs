#!/usr/bin/env node
/**
 * Ingest a Casey-style belt-rated technique inventory into game-automata.json
 *
 * Usage:
 *   node scripts/ingest-belt-inventory.mjs notes/personal/belt-rated-game.md
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const input = process.argv[2] || 'notes/personal/belt-rated-game.md'
const path = input.startsWith('/') ? input : join(root, input)
const text = readFileSync(path, 'utf8')

// Bundle TS helpers via esbuild output path; fall back to inline dynamic build
const { parseBeltInventory } = await import(pathToFileURL(join(root, 'scripts/lib/belt-inventory.mjs')).href)

const dataPath = join(root, 'data/game-automata.json')
const data = JSON.parse(readFileSync(dataPath, 'utf8'))
const parse = parseBeltInventory(text, 'personal-belt-inventory')

const positions = data.positions.map((p) => ({ ...p }))
const byId = new Map(positions.map((p) => [p.id, p]))
const transitions = [...data.transitions]
const submissions = [...data.submissions]
const tKeys = new Set(transitions.map((t) => `${t.from}|${t.to}|${t.name}`))
const sKeys = new Set(submissions.map((s) => `${s.from}|${s.name}`))

let addedT = 0
let addedS = 0

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
}

for (const tech of parse.techniques) {
  if (tech.isTerminal || tech.kind === 'submission') {
    for (const from of tech.from) {
      const key = `${from}|${tech.name}`
      if (sKeys.has(key)) continue
      sKeys.add(key)
      submissions.push({
        id: slug(tech.name),
        name: tech.name,
        category: 'Personal inventory',
        from,
        fromPositions: [from],
        successRate: null,
        isTerminal: true,
        source: 'personal-belt-inventory',
      })
      addedS++
    }
    for (const from of tech.from) {
      for (const to of tech.to) {
        if (to === 'game-over') continue
        const key = `${from}|${to}|${tech.name}`
        if (tKeys.has(key)) continue
        tKeys.add(key)
        transitions.push({
          id: slug(`${tech.name}-${from}-${to}`),
          name: tech.name,
          from,
          to,
          successRate: null,
          fromRole: null,
          source: 'personal-belt-inventory',
        })
        addedT++
      }
    }
  } else {
    for (const from of tech.from) {
      for (const to of tech.to) {
        const key = `${from}|${to}|${tech.name}`
        if (tKeys.has(key)) continue
        tKeys.add(key)
        transitions.push({
          id: slug(`${tech.name}-${from}-${to}`),
          name: tech.name,
          from,
          to,
          successRate: null,
          fromRole: null,
          source: 'personal-belt-inventory',
        })
        addedT++
      }
    }
  }
}

// Position proficiency from techniques
const scores = new Map()
const push = (id, score) => {
  if (!byId.has(id) || id === 'game-over') return
  if (!scores.has(id)) scores.set(id, [])
  scores.get(id).push(score)
}
for (const t of parse.techniques) {
  for (const id of [...t.from, ...t.to]) push(id, t.proficiency)
}
for (const f of parse.familyRatings) {
  const fam = f.family.toLowerCase()
  if (/takedown/.test(fam)) {
    push('standing-position', f.proficiency)
    push('clinch', f.proficiency)
  } else if (/pass/.test(fam)) {
    push('side-control', f.proficiency)
    push('headquarters-position', f.proficiency)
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
  const pos = byId.get(id)
  const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
  const next = Math.max(pos.proficiency, avg)
  const conf = Math.max(pos.confidence, avg)
  const lines = parse.techniques
    .filter((t) => t.from.includes(id) || t.to.includes(id))
    .map((t) => `${t.name} (${t.belt})`)
  const block = lines.length ? `[Belt inventory]\n${lines.join('\n')}` : ''
  if (!pos.notes.includes('[Belt inventory]') && block) {
    pos.notes = pos.notes ? `${pos.notes}\n\n${block}` : block
  }
  pos.proficiency = next
  pos.confidence = conf
  if (!pos.source.includes('personal-belt-inventory')) {
    pos.source = `${pos.source}+personal-belt-inventory`
  }
  updated++
}

data.positions = [...byId.values()]
data.transitions = transitions
data.submissions = submissions
data.techniques = parse.techniques.sort((a, b) => a.family.localeCompare(b.family) || a.name.localeCompare(b.name))
data.meta.positionCount = data.positions.length
data.meta.transitionCount = transitions.length
data.meta.submissionCount = submissions.length
if (!data.meta.sources.some((s) => s.name === 'personal-belt-inventory')) {
  data.meta.sources.push({
    name: 'personal-belt-inventory',
    role: 'Casey belt-rated technique inventory (takedowns/passes/sweeps/submissions)',
  })
}

writeFileSync(dataPath, JSON.stringify(data, null, 2))
writeFileSync(join(root, 'app/public/game-automata.json'), JSON.stringify(data, null, 2))

const report = {
  input: path,
  techniqueCount: parse.techniques.length,
  familyRatings: parse.familyRatings,
  updatedPositions: updated,
  addedTransitions: addedT,
  addedSubmissions: addedS,
  unmatched: parse.unmatched,
  topTechniques: parse.techniques
    .slice()
    .sort((a, b) => b.proficiency - a.proficiency)
    .slice(0, 10)
    .map((t) => `${t.name} (${t.belt})`),
}
writeFileSync(join(root, 'data/belt-inventory-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))

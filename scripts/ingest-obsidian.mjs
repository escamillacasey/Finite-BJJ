#!/usr/bin/env node
/**
 * Ingest an Obsidian vault folder into data/game-automata.json
 *
 * Usage:
 *   node scripts/ingest-obsidian.mjs notes/obsidian
 *   node scripts/ingest-obsidian.mjs /path/to/vault --label personal-obsidian
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const vaultArg = process.argv[2]
const labelIdx = process.argv.indexOf('--label')
const sourceLabel = labelIdx >= 0 ? process.argv[labelIdx + 1] : 'obsidian-vault'

if (!vaultArg) {
  console.error('Usage: node scripts/ingest-obsidian.mjs <vault-path> [--label name]')
  process.exit(1)
}

const vaultPath = vaultArg.startsWith('/') ? vaultArg : join(root, vaultArg)
if (!existsSync(vaultPath)) {
  console.error(`Vault path not found: ${vaultPath}`)
  console.error('Copy or symlink your Obsidian vault into notes/obsidian/ then re-run.')
  process.exit(1)
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    if (name === '.obsidian' || name === '.git' || name === 'node_modules') continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, files)
    else if (name.toLowerCase().endsWith('.md')) files.push(full)
  }
  return files
}

const mdFiles = walk(vaultPath).map((full) => ({
  path: relative(vaultPath, full),
  content: readFileSync(full, 'utf8'),
}))

console.log(`Found ${mdFiles.length} markdown files in ${vaultPath}`)

// Dynamic import of TS-compiled logic via a small duplicated merge in plain JS
// Keep ingest self-contained for Node without a TS build step.
const { parseVaultFiles, enrichFromNotes, buildPositionIndex, resolvePositionId, slugify } =
  await import(pathToFileURL(join(root, 'scripts/lib/obsidian-ingest.mjs')).href)

const dataPath = join(root, 'data/game-automata.json')
const data = JSON.parse(readFileSync(dataPath, 'utf8'))
const notes = parseVaultFiles(mdFiles)
const ingest = enrichFromNotes(notes, data.positions)
const index = buildPositionIndex(data.positions)

const byId = new Map(data.positions.map((p) => [p.id, { ...p }]))
const transitions = [...data.transitions]
const tKeys = new Set(transitions.map((t) => `${t.from}|${t.to}|${t.name}`))
const submissions = [...data.submissions]
const sKeys = new Set(submissions.map((s) => `${s.from}|${s.name}`))

let updated = 0
let addedT = 0
let addedS = 0

for (const e of ingest.enrichments) {
  const pos = byId.get(e.positionId)
  if (!pos) continue
  const block = e.notes ? `[Obsidian: ${e.title}]\n${e.notes}` : `[Obsidian: ${e.title}]`
  pos.notes = pos.notes ? `${pos.notes}\n\n${block}` : block
  if (e.focus) pos.focus = e.focus
  if (e.proficiency) pos.proficiency = e.proficiency
  if (e.confidence) pos.confidence = e.confidence
  if (!pos.source.includes(sourceLabel)) pos.source = `${pos.source}+${sourceLabel}`
  updated++

  for (const tr of e.transitions) {
    const toId = resolvePositionId(tr.toTitle, index)
    if (!toId || toId === pos.id) continue
    const name = tr.name.slice(0, 120)
    const key = `${pos.id}|${toId}|${name}`
    if (tKeys.has(key)) continue
    tKeys.add(key)
    transitions.push({
      id: `${slugify(name)}-${pos.id}-${toId}`.slice(0, 80),
      name,
      from: pos.id,
      to: toId,
      successRate: null,
      fromRole: null,
      source: sourceLabel,
    })
    addedT++
  }

  for (const subName of e.submissions) {
    const key = `${pos.id}|${subName}`
    if (sKeys.has(key)) continue
    sKeys.add(key)
    submissions.push({
      id: slugify(subName).slice(0, 60),
      name: subName,
      category: 'From notes',
      from: pos.id,
      fromPositions: [pos.id],
      successRate: null,
      isTerminal: true,
      source: sourceLabel,
    })
    addedS++
  }
}

const positions = [...byId.values()]
data.positions = positions
data.transitions = transitions
data.submissions = submissions
data.meta.positionCount = positions.length
data.meta.transitionCount = transitions.length
data.meta.submissionCount = submissions.length
if (!data.meta.sources.some((s) => s.name === sourceLabel)) {
  data.meta.sources.push({
    name: sourceLabel,
    role: 'Obsidian notebook enrichment',
  })
}

writeFileSync(dataPath, JSON.stringify(data, null, 2))
mkdirSync(join(root, 'app/public'), { recursive: true })
writeFileSync(join(root, 'app/public/game-automata.json'), JSON.stringify(data, null, 2))

const report = {
  vault: vaultPath,
  sourceLabel,
  noteCount: ingest.stats.noteCount,
  matchedPositions: ingest.stats.matchedPositions,
  updatedPositions: updated,
  addedTransitions: addedT,
  addedSubmissions: addedS,
  unmatchedSample: ingest.unmatched.slice(0, 25),
}
writeFileSync(join(root, 'data/obsidian-ingest-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
console.log('Updated data/game-automata.json and app/public/game-automata.json')

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const data = JSON.parse(readFileSync(join(root, 'data/game-automata.json'), 'utf8'))

function buildAdjacency(transitions, submissions) {
  const out = new Map()
  const add = (from, to, label, kind) => {
    if (!out.has(from)) out.set(from, [])
    out.get(from).push({ to, label, kind })
  }
  for (const t of transitions) add(t.from, t.to, t.name, 'transition')
  for (const s of submissions) add(s.from, 'game-over', s.name, 'submission')
  return out
}

function shortestPath(from, to, adjacency, maxDepth = 5) {
  if (from === to) return [{ positionId: from }]
  const queue = [{ id: from, path: [{ positionId: from }] }]
  const seen = new Set([from])
  while (queue.length) {
    const cur = queue.shift()
    if (cur.path.length > maxDepth) continue
    for (const edge of adjacency.get(cur.id) ?? []) {
      if (seen.has(edge.to)) continue
      const nextPath = [...cur.path, { positionId: edge.to, via: edge.label, kind: edge.kind }]
      if (edge.to === to) return nextPath
      seen.add(edge.to)
      queue.push({ id: edge.to, path: nextPath })
    }
  }
  return null
}

/** Mirrors app/src/lib/session.ts duration capping */
function buildSessionMinutes(duration) {
  const blocks = []
  let remaining = duration
  const push = (minutes) => {
    if (remaining <= 0) return
    const m = Math.min(minutes, remaining)
    if (m <= 0) return
    blocks.push(m)
    remaining -= m
  }
  push(duration >= 90 ? 12 : 10)
  const techCount = duration >= 90 ? 3 : 2
  for (let i = 0; i < techCount; i++) push(duration >= 120 ? 18 : 20)
  const planCount = duration >= 120 ? 3 : 2
  for (let i = 0; i < planCount; i++) push(15)
  push(duration >= 120 ? 30 : duration >= 90 ? 25 : Math.max(15, remaining - 5))
  if (remaining > 0) push(Math.min(5, remaining))
  return { total: blocks.reduce((a, b) => a + b, 0), blocks, remaining }
}

const assert = (cond, msg) => {
  if (!cond) {
    console.error('FAIL:', msg)
    process.exitCode = 1
  } else {
    console.log('ok:', msg)
  }
}

const aGame = (data.techniques ?? []).filter((t) => t.belt === 'black' || t.proficiency >= 5)
assert(aGame.length >= 3, `black-belt A-game techniques present (${aGame.length})`)
assert(
  aGame.some((t) => /front headlock/i.test(t.name)),
  'includes front headlock',
)
assert(
  aGame.some((t) => /hip switch/i.test(t.name)),
  'includes hip switch from half',
)
assert(
  aGame.some((t) => /north south/i.test(t.name)),
  'includes north south',
)

const adjacency = buildAdjacency(data.transitions, data.submissions)
assert(
  shortestPath('half-guard', 'side-control', adjacency, 4)?.length >= 2,
  'path exists half-guard → side-control',
)
assert(
  shortestPath('standing-position', 'front-headlock', adjacency, 4)?.length >= 2,
  'path exists standing → front-headlock',
)
assert(
  shortestPath('side-control', 'north-south', adjacency, 4)?.length >= 2,
  'path exists side-control → north-south',
)

for (const d of [60, 90, 120]) {
  const { total, remaining } = buildSessionMinutes(d)
  assert(total === d, `${d}m session fills exactly (got ${total}, leftover ${remaining})`)
  assert(remaining === 0, `${d}m session has no leftover minutes`)
}

if (!process.exitCode) console.log('\nAll chain/session smoke checks passed.')

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const data = JSON.parse(readFileSync(join(root, 'data/game-automata.json'), 'utf8'))

const TERMINAL = new Set(['game-over'])
const out = new Map()
const inn = new Map()

function bump(map, key) {
  map.set(key, (map.get(key) || 0) + 1)
}

for (const t of data.transitions) {
  bump(out, t.from)
  bump(inn, t.to)
}
for (const s of data.submissions) {
  bump(out, s.from)
}

const islands = data.positions.filter((p) => {
  if (TERMINAL.has(p.id)) return false
  const o = out.get(p.id) || 0
  const i = inn.get(p.id) || 0
  return o === 0 || i === 0
})

const strengths = data.positions.filter((p) => p.proficiency >= 4)
const noted = data.positions.filter((p) => p.notes && p.notes.length > 20)

const assert = (cond, msg) => {
  if (!cond) {
    console.error('FAIL:', msg)
    process.exitCode = 1
  } else {
    console.log('ok:', msg)
  }
}

assert(data.positions.length >= 40, `enough positions (${data.positions.length})`)
assert(data.transitions.length >= 100, `enough transitions (${data.transitions.length})`)
assert(data.submissions.length >= 20, `enough submissions (${data.submissions.length})`)
assert(islands.length >= 1, `detects islands (${islands.length})`)
assert(strengths.length >= 1, `has strong personal notes (${strengths.length})`)
assert(noted.length >= 5, `has training notes (${noted.length})`)
assert(
  data.meta.sources.some((s) => /bjjgraph/i.test(s.name)),
  'credits bjjgraph source',
)

if (!process.exitCode) console.log('\nAll analysis smoke checks passed.')

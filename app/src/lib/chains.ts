import type { Position, Submission, Technique, Transition } from '../types'

export interface ChainStep {
  positionId: string
  via?: string
  kind?: 'transition' | 'submission' | 'technique'
}

export interface GameChain {
  id: string
  title: string
  rationale: string
  score: number
  techniqueIds: string[]
  positionIds: string[]
  steps: ChainStep[]
  drills: string[]
}

const A_GAME_BELTS = new Set(['black'])

function shortestPath(
  from: string,
  to: string,
  adjacency: Map<string, { to: string; label: string; kind: 'transition' | 'submission' }[]>,
  maxDepth = 5,
): ChainStep[] | null {
  if (from === to) return [{ positionId: from }]

  const queue: { id: string; path: ChainStep[] }[] = [{ id: from, path: [{ positionId: from }] }]
  const seen = new Set<string>([from])

  while (queue.length) {
    const cur = queue.shift()!
    if (cur.path.length > maxDepth) continue
    for (const edge of adjacency.get(cur.id) ?? []) {
      if (seen.has(edge.to)) continue
      const nextPath = [
        ...cur.path,
        { positionId: edge.to, via: edge.label, kind: edge.kind },
      ]
      if (edge.to === to) return nextPath
      seen.add(edge.to)
      queue.push({ id: edge.to, path: nextPath })
    }
  }
  return null
}

function buildAdjacency(transitions: Transition[], submissions: Submission[]) {
  const out = new Map<string, { to: string; label: string; kind: 'transition' | 'submission' }[]>()
  const add = (from: string, to: string, label: string, kind: 'transition' | 'submission') => {
    if (!out.has(from)) out.set(from, [])
    out.get(from)!.push({ to, label, kind })
  }
  for (const t of transitions) add(t.from, t.to, t.name, 'transition')
  for (const s of submissions) add(s.from, 'game-over', s.name, 'submission')
  return out
}

function techniqueHubs(tech: Technique): string[] {
  const hubs = [...tech.from, ...tech.to.filter((id) => id !== 'game-over')]
  return [...new Set(hubs)]
}

/**
 * Discover coherent A-game chains from belt-rated black techniques and
 * high-proficiency positions, then stitch them through the automata graph.
 */
export function discoverAGameChains(
  positions: Position[],
  transitions: Transition[],
  submissions: Submission[],
  techniques: Technique[] = [],
): GameChain[] {
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))
  const adjacency = buildAdjacency(transitions, submissions)
  const aGameTechs = techniques
    .filter((t) => A_GAME_BELTS.has(t.belt) || t.proficiency >= 5)
    .sort((a, b) => b.proficiency - a.proficiency)

  const chains: GameChain[] = []
  const seenKeys = new Set<string>()

  // Direct technique chains: from → technique → to (and finish if terminal)
  for (const tech of aGameTechs) {
    for (const from of tech.from) {
      if (!byId[from] && from !== 'game-over') continue
      const targets = tech.isTerminal ? ['game-over'] : tech.to.filter((t) => t !== from)
      for (const to of targets.length ? targets : tech.to) {
        const key = `tech:${tech.id}:${from}:${to}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)

        const steps: ChainStep[] = [
          { positionId: from },
          {
            positionId: to,
            via: tech.name,
            kind: tech.isTerminal ? 'submission' : 'technique',
          },
        ]
        const positionIds = steps.map((s) => s.positionId).filter((id) => id !== 'game-over')
        chains.push({
          id: key,
          title: `${byId[from]?.name ?? from} → ${tech.name}${to === 'game-over' ? ' (finish)' : ` → ${byId[to]?.name ?? to}`}`,
          rationale: `${tech.name} is rated ${tech.belt}-belt in your inventory — treat it as an A-game spine, not a one-off move.`,
          score: 100 + tech.proficiency * 10,
          techniqueIds: [tech.id],
          positionIds,
          steps,
          drills: [
            `Positional rounds that must hit ${tech.name}`,
            `Start in ${byId[from]?.name ?? from}; only count reps that land ${tech.name}`,
            tech.isTerminal
              ? `Finish hunting: isolate the grips that set up ${tech.name}`
              : `After ${tech.name}, settle in ${byId[to]?.name ?? to} before resetting`,
          ],
        })
      }
    }
  }

  // Multi-technique spines: connect pairs of A-game hubs through the graph
  for (let i = 0; i < aGameTechs.length; i++) {
    for (let j = 0; j < aGameTechs.length; j++) {
      if (i === j) continue
      const a = aGameTechs[i]
      const b = aGameTechs[j]
      const aEnds = a.isTerminal ? a.from : a.to.filter((id) => id !== 'game-over')
      const bStarts = b.from
      for (const startHub of aEnds) {
        for (const endHub of bStarts) {
          if (!byId[startHub] || !byId[endHub]) continue
          const bridge = shortestPath(startHub, endHub, adjacency, 4)
          if (!bridge || bridge.length < 2) continue
          const key = `spine:${a.id}->${b.id}:${startHub}->${endHub}`
          if (seenKeys.has(key)) continue
          seenKeys.add(key)

          const openSteps: ChainStep[] = a.from[0]
            ? [{ positionId: a.from[0] }, { positionId: startHub, via: a.name, kind: 'technique' }]
            : [{ positionId: startHub }]
          // Drop duplicate first bridge node if already present
          const bridgeTail =
            openSteps[openSteps.length - 1]?.positionId === bridge[0]?.positionId
              ? bridge.slice(1)
              : bridge
          const finishSteps: ChainStep[] = b.isTerminal
            ? [{ positionId: 'game-over', via: b.name, kind: 'submission' }]
            : b.to[0]
              ? [{ positionId: b.to[0], via: b.name, kind: 'technique' }]
              : []

          const steps = [...openSteps, ...bridgeTail, ...finishSteps]
          const positionIds = [...new Set(steps.map((s) => s.positionId).filter((id) => id !== 'game-over'))]
          const hopCount = steps.length - 1
          chains.push({
            id: key,
            title: `${a.name} → ${b.name}`,
            rationale: `Stitch two A-game pieces (${a.name} + ${b.name}) into one automaton path so rolling stays on your spine.`,
            score: 80 + a.proficiency * 5 + b.proficiency * 5 - hopCount * 3,
            techniqueIds: [a.id, b.id],
            positionIds,
            steps,
            drills: [
              `Flow drill: ${a.name} into the bridge, then ${b.name}`,
              `Specific sparring: score only if both A-game techniques appear`,
              `If the bridge stalls, isolate the weak hop and drill it alone`,
            ],
          })
        }
      }
    }
  }

  // Fallback: high-proficiency position hubs when inventory is thin
  if (chains.length < 3) {
    const hubs = positions
      .filter((p) => p.proficiency >= 4 && p.id !== 'game-over')
      .sort((a, b) => b.proficiency - a.proficiency)
      .slice(0, 5)

    for (let i = 0; i < hubs.length; i++) {
      for (let j = i + 1; j < hubs.length; j++) {
        const path = shortestPath(hubs[i].id, hubs[j].id, adjacency, 4)
        if (!path || path.length < 2) continue
        const key = `hub:${hubs[i].id}->${hubs[j].id}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)
        chains.push({
          id: key,
          title: `${hubs[i].name} → ${hubs[j].name}`,
          rationale: 'Connect high-proficiency hubs so strong positions feed each other.',
          score: 40 + hubs[i].proficiency * 4 + hubs[j].proficiency * 4 - path.length,
          techniqueIds: [],
          positionIds: path.map((s) => s.positionId).filter((id) => id !== 'game-over'),
          steps: path,
          drills: [
            `Start in ${hubs[i].name}; destination is ${hubs[j].name}`,
            'Reset if you leave the highlighted path for more than one exchange',
          ],
        })
      }
    }
  }

  return chains
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, 12)
}

export function chainEdgeKeys(chain: GameChain | null | undefined): Set<string> {
  const keys = new Set<string>()
  if (!chain) return keys
  for (let i = 1; i < chain.steps.length; i++) {
    const from = chain.steps[i - 1].positionId
    const to = chain.steps[i].positionId
    if (from && to && to !== 'game-over') keys.add(`${from}->${to}`)
    if (from && to === 'game-over') keys.add(`${from}->game-over`)
  }
  return keys
}

export function aGameTechniqueIds(techniques: Technique[]): string[] {
  return techniques.filter((t) => A_GAME_BELTS.has(t.belt) || t.proficiency >= 5).map((t) => t.id)
}

export function summarizeChainPath(chain: GameChain, positions: Position[]): string {
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))
  return chain.steps
    .map((step, idx) => {
      const name = step.positionId === 'game-over' ? 'Finish' : (byId[step.positionId]?.name ?? step.positionId)
      if (idx === 0) return name
      return step.via ? `${step.via} → ${name}` : `→ ${name}`
    })
    .join(' · ')
}

/** Expose hubs helper for tests / session planner */
export function techniquePositionCoverage(techniques: Technique[]): string[] {
  return [...new Set(techniques.flatMap(techniqueHubs))]
}

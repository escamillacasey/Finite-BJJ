import type {
  AnalysisResult,
  GameData,
  Position,
  PositionMetrics,
  Submission,
  TrainingItem,
  Transition,
} from '../types'

const TERMINAL_SINKS = new Set(['game-over'])

export function buildAdjacency(
  transitions: Transition[],
  submissions: Submission[],
) {
  const out = new Map<string, { to: string; label: string; kind: 'transition' | 'submission' }[]>()
  const inn = new Map<string, { from: string; label: string; kind: 'transition' | 'submission' }[]>()

  const addOut = (from: string, to: string, label: string, kind: 'transition' | 'submission') => {
    if (!out.has(from)) out.set(from, [])
    out.get(from)!.push({ to, label, kind })
  }
  const addIn = (from: string, to: string, label: string, kind: 'transition' | 'submission') => {
    if (!inn.has(to)) inn.set(to, [])
    inn.get(to)!.push({ from, label, kind })
  }

  for (const t of transitions) {
    addOut(t.from, t.to, t.name, 'transition')
    addIn(t.from, t.to, t.name, 'transition')
  }
  for (const s of submissions) {
    // Submissions are accepting/terminal edges from a control state
    addOut(s.from, 'game-over', s.name, 'submission')
    if (TERMINAL_SINKS.has('game-over')) {
      addIn(s.from, 'game-over', s.name, 'submission')
    }
  }

  return { out, inn }
}

export function analyzeGame(
  positions: Position[],
  transitions: Transition[],
  submissions: Submission[],
): AnalysisResult {
  const { out, inn } = buildAdjacency(transitions, submissions)
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))

  const metrics: Record<string, PositionMetrics> = {}

  for (const p of positions) {
    const outs = out.get(p.id) ?? []
    const ins = inn.get(p.id) ?? []
    const submissionOuts = outs.filter((e) => e.kind === 'submission').length
    const outDegree = outs.length
    const inDegree = ins.length
    const connectivity = inDegree + outDegree

    const isTerminal = TERMINAL_SINKS.has(p.id)
    let islandReason: string | null = null
    if (!isTerminal) {
      if (inDegree === 0 && outDegree === 0) {
        islandReason = 'No flows in or out — disconnected from the game graph'
      } else if (inDegree === 0) {
        islandReason = 'No reliable entries — cannot intentionally reach this state'
      } else if (outDegree === 0) {
        islandReason = 'No exits — dead-end with no transitions or finishes'
      }
    }
    const isIsland = islandReason !== null

    // Strength: proficiency × connectivity, boosted by submission options
    const strengthScore =
      p.proficiency * 1.4 +
      p.confidence * 1.1 +
      Math.min(connectivity, 12) * 0.55 +
      submissionOuts * 0.8

    // Hole: important/reachable positions that are weak or poorly connected
    const importance = Math.min(inDegree, 8) * 0.7 + (p.category === 'guard' || p.category === 'mount' || p.category === 'side' || p.category === 'back' ? 2 : 0)
    const weakness = (5 - p.proficiency) * 1.5 + (5 - p.confidence) * 1.2
    const sparseExitPenalty = outDegree <= 1 && !isTerminal ? 2.5 : 0
    const holeScore = isIsland
      ? 10 + weakness
      : weakness * 0.9 + sparseExitPenalty + (importance > 3 && p.proficiency <= 2 ? 3 : 0)

    const isStrong = !isIsland && strengthScore >= 12 && p.proficiency >= 3 && connectivity >= 4
    const isHole = !isStrong && (isIsland || holeScore >= 8 || (p.proficiency <= 2 && connectivity <= 3))

    metrics[p.id] = {
      id: p.id,
      inDegree,
      outDegree,
      submissionOuts,
      connectivity,
      strengthScore: round1(strengthScore),
      holeScore: round1(holeScore),
      isIsland,
      islandReason,
      isStrong,
      isHole,
    }
  }

  const islands = Object.values(metrics)
    .filter((m) => m.isIsland)
    .sort((a, b) => b.holeScore - a.holeScore)

  const holes = Object.values(metrics)
    .filter((m) => m.isHole && !m.isIsland)
    .sort((a, b) => b.holeScore - a.holeScore)

  const strengths = Object.values(metrics)
    .filter((m) => m.isStrong)
    .sort((a, b) => b.strengthScore - a.strengthScore)

  const trainingPlan = buildTrainingPlan(byId, metrics, transitions, submissions, strengths, holes, islands)

  const avgProficiency =
    positions.reduce((s, p) => s + p.proficiency, 0) / Math.max(positions.length, 1)

  const connected = positions.filter((p) => {
    const m = metrics[p.id]
    return m.inDegree + m.outDegree > 0
  }).length

  return {
    metrics,
    islands,
    holes,
    strengths,
    trainingPlan,
    summary: {
      positionCount: positions.length,
      transitionCount: transitions.length,
      submissionCount: submissions.length,
      islandCount: islands.length,
      holeCount: holes.length,
      strengthCount: strengths.length,
      avgProficiency: round1(avgProficiency),
      coverageRatio: round1(connected / Math.max(positions.length, 1)),
    },
  }
}

function buildTrainingPlan(
  byId: Record<string, Position>,
  metrics: Record<string, PositionMetrics>,
  transitions: Transition[],
  submissions: Submission[],
  strengths: PositionMetrics[],
  holes: PositionMetrics[],
  islands: PositionMetrics[],
): TrainingItem[] {
  const items: TrainingItem[] = []
  let priority = 1

  for (const island of islands.slice(0, 4)) {
    const pos = byId[island.id]
    if (!pos) continue
    const nearbyStrength = strengths[0]
    items.push({
      id: `island-${island.id}`,
      priority: priority++,
      kind: 'connect-island',
      title: `Connect island: ${pos.name}`,
      rationale:
        island.islandReason ??
        `${pos.name} sits outside your flowing game. Build at least one entry and one exit.`,
      positionIds: nearbyStrength ? [island.id, nearbyStrength.id] : [island.id],
      suggestedDrills: [
        pos.focus || `Drill one intentional entry into ${pos.name}`,
        `From ${pos.name}, practice one escape or progression to a known position`,
        nearbyStrength
          ? `Link ${pos.name} toward your strength at ${byId[nearbyStrength.id]?.name}`
          : `Map neighbors of ${pos.name} on the state diagram`,
      ],
    })
  }

  for (const hole of holes.slice(0, 5)) {
    const pos = byId[hole.id]
    if (!pos) continue
    const outs = transitions.filter((t) => t.from === hole.id).slice(0, 3)
    const finishes = submissions.filter((s) => s.from === hole.id || s.fromPositions.includes(hole.id)).slice(0, 2)
    items.push({
      id: `hole-${hole.id}`,
      priority: priority++,
      kind: 'patch-hole',
      title: `Patch hole: ${pos.name}`,
      rationale: `${pos.name} is reachable but underdeveloped (proficiency ${pos.proficiency}/5, ${hole.outDegree} outs). Weak states adjacent to traffic become competition liabilities.`,
      positionIds: [hole.id, ...outs.map((o) => o.to)].slice(0, 4),
      suggestedDrills: [
        pos.focus || `Positional sparring starting in ${pos.name}`,
        outs[0] ? `Rep ${outs[0].name} until it is automatic` : `Add one high-percentage exit from ${pos.name}`,
        finishes[0] ? `Finish chain: ${finishes[0].name}` : `Identify a submission or sweep threat from ${pos.name}`,
      ],
    })
  }

  for (const strong of strengths.slice(0, 4)) {
    const pos = byId[strong.id]
    if (!pos) continue
    const extensions = transitions
      .filter((t) => t.from === strong.id)
      .filter((t) => {
        const m = metrics[t.to]
        return m && (m.isHole || m.strengthScore < strong.strengthScore - 2)
      })
      .slice(0, 3)

    items.push({
      id: `strength-${strong.id}`,
      priority: priority++,
      kind: 'leverage-strength',
      title: `Leverage strength: ${pos.name}`,
      rationale: `${pos.name} is a high-connectivity, high-proficiency hub. Expand chains outward so opponents cannot strand you off your A-game.`,
      positionIds: [strong.id, ...extensions.map((e) => e.to)],
      suggestedDrills: [
        pos.notes ? `Keep polishing: ${pos.notes.split('.')[0]}.` : `Specific sparring from ${pos.name}`,
        extensions[0]
          ? `Extend via ${extensions[0].name} into ${byId[extensions[0].to]?.name ?? extensions[0].to}`
          : `Catalog your top 3 attacks from ${pos.name}`,
        `Flow roll: start in ${pos.name}, never stall more than 5 seconds`,
      ],
    })
  }

  // Chain extension: connect two strengths through a weak bridge if possible
  if (strengths.length >= 2) {
    const a = strengths[0]
    const b = strengths[1]
    const bridge = transitions.find(
      (t) =>
        t.from === a.id &&
        metrics[t.to] &&
        !metrics[t.to].isStrong &&
        transitions.some((t2) => t2.from === t.to && t2.to === b.id),
    )
    if (bridge) {
      items.push({
        id: `chain-${a.id}-${b.id}`,
        priority: priority++,
        kind: 'chain-extension',
        title: `Chain ${byId[a.id]?.name} → ${byId[bridge.to]?.name} → ${byId[b.id]?.name}`,
        rationale:
          'Connecting strong hubs through a deliberate bridge prevents “island hopping” and creates a coherent gameplan automaton.',
        positionIds: [a.id, bridge.to, b.id],
        suggestedDrills: [
          `Drill the bridge technique: ${bridge.name}`,
          'Positional rounds that must visit all three states',
          'Review the state diagram path and remove stalls',
        ],
      })
    }
  }

  return items.sort((a, b) => a.priority - b.priority)
}

function round1(n: number) {
  return Math.round(n * 10) / 10
}

export function filterGraph(
  data: GameData,
  opts: {
    aspect?: string
    category?: string
    query?: string
    onlyIssues?: boolean
    metrics?: Record<string, PositionMetrics>
  },
) {
  const q = opts.query?.trim().toLowerCase() ?? ''
  let positions = data.positions.filter((p) => {
    if (opts.aspect && opts.aspect !== 'all' && p.aspect !== opts.aspect) return false
    if (opts.category && opts.category !== 'all' && p.category !== opts.category) return false
    if (q && !p.name.toLowerCase().includes(q) && !p.notes.toLowerCase().includes(q)) return false
    if (opts.onlyIssues && opts.metrics) {
      const m = opts.metrics[p.id]
      if (!m || (!m.isIsland && !m.isHole)) return false
    }
    return true
  })

  const ids = new Set(positions.map((p) => p.id))
  // Keep neighbors so filtered views still show context edges
  if (opts.onlyIssues) {
    const neighbor = new Set(ids)
    for (const t of data.transitions) {
      if (ids.has(t.from)) neighbor.add(t.to)
      if (ids.has(t.to)) neighbor.add(t.from)
    }
    positions = data.positions.filter((p) => neighbor.has(p.id))
  }

  const keep = new Set(positions.map((p) => p.id))
  const transitions = data.transitions.filter((t) => keep.has(t.from) && keep.has(t.to))
  const submissions = data.submissions.filter(
    (s) => keep.has(s.from) || s.fromPositions.some((f) => keep.has(f)),
  )

  return { positions, transitions, submissions }
}

export const ASPECT_COLORS: Record<string, string> = {
  top: '#3d8b6e',
  bottom: '#c47a3a',
  neutral: '#6b7c93',
}

export const STATUS_COLORS = {
  island: '#c45c5c',
  hole: '#d4a017',
  strong: '#3d8b6e',
  normal: '#8a9bb0',
}

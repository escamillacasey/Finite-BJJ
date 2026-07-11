import type { AnalysisResult, Position, Technique, TrainingItem } from '../types'
import type { GameChain } from './chains'
import { summarizeChainPath } from './chains'

export type SessionBlockKind = 'warmup' | 'technique' | 'positional' | 'live' | 'cooldown'

export interface SessionBlock {
  id: string
  kind: SessionBlockKind
  minutes: number
  title: string
  detail: string
  positionIds: string[]
  sourceIds: string[]
}

export interface TrainingSession {
  id: string
  title: string
  durationMinutes: number
  focus: string
  blocks: SessionBlock[]
  positionIds: string[]
  exportNotes: string[]
}

const KIND_MINUTES: Record<SessionBlockKind, number> = {
  warmup: 10,
  technique: 20,
  positional: 15,
  live: 20,
  cooldown: 5,
}

function pickPlanItems(plan: TrainingItem[], limit: number): TrainingItem[] {
  const preferred = plan.filter((p) => p.kind === 'patch-hole' || p.kind === 'connect-island')
  const rest = plan.filter((p) => !preferred.includes(p))
  return [...preferred, ...rest].slice(0, limit)
}

/**
 * Build a mat session from A-game chains + automata training plan.
 * Duration targets 60 / 90 / 120 minutes.
 */
export function buildTrainingSession(
  durationMinutes: 60 | 90 | 120,
  analysis: AnalysisResult,
  chains: GameChain[],
  positions: Position[],
  techniques: Technique[] = [],
): TrainingSession {
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))
  const aGame = techniques.filter((t) => t.belt === 'black' || t.proficiency >= 5)
  const topChains = chains.slice(0, durationMinutes >= 90 ? 3 : 2)
  const planItems = pickPlanItems(analysis.trainingPlan, durationMinutes >= 120 ? 3 : 2)

  const blocks: SessionBlock[] = []
  let remaining = durationMinutes

  const push = (block: Omit<SessionBlock, 'id'> & { id?: string }) => {
    if (remaining <= 0) return
    const minutes = Math.min(block.minutes, remaining)
    if (minutes <= 0) return
    blocks.push({
      ...block,
      id: block.id ?? `${block.kind}-${blocks.length + 1}`,
      minutes,
    })
    remaining -= minutes
  }

  push({
    kind: 'warmup',
    minutes: durationMinutes >= 90 ? 12 : KIND_MINUTES.warmup,
    title: 'Movement + grip warm-up',
    detail: aGame.length
      ? `Shadow the grips for ${aGame.map((t) => t.name).slice(0, 3).join(', ')}`
      : 'Hip escapes, technical stand-ups, and light pummeling',
    positionIds: [],
    sourceIds: [],
  })

  for (const chain of topChains) {
    push({
      kind: 'technique',
      minutes: durationMinutes >= 120 ? 18 : KIND_MINUTES.technique,
      title: `A-game chain: ${chain.title}`,
      detail: summarizeChainPath(chain, positions),
      positionIds: chain.positionIds,
      sourceIds: [chain.id, ...chain.techniqueIds],
    })
  }

  for (const item of planItems) {
    const names = item.positionIds.map((id) => byId[id]?.name ?? id).join(' → ')
    push({
      kind: 'positional',
      minutes: KIND_MINUTES.positional,
      title: item.title,
      detail: `${item.rationale} Focus positions: ${names}. Drill: ${item.suggestedDrills[0] ?? 'positional sparring'}`,
      positionIds: item.positionIds,
      sourceIds: [item.id],
    })
  }

  const liveMinutes =
    durationMinutes >= 120 ? 30 : durationMinutes >= 90 ? 25 : Math.max(15, remaining - 5)
  push({
    kind: 'live',
    minutes: liveMinutes,
    title: 'Live rounds on the spine',
    detail: topChains[0]
      ? `Start rounds near ${byId[topChains[0].positionIds[0]]?.name ?? 'your A-game'}; reset if you abandon the chain for a full exchange.`
      : 'Open rolling with a positional constraint from the training plan.',
    positionIds: topChains[0]?.positionIds.slice(0, 3) ?? planItems[0]?.positionIds.slice(0, 3) ?? [],
    sourceIds: topChains[0] ? [topChains[0].id] : [],
  })

  if (remaining > 0) {
    push({
      kind: 'cooldown',
      minutes: Math.min(KIND_MINUTES.cooldown, remaining),
      title: 'Notes + cool-down',
      detail: 'Write one win, one hole, and one drill for next session into Obsidian.',
      positionIds: [],
      sourceIds: [],
    })
  }

  const focusParts = [
    aGame[0] ? `A-game: ${aGame.map((t) => t.name).slice(0, 3).join(', ')}` : null,
    analysis.holes[0] ? `Patch: ${byId[analysis.holes[0].id]?.name}` : null,
    analysis.islands[0] ? `Connect: ${byId[analysis.islands[0].id]?.name}` : null,
  ].filter(Boolean)

  const positionIds = [...new Set(blocks.flatMap((b) => b.positionIds))]

  return {
    id: `session-${durationMinutes}`,
    title: `${durationMinutes}-minute Finite BJJ session`,
    durationMinutes,
    focus: focusParts.join(' · ') || 'Connectivity-first training',
    blocks,
    positionIds,
    exportNotes: [
      'Constraint: stay on highlighted chains when possible',
      'Score the session by whether A-game techniques appeared under pressure',
      'Log holes that still feel disconnected after positional rounds',
    ],
  }
}

import { useMemo, useState } from 'react'
import type { AnalysisResult, Position, SessionDuration, Technique } from '../types'
import type { GameChain } from '../lib/chains'
import { buildTrainingSession } from '../lib/session'
import { useAppStore } from '../store'

interface Props {
  analysis: AnalysisResult
  chains: GameChain[]
  positions: Position[]
  techniques: Technique[]
}

const DURATIONS: SessionDuration[] = [60, 90, 120]

export function SessionPlanner({ analysis, chains, positions, techniques }: Props) {
  const [duration, setDuration] = useState<SessionDuration>(90)
  const select = useAppStore((s) => s.select)
  const setHighlightChain = useAppStore((s) => s.setHighlightChain)
  const setHighlightPlan = useAppStore((s) => s.setHighlightPlan)
  const setSessionHighlight = useAppStore((s) => s.setSessionHighlight)
  const sessionHighlightId = useAppStore((s) => s.sessionHighlightId)

  const session = useMemo(
    () => buildTrainingSession(duration, analysis, chains, positions, techniques),
    [duration, analysis, chains, positions, techniques],
  )

  return (
    <aside className="panel session-panel">
      <header className="panel-head">
        <h2>Session planner</h2>
        <p>Local mat plan from A-game chains + automata holes — no cloud required.</p>
      </header>

      <div className="duration-row">
        {DURATIONS.map((d) => (
          <button
            key={d}
            type="button"
            className={`duration-chip ${duration === d ? 'active' : ''}`}
            onClick={() => setDuration(d)}
          >
            {d}m
          </button>
        ))}
      </div>

      <p className="session-focus">{session.focus}</p>

      <ol className="session-blocks">
        {session.blocks.map((block) => {
          const active = sessionHighlightId === block.id
          return (
            <li key={block.id}>
              <button
                type="button"
                className={`session-block ${block.kind} ${active ? 'active' : ''}`}
                onClick={() => {
                  setHighlightPlan(null)
                  setHighlightChain(null)
                  setSessionHighlight(active ? null : block.id)
                  if (block.positionIds[0]) select(block.positionIds[0])
                  const chainId = block.sourceIds.find((id) => id.startsWith('tech:') || id.startsWith('spine:') || id.startsWith('hub:'))
                  if (chainId && !active) setHighlightChain(chainId)
                  const planId = block.sourceIds.find(
                    (id) =>
                      id.startsWith('island-') ||
                      id.startsWith('hole-') ||
                      id.startsWith('strength-') ||
                      id.startsWith('chain-'),
                  )
                  if (planId && !active) setHighlightPlan(planId)
                }}
              >
                <div className="session-block-top">
                  <span className="session-mins">{block.minutes}m</span>
                  <span className="session-kind">{block.kind}</span>
                </div>
                <strong>{block.title}</strong>
                <p>{block.detail}</p>
              </button>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

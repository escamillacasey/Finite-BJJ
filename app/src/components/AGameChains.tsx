import { useMemo, useState } from 'react'
import type { Position } from '../types'
import type { GameChain } from '../lib/chains'
import { summarizeChainPath } from '../lib/chains'
import { useAppStore } from '../store'

interface Props {
  chains: GameChain[]
  positions: Position[]
}

export function AGameChains({ chains, positions }: Props) {
  const select = useAppStore((s) => s.select)
  const highlightChainId = useAppStore((s) => s.highlightChainId)
  const setHighlightChain = useAppStore((s) => s.setHighlightChain)
  const setHighlightPlan = useAppStore((s) => s.setHighlightPlan)
  const [expanded, setExpanded] = useState(true)

  const aGameCount = useMemo(
    () => new Set(chains.flatMap((c) => c.techniqueIds)).size,
    [chains],
  )

  if (!chains.length) {
    return (
      <aside className="panel chain-panel">
        <header className="panel-head">
          <h2>A-game chains</h2>
          <p>Import a belt-rated inventory (black = A-game) to discover coherent spines.</p>
        </header>
      </aside>
    )
  }

  return (
    <aside className="panel chain-panel">
      <header className="panel-head">
        <div className="panel-head-row">
          <h2>A-game chains</h2>
          <button type="button" className="ghost compact" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
        <p>
          {chains.length} paths from {aGameCount || 'your'} black-belt techniques — click to highlight
          on the diagram.
        </p>
      </header>

      {expanded && (
        <ul className="plan-list">
          {chains.map((chain) => {
            const active = highlightChainId === chain.id
            return (
              <li key={chain.id} className={active ? 'active' : ''}>
                <button
                  type="button"
                  className="plan-card"
                  onClick={() => {
                    setHighlightPlan(null)
                    setHighlightChain(active ? null : chain.id)
                    if (chain.positionIds[0]) select(chain.positionIds[0])
                  }}
                >
                  <div className="plan-top">
                    <span className="plan-priority">A-game</span>
                    <span className="plan-kind chain-extension">Chain</span>
                  </div>
                  <strong>{chain.title}</strong>
                  <p>{chain.rationale}</p>
                  <p className="chain-path">{summarizeChainPath(chain, positions)}</p>
                  <div className="plan-positions">
                    {chain.positionIds.map((id) => (
                      <span key={id}>{positions.find((p) => p.id === id)?.name ?? id}</span>
                    ))}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}

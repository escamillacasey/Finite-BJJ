import { useAppStore } from '../store'
import type { AnalysisResult, Position } from '../types'

interface Props {
  analysis: AnalysisResult
  positions: Position[]
}

const KIND_LABEL = {
  'connect-island': 'Connect island',
  'patch-hole': 'Patch hole',
  'leverage-strength': 'Leverage strength',
  'chain-extension': 'Extend chain',
} as const

export function TrainingPlan({ analysis, positions }: Props) {
  const select = useAppStore((s) => s.select)
  const highlightPlanId = useAppStore((s) => s.highlightPlanId)
  const setHighlightPlan = useAppStore((s) => s.setHighlightPlan)
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))

  return (
    <aside className="panel plan-panel">
      <header className="panel-head">
        <h2>Training plan</h2>
        <p>Optimize for connectivity: kill islands, patch holes next to traffic, extend strengths.</p>
      </header>

      <ol className="plan-list">
        {analysis.trainingPlan.map((item) => {
          const active = highlightPlanId === item.id
          return (
            <li key={item.id} className={active ? 'active' : ''}>
              <button
                type="button"
                className="plan-card"
                onClick={() => {
                  setHighlightPlan(active ? null : item.id)
                  if (item.positionIds[0]) select(item.positionIds[0])
                }}
              >
                <div className="plan-top">
                  <span className="plan-priority">#{item.priority}</span>
                  <span className={`plan-kind ${item.kind}`}>{KIND_LABEL[item.kind]}</span>
                </div>
                <strong>{item.title}</strong>
                <p>{item.rationale}</p>
                <div className="plan-positions">
                  {item.positionIds.map((id) => (
                    <span key={id}>{byId[id]?.name ?? id}</span>
                  ))}
                </div>
                <ul className="drill-list">
                  {item.suggestedDrills.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </button>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

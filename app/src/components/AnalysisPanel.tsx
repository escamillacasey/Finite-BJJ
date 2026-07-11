import { useAppStore } from '../store'
import type { AnalysisResult, Position } from '../types'

interface Props {
  analysis: AnalysisResult
  positions: Position[]
}

export function AnalysisPanel({ analysis, positions }: Props) {
  const select = useAppStore((s) => s.select)
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))
  const { summary, islands, holes, strengths } = analysis

  return (
    <aside className="panel analysis-panel">
      <header className="panel-head">
        <h2>Automata readout</h2>
        <p>States = positions. Edges = techniques. Accepting paths end in submissions.</p>
      </header>

      <div className="stat-grid">
        <div className="stat">
          <span className="stat-value">{summary.positionCount}</span>
          <span className="stat-label">States</span>
        </div>
        <div className="stat">
          <span className="stat-value">{summary.transitionCount}</span>
          <span className="stat-label">Transitions</span>
        </div>
        <div className="stat">
          <span className="stat-value">{summary.islandCount}</span>
          <span className="stat-label">Islands</span>
        </div>
        <div className="stat">
          <span className="stat-value">{summary.avgProficiency}</span>
          <span className="stat-label">Avg skill</span>
        </div>
      </div>

      <section className="issue-block">
        <h3>
          <i className="swatch island" /> Islands
        </h3>
        <p className="hint">No flow in, no flow out, or both — moves that do not connect to your game.</p>
        <ul className="issue-list">
          {islands.length === 0 && <li className="empty">No islands detected.</li>}
          {islands.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => select(m.id)}>
                <strong>{byId[m.id]?.name ?? m.id}</strong>
                <span>{m.islandReason}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="issue-block">
        <h3>
          <i className="swatch hole" /> Holes
        </h3>
        <p className="hint">Reachable states with weak proficiency or sparse exits.</p>
        <ul className="issue-list">
          {holes.slice(0, 8).map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => select(m.id)}>
                <strong>{byId[m.id]?.name ?? m.id}</strong>
                <span>
                  skill {byId[m.id]?.proficiency}/5 · {m.inDegree} in / {m.outDegree} out · hole {m.holeScore}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="issue-block">
        <h3>
          <i className="swatch strong" /> Strong points
        </h3>
        <p className="hint">High proficiency hubs with real connectivity — build chains from here.</p>
        <ul className="issue-list">
          {strengths.slice(0, 8).map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => select(m.id)}>
                <strong>{byId[m.id]?.name ?? m.id}</strong>
                <span>
                  skill {byId[m.id]?.proficiency}/5 · connectivity {m.connectivity} · score {m.strengthScore}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  )
}

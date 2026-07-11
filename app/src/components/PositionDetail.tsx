import { useAppStore } from '../store'
import type { AnalysisResult, Position, Submission, Transition } from '../types'

interface Props {
  position: Position
  metrics: AnalysisResult['metrics'][string]
  transitions: Transition[]
  submissions: Submission[]
  positions: Position[]
}

export function PositionDetail({ position, metrics, transitions, submissions, positions }: Props) {
  const updatePosition = useAppStore((s) => s.updatePosition)
  const select = useAppStore((s) => s.select)
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))

  const outs = transitions.filter((t) => t.from === position.id)
  const ins = transitions.filter((t) => t.to === position.id)
  const finishes = submissions.filter(
    (s) => s.from === position.id || s.fromPositions.includes(position.id),
  )

  return (
    <div className="detail-drawer">
      <div className="detail-head">
        <div>
          <p className="eyebrow">
            {position.aspect} · {position.category} · {position.intent}
          </p>
          <h2>{position.name}</h2>
        </div>
        <button type="button" className="ghost" onClick={() => select(null)}>
          Close
        </button>
      </div>

      <div className="status-row">
        {metrics.isIsland && <span className="tag island">Island</span>}
        {metrics.isHole && <span className="tag hole">Hole</span>}
        {metrics.isStrong && <span className="tag strong">Strong</span>}
        <span className="tag muted">
          {metrics.inDegree} in · {metrics.outDegree} out · {metrics.submissionOuts} finishes
        </span>
      </div>

      {metrics.islandReason && <p className="callout">{metrics.islandReason}</p>}

      <div className="slider-grid">
        <label>
          <span>Proficiency {position.proficiency}/5</span>
          <input
            type="range"
            min={1}
            max={5}
            value={position.proficiency}
            onChange={(e) => updatePosition(position.id, { proficiency: Number(e.target.value) })}
          />
        </label>
        <label>
          <span>Confidence {position.confidence}/5</span>
          <input
            type="range"
            min={1}
            max={5}
            value={position.confidence}
            onChange={(e) => updatePosition(position.id, { confidence: Number(e.target.value) })}
          />
        </label>
      </div>

      <label className="field">
        <span>Training notes</span>
        <textarea
          rows={3}
          value={position.notes}
          onChange={(e) => updatePosition(position.id, { notes: e.target.value })}
          placeholder="What works, what fails, what to drill…"
        />
      </label>

      <label className="field">
        <span>Focus cue</span>
        <input
          value={position.focus}
          onChange={(e) => updatePosition(position.id, { focus: e.target.value })}
          placeholder="One concrete training focus"
        />
      </label>

      <div className="flow-cols">
        <section>
          <h3>In-flows</h3>
          <ul>
            {ins.length === 0 && <li className="empty">None — entry island risk</li>}
            {ins.slice(0, 8).map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => select(t.from)}>
                  {byId[t.from]?.name ?? t.from}
                </button>
                <span>{t.name}</span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>Out-flows</h3>
          <ul>
            {outs.length === 0 && <li className="empty">None — exit island risk</li>}
            {outs.slice(0, 8).map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => select(t.to)}>
                  {byId[t.to]?.name ?? t.to}
                </button>
                <span>{t.name}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="finishes">
        <h3>Submission threats</h3>
        <ul>
          {finishes.length === 0 && <li className="empty">No mapped finishes from this state</li>}
          {finishes.slice(0, 6).map((s) => (
            <li key={s.id}>
              <strong>{s.name}</strong>
              <span>
                {s.category}
                {s.successRate != null ? ` · ${s.successRate}% ref` : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

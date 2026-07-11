import { useEffect, useMemo } from 'react'
import type { GameData } from './types'
import { useAppStore } from './store'
import { filterGraph } from './lib/automata'
import { chainEdgeKeys, discoverAGameChains } from './lib/chains'
import { StateDiagram } from './components/StateDiagram'
import { AnalysisPanel } from './components/AnalysisPanel'
import { TrainingPlan } from './components/TrainingPlan'
import { PositionDetail } from './components/PositionDetail'
import { NotesImport } from './components/NotesImport'
import { TechniqueInventory } from './components/TechniqueInventory'
import { AGameChains } from './components/AGameChains'
import { SessionPlanner } from './components/SessionPlanner'
import { ExportPanel } from './components/ExportPanel'
import './App.css'

export default function App() {
  const data = useAppStore((s) => s.data)
  const analysis = useAppStore((s) => s.analysis)
  const load = useAppStore((s) => s.load)
  const mergedPositions = useAppStore((s) => s.mergedPositions)
  const selectedId = useAppStore((s) => s.selectedId)
  const aspect = useAppStore((s) => s.aspect)
  const category = useAppStore((s) => s.category)
  const query = useAppStore((s) => s.query)
  const onlyIssues = useAppStore((s) => s.onlyIssues)
  const setFilter = useAppStore((s) => s.setFilter)
  const highlightPlanId = useAppStore((s) => s.highlightPlanId)
  const highlightChainId = useAppStore((s) => s.highlightChainId)
  const sessionHighlightId = useAppStore((s) => s.sessionHighlightId)

  useEffect(() => {
    const cached = localStorage.getItem('finite-bjj-merged-game')
    if (cached) {
      try {
        load(JSON.parse(cached) as GameData)
        return
      } catch {
        localStorage.removeItem('finite-bjj-merged-game')
      }
    }
    fetch('/game-automata.json')
      .then((r) => r.json())
      .then((json: GameData) => load(json))
      .catch((err) => console.error('Failed to load automata data', err))
  }, [load])

  const positions = mergedPositions()
  const techniques = useMemo(() => data?.techniques ?? [], [data])

  const chains = useMemo(() => {
    if (!data) return []
    return discoverAGameChains(positions, data.transitions, data.submissions, techniques)
  }, [data, positions, techniques])

  const filtered = useMemo(() => {
    if (!data || !analysis) return null
    const mergedData = { ...data, positions }
    return filterGraph(mergedData, {
      aspect,
      category,
      query,
      onlyIssues,
      metrics: analysis.metrics,
    })
  }, [data, analysis, positions, aspect, category, query, onlyIssues])

  const activeChain = useMemo(
    () => chains.find((c) => c.id === highlightChainId) ?? null,
    [chains, highlightChainId],
  )

  const highlightIds = useMemo(() => {
    if (activeChain) return activeChain.positionIds
    if (analysis && highlightPlanId) {
      const item = analysis.trainingPlan.find((t) => t.id === highlightPlanId)
      return item?.positionIds ?? []
    }
    return []
  }, [analysis, highlightPlanId, activeChain])

  const highlightEdgeKeys = useMemo(() => chainEdgeKeys(activeChain), [activeChain])

  const categories = useMemo(() => {
    const set = new Set(positions.map((p) => p.category))
    return ['all', ...[...set].sort()]
  }, [positions])

  const selected = positions.find((p) => p.id === selectedId) ?? null

  if (!data || !analysis || !filtered) {
    return (
      <div className="boot">
        <div className="boot-card">
          <p className="brand">Finite BJJ</p>
          <p>Loading game automata…</p>
        </div>
      </div>
    )
  }

  const highlightLabel = activeChain
    ? ' · A-game chain highlighted'
    : highlightPlanId
      ? ' · plan path highlighted'
      : sessionHighlightId
        ? ' · session block focused'
        : ''

  return (
    <div className="app-shell">
      <div className="atmosphere" aria-hidden />

      <header className="topbar">
        <div className="brand-block">
          <p className="brand">Finite BJJ</p>
          <h1>Game automata planner</h1>
          <p className="lede">
            Map your jiu-jitsu as a finite state machine — find islands, patch holes, and train the
            chains that actually connect.
          </p>
        </div>

        <div className="legend">
          <span>
            <i className="swatch strong" /> Strong
          </span>
          <span>
            <i className="swatch hole" /> Hole
          </span>
          <span>
            <i className="swatch island" /> Island
          </span>
          <span>
            <i className="swatch top" /> Top
          </span>
          <span>
            <i className="swatch bottom" /> Bottom
          </span>
        </div>
      </header>

      <div className="toolbar">
        <input
          className="search"
          placeholder="Search positions or notes…"
          value={query}
          onChange={(e) => setFilter({ query: e.target.value })}
        />
        <select value={aspect} onChange={(e) => setFilter({ aspect: e.target.value })}>
          <option value="all">All aspects</option>
          <option value="top">Top</option>
          <option value="bottom">Bottom</option>
          <option value="neutral">Neutral</option>
        </select>
        <select value={category} onChange={(e) => setFilter({ category: e.target.value })}>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'all' ? 'All categories' : c}
            </option>
          ))}
        </select>
        <label className="toggle">
          <input
            type="checkbox"
            checked={onlyIssues}
            onChange={(e) => setFilter({ onlyIssues: e.target.checked })}
          />
          Issues only
        </label>
      </div>

      <NotesImport />

      <main className="dashboard">
        <div className="left-stack">
          <AnalysisPanel analysis={analysis} positions={positions} />
          <TechniqueInventory techniques={techniques} />
          <AGameChains chains={chains} positions={positions} />
        </div>

        <section className="diagram-panel">
          <div className="diagram-head">
            <h2>State diagram</h2>
            <p>
              Showing {filtered.positions.length} states · {filtered.transitions.length} transitions
              {highlightLabel}
            </p>
          </div>
          <StateDiagram
            positions={filtered.positions}
            transitions={filtered.transitions}
            metrics={analysis.metrics}
            highlightIds={highlightIds}
            highlightEdgeKeys={highlightEdgeKeys}
          />
          {selected && analysis.metrics[selected.id] && (
            <PositionDetail
              position={selected}
              metrics={analysis.metrics[selected.id]}
              transitions={data.transitions}
              submissions={data.submissions}
              positions={positions}
            />
          )}
        </section>

        <div className="right-stack">
          <TrainingPlan analysis={analysis} positions={positions} />
          <SessionPlanner
            analysis={analysis}
            chains={chains}
            positions={positions}
            techniques={techniques}
          />
          <ExportPanel
            analysis={analysis}
            positions={positions}
            techniques={techniques}
            chains={chains}
          />
        </div>
      </main>

      <footer className="sources">
        <p>
          Schema from Casey Escamilla’s 2023 automata notes. Ontology curated from{' '}
          {data.meta.sources
            .filter((s) => s.url)
            .map((s, i, arr) => (
              <span key={s.name}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.name}
                </a>
                {i < arr.length - 1 ? ', ' : ''}
              </span>
            ))}
          . Proficiency notes are editable and saved locally.
        </p>
      </footer>
    </div>
  )
}

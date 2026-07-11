import { useMemo, useState } from 'react'
import type { AnalysisResult, Position, Technique } from '../types'
import type { GameChain } from '../lib/chains'
import { buildTrainingSession } from '../lib/session'
import { copyText, downloadTextFile, exportTrainingMarkdown } from '../lib/exportMarkdown'

interface Props {
  analysis: AnalysisResult
  positions: Position[]
  techniques: Technique[]
  chains: GameChain[]
  duration?: 60 | 90 | 120
}

export function ExportPanel({
  analysis,
  positions,
  techniques,
  chains,
  duration = 90,
}: Props) {
  const [status, setStatus] = useState<string | null>(null)

  const markdown = useMemo(() => {
    const session = buildTrainingSession(duration, analysis, chains, positions, techniques)
    return exportTrainingMarkdown({ analysis, positions, techniques, chains, session })
  }, [analysis, positions, techniques, chains, duration])

  const stamp = new Date().toISOString().slice(0, 10)

  return (
    <aside className="panel export-panel">
      <header className="panel-head">
        <h2>Export</h2>
        <p>Copy or download markdown for Obsidian / local notes.</p>
      </header>

      <div className="export-actions">
        <button
          type="button"
          className="action-btn"
          onClick={async () => {
            const ok = await copyText(markdown)
            setStatus(ok ? 'Copied to clipboard' : 'Clipboard blocked — use download')
          }}
        >
          Copy markdown
        </button>
        <button
          type="button"
          className="action-btn secondary"
          onClick={() => {
            downloadTextFile(`finite-bjj-plan-${stamp}.md`, markdown)
            setStatus('Downloaded .md file')
          }}
        >
          Download .md
        </button>
      </div>
      {status && <p className="export-status">{status}</p>}
    </aside>
  )
}

import { useRef, useState } from 'react'
import { useAppStore } from '../store'
import { mergeObsidianIntoGame, type MergeReport } from '../lib/mergeObsidian'

async function readFileList(fileList: FileList | File[]): Promise<{ path: string; content: string }[]> {
  const files = [...fileList].filter((f) => f.name.toLowerCase().endsWith('.md'))
  const out: { path: string; content: string }[] = []
  for (const file of files) {
    const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    out.push({ path, content: await file.text() })
  }
  return out
}

export function ObsidianImport() {
  const data = useAppStore((s) => s.data)
  const load = useAppStore((s) => s.load)
  const folderRef = useRef<HTMLInputElement>(null)
  const filesRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState<MergeReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  const onFiles = async (fileList: FileList | null) => {
    if (!fileList?.length || !data) return
    setBusy(true)
    setError(null)
    try {
      const parsed = await readFileList(fileList)
      if (!parsed.length) {
        setError('No markdown files found. Export or select your Obsidian .md notes.')
        return
      }
      const { data: next, report: r } = mergeObsidianIntoGame(data, parsed, 'personal-obsidian')
      load(next)
      setReport(r)
      // Persist merged snapshot for this browser
      localStorage.setItem('finite-bjj-merged-game', JSON.stringify(next))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="obsidian-import">
      <div className="obsidian-copy">
        <strong>Obsidian vault</strong>
        <p>
          Drop your notebook folder or markdown files to enrich positions, transitions, and training
          notes from wikilinks and section headings.
        </p>
      </div>
      <div className="obsidian-actions">
        <button type="button" className="ghost" disabled={busy} onClick={() => folderRef.current?.click()}>
          {busy ? 'Importing…' : 'Import vault folder'}
        </button>
        <button type="button" className="ghost" disabled={busy} onClick={() => filesRef.current?.click()}>
          Import .md files
        </button>
        <input
          ref={folderRef}
          type="file"
          multiple
          hidden
          {...{ webkitdirectory: '', directory: '' }}
          onChange={(e) => onFiles(e.target.files)}
        />
        <input
          ref={filesRef}
          type="file"
          accept=".md,text/markdown"
          multiple
          hidden
          onChange={(e) => onFiles(e.target.files)}
        />
      </div>
      {error && <p className="import-error">{error}</p>}
      {report && (
        <p className="import-report">
          Imported {report.ingest.stats.noteCount} notes → {report.updatedPositions} positions updated,{' '}
          {report.addedTransitions} transitions, {report.addedSubmissions} submissions
          {report.ingest.unmatched.length
            ? ` · ${report.ingest.unmatched.length} unmatched titles`
            : ''}
          .
        </p>
      )}
    </div>
  )
}

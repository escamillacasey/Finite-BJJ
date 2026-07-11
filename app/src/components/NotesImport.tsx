import { useMemo, useRef, useState } from 'react'
import { useAppStore } from '../store'
import { mergeObsidianIntoGame, type MergeReport } from '../lib/mergeObsidian'
import {
  looksLikeBeltInventory,
  mergeBeltInventoryIntoGame,
  type BeltMergeReport,
} from '../lib/mergeBeltInventory'
import type { GameData } from '../types'

async function readFileList(fileList: FileList | File[]): Promise<{ path: string; content: string }[]> {
  const files = [...fileList].filter((f) => f.name.toLowerCase().endsWith('.md') || f.name.toLowerCase().endsWith('.txt'))
  const out: { path: string; content: string }[] = []
  for (const file of files) {
    const path = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    out.push({ path, content: await file.text() })
  }
  return out
}

export function NotesImport() {
  const data = useAppStore((s) => s.data)
  const load = useAppStore((s) => s.load)
  const folderRef = useRef<HTMLInputElement>(null)
  const filesRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [paste, setPaste] = useState('')
  const [obsidianReport, setObsidianReport] = useState<MergeReport | null>(null)
  const [beltReport, setBeltReport] = useState<BeltMergeReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  const persist = (next: GameData) => {
    load(next)
    localStorage.setItem('finite-bjj-merged-game', JSON.stringify(next))
  }

  const onFiles = async (fileList: FileList | null) => {
    if (!fileList?.length || !data) return
    setBusy(true)
    setError(null)
    try {
      const parsed = await readFileList(fileList)
      if (!parsed.length) {
        setError('No markdown/text files found.')
        return
      }

      // Prefer belt-inventory files when detected; otherwise Obsidian merge
      const beltFiles = parsed.filter((f) => looksLikeBeltInventory(f.content))
      let next = data
      if (beltFiles.length) {
        const combined = beltFiles.map((f) => f.content).join('\n')
        const merged = mergeBeltInventoryIntoGame(next, combined)
        next = merged.data
        setBeltReport(merged.report)
      }

      const obsidianFiles = parsed.filter((f) => !looksLikeBeltInventory(f.content))
      if (obsidianFiles.length) {
        const merged = mergeObsidianIntoGame(next, obsidianFiles, 'personal-obsidian')
        next = merged.data
        setObsidianReport(merged.report)
      }

      persist(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  const onPasteImport = () => {
    if (!data || !paste.trim()) return
    setBusy(true)
    setError(null)
    try {
      if (looksLikeBeltInventory(paste)) {
        const merged = mergeBeltInventoryIntoGame(data, paste)
        persist(merged.data)
        setBeltReport(merged.report)
      } else {
        const merged = mergeObsidianIntoGame(
          data,
          [{ path: 'pasted-note.md', content: paste }],
          'personal-obsidian',
        )
        persist(merged.data)
        setObsidianReport(merged.report)
      }
      setPaste('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  const pasteHint = useMemo(() => {
    if (!paste.trim()) return 'Paste a belt-rated list (Takedowns - purple / - Double - blue) or markdown notes.'
    return looksLikeBeltInventory(paste)
      ? 'Detected belt-rated technique inventory.'
      : 'Treating paste as Obsidian-style markdown.'
  }, [paste])

  return (
    <div className="obsidian-import">
      <div className="obsidian-copy">
        <strong>Personal notes import</strong>
        <p>
          Import your Obsidian vault, or paste a belt-rated inventory (
          <em>Takedowns - purple</em>, then <em>- fireman’s - brown</em>).
        </p>
      </div>
      <div className="obsidian-actions">
        <button type="button" className="ghost" disabled={busy} onClick={() => folderRef.current?.click()}>
          {busy ? 'Importing…' : 'Import vault folder'}
        </button>
        <button type="button" className="ghost" disabled={busy} onClick={() => filesRef.current?.click()}>
          Import .md / .txt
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
          accept=".md,.txt,text/markdown,text/plain"
          multiple
          hidden
          onChange={(e) => onFiles(e.target.files)}
        />
      </div>

      <div className="paste-box">
        <textarea
          rows={4}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder={`Takedowns - purple\n- fireman’s - brown\n- Double - blue\nGuard passes - brown\n- Knee cut / baseball slide - brown`}
        />
        <div className="paste-actions">
          <span className="paste-hint">{pasteHint}</span>
          <button type="button" className="ghost" disabled={busy || !paste.trim()} onClick={onPasteImport}>
            Import paste
          </button>
        </div>
      </div>

      {error && <p className="import-error">{error}</p>}
      {beltReport && (
        <p className="import-report">
          Belt inventory: {beltReport.techniqueCount} techniques → {beltReport.updatedPositions} positions,{' '}
          {beltReport.addedTransitions} transitions, {beltReport.addedSubmissions} submissions
          {beltReport.parse.unmatched.length ? ` · unmatched: ${beltReport.parse.unmatched.join(', ')}` : ''}.
        </p>
      )}
      {obsidianReport && (
        <p className="import-report">
          Obsidian: {obsidianReport.ingest.stats.noteCount} notes → {obsidianReport.updatedPositions} positions
          updated, {obsidianReport.addedTransitions} transitions, {obsidianReport.addedSubmissions} submissions.
        </p>
      )}
    </div>
  )
}

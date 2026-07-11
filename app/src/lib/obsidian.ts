/**
 * Obsidian vault parser for Finite BJJ.
 * Extracts positions, wikilink transitions, sectioned techniques, tags, and body notes.
 */

export interface ObsidianNote {
  path: string
  title: string
  body: string
  frontmatter: Record<string, unknown>
  tags: string[]
  wikilinks: string[]
  sections: Record<string, string[]>
}

export interface ObsidianEnrichment {
  positionId: string
  title: string
  notes: string
  focus: string
  proficiency?: number
  confidence?: number
  tags: string[]
  outboundLinks: string[]
  transitions: { name: string; toTitle: string; kind: string }[]
  submissions: string[]
  sourcePath: string
}

export interface IngestResult {
  notes: ObsidianNote[]
  enrichments: ObsidianEnrichment[]
  unmatched: string[]
  stats: {
    noteCount: number
    matchedPositions: number
    inferredTransitions: number
    inferredSubmissions: number
  }
}

const SKIP_DIR = /(^|\/)(\.obsidian|templates?|excalidraw|attachments?|assets|images?)(\/|$)/i
const SKIP_FILE = /^(readme|home|index|moc|map of content|current focus|training ideas|template)/i

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function parseFrontmatter(raw: string): { frontmatter: Record<string, unknown>; body: string } {
  if (!raw.startsWith('---')) return { frontmatter: {}, body: raw }
  const end = raw.indexOf('\n---', 3)
  if (end === -1) return { frontmatter: {}, body: raw }
  const yaml = raw.slice(3, end).trim()
  const body = raw.slice(end + 4).replace(/^\n/, '')
  const frontmatter: Record<string, unknown> = {}
  for (const line of yaml.split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (!m) continue
    const key = m[1]
    let val: unknown = m[2].trim().replace(/^["']|["']$/g, '')
    if (val === 'true') val = true
    else if (val === 'false') val = false
    else if (/^\d+$/.test(String(val))) val = Number(val)
    else if (String(val).startsWith('[') && String(val).endsWith(']')) {
      val = String(val)
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean)
    }
    frontmatter[key] = val
  }
  return { frontmatter, body }
}

export function extractWikilinks(text: string): string[] {
  const links: string[] = []
  const re = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    links.push(m[1].trim())
  }
  return [...new Set(links)]
}

export function extractTags(text: string, frontmatter: Record<string, unknown>): string[] {
  const tags = new Set<string>()
  const fm = frontmatter.tags
  if (Array.isArray(fm)) fm.forEach((t) => tags.add(String(t).replace(/^#/, '')))
  if (typeof fm === 'string') fm.split(/[,\s]+/).filter(Boolean).forEach((t) => tags.add(t.replace(/^#/, '')))
  const re = /(^|\s)#([A-Za-z][\w/-]*)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) tags.add(m[2])
  return [...tags]
}

export function extractSections(body: string): Record<string, string[]> {
  const sections: Record<string, string[]> = {}
  const lines = body.split(/\r?\n/)
  let current = 'body'
  sections[current] = []

  for (const line of lines) {
    const heading = line.match(/^#{1,6}\s+(.+)$/) || line.match(/^\*\*(.+?)\*\*\s*$/)
    if (heading) {
      current = heading[1].trim().toLowerCase()
      if (!sections[current]) sections[current] = []
      continue
    }
    const bullet = line.match(/^\s*[-*+]\s+(.+)$/)
    if (bullet) {
      const item = bullet[1]
        .replace(/!\[\[.*?\]\]/g, '')
        .replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .trim()
      if (item && !/^example$/i.test(item) && item !== '-') {
        sections[current].push(item)
      }
    }
  }
  return sections
}

export function parseNote(path: string, raw: string): ObsidianNote | null {
  const normalized = path.replace(/\\/g, '/')
  if (SKIP_DIR.test(normalized)) return null
  if (!normalized.toLowerCase().endsWith('.md')) return null

  const base = normalized.split('/').pop()!.replace(/\.md$/i, '')
  if (SKIP_FILE.test(base)) return null

  const { frontmatter, body } = parseFrontmatter(raw)
  const title = String(frontmatter.title ?? base).trim()
  if (!title) return null

  return {
    path: normalized,
    title,
    body,
    frontmatter,
    tags: extractTags(body, frontmatter),
    wikilinks: extractWikilinks(body),
    sections: extractSections(body),
  }
}

/** Build aliases from known automata positions for fuzzy matching. */
export function buildPositionIndex(
  positions: { id: string; name: string }[],
): Map<string, string> {
  const index = new Map<string, string>()
  for (const p of positions) {
    index.set(slugify(p.id), p.id)
    index.set(slugify(p.name), p.id)
    // common aliases
    const aliases = [
      p.name.replace(/ Guard$/i, ''),
      p.name.replace(/ Control$/i, ''),
      p.name.replace(/^The /i, ''),
    ]
    for (const a of aliases) index.set(slugify(a), p.id)
  }

  // Extra BJJ aliases often used in notebooks
  const extras: Record<string, string> = {
    'full-guard': 'closed-guard',
    guard: 'closed-guard',
    'closed-full-guard': 'closed-guard',
    'side-mount': 'side-control',
    'side-control': 'side-control',
    'kesa': 'kesa-gatame',
    'scarf-hold': 'kesa-gatame',
    'knee-on-stomach': 'knee-on-belly',
    'knee-ride': 'knee-on-belly',
    'back-mount': 'back-control',
    'rear-mount': 'back-control',
    'dlr': 'de-la-riva-guard',
    'de-la-riva': 'de-la-riva-guard',
    'single-leg-x': 'single-leg-x-guard',
    'slx': 'single-leg-x-guard',
    'ashi': 'ashi-garami',
    'ashi-garami-single-leg-x': 'single-leg-x-guard',
    '50-50': '50-50-guard',
    '5050': '50-50-guard',
    'half-guard-knee-shield': 'knee-shield-half-guard',
    'knee-shield': 'knee-shield-half-guard',
    'standing': 'standing-position',
    's-mount': 's-mount',
    'smount': 's-mount',
    'rnc': 'back-control',
    'rear-naked': 'back-control',
    'triangle': 'triangle-control',
    'omoplata': 'omoplata-control',
    'armbar': 'armbar-control',
    'kimura': 'kimura-trap',
    'darce': 'darce-control',
    'anaconda': 'anaconda-control',
    'guillotine': 'guillotine-control',
    'front-headlock': 'front-headlock',
    'x-guard': 'x-guard',
    'k-guard': 'k-guard',
    'honey-hole': 'honey-hole',
    'inside-sankaku': 'inside-sankaku',
    'north-south': 'north-south',
    mount: 'mount',
    turtle: 'turtle',
    clinch: 'clinch',
  }
  for (const [k, v] of Object.entries(extras)) {
    if (!index.has(k)) index.set(k, v)
  }
  return index
}

export function resolvePositionId(title: string, index: Map<string, string>): string | null {
  const slug = slugify(title)
  if (index.has(slug)) return index.get(slug)!
  // try without trailing technique words
  const trimmed = slug
    .replace(/-(from|to|sweep|pass|escape|entry|setup|variation)-.*$/, '')
    .replace(/-(sweep|pass|escape|entry|setup)$/, '')
  if (index.has(trimmed)) return index.get(trimmed)!
  for (const [k, id] of index) {
    if (slug.includes(k) && k.length >= 5) return id
  }
  return null
}

function sectionItems(sections: Record<string, string[]>, keys: string[]): string[] {
  const out: string[] = []
  for (const [name, items] of Object.entries(sections)) {
    if (keys.some((k) => name.includes(k))) out.push(...items)
  }
  return out
}

function inferProficiency(frontmatter: Record<string, unknown>, tags: string[], body: string): number | undefined {
  if (typeof frontmatter.proficiency === 'number') return clamp(frontmatter.proficiency, 1, 5)
  if (typeof frontmatter.skill === 'number') return clamp(frontmatter.skill, 1, 5)
  if (tags.includes('strong') || tags.includes('a-game')) return 4
  if (tags.includes('island') || tags.includes('weak') || tags.includes('hole')) return 1
  if (tags.includes('focus') || tags.includes('drilling')) return 2
  if (/need to (work|drill|learn)|struggle|island|never hits/i.test(body)) return 2
  if (/go-to|reliable|strong|comfortable|primary/i.test(body)) return 4
  return undefined
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, Math.round(n)))
}

function summarizeBody(body: string, max = 420): string {
  const cleaned = body
    .replace(/!\[\[.*?\]\]/g, '')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (cleaned.length <= max) return cleaned
  return cleaned.slice(0, max).replace(/\s+\S*$/, '') + '…'
}

export function enrichFromNotes(
  notes: ObsidianNote[],
  positions: { id: string; name: string }[],
): IngestResult {
  const index = buildPositionIndex(positions)
  const enrichments: ObsidianEnrichment[] = []
  const unmatched: string[] = []
  let inferredTransitions = 0
  let inferredSubmissions = 0

  for (const note of notes) {
    const positionId = resolvePositionId(note.title, index)
    if (!positionId) {
      // technique notes may still yield transitions via "from X" patterns
      const fromMatch = note.title.match(/(.+)\s+from\s+(.+)/i)
      if (fromMatch) {
        const toId = resolvePositionId(fromMatch[1], index)
        const fromId = resolvePositionId(fromMatch[2], index)
        if (fromId && toId) {
          enrichments.push({
            positionId: fromId,
            title: note.title,
            notes: summarizeBody(note.body) || `Technique note: ${note.title}`,
            focus: note.title,
            tags: note.tags,
            outboundLinks: note.wikilinks,
            transitions: [{ name: note.title, toTitle: fromMatch[1], kind: 'technique' }],
            submissions: /choke|bar|lock|triangle|kimura|guillotine|hook|slicer/i.test(note.title)
              ? [note.title]
              : [],
            sourcePath: note.path,
          })
          inferredTransitions++
          continue
        }
      }
      unmatched.push(note.title)
      continue
    }

    const transitionItems = sectionItems(note.sections, [
      'transition',
      'top player',
      'bottom player',
      'passing',
      'sweep',
      'escape',
    ])
    const submissionItems = sectionItems(note.sections, ['submission', 'finish', 'attack'])
    const focusItems = sectionItems(note.sections, ['focus', 'key detail', 'drill', 'pros', 'cons'])

    const transitions = [
      ...note.wikilinks.map((link) => ({ name: `Link → ${link}`, toTitle: link, kind: 'wikilink' })),
      ...transitionItems.map((item) => ({
        name: item,
        toTitle: item.replace(/^(transition to|to)\s+/i, ''),
        kind: 'section',
      })),
    ]
    inferredTransitions += transitions.length
    inferredSubmissions += submissionItems.length

    const fmFocus = typeof note.frontmatter.focus === 'string' ? note.frontmatter.focus : ''
    enrichments.push({
      positionId,
      title: note.title,
      notes: summarizeBody(note.body),
      focus: fmFocus || focusItems[0] || (note.tags.includes('focus') ? `From vault: ${note.title}` : ''),
      proficiency: inferProficiency(note.frontmatter, note.tags, note.body),
      confidence: typeof note.frontmatter.confidence === 'number' ? clamp(note.frontmatter.confidence, 1, 5) : undefined,
      tags: note.tags,
      outboundLinks: note.wikilinks,
      transitions,
      submissions: submissionItems,
      sourcePath: note.path,
    })
  }

  // Deduplicate enrichments per position (merge notes)
  const byPos = new Map<string, ObsidianEnrichment>()
  for (const e of enrichments) {
    const prev = byPos.get(e.positionId)
    if (!prev) {
      byPos.set(e.positionId, e)
      continue
    }
    byPos.set(e.positionId, {
      ...prev,
      notes: [prev.notes, e.notes].filter(Boolean).join('\n\n'),
      focus: prev.focus || e.focus,
      proficiency: e.proficiency ?? prev.proficiency,
      confidence: e.confidence ?? prev.confidence,
      tags: [...new Set([...prev.tags, ...e.tags])],
      outboundLinks: [...new Set([...prev.outboundLinks, ...e.outboundLinks])],
      transitions: [...prev.transitions, ...e.transitions],
      submissions: [...new Set([...prev.submissions, ...e.submissions])],
      sourcePath: `${prev.sourcePath}; ${e.sourcePath}`,
    })
  }

  return {
    notes,
    enrichments: [...byPos.values()],
    unmatched,
    stats: {
      noteCount: notes.length,
      matchedPositions: byPos.size,
      inferredTransitions,
      inferredSubmissions,
    },
  }
}

export function parseVaultFiles(files: { path: string; content: string }[]): ObsidianNote[] {
  const notes: ObsidianNote[] = []
  for (const f of files) {
    const note = parseNote(f.path, f.content)
    if (note) notes.push(note)
  }
  return notes
}

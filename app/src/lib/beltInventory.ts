/**
 * Parse Casey-style belt-rated technique inventories.
 *
 * Example:
 *   Takedowns - purple
 *   - fireman’s - brown
 *   - Double - blue
 *   Guard passes - brown
 *   - Knee cut / baseball slide - brown
 */

export type Belt = 'white' | 'blue' | 'purple' | 'brown' | 'black'

export interface BeltTechnique {
  id: string
  name: string
  family: string
  familyBelt: Belt
  belt: Belt
  proficiency: number
  confidence: number
  kind: 'takedown' | 'pass' | 'sweep' | 'submission' | 'other'
  from: string[]
  to: string[]
  isTerminal: boolean
  source: string
}

export interface BeltInventoryParseResult {
  techniques: BeltTechnique[]
  familyRatings: { family: string; belt: Belt; proficiency: number }[]
  unmatched: string[]
}

const BELT_SCORE: Record<string, number> = {
  white: 1,
  blue: 2,
  purple: 3,
  brown: 4,
  black: 5,
}

const FAMILY_KIND: Record<string, BeltTechnique['kind']> = {
  takedown: 'takedown',
  takedowns: 'takedown',
  pass: 'pass',
  passes: 'pass',
  'guard pass': 'pass',
  'guard passes': 'pass',
  sweep: 'sweep',
  sweeps: 'sweep',
  submission: 'submission',
  submissions: 'submission',
  finish: 'submission',
  finishes: 'submission',
}

/** Map technique names → likely from/to automata positions. */
const TECHNIQUE_MAP: Record<
  string,
  { from: string[]; to: string[]; terminal?: boolean; aliases?: string[] }
> = {
  firemans: { from: ['standing-position', 'clinch'], to: ['side-control'] },
  'john-smith-single': { from: ['standing-position'], to: ['side-control', 'half-guard'] },
  'high-crotch': { from: ['standing-position'], to: ['side-control'] },
  double: { from: ['standing-position'], to: ['side-control'] },
  'front-headlock': { from: ['standing-position', 'clinch'], to: ['front-headlock'] },
  'snap-down': { from: ['standing-position', 'clinch'], to: ['front-headlock'] },
  'russian-tie': { from: ['standing-position'], to: ['clinch', 'standing-position'] },

  'over-under': { from: ['open-guard', 'half-guard'], to: ['side-control'] },
  'knee-cut-baseball-slide': {
    from: ['headquarters-position', 'open-guard', 'half-guard'],
    to: ['side-control'],
  },
  'hip-switch-from-half': { from: ['half-guard'], to: ['side-control', 'mount'] },
  'leg-drag-torreando': { from: ['open-guard', 'de-la-riva-guard'], to: ['leg-drag-control', 'side-control'] },
  'double-over-smash': { from: ['butterfly-guard', 'open-guard'], to: ['side-control'] },
  'diaper-change': { from: ['half-guard', 'open-guard'], to: ['side-control'] },

  'dog-fight-knee-pick': { from: ['dogfight-position', 'half-guard'], to: ['side-control', 'mount'] },
  'deep-half-ankle-grab': { from: ['deep-half-guard'], to: ['mount', 'side-control'] },
  'deep-half-backdoor': { from: ['deep-half-guard'], to: ['back-control'] },
  'deep-half-over-under': { from: ['deep-half-guard'], to: ['side-control', 'mount'] },
  'basic-butterfly': { from: ['butterfly-guard'], to: ['mount', 'side-control'] },
  'half-butterfly-over-under': { from: ['half-guard', 'butterfly-guard'], to: ['mount', 'side-control'] },
  'hip-bump': { from: ['closed-guard'], to: ['mount'] },
  'kimura-trap-sweep': { from: ['kimura-trap', 'half-guard', 'closed-guard'], to: ['mount', 'side-control'] },
  'scissor-sweep': { from: ['closed-guard'], to: ['mount'] },

  'high-elbow-guillotine': {
    from: ['front-headlock', 'closed-guard', 'half-guard'],
    to: ['guillotine-control', 'game-over'],
    terminal: true,
  },
  'north-south': { from: ['north-south', 'side-control'], to: ['game-over'], terminal: true },
  kimura: {
    from: ['kimura-trap', 'side-control', 'closed-guard', 'half-guard'],
    to: ['game-over'],
    terminal: true,
  },
  'arm-bar': {
    from: ['armbar-control', 'mount', 'closed-guard', 'back-control'],
    to: ['game-over'],
    terminal: true,
  },
  'rear-naked-choke': { from: ['back-control'], to: ['game-over'], terminal: true },
  'straight-ankle': {
    from: ['single-leg-x-guard', 'ashi-garami', 'x-guard'],
    to: ['game-over'],
    terminal: true,
  },
  'knee-bar': { from: ['ashi-garami', '50-50-guard', 'inside-ashi-garami'], to: ['game-over'], terminal: true },
  'wrist-lock': { from: ['side-control', 'mount', 'closed-guard'], to: ['game-over'], terminal: true },
  'heel-hook': {
    from: ['honey-hole', 'inside-sankaku', '50-50-guard', 'ashi-garami'],
    to: ['game-over'],
    terminal: true,
  },
  'toe-hold': { from: ['ashi-garami', 'single-leg-x-guard'], to: ['game-over'], terminal: true },
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function normalizeBelt(raw: string): Belt | null {
  const b = raw.trim().toLowerCase().replace(/pruple/, 'purple').replace(/purpel/, 'purple')
  if (b in BELT_SCORE) return b as Belt
  return null
}

function techniqueKey(name: string): string {
  let s = slugify(name)
  // collapse common compound phrasings
  s = s
    .replace(/-slash-/g, '-')
    .replace(/-or-/g, '-')
    .replace(/baseball-slide/, 'baseball-slide')
  // aliases
  const aliases: Record<string, string> = {
    fireman: 'firemans',
    'firemans-carry': 'firemans',
    'john-smith': 'john-smith-single',
    'john-smith-single-leg': 'john-smith-single',
    'double-leg': 'double',
    doubles: 'double',
    'knee-cut': 'knee-cut-baseball-slide',
    'baseball-slide': 'knee-cut-baseball-slide',
    'knee-cut-baseball-slide': 'knee-cut-baseball-slide',
    'leg-drag': 'leg-drag-torreando',
    torreando: 'leg-drag-torreando',
    'leg-drag-torreando': 'leg-drag-torreando',
    'dogfight-knee-pick': 'dog-fight-knee-pick',
    'dog-fight-knee-pick': 'dog-fight-knee-pick',
    'butterfly-sweep': 'basic-butterfly',
    'basic-butterfly-sweep': 'basic-butterfly',
    armbar: 'arm-bar',
    'arm-bar': 'arm-bar',
    rnc: 'rear-naked-choke',
    'rear-naked': 'rear-naked-choke',
    guillotine: 'high-elbow-guillotine',
    'high-elbow-guillotine': 'high-elbow-guillotine',
    'north-south-choke': 'north-south',
    'straight-ankle-lock': 'straight-ankle',
    kneebar: 'knee-bar',
    'heel-hooks': 'heel-hook',
  }
  return aliases[s] ?? s
}

export function beltToProficiency(belt: Belt): number {
  return BELT_SCORE[belt]
}

export function looksLikeBeltInventory(text: string): boolean {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length < 3) return false
  const beltHits = lines.filter((l) =>
    /\b(white|blue|purple|pruple|brown|black)\b/i.test(l),
  ).length
  const familyHits = lines.filter((l) =>
    /^(takedowns?|guard\s*passes?|sweeps?|submissions?)\s*-/i.test(l),
  ).length
  return beltHits >= 3 && familyHits >= 1
}

export function parseBeltInventory(
  text: string,
  source = 'personal-belt-inventory',
): BeltInventoryParseResult {
  const techniques: BeltTechnique[] = []
  const familyRatings: BeltInventoryParseResult['familyRatings'] = []
  const unmatched: string[] = []

  let family = 'general'
  let familyBelt: Belt = 'blue'
  let kind: BeltTechnique['kind'] = 'other'

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue

    const familyMatch = line.match(
      /^(takedowns?|guard\s*passes?|passes?|sweeps?|submissions?|finishes?)\s*[-–—:]\s*(\w+)\s*$/i,
    )
    if (familyMatch && !line.startsWith('-')) {
      family = familyMatch[1].trim()
      const fb = normalizeBelt(familyMatch[2])
      if (!fb) continue
      familyBelt = fb
      const key = family.toLowerCase().replace(/\s+/g, ' ')
      kind = FAMILY_KIND[key] ?? 'other'
      familyRatings.push({
        family,
        belt: familyBelt,
        proficiency: beltToProficiency(familyBelt),
      })
      continue
    }

    const techMatch = line.match(/^[-*+]\s+(.+?)\s*[-–—:]\s*(\w+)\s*$/)
    if (!techMatch) continue

    const name = techMatch[1].trim()
    const belt = normalizeBelt(techMatch[2])
    if (!belt) {
      unmatched.push(name)
      continue
    }

    const key = techniqueKey(name)
    const mapped = TECHNIQUE_MAP[key]
    if (!mapped) unmatched.push(name)

    const proficiency = beltToProficiency(belt)
    techniques.push({
      id: key,
      name,
      family,
      familyBelt,
      belt,
      proficiency,
      confidence: proficiency,
      kind,
      from: mapped?.from ?? [],
      to: mapped?.to ?? [],
      isTerminal: Boolean(mapped?.terminal) || kind === 'submission',
      source,
    })
  }

  return { techniques, familyRatings, unmatched }
}

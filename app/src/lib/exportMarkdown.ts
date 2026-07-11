import type { AnalysisResult, Position, Technique } from '../types'
import type { GameChain } from './chains'
import { summarizeChainPath } from './chains'
import type { TrainingSession } from './session'

function todayStamp() {
  return new Date().toISOString().slice(0, 10)
}

function mdList(items: string[], bullet = '-') {
  return items.map((i) => `${bullet} ${i}`).join('\n')
}

export function exportTrainingMarkdown(opts: {
  analysis: AnalysisResult
  positions: Position[]
  techniques?: Technique[]
  chains?: GameChain[]
  session?: TrainingSession | null
}): string {
  const { analysis, positions, techniques = [], chains = [], session } = opts
  const byId = Object.fromEntries(positions.map((p) => [p.id, p]))
  const lines: string[] = []

  lines.push(`# Finite BJJ plan — ${todayStamp()}`)
  lines.push('')
  lines.push('Generated locally from the Finite BJJ automata dashboard.')
  lines.push('')
  lines.push('## Snapshot')
  lines.push('')
  lines.push(
    mdList([
      `${analysis.summary.positionCount} states · ${analysis.summary.transitionCount} transitions · ${analysis.summary.submissionCount} finishes`,
      `${analysis.summary.islandCount} islands · ${analysis.summary.holeCount} holes · ${analysis.summary.strengthCount} strong points`,
      `Avg proficiency ${analysis.summary.avgProficiency}/5 · coverage ${analysis.summary.coverageRatio}`,
    ]),
  )
  lines.push('')

  const aGame = techniques.filter((t) => t.belt === 'black' || t.proficiency >= 5)
  if (aGame.length) {
    lines.push('## A-game inventory')
    lines.push('')
    lines.push(mdList(aGame.map((t) => `**${t.name}** (${t.belt}, ${t.family})`)))
    lines.push('')
  }

  if (chains.length) {
    lines.push('## A-game chains')
    lines.push('')
    for (const chain of chains.slice(0, 8)) {
      lines.push(`### ${chain.title}`)
      lines.push('')
      lines.push(chain.rationale)
      lines.push('')
      lines.push(`Path: ${summarizeChainPath(chain, positions)}`)
      lines.push('')
      lines.push('Drills:')
      lines.push(mdList(chain.drills))
      lines.push('')
    }
  }

  lines.push('## Training plan')
  lines.push('')
  for (const item of analysis.trainingPlan) {
    lines.push(`### ${item.priority}. ${item.title}`)
    lines.push('')
    lines.push(`_${item.kind}_`)
    lines.push('')
    lines.push(item.rationale)
    lines.push('')
    lines.push(
      `Positions: ${item.positionIds.map((id) => byId[id]?.name ?? id).join(' → ')}`,
    )
    lines.push('')
    lines.push('Drills:')
    lines.push(mdList(item.suggestedDrills))
    lines.push('')
  }

  if (session) {
    lines.push('## Session')
    lines.push('')
    lines.push(`**${session.title}** — focus: ${session.focus}`)
    lines.push('')
    for (const block of session.blocks) {
      lines.push(`- **${block.minutes}m · ${block.kind}** — ${block.title}: ${block.detail}`)
    }
    lines.push('')
    if (session.exportNotes.length) {
      lines.push('Session notes:')
      lines.push(mdList(session.exportNotes))
      lines.push('')
    }
  }

  lines.push('## Issues')
  lines.push('')
  lines.push('### Islands')
  lines.push(
    analysis.islands.length
      ? mdList(
          analysis.islands.map(
            (m) => `${byId[m.id]?.name ?? m.id} — ${m.islandReason ?? 'disconnected'}`,
          ),
        )
      : '- None',
  )
  lines.push('')
  lines.push('### Holes')
  lines.push(
    analysis.holes.length
      ? mdList(
          analysis.holes
            .slice(0, 10)
            .map(
              (m) =>
                `${byId[m.id]?.name ?? m.id} — skill ${byId[m.id]?.proficiency ?? '?'}/5, hole ${m.holeScore}`,
            ),
        )
      : '- None',
  )
  lines.push('')
  lines.push('### Strong points')
  lines.push(
    analysis.strengths.length
      ? mdList(
          analysis.strengths
            .slice(0, 10)
            .map(
              (m) =>
                `${byId[m.id]?.name ?? m.id} — skill ${byId[m.id]?.proficiency ?? '?'}/5, score ${m.strengthScore}`,
            ),
        )
      : '- None',
  )
  lines.push('')
  lines.push('---')
  lines.push('Tags: #bjj #training-plan #finite-bjj')
  lines.push('')

  return lines.join('\n')
}

export function downloadTextFile(filename: string, contents: string, mime = 'text/markdown') {
  const blob = new Blob([contents], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function copyText(contents: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(contents)
    return true
  } catch {
    return false
  }
}

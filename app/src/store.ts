import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GameData, Position } from './types'
import { analyzeGame } from './lib/automata'
import type { AnalysisResult } from './types'

interface Overrides {
  [positionId: string]: Partial<Pick<Position, 'proficiency' | 'confidence' | 'notes' | 'focus'>>
}

interface AppState {
  data: GameData | null
  analysis: AnalysisResult | null
  overrides: Overrides
  selectedId: string | null
  aspect: string
  category: string
  query: string
  onlyIssues: boolean
  highlightPlanId: string | null
  highlightChainId: string | null
  sessionHighlightId: string | null
  load: (data: GameData) => void
  select: (id: string | null) => void
  setFilter: (partial: Partial<Pick<AppState, 'aspect' | 'category' | 'query' | 'onlyIssues'>>) => void
  updatePosition: (id: string, patch: Overrides[string]) => void
  setHighlightPlan: (id: string | null) => void
  setHighlightChain: (id: string | null) => void
  setSessionHighlight: (id: string | null) => void
  mergedPositions: () => Position[]
  recompute: () => void
}

function mergePositions(data: GameData, overrides: Overrides): Position[] {
  return data.positions.map((p) => ({ ...p, ...overrides[p.id] }))
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      data: null,
      analysis: null,
      overrides: {},
      selectedId: null,
      aspect: 'all',
      category: 'all',
      query: '',
      onlyIssues: false,
      highlightPlanId: null,
      highlightChainId: null,
      sessionHighlightId: null,

      load: (data) => {
        const positions = mergePositions(data, get().overrides)
        const analysis = analyzeGame(positions, data.transitions, data.submissions)
        set({ data, analysis })
      },

      select: (id) => set({ selectedId: id }),

      setFilter: (partial) => set(partial),

      updatePosition: (id, patch) => {
        const overrides = { ...get().overrides, [id]: { ...get().overrides[id], ...patch } }
        set({ overrides })
        get().recompute()
      },

      setHighlightPlan: (id) => set({ highlightPlanId: id, highlightChainId: id ? null : get().highlightChainId }),

      setHighlightChain: (id) => set({ highlightChainId: id, highlightPlanId: id ? null : get().highlightPlanId }),

      setSessionHighlight: (id) => set({ sessionHighlightId: id }),

      mergedPositions: () => {
        const { data, overrides } = get()
        if (!data) return []
        return mergePositions(data, overrides)
      },

      recompute: () => {
        const { data, overrides } = get()
        if (!data) return
        const positions = mergePositions(data, overrides)
        set({ analysis: analyzeGame(positions, data.transitions, data.submissions) })
      },
    }),
    {
      name: 'finite-bjj-overrides',
      partialize: (s) => ({ overrides: s.overrides }),
    },
  ),
)

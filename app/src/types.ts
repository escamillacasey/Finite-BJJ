export type Aspect = 'top' | 'bottom' | 'neutral'
export type Intent = 'attacking' | 'defending' | 'neutral'

export interface Position {
  id: string
  name: string
  aspect: Aspect
  category: string
  intent: Intent
  pointValue?: number | null
  riskLevel?: string | null
  energyCost?: string | null
  proficiency: number
  confidence: number
  notes: string
  focus: string
  source: string
}

export interface Transition {
  id: string
  name: string
  from: string
  to: string
  successRate?: number | null
  fromRole?: string | null
  source: string
}

export interface Submission {
  id: string
  name: string
  category?: string
  type?: string
  from: string
  fromPositions: string[]
  successRate?: number | null
  isTerminal: boolean
  source: string
}

export interface SourceRef {
  name: string
  url?: string
  role: string
}

export interface Technique {
  id: string
  name: string
  family: string
  familyBelt?: string
  belt: string
  proficiency: number
  confidence: number
  kind: 'takedown' | 'pass' | 'sweep' | 'submission' | 'other'
  from: string[]
  to: string[]
  isTerminal: boolean
  source: string
}

export interface GameData {
  meta: {
    title: string
    description: string
    sources: SourceRef[]
    positionCount: number
    transitionCount: number
    submissionCount: number
  }
  positions: Position[]
  transitions: Transition[]
  submissions: Submission[]
  techniques?: Technique[]
}

export interface PositionMetrics {
  id: string
  inDegree: number
  outDegree: number
  submissionOuts: number
  connectivity: number
  strengthScore: number
  holeScore: number
  isIsland: boolean
  islandReason: string | null
  isStrong: boolean
  isHole: boolean
}

export interface TrainingItem {
  id: string
  priority: number
  kind: 'connect-island' | 'patch-hole' | 'leverage-strength' | 'chain-extension'
  title: string
  rationale: string
  positionIds: string[]
  suggestedDrills: string[]
}

export interface AnalysisResult {
  metrics: Record<string, PositionMetrics>
  islands: PositionMetrics[]
  holes: PositionMetrics[]
  strengths: PositionMetrics[]
  trainingPlan: TrainingItem[]
  summary: {
    positionCount: number
    transitionCount: number
    submissionCount: number
    islandCount: number
    holeCount: number
    strengthCount: number
    avgProficiency: number
    coverageRatio: number
  }
}

export type SessionDuration = 60 | 90 | 120

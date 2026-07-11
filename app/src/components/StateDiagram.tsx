import { useEffect, useMemo } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  Handle,
  Position as RFPosition,
} from 'reactflow'
import dagre from '@dagrejs/dagre'
import 'reactflow/dist/style.css'
import type { Position, PositionMetrics, Transition } from '../types'
import { ASPECT_COLORS, STATUS_COLORS } from '../lib/automata'
import { useAppStore } from '../store'

const NODE_W = 160
const NODE_H = 56

function layout(nodes: Node[], edges: Edge[]) {
  const g = new dagre.graphlib.Graph()
  g.setDefaultEdgeLabel(() => ({}))
  g.setGraph({ rankdir: 'TB', nodesep: 36, ranksep: 64, marginx: 20, marginy: 20 })

  nodes.forEach((n) => g.setNode(n.id, { width: NODE_W, height: NODE_H }))
  edges.forEach((e) => g.setEdge(e.source, e.target))
  dagre.layout(g)

  return nodes.map((n) => {
    const pos = g.node(n.id)
    return {
      ...n,
      position: { x: pos.x - NODE_W / 2, y: pos.y - NODE_H / 2 },
    }
  })
}

function PositionNode({ data }: { data: { label: string; aspect: string; status: string; selected: boolean } }) {
  const stroke =
    data.status === 'island'
      ? STATUS_COLORS.island
      : data.status === 'hole'
        ? STATUS_COLORS.hole
        : data.status === 'strong'
          ? STATUS_COLORS.strong
          : ASPECT_COLORS[data.aspect] ?? STATUS_COLORS.normal

  return (
    <div
      className={`pos-node ${data.status} ${data.selected ? 'is-selected' : ''}`}
      style={{ borderColor: stroke, width: NODE_W, height: NODE_H }}
    >
      <Handle type="target" position={RFPosition.Top} className="handle" />
      <span className="pos-node-aspect">{data.aspect}</span>
      <strong>{data.label}</strong>
      <Handle type="source" position={RFPosition.Bottom} className="handle" />
    </div>
  )
}

const nodeTypes = { position: PositionNode }

interface Props {
  positions: Position[]
  transitions: Transition[]
  metrics: Record<string, PositionMetrics>
  highlightIds: string[]
  highlightEdgeKeys?: Set<string>
}

export function StateDiagram({
  positions,
  transitions,
  metrics,
  highlightIds,
  highlightEdgeKeys,
}: Props) {
  const selectedId = useAppStore((s) => s.selectedId)
  const select = useAppStore((s) => s.select)

  const highlight = useMemo(() => new Set(highlightIds), [highlightIds])
  const edgeKeys = useMemo(() => highlightEdgeKeys ?? new Set<string>(), [highlightEdgeKeys])

  const { initialNodes, initialEdges } = useMemo(() => {
    // Cap edges for readability: keep highest success / unique pairs
    const pairBest = new Map<string, Transition>()
    for (const t of transitions) {
      const key = `${t.from}->${t.to}`
      const prev = pairBest.get(key)
      if (!prev || (t.successRate ?? 0) > (prev.successRate ?? 0)) pairBest.set(key, t)
    }
    let edgeList = [...pairBest.values()]
    if (edgeList.length > 120) {
      // Prefer edges touching highlighted / selected / issue nodes
      edgeList = edgeList
        .map((e) => {
          const pair = `${e.from}->${e.to}`
          const score =
            (edgeKeys.has(pair) ? 20 : 0) +
            (highlight.has(e.from) || highlight.has(e.to) ? 10 : 0) +
            (metrics[e.from]?.isStrong || metrics[e.to]?.isStrong ? 3 : 0) +
            (metrics[e.from]?.isHole || metrics[e.to]?.isHole ? 2 : 0) +
            (e.successRate ?? 0) / 100
          return { e, score }
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 120)
        .map((x) => x.e)
    }

    const nodes: Node[] = positions.map((p) => {
      const m = metrics[p.id]
      const status = m?.isIsland ? 'island' : m?.isHole ? 'hole' : m?.isStrong ? 'strong' : 'normal'
      return {
        id: p.id,
        type: 'position',
        position: { x: 0, y: 0 },
        data: {
          label: p.name,
          aspect: p.aspect,
          status,
          selected: selectedId === p.id,
        },
        style: highlight.size && !highlight.has(p.id) ? { opacity: 0.28 } : undefined,
      }
    })

    const edges: Edge[] = edgeList.map((t) => {
      const pair = `${t.from}->${t.to}`
      const onChain = edgeKeys.has(pair)
      const active = onChain || (edgeKeys.size === 0 && highlight.has(t.from) && highlight.has(t.to))
      return {
        id: `${t.id}-${t.from}-${t.to}`,
        source: t.from,
        target: t.to,
        label: active || edgeList.length < 60 ? t.name : undefined,
        animated: active,
        style: {
          stroke: active ? '#e8c56a' : 'rgba(232, 220, 198, 0.28)',
          strokeWidth: active ? 2.4 : 1,
        },
        labelStyle: { fill: active ? '#e8c56a' : '#cfc3a8', fontSize: 9 },
        markerEnd: { type: MarkerType.ArrowClosed, color: active ? '#e8c56a' : 'rgba(232, 220, 198, 0.4)' },
      }
    })

    return { initialNodes: layout(nodes, edges), initialEdges: edges }
  }, [positions, transitions, metrics, highlight, edgeKeys, selectedId])

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)

  useEffect(() => {
    setNodes(initialNodes)
    setEdges(initialEdges)
  }, [initialNodes, initialEdges, setNodes, setEdges])

  return (
    <div className="diagram-shell">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.2}
        maxZoom={1.6}
        onNodeClick={(_, n) => select(n.id)}
        onPaneClick={() => select(null)}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="rgba(232,220,198,0.08)" gap={22} />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor={(n) => {
            const status = (n.data as { status?: string })?.status
            if (status === 'island') return STATUS_COLORS.island
            if (status === 'hole') return STATUS_COLORS.hole
            if (status === 'strong') return STATUS_COLORS.strong
            return '#5a6a7a'
          }}
          maskColor="rgba(10, 16, 14, 0.7)"
        />
      </ReactFlow>
    </div>
  )
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type NodeMouseHandler,
  type OnNodeDrag,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  GitCommitHorizontal,
  LayoutGrid,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createGraphEdge,
  createGraphNode,
  deleteGraphEdge,
  deleteGraphNode,
  updateGraphEdge,
  updateGraphNode,
  updateGraphNodePositions,
} from "@/app/actions/graph";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoInput, NeoSelect, NeoTextarea } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import { cn, pluralize } from "@/lib/utils";
import { NeoGraphEdge, type NeoFlowEdge } from "./NeoGraphEdge";
import { NeoGraphNode, type NeoFlowNode } from "./NeoGraphNode";
import type {
  GraphEdgeRecord,
  GraphLinkOption,
  GraphNodeRecord,
  GraphNodeType,
} from "./types";

interface NeuralGraphClientProps {
  workspaceId: string;
  initialNodes: GraphNodeRecord[];
  initialEdges: GraphEdgeRecord[];
  linkOptions: GraphLinkOption[];
  canEdit: boolean;
}

const nodeTypes = { neoNode: NeoGraphNode };
const edgeTypes = { neoEdge: NeoGraphEdge };

const EDGE_LABEL_PRESETS = [
  "supports",
  "contradicts",
  "uses",
  "calls",
  "depends on",
  "fixes",
  "implements",
  "motivates",
  "validates",
  "tested by",
];

function computeAutoLayout(
  nodes: NeoFlowNode[],
  edges: NeoFlowEdge[]
): Map<string, { x: number; y: number }> {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (adj.has(e.source) && inDegree.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    }
  }

  const layer = new Map<string, number>();
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      queue.push(id);
      layer.set(id, 0);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currLayer = layer.get(curr) ?? 0;
    for (const next of adj.get(curr) ?? []) {
      const nextLayer = Math.max(layer.get(next) ?? 0, currLayer + 1);
      layer.set(next, nextLayer);
      inDegree.set(next, (inDegree.get(next) ?? 1) - 1);
      if ((inDegree.get(next) ?? 0) <= 0) {
        queue.push(next);
      }
    }
  }

  for (const n of nodes) {
    if (!layer.has(n.id)) {
      layer.set(n.id, 0);
    }
  }

  const columns = new Map<number, NeoFlowNode[]>();
  for (const n of nodes) {
    const col = layer.get(n.id) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(n);
    columns.set(col, list);
  }

  const positions = new Map<string, { x: number; y: number }>();
  const colKeys = Array.from(columns.keys()).sort((a, b) => a - b);
  for (const colIdx of colKeys) {
    const colNodes = columns.get(colIdx) ?? [];
    colNodes.forEach((n, rowIdx) => {
      positions.set(n.id, {
        x: 60 + colIdx * 290,
        y: 60 + rowIdx * 155,
      });
    });
  }

  return positions;
}

function NeuralGraphCanvas({
  workspaceId,
  initialNodes,
  initialEdges,
  linkOptions,
  canEdit,
}: NeuralGraphClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const { fitView } = useReactFlow();

  const linkLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of linkOptions) {
      map.set(opt.id, opt.code ? `${opt.code}: ${opt.label}` : opt.label);
    }
    return map;
  }, [linkOptions]);

  const toFlowNodes = useCallback(
    (rows: GraphNodeRecord[], connectSrcId: string | null): NeoFlowNode[] =>
      rows.map((n) => ({
        id: n.id,
        type: "neoNode",
        position: { x: n.posX, y: n.posY },
        data: {
          label: n.label,
          nodeType: n.type,
          refId: n.refId,
          linkedLabel: n.refId ? (linkLabelMap.get(n.refId) ?? n.refId) : null,
          isConnectSource: connectSrcId === n.id,
        },
      })),
    [linkLabelMap]
  );

  const toFlowEdges = useCallback(
    (rows: GraphEdgeRecord[]): NeoFlowEdge[] =>
      rows.map((e) => ({
        id: e.id,
        source: e.sourceNodeId,
        target: e.targetNodeId,
        type: "neoEdge",
        data: { label: e.label },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "var(--ink)",
          width: 16,
          height: 16,
        },
      })),
    []
  );

  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<NeoFlowNode>(
    toFlowNodes(initialNodes, null)
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<NeoFlowEdge>(
    toFlowEdges(initialEdges)
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  // Sync incoming server updates from useWorkspaceSync
  const prevInitialNodesRef = useRef(initialNodes);
  const prevInitialEdgesRef = useRef(initialEdges);
  useEffect(() => {
    if (prevInitialNodesRef.current !== initialNodes) {
      prevInitialNodesRef.current = initialNodes;
      setNodes(toFlowNodes(initialNodes, connectSourceId));
    }
  }, [initialNodes, connectSourceId, setNodes, toFlowNodes]);

  useEffect(() => {
    setNodes((nds) =>
      nds.map((n) => ({
        ...n,
        data: {
          ...n.data,
          isConnectSource: connectSourceId === n.id,
        },
      }))
    );
  }, [connectSourceId, setNodes]);

  useEffect(() => {
    if (prevInitialEdgesRef.current !== initialEdges) {
      prevInitialEdgesRef.current = initialEdges;
      setEdges(toFlowEdges(initialEdges));
    }
  }, [initialEdges, setEdges, toFlowEdges]);

  // Add Node Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newNodeType, setNewNodeType] = useState<GraphNodeType>("hypothesis");
  const [newNodeLabel, setNewNodeLabel] = useState("");
  const [newNodeRefId, setNewNodeRefId] = useState("");
  const [creatingNode, setCreatingNode] = useState(false);

  // AI Synthesize Modal state
  const [synthesizeModalOpen, setSynthesizeModalOpen] = useState(false);
  const [synthesizePrompt, setSynthesizePrompt] = useState("");
  const [includeNotes, setIncludeNotes] = useState(true);
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthesizeError, setSynthesizeError] = useState<string | null>(null);

  // Inspector form state
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId]
  );

  const [editLabel, setEditLabel] = useState("");
  const [editType, setEditType] = useState<GraphNodeType>("hypothesis");
  const [editRefId, setEditRefId] = useState("");
  const [editEdgeLabel, setEditEdgeLabel] = useState("");
  const [savingInspector, setSavingInspector] = useState(false);

  const [prevSelectedNodeId, setPrevSelectedNodeId] = useState<string | null>(
    null
  );
  if (selectedNodeId !== prevSelectedNodeId) {
    setPrevSelectedNodeId(selectedNodeId);
    if (selectedNode) {
      setEditLabel(selectedNode.data.label);
      setEditType(selectedNode.data.nodeType);
      setEditRefId(selectedNode.data.refId ?? "");
    }
  }

  const [prevSelectedEdgeId, setPrevSelectedEdgeId] = useState<string | null>(
    null
  );
  if (selectedEdgeId !== prevSelectedEdgeId) {
    setPrevSelectedEdgeId(selectedEdgeId);
    if (selectedEdge) {
      setEditEdgeLabel(selectedEdge.data?.label ?? "");
    }
  }

  const handleNodeDragStop: OnNodeDrag<NeoFlowNode> = async (_evt, node) => {
    if (!canEdit) return;
    const res = await updateGraphNode({
      workspaceId,
      nodeId: node.id,
      posX: Math.round(node.position.x),
      posY: Math.round(node.position.y),
    });
    if (!res.ok) {
      pushToast({ title: "Position not saved", detail: res.error, kind: "info" });
    }
  };

  const handleConnect = async (connection: Connection) => {
    if (!canEdit) {
      pushToast({
        title: "Read-only role",
        detail: "Reviewers cannot modify graph edges.",
        kind: "info",
      });
      return;
    }
    if (!connection.source || !connection.target) return;
    const res = await createGraphEdge({
      workspaceId,
      sourceNodeId: connection.source,
      targetNodeId: connection.target,
      label: "supports",
    });
    if (!res.ok) {
      pushToast({ title: "Edge error", detail: res.error, kind: "info" });
      return;
    }
    if (res.id) {
      const newEdge: NeoFlowEdge = {
        id: res.id,
        source: connection.source,
        target: connection.target,
        type: "neoEdge",
        data: { label: "supports" },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: "var(--ink)",
          width: 16,
          height: 16,
        },
      };
      setEdges((eds) => [...eds, newEdge]);
      setSelectedEdgeId(res.id);
      setSelectedNodeId(null);
      pushToast({ title: "Edge connected", detail: "supports", kind: "success" });
    }
  };

  const handleNodeClick: NodeMouseHandler<NeoFlowNode> = async (_evt, node) => {
    if (connectMode) {
      if (!canEdit) return;
      if (!connectSourceId) {
        setConnectSourceId(node.id);
        pushToast({
          title: "Source selected",
          detail: "Now click a target node to connect.",
          kind: "info",
        });
        return;
      }
      if (connectSourceId === node.id) {
        setConnectSourceId(null);
        return;
      }
      await handleConnect({
        source: connectSourceId,
        target: node.id,
        sourceHandle: null,
        targetHandle: null,
      });
      setConnectSourceId(null);
      setConnectMode(false);
      return;
    }

    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
  };

  const handleCreateNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeLabel.trim()) return;
    setCreatingNode(true);
    const offset = (nodes.length % 5) * 40;
    const res = await createGraphNode({
      workspaceId,
      type: newNodeType,
      label: newNodeLabel.trim(),
      refId: newNodeRefId || null,
      posX: 140 + offset,
      posY: 100 + offset,
    });
    setCreatingNode(false);

    if (!res.ok) {
      pushToast({ title: "Could not add node", detail: res.error, kind: "info" });
      return;
    }

    if (res.id) {
      const refVal = newNodeRefId || null;
      const created: NeoFlowNode = {
        id: res.id,
        type: "neoNode",
        position: { x: 140 + offset, y: 100 + offset },
        data: {
          label: newNodeLabel.trim(),
          nodeType: newNodeType,
          refId: refVal,
          linkedLabel: refVal ? (linkLabelMap.get(refVal) ?? refVal) : null,
        },
      };
      setNodes((nds) => [...nds, created]);
      setSelectedNodeId(res.id);
      setSelectedEdgeId(null);
    }

    setNewNodeLabel("");
    setNewNodeRefId("");
    setAddModalOpen(false);
    pushToast({ title: "Node added", kind: "success" });
  };

  const handleSaveNodeInspector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !editLabel.trim()) return;
    setSavingInspector(true);
    const refVal = editRefId || null;
    const res = await updateGraphNode({
      workspaceId,
      nodeId: selectedNode.id,
      label: editLabel.trim(),
      type: editType,
      refId: refVal,
    });
    setSavingInspector(false);

    if (!res.ok) {
      pushToast({ title: "Update failed", detail: res.error, kind: "info" });
      return;
    }

    setNodes((nds) =>
      nds.map((n) =>
        n.id === selectedNode.id
          ? {
              ...n,
              data: {
                ...n.data,
                label: editLabel.trim(),
                nodeType: editType,
                refId: refVal,
                linkedLabel: refVal ? (linkLabelMap.get(refVal) ?? refVal) : null,
              },
            }
          : n
      )
    );
    pushToast({ title: "Node updated", kind: "success" });
  };

  const handleSaveEdgeInspector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEdge) return;
    setSavingInspector(true);
    const res = await updateGraphEdge({
      workspaceId,
      edgeId: selectedEdge.id,
      label: editEdgeLabel.trim() || "relates to",
    });
    setSavingInspector(false);

    if (!res.ok) {
      pushToast({ title: "Update failed", detail: res.error, kind: "info" });
      return;
    }

    setEdges((eds) =>
      eds.map((ed) =>
        ed.id === selectedEdge.id
          ? { ...ed, data: { ...ed.data, label: editEdgeLabel.trim() || "relates to" } }
          : ed
      )
    );
    pushToast({ title: "Edge updated", kind: "success" });
  };

  const handleDeleteSelected = async () => {
    if (!canEdit) return;
    if (selectedNode) {
      const res = await deleteGraphNode({
        workspaceId,
        nodeId: selectedNode.id,
      });
      if (!res.ok) {
        pushToast({ title: "Delete failed", detail: res.error, kind: "info" });
        return;
      }
      setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
      setEdges((eds) =>
        eds.filter(
          (ed) => ed.source !== selectedNode.id && ed.target !== selectedNode.id
        )
      );
      setSelectedNodeId(null);
      pushToast({ title: "Node deleted", kind: "success" });
    } else if (selectedEdge) {
      const res = await deleteGraphEdge({
        workspaceId,
        edgeId: selectedEdge.id,
      });
      if (!res.ok) {
        pushToast({ title: "Delete failed", detail: res.error, kind: "info" });
        return;
      }
      setEdges((eds) => eds.filter((ed) => ed.id !== selectedEdge.id));
      setSelectedEdgeId(null);
      pushToast({ title: "Edge deleted", kind: "success" });
    }
  };

  const handleAutoLayout = async () => {
    if (nodes.length === 0) return;
    const layoutMap = computeAutoLayout(nodes, edges);
    const updatedNodes = nodes.map((n) => {
      const pos = layoutMap.get(n.id);
      return pos ? { ...n, position: pos } : n;
    });
    setNodes(updatedNodes);

    if (canEdit) {
      const positions = updatedNodes.map((n) => ({
        id: n.id,
        posX: Math.round(n.position.x),
        posY: Math.round(n.position.y),
      }));
      await updateGraphNodePositions({ workspaceId, positions });
    }

    window.requestAnimationFrame(() => {
      fitView({ padding: 0.2, duration: 280 });
    });
    pushToast({ title: "Graph auto-arranged", kind: "success" });
  };

  const handleSynthesizeGraph = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = synthesizePrompt.trim();
    if (!canEdit || trimmed.length < 4 || synthesizing) return;

    setSynthesizing(true);
    setSynthesizeError(null);

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "generate_graph",
          prompt: trimmed,
          includeNotes,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        createdNodes?: number;
        createdEdges?: number;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setSynthesizeError(data.error ?? "Failed to synthesize graph.");
        return;
      }

      pushToast({
        title: "Graph synthesized",
        detail: `Added ${pluralize(data.createdNodes ?? 0, "node")} & ${pluralize(data.createdEdges ?? 0, "edge")}`,
        kind: "success",
      });
      setSynthesizePrompt("");
      setSynthesizeModalOpen(false);
      router.refresh();
    } catch {
      setSynthesizeError("Network error while synthesizing graph.");
    } finally {
      setSynthesizing(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Neural Graph View
          </h1>
          <p className="font-mono text-[11px] text-ink-muted uppercase tracking-wider mt-0.5">
            {pluralize(nodes.length, "node")} · {pluralize(edges.length, "edge")} · drag to arrange, click to inspect
          </p>
        </div>
        <div className="flex items-center gap-2">
          <NeoBadge variant="inset">
            {canEdit ? "INTERACTIVE" : "READ ONLY"}
          </NeoBadge>
        </div>
      </div>

      {/* Main Canvas + Inspector */}
      <div className="relative flex flex-col gap-4">
        <div className="relative neo-inset h-[calc(100vh-12.5rem)] min-h-[540px] w-full overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={handleNodeDragStop}
          onConnect={handleConnect}
          onNodeClick={handleNodeClick}
          onEdgeClick={(_evt, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedNodeId(null);
          }}
          onPaneClick={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
            if (connectMode) {
              setConnectSourceId(null);
            }
          }}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          nodesDraggable={canEdit}
          nodesConnectable={canEdit}
          fitView
          fitViewOptions={{ padding: 0.22 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1.25}
            color="var(--ink-muted)"
          />
          <Controls
            showInteractive={false}
            className="!bg-surface !border-[1.5px] !border-ink !rounded-[10px] !shadow-[0_2px_0_var(--ink)] [&>button]:!bg-surface [&>button]:!border-b [&>button]:!border-hairline [&>button]:!text-ink [&>button:hover]:!bg-inset"
          />
        </ReactFlow>

        {/* Floating Neo-Raised Toolbar */}
        <div className="absolute top-3 left-3 z-10 neo-raised px-2 py-1.5 flex flex-wrap items-center gap-1.5">
          {canEdit && (
            <>
              <NeoButton
                size="sm"
                onClick={() => setAddModalOpen(true)}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                Add Node
              </NeoButton>
              <NeoButton
                size="sm"
                variant={connectMode ? "primary" : "secondary"}
                className={cn(connectMode && "neo-pressed")}
                onClick={() => {
                  setConnectMode((prev) => !prev);
                  setConnectSourceId(null);
                }}
              >
                <GitCommitHorizontal className="w-3.5 h-3.5" strokeWidth={2} />
                {connectMode
                  ? connectSourceId
                    ? "Pick Target..."
                    : "Pick Source..."
                  : "Connect"}
              </NeoButton>
            </>
          )}
          {canEdit && (
            <NeoButton size="sm" variant="secondary" onClick={handleAutoLayout}>
              <LayoutGrid className="w-3.5 h-3.5" strokeWidth={2} />
              Auto-Layout
            </NeoButton>
          )}
          {canEdit && (
            <NeoButton
              size="sm"
              variant="secondary"
              onClick={() => {
                setSynthesizeError(null);
                setSynthesizeModalOpen(true);
              }}
              title="Synthesize nodes & edges with Gemini"
            >
              <span aria-hidden="true">✦</span>
              <span>AI Synthesize</span>
            </NeoButton>
          )}
          {canEdit && (selectedNode || selectedEdge) && (
            <NeoButton
              size="sm"
              variant="ghost"
              onClick={handleDeleteSelected}
              title="Delete selected item"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
              Delete
            </NeoButton>
          )}
        </div>
        </div>

        {/* Right Inspector Panel (docked below canvas on < lg, floating right on lg+) */}
        {(selectedNode || selectedEdge) && (
          <aside className="w-full neo-raised p-4 space-y-3 lg:absolute lg:top-3 lg:right-3 lg:z-10 lg:w-[290px] lg:max-w-[calc(100%-1.5rem)]">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-hairline">
              <div className="flex items-center gap-2">
                <NeoBadge variant="ink">
                  {selectedNode ? "NODE INSPECTOR" : "EDGE INSPECTOR"}
                </NeoBadge>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedNodeId(null);
                  setSelectedEdgeId(null);
                }}
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-ink hover:bg-inset/70 transition-colors cursor-pointer"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            {selectedNode && (
              <form onSubmit={handleSaveNodeInspector} className="space-y-3">
                <div>
                  <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Label
                  </label>
                  <NeoInput
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    disabled={!canEdit}
                    required
                  />
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Node Type
                  </label>
                  <NeoSelect
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as GraphNodeType)}
                    disabled={!canEdit}
                  >
                    <optgroup label="Research">
                      <option value="hypothesis">Hypothesis</option>
                      <option value="paper">Paper</option>
                      <option value="dataset">Dataset</option>
                      <option value="task">Task</option>
                    </optgroup>
                    <optgroup label="Engineering">
                      <option value="service">Service</option>
                      <option value="api">API</option>
                      <option value="spec">Spec</option>
                      <option value="bug">Bug</option>
                    </optgroup>
                  </NeoSelect>
                </div>
                <div>
                  <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Linked Task / Reference
                  </label>
                  <NeoSelect
                    value={editRefId}
                    onChange={(e) => setEditRefId(e.target.value)}
                    disabled={!canEdit}
                  >
                    <option value="">None</option>
                    <optgroup label="Workspace Tasks">
                      {linkOptions
                        .filter((o) => o.kind === "task")
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.code ? `${o.code} — ${o.label}` : o.label}
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Reference Vault">
                      {linkOptions
                        .filter((o) => o.kind === "reference")
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label}
                          </option>
                        ))}
                    </optgroup>
                  </NeoSelect>
                </div>
                {canEdit && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <NeoButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleDeleteSelected}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                      Delete
                    </NeoButton>
                    <NeoButton type="submit" size="sm" loading={savingInspector}>
                      Save Node
                    </NeoButton>
                  </div>
                )}
              </form>
            )}

            {selectedEdge && (
              <form onSubmit={handleSaveEdgeInspector} className="space-y-3">
                <div>
                  <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Relationship Label
                  </label>
                  <NeoInput
                    value={editEdgeLabel}
                    onChange={(e) => setEditEdgeLabel(e.target.value)}
                    placeholder="supports, contradicts, uses..."
                    disabled={!canEdit}
                  />
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-1">
                    {EDGE_LABEL_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setEditEdgeLabel(preset)}
                        className={cn(
                          "px-2 py-0.5 rounded-full font-mono text-[11px] border border-ink cursor-pointer transition-colors",
                          editEdgeLabel === preset
                            ? "bg-ink text-surface"
                            : "bg-inset text-ink hover:bg-pressed"
                        )}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
                {canEdit && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <NeoButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleDeleteSelected}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                      Delete
                    </NeoButton>
                    <NeoButton type="submit" size="sm" loading={savingInspector}>
                      Save Edge
                    </NeoButton>
                  </div>
                )}
              </form>
            )}
          </aside>
        )}
      </div>

      {/* Add Node Modal */}
      <NeoModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Graph Node"
        subtitle="RESEARCH & ENGINEERING NODES"
      >
        <form onSubmit={handleCreateNode} className="space-y-4">
          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
              Node Type
            </label>
            <NeoSelect
              value={newNodeType}
              onChange={(e) => setNewNodeType(e.target.value as GraphNodeType)}
            >
              <optgroup label="Research">
                <option value="hypothesis">Hypothesis</option>
                <option value="paper">Paper</option>
                <option value="dataset">Dataset</option>
                <option value="task">Task</option>
              </optgroup>
              <optgroup label="Engineering">
                <option value="service">Service</option>
                <option value="api">API</option>
                <option value="spec">Spec</option>
                <option value="bug">Bug</option>
              </optgroup>
            </NeoSelect>
          </div>
          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
              Node Label
            </label>
            <NeoInput
              value={newNodeLabel}
              onChange={(e) => setNewNodeLabel(e.target.value)}
              placeholder="e.g., Sparse Autoencoder L1 Penalty"
              required
            />
          </div>
          <div>
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
              Link Existing Task or Reference (Optional)
            </label>
            <NeoSelect
              value={newNodeRefId}
              onChange={(e) => setNewNodeRefId(e.target.value)}
            >
              <option value="">None</option>
              <optgroup label="Workspace Tasks">
                {linkOptions
                  .filter((o) => o.kind === "task")
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.code ? `${o.code} — ${o.label}` : o.label}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Reference Vault">
                {linkOptions
                  .filter((o) => o.kind === "reference")
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            </NeoSelect>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <NeoButton
              type="button"
              variant="secondary"
              onClick={() => setAddModalOpen(false)}
            >
              Cancel
            </NeoButton>
            <NeoButton type="submit" loading={creatingNode}>
              Create Node
            </NeoButton>
          </div>
        </form>
      </NeoModal>

      {/* AI Synthesize Graph Modal */}
      <NeoModal
        open={synthesizeModalOpen}
        onClose={() => {
          if (!synthesizing) setSynthesizeModalOpen(false);
        }}
        title="AI Graph Synthesis"
        subtitle="POWERED BY GEMINI"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSynthesizeGraph} className="space-y-4">
          <div>
            <label
              htmlFor="ai-graph-prompt"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1"
            >
              Synthesis Prompt
            </label>
            <NeoTextarea
              id="ai-graph-prompt"
              data-autofocus
              rows={4}
              maxLength={1000}
              disabled={synthesizing}
              value={synthesizePrompt}
              onChange={(e) => setSynthesizePrompt(e.target.value)}
              placeholder="e.g., Map our sparse autoencoder training pipeline, evaluation dataset, and API endpoints..."
              required
            />
          </div>

          <label className="neo-inset px-3 py-2.5 flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeNotes}
              disabled={synthesizing}
              onChange={(e) => setIncludeNotes(e.target.checked)}
              className="w-4 h-4 accent-ink cursor-pointer shrink-0"
            />
            <span className="font-sans text-xs font-medium text-ink">
              Use Lab Notes as context
            </span>
          </label>

          {synthesizeError && (
            <div
              role="alert"
              className="neo-inset px-3 py-2 border-[#B42318] text-xs font-mono text-[#B42318] dark:text-[#F4A19D]"
            >
              {synthesizeError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <NeoButton
              type="button"
              variant="secondary"
              disabled={synthesizing}
              onClick={() => setSynthesizeModalOpen(false)}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="submit"
              loading={synthesizing}
              disabled={synthesizing || synthesizePrompt.trim().length < 4}
            >
              <span aria-hidden="true">✦</span>
              <span>Synthesize Graph</span>
            </NeoButton>
          </div>
        </form>
      </NeoModal>
    </div>
  );
}

export function NeuralGraphClient(props: NeuralGraphClientProps) {
  return (
    <ReactFlowProvider>
      <NeuralGraphCanvas {...props} />
    </ReactFlowProvider>
  );
}

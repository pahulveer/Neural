"use client";

import React, { useState } from "react";

import type { GraphNodeType } from "@/components/graph/types";

export interface PreviewGraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  posX: number;
  posY: number;
  isActive: boolean;
}

export interface PreviewGraphEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  label: string;
}

interface NeuralGraphPreviewProps {
  nodes: PreviewGraphNode[];
  edges: PreviewGraphEdge[];
}

export function NeuralGraphPreview({ nodes, edges }: NeuralGraphPreviewProps) {
  const defaultActive =
    nodes.find((n) => n.isActive)?.id ?? nodes[0]?.id ?? "";
  const [selectedId, setSelectedId] = useState<string>(defaultActive);

  const activeNode =
    nodes.find((n) => n.id === selectedId) ?? nodes[0] ?? null;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="neo-inset overflow-hidden flex flex-col justify-between">
      <svg
        viewBox="0 0 550 206"
        className="w-full h-[176px] select-none"
        role="img"
        aria-label="Research knowledge graph preview"
      >
        {/* Thin charcoal ink edges */}
        {edges.map((edge) => {
          const from = nodeMap.get(edge.sourceNodeId);
          const to = nodeMap.get(edge.targetNodeId);
          if (!from || !to) return null;
          const isHighlighted =
            edge.sourceNodeId === activeNode?.id ||
            edge.targetNodeId === activeNode?.id;

          return (
            <line
              key={edge.id}
              x1={from.posX}
              y1={from.posY}
              x2={to.posX}
              y2={to.posY}
              stroke="var(--ink)"
              strokeWidth={isHighlighted ? 1.5 : 1}
              strokeOpacity={isHighlighted ? 0.85 : 0.45}
            />
          );
        })}

        {/* Raised circular & square nodes */}
        {nodes.map((node) => {
          const isActive = node.id === activeNode?.id;
          const isSquare =
            node.type === "hypothesis" ||
            node.type === "paper" ||
            node.type === "service" ||
            node.type === "spec";
          return (
            <g
              key={node.id}
              onClick={() => setSelectedId(node.id)}
              className="cursor-pointer"
            >
              {isSquare ? (
                <>
                  <rect
                    x={node.posX - (isActive ? 7.5 : 6)}
                    y={node.posY - (isActive ? 7.5 : 6) + 1.5}
                    width={isActive ? 15 : 12}
                    height={isActive ? 15 : 12}
                    rx={3}
                    fill="var(--ink)"
                    fillOpacity={0.22}
                  />
                  <rect
                    x={node.posX - (isActive ? 7.5 : 6)}
                    y={node.posY - (isActive ? 7.5 : 6)}
                    width={isActive ? 15 : 12}
                    height={isActive ? 15 : 12}
                    rx={3}
                    fill={isActive ? "var(--ink)" : "var(--bg-surface)"}
                    stroke="var(--ink)"
                    strokeWidth={1.5}
                  />
                </>
              ) : (
                <>
                  <circle
                    cx={node.posX}
                    cy={node.posY + 1.5}
                    r={isActive ? 7.5 : 5.5}
                    fill="var(--ink)"
                    fillOpacity={0.22}
                  />
                  <circle
                    cx={node.posX}
                    cy={node.posY}
                    r={isActive ? 7.5 : 5.5}
                    fill={isActive ? "var(--ink)" : "var(--bg-surface)"}
                    stroke="var(--ink)"
                    strokeWidth={1.5}
                  />
                </>
              )}
              <title>{`${node.type.toUpperCase()}: ${node.label}`}</title>
            </g>
          );
        })}
      </svg>

      {/* Clean inline node readout */}
      <div className="px-3.5 py-2 border-t border-hairline bg-surface/85 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {activeNode ? (
            <>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted shrink-0">
                {activeNode.type}
              </span>
              <span className="font-sans text-xs font-medium text-ink truncate">
                {activeNode.label}
              </span>
            </>
          ) : (
            <span className="font-mono text-[10px] text-ink-muted">
              No graph nodes yet
            </span>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-3 font-mono text-[9px] uppercase tracking-wider text-ink-muted shrink-0">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 border border-ink bg-surface rounded-[2px] inline-block" />{" "}
            Hyp / Paper
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full border border-ink bg-surface inline-block" />{" "}
            Data / Task
          </span>
        </div>
      </div>
    </div>
  );
}

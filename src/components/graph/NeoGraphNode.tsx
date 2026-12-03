"use client";

import React from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import {
  BookOpen,
  Bug,
  CheckSquare,
  Database,
  FileCode2,
  Lightbulb,
  Link2,
  Server,
  Webhook,
} from "lucide-react";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { cn } from "@/lib/utils";
import type { GraphNodeType } from "./types";

export interface NeoGraphNodeData extends Record<string, unknown> {
  label: string;
  nodeType: GraphNodeType;
  refId: string | null;
  linkedLabel?: string | null;
  isConnectSource?: boolean;
}

export type NeoFlowNode = Node<NeoGraphNodeData, "neoNode">;

const TYPE_META: Record<
  GraphNodeType,
  { badge: string; Icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }
> = {
  hypothesis: { badge: "HYPOTHESIS", Icon: Lightbulb },
  paper: { badge: "PAPER", Icon: BookOpen },
  dataset: { badge: "DATASET", Icon: Database },
  task: { badge: "TASK", Icon: CheckSquare },
  service: { badge: "SERVICE", Icon: Server },
  api: { badge: "API", Icon: Webhook },
  spec: { badge: "SPEC", Icon: FileCode2 },
  bug: { badge: "BUG", Icon: Bug },
};

export function NeoGraphNode({
  data,
  selected,
  dragging,
}: NodeProps<NeoFlowNode>) {
  const meta = TYPE_META[data.nodeType] ?? TYPE_META.hypothesis;
  const Icon = meta.Icon;

  return (
    <div
      className={cn(
        "w-[228px] px-3.5 py-3 transition-shadow duration-150 select-none",
        selected || dragging ? "neo-raised-lg" : "neo-raised",
        data.isConnectSource && "ring-2 ring-ink ring-offset-2 ring-offset-inset"
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!w-[14px] !h-[14px] !bg-surface !border-[1.5px] !border-ink transition-shadow hover:!ring-4 hover:!ring-ink/20"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-[14px] !h-[14px] !bg-ink !border-[1.5px] !border-ink transition-shadow hover:!ring-4 hover:!ring-ink/20"
      />

      <div className="flex items-center justify-between gap-2 mb-2">
        <NeoBadge
          variant={selected ? "ink" : "inset"}
          className="px-2 py-0.5 text-[11px]"
        >
          {meta.badge}
        </NeoBadge>
        <span className="w-6 h-6 rounded-[6px] bg-inset border border-hairline flex items-center justify-center shrink-0">
          <Icon className="w-3.5 h-3.5 text-ink" strokeWidth={2} />
        </span>
      </div>

      <p className="font-sans text-[13px] font-bold text-ink leading-snug line-clamp-3">
        {data.label}
      </p>

      {data.linkedLabel && (
        <div className="mt-2 pt-2 border-t border-hairline flex items-center gap-1.5 min-w-0">
          <Link2 className="w-3 h-3 text-ink-muted shrink-0" strokeWidth={2} />
          <span className="font-mono text-[11px] text-ink-muted truncate">
            {data.linkedLabel}
          </span>
        </div>
      )}
    </div>
  );
}

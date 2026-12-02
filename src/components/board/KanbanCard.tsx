"use client";

import React, { useRef } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, MessageSquare } from "lucide-react";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { NeoAvatar } from "@/components/ui/NeoAvatar";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { cn } from "@/lib/utils";
import type { BoardTask } from "./types";

interface KanbanCardProps {
  task: BoardTask;
  canDrag: boolean;
  isPulseActive: boolean;
  onSelect: (task: BoardTask) => void;
}

export function KanbanCard({
  task,
  canDrag,
  isPulseActive,
  onSelect,
}: KanbanCardProps) {
  const { isReducedEffects } = useAppPreferences();
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    disabled: !canDrag,
    data: { type: "task", task },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onPointerDown={(e) => {
        pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        listeners?.onPointerDown?.(e);
      }}
      onClick={(e) => {
        if (isDragging) return;
        const start = pointerDownPosRef.current;
        pointerDownPosRef.current = null;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) {
          return;
        }
        onSelect(task);
      }}
      className={cn(
        "neo-raised p-3.5 select-none transition-transform duration-100",
        canDrag ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        isDragging && "opacity-35",
        isPulseActive && !isReducedEffects && "animate-neo-pulse"
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          {canDrag && (
            <GripVertical
              className="w-3.5 h-3.5 text-ink-muted/70 shrink-0"
              strokeWidth={2}
              aria-hidden="true"
            />
          )}
          <span className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted">
            {task.code}
          </span>
        </div>
        {task.priority === "high" && (
          <NeoBadge variant="ink">HIGH</NeoBadge>
        )}
        {task.priority === "low" && (
          <NeoBadge variant="inset">LOW</NeoBadge>
        )}
      </div>

      <p className="text-[13px] font-medium text-ink leading-snug line-clamp-2 mb-3">
        {task.title}
      </p>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-hairline">
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
          <MessageSquare className="w-3.5 h-3.5" strokeWidth={2} />
          <span>{task.commentCount}</span>
        </span>

        <NeoAvatar
          initials={task.assigneeInitials}
          title={task.assigneeName}
          size="sm"
        />
      </div>
    </div>
  );
}

export function KanbanCardOverlay({ task }: { task: BoardTask }) {
  return (
    <div className="neo-raised-lg p-3.5 rotate-[1.5deg] cursor-grabbing w-[272px]">
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <GripVertical
            className="w-3.5 h-3.5 text-ink-muted/70 shrink-0"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted">
            {task.code}
          </span>
        </div>
        {task.priority === "high" && <NeoBadge variant="ink">HIGH</NeoBadge>}
      </div>

      <p className="text-[13px] font-medium text-ink leading-snug line-clamp-2 mb-3">
        {task.title}
      </p>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-hairline">
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
          <MessageSquare className="w-3.5 h-3.5" strokeWidth={2} />
          <span>{task.commentCount}</span>
        </span>

        <NeoAvatar initials={task.assigneeInitials} size="sm" />
      </div>
    </div>
  );
}

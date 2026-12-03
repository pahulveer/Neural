"use client";

import React, { useRef } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Bug, FileCode2, GripVertical, MessageSquare, Sparkles } from "lucide-react";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { NeoAvatar } from "@/components/ui/NeoAvatar";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { cn } from "@/lib/utils";
import type { BoardTask, TaskType } from "./types";

const TYPE_BADGE_META: Record<
  Exclude<TaskType, "task">,
  {
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    className: string;
  }
> = {
  bug: {
    label: "BUG",
    Icon: Bug,
    className:
      "bg-[#F4E6E4] text-[#7D2B24] border-[#96423A] dark:bg-[#2C1D1B] dark:text-[#E59E96] dark:border-[#9E4A42]",
  },
  spec: {
    label: "SPEC",
    Icon: FileCode2,
    className:
      "bg-[#E6ECF2] text-[#2B4C6F] border-[#3B5E85] dark:bg-[#1E2630] dark:text-[#9FC0E3] dark:border-[#537AA6]",
  },
  feature: {
    label: "FEATURE",
    Icon: Sparkles,
    className:
      "bg-[#E4EDE7] text-[#224B36] border-[#2E5E45] dark:bg-[#1B2921] dark:text-[#98CFB0] dark:border-[#3D7A5B]",
  },
};

function TaskTypeBadge({ type }: { type: TaskType }) {
  if (type === "task") return null;
  const meta = TYPE_BADGE_META[type];
  const Icon = meta.Icon;
  return (
    <NeoBadge
      className={cn(
        "px-1.5 py-0.5 text-[10px] gap-1 shadow-[0_1px_0_var(--ink)]",
        meta.className
      )}
    >
      <Icon className="w-3 h-3 shrink-0" strokeWidth={2} />
      <span>{meta.label}</span>
    </NeoBadge>
  );
}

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
        <div className="flex items-center gap-1.5">
          <TaskTypeBadge type={task.type} />
          {task.priority === "high" && (
            <NeoBadge variant="ink">HIGH</NeoBadge>
          )}
          {task.priority === "low" && (
            <NeoBadge variant="inset">LOW</NeoBadge>
          )}
        </div>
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
        <div className="flex items-center gap-1.5">
          <TaskTypeBadge type={task.type} />
          {task.priority === "high" && <NeoBadge variant="ink">HIGH</NeoBadge>}
        </div>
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

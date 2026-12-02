"use client";

import React from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { cn } from "@/lib/utils";
import { KanbanCard } from "./KanbanCard";
import type { BoardTask, TaskStatus } from "./types";

interface KanbanColumnProps {
  id: TaskStatus;
  label: string;
  tasks: BoardTask[];
  canDrag: boolean;
  pulseTaskId: string | null;
  onSelectTask: (task: BoardTask) => void;
}

export function KanbanColumn({
  id,
  label,
  tasks,
  canDrag,
  pulseTaskId,
  onSelectTask,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "neo-inset rounded-[12px] flex flex-col min-h-[440px] transition-colors",
        isOver && "bg-pressed"
      )}
    >
      <header className="px-4 py-3 border-b border-hairline flex items-center justify-between gap-2">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink">
          {label}
        </h2>
        <NeoBadge variant="raised">
          {String(tasks.length).padStart(2, "0")}
        </NeoBadge>
      </header>

      <div className="p-3 flex-1 space-y-3">
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.length === 0 ? (
            <div className="h-24 border border-dashed border-hairline rounded-[8px] flex items-center justify-center font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              Drop card here
            </div>
          ) : (
            tasks.map((task) => (
              <KanbanCard
                key={task.id}
                task={task}
                canDrag={canDrag}
                isPulseActive={pulseTaskId === task.id}
                onSelect={onSelectTask}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}

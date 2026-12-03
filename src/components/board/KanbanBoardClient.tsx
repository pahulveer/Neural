"use client";

import React, { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Plus, Search } from "lucide-react";
import { createTask, moveTask } from "@/app/actions/tasks";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoInput, NeoSelect, NeoTextarea } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import { cn } from "@/lib/utils";
import { KanbanColumn } from "./KanbanColumn";
import { KanbanCardOverlay } from "./KanbanCard";
import { TaskDetailDrawer } from "./TaskDetailDrawer";
import {
  BOARD_COLUMNS,
  type BoardComment,
  type BoardMember,
  type BoardTask,
  type MemberRole,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from "./types";

interface KanbanBoardClientProps {
  workspaceId: string;
  initialTasks: BoardTask[];
  comments: BoardComment[];
  members: BoardMember[];
  currentUserId: string;
  currentUserRole: MemberRole;
  initialSelectedTaskId?: string | null;
}

export function KanbanBoardClient({
  workspaceId,
  initialTasks,
  comments,
  members,
  currentUserId,
  currentUserRole,
  initialSelectedTaskId = null,
}: KanbanBoardClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState<BoardTask[]>(initialTasks);
  const [activeTask, setActiveTask] = useState<BoardTask | null>(null);
  const [dragOriginStatus, setDragOriginStatus] = useState<TaskStatus | null>(
    null
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    initialSelectedTaskId
  );
  const [pulseTaskId, setPulseTaskId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>(
    "all"
  );
  const [typeFilter, setTypeFilter] = useState<"all" | TaskType>("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");

  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newType, setNewType] = useState<TaskType>("task");
  const [newStatus, setNewStatus] = useState<TaskStatus>("backlog");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");
  const [newAssigneeId, setNewAssigneeId] = useState(currentUserId);
  const [newError, setNewError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dragSnapshotRef = useRef<BoardTask[] | null>(null);
  const [prevInitialTasks, setPrevInitialTasks] = useState(initialTasks);
  if (initialTasks !== prevInitialTasks && !activeTask && !isPending) {
    setPrevInitialTasks(initialTasks);
    setTasks(initialTasks);
  }

  const canEdit = currentUserRole !== "REVIEWER";
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const triggerPulse = (taskId: string) => {
    setPulseTaskId(taskId);
    window.setTimeout(() => {
      setPulseTaskId((prev) => (prev === taskId ? null : prev));
    }, 500);
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      if (typeFilter !== "all" && t.type !== typeFilter) {
        return false;
      }
      if (assigneeFilter !== "all" && t.assigneeUserId !== assigneeFilter) {
        return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter, typeFilter, assigneeFilter]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const findContainer = (id: string): TaskStatus | null => {
    if (BOARD_COLUMNS.some((c) => c.id === id)) {
      return id as TaskStatus;
    }
    const found = tasks.find((t) => t.id === id);
    return found?.status ?? null;
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    const found = tasks.find((t) => t.id === id) ?? null;
    dragSnapshotRef.current = tasks;
    setActiveTask(found);
    setDragOriginStatus(found?.status ?? null);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId);
    if (!activeContainer || !overContainer || activeContainer === overContainer) {
      return;
    }

    setTasks((prev) =>
      prev.map((t) =>
        t.id === activeId ? { ...t, status: overContainer } : t
      )
    );
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const previousTasks = dragSnapshotRef.current;
    const originStatus = dragOriginStatus;
    dragSnapshotRef.current = null;
    setActiveTask(null);
    setDragOriginStatus(null);

    if (!over) {
      if (previousTasks) setTasks(previousTasks);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);

    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId);
    if (!activeContainer || !overContainer) {
      if (previousTasks) setTasks(previousTasks);
      return;
    }

    let nextTasks = tasks;
    if (activeContainer === overContainer) {
      const colTasks = tasks.filter((t) => t.status === overContainer);
      const oldIndex = colTasks.findIndex((t) => t.id === activeId);
      const newIndex = colTasks.findIndex((t) => t.id === overId);

      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        const reorderedCol = arrayMove(colTasks, oldIndex, newIndex);
        const otherTasks = tasks.filter((t) => t.status !== overContainer);
        nextTasks = [...otherTasks, ...reorderedCol];
        setTasks(nextTasks);
      }
    }

    const orderedIds = nextTasks
      .filter((t) => t.status === overContainer)
      .map((t) => t.id);

    if (orderedIds.length > 0) {
      startTransition(async () => {
        const res = await moveTask({
          workspaceId,
          taskId: activeId,
          targetStatus: overContainer,
          orderedTaskIds: orderedIds,
        });
        if (!res.ok) {
          if (previousTasks) {
            setTasks(previousTasks);
          }
          pushToast({
            title: "Could not move task",
            detail: res.error,
            kind: "info",
          });
          return;
        }
        if (overContainer === "done" && originStatus !== "done") {
          const moved = nextTasks.find((t) => t.id === activeId);
          triggerPulse(activeId);
          pushToast({
            title: `${moved?.code ?? "Task"} completed`,
            detail: moved?.title,
            kind: "success",
          });
        }
        router.refresh();
      });
    }
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    setNewError(null);
    startTransition(async () => {
      const res = await createTask({
        workspaceId,
        title: newTitle,
        description: newDesc,
        type: newType,
        status: newStatus,
        priority: newPriority,
        assigneeUserId: newAssigneeId,
      });
      if (!res.ok) {
        setNewError(res.error);
        return;
      }
      pushToast({ title: "Task created", detail: newTitle, kind: "success" });
      setNewTaskOpen(false);
      setNewTitle("");
      setNewDesc("");
      setNewType("task");
      setNewStatus("backlog");
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {/* Compact Editorial Top Filter Bar */}
      <div className="pb-3.5 border-b border-hairline flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-2.5"
              strokeWidth={2}
            />
            <NeoInput
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter NR-104 or title..."
              className="w-52 pl-8 py-1.5 text-xs"
            />
          </div>

          <div
            className="neo-inset p-0.5 flex items-center gap-0.5"
            role="group"
            aria-label="Filter by priority"
          >
            {(["all", "high", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={cn(
                  "px-2.5 py-1 rounded-[6px] font-mono text-[11px] font-semibold uppercase tracking-wider transition-all cursor-pointer",
                  priorityFilter === p
                    ? "neo-raised text-ink"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <div
            className="neo-inset p-0.5 flex items-center gap-0.5"
            role="group"
            aria-label="Filter by type"
          >
            {(["all", "task", "bug", "spec", "feature"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={cn(
                  "px-2.5 py-1 rounded-[6px] font-mono text-[11px] font-semibold uppercase tracking-wider transition-all cursor-pointer",
                  typeFilter === t
                    ? "neo-raised text-ink"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {t}
              </button>
            ))}
          </div>

          <NeoSelect
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="w-48 py-1.5 font-mono text-[11px]"
          >
            <option value="all">All Assignees</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name} (@{m.username})
              </option>
            ))}
          </NeoSelect>
        </div>

        <div className="flex items-center gap-2.5">
          {!canEdit && (
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
              READ-ONLY DRAG · REVIEWER MODE
            </span>
          )}
          {canEdit && (
            <NeoButton
              variant="primary"
              size="sm"
              onClick={() => setNewTaskOpen(true)}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>New Task</span>
            </NeoButton>
          )}
        </div>
      </div>

      {/* 4-Column Kanban Grid */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {BOARD_COLUMNS.map((col) => (
            <KanbanColumn
              key={col.id}
              id={col.id}
              label={col.label}
              tasks={filteredTasks.filter((t) => t.status === col.id)}
              canDrag={canEdit}
              pulseTaskId={pulseTaskId}
              onSelectTask={(task) => setSelectedTaskId(task.id)}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask ? <KanbanCardOverlay task={activeTask} /> : null}
        </DragOverlay>
      </DndContext>

      {/* Task Detail Slide-Over Drawer */}
      <TaskDetailDrawer
        workspaceId={workspaceId}
        task={selectedTask}
        comments={comments}
        members={members}
        currentUserId={currentUserId}
        currentUserRole={currentUserRole}
        onClose={() => setSelectedTaskId(null)}
        onTriggerPulse={triggerPulse}
      />

      {/* New Task Modal */}
      <NeoModal
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        title="New Research Task"
        subtitle="ADD TO BACKLOG"
      >
        <form onSubmit={handleCreateTask} className="space-y-3.5">
          <div>
            <label
              htmlFor="nt-title"
              className="block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
            >
              Title
            </label>
            <NeoInput
              id="nt-title"
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Run Layer-8 induction head probe"
            />
          </div>

          <div>
            <label
              htmlFor="nt-desc"
              className="block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
            >
              Description
            </label>
            <NeoTextarea
              id="nt-desc"
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional protocol notes..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="nt-type"
                className="block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Type
              </label>
              <NeoSelect
                id="nt-type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as TaskType)}
              >
                <option value="task">Task</option>
                <option value="bug">Bug</option>
                <option value="spec">Spec</option>
                <option value="feature">Feature</option>
              </NeoSelect>
            </div>

            <div>
              <label
                htmlFor="nt-status"
                className="block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Status
              </label>
              <NeoSelect
                id="nt-status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
              >
                <option value="backlog">Backlog</option>
                <option value="in_progress">In Progress</option>
                <option value="review">In Review</option>
                <option value="done">Done</option>
              </NeoSelect>
            </div>

            <div>
              <label
                htmlFor="nt-priority"
                className="block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Priority
              </label>
              <NeoSelect
                id="nt-priority"
                value={newPriority}
                onChange={(e) =>
                  setNewPriority(e.target.value as TaskPriority)
                }
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </NeoSelect>
            </div>

            <div>
              <label
                htmlFor="nt-assignee"
                className="block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1"
              >
                Assignee
              </label>
              <NeoSelect
                id="nt-assignee"
                value={newAssigneeId}
                onChange={(e) => setNewAssigneeId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </NeoSelect>
            </div>
          </div>

          {newError && (
            <p className="font-mono text-xs text-ink font-semibold" role="alert">
              {newError}
            </p>
          )}

          <div className="pt-2 border-t border-hairline flex justify-end gap-2">
            <NeoButton
              variant="secondary"
              size="sm"
              onClick={() => setNewTaskOpen(false)}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="submit"
              variant="primary"
              size="sm"
              loading={isPending}
            >
              Create Task
            </NeoButton>
          </div>
        </form>
      </NeoModal>
    </div>
  );
}

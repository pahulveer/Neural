"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, RotateCcw, Send, Trash2, X } from "lucide-react";
import {
  addTaskComment,
  deleteTask,
  reviewTask,
  updateTask,
} from "@/app/actions/tasks";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoAvatar } from "@/components/ui/NeoAvatar";
import { NeoInput, NeoSelect, NeoTextarea } from "@/components/ui/NeoInput";
import { useToast } from "@/components/ui/NeoToast";
import type {
  BoardComment,
  BoardMember,
  BoardTask,
  MemberRole,
  TaskPriority,
  TaskStatus,
} from "./types";

interface TaskDetailDrawerProps {
  workspaceId: string;
  task: BoardTask | null;
  comments: BoardComment[];
  members: BoardMember[];
  currentUserId: string;
  currentUserRole: MemberRole;
  onClose: () => void;
  onTriggerPulse: (taskId: string) => void;
}

function toInitials(name: string): string {
  const parts = name
    .replace(/^Dr\.\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "NR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatShortTime(ts: string): string {
  const match = ts.match(/(\d{2}:\d{2})/);
  return match ? match[1] : ts.slice(0, 10);
}

export function TaskDetailDrawer({
  workspaceId,
  task,
  comments,
  members,
  currentUserId,
  currentUserRole,
  onClose,
  onTriggerPulse,
}: TaskDetailDrawerProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const canEdit = currentUserRole !== "REVIEWER";
  const canReview =
    currentUserRole === "LEAD" || currentUserRole === "REVIEWER";
  const canDelete =
    Boolean(task) &&
    (currentUserRole === "LEAD" || task?.assigneeUserId === currentUserId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("backlog");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeUserId, setAssigneeUserId] = useState<string>("");

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [changesMode, setChangesMode] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [prevTask, setPrevTask] = useState(task);
  if (task !== prevTask) {
    setPrevTask(task);
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setStatus(task.status);
      setPriority(task.priority);
      setAssigneeUserId(task.assigneeUserId ?? "");
      setConfirmDelete(false);
      setChangesMode(false);
      setReviewNote("");
      setError(null);
    }
  }

  if (!task) return null;

  const taskComments = comments.filter((c) => c.taskId === task.id);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const wasNotDone = task.status !== "done";
    startTransition(async () => {
      const res = await updateTask({
        workspaceId,
        taskId: task.id,
        title,
        description,
        status,
        priority,
        assigneeUserId: assigneeUserId || null,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (wasNotDone && status === "done") {
        onTriggerPulse(task.id);
        pushToast({ title: `${task.code} marked Done`, kind: "success" });
      } else {
        pushToast({ title: `${task.code} updated`, kind: "info" });
      }
      router.refresh();
    });
  };

  const handleApprove = () => {
    setError(null);
    startTransition(async () => {
      const res = await reviewTask({
        workspaceId,
        taskId: task.id,
        decision: "approve",
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onTriggerPulse(task.id);
      pushToast({ title: `${task.code} approved`, detail: "Moved to Done", kind: "success" });
      router.refresh();
      onClose();
    });
  };

  const handleRequestChanges = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await reviewTask({
        workspaceId,
        taskId: task.id,
        decision: "request_changes",
        note: reviewNote,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setChangesMode(false);
      setReviewNote("");
      pushToast({ title: `Changes requested on ${task.code}`, kind: "info" });
      router.refresh();
    });
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentBody.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await addTaskComment({
        workspaceId,
        taskId: task.id,
        body: commentBody,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCommentBody("");
      router.refresh();
    });
  };

  const handleDelete = () => {
    setError(null);
    startTransition(async () => {
      const res = await deleteTask({ workspaceId, taskId: task.id });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      pushToast({ title: `${task.code} deleted`, kind: "info" });
      router.refresh();
      onClose();
    });
  };

  const labelClass =
    "block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/35">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside
        className="neo-raised-lg w-full max-w-[480px] h-full rounded-none rounded-l-[12px] flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label={`Task ${task.code}`}
      >
        {/* Drawer Header */}
        <header className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <NeoBadge variant="ink">{task.code}</NeoBadge>
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
              TASK DETAIL
            </span>
          </div>

          <div className="flex items-center gap-2">
            {canDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Delete task"
                className="p-1.5 text-ink-muted hover:text-ink cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1 text-ink-muted hover:text-ink cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* Inline Delete Confirmation */}
        {confirmDelete && (
          <div className="px-5 py-2.5 bg-inset border-b border-hairline flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-ink font-semibold">
              Delete {task.code} permanently?
            </span>
            <div className="flex items-center gap-1.5">
              <NeoButton
                variant="secondary"
                size="sm"
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </NeoButton>
              <NeoButton
                variant="primary"
                size="sm"
                loading={isPending}
                onClick={handleDelete}
              >
                Confirm
              </NeoButton>
            </div>
          </div>
        )}

        {/* Role-Based Review Strip */}
        {canReview && task.status === "review" && (
          <div className="px-5 py-3 bg-inset/65 border-b border-hairline space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink">
                Peer Review ({currentUserRole})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleApprove}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-ink bg-ink text-surface font-mono text-[10px] font-semibold uppercase tracking-wider hover:opacity-90 cursor-pointer"
                >
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setChangesMode((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-ink bg-surface text-ink hover:bg-pressed font-mono text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={2} />
                  <span>Request Changes</span>
                </button>
              </div>
            </div>

            {changesMode && (
              <form onSubmit={handleRequestChanges} className="flex gap-2">
                <NeoInput
                  type="text"
                  required
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Brief note on what needs revision..."
                  className="flex-1 py-1.5 text-xs"
                />
                <NeoButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isPending}
                >
                  Send
                </NeoButton>
              </form>
            )}
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-hairline">
          <form onSubmit={handleSave} className="p-5 space-y-3.5">
            <div>
              <label className={labelClass} htmlFor="td-title">
                Title
              </label>
              <NeoInput
                id="td-title"
                type="text"
                required
                disabled={!canEdit}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="td-desc">
                Description (Markdown)
              </label>
              <NeoTextarea
                id="td-desc"
                rows={3}
                disabled={!canEdit}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Experiment parameters, hypothesis notes..."
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={labelClass} htmlFor="td-status">
                  Status
                </label>
                <NeoSelect
                  id="td-status"
                  disabled={!canEdit}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                >
                  <option value="backlog">Backlog</option>
                  <option value="in_progress">In Progress</option>
                  <option value="review">In Review</option>
                  <option value="done">Done</option>
                </NeoSelect>
              </div>

              <div>
                <label className={labelClass} htmlFor="td-priority">
                  Priority
                </label>
                <NeoSelect
                  id="td-priority"
                  disabled={!canEdit}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </NeoSelect>
              </div>

              <div>
                <label className={labelClass} htmlFor="td-assignee">
                  Assignee
                </label>
                <NeoSelect
                  id="td-assignee"
                  disabled={!canEdit}
                  value={assigneeUserId}
                  onChange={(e) => setAssigneeUserId(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </NeoSelect>
              </div>
            </div>

            {error && (
              <p className="font-mono text-xs text-ink font-semibold" role="alert">
                {error}
              </p>
            )}

            {canEdit && (
              <div className="flex justify-end pt-1">
                <NeoButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isPending}
                >
                  Save Changes
                </NeoButton>
              </div>
            )}
          </form>

          {/* Clean NeoAvatar + neo-base Comment Thread */}
          <div className="p-5 space-y-3.5">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              Discussion Thread ({taskComments.length})
            </div>

            {taskComments.length === 0 ? (
              <p className="font-mono text-xs text-ink-muted py-2">
                No comments on {task.code} yet.
              </p>
            ) : (
              <div className="space-y-3">
                {taskComments.map((cmt) => (
                  <div key={cmt.id} className="flex items-start gap-3">
                    <NeoAvatar
                      initials={toInitials(cmt.authorName)}
                      title={`${cmt.authorName} (${cmt.authorRole})`}
                      size="md"
                    />
                    <div className="neo-base flex-1 px-3.5 py-2.5 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-sans text-xs font-bold text-ink truncate">
                            {cmt.authorName}
                          </span>
                          <NeoBadge variant="inset">{cmt.authorRole}</NeoBadge>
                        </div>
                        <span className="font-mono text-[10px] text-ink-muted shrink-0">
                          {formatShortTime(cmt.createdAt)}
                        </span>
                      </div>
                      <p className="text-[13px] text-ink leading-snug">
                        {cmt.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Comment Composer */}
        <form
          onSubmit={handleAddComment}
          className="p-3.5 border-t border-hairline bg-canvas flex items-center gap-2"
        >
          <NeoInput
            type="text"
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder={`Comment on ${task.code}...`}
            className="flex-1 py-1.5 text-xs"
          />
          <NeoButton
            type="submit"
            variant="primary"
            size="sm"
            loading={isPending}
            disabled={!commentBody.trim()}
          >
            <Send className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Send</span>
          </NeoButton>
        </form>
      </aside>
    </div>
  );
}

"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, RotateCcw, Send, Trash2, X } from "lucide-react";
import {
  addTaskComment,
  deleteTask,
  reviewTask,
  updateTask,
} from "@/app/actions/tasks";
import { useAppPreferences } from "@/components/providers/AppProvider";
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
  TaskType,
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

const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function TaskDetailDrawer(props: TaskDetailDrawerProps) {
  const { task, onClose } = props;
  const taskId = task?.id ?? null;
  const mounted = useIsMounted();
  const { isReducedEffects } = useAppPreferences();
  const prefersReducedMotion = useReducedMotion();
  const shouldReduceMotion = isReducedEffects || Boolean(prefersReducedMotion);
  const asideRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const isOpen = Boolean(taskId);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const container = asideRef.current;
    if (container && !container.contains(document.activeElement)) {
      const preferredTarget = container.querySelector<HTMLElement>(
        '[data-autofocus]:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled])'
      );
      if (preferredTarget) {
        preferredTarget.focus();
      } else {
        container.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && asideRef.current) {
        const focusable = Array.from(
          asideRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) {
          e.preventDefault();
          asideRef.current.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            document.activeElement === asideRef.current
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [isOpen]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {task && (
        <div
          key="task-detail-drawer"
          className="fixed inset-0 z-50 flex justify-end overflow-hidden"
        >
          <motion.div
            aria-hidden="true"
            onClick={onClose}
            className="absolute inset-0 bg-ink/35"
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: {
                duration: shouldReduceMotion ? 0.08 : 0.15,
                ease: "easeOut",
              },
            }}
            exit={{
              opacity: 0,
              transition: {
                duration: shouldReduceMotion ? 0.08 : 0.12,
                ease: "easeIn",
              },
            }}
          />
          <motion.aside
            ref={asideRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Task ${task.code}`}
            initial={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
            animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { x: "100%" }}
            transition={
              shouldReduceMotion
                ? { duration: 0.08 }
                : { type: "spring", stiffness: 380, damping: 36, mass: 0.9 }
            }
            className="relative neo-raised-lg w-full max-w-[480px] h-full rounded-none rounded-l-[12px] flex flex-col overflow-hidden outline-none"
          >
            <TaskDetailDrawerContent key={task.id} {...props} task={task} />
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

function TaskDetailDrawerContent({
  workspaceId,
  task,
  comments,
  members,
  currentUserId,
  currentUserRole,
  onClose,
  onTriggerPulse,
}: Omit<TaskDetailDrawerProps, "task"> & { task: BoardTask }) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const canEdit = currentUserRole !== "REVIEWER";
  const canReview =
    currentUserRole === "LEAD" || currentUserRole === "REVIEWER";
  const canDelete =
    currentUserRole === "LEAD" || task.assigneeUserId === currentUserId;

  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [type, setType] = useState<TaskType>(task.type);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [assigneeUserId, setAssigneeUserId] = useState<string>(
    task.assigneeUserId ?? ""
  );

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [changesMode, setChangesMode] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);

  const taskComments = comments.filter((c) => c.taskId === task.id);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedTitle = title.trim();
    let hasFieldError = false;
    if (trimmedTitle.length < 2) {
      setTitleError("Title must be at least 2 characters.");
      hasFieldError = true;
    } else if (trimmedTitle.length > 160) {
      setTitleError("Title must be 160 characters or fewer.");
      hasFieldError = true;
    } else {
      setTitleError(null);
    }
    if (description.trim().length > 2000) {
      setDescError("Description must be 2000 characters or fewer.");
      hasFieldError = true;
    } else {
      setDescError(null);
    }
    if (hasFieldError) return;

    const wasNotDone = task.status !== "done";
    startTransition(async () => {
      const res = await updateTask({
        workspaceId,
        taskId: task.id,
        title: trimmedTitle,
        description,
        type,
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
      pushToast({
        title: "Task approved",
        detail: "Moved to Done",
        kind: "success",
      });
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
      pushToast({
        title: "Changes requested",
        detail: "Returned to In Progress",
        kind: "info",
      });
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
    "block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1";

  return (
    <>
      {/* Drawer Header */}
        <header className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <NeoBadge variant="ink">{task.code}</NeoBadge>
            <NeoBadge status={task.status}>
              {task.status.replace("_", " ")}
            </NeoBadge>
          </div>

          <div className="flex items-center gap-1">
            {canDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Delete task"
                aria-label="Delete task"
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-[#B42318] hover:bg-inset/70 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-ink hover:bg-inset/70 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        </header>

        {/* Read-Only / Reviewer Mode Banner */}
        {!canEdit && (
          <div className="px-5 py-2 bg-inset border-b border-hairline font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Read-Only · Reviewer Mode — Task fields are locked
          </div>
        )}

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
                disabled={isPending}
                onClick={() => setConfirmDelete(false)}
              >
                Cancel
              </NeoButton>
              <NeoButton
                variant="destructive"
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
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink">
                Peer Review ({currentUserRole})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleApprove}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-ink bg-ink text-surface font-mono text-[11px] font-semibold uppercase tracking-wider hover:opacity-90 cursor-pointer"
                >
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setChangesMode((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-ink bg-surface text-ink hover:bg-pressed font-mono text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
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
          <form
            id="task-detail-form"
            onSubmit={handleSave}
            noValidate
            className="p-5 space-y-3.5"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className={labelClass} htmlFor="td-title">
                  Title
                </label>
                <span
                  id="td-title-hint"
                  className="font-mono text-[11px] text-ink-muted"
                >
                  {title.length}/160
                </span>
              </div>
              <NeoInput
                id="td-title"
                type="text"
                required
                maxLength={160}
                disabled={!canEdit}
                value={title}
                aria-invalid={Boolean(titleError)}
                aria-describedby={
                  titleError ? "td-title-hint td-title-error" : "td-title-hint"
                }
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (titleError) setTitleError(null);
                }}
              />
              {titleError && (
                <p
                  id="td-title-error"
                  className="font-mono text-[11px] text-[#B42318] mt-1"
                  role="alert"
                >
                  {titleError}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className={labelClass} htmlFor="td-desc">
                  Description (Markdown)
                </label>
                <span
                  id="td-desc-hint"
                  className="font-mono text-[11px] text-ink-muted"
                >
                  {description.length}/2000
                </span>
              </div>
              <NeoTextarea
                id="td-desc"
                rows={3}
                maxLength={2000}
                disabled={!canEdit}
                value={description}
                aria-invalid={Boolean(descError)}
                aria-describedby={
                  descError ? "td-desc-hint td-desc-error" : "td-desc-hint"
                }
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (descError) setDescError(null);
                }}
                placeholder="Experiment parameters, hypothesis notes..."
              />
              {descError && (
                <p
                  id="td-desc-error"
                  className="font-mono text-[11px] text-[#B42318] mt-1"
                  role="alert"
                >
                  {descError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={labelClass} htmlFor="td-type">
                  Type
                </label>
                <NeoSelect
                  id="td-type"
                  disabled={!canEdit}
                  value={type}
                  onChange={(e) => setType(e.target.value as TaskType)}
                >
                  <option value="task">Task</option>
                  <option value="bug">Bug</option>
                  <option value="spec">Spec</option>
                  <option value="feature">Feature</option>
                </NeoSelect>
              </div>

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
              <p className="font-mono text-xs text-[#B42318] font-semibold" role="alert">
                {error}
              </p>
            )}
          </form>

          {/* Clean NeoAvatar + neo-base Comment Thread */}
          <div className="p-5 space-y-3.5">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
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
                        <span className="font-mono text-[11px] text-ink-muted shrink-0">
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

        {/* Sticky Save/Cancel Footer */}
        {canEdit && (
          <div className="sticky bottom-0 px-5 py-3 border-t border-hairline bg-surface flex items-center justify-end gap-2">
            <NeoButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={isPending}
              onClick={onClose}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="submit"
              form="task-detail-form"
              variant="primary"
              size="sm"
              loading={isPending}
            >
              Save Changes
            </NeoButton>
          </div>
        )}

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
    </>
  );
}

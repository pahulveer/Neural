"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createCommentAction,
  createGraphNodeAction,
  createTaskAction,
} from "@/app/actions/quick-capture";
import { NeoModal } from "@/components/ui/NeoModal";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoInput, NeoSelect, NeoTextarea } from "@/components/ui/NeoInput";
import { useToast } from "@/components/ui/NeoToast";
import type { GraphNodeType } from "@/components/graph/types";
import { cn } from "@/lib/utils";

type CaptureTab = "node" | "task" | "comment";

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceCode: string;
  memberRole: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}

export function QuickCaptureModal({
  open,
  onClose,
  workspaceId,
  workspaceCode,
  memberRole,
}: QuickCaptureModalProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const canEdit = memberRole !== "REVIEWER";
  const [tab, setTab] = useState<CaptureTab>(canEdit ? "node" : "comment");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [nodeType, setNodeType] = useState<GraphNodeType>("hypothesis");
  const [nodeLabel, setNodeLabel] = useState("");
  const [linkToActive, setLinkToActive] = useState(true);
  const [edgeLabel, setEdgeLabel] = useState("supports");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskType, setTaskType] = useState<
    "task" | "bug" | "spec" | "feature"
  >("task");
  const [taskStatus, setTaskStatus] = useState<
    "backlog" | "in_progress" | "review" | "done"
  >("backlog");
  const [taskPriority, setTaskPriority] = useState<"low" | "medium" | "high">(
    "medium"
  );

  const [commentBody, setCommentBody] = useState("");

  const resetAndClose = () => {
    setError(null);
    setNodeLabel("");
    setTaskTitle("");
    setTaskType("task");
    setCommentBody("");
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      if (tab === "node") {
        const res = await createGraphNodeAction({
          workspaceId,
          type: nodeType,
          label: nodeLabel,
          linkToActive,
          edgeLabel,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        pushToast({ title: "Graph node added", detail: nodeLabel, kind: "success" });
        router.refresh();
        resetAndClose();
      } else if (tab === "task") {
        const res = await createTaskAction({
          workspaceId,
          title: taskTitle,
          description: "",
          type: taskType,
          status: taskStatus,
          priority: taskPriority,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        pushToast({ title: "Task created", detail: taskTitle, kind: "success" });
        router.refresh();
        resetAndClose();
      } else {
        const res = await createCommentAction({
          workspaceId,
          body: commentBody,
          taskId: null,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        pushToast({ title: "Comment posted", kind: "success" });
        router.refresh();
        resetAndClose();
      }
    });
  };

  const labelClass =
    "block font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted mb-1.5";

  return (
    <NeoModal
      open={open}
      onClose={resetAndClose}
      title="Quick Capture"
      subtitle={workspaceCode}
    >
      <div className="space-y-4">
        <div className="neo-inset p-1 grid grid-cols-3 gap-1">
          {(
            [
              { id: "node", label: "Graph Node", disabled: !canEdit },
              { id: "task", label: "Task", disabled: !canEdit },
              { id: "comment", label: "Comment", disabled: false },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={cn(
                "py-1.5 rounded-[6px] font-mono text-[11px] font-semibold uppercase tracking-wider transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
                tab === item.id
                  ? "neo-raised text-ink"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {tab === "node" && (
            <>
              <div>
                <label className={labelClass} htmlFor="qc-node-type">
                  Node Type
                </label>
                <NeoSelect
                  id="qc-node-type"
                  value={nodeType}
                  onChange={(e) =>
                    setNodeType(e.target.value as GraphNodeType)
                  }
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
                <label className={labelClass} htmlFor="qc-node-label">
                  Node Label
                </label>
                <NeoInput
                  id="qc-node-label"
                  type="text"
                  required
                  placeholder="e.g. Layer-7 Induction Circuit"
                  value={nodeLabel}
                  onChange={(e) => setNodeLabel(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkToActive}
                    onChange={(e) => setLinkToActive(e.target.checked)}
                    className="accent-ink"
                  />
                  <span>Link to active hypothesis</span>
                </label>

                {linkToActive && (
                  <NeoInput
                    type="text"
                    value={edgeLabel}
                    onChange={(e) => setEdgeLabel(e.target.value)}
                    placeholder="Edge label"
                    className="w-28 py-1 text-xs font-mono"
                  />
                )}
              </div>
            </>
          )}

          {tab === "task" && (
            <>
              <div>
                <label className={labelClass} htmlFor="qc-task-title">
                  Task Title
                </label>
                <NeoInput
                  id="qc-task-title"
                  type="text"
                  required
                  placeholder="e.g. Evaluate L0 sparsity on Layer 8"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass} htmlFor="qc-task-type">
                    Type
                  </label>
                  <NeoSelect
                    id="qc-task-type"
                    value={taskType}
                    onChange={(e) =>
                      setTaskType(
                        e.target.value as "task" | "bug" | "spec" | "feature"
                      )
                    }
                  >
                    <option value="task">Task</option>
                    <option value="bug">Bug</option>
                    <option value="spec">Spec</option>
                    <option value="feature">Feature</option>
                  </NeoSelect>
                </div>

                <div>
                  <label className={labelClass} htmlFor="qc-task-status">
                    Status
                  </label>
                  <NeoSelect
                    id="qc-task-status"
                    value={taskStatus}
                    onChange={(e) =>
                      setTaskStatus(
                        e.target.value as
                          | "backlog"
                          | "in_progress"
                          | "review"
                          | "done"
                      )
                    }
                  >
                    <option value="backlog">Backlog</option>
                    <option value="in_progress">Active</option>
                    <option value="review">In Review</option>
                    <option value="done">Done</option>
                  </NeoSelect>
                </div>

                <div>
                  <label className={labelClass} htmlFor="qc-task-priority">
                    Priority
                  </label>
                  <NeoSelect
                    id="qc-task-priority"
                    value={taskPriority}
                    onChange={(e) =>
                      setTaskPriority(
                        e.target.value as "low" | "medium" | "high"
                      )
                    }
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </NeoSelect>
                </div>
              </div>
            </>
          )}

          {tab === "comment" && (
            <div>
              <label className={labelClass} htmlFor="qc-cmt-body">
                Lab Discussion Note ({memberRole})
              </label>
              <NeoTextarea
                id="qc-cmt-body"
                rows={3}
                required
                placeholder="Share an observation, metric, or review note..."
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
              />
            </div>
          )}

          {error && (
            <p className="font-mono text-xs text-ink font-semibold" role="alert">
              {error}
            </p>
          )}

          <div className="pt-3 border-t border-hairline flex items-center justify-end gap-2">
            <NeoButton
              variant="secondary"
              size="sm"
              onClick={resetAndClose}
              disabled={isPending}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="submit"
              variant="primary"
              size="sm"
              loading={isPending}
            >
              Create
            </NeoButton>
          </div>
        </form>
      </div>
    </NeoModal>
  );
}

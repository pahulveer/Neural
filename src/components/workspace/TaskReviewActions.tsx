"use client";

import React, { useTransition } from "react";
import { Check, RotateCcw } from "lucide-react";
import { reviewTaskAction } from "@/app/actions/quick-capture";
import { useToast } from "@/components/ui/NeoToast";

interface TaskReviewActionsProps {
  workspaceId: string;
  taskId: string;
}

export function TaskReviewActions({
  workspaceId,
  taskId,
}: TaskReviewActionsProps) {
  const { pushToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const handleDecision = (
    e: React.MouseEvent,
    decision: "approve" | "request_changes"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    startTransition(async () => {
      const res = await reviewTaskAction({ workspaceId, taskId, decision });
      if (res.ok) {
        pushToast({
          title:
            decision === "approve" ? "Task approved" : "Changes requested",
          kind: "success",
        });
      }
    });
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        disabled={isPending}
        onClick={(e) => handleDecision(e, "approve")}
        title="Approve & mark Done"
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-ink bg-ink text-surface font-mono text-[9px] font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 cursor-pointer"
      >
        <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
        <span>Approve</span>
      </button>

      <button
        type="button"
        disabled={isPending}
        onClick={(e) => handleDecision(e, "request_changes")}
        title="Request changes (return to In Progress)"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-ink bg-surface text-ink hover:bg-pressed font-mono text-[9px] font-semibold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
      >
        <RotateCcw className="w-2.5 h-2.5" strokeWidth={2} />
        <span className="hidden sm:inline">Changes</span>
      </button>
    </div>
  );
}

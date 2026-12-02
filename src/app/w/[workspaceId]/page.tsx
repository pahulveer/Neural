import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/db";
import {
  comments,
  graphEdges,
  graphNodes,
  milestones,
  tasks,
  workspaces,
} from "@/db/schema";
import {
  getCurrentUser,
  getWorkspaceMembership,
} from "@/lib/workspace-auth";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoBadge, type NeoBadgeVariant } from "@/components/ui/NeoBadge";
import { NeoProgress } from "@/components/ui/NeoProgress";
import { NeoAvatar } from "@/components/ui/NeoAvatar";
import { NeuralGraphPreview } from "@/components/dashboard/NeuralGraphPreview";
import { TaskReviewActions } from "@/components/workspace/TaskReviewActions";

const STATUS_BADGE: Record<
  "backlog" | "in_progress" | "review" | "done",
  { label: string; variant: NeoBadgeVariant }
> = {
  review: { label: "IN REVIEW", variant: "pressed" },
  in_progress: { label: "ACTIVE", variant: "raised" },
  backlog: { label: "BACKLOG", variant: "inset" },
  done: { label: "DONE", variant: "ink" },
};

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

async function WorkspaceDashboardContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const currentUser = await getCurrentUser();
  const membership = currentUser
    ? await getWorkspaceMembership(workspaceId, currentUser.id)
    : null;
  const canReview =
    membership?.role === "LEAD" || membership?.role === "REVIEWER";

  const [
    [workspace],
    milestoneRows,
    taskRows,
    nodeRows,
    edgeRows,
    commentRows,
  ] = await Promise.all([
    db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1),
    db
      .select()
      .from(milestones)
      .where(eq(milestones.workspaceId, workspaceId))
      .orderBy(asc(milestones.order)),
    db
      .select()
      .from(tasks)
      .where(eq(tasks.workspaceId, workspaceId))
      .orderBy(asc(tasks.order), desc(tasks.createdAt))
      .limit(4),
    db
      .select()
      .from(graphNodes)
      .where(eq(graphNodes.workspaceId, workspaceId)),
    db
      .select()
      .from(graphEdges)
      .where(eq(graphEdges.workspaceId, workspaceId)),
    db
      .select()
      .from(comments)
      .where(eq(comments.workspaceId, workspaceId))
      .orderBy(desc(comments.createdAt))
      .limit(3),
  ]);

  const totalMilestones = milestoneRows.length;
  const completedMilestones = milestoneRows.filter((m) => m.completed).length;
  const progressPct =
    totalMilestones > 0
      ? Math.round((completedMilestones / totalMilestones) * 100)
      : 0;
  const nextMilestone = milestoneRows.find((m) => !m.completed);

  const completedStr = String(completedMilestones).padStart(2, "0");
  const totalStr = String(totalMilestones).padStart(2, "0");
  const feedComments = [...commentRows].reverse();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 1. Top-Left: Project Progress NeoCard */}
      <NeoCard
        elevation="low"
        className="lg:col-span-5"
        bodyClassName="p-6 flex flex-col justify-between gap-5"
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <span className="font-sans text-6xl font-bold tracking-tight text-ink leading-none">
              {completedStr}
            </span>
            <span className="font-mono text-xl text-ink-muted">
              / {totalStr}
            </span>
          </div>
          <NeoBadge variant="inset">MILESTONES</NeoBadge>
        </div>

        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink leading-tight">
            {workspace?.name ?? "Sparse Circuits Study"}
          </h1>
          <p className="font-mono text-[11px] text-ink-muted mt-1.5 truncate">
            NEXT //{" "}
            {(nextMilestone?.title ?? "ALL MILESTONES COMPLETE").toUpperCase()}
          </p>
        </div>

        <div className="space-y-2">
          <NeoProgress value={progressPct} />
          <div className="flex items-center justify-between font-mono text-[11px] text-ink-muted">
            <span>{progressPct}% COMPLETE</span>
            <span>{nodeRows.length} GRAPH NODES</span>
          </div>
        </div>
      </NeoCard>

      {/* 2. Top-Right: Research Graph NeoCard */}
      <NeoCard
        title="Research Graph"
        elevation="low"
        className="lg:col-span-7"
        bodyClassName="p-4"
        headerRight={
          <Link
            href={`/w/${workspaceId}/graph`}
            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors"
          >
            <span>Open Canvas</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
          </Link>
        }
      >
        <NeuralGraphPreview nodes={nodeRows} edges={edgeRows} />
      </NeoCard>

      {/* 3. Bottom-Left: Task List NeoCard */}
      <NeoCard
        title="Task List"
        elevation="low"
        className="lg:col-span-7"
        bodyClassName="p-0"
        headerRight={
          <Link
            href={`/w/${workspaceId}/board`}
            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors"
          >
            <span>Full Board</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
          </Link>
        }
      >
        <div className="grid grid-cols-[68px_1fr_auto] items-center gap-3 px-5 py-2.5 border-b border-hairline font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
          <span>ID</span>
          <span>TASK</span>
          <span>STATUS</span>
        </div>

        <ul className="divide-y divide-hairline">
          {taskRows.length === 0 ? (
            <li className="px-5 py-6 text-center font-mono text-xs text-ink-muted">
              No tasks yet. Open Quick Capture → Task to add your first task.
            </li>
          ) : (
            taskRows.map((task) => {
              const badge = STATUS_BADGE[task.status];
              return (
                <li
                  key={task.id}
                  className="grid grid-cols-[68px_1fr_auto] items-center gap-3 px-5 py-3 hover:bg-inset/45 transition-colors"
                >
                  <span className="font-mono text-xs font-medium text-ink-muted">
                    {task.code}
                  </span>

                  <Link
                    href={`/w/${workspaceId}/board`}
                    className="text-sm font-medium text-ink truncate hover:underline"
                  >
                    {task.title}
                  </Link>

                  <div>
                    {canReview && task.status === "review" ? (
                      <TaskReviewActions
                        workspaceId={workspaceId}
                        taskId={task.id}
                      />
                    ) : (
                      <NeoBadge variant={badge.variant} status={task.status}>
                        {badge.label}
                      </NeoBadge>
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </NeoCard>

      {/* 4. Bottom-Right: Lab Discussion NeoCard */}
      <NeoCard
        title="Lab Discussion"
        elevation="low"
        className="lg:col-span-5"
        bodyClassName="p-4 space-y-3"
        headerRight={
          <Link
            href={`/w/${workspaceId}/notes`}
            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors"
          >
            <span>Lab Notes</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
          </Link>
        }
      >
        {feedComments.length === 0 ? (
          <p className="font-mono text-xs text-ink-muted py-4 text-center">
            No discussion comments yet.
          </p>
        ) : (
          feedComments.map((cmt) => (
            <div key={cmt.id} className="flex items-start gap-3">
              <NeoAvatar
                initials={toInitials(cmt.authorName)}
                title={`${cmt.authorName} (${cmt.authorRole})`}
                size="md"
              />
              <div className="neo-base flex-1 px-3.5 py-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-sans text-xs font-bold text-ink truncate">
                    {cmt.authorName}
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted shrink-0">
                    {formatShortTime(cmt.createdAt)}
                  </span>
                </div>
                <p className="text-[13px] text-ink leading-snug">{cmt.body}</p>
              </div>
            </div>
          ))
        )}
      </NeoCard>
    </div>
  );
}

function DashboardFallback() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-5 min-h-[248px] neo-raised animate-pulse" />
      <div className="lg:col-span-7 min-h-[248px] neo-raised animate-pulse" />
      <div className="lg:col-span-7 min-h-[240px] neo-raised animate-pulse" />
      <div className="lg:col-span-5 min-h-[240px] neo-raised animate-pulse" />
    </div>
  );
}

export default function WorkspaceDashboardPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <WorkspaceDashboardContent params={params} />
    </Suspense>
  );
}

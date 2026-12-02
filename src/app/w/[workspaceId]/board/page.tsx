import React, { Suspense } from "react";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { comments, tasks, user, workspaceMembers } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { KanbanBoardClient } from "@/components/board/KanbanBoardClient";
import type { BoardTask } from "@/components/board/types";

async function BoardPageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { user: currentUser, member } =
    await requireWorkspaceMember(workspaceId);

  const [taskRows, commentRows, memberRows] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(eq(tasks.workspaceId, workspaceId))
      .orderBy(asc(tasks.order), desc(tasks.createdAt)),
    db
      .select()
      .from(comments)
      .where(eq(comments.workspaceId, workspaceId))
      .orderBy(asc(comments.createdAt)),
    db
      .select({
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        name: user.name,
        username: user.username,
      })
      .from(workspaceMembers)
      .innerJoin(user, eq(workspaceMembers.userId, user.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId)),
  ]);

  const commentCounts = new Map<string, number>();
  for (const c of commentRows) {
    if (c.taskId) {
      commentCounts.set(c.taskId, (commentCounts.get(c.taskId) ?? 0) + 1);
    }
  }

  const initialTasks: BoardTask[] = taskRows.map((t) => ({
    id: t.id,
    code: t.code,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    assigneeUserId: t.assigneeUserId,
    assigneeName: t.assigneeName,
    assigneeInitials: t.assigneeInitials,
    order: t.order,
    commentCount: commentCounts.get(t.id) ?? 0,
  }));

  return (
    <KanbanBoardClient
      workspaceId={workspaceId}
      initialTasks={initialTasks}
      comments={commentRows.map((c) => ({
        id: c.id,
        taskId: c.taskId,
        authorUserId: c.authorUserId,
        authorName: c.authorName,
        authorRole: c.authorRole,
        body: c.body,
        createdAt: c.createdAt,
      }))}
      members={memberRows.map((m) => ({
        userId: m.userId,
        name: m.name,
        username: m.username ?? "user",
        role: m.role,
      }))}
      currentUserId={currentUser.id}
      currentUserRole={member.role}
    />
  );
}

function BoardFallback() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="neo-inset min-h-[440px] animate-pulse" />
      ))}
    </div>
  );
}

export default function WorkspaceBoardPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<BoardFallback />}>
      <BoardPageInner params={params} />
    </Suspense>
  );
}

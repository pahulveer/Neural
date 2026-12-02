import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  user,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import {
  getCurrentUser,
  getWorkspaceMembership,
} from "@/lib/workspace-auth";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

export const preferredRegion = "bom1";

async function WorkspaceLayoutInner({
  params,
  children,
}: {
  params: Promise<{ workspaceId: string }>;
  children: React.ReactNode;
}) {
  await connection();
  const { workspaceId } = await params;
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect(`/login?redirect=${encodeURIComponent(`/w/${workspaceId}`)}`);
  }

  const [[workspace], membership] = await Promise.all([
    db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1),
    getWorkspaceMembership(workspaceId, currentUser.id),
  ]);

  if (!workspace || !membership) {
    redirect("/projects");
  }

  const [userWorkspaces, membersRows, linkInvitesRows] = await Promise.all([
    db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        code: workspaces.code,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
      .where(eq(workspaceMembers.userId, currentUser.id)),
    db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        name: user.name,
        username: user.username,
      })
      .from(workspaceMembers)
      .innerJoin(user, eq(workspaceMembers.userId, user.id))
      .where(eq(workspaceMembers.workspaceId, workspaceId)),
    db
      .select({
        id: workspaceInvites.id,
        token: workspaceInvites.token,
        defaultRole: workspaceInvites.defaultRole,
        allowRoleSelection: workspaceInvites.allowRoleSelection,
      })
      .from(workspaceInvites)
      .where(
        and(
          eq(workspaceInvites.workspaceId, workspaceId),
          eq(workspaceInvites.status, "pending"),
          isNull(workspaceInvites.invitedUserId)
        )
      ),
  ]);

  return (
    <WorkspaceShell
      workspace={{
        id: workspace.id,
        name: workspace.name,
        code: workspace.code,
      }}
      user={{
        id: currentUser.id,
        name: currentUser.name,
        username:
          (currentUser as { username?: string | null }).username ??
          currentUser.email,
      }}
      memberRole={membership.role}
      userWorkspaces={userWorkspaces}
      members={membersRows.map((m) => ({
        id: m.id,
        userId: m.userId,
        name: m.name,
        username: m.username ?? "user",
        role: m.role,
      }))}
      linkInvites={linkInvitesRows}
    >
      {children}
    </WorkspaceShell>
  );
}

export default function WorkspaceLayout({
  params,
  children,
}: {
  params: Promise<{ workspaceId: string }>;
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <WorkspaceLayoutInner params={params}>
        {children}
      </WorkspaceLayoutInner>
    </Suspense>
  );
}

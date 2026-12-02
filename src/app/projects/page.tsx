import React, { Suspense } from "react";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  milestones,
  user,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { requireUser } from "@/lib/workspace-auth";
import {
  ProjectsHubClient,
  type PendingInviteItem,
  type ProjectSummary,
} from "@/components/projects/ProjectsHubClient";

async function ProjectsHubContent() {
  await connection();
  const currentUser = await requireUser("/projects");

  const memberships = await db
    .select({
      role: workspaceMembers.role,
      workspaceId: workspaces.id,
      name: workspaces.name,
      code: workspaces.code,
      description: workspaces.description,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, currentUser.id));

  const projects: ProjectSummary[] = await Promise.all(
    memberships.map(async (m) => {
      const [members, msRows] = await Promise.all([
        db
          .select({ id: workspaceMembers.id })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.workspaceId, m.workspaceId)),
        db
          .select({ completed: milestones.completed })
          .from(milestones)
          .where(eq(milestones.workspaceId, m.workspaceId)),
      ]);

      return {
        id: m.workspaceId,
        name: m.name,
        code: m.code,
        description: m.description,
        role: m.role,
        memberCount: members.length,
        completedMilestones: msRows.filter((r) => r.completed).length,
        totalMilestones: msRows.length,
      };
    })
  );

  const rawInvites = await db
    .select({
      id: workspaceInvites.id,
      workspaceId: workspaces.id,
      workspaceName: workspaces.name,
      workspaceCode: workspaces.code,
      defaultRole: workspaceInvites.defaultRole,
      invitedByName: user.name,
      invitedByUsername: user.username,
    })
    .from(workspaceInvites)
    .innerJoin(workspaces, eq(workspaceInvites.workspaceId, workspaces.id))
    .innerJoin(user, eq(workspaceInvites.invitedByUserId, user.id))
    .where(
      and(
        eq(workspaceInvites.invitedUserId, currentUser.id),
        eq(workspaceInvites.status, "pending")
      )
    );

  const pendingInvites: PendingInviteItem[] = rawInvites.map((inv) => ({
    id: inv.id,
    workspaceId: inv.workspaceId,
    workspaceName: inv.workspaceName,
    workspaceCode: inv.workspaceCode,
    invitedByName: inv.invitedByName,
    invitedByUsername: inv.invitedByUsername ?? "user",
    defaultRole: inv.defaultRole,
  }));

  return (
    <ProjectsHubClient
      user={{
        name: currentUser.name,
        username:
          (currentUser as { username?: string | null }).username ??
          currentUser.email,
      }}
      projects={projects}
      pendingInvites={pendingInvites}
    />
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <ProjectsHubContent />
    </Suspense>
  );
}

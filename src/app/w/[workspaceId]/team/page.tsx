import React, { Suspense } from "react";
import { connection } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { user, workspaceInvites, workspaceMembers } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { TeamCollaborationClient } from "@/components/workspace/TeamCollaborationClient";
import { NeoBadge } from "@/components/ui/NeoBadge";

async function TeamPageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { user: currentUser, member } = await requireWorkspaceMember(workspaceId);

  const [membersRows, linkInvitesRows] = await Promise.all([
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-bold tracking-tight text-ink">
          Team &amp; Collaboration
        </h1>
        <NeoBadge variant="inset">YOUR ROLE: {member.role}</NeoBadge>
      </div>

      <TeamCollaborationClient
        workspaceId={workspaceId}
        currentUserId={currentUser.id}
        currentUserRole={member.role}
        members={membersRows.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.name,
          username: m.username ?? "user",
          role: m.role,
        }))}
        linkInvites={linkInvitesRows}
      />
    </div>
  );
}

export default function TeamPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-[300px] neo-raised animate-pulse" />}>
      <TeamPageInner params={params} />
    </Suspense>
  );
}

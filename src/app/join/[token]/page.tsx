import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  user,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import { requireUser } from "@/lib/workspace-auth";
import { NeoCard } from "@/components/ui/NeoCard";
import { JoinInviteClient } from "@/components/projects/JoinInviteClient";

async function getNowMs(): Promise<number> {
  return Date.now();
}

function isInviteExpired(expiresAt: string, nowMs: number): boolean {
  return Date.parse(expiresAt) < nowMs;
}

async function JoinInviteContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const [nowMs, currentUser] = await Promise.all([
    getNowMs(),
    requireUser(`/join/${token}`),
  ]);

  const [inviteRow] = await db
    .select({
      inviteId: workspaceInvites.id,
      invitedUserId: workspaceInvites.invitedUserId,
      status: workspaceInvites.status,
      expiresAt: workspaceInvites.expiresAt,
      defaultRole: workspaceInvites.defaultRole,
      allowRoleSelection: workspaceInvites.allowRoleSelection,
      workspaceId: workspaces.id,
      workspaceName: workspaces.name,
      workspaceCode: workspaces.code,
      workspaceDescription: workspaces.description,
      invitedByName: user.name,
    })
    .from(workspaceInvites)
    .innerJoin(workspaces, eq(workspaceInvites.workspaceId, workspaces.id))
    .innerJoin(user, eq(workspaceInvites.invitedByUserId, user.id))
    .where(eq(workspaceInvites.token, token))
    .limit(1);

  if (
    !inviteRow ||
    inviteRow.status !== "pending" ||
    isInviteExpired(inviteRow.expiresAt, nowMs) ||
    (inviteRow.invitedUserId !== null &&
      inviteRow.invitedUserId !== currentUser.id)
  ) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <NeoCard title="Invalid or Expired Invite" className="max-w-md w-full">
          <p className="text-sm text-ink-muted mb-4">
            This invite link is no longer active or has expired.
          </p>
          <Link
            href="/projects"
            className="font-mono text-xs text-ink underline underline-offset-4"
          >
            Return to Workspaces
          </Link>
        </NeoCard>
      </div>
    );
  }

  const [existingMember] = await db
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, inviteRow.workspaceId),
        eq(workspaceMembers.userId, currentUser.id)
      )
    )
    .limit(1);

  return (
    <JoinInviteClient
      token={token}
      workspaceId={inviteRow.workspaceId}
      workspaceName={inviteRow.workspaceName}
      workspaceCode={inviteRow.workspaceCode}
      workspaceDescription={inviteRow.workspaceDescription}
      defaultRole={inviteRow.defaultRole}
      allowRoleSelection={inviteRow.allowRoleSelection}
      alreadyMember={Boolean(existingMember)}
      invitedByName={inviteRow.invitedByName}
    />
  );
}

export default function JoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <JoinInviteContent params={params} />
    </Suspense>
  );
}

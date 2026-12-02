"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  milestones,
  user,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from "@/db/schema";
import {
  getCurrentUser,
  requireWorkspaceMember,
} from "@/lib/workspace-auth";

export type WorkspaceActionResult =
  | { ok: true; workspaceId?: string; id?: string; token?: string }
  | { ok: false; error: string };

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(2, "Project name is required").max(80),
  code: z.string().trim().min(2, "Lab code is required").max(40),
  description: z.string().trim().max(300).optional().default(""),
  role: z.enum(["LEAD", "DEVELOPER", "RESEARCHER", "REVIEWER"]).default("LEAD"),
});

export async function createWorkspaceAction(
  input: z.infer<typeof createWorkspaceSchema>
): Promise<WorkspaceActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { ok: false, error: "Please sign in first." };
  }

  const parsed = createWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid project data",
    };
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const workspaceId = `ws-${slug || "lab"}-${Date.now().toString(36)}`;
  const formattedCode = parsed.data.code.toUpperCase().startsWith("LAB //")
    ? parsed.data.code.toUpperCase()
    : `LAB // ${parsed.data.code.toUpperCase()}`;

  await db.insert(workspaces).values({
    id: workspaceId,
    name: parsed.data.name,
    code: formattedCode,
    description:
      parsed.data.description || "Collaborative research workspace.",
    createdByUserId: currentUser.id,
  });

  await db.insert(workspaceMembers).values({
    id: `wm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId,
    userId: currentUser.id,
    role: parsed.data.role,
  });

  await db.insert(milestones).values({
    id: `ms-${Date.now()}`,
    workspaceId,
    title: "Initialize research protocol & baseline dataset",
    completed: false,
    order: 1,
  });

  revalidatePath("/projects");
  return { ok: true, workspaceId };
}

const joinTokenSchema = z.object({
  tokenOrUrl: z.string().trim().min(3, "Invite token or URL is required"),
  chosenRole: z.enum(["DEVELOPER", "RESEARCHER", "REVIEWER"]).optional(),
});

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/join\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  return trimmed;
}

export async function joinByTokenAction(
  input: z.infer<typeof joinTokenSchema>
): Promise<WorkspaceActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { ok: false, error: "Please sign in to join a workspace." };
  }

  const parsed = joinTokenSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid invite token",
    };
  }

  const token = extractToken(parsed.data.tokenOrUrl);
  const [invite] = await db
    .select()
    .from(workspaceInvites)
    .where(eq(workspaceInvites.token, token))
    .limit(1);

  if (!invite || invite.status !== "pending") {
    return { ok: false, error: "Invite link is invalid or has been revoked." };
  }

  if (new Date(invite.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: "This invite link has expired." };
  }

  const [existingMember] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, invite.workspaceId),
        eq(workspaceMembers.userId, currentUser.id)
      )
    )
    .limit(1);

  if (!existingMember) {
    const assignedRole =
      invite.allowRoleSelection && parsed.data.chosenRole
        ? parsed.data.chosenRole
        : invite.defaultRole;

    await db.insert(workspaceMembers).values({
      id: `wm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workspaceId: invite.workspaceId,
      userId: currentUser.id,
      role: assignedRole,
    });
  }

  if (invite.invitedUserId === currentUser.id) {
    await db
      .update(workspaceInvites)
      .set({ status: "accepted" })
      .where(eq(workspaceInvites.id, invite.id));
  }

  revalidatePath("/projects");
  revalidatePath(`/w/${invite.workspaceId}`);
  return { ok: true, workspaceId: invite.workspaceId };
}

export async function respondToDirectInviteAction(input: {
  inviteId: string;
  accept: boolean;
}): Promise<WorkspaceActionResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { ok: false, error: "Unauthorized" };
  }

  const [invite] = await db
    .select()
    .from(workspaceInvites)
    .where(
      and(
        eq(workspaceInvites.id, input.inviteId),
        eq(workspaceInvites.invitedUserId, currentUser.id),
        eq(workspaceInvites.status, "pending")
      )
    )
    .limit(1);

  if (!invite) {
    return { ok: false, error: "Invite not found or already handled." };
  }

  if (!input.accept) {
    await db
      .update(workspaceInvites)
      .set({ status: "revoked" })
      .where(eq(workspaceInvites.id, invite.id));
    revalidatePath("/projects");
    return { ok: true };
  }

  const [existingMember] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, invite.workspaceId),
        eq(workspaceMembers.userId, currentUser.id)
      )
    )
    .limit(1);

  if (!existingMember) {
    await db.insert(workspaceMembers).values({
      id: `wm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      workspaceId: invite.workspaceId,
      userId: currentUser.id,
      role: invite.defaultRole,
    });
  }

  await db
    .update(workspaceInvites)
    .set({ status: "accepted" })
    .where(eq(workspaceInvites.id, invite.id));

  revalidatePath("/projects");
  revalidatePath(`/w/${invite.workspaceId}`);
  return { ok: true, workspaceId: invite.workspaceId };
}

export async function createLinkInviteAction(input: {
  workspaceId: string;
  defaultRole: "DEVELOPER" | "RESEARCHER" | "REVIEWER";
  allowRoleSelection: boolean;
}): Promise<WorkspaceActionResult> {
  try {
    const { user: currentUser } = await requireWorkspaceMember(
      input.workspaceId,
      ["LEAD"]
    );

    const token = `nr-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`;
    const expiresAt = new Date(
      Date.now() + 14 * 24 * 60 * 60 * 1000
    ).toISOString();

    await db.insert(workspaceInvites).values({
      id: `inv-${Date.now()}`,
      workspaceId: input.workspaceId,
      invitedByUserId: currentUser.id,
      invitedUserId: null,
      token,
      defaultRole: input.defaultRole,
      allowRoleSelection: input.allowRoleSelection,
      status: "pending",
      expiresAt,
    });

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/team`);
    return { ok: true, token };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

export async function revokeInviteAction(input: {
  workspaceId: string;
  inviteId: string;
}): Promise<WorkspaceActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, ["LEAD"]);

    await db
      .update(workspaceInvites)
      .set({ status: "revoked" })
      .where(
        and(
          eq(workspaceInvites.id, input.inviteId),
          eq(workspaceInvites.workspaceId, input.workspaceId)
        )
      );

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/team`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

export async function inviteByUsernameAction(input: {
  workspaceId: string;
  targetUserId: string;
  role: "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}): Promise<WorkspaceActionResult> {
  try {
    const { user: currentUser } = await requireWorkspaceMember(
      input.workspaceId,
      ["LEAD"]
    );

    const [target] = await db
      .select({ id: user.id, username: user.username })
      .from(user)
      .where(eq(user.id, input.targetUserId))
      .limit(1);

    if (!target) {
      return { ok: false, error: "User not found." };
    }

    const [alreadyMember] = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.userId, target.id)
        )
      )
      .limit(1);

    if (alreadyMember) {
      return {
        ok: false,
        error: `@${target.username ?? "user"} is already a member.`,
      };
    }

    const token = `usr-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`;
    const expiresAt = new Date(
      Date.now() + 14 * 24 * 60 * 60 * 1000
    ).toISOString();

    await db.insert(workspaceInvites).values({
      id: `inv-${Date.now()}`,
      workspaceId: input.workspaceId,
      invitedByUserId: currentUser.id,
      invitedUserId: target.id,
      token,
      defaultRole: input.role,
      allowRoleSelection: false,
      status: "pending",
      expiresAt,
    });

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/team`);
    revalidatePath("/projects");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

export async function updateMemberRoleAction(input: {
  workspaceId: string;
  memberId: string;
  role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}): Promise<WorkspaceActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, ["LEAD"]);

    await db
      .update(workspaceMembers)
      .set({ role: input.role })
      .where(
        and(
          eq(workspaceMembers.id, input.memberId),
          eq(workspaceMembers.workspaceId, input.workspaceId)
        )
      );

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/team`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

export async function removeMemberAction(input: {
  workspaceId: string;
  memberId: string;
}): Promise<WorkspaceActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, ["LEAD"]);

    const leads = await db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.role, "LEAD")
        )
      );

    const targetIsOnlyLead =
      leads.length === 1 && leads[0]?.id === input.memberId;
    if (targetIsOnlyLead) {
      return { ok: false, error: "Cannot remove the only LEAD member." };
    }

    await db
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, input.memberId),
          eq(workspaceMembers.workspaceId, input.workspaceId)
        )
      );

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/team`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

const updateWorkspaceSchema = z.object({
  workspaceId: z.string().trim().min(1),
  name: z.string().trim().min(2, "Workspace name is required").max(80),
  code: z.string().trim().min(2, "Lab code is required").max(40),
  description: z.string().trim().max(300).optional().default(""),
});

export async function updateWorkspaceAction(
  input: z.infer<typeof updateWorkspaceSchema>
): Promise<WorkspaceActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, ["LEAD"]);

    const parsed = updateWorkspaceSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid workspace data",
      };
    }

    const rawCode = parsed.data.code.toUpperCase();
    const formattedCode = rawCode.startsWith("LAB //")
      ? rawCode
      : `LAB // ${rawCode}`;

    await db
      .update(workspaces)
      .set({
        name: parsed.data.name,
        code: formattedCode,
        description:
          parsed.data.description || "Collaborative research workspace.",
      })
      .where(eq(workspaces.id, parsed.data.workspaceId));

    revalidatePath("/projects");
    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/settings`);
    return { ok: true, workspaceId: parsed.data.workspaceId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

export async function deleteWorkspaceAction(input: {
  workspaceId: string;
}): Promise<WorkspaceActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, ["LEAD"]);

    await db
      .delete(workspaces)
      .where(eq(workspaces.id, input.workspaceId));

    revalidatePath("/projects");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Permission denied",
    };
  }
}

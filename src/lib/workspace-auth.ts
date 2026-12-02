import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { workspaceMembers, workspaces } from "@/db/schema";

export type WorkspaceMemberRole =
  | "LEAD"
  | "DEVELOPER"
  | "RESEARCHER"
  | "REVIEWER";

export const getCurrentUser = cache(async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session?.user ?? null;
});

export const requireUser = cache(async (redirectTo?: string) => {
  const user = await getCurrentUser();
  if (!user) {
    const dest = redirectTo
      ? `/login?redirect=${encodeURIComponent(redirectTo)}`
      : "/login";
    redirect(dest);
  }
  return user;
});

export const getWorkspaceMembership = cache(
  async (workspaceId: string, userId: string) => {
    const [member] = await db
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId)
        )
      )
      .limit(1);

    return member ?? null;
  }
);

export const requireWorkspaceMember = cache(
  async (workspaceId: string, allowedRoles?: WorkspaceMemberRole[]) => {
    const user = await getCurrentUser();
    if (!user) {
      throw new Error("UNAUTHENTICATED");
    }

    const [[workspace], member] = await Promise.all([
      db
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1),
      getWorkspaceMembership(workspaceId, user.id),
    ]);

    if (!workspace) {
      throw new Error("WORKSPACE_NOT_FOUND");
    }

    if (!member) {
      throw new Error("FORBIDDEN_NOT_MEMBER");
    }

    if (
      allowedRoles &&
      allowedRoles.length > 0 &&
      !allowedRoles.includes(member.role)
    ) {
      throw new Error("FORBIDDEN_ROLE");
    }

    return { user, member, workspace };
  }
);

export function mapWorkspaceAuthError(
  err: unknown,
  fallback = "Permission denied."
): string {
  const code = err instanceof Error ? err.message : "";
  switch (code) {
    case "UNAUTHENTICATED":
      return "Please sign in to continue.";
    case "WORKSPACE_NOT_FOUND":
      return "Workspace not found.";
    case "FORBIDDEN_NOT_MEMBER":
      return "You are not a member of this workspace.";
    case "FORBIDDEN_ROLE":
      return "You do not have permission to perform this action.";
    default:
      return fallback;
  }
}

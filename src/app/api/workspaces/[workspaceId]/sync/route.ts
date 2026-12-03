import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { user, workspaceMembers } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export const preferredRegion = "bom1";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;

  try {
    const { member } = await requireWorkspaceMember(workspaceId);
    const nowIso = new Date().toISOString();

    const [, membersRows, latestRow] = await Promise.all([
      db
        .update(workspaceMembers)
        .set({ lastSeenAt: nowIso })
        .where(
          and(
            eq(workspaceMembers.id, member.id),
            eq(workspaceMembers.workspaceId, workspaceId)
          )
        ),
      db
        .select({
          id: workspaceMembers.id,
          userId: workspaceMembers.userId,
          role: workspaceMembers.role,
          lastSeenAt: workspaceMembers.lastSeenAt,
          name: user.name,
          username: user.username,
        })
        .from(workspaceMembers)
        .innerJoin(user, eq(workspaceMembers.userId, user.id))
        .where(eq(workspaceMembers.workspaceId, workspaceId)),
      db.get<{
        taskTs: string | null;
        commentTs: string | null;
        milestoneTs: string | null;
        nodeTs: string | null;
        noteTs: string | null;
        refTs: string | null;
        apiTs: string | null;
      }>(sql`
        SELECT
          (SELECT MAX(updated_at) FROM tasks WHERE workspace_id = ${workspaceId}) AS taskTs,
          (SELECT MAX(created_at) FROM comments WHERE workspace_id = ${workspaceId}) AS commentTs,
          (SELECT MAX(updated_at) FROM milestones WHERE workspace_id = ${workspaceId}) AS milestoneTs,
          (SELECT MAX(updated_at) FROM graph_nodes WHERE workspace_id = ${workspaceId}) AS nodeTs,
          (SELECT MAX(updated_at) FROM notes WHERE workspace_id = ${workspaceId}) AS noteTs,
          (SELECT MAX(created_at) FROM "references" WHERE workspace_id = ${workspaceId}) AS refTs,
          (SELECT MAX(updated_at) FROM api_endpoints WHERE workspace_id = ${workspaceId}) AS apiTs
      `),
    ]);

    const cutoffMs = Date.now() - 30_000;
    const activeMembers = membersRows
      .filter((m) => {
        if (m.id === member.id) return true;
        const parsed = Date.parse(m.lastSeenAt);
        return !Number.isNaN(parsed) && parsed >= cutoffMs;
      })
      .map((m) => ({
        userId: m.userId,
        name: m.name,
        username: m.username ?? "user",
        role: m.role,
      }));

    const timestamps = [
      latestRow?.taskTs ?? "",
      latestRow?.commentTs ?? "",
      latestRow?.milestoneTs ?? "",
      latestRow?.nodeTs ?? "",
      latestRow?.noteTs ?? "",
      latestRow?.refTs ?? "",
      latestRow?.apiTs ?? "",
    ].filter(Boolean);

    let latestUpdateTimestamp = "";
    let latestMs = -1;
    for (const ts of timestamps) {
      const ms = Date.parse(ts);
      if (!Number.isNaN(ms) && ms > latestMs) {
        latestMs = ms;
        latestUpdateTimestamp = ts;
      }
    }

    return NextResponse.json({
      activeMembers,
      latestUpdateTimestamp,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    const status = msg === "UNAUTHENTICATED" ? 401 : 403;
    return NextResponse.json({ error: msg }, { status });
  }
}

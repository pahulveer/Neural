import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  apiEndpoints,
  comments,
  graphNodes,
  milestones,
  notes,
  references,
  tasks,
  user,
  workspaceMembers,
} from "@/db/schema";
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

    await db
      .update(workspaceMembers)
      .set({ lastSeenAt: nowIso })
      .where(
        and(
          eq(workspaceMembers.id, member.id),
          eq(workspaceMembers.workspaceId, workspaceId)
        )
      );

    const [
      membersRows,
      latestTask,
      latestComment,
      latestMilestone,
      latestNode,
      latestNote,
      latestRef,
      latestApiEndpoint,
    ] = await Promise.all([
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
        db
          .select({ updatedAt: tasks.updatedAt })
          .from(tasks)
          .where(eq(tasks.workspaceId, workspaceId))
          .orderBy(desc(tasks.updatedAt))
          .limit(1),
        db
          .select({ createdAt: comments.createdAt })
          .from(comments)
          .where(eq(comments.workspaceId, workspaceId))
          .orderBy(desc(comments.createdAt))
          .limit(1),
        db
          .select({ updatedAt: milestones.updatedAt })
          .from(milestones)
          .where(eq(milestones.workspaceId, workspaceId))
          .orderBy(desc(milestones.updatedAt))
          .limit(1),
        db
          .select({ updatedAt: graphNodes.updatedAt })
          .from(graphNodes)
          .where(eq(graphNodes.workspaceId, workspaceId))
          .orderBy(desc(graphNodes.updatedAt))
          .limit(1),
        db
          .select({ updatedAt: notes.updatedAt })
          .from(notes)
          .where(eq(notes.workspaceId, workspaceId))
          .orderBy(desc(notes.updatedAt))
          .limit(1),
        db
          .select({ createdAt: references.createdAt })
          .from(references)
          .where(eq(references.workspaceId, workspaceId))
          .orderBy(desc(references.createdAt))
          .limit(1),
        db
          .select({ updatedAt: apiEndpoints.updatedAt })
          .from(apiEndpoints)
          .where(eq(apiEndpoints.workspaceId, workspaceId))
          .orderBy(desc(apiEndpoints.updatedAt))
          .limit(1),
      ]);

    const cutoffMs = Date.now() - 30_000;
    const activeMembers = membersRows
      .filter((m) => {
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
      latestTask[0]?.updatedAt ?? "",
      latestComment[0]?.createdAt ?? "",
      latestMilestone[0]?.updatedAt ?? "",
      latestNode[0]?.updatedAt ?? "",
      latestNote[0]?.updatedAt ?? "",
      latestRef[0]?.createdAt ?? "",
      latestApiEndpoint[0]?.updatedAt ?? "",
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

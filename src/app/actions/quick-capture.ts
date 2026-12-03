"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, graphNodes, tasks } from "@/db/schema";
import { createId } from "@/lib/utils";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { createTask, reviewTask } from "./tasks";
import { createGraphEdge, createGraphNode } from "./graph";

export type ActionResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

function nowStamp(): string {
  return new Date().toISOString();
}

export async function createTaskAction(
  input: Parameters<typeof createTask>[0]
): Promise<ActionResult> {
  const res = await createTask(input);
  if (!res.ok) return res;
  return { ok: true, id: res.id ?? "" };
}

const createGraphNodeSchema = z.object({
  workspaceId: z.string().min(1),
  type: z.enum([
    "hypothesis",
    "paper",
    "dataset",
    "task",
    "service",
    "api",
    "spec",
    "bug",
  ]),
  label: z.string().trim().min(2, "Label must be at least 2 characters").max(120),
  linkToActive: z.boolean().default(true),
  edgeLabel: z.string().trim().max(40).optional().default("relates to"),
});

export async function createGraphNodeAction(
  input: z.input<typeof createGraphNodeSchema>
): Promise<ActionResult> {
  const parsed = createGraphNodeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid graph node input",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const existingNodes = await db
      .select()
      .from(graphNodes)
      .where(eq(graphNodes.workspaceId, parsed.data.workspaceId));

    const angle = existingNodes.length * 1.15;
    const posX = Math.round(
      Math.max(48, Math.min(500, 275 + Math.cos(angle) * 145))
    );
    const posY = Math.round(
      Math.max(36, Math.min(185, 110 + Math.sin(angle) * 65))
    );

    const nodeRes = await createGraphNode({
      workspaceId: parsed.data.workspaceId,
      type: parsed.data.type,
      label: parsed.data.label,
      posX,
      posY,
    });
    if (!nodeRes.ok || !nodeRes.id) {
      return { ok: false, error: nodeRes.ok ? "Unable to create graph node." : nodeRes.error };
    }

    if (parsed.data.linkToActive) {
      const anchor =
        existingNodes.find((n) => n.isActive) ?? existingNodes[0] ?? null;
      if (anchor) {
        await createGraphEdge({
          workspaceId: parsed.data.workspaceId,
          sourceNodeId: nodeRes.id,
          targetNodeId: anchor.id,
          label: parsed.data.edgeLabel || "relates to",
        });
      }
    }

    return { ok: true, id: nodeRes.id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot add graph nodes."
          : "Unable to create graph node.",
    };
  }
}

const createCommentSchema = z.object({
  workspaceId: z.string().min(1),
  body: z.string().trim().min(2, "Comment cannot be empty").max(500),
  taskId: z.string().nullable().optional().default(null),
});

export async function createCommentAction(
  input: z.input<typeof createCommentSchema>
): Promise<ActionResult> {
  const parsed = createCommentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid comment input",
    };
  }

  try {
    const { user, member } = await requireWorkspaceMember(
      parsed.data.workspaceId
    );

    if (parsed.data.taskId) {
      const [task] = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(
            eq(tasks.id, parsed.data.taskId),
            eq(tasks.workspaceId, parsed.data.workspaceId)
          )
        )
        .limit(1);

      if (!task) {
        return { ok: false, error: "Task not found in this workspace." };
      }
    }

    const id = createId("cmt");
    await db.insert(comments).values({
      id,
      workspaceId: parsed.data.workspaceId,
      taskId: parsed.data.taskId,
      authorUserId: user.id,
      authorName: user.name,
      authorRole: member.role,
      body: parsed.data.body,
      createdAt: nowStamp(),
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "Unable to post comment." };
  }
}

export async function reviewTaskAction(
  input: Parameters<typeof reviewTask>[0]
): Promise<ActionResult> {
  const res = await reviewTask(input);
  if (!res.ok) return res;
  return { ok: true, id: res.id ?? "" };
}

"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, graphEdges, graphNodes, tasks } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export type ActionResult =
  | { ok: true; id: string }
  | { ok: false; error: string };

const createTaskSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  description: z.string().trim().max(500).optional().default(""),
  status: z.enum(["backlog", "in_progress", "review", "done"]).default("backlog"),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
});

function toInitials(name: string): string {
  const parts = name
    .replace(/^Dr\.\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "NR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function nowStamp(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

export async function createTaskAction(
  input: z.input<typeof createTaskSchema>
): Promise<ActionResult> {
  const parsed = createTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid task input",
    };
  }

  try {
    const { user } = await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const existing = await db
      .select({ code: tasks.code })
      .from(tasks)
      .where(eq(tasks.workspaceId, parsed.data.workspaceId));

    let maxNum = 100;
    for (const row of existing) {
      const match = row.code.match(/NR-(\d+)/i);
      if (match) {
        const n = Number.parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }

    const nextCode = `NR-${maxNum + 1}`;
    const id = `task-${Date.now()}`;

    await db.insert(tasks).values({
      id,
      code: nextCode,
      workspaceId: parsed.data.workspaceId,
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      priority: parsed.data.priority,
      assigneeUserId: user.id,
      assigneeName: user.name,
      assigneeInitials: toInitials(user.name),
      order: 0,
      updatedAt: nowStamp(),
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/board`);
    return { ok: true, id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot create tasks. Ask a Lead, Developer, or Researcher."
          : "Unable to create task.",
    };
  }
}

const createGraphNodeSchema = z.object({
  workspaceId: z.string().min(1),
  type: z.enum(["hypothesis", "paper", "dataset", "task"]),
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

    const id = `node-${Date.now()}`;
    const angle = existingNodes.length * 1.15;
    const posX = Math.round(
      Math.max(48, Math.min(500, 275 + Math.cos(angle) * 145))
    );
    const posY = Math.round(
      Math.max(36, Math.min(185, 110 + Math.sin(angle) * 65))
    );

    await db.insert(graphNodes).values({
      id,
      workspaceId: parsed.data.workspaceId,
      type: parsed.data.type,
      label: parsed.data.label,
      refId: null,
      posX,
      posY,
      isActive: existingNodes.length === 0,
      updatedAt: nowStamp(),
    });

    if (parsed.data.linkToActive) {
      const anchor =
        existingNodes.find((n) => n.isActive) ?? existingNodes[0] ?? null;
      if (anchor) {
        await db.insert(graphEdges).values({
          id: `edge-${Date.now()}`,
          workspaceId: parsed.data.workspaceId,
          sourceNodeId: id,
          targetNodeId: anchor.id,
          label: parsed.data.edgeLabel || "relates to",
        });
      }
    }

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    return { ok: true, id };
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

    const id = `cmt-${Date.now()}`;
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

const reviewTaskSchema = z.object({
  workspaceId: z.string().min(1),
  taskId: z.string().min(1),
  decision: z.enum(["approve", "request_changes"]),
  note: z.string().trim().max(300).optional().default(""),
});

export async function reviewTaskAction(
  input: z.input<typeof reviewTaskSchema>
): Promise<ActionResult> {
  const parsed = reviewTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid review request" };
  }

  try {
    const { user, member } = await requireWorkspaceMember(
      parsed.data.workspaceId,
      ["LEAD", "REVIEWER"]
    );

    const [task] = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.id, parsed.data.taskId),
          eq(tasks.workspaceId, parsed.data.workspaceId)
        )
      )
      .limit(1);

    if (!task) {
      return { ok: false, error: "Task not found." };
    }

    const nextStatus =
      parsed.data.decision === "approve" ? "done" : "in_progress";
    const ts = nowStamp();

    await db
      .update(tasks)
      .set({ status: nextStatus, updatedAt: ts })
      .where(eq(tasks.id, task.id));

    const commentId = `cmt-${Date.now()}`;
    const prefix =
      parsed.data.decision === "approve"
        ? `[APPROVED ${task.code}]`
        : `[CHANGES REQUESTED ${task.code}]`;
    const body = parsed.data.note
      ? `${prefix} ${parsed.data.note}`
      : parsed.data.decision === "approve"
        ? `${prefix} Verified and moved to Done.`
        : `${prefix} Returned to In Progress for revision.`;

    await db.insert(comments).values({
      id: commentId,
      workspaceId: parsed.data.workspaceId,
      taskId: task.id,
      authorUserId: user.id,
      authorName: user.name,
      authorRole: member.role,
      body,
      createdAt: ts,
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/board`);
    return { ok: true, id: task.id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Only LEAD or REVIEWER roles can approve or request changes."
          : "Unable to submit review.",
    };
  }
}

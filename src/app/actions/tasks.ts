"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, tasks, user } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export type TaskActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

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

const createTaskSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  description: z.string().trim().max(2000).optional().default(""),
  status: z.enum(["backlog", "in_progress", "review", "done"]).default("backlog"),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  assigneeUserId: z.string().optional(),
});

export async function createTask(
  input: z.input<typeof createTaskSchema>
): Promise<TaskActionResult> {
  const parsed = createTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid task input",
    };
  }

  try {
    const { user: currentUser } = await requireWorkspaceMember(
      parsed.data.workspaceId,
      ["LEAD", "DEVELOPER", "RESEARCHER"]
    );

    let assigneeId = currentUser.id;
    let assigneeName = currentUser.name;

    if (parsed.data.assigneeUserId) {
      const [found] = await db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(eq(user.id, parsed.data.assigneeUserId))
        .limit(1);
      if (found) {
        assigneeId = found.id;
        assigneeName = found.name;
      }
    }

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

    const id = `task-${Date.now()}`;
    await db.insert(tasks).values({
      id,
      code: `NR-${maxNum + 1}`,
      workspaceId: parsed.data.workspaceId,
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      priority: parsed.data.priority,
      assigneeUserId: assigneeId,
      assigneeName,
      assigneeInitials: toInitials(assigneeName),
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
          ? "Reviewers cannot create tasks."
          : "Unable to create task.",
    };
  }
}

const updateTaskSchema = z.object({
  workspaceId: z.string().min(1),
  taskId: z.string().min(1),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(["backlog", "in_progress", "review", "done"]),
  priority: z.enum(["low", "medium", "high"]),
  assigneeUserId: z.string().nullable().optional(),
});

export async function updateTask(
  input: z.input<typeof updateTaskSchema>
): Promise<TaskActionResult> {
  const parsed = updateTaskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid task update",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const updateValues: Partial<typeof tasks.$inferInsert> = {
      title: parsed.data.title,
      description: parsed.data.description,
      status: parsed.data.status,
      priority: parsed.data.priority,
      updatedAt: nowStamp(),
    };

    if (parsed.data.assigneeUserId) {
      const [found] = await db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(eq(user.id, parsed.data.assigneeUserId))
        .limit(1);
      if (found) {
        updateValues.assigneeUserId = found.id;
        updateValues.assigneeName = found.name;
        updateValues.assigneeInitials = toInitials(found.name);
      }
    }

    await db
      .update(tasks)
      .set(updateValues)
      .where(
        and(
          eq(tasks.id, parsed.data.taskId),
          eq(tasks.workspaceId, parsed.data.workspaceId)
        )
      );

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/board`);
    return { ok: true, id: parsed.data.taskId };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot edit task fields."
          : "Unable to update task.",
    };
  }
}

const moveTaskSchema = z.object({
  workspaceId: z.string().min(1),
  taskId: z.string().min(1),
  targetStatus: z.enum(["backlog", "in_progress", "review", "done"]),
  orderedTaskIds: z.array(z.string()).min(1),
});

export async function moveTask(
  input: z.input<typeof moveTaskSchema>
): Promise<TaskActionResult> {
  const parsed = moveTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid move request" };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const ts = nowStamp();
    await db.transaction(async (tx) => {
      for (let idx = 0; idx < parsed.data.orderedTaskIds.length; idx++) {
        const id = parsed.data.orderedTaskIds[idx];
        await tx
          .update(tasks)
          .set({
            status: parsed.data.targetStatus,
            order: idx,
            updatedAt: ts,
          })
          .where(
            and(
              eq(tasks.id, id),
              eq(tasks.workspaceId, parsed.data.workspaceId)
            )
          );
      }
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/board`);
    return { ok: true, id: parsed.data.taskId };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot drag tasks across columns."
          : "Unable to move task.",
    };
  }
}

export async function deleteTask(input: {
  workspaceId: string;
  taskId: string;
}): Promise<TaskActionResult> {
  try {
    const { user: currentUser, member } = await requireWorkspaceMember(
      input.workspaceId
    );

    const [task] = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.id, input.taskId),
          eq(tasks.workspaceId, input.workspaceId)
        )
      )
      .limit(1);

    if (!task) {
      return { ok: false, error: "Task not found." };
    }

    const canDelete =
      member.role === "LEAD" || task.assigneeUserId === currentUser.id;
    if (!canDelete) {
      return {
        ok: false,
        error: "Only LEAD or the task owner can delete this task.",
      };
    }

    await db.delete(tasks).where(eq(tasks.id, task.id));

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/board`);
    return { ok: true };
  } catch {
    return { ok: false, error: "Unable to delete task." };
  }
}

const reviewTaskSchema = z.object({
  workspaceId: z.string().min(1),
  taskId: z.string().min(1),
  decision: z.enum(["approve", "request_changes"]),
  note: z.string().trim().max(400).optional().default(""),
});

export async function reviewTask(
  input: z.input<typeof reviewTaskSchema>
): Promise<TaskActionResult> {
  const parsed = reviewTaskSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid review request" };
  }

  try {
    const { user: currentUser, member } = await requireWorkspaceMember(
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
      id: `cmt-${Date.now()}`,
      workspaceId: parsed.data.workspaceId,
      taskId: task.id,
      authorUserId: currentUser.id,
      authorName: currentUser.name,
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

const addCommentSchema = z.object({
  workspaceId: z.string().min(1),
  taskId: z.string().min(1),
  body: z.string().trim().min(1, "Comment cannot be empty").max(500),
});

export async function addTaskComment(
  input: z.input<typeof addCommentSchema>
): Promise<TaskActionResult> {
  const parsed = addCommentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid comment",
    };
  }

  try {
    const { user: currentUser, member } = await requireWorkspaceMember(
      parsed.data.workspaceId
    );

    const id = `cmt-${Date.now()}`;
    await db.insert(comments).values({
      id,
      workspaceId: parsed.data.workspaceId,
      taskId: parsed.data.taskId,
      authorUserId: currentUser.id,
      authorName: currentUser.name,
      authorRole: member.role,
      body: parsed.data.body,
      createdAt: nowStamp(),
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/board`);
    return { ok: true, id };
  } catch {
    return { ok: false, error: "Unable to add comment." };
  }
}

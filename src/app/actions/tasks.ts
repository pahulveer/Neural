"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, tasks, user, workspaceMembers } from "@/db/schema";
import { createId } from "@/lib/utils";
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
  return new Date().toISOString();
}

const createTaskSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160),
  description: z.string().trim().max(2000).optional().default(""),
  type: z.enum(["task", "bug", "spec", "feature"]).default("task"),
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
      const [memberRow] = await db
        .select({ id: user.id, name: user.name })
        .from(workspaceMembers)
        .innerJoin(user, eq(workspaceMembers.userId, user.id))
        .where(
          and(
            eq(workspaceMembers.workspaceId, parsed.data.workspaceId),
            eq(workspaceMembers.userId, parsed.data.assigneeUserId)
          )
        )
        .limit(1);

      if (!memberRow) {
        return {
          ok: false,
          error: "Assignee must be a member of this workspace.",
        };
      }
      assigneeId = memberRow.id;
      assigneeName = memberRow.name;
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

    const id = createId("task");
    await db.insert(tasks).values({
      id,
      code: `NR-${maxNum + 1}`,
      workspaceId: parsed.data.workspaceId,
      title: parsed.data.title,
      description: parsed.data.description,
      type: parsed.data.type,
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
  type: z.enum(["task", "bug", "spec", "feature"]).optional(),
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
      ...(parsed.data.type ? { type: parsed.data.type } : {}),
      status: parsed.data.status,
      priority: parsed.data.priority,
      updatedAt: nowStamp(),
    };

    if (parsed.data.assigneeUserId === null) {
      updateValues.assigneeUserId = null;
      updateValues.assigneeName = "Unassigned";
      updateValues.assigneeInitials = "--";
    } else if (parsed.data.assigneeUserId) {
      const [memberRow] = await db
        .select({ id: user.id, name: user.name })
        .from(workspaceMembers)
        .innerJoin(user, eq(workspaceMembers.userId, user.id))
        .where(
          and(
            eq(workspaceMembers.workspaceId, parsed.data.workspaceId),
            eq(workspaceMembers.userId, parsed.data.assigneeUserId)
          )
        )
        .limit(1);

      if (!memberRow) {
        return {
          ok: false,
          error: "Assignee must be a member of this workspace.",
        };
      }
      updateValues.assigneeUserId = memberRow.id;
      updateValues.assigneeName = memberRow.name;
      updateValues.assigneeInitials = toInitials(memberRow.name);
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

    const uniqueIds = Array.from(new Set(parsed.data.orderedTaskIds));
    const workspaceTasks = await db
      .select({ id: tasks.id, status: tasks.status })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, parsed.data.workspaceId),
          inArray(tasks.id, uniqueIds)
        )
      );

    if (workspaceTasks.length !== uniqueIds.length) {
      return {
        ok: false,
        error: "One or more tasks do not belong to this workspace.",
      };
    }

    const [movedTask] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(
        and(
          eq(tasks.id, parsed.data.taskId),
          eq(tasks.workspaceId, parsed.data.workspaceId)
        )
      )
      .limit(1);

    if (!movedTask) {
      return { ok: false, error: "Task not found in this workspace." };
    }

    const invalidStatusTask = workspaceTasks.find(
      (t) => t.id !== parsed.data.taskId && t.status !== parsed.data.targetStatus
    );
    if (invalidStatusTask) {
      return {
        ok: false,
        error: "Cannot reorder tasks from another column.",
      };
    }

    const ts = nowStamp();
    await db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({
          status: parsed.data.targetStatus,
          updatedAt: ts,
        })
        .where(
          and(
            eq(tasks.id, parsed.data.taskId),
            eq(tasks.workspaceId, parsed.data.workspaceId)
          )
        );

      for (let idx = 0; idx < uniqueIds.length; idx++) {
        const id = uniqueIds[idx];
        await tx
          .update(tasks)
          .set({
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

    if (task.status !== "review") {
      return {
        ok: false,
        error: "Only tasks currently in review can be approved or returned.",
      };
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

    if (task.status !== "review") {
      return {
        ok: false,
        error: "Only tasks currently in review can be approved or returned.",
      };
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
      id: createId("cmt"),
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

    const id = createId("cmt");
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

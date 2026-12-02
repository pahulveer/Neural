"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export type NoteActionResult =
  | { ok: true; id?: string; updatedAt?: string }
  | { ok: false; error: string };

function nowStamp(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

const createNoteSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().min(1).max(200).default("Untitled Lab Note"),
  content: z.string().max(100000).default(""),
});

export async function createNote(
  input: z.input<typeof createNoteSchema>
): Promise<NoteActionResult> {
  const parsed = createNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid note input",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const ts = nowStamp();

    await db.insert(notes).values({
      id,
      workspaceId: parsed.data.workspaceId,
      title: parsed.data.title,
      content: parsed.data.content,
      updatedAt: ts,
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/notes`);
    return { ok: true, id, updatedAt: ts };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot create lab notes."
          : "Unable to create note.",
    };
  }
}

const updateNoteSchema = z.object({
  workspaceId: z.string().min(1),
  noteId: z.string().min(1),
  title: z.string().trim().min(1, "Title cannot be empty").max(200),
  content: z.string().max(100000),
});

export async function updateNote(
  input: z.input<typeof updateNoteSchema>
): Promise<NoteActionResult> {
  const parsed = updateNoteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid note update",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const ts = nowStamp();
    await db
      .update(notes)
      .set({
        title: parsed.data.title,
        content: parsed.data.content,
        updatedAt: ts,
      })
      .where(
        and(
          eq(notes.id, parsed.data.noteId),
          eq(notes.workspaceId, parsed.data.workspaceId)
        )
      );

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/notes`);
    return { ok: true, id: parsed.data.noteId, updatedAt: ts };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot edit lab notes."
          : "Unable to save note.",
    };
  }
}

export async function deleteNote(input: {
  workspaceId: string;
  noteId: string;
}): Promise<NoteActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    await db
      .delete(notes)
      .where(
        and(
          eq(notes.id, input.noteId),
          eq(notes.workspaceId, input.workspaceId)
        )
      );

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/notes`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot delete lab notes."
          : "Unable to delete note.",
    };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { references } from "@/db/schema";
import { generateBibtex } from "@/lib/citations";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export type ReferenceActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

function nowStamp(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

const referenceSchema = z.object({
  workspaceId: z.string().min(1),
  title: z.string().trim().min(2, "Title is required").max(300),
  authors: z.string().trim().min(1, "Authors are required").max(400),
  year: z.coerce.number().int().min(1900).max(2100),
  doi: z.string().trim().max(160).optional().default(""),
  sourceUrl: z.string().trim().max(400).optional().default(""),
  abstract: z.string().trim().max(4000).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).default([]),
  bibtex: z.string().trim().max(4000).optional().default(""),
});

export async function createReference(
  input: z.input<typeof referenceSchema>
): Promise<ReferenceActionResult> {
  const parsed = referenceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid reference input",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const id = `ref-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const bibtex = generateBibtex({
      title: parsed.data.title,
      authors: parsed.data.authors,
      year: parsed.data.year,
      doi: parsed.data.doi,
      sourceUrl: parsed.data.sourceUrl,
      bibtex: parsed.data.bibtex,
    });

    await db.insert(references).values({
      id,
      workspaceId: parsed.data.workspaceId,
      title: parsed.data.title,
      authors: parsed.data.authors,
      year: parsed.data.year,
      doi: parsed.data.doi,
      sourceUrl: parsed.data.sourceUrl,
      abstract: parsed.data.abstract,
      tags: JSON.stringify(parsed.data.tags),
      bibtex,
      createdAt: nowStamp(),
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/references`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    revalidatePath(`/w/${parsed.data.workspaceId}/notes`);
    return { ok: true, id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot add references."
          : "Unable to create reference.",
    };
  }
}

const updateReferenceSchema = referenceSchema.extend({
  referenceId: z.string().min(1),
});

export async function updateReference(
  input: z.input<typeof updateReferenceSchema>
): Promise<ReferenceActionResult> {
  const parsed = updateReferenceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid reference update",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const bibtex = generateBibtex({
      title: parsed.data.title,
      authors: parsed.data.authors,
      year: parsed.data.year,
      doi: parsed.data.doi,
      sourceUrl: parsed.data.sourceUrl,
      bibtex: parsed.data.bibtex,
    });

    await db
      .update(references)
      .set({
        title: parsed.data.title,
        authors: parsed.data.authors,
        year: parsed.data.year,
        doi: parsed.data.doi,
        sourceUrl: parsed.data.sourceUrl,
        abstract: parsed.data.abstract,
        tags: JSON.stringify(parsed.data.tags),
        bibtex,
      })
      .where(
        and(
          eq(references.id, parsed.data.referenceId),
          eq(references.workspaceId, parsed.data.workspaceId)
        )
      );

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/references`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    revalidatePath(`/w/${parsed.data.workspaceId}/notes`);
    return { ok: true, id: parsed.data.referenceId };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot edit references."
          : "Unable to update reference.",
    };
  }
}

export async function deleteReference(input: {
  workspaceId: string;
  referenceId: string;
}): Promise<ReferenceActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    await db
      .delete(references)
      .where(
        and(
          eq(references.id, input.referenceId),
          eq(references.workspaceId, input.workspaceId)
        )
      );

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/references`);
    revalidatePath(`/w/${input.workspaceId}/graph`);
    revalidatePath(`/w/${input.workspaceId}/notes`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot delete references."
          : "Unable to delete reference.",
    };
  }
}

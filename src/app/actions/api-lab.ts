"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { apiEndpoints, graphNodes } from "@/db/schema";
import { createId } from "@/lib/utils";
import { mapWorkspaceAuthError, requireWorkspaceMember } from "@/lib/workspace-auth";

export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiHeaderRow {
  key: string;
  value: string;
  enabled: boolean;
}

export interface ApiEndpointRecord {
  id: string;
  workspaceId: string;
  name: string;
  method: ApiMethod;
  url: string;
  headersJson: string;
  body: string;
  linkedNodeId: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ApiEndpointActionResult =
  | { ok: true; endpoint?: ApiEndpointRecord; id?: string }
  | { ok: false; error: string };

const methodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]);

const headerRowSchema = z.object({
  key: z.string().max(200),
  value: z.string().max(4000),
  enabled: z.boolean(),
});

const urlSchema = z
  .string()
  .trim()
  .min(1, "URL is required")
  .max(2000, "URL must be at most 2000 characters")
  .refine(
    (val) => val.startsWith("http://") || val.startsWith("https://"),
    "URL must start with http:// or https://"
  );

const createApiEndpointSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  method: methodSchema.default("GET"),
  url: urlSchema,
  headersJson: z.string().max(50000).optional(),
  headers: z.array(headerRowSchema).max(100).optional(),
  body: z.string().max(100000, "Body cannot exceed 100,000 characters").default(""),
  linkedNodeId: z.string().trim().nullable().optional(),
});

const updateApiEndpointSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(120).optional(),
  method: methodSchema.optional(),
  url: urlSchema.optional(),
  headersJson: z.string().max(50000).optional(),
  headers: z.array(headerRowSchema).max(100).optional(),
  body: z.string().max(100000, "Body cannot exceed 100,000 characters").optional(),
  linkedNodeId: z.string().trim().nullable().optional(),
});

const deleteApiEndpointSchema = z.object({
  id: z.string().min(1),
});

function normalizeHeadersJson(
  headers?: ApiHeaderRow[],
  headersJson?: string
): string {
  if (headers) {
    return JSON.stringify(headers);
  }
  if (headersJson !== undefined) {
    try {
      const parsed = JSON.parse(headersJson);
      const validated = z.array(headerRowSchema).max(100).safeParse(parsed);
      if (validated.success) {
        return JSON.stringify(validated.data);
      }
    } catch {
      // Fall through to empty array if invalid JSON
    }
  }
  return "[]";
}

async function resolveLinkedNodeId(
  workspaceId: string,
  linkedNodeId: string | null | undefined
): Promise<string | null> {
  if (!linkedNodeId) return null;
  const [node] = await db
    .select({ id: graphNodes.id })
    .from(graphNodes)
    .where(
      and(
        eq(graphNodes.id, linkedNodeId),
        eq(graphNodes.workspaceId, workspaceId)
      )
    )
    .limit(1);
  return node ? node.id : null;
}

export async function createApiEndpoint(
  workspaceId: string,
  input: z.input<typeof createApiEndpointSchema>
): Promise<ApiEndpointActionResult> {
  const parsed = createApiEndpointSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid endpoint input",
    };
  }

  try {
    const { user } = await requireWorkspaceMember(workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const id = createId("api");
    const now = new Date().toISOString();
    const headersJson = normalizeHeadersJson(
      parsed.data.headers,
      parsed.data.headersJson
    );
    const linkedNodeId = await resolveLinkedNodeId(
      workspaceId,
      parsed.data.linkedNodeId
    );

    const record: ApiEndpointRecord = {
      id,
      workspaceId,
      name: parsed.data.name,
      method: parsed.data.method,
      url: parsed.data.url,
      headersJson,
      body: parsed.data.body,
      linkedNodeId,
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(apiEndpoints).values(record);

    revalidatePath(`/w/${workspaceId}/api-lab`);
    revalidatePath(`/w/${workspaceId}`);
    return { ok: true, id, endpoint: record };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot create API endpoints."
          : mapWorkspaceAuthError(err, "Unable to create API endpoint."),
    };
  }
}

export async function updateApiEndpoint(
  workspaceId: string,
  input: z.input<typeof updateApiEndpointSchema>
): Promise<ApiEndpointActionResult> {
  const parsed = updateApiEndpointSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid endpoint update",
    };
  }

  try {
    await requireWorkspaceMember(workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const now = new Date().toISOString();
    const updates: Partial<typeof apiEndpoints.$inferInsert> = {
      updatedAt: now,
    };

    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.method !== undefined) updates.method = parsed.data.method;
    if (parsed.data.url !== undefined) updates.url = parsed.data.url;
    if (parsed.data.body !== undefined) updates.body = parsed.data.body;
    if (
      parsed.data.headers !== undefined ||
      parsed.data.headersJson !== undefined
    ) {
      updates.headersJson = normalizeHeadersJson(
        parsed.data.headers,
        parsed.data.headersJson
      );
    }
    if (parsed.data.linkedNodeId !== undefined) {
      updates.linkedNodeId = await resolveLinkedNodeId(
        workspaceId,
        parsed.data.linkedNodeId
      );
    }

    const [updated] = await db
      .update(apiEndpoints)
      .set(updates)
      .where(
        and(
          eq(apiEndpoints.id, parsed.data.id),
          eq(apiEndpoints.workspaceId, workspaceId)
        )
      )
      .returning();

    if (!updated) {
      return { ok: false, error: "Endpoint not found." };
    }

    revalidatePath(`/w/${workspaceId}/api-lab`);
    revalidatePath(`/w/${workspaceId}`);
    return { ok: true, id: updated.id, endpoint: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot edit API endpoints."
          : mapWorkspaceAuthError(err, "Unable to update API endpoint."),
    };
  }
}

export async function deleteApiEndpoint(
  workspaceId: string,
  input: z.input<typeof deleteApiEndpointSchema>
): Promise<ApiEndpointActionResult> {
  const parsed = deleteApiEndpointSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid endpoint ID." };
  }

  try {
    await requireWorkspaceMember(workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const deleted = await db
      .delete(apiEndpoints)
      .where(
        and(
          eq(apiEndpoints.id, parsed.data.id),
          eq(apiEndpoints.workspaceId, workspaceId)
        )
      )
      .returning({ id: apiEndpoints.id });

    if (deleted.length === 0) {
      return { ok: false, error: "Endpoint not found." };
    }

    revalidatePath(`/w/${workspaceId}/api-lab`);
    revalidatePath(`/w/${workspaceId}`);
    return { ok: true, id: parsed.data.id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers cannot delete API endpoints."
          : mapWorkspaceAuthError(err, "Unable to delete API endpoint."),
    };
  }
}

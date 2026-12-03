"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { graphEdges, graphNodes } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export type GraphActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

function nowStamp(): string {
  return new Date().toISOString();
}

const createNodeSchema = z.object({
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
  label: z.string().trim().min(1, "Label is required").max(160),
  refId: z.string().nullable().optional(),
  posX: z.number().default(180),
  posY: z.number().default(140),
});

export async function createGraphNode(
  input: z.input<typeof createNodeSchema>
): Promise<GraphActionResult> {
  const parsed = createNodeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid node input",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const id = `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await db.insert(graphNodes).values({
      id,
      workspaceId: parsed.data.workspaceId,
      type: parsed.data.type,
      label: parsed.data.label,
      refId: parsed.data.refId ?? null,
      posX: parsed.data.posX,
      posY: parsed.data.posY,
      isActive: false,
      updatedAt: nowStamp(),
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    return { ok: true, id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers have read-only access to the Neural Graph."
          : "Unable to create graph node.",
    };
  }
}

const updateNodeSchema = z.object({
  workspaceId: z.string().min(1),
  nodeId: z.string().min(1),
  type: z
    .enum([
      "hypothesis",
      "paper",
      "dataset",
      "task",
      "service",
      "api",
      "spec",
      "bug",
    ])
    .optional(),
  label: z.string().trim().min(1).max(160).optional(),
  refId: z.string().nullable().optional(),
  posX: z.number().optional(),
  posY: z.number().optional(),
  isActive: z.boolean().optional(),
});

export async function updateGraphNode(
  input: z.input<typeof updateNodeSchema>
): Promise<GraphActionResult> {
  const parsed = updateNodeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid node update",
    };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const values: Partial<typeof graphNodes.$inferInsert> = {
      updatedAt: nowStamp(),
    };
    if (parsed.data.type !== undefined) values.type = parsed.data.type;
    if (parsed.data.label !== undefined) values.label = parsed.data.label;
    if (parsed.data.refId !== undefined) values.refId = parsed.data.refId;
    if (parsed.data.posX !== undefined) values.posX = parsed.data.posX;
    if (parsed.data.posY !== undefined) values.posY = parsed.data.posY;
    if (parsed.data.isActive !== undefined) values.isActive = parsed.data.isActive;

    await db
      .update(graphNodes)
      .set(values)
      .where(
        and(
          eq(graphNodes.id, parsed.data.nodeId),
          eq(graphNodes.workspaceId, parsed.data.workspaceId)
        )
      );

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    return { ok: true, id: parsed.data.nodeId };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers have read-only access to the Neural Graph."
          : "Unable to update graph node.",
    };
  }
}

const batchPositionsSchema = z.object({
  workspaceId: z.string().min(1),
  positions: z.array(
    z.object({
      id: z.string().min(1),
      posX: z.number(),
      posY: z.number(),
    })
  ),
});

export async function updateGraphNodePositions(
  input: z.input<typeof batchPositionsSchema>
): Promise<GraphActionResult> {
  const parsed = batchPositionsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid layout positions" };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const ts = nowStamp();
    await db.transaction(async (tx) => {
      for (const item of parsed.data.positions) {
        await tx
          .update(graphNodes)
          .set({ posX: item.posX, posY: item.posY, updatedAt: ts })
          .where(
            and(
              eq(graphNodes.id, item.id),
              eq(graphNodes.workspaceId, parsed.data.workspaceId)
            )
          );
      }
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers have read-only access to the Neural Graph."
          : "Unable to save node layout.",
    };
  }
}

export async function deleteGraphNode(input: {
  workspaceId: string;
  nodeId: string;
}): Promise<GraphActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    await db
      .delete(graphNodes)
      .where(
        and(
          eq(graphNodes.id, input.nodeId),
          eq(graphNodes.workspaceId, input.workspaceId)
        )
      );

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/graph`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers have read-only access to the Neural Graph."
          : "Unable to delete graph node.",
    };
  }
}

const createEdgeSchema = z.object({
  workspaceId: z.string().min(1),
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
  label: z.string().trim().max(48).default("relates to"),
});

export async function createGraphEdge(
  input: z.input<typeof createEdgeSchema>
): Promise<GraphActionResult> {
  const parsed = createEdgeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid edge input" };
  }
  if (parsed.data.sourceNodeId === parsed.data.targetNodeId) {
    return { ok: false, error: "Cannot connect a node to itself." };
  }

  try {
    await requireWorkspaceMember(parsed.data.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const nodesInWorkspace = await db
      .select({ id: graphNodes.id })
      .from(graphNodes)
      .where(
        and(
          eq(graphNodes.workspaceId, parsed.data.workspaceId),
          inArray(graphNodes.id, [
            parsed.data.sourceNodeId,
            parsed.data.targetNodeId,
          ])
        )
      );

    if (nodesInWorkspace.length !== 2) {
      return {
        ok: false,
        error: "Both source and target nodes must belong to this workspace.",
      };
    }

    const id = `edge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const ts = nowStamp();

    await db.transaction(async (tx) => {
      await tx.insert(graphEdges).values({
        id,
        workspaceId: parsed.data.workspaceId,
        sourceNodeId: parsed.data.sourceNodeId,
        targetNodeId: parsed.data.targetNodeId,
        label: parsed.data.label || "relates to",
      });
      await tx
        .update(graphNodes)
        .set({ updatedAt: ts })
        .where(
          and(
            eq(graphNodes.id, parsed.data.sourceNodeId),
            eq(graphNodes.workspaceId, parsed.data.workspaceId)
          )
        );
    });

    revalidatePath(`/w/${parsed.data.workspaceId}`);
    revalidatePath(`/w/${parsed.data.workspaceId}/graph`);
    return { ok: true, id };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers have read-only access to the Neural Graph."
          : "Unable to create edge.",
    };
  }
}

export async function updateGraphEdge(input: {
  workspaceId: string;
  edgeId: string;
  label: string;
}): Promise<GraphActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const [edge] = await db
      .select()
      .from(graphEdges)
      .where(
        and(
          eq(graphEdges.id, input.edgeId),
          eq(graphEdges.workspaceId, input.workspaceId)
        )
      )
      .limit(1);

    if (!edge) {
      return { ok: false, error: "Edge not found." };
    }

    const ts = nowStamp();
    await db.transaction(async (tx) => {
      await tx
        .update(graphEdges)
        .set({ label: input.label.trim() })
        .where(
          and(
            eq(graphEdges.id, edge.id),
            eq(graphEdges.workspaceId, input.workspaceId)
          )
        );
      await tx
        .update(graphNodes)
        .set({ updatedAt: ts })
        .where(
          and(
            eq(graphNodes.id, edge.sourceNodeId),
            eq(graphNodes.workspaceId, input.workspaceId)
          )
        );
    });

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/graph`);
    return { ok: true, id: edge.id };
  } catch {
    return { ok: false, error: "Unable to update edge." };
  }
}

export async function deleteGraphEdge(input: {
  workspaceId: string;
  edgeId: string;
}): Promise<GraphActionResult> {
  try {
    await requireWorkspaceMember(input.workspaceId, [
      "LEAD",
      "DEVELOPER",
      "RESEARCHER",
    ]);

    const [edge] = await db
      .select()
      .from(graphEdges)
      .where(
        and(
          eq(graphEdges.id, input.edgeId),
          eq(graphEdges.workspaceId, input.workspaceId)
        )
      )
      .limit(1);

    if (!edge) {
      return { ok: false, error: "Edge not found." };
    }

    const ts = nowStamp();
    await db.transaction(async (tx) => {
      await tx
        .delete(graphEdges)
        .where(
          and(
            eq(graphEdges.id, edge.id),
            eq(graphEdges.workspaceId, input.workspaceId)
          )
        );
      await tx
        .update(graphNodes)
        .set({ updatedAt: ts })
        .where(
          and(
            eq(graphNodes.id, edge.sourceNodeId),
            eq(graphNodes.workspaceId, input.workspaceId)
          )
        );
    });

    revalidatePath(`/w/${input.workspaceId}`);
    revalidatePath(`/w/${input.workspaceId}/graph`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message === "FORBIDDEN_ROLE"
          ? "Reviewers have read-only access to the Neural Graph."
          : "Unable to delete edge.",
    };
  }
}

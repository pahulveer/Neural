import React, { Suspense } from "react";
import { connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { graphEdges, graphNodes, references, tasks } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { NeuralGraphClient } from "@/components/graph/NeuralGraphClient";
import type {
  GraphEdgeRecord,
  GraphLinkOption,
  GraphNodeRecord,
} from "@/components/graph/types";

async function GraphPageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { member } = await requireWorkspaceMember(workspaceId);

  const [nodeRows, edgeRows, taskRows, refRows] = await Promise.all([
    db
      .select()
      .from(graphNodes)
      .where(eq(graphNodes.workspaceId, workspaceId)),
    db
      .select()
      .from(graphEdges)
      .where(eq(graphEdges.workspaceId, workspaceId)),
    db
      .select({ id: tasks.id, code: tasks.code, title: tasks.title })
      .from(tasks)
      .where(eq(tasks.workspaceId, workspaceId))
      .orderBy(asc(tasks.code)),
    db
      .select({ id: references.id, title: references.title })
      .from(references)
      .where(eq(references.workspaceId, workspaceId)),
  ]);

  const initialNodes: GraphNodeRecord[] = nodeRows.map((n) => ({
    id: n.id,
    type: n.type,
    label: n.label,
    refId: n.refId,
    posX: n.posX,
    posY: n.posY,
    isActive: n.isActive,
  }));

  const initialEdges: GraphEdgeRecord[] = edgeRows.map((e) => ({
    id: e.id,
    sourceNodeId: e.sourceNodeId,
    targetNodeId: e.targetNodeId,
    label: e.label,
  }));

  const linkOptions: GraphLinkOption[] = [
    ...taskRows.map((t) => ({
      id: t.id,
      kind: "task" as const,
      code: t.code,
      label: t.title,
    })),
    ...refRows.map((r) => ({
      id: r.id,
      kind: "reference" as const,
      label: r.title,
    })),
  ];

  const canEdit = member.role !== "REVIEWER";

  return (
    <NeuralGraphClient
      workspaceId={workspaceId}
      initialNodes={initialNodes}
      initialEdges={initialEdges}
      linkOptions={linkOptions}
      canEdit={canEdit}
    />
  );
}

function GraphFallback() {
  return <div className="neo-inset h-[560px] w-full animate-pulse" />;
}

export default function WorkspaceGraphPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<GraphFallback />}>
      <GraphPageInner params={params} />
    </Suspense>
  );
}

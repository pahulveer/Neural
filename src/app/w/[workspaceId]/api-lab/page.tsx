import React, { Suspense } from "react";
import { connection } from "next/server";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { apiEndpoints, graphNodes } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import {
  ApiLabClient,
  type ApiLabGraphNodeOption,
} from "@/components/api-lab/ApiLabClient";
import type { ApiEndpointRecord } from "@/app/actions/api-lab";

export const preferredRegion = "bom1";

async function ApiLabPageInner({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ endpoint?: string }>;
}) {
  await connection();
  const [{ workspaceId }, { endpoint: initialEndpointId }] = await Promise.all([
    params,
    searchParams,
  ]);
  const { member } = await requireWorkspaceMember(workspaceId);

  const [endpointRows, nodeRows] = await Promise.all([
    db
      .select()
      .from(apiEndpoints)
      .where(eq(apiEndpoints.workspaceId, workspaceId))
      .orderBy(desc(apiEndpoints.updatedAt)),
    db
      .select({
        id: graphNodes.id,
        label: graphNodes.label,
        type: graphNodes.type,
      })
      .from(graphNodes)
      .where(
        and(
          eq(graphNodes.workspaceId, workspaceId),
          inArray(graphNodes.type, ["api", "service"])
        )
      )
      .orderBy(asc(graphNodes.label)),
  ]);

  const initialEndpoints: ApiEndpointRecord[] = endpointRows.map((row) => ({
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    method: row.method,
    url: row.url,
    headersJson: row.headersJson,
    body: row.body,
    linkedNodeId: row.linkedNodeId,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));

  const graphNodeOptions: ApiLabGraphNodeOption[] = nodeRows.map((n) => ({
    id: n.id,
    label: n.label,
    type: n.type,
  }));

  return (
    <ApiLabClient
      workspaceId={workspaceId}
      initialEndpoints={initialEndpoints}
      graphNodes={graphNodeOptions}
      initialSelectedId={initialEndpointId}
      canEdit={member.role !== "REVIEWER"}
    />
  );
}

function ApiLabFallback() {
  return (
    <div className="flex flex-col lg:flex-row gap-4">
      <div className="neo-inset w-full lg:w-[260px] h-[560px] animate-pulse" />
      <div className="neo-inset flex-1 h-[560px] animate-pulse" />
    </div>
  );
}

export default function WorkspaceApiLabPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ endpoint?: string }>;
}) {
  return (
    <Suspense fallback={<ApiLabFallback />}>
      <ApiLabPageInner params={params} searchParams={searchParams} />
    </Suspense>
  );
}

import React, { Suspense } from "react";
import { connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { workspaceFiles } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { WorkspaceIdeClient } from "@/components/code/WorkspaceIdeClient";
import type { WorkspaceFileRecord } from "@/app/actions/code";

export const preferredRegion = "bom1";

async function CodePageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { member } = await requireWorkspaceMember(workspaceId);

  const fileRows = await db
    .select()
    .from(workspaceFiles)
    .where(eq(workspaceFiles.workspaceId, workspaceId))
    .orderBy(asc(workspaceFiles.path));

  const initialFiles: WorkspaceFileRecord[] = fileRows.map((f) => ({
    id: f.id,
    workspaceId: f.workspaceId,
    path: f.path,
    language: f.language,
    content: f.content,
    updatedBy: f.updatedBy,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }));

  return (
    <WorkspaceIdeClient
      workspaceId={workspaceId}
      initialFiles={initialFiles}
      canEdit={member.role !== "REVIEWER"}
    />
  );
}

function IdeFallback() {
  return (
    <div
      className="flex flex-col lg:flex-row gap-3 h-[calc(100vh-140px)] min-h-[540px]"
      aria-busy="true"
      aria-label="Loading Code IDE"
    >
      <div className="neo-inset w-full lg:w-[220px] h-48 lg:h-full animate-pulse" />
      <div className="neo-inset flex-1 h-72 lg:h-full animate-pulse" />
      <div className="neo-inset w-full lg:w-[360px] h-64 lg:h-full animate-pulse" />
    </div>
  );
}

export default function WorkspaceCodePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<IdeFallback />}>
      <CodePageInner params={params} />
    </Suspense>
  );
}

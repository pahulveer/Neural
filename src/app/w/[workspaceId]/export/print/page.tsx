import React, { Suspense } from "react";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { milestones, notes, references, tasks } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { PrintReportClient } from "@/components/workspace/PrintReportClient";

async function PrintReportInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { workspace } = await requireWorkspaceMember(workspaceId);

  const [milestoneRows, taskRows, noteRows, refRows] = await Promise.all([
    db
      .select({
        id: milestones.id,
        title: milestones.title,
        completed: milestones.completed,
      })
      .from(milestones)
      .where(eq(milestones.workspaceId, workspaceId))
      .orderBy(asc(milestones.order)),
    db
      .select({
        id: tasks.id,
        code: tasks.code,
        title: tasks.title,
        description: tasks.description,
        status: tasks.status,
        priority: tasks.priority,
        assigneeName: tasks.assigneeName,
      })
      .from(tasks)
      .where(eq(tasks.workspaceId, workspaceId))
      .orderBy(asc(tasks.order), desc(tasks.createdAt)),
    db
      .select({
        id: notes.id,
        title: notes.title,
        content: notes.content,
        updatedAt: notes.updatedAt,
      })
      .from(notes)
      .where(eq(notes.workspaceId, workspaceId))
      .orderBy(desc(notes.updatedAt)),
    db
      .select({
        id: references.id,
        title: references.title,
        authors: references.authors,
        year: references.year,
        doi: references.doi,
        sourceUrl: references.sourceUrl,
      })
      .from(references)
      .where(eq(references.workspaceId, workspaceId))
      .orderBy(desc(references.year), asc(references.title)),
  ]);

  return (
    <PrintReportClient
      workspace={{
        id: workspace.id,
        name: workspace.name,
        code: workspace.code,
        description: workspace.description,
      }}
      milestones={milestoneRows}
      tasks={taskRows}
      notes={noteRows}
      references={refRows}
      generatedDate={new Date().toISOString().slice(0, 10)}
    />
  );
}

export default function PrintReportPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="h-12 neo-raised animate-pulse" />
          <div className="h-[600px] neo-base animate-pulse" />
        </div>
      }
    >
      <PrintReportInner params={params} />
    </Suspense>
  );
}

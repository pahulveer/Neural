import React, { Suspense } from "react";
import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes, references, tasks } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import {
  LabNotesClient,
  type NoteItem,
  type NoteRefMention,
  type NoteTaskMention,
} from "@/components/notes/LabNotesClient";

async function NotesPageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { member } = await requireWorkspaceMember(workspaceId);

  const [noteRows, taskRows, refRows] = await Promise.all([
    db
      .select()
      .from(notes)
      .where(eq(notes.workspaceId, workspaceId))
      .orderBy(desc(notes.updatedAt)),
    db
      .select({ id: tasks.id, code: tasks.code, title: tasks.title })
      .from(tasks)
      .where(eq(tasks.workspaceId, workspaceId))
      .orderBy(asc(tasks.code)),
    db
      .select({ id: references.id, title: references.title, year: references.year })
      .from(references)
      .where(eq(references.workspaceId, workspaceId))
      .orderBy(desc(references.year)),
  ]);

  const initialNotes: NoteItem[] = noteRows.map((n) => ({
    id: n.id,
    title: n.title,
    content: n.content,
    updatedAt: n.updatedAt,
  }));

  const taskMentions: NoteTaskMention[] = taskRows;
  const refMentions: NoteRefMention[] = refRows;

  return (
    <LabNotesClient
      workspaceId={workspaceId}
      initialNotes={initialNotes}
      tasks={taskMentions}
      references={refMentions}
      canEdit={member.role !== "REVIEWER"}
    />
  );
}

function NotesFallback() {
  return (
    <div className="flex flex-col lg:flex-row gap-4">
      <div className="neo-inset w-full lg:w-[240px] h-[540px] animate-pulse" />
      <div className="neo-inset flex-1 h-[540px] animate-pulse" />
    </div>
  );
}

export default function WorkspaceNotesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<NotesFallback />}>
      <NotesPageInner params={params} />
    </Suspense>
  );
}

import React, { Suspense } from "react";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { references } from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import {
  ReferencesVaultClient,
  type ReferenceItem,
} from "@/components/references/ReferencesVaultClient";

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === "string")
      : [];
  } catch {
    return [];
  }
}

async function ReferencesPageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { member } = await requireWorkspaceMember(workspaceId);

  const rows = await db
    .select()
    .from(references)
    .where(eq(references.workspaceId, workspaceId))
    .orderBy(desc(references.year), desc(references.createdAt));

  const initialReferences: ReferenceItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    authors: r.authors,
    year: r.year,
    doi: r.doi,
    sourceUrl: r.sourceUrl,
    abstract: r.abstract,
    tags: parseTags(r.tags),
    bibtex: r.bibtex,
    createdAt: r.createdAt,
  }));

  return (
    <ReferencesVaultClient
      workspaceId={workspaceId}
      initialReferences={initialReferences}
      canEdit={member.role !== "REVIEWER"}
    />
  );
}

function ReferencesFallback() {
  return (
    <div className="space-y-4">
      <div className="neo-inset h-11 w-full animate-pulse" />
      <div className="neo-inset h-40 w-full animate-pulse" />
      <div className="neo-inset h-40 w-full animate-pulse" />
    </div>
  );
}

export default function WorkspaceReferencesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<ReferencesFallback />}>
      <ReferencesPageInner params={params} />
    </Suspense>
  );
}

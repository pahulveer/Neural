import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { references } from "@/db/schema";
import { generateBibtex } from "@/lib/citations";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "workspace"
  );
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;

  try {
    const { workspace } = await requireWorkspaceMember(workspaceId);

    const refRows = await db
      .select()
      .from(references)
      .where(eq(references.workspaceId, workspaceId))
      .orderBy(desc(references.year), asc(references.title));

    const bibContent =
      refRows.length === 0
        ? `% No references found for ${workspace.name} (${workspace.code})\n`
        : refRows
            .map((ref) =>
              generateBibtex({
                title: ref.title,
                authors: ref.authors,
                year: ref.year,
                doi: ref.doi || undefined,
                sourceUrl: ref.sourceUrl || undefined,
                bibtex: ref.bibtex || undefined,
              })
            )
            .join("\n\n") + "\n";

    const slug = toSlug(workspace.name);
    return new NextResponse(bibContent, {
      status: 200,
      headers: {
        "Content-Type": "application/x-bibtex; charset=utf-8",
        "Content-Disposition": `attachment; filename="neural-${slug}.bib"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    const status =
      msg === "UNAUTHENTICATED" ? 401 : msg === "WORKSPACE_NOT_FOUND" ? 404 : 403;
    return NextResponse.json({ error: msg }, { status });
  }
}

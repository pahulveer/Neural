import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  apiEndpoints,
  graphNodes,
  notes,
  references,
  tasks,
} from "@/db/schema";
import { requireWorkspaceMember } from "@/lib/workspace-auth";

export const preferredRegion = "bom1";

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;

  try {
    await requireWorkspaceMember(workspaceId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unauthorized";
    const status = msg === "UNAUTHENTICATED" ? 401 : 403;
    return NextResponse.json({ error: msg }, { status });
  }

  const rawQ = req.nextUrl.searchParams.get("q") ?? "";
  const q = rawQ.trim().slice(0, 80);

  if (!q) {
    const [recentTasks, recentNotes, recentNodes, recentRefs, recentApis] =
      await Promise.all([
        db
          .select({
            id: tasks.id,
            code: tasks.code,
            title: tasks.title,
            status: tasks.status,
            type: tasks.type,
            updatedAt: tasks.updatedAt,
          })
          .from(tasks)
          .where(eq(tasks.workspaceId, workspaceId))
          .orderBy(desc(tasks.updatedAt))
          .limit(6),
        db
          .select({
            id: notes.id,
            title: notes.title,
            updatedAt: notes.updatedAt,
          })
          .from(notes)
          .where(eq(notes.workspaceId, workspaceId))
          .orderBy(desc(notes.updatedAt))
          .limit(6),
        db
          .select({
            id: graphNodes.id,
            label: graphNodes.label,
            type: graphNodes.type,
            updatedAt: graphNodes.updatedAt,
          })
          .from(graphNodes)
          .where(eq(graphNodes.workspaceId, workspaceId))
          .orderBy(desc(graphNodes.updatedAt))
          .limit(6),
        db
          .select({
            id: references.id,
            title: references.title,
            year: references.year,
            createdAt: references.createdAt,
          })
          .from(references)
          .where(eq(references.workspaceId, workspaceId))
          .orderBy(desc(references.createdAt))
          .limit(6),
        db
          .select({
            id: apiEndpoints.id,
            name: apiEndpoints.name,
            method: apiEndpoints.method,
            url: apiEndpoints.url,
            updatedAt: apiEndpoints.updatedAt,
          })
          .from(apiEndpoints)
          .where(eq(apiEndpoints.workspaceId, workspaceId))
          .orderBy(desc(apiEndpoints.updatedAt))
          .limit(6),
      ]);

    type RecentUnion =
      | {
          kind: "task";
          ts: string;
          item: {
            id: string;
            code: string;
            title: string;
            status: string;
            type: string;
            href: string;
          };
        }
      | {
          kind: "note";
          ts: string;
          item: { id: string; title: string; updatedAt: string; href: string };
        }
      | {
          kind: "node";
          ts: string;
          item: { id: string; label: string; type: string; href: string };
        }
      | {
          kind: "ref";
          ts: string;
          item: { id: string; title: string; year: number; href: string };
        }
      | {
          kind: "api";
          ts: string;
          item: {
            id: string;
            name: string;
            method: string;
            url: string;
            href: string;
          };
        };

    const merged: RecentUnion[] = [
      ...recentTasks.map((t) => ({
        kind: "task" as const,
        ts: t.updatedAt,
        item: {
          id: t.id,
          code: t.code,
          title: t.title,
          status: t.status,
          type: t.type,
          href: `/w/${workspaceId}/board?task=${t.id}`,
        },
      })),
      ...recentNotes.map((n) => ({
        kind: "note" as const,
        ts: n.updatedAt,
        item: {
          id: n.id,
          title: n.title,
          updatedAt: n.updatedAt,
          href: `/w/${workspaceId}/notes?note=${n.id}`,
        },
      })),
      ...recentNodes.map((g) => ({
        kind: "node" as const,
        ts: g.updatedAt,
        item: {
          id: g.id,
          label: g.label,
          type: g.type,
          href: `/w/${workspaceId}/graph?node=${g.id}`,
        },
      })),
      ...recentRefs.map((r) => ({
        kind: "ref" as const,
        ts: r.createdAt,
        item: {
          id: r.id,
          title: r.title,
          year: r.year,
          href: `/w/${workspaceId}/references?ref=${r.id}`,
        },
      })),
      ...recentApis.map((a) => ({
        kind: "api" as const,
        ts: a.updatedAt,
        item: {
          id: a.id,
          name: a.name,
          method: a.method,
          url: a.url,
          href: `/w/${workspaceId}/api-lab?endpoint=${a.id}`,
        },
      })),
    ];

    merged.sort((a, b) => {
      const ams = Date.parse(a.ts) || 0;
      const bms = Date.parse(b.ts) || 0;
      return bms - ams;
    });

    const top6 = merged.slice(0, 6);

    return NextResponse.json({
      query: "",
      tasks: top6.filter((x) => x.kind === "task").map((x) => x.item),
      labNotes: top6.filter((x) => x.kind === "note").map((x) => x.item),
      graphNodes: top6.filter((x) => x.kind === "node").map((x) => x.item),
      references: top6.filter((x) => x.kind === "ref").map((x) => x.item),
      apiEndpoints: top6.filter((x) => x.kind === "api").map((x) => x.item),
    });
  }

  const pattern = `%${escapeLike(q.toLowerCase())}%`;

  const [taskRows, noteRows, nodeRows, refRows, apiRows] = await Promise.all([
    db
      .select({
        id: tasks.id,
        code: tasks.code,
        title: tasks.title,
        status: tasks.status,
        type: tasks.type,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.workspaceId, workspaceId),
          or(
            sql`lower(${tasks.code}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${tasks.title}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${tasks.description}) LIKE ${pattern} ESCAPE '\\'`
          )
        )
      )
      .orderBy(desc(tasks.updatedAt))
      .limit(5),
    db
      .select({
        id: notes.id,
        title: notes.title,
        updatedAt: notes.updatedAt,
      })
      .from(notes)
      .where(
        and(
          eq(notes.workspaceId, workspaceId),
          or(
            sql`lower(${notes.title}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${notes.content}) LIKE ${pattern} ESCAPE '\\'`
          )
        )
      )
      .orderBy(desc(notes.updatedAt))
      .limit(5),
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
          or(
            sql`lower(${graphNodes.label}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${graphNodes.type}) LIKE ${pattern} ESCAPE '\\'`
          )
        )
      )
      .orderBy(desc(graphNodes.updatedAt))
      .limit(5),
    db
      .select({
        id: references.id,
        title: references.title,
        year: references.year,
      })
      .from(references)
      .where(
        and(
          eq(references.workspaceId, workspaceId),
          or(
            sql`lower(${references.title}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${references.authors}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${references.tags}) LIKE ${pattern} ESCAPE '\\'`
          )
        )
      )
      .orderBy(desc(references.createdAt))
      .limit(5),
    db
      .select({
        id: apiEndpoints.id,
        name: apiEndpoints.name,
        method: apiEndpoints.method,
        url: apiEndpoints.url,
      })
      .from(apiEndpoints)
      .where(
        and(
          eq(apiEndpoints.workspaceId, workspaceId),
          or(
            sql`lower(${apiEndpoints.name}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${apiEndpoints.url}) LIKE ${pattern} ESCAPE '\\'`,
            sql`lower(${apiEndpoints.method}) LIKE ${pattern} ESCAPE '\\'`
          )
        )
      )
      .orderBy(desc(apiEndpoints.updatedAt))
      .limit(5),
  ]);

  return NextResponse.json({
    query: q,
    tasks: taskRows.map((t) => ({
      ...t,
      href: `/w/${workspaceId}/board?task=${t.id}`,
    })),
    labNotes: noteRows.map((n) => ({
      ...n,
      href: `/w/${workspaceId}/notes?note=${n.id}`,
    })),
    graphNodes: nodeRows.map((g) => ({
      ...g,
      href: `/w/${workspaceId}/graph?node=${g.id}`,
    })),
    references: refRows.map((r) => ({
      ...r,
      href: `/w/${workspaceId}/references?ref=${r.id}`,
    })),
    apiEndpoints: apiRows.map((a) => ({
      ...a,
      href: `/w/${workspaceId}/api-lab?endpoint=${a.id}`,
    })),
  });
}

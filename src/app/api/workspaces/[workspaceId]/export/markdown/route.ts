import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { milestones, notes, references, tasks } from "@/db/schema";
import { formatApaCitation } from "@/lib/citations";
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

    const [milestoneRows, taskRows, noteRows, refRows] = await Promise.all([
      db
        .select()
        .from(milestones)
        .where(eq(milestones.workspaceId, workspaceId))
        .orderBy(asc(milestones.order)),
      db
        .select()
        .from(tasks)
        .where(eq(tasks.workspaceId, workspaceId))
        .orderBy(asc(tasks.order), desc(tasks.createdAt)),
      db
        .select()
        .from(notes)
        .where(eq(notes.workspaceId, workspaceId))
        .orderBy(desc(notes.updatedAt)),
      db
        .select()
        .from(references)
        .where(eq(references.workspaceId, workspaceId))
        .orderBy(desc(references.year), asc(references.title)),
    ]);

    const activeTasks = taskRows.filter((t) => t.status !== "done");
    const completedTasks = taskRows.filter((t) => t.status === "done");

    const lines: string[] = [
      `# ${workspace.name}`,
      "",
      `**Lab Code:** \`${workspace.code}\`  `,
      `**Exported:** ${new Date().toISOString().slice(0, 10)}`,
      "",
      "## Overview",
      "",
      workspace.description || "No workspace description provided.",
      "",
      "## Milestones",
      "",
    ];

    if (milestoneRows.length === 0) {
      lines.push("_No milestones recorded._", "");
    } else {
      for (const ms of milestoneRows) {
        lines.push(`- [${ms.completed ? "x" : " "}] ${ms.title}`);
      }
      lines.push("");
    }

    lines.push("## Active Tasks", "");
    if (activeTasks.length === 0) {
      lines.push("_No active tasks._", "");
    } else {
      for (const task of activeTasks) {
        lines.push(
          `### ${task.code} — ${task.title}`,
          `- **Status:** \`${task.status.toUpperCase()}\` | **Priority:** \`${task.priority.toUpperCase()}\` | **Assignee:** ${task.assigneeName}`,
          ""
        );
        if (task.description.trim()) {
          lines.push(task.description.trim(), "");
        }
      }
    }

    lines.push("## Completed Tasks", "");
    if (completedTasks.length === 0) {
      lines.push("_No completed tasks._", "");
    } else {
      for (const task of completedTasks) {
        lines.push(
          `- [x] **${task.code}** ${task.title} _(${task.assigneeName})_`
        );
      }
      lines.push("");
    }

    lines.push("## Lab Notes", "");
    if (noteRows.length === 0) {
      lines.push("_No lab notes recorded._", "");
    } else {
      for (const note of noteRows) {
        lines.push(
          `### ${note.title}`,
          `_Last updated: ${note.updatedAt}_`,
          "",
          note.content.trim() || "_Empty note._",
          ""
        );
      }
    }

    lines.push("## References", "");
    if (refRows.length === 0) {
      lines.push("_No references saved._", "");
    } else {
      refRows.forEach((ref, idx) => {
        const formatted = formatApaCitation({
          title: ref.title,
          authors: ref.authors,
          year: ref.year,
          doi: ref.doi || undefined,
          sourceUrl: ref.sourceUrl || undefined,
        });
        lines.push(`${idx + 1}. ${formatted}`);
      });
      lines.push("");
    }

    const slug = toSlug(workspace.name);
    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="neural-${slug}.md"`,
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

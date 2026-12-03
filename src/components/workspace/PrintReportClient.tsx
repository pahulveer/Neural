"use client";

import React from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { ArrowLeft, CheckSquare, Printer, Square } from "lucide-react";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { formatApaCitation } from "@/lib/citations";
import { pluralize } from "@/lib/utils";

interface PrintReportClientProps {
  workspace: {
    id: string;
    name: string;
    code: string;
    description: string;
  };
  milestones: Array<{
    id: string;
    title: string;
    completed: boolean;
  }>;
  tasks: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    status: "backlog" | "in_progress" | "review" | "done";
    priority: "low" | "medium" | "high";
    assigneeName: string;
  }>;
  notes: Array<{
    id: string;
    title: string;
    content: string;
    updatedAt: string;
  }>;
  references: Array<{
    id: string;
    title: string;
    authors: string;
    year: number;
    doi: string;
    sourceUrl: string;
  }>;
  generatedDate: string;
}

export function PrintReportClient({
  workspace,
  milestones,
  tasks,
  notes,
  references,
  generatedDate,
}: PrintReportClientProps) {
  const completedCount = milestones.filter((m) => m.completed).length;

  return (
    <div className="space-y-6">
      {/* Screen-only toolbar */}
      <div className="no-print neo-raised px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href={`/w/${workspace.id}/settings`}>
            <NeoButton variant="secondary" size="sm">
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Back to Settings</span>
            </NeoButton>
          </Link>
          <span className="font-mono text-xs text-ink-muted">
            Print-Ready Research Report
          </span>
        </div>

        <NeoButton
          variant="primary"
          size="sm"
          onClick={() => window.print()}
        >
          <Printer className="w-3.5 h-3.5" strokeWidth={2} />
          <span>Print / Save PDF</span>
        </NeoButton>
      </div>

      {/* Printable Report Sheet */}
      <article className="neo-base p-6 sm:p-10 max-w-4xl mx-auto space-y-8 print:border-0 print:p-0">
        {/* Report Header */}
        <header className="border-b-2 border-ink pb-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">
              {workspace.code}
            </span>
            <span className="font-mono text-xs text-ink-muted">
              NEURAL REPORT · {generatedDate}
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            {workspace.name}
          </h1>
          <p className="font-sans text-sm text-ink-muted leading-relaxed">
            {workspace.description}
          </p>
        </header>

        {/* Milestones */}
        <section className="print-section space-y-3">
          <div className="flex items-center justify-between border-b border-hairline pb-1.5">
            <h2 className="font-display text-lg font-bold text-ink">
              1. Milestones
            </h2>
            <NeoBadge variant="inset">
              {completedCount} / {milestones.length} COMPLETE
            </NeoBadge>
          </div>
          {milestones.length === 0 ? (
            <p className="font-mono text-xs text-ink-muted">
              No milestones recorded.
            </p>
          ) : (
            <ul className="space-y-2">
              {milestones.map((ms) => (
                <li
                  key={ms.id}
                  className="flex items-start gap-2.5 text-sm text-ink"
                >
                  {ms.completed ? (
                    <CheckSquare
                      className="w-4 h-4 shrink-0 mt-0.5 text-ink"
                      strokeWidth={2}
                    />
                  ) : (
                    <Square
                      className="w-4 h-4 shrink-0 mt-0.5 text-ink-muted"
                      strokeWidth={2}
                    />
                  )}
                  <span
                    className={
                      ms.completed ? "line-through text-ink-muted" : "font-medium"
                    }
                  >
                    {ms.title}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tasks Summary */}
        <section className="print-section space-y-3">
          <div className="flex items-center justify-between border-b border-hairline pb-1.5">
            <h2 className="font-display text-lg font-bold text-ink">
              2. Research Tasks
            </h2>
            <NeoBadge variant="inset">{tasks.length} TOTAL</NeoBadge>
          </div>
          {tasks.length === 0 ? (
            <p className="font-mono text-xs text-ink-muted">
              No tasks recorded.
            </p>
          ) : (
            <div className="border border-hairline rounded-[8px] overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-hairline bg-inset/60 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Title</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Priority</th>
                    <th className="py-2 px-3">Assignee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {tasks.map((task) => (
                    <tr key={task.id}>
                      <td className="py-2 px-3 font-mono font-semibold text-ink whitespace-nowrap">
                        {task.code}
                      </td>
                      <td className="py-2 px-3 text-ink font-medium">
                        {task.title}
                      </td>
                      <td className="py-2 px-3 font-mono uppercase text-[10px] text-ink-muted whitespace-nowrap">
                        {task.status.replace("_", " ")}
                      </td>
                      <td className="py-2 px-3 font-mono uppercase text-[10px] text-ink-muted whitespace-nowrap">
                        {task.priority}
                      </td>
                      <td className="py-2 px-3 text-ink-muted whitespace-nowrap">
                        {task.assigneeName}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Lab Notes */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-hairline pb-1.5">
            <h2 className="font-display text-lg font-bold text-ink">
              3. Lab Notes
            </h2>
            <NeoBadge variant="inset">{pluralize(notes.length, "NOTE")}</NeoBadge>
          </div>
          {notes.length === 0 ? (
            <p className="font-mono text-xs text-ink-muted">
              No lab notes recorded.
            </p>
          ) : (
            <div className="space-y-6">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className="print-section border border-hairline rounded-[8px] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2">
                    <h3 className="font-display text-base font-bold text-ink">
                      {note.title}
                    </h3>
                    <span className="font-mono text-[10px] text-ink-muted">
                      Updated {note.updatedAt}
                    </span>
                  </div>
                  <div className="prose prose-sm max-w-none text-ink [&_h1]:font-display [&_h2]:font-display [&_h3]:font-display [&_code]:font-mono [&_pre]:bg-inset [&_pre]:p-3 [&_pre]:rounded-[6px] [&_pre]:border [&_pre]:border-hairline">
                    <ReactMarkdown
                      remarkPlugins={[remarkMath]}
                      rehypePlugins={[rehypeKatex]}
                    >
                      {note.content || "_Empty note._"}
                    </ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* References */}
        <section className="print-section space-y-3">
          <div className="flex items-center justify-between border-b border-hairline pb-1.5">
            <h2 className="font-display text-lg font-bold text-ink">
              4. Bibliography
            </h2>
            <NeoBadge variant="inset">{pluralize(references.length, "SOURCE")}</NeoBadge>
          </div>
          {references.length === 0 ? (
            <p className="font-mono text-xs text-ink-muted">
              No references saved.
            </p>
          ) : (
            <ol className="list-decimal list-inside space-y-2 text-xs text-ink leading-relaxed">
              {references.map((ref) => (
                <li key={ref.id} className="break-words">
                  {formatApaCitation({
                    title: ref.title,
                    authors: ref.authors,
                    year: ref.year,
                    doi: ref.doi || undefined,
                    sourceUrl: ref.sourceUrl || undefined,
                  })}
                </li>
              ))}
            </ol>
          )}
        </section>
      </article>
    </div>
  );
}

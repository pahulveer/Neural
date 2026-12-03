"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bug,
  Check,
  FileCode2,
  ListTodo,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { createTask } from "@/app/actions/tasks";
import { ObsidianMarkdownPreview } from "@/components/notes/ObsidianMarkdownPreview";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import { cn } from "@/lib/utils";

type AiTab = "extract" | "structure";

interface ExtractedTask {
  title: string;
  description: string;
  type: "TASK" | "BUG" | "SPEC" | "FEATURE";
  priority: "HIGH" | "MEDIUM" | "LOW";
}

interface LabNoteAiModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  noteId: string;
  noteTitle: string;
  noteContent: string;
  existingNoteTitles: Set<string>;
  onApplyStructuredMarkdown: (markdown: string) => void;
}

const TASK_TYPE_STYLES: Record<ExtractedTask["type"], string> = {
  TASK: "bg-inset text-ink border-ink",
  BUG: "bg-[#F4E6E4] text-[#7D2B24] border-[#96423A] dark:bg-[#2C1D1B] dark:text-[#E59E96] dark:border-[#9E4A42]",
  SPEC: "bg-[#E6ECF2] text-[#2B4C6F] border-[#3B5E85] dark:bg-[#1E2630] dark:text-[#9FC0E3] dark:border-[#537AA6]",
  FEATURE:
    "bg-[#E4EDE7] text-[#224B36] border-[#2E5E45] dark:bg-[#1B2921] dark:text-[#98CFB0] dark:border-[#3D7A5B]",
};

function TaskTypeIcon({ type }: { type: ExtractedTask["type"] }) {
  if (type === "BUG") return <Bug className="w-3 h-3 shrink-0" strokeWidth={2} />;
  if (type === "SPEC")
    return <FileCode2 className="w-3 h-3 shrink-0" strokeWidth={2} />;
  if (type === "FEATURE")
    return <Sparkles className="w-3 h-3 shrink-0" strokeWidth={2} />;
  return <ListTodo className="w-3 h-3 shrink-0" strokeWidth={2} />;
}

export function LabNoteAiModal({
  open,
  onClose,
  workspaceId,
  noteId,
  noteTitle,
  noteContent,
  existingNoteTitles,
  onApplyStructuredMarkdown,
}: LabNoteAiModalProps) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<AiTab>("extract");
  const [prevSessionKey, setPrevSessionKey] = useState(`${open}:${noteId}`);

  // Extract Tasks state
  const [extractLoading, setExtractLoading] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractSummary, setExtractSummary] = useState<string | null>(null);
  const [extractedTasks, setExtractedTasks] = useState<ExtractedTask[]>([]);
  const [addingTaskIdx, setAddingTaskIdx] = useState<number | null>(null);
  const [addedTaskIndices, setAddedTaskIndices] = useState<Set<number>>(
    () => new Set()
  );

  // Structure Note state
  const [structureLoading, setStructureLoading] = useState(false);
  const [structureError, setStructureError] = useState<string | null>(null);
  const [structuredMarkdown, setStructuredMarkdown] = useState<string | null>(
    null
  );

  // Reset transient state when switching notes or reopening modal
  const currentSessionKey = `${open}:${noteId}`;
  if (currentSessionKey !== prevSessionKey) {
    setPrevSessionKey(currentSessionKey);
    if (!open) {
      setExtractError(null);
      setExtractSummary(null);
      setExtractedTasks([]);
      setAddedTaskIndices(new Set());
      setStructureError(null);
      setStructuredMarkdown(null);
    } else {
      setExtractError(null);
      setExtractSummary(null);
      setExtractedTasks([]);
      setAddedTaskIndices(new Set());
      setStructureError(null);
      setStructuredMarkdown(null);
    }
  }

  const trimmedContent = noteContent.trim();
  const contentTooShort = trimmedContent.length < 10;
  const contentTooLong = noteContent.length > 15000;
  const effectiveContent = contentTooLong
    ? noteContent.slice(0, 15000)
    : noteContent;

  const handleExtractTasks = async () => {
    if (contentTooShort || extractLoading) return;
    setExtractLoading(true);
    setExtractError(null);
    setAddedTaskIndices(new Set());

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "extract_tasks",
          noteTitle: noteTitle || "Untitled Note",
          noteContent: effectiveContent,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        summary?: string;
        tasks?: ExtractedTask[];
        error?: string;
      };

      if (!res.ok || !data.ok || !data.summary || !Array.isArray(data.tasks)) {
        setExtractError(data.error ?? "Failed to extract tasks from note.");
        return;
      }

      setExtractSummary(data.summary);
      setExtractedTasks(data.tasks);
    } catch {
      setExtractError("Network error while extracting tasks.");
    } finally {
      setExtractLoading(false);
    }
  };

  const handleAddTaskToBoard = async (task: ExtractedTask, index: number) => {
    if (addingTaskIdx !== null || addedTaskIndices.has(index)) return;
    setAddingTaskIdx(index);

    const res = await createTask({
      workspaceId,
      title: task.title.slice(0, 160),
      description: task.description.slice(0, 2000),
      type: task.type.toLowerCase() as "task" | "bug" | "spec" | "feature",
      priority: task.priority.toLowerCase() as "high" | "medium" | "low",
      status: "backlog",
    });

    setAddingTaskIdx(null);

    if (!res.ok) {
      pushToast({
        title: "Could not add task",
        detail: res.error,
        kind: "info",
      });
      return;
    }

    setAddedTaskIndices((prev) => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    pushToast({
      title: "Task added to board",
      detail: task.title,
      kind: "success",
    });
    router.refresh();
  };

  const handleStructureNote = async () => {
    if (contentTooShort || structureLoading) return;
    setStructureLoading(true);
    setStructureError(null);

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "structure_note",
          noteTitle: noteTitle || "Untitled Note",
          noteContent: effectiveContent,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        markdown?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.markdown) {
        setStructureError(data.error ?? "Failed to structure note.");
        return;
      }

      setStructuredMarkdown(data.markdown);
    } catch {
      setStructureError("Network error while structuring note.");
    } finally {
      setStructureLoading(false);
    }
  };

  return (
    <NeoModal
      open={open}
      onClose={onClose}
      title="Lab Note AI Assistant"
      subtitle={`${noteTitle || "Untitled Note"} · POWERED BY GEMINI`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Segmented Tab Switcher */}
        <div className="neo-inset p-1 grid grid-cols-2 gap-1 rounded-[10px]">
          <button
            type="button"
            onClick={() => setTab("extract")}
            className={cn(
              "px-3 py-2 rounded-[7px] font-mono text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer",
              tab === "extract"
                ? "neo-pressed text-ink"
                : "text-ink-muted hover:text-ink"
            )}
          >
            <ListTodo className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Extract Tasks</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("structure")}
            className={cn(
              "px-3 py-2 rounded-[7px] font-mono text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer",
              tab === "structure"
                ? "neo-pressed text-ink"
                : "text-ink-muted hover:text-ink"
            )}
          >
            <Wand2 className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Structure Note</span>
          </button>
        </div>

        {contentTooShort && (
          <div className="neo-inset px-3.5 py-2.5 text-xs font-mono text-ink-muted">
            Write at least 10 characters in the active lab note before running AI actions.
          </div>
        )}

        {contentTooLong && (
          <div className="neo-inset px-3.5 py-2 text-[11px] font-mono text-ink-muted">
            Note exceeds 15,000 characters; AI will analyze the first 15,000 characters.
          </div>
        )}

        {tab === "extract" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                Summarize this note and extract up to 6 actionable tasks ready for your Kanban board.
              </p>
              <NeoButton
                type="button"
                variant="primary"
                size="sm"
                loading={extractLoading}
                disabled={contentTooShort || extractLoading}
                onClick={() => void handleExtractTasks()}
              >
                {!extractLoading && (
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
                )}
                <span>
                  {extractSummary ? "Re-extract Tasks" : "Extract Tasks"}
                </span>
              </NeoButton>
            </div>

            {extractError && (
              <div
                role="alert"
                className="neo-inset px-3.5 py-2.5 border-[#B42318] text-xs font-mono text-[#B42318] dark:text-[#F4A19D]"
              >
                {extractError}
              </div>
            )}

            {extractLoading && (
              <div className="neo-inset p-5 flex items-center gap-3 text-xs font-mono text-ink-muted">
                <Loader2
                  className="w-4 h-4 animate-spin shrink-0 text-ink"
                  strokeWidth={2}
                />
                <span>Analyzing lab note and extracting tasks…</span>
              </div>
            )}

            {!extractLoading && extractSummary && (
              <div className="space-y-3">
                <div className="neo-inset p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                      Note Summary
                    </span>
                    <NeoBadge
                      variant="raised"
                      className="text-[10px] px-2 py-0.5 normal-case"
                    >
                      Powered by Gemini
                    </NeoBadge>
                  </div>
                  <p className="text-sm text-ink leading-relaxed">
                    {extractSummary}
                  </p>
                </div>

                {extractedTasks.length === 0 ? (
                  <div className="neo-inset p-4 text-center font-mono text-xs text-ink-muted">
                    No concrete tasks were found in this note.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
                    {extractedTasks.map((task, idx) => {
                      const isAdded = addedTaskIndices.has(idx);
                      const isAdding = addingTaskIdx === idx;
                      const priorityVariant =
                        task.priority === "HIGH"
                          ? "ink"
                          : task.priority === "MEDIUM"
                            ? "raised"
                            : "inset";

                      return (
                        <div
                          key={`${task.title}-${idx}`}
                          className="neo-raised p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <NeoBadge
                                className={cn(
                                  "px-2 py-0.5 text-[10px] gap-1",
                                  TASK_TYPE_STYLES[task.type]
                                )}
                              >
                                <TaskTypeIcon type={task.type} />
                                <span>{task.type}</span>
                              </NeoBadge>
                              <NeoBadge
                                variant={priorityVariant}
                                className="px-2 py-0.5 text-[10px]"
                              >
                                {task.priority}
                              </NeoBadge>
                            </div>

                            <NeoButton
                              type="button"
                              size="sm"
                              variant={isAdded ? "secondary" : "primary"}
                              loading={isAdding}
                              disabled={isAdded || addingTaskIdx !== null}
                              onClick={() => void handleAddTaskToBoard(task, idx)}
                            >
                              {isAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                                  <span>Added</span>
                                </>
                              ) : (
                                <span>Add to Board</span>
                              )}
                            </NeoButton>
                          </div>

                          <div className="space-y-1">
                            <h3 className="font-sans text-sm font-bold text-ink">
                              {task.title}
                            </h3>
                            {task.description && (
                              <p className="text-xs text-ink-muted leading-relaxed">
                                {task.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">
                Reorganize this note into Obsidian-style Markdown with headings, callouts, and checklists.
              </p>
              <NeoButton
                type="button"
                variant="primary"
                size="sm"
                loading={structureLoading}
                disabled={contentTooShort || structureLoading}
                onClick={() => void handleStructureNote()}
              >
                {!structureLoading && (
                  <Wand2 className="w-3.5 h-3.5" strokeWidth={2} />
                )}
                <span>
                  {structuredMarkdown ? "Regenerate" : "Structure Note"}
                </span>
              </NeoButton>
            </div>

            {structureError && (
              <div
                role="alert"
                className="neo-inset px-3.5 py-2.5 border-[#B42318] text-xs font-mono text-[#B42318] dark:text-[#F4A19D]"
              >
                {structureError}
              </div>
            )}

            {structureLoading && (
              <div className="neo-inset p-5 flex items-center gap-3 text-xs font-mono text-ink-muted">
                <Loader2
                  className="w-4 h-4 animate-spin shrink-0 text-ink"
                  strokeWidth={2}
                />
                <span>Structuring note into Obsidian Markdown…</span>
              </div>
            )}

            {!structureLoading && structuredMarkdown && (
              <div className="space-y-3">
                <div className="neo-inset p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-hairline">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                      Structured Preview
                    </span>
                    <NeoBadge
                      variant="raised"
                      className="text-[10px] px-2 py-0.5 normal-case"
                    >
                      Powered by Gemini
                    </NeoBadge>
                  </div>
                  <div className="max-h-[42vh] overflow-y-auto pr-1">
                    <ObsidianMarkdownPreview
                      content={structuredMarkdown}
                      workspaceId={workspaceId}
                      existingNoteTitles={existingNoteTitles}
                      canEdit={false}
                      onSelectNoteByTitle={() => {}}
                      onCreateNoteFromLink={() => {}}
                      onToggleCheckbox={() => {}}
                      onSelectTag={() => {}}
                      onCodeCopied={(lang) =>
                        pushToast({
                          title: "Code copied",
                          detail: lang,
                          kind: "success",
                        })
                      }
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <NeoButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onClose}
                  >
                    Cancel
                  </NeoButton>
                  <NeoButton
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => onApplyStructuredMarkdown(structuredMarkdown)}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Apply to Note</span>
                  </NeoButton>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </NeoModal>
  );
}

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import {
  Check,
  Copy,
  FileText,
  Link2,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { createNote, deleteNote, updateNote } from "@/app/actions/notes";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import { cn, pluralize } from "@/lib/utils";

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface NoteTaskMention {
  id: string;
  code: string;
  title: string;
}

export interface NoteRefMention {
  id: string;
  title: string;
  year: number;
}

interface LabNotesClientProps {
  workspaceId: string;
  initialNotes: NoteItem[];
  tasks: NoteTaskMention[];
  references: NoteRefMention[];
  canEdit: boolean;
}

type ViewMode = "edit" | "split" | "preview";
type SaveStatus = "saved" | "saving" | "unsaved";

function preprocessMentions(content: string, workspaceId: string): string {
  // Replace @NR-123 and @ref-01 outside of markdown link targets
  return content
    .replace(
      /(^|[\s(])@(NR-\d+)\b/g,
      `$1[@$2](/w/${workspaceId}/board?task=$2)`
    )
    .replace(
      /(^|[\s(])@(ref-[a-zA-Z0-9_-]+)\b/g,
      `$1[@$2](/w/${workspaceId}/references?ref=$2)`
    );
}

function extractTextContent(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextContent(node.props.children);
  }
  return "";
}

function extractCodeLanguage(node: React.ReactNode): string {
  const queue: React.ReactNode[] = [node];
  while (queue.length > 0) {
    const item = queue.shift();
    if (Array.isArray(item)) {
      queue.push(...item);
      continue;
    }
    if (
      React.isValidElement<{ className?: string; children?: React.ReactNode }>(
        item
      )
    ) {
      const cls = item.props.className ?? "";
      const match = cls.match(/language-([a-zA-Z0-9_+-]+)/);
      if (match?.[1]) return match[1].toUpperCase();
      if (item.props.children) queue.push(item.props.children);
    }
  }
  return "CODE";
}

function NeoCodeBlock({
  children,
  onCopy,
}: {
  children: React.ReactNode;
  onCopy: (lang: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const langLabel = extractCodeLanguage(children);
  const rawText = extractTextContent(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      onCopy(langLabel);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="neo-inset overflow-hidden my-3">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-hairline bg-surface/65">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
          {langLabel}
        </span>
        <NeoButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-6 px-2 text-[11px] font-mono"
        >
          {copied ? (
            <Check className="w-3 h-3" strokeWidth={2} />
          ) : (
            <Copy className="w-3 h-3" strokeWidth={2} />
          )}
          <span>{copied ? "Copied" : "Copy"}</span>
        </NeoButton>
      </div>
      <pre className="neo-code-pre p-3 overflow-x-auto font-mono text-xs leading-relaxed m-0">
        {children}
      </pre>
    </div>
  );
}

export function LabNotesClient({
  workspaceId,
  initialNotes,
  tasks,
  references,
  canEdit,
}: LabNotesClientProps) {
  const { pushToast } = useToast();

  const [notesList, setNotesList] = useState<NoteItem[]>(initialNotes);
  const [activeId, setActiveId] = useState<string>(initialNotes[0]?.id ?? "");
  const [mode, setMode] = useState<ViewMode>(canEdit ? "split" : "preview");

  const activeNote = useMemo(
    () => notesList.find((n) => n.id === activeId) ?? notesList[0] ?? null,
    [notesList, activeId]
  );

  const [draftTitle, setDraftTitle] = useState(activeNote?.title ?? "");
  const [draftContent, setDraftContent] = useState(activeNote?.content ?? "");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");

  // Mention picker state
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [creatingNote, setCreatingNote] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingNote, setDeletingNote] = useState(false);

  // Sync incoming server updates when not actively dirty
  const [prevInitialNotes, setPrevInitialNotes] = useState(initialNotes);
  if (initialNotes !== prevInitialNotes) {
    setPrevInitialNotes(initialNotes);
    setNotesList(initialNotes);
    if (!activeId && initialNotes[0]) {
      setActiveId(initialNotes[0].id);
    }
  }

  // Switch active note
  const selectNote = (note: NoteItem) => {
    setActiveId(note.id);
    setDraftTitle(note.title);
    setDraftContent(note.content);
    setSaveStatus("saved");
    setMentionOpen(false);
  };

  const [prevSyncedNote, setPrevSyncedNote] = useState<{
    id: string;
    updatedAt: string;
    title: string;
    content: string;
  } | null>(null);
  if (
    activeNote &&
    saveStatus === "saved" &&
    (prevSyncedNote?.id !== activeNote.id ||
      prevSyncedNote?.updatedAt !== activeNote.updatedAt ||
      prevSyncedNote?.title !== activeNote.title ||
      prevSyncedNote?.content !== activeNote.content)
  ) {
    setPrevSyncedNote({
      id: activeNote.id,
      updatedAt: activeNote.updatedAt,
      title: activeNote.title,
      content: activeNote.content,
    });
    setDraftTitle(activeNote.title);
    setDraftContent(activeNote.content);
  }

  const persistNote = useCallback(
    async (noteId: string, title: string, content: string) => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      if (!canEdit || !noteId || !title.trim()) return;
      setSaveStatus("saving");
      const res = await updateNote({
        workspaceId,
        noteId,
        title: title.trim(),
        content,
      });
      if (!res.ok) {
        setSaveStatus("unsaved");
        pushToast({ title: "Save failed", detail: res.error, kind: "info" });
        return;
      }
      setNotesList((prev) =>
        prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                title: title.trim(),
                content,
                updatedAt: res.updatedAt ?? n.updatedAt,
              }
            : n
        )
      );
      setSaveStatus("saved");
    },
    [canEdit, workspaceId, pushToast]
  );

  // Debounced auto-save
  useEffect(() => {
    if (!canEdit || !activeNote || saveStatus !== "unsaved") return;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      persistNote(activeNote.id, draftTitle, draftContent);
    }, 900);
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [canEdit, activeNote, draftTitle, draftContent, saveStatus, persistNote]);

  // ⌘S / Ctrl+S manual save shortcut
  useEffect(() => {
    if (!canEdit || !activeNote) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        persistNote(activeNote.id, draftTitle, draftContent);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, activeNote, draftTitle, draftContent, persistNote]);

  const handleCreateNote = async () => {
    if (!canEdit) return;
    setCreatingNote(true);
    const res = await createNote({
      workspaceId,
      title: `Lab Note ${notesList.length + 1}`,
      content: `# Lab Note ${notesList.length + 1}\n\nWrite your derivation or experiment log here. Inline math: $E = mc^2$.\n`,
    });
    setCreatingNote(false);

    if (!res.ok || !res.id) {
      pushToast({
        title: "Could not create note",
        detail: res.ok ? undefined : res.error,
        kind: "info",
      });
      return;
    }

    const created: NoteItem = {
      id: res.id,
      title: `Lab Note ${notesList.length + 1}`,
      content: `# Lab Note ${notesList.length + 1}\n\nWrite your derivation or experiment log here. Inline math: $E = mc^2$.\n`,
      updatedAt: res.updatedAt ?? new Date().toISOString(),
    };
    setNotesList((prev) => [created, ...prev]);
    selectNote(created);
    pushToast({ title: "New lab note created", kind: "success" });
  };

  const handleDeleteNote = async () => {
    if (!canEdit || !activeNote || deletingNote) return;
    setDeletingNote(true);
    const res = await deleteNote({ workspaceId, noteId: activeNote.id });
    setDeletingNote(false);
    if (!res.ok) {
      pushToast({ title: "Delete failed", detail: res.error, kind: "info" });
      return;
    }
    setDeleteModalOpen(false);
    const remaining = notesList.filter((n) => n.id !== activeNote.id);
    setNotesList(remaining);
    if (remaining[0]) {
      selectNote(remaining[0]);
    } else {
      setActiveId("");
      setDraftTitle("");
      setDraftContent("");
    }
    pushToast({ title: "Note deleted", kind: "success" });
  };

  const handleContentChange = (value: string) => {
    setDraftContent(value);
    setSaveStatus("unsaved");

    const el = textareaRef.current;
    if (!el) return;
    const cursor = el.selectionStart ?? value.length;
    const before = value.slice(0, cursor);
    const match = before.match(/(?:^|\s)@([A-Za-z0-9-]*)$/);
    if (match) {
      setMentionQuery(match[1].toLowerCase());
      setMentionOpen(true);
    } else {
      setMentionOpen(false);
      setMentionQuery("");
    }
  };

  const insertMentionToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftContent((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${token}`);
      setSaveStatus("unsaved");
      setMentionOpen(false);
      return;
    }

    const cursor = el.selectionStart ?? draftContent.length;
    const before = draftContent.slice(0, cursor);
    const after = draftContent.slice(cursor);
    const match = before.match(/@([A-Za-z0-9-]*)$/);

    let nextContent: string;
    let nextPos: number;
    if (match) {
      const start = cursor - match[0].length;
      nextContent = `${draftContent.slice(0, start)}${token} ${after}`;
      nextPos = start + token.length + 1;
    } else {
      nextContent = `${before}${token} ${after}`;
      nextPos = cursor + token.length + 1;
    }

    setDraftContent(nextContent);
    setSaveStatus("unsaved");
    setMentionOpen(false);
    setMentionQuery("");

    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const filteredTaskMentions = useMemo(() => {
    if (!mentionQuery) return tasks.slice(0, 5);
    return tasks
      .filter(
        (t) =>
          t.code.toLowerCase().includes(mentionQuery) ||
          t.title.toLowerCase().includes(mentionQuery)
      )
      .slice(0, 5);
  }, [tasks, mentionQuery]);

  const filteredRefMentions = useMemo(() => {
    if (!mentionQuery) return references.slice(0, 5);
    return references
      .filter(
        (r) =>
          r.id.toLowerCase().includes(mentionQuery) ||
          r.title.toLowerCase().includes(mentionQuery)
      )
      .slice(0, 5);
  }, [references, mentionQuery]);

  const renderedMarkdown = useMemo(
    () => preprocessMentions(draftContent, workspaceId),
    [draftContent, workspaceId]
  );

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Lab Notes
          </h1>
          <p className="font-mono text-[11px] text-ink-muted uppercase tracking-wider mt-0.5">
            Markdown · KaTeX Math ($E=mc^2$, $$...$$) · @NR- / @ref- Mentions
          </p>
        </div>
        <NeoBadge variant="inset">{pluralize(notesList.length, "NOTE")}</NeoBadge>
      </div>

      {/* Two-Pane Layout */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch min-h-[580px]">
        {/* Left Rail (240px) */}
        <aside className="w-full lg:w-[240px] shrink-0 neo-inset p-3 flex flex-col gap-3">
          {canEdit && (
            <NeoButton
              size="sm"
              className="w-full"
              onClick={handleCreateNote}
              loading={creatingNote}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              NEW NOTE
            </NeoButton>
          )}

          <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[520px] pr-0.5">
            {notesList.length === 0 ? (
              <p className="font-mono text-[11px] text-ink-muted text-center py-6">
                No notes yet.
              </p>
            ) : (
              notesList.map((note) => {
                const isActive = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => selectNote(note)}
                    className={cn(
                      "w-full text-left px-3 py-2.5 rounded-[8px] transition-all cursor-pointer flex items-start gap-2",
                      isActive
                        ? "neo-pressed text-ink"
                        : "bg-surface/70 border border-transparent hover:border-hairline text-ink-muted hover:text-ink"
                    )}
                  >
                    <FileText
                      className="w-3.5 h-3.5 shrink-0 mt-0.5"
                      strokeWidth={2}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-sans text-xs font-bold truncate text-ink">
                        {note.title}
                      </div>
                      <div className="font-mono text-[11px] text-ink-muted truncate mt-0.5">
                        {note.updatedAt.slice(0, 16)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0">
          {!activeNote ? (
            <NeoCard elevation="base" className="h-full">
              <div className="neo-inset py-16 px-4 text-center">
                <p className="font-sans text-sm font-bold text-ink">
                  Select or create a Lab Note to begin.
                </p>
              </div>
            </NeoCard>
          ) : (
            <NeoCard elevation="low" className="h-full flex flex-col" bodyClassName="flex-1 flex flex-col gap-3 p-4">
              {/* Note Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
                <div className="flex-1 min-w-[200px]">
                  <NeoInput
                    value={draftTitle}
                    onChange={(e) => {
                      setDraftTitle(e.target.value);
                      setSaveStatus("unsaved");
                    }}
                    disabled={!canEdit}
                    className="font-display font-bold text-base"
                    placeholder="Note title..."
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Save Status Indicator */}
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted px-2">
                    {saveStatus === "saving" && (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" strokeWidth={2} />
                        Saving...
                      </>
                    )}
                    {saveStatus === "saved" && (
                      <>
                        <Check className="w-3 h-3" strokeWidth={2} />
                        Saved
                      </>
                    )}
                    {saveStatus === "unsaved" && "Unsaved"}
                  </span>

                  {/* Segmented Edit | Split | Preview */}
                  <div className="neo-inset p-0.5 flex items-center gap-0.5 rounded-[8px]">
                    {(["edit", "split", "preview"] as ViewMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        disabled={!canEdit && m !== "preview"}
                        className={cn(
                          "px-2.5 py-1 rounded-[6px] font-mono text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-all",
                          mode === m
                            ? "neo-pressed text-ink"
                            : "text-ink-muted hover:text-ink disabled:opacity-40 disabled:cursor-not-allowed"
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {canEdit && (
                    <>
                      <NeoButton
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setMentionQuery("");
                          setMentionOpen((prev) => !prev);
                        }}
                      >
                        <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                        Insert Link
                      </NeoButton>
                      <NeoButton
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          persistNote(activeNote.id, draftTitle, draftContent)
                        }
                        loading={saveStatus === "saving"}
                        title="Save note (⌘S)"
                      >
                        <Save className="w-3.5 h-3.5" strokeWidth={2} />
                        Save
                      </NeoButton>
                      <NeoButton
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteModalOpen(true)}
                        title="Delete note"
                        aria-label="Delete note"
                        className="min-w-[36px] min-h-[36px] p-2"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={2} />
                      </NeoButton>
                    </>
                  )}
                </div>
              </div>

              {/* Mention Picker Popover */}
              {mentionOpen && canEdit && (
                <div className="neo-raised p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      Insert @mention link (Tasks &amp; References)
                    </span>
                    <button
                      type="button"
                      onClick={() => setMentionOpen(false)}
                      className="font-mono text-[10px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      ESC / Close
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div className="font-mono text-[9px] uppercase tracking-widest text-ink-muted">
                        Tasks
                      </div>
                      {filteredTaskMentions.length === 0 ? (
                        <p className="font-mono text-[10px] text-ink-muted">
                          No matching tasks
                        </p>
                      ) : (
                        filteredTaskMentions.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => insertMentionToken(`@${t.code}`)}
                            className="w-full text-left px-2.5 py-1.5 rounded-[6px] bg-inset hover:bg-pressed border border-hairline flex items-center gap-2 cursor-pointer"
                          >
                            <NeoBadge variant="ink" className="text-[9px] px-1.5">
                              {t.code}
                            </NeoBadge>
                            <span className="font-sans text-xs text-ink truncate">
                              {t.title}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="font-mono text-[9px] uppercase tracking-widest text-ink-muted">
                        References
                      </div>
                      {filteredRefMentions.length === 0 ? (
                        <p className="font-mono text-[10px] text-ink-muted">
                          No matching references
                        </p>
                      ) : (
                        filteredRefMentions.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => insertMentionToken(`@${r.id}`)}
                            className="w-full text-left px-2.5 py-1.5 rounded-[6px] bg-inset hover:bg-pressed border border-hairline flex items-center gap-2 cursor-pointer"
                          >
                            <NeoBadge variant="inset" className="text-[9px] px-1.5">
                              {r.year}
                            </NeoBadge>
                            <span className="font-sans text-xs text-ink truncate">
                              {r.title}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Editor & Preview Panes */}
              <div
                className={cn(
                  "flex-1 grid gap-4 min-h-[430px]",
                  mode === "split" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
                )}
              >
                {(mode === "edit" || mode === "split") && (
                  <textarea
                    ref={textareaRef}
                    value={draftContent}
                    onChange={(e) => handleContentChange(e.target.value)}
                    disabled={!canEdit}
                    placeholder="Write Markdown with $inline$ or $$display$$ LaTeX math. Type @NR- to link a task..."
                    className="neo-inset w-full h-full min-h-[430px] p-4 font-mono text-xs leading-relaxed text-ink outline-none focus:ring-2 focus:ring-ink/20 resize-none"
                  />
                )}

                {(mode === "preview" || mode === "split") && (
                  <div className="neo-base p-5 overflow-y-auto min-h-[430px] bg-surface">
                    <article className="prose-neo space-y-3 text-sm text-ink leading-relaxed">
                      <ReactMarkdown
                        remarkPlugins={[remarkMath]}
                        rehypePlugins={[rehypeKatex, rehypeHighlight]}
                        components={{
                          h1: ({ children }) => (
                            <h1 className="font-display text-xl font-bold text-ink border-b border-hairline pb-1.5 mt-2">
                              {children}
                            </h1>
                          ),
                          h2: ({ children }) => (
                            <h2 className="font-display text-lg font-bold text-ink mt-4">
                              {children}
                            </h2>
                          ),
                          h3: ({ children }) => (
                            <h3 className="font-display text-base font-bold text-ink mt-3">
                              {children}
                            </h3>
                          ),
                          p: ({ children }) => (
                            <p className="font-sans text-sm text-ink leading-relaxed">
                              {children}
                            </p>
                          ),
                          ul: ({ children }) => (
                            <ul className="list-disc pl-5 space-y-1 font-sans text-sm">
                              {children}
                            </ul>
                          ),
                          ol: ({ children }) => (
                            <ol className="list-decimal pl-5 space-y-1 font-sans text-sm">
                              {children}
                            </ol>
                          ),
                          pre: ({ children }) => (
                            <NeoCodeBlock
                              onCopy={(lang) =>
                                pushToast({
                                  title: "Code copied",
                                  detail: lang,
                                  kind: "success",
                                })
                              }
                            >
                              {children}
                            </NeoCodeBlock>
                          ),
                          code: ({ className, children }) => {
                            const isBlock = Boolean(
                              className &&
                                (className.includes("hljs") ||
                                  className.includes("language-"))
                            );
                            if (isBlock) {
                              return (
                                <code
                                  className={cn(
                                    "font-mono text-xs bg-transparent p-0 border-0",
                                    className
                                  )}
                                >
                                  {children}
                                </code>
                              );
                            }
                            return (
                              <code className="bg-inset border border-hairline rounded px-1.5 py-0.5 font-mono text-xs">
                                {children}
                              </code>
                            );
                          },
                          blockquote: ({ children }) => (
                            <blockquote className="border-l-2 border-ink pl-3 italic text-ink-muted my-2">
                              {children}
                            </blockquote>
                          ),
                          a: ({ href, children }) => {
                            const isInternalMention =
                              href?.startsWith(`/w/${workspaceId}/board`) ||
                              href?.startsWith(`/w/${workspaceId}/references`);
                            if (isInternalMention && href) {
                              return (
                                <Link
                                  href={href}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-inset border border-ink font-mono text-[11px] font-semibold text-ink hover:bg-pressed transition-colors no-underline"
                                >
                                  {children}
                                </Link>
                              );
                            }
                            return (
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                className="underline decoration-ink/50 hover:decoration-ink font-medium"
                              >
                                {children}
                              </a>
                            );
                          },
                        }}
                      >
                        {renderedMarkdown}
                      </ReactMarkdown>
                    </article>
                  </div>
                )}
              </div>
            </NeoCard>
          )}
        </div>
      </div>

      <NeoModal
        open={deleteModalOpen}
        onClose={() => {
          if (!deletingNote) setDeleteModalOpen(false);
        }}
        title="Delete Lab Note"
        subtitle={activeNote?.title}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-muted leading-relaxed">
            This will permanently delete{" "}
            <span className="font-semibold text-ink">{activeNote?.title}</span>.
            This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-hairline">
            <NeoButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={deletingNote}
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="button"
              variant="destructive"
              size="sm"
              loading={deletingNote}
              disabled={deletingNote}
              onClick={handleDeleteNote}
            >
              Delete Note
            </NeoButton>
          </div>
        </div>
      </NeoModal>
    </div>
  );
}

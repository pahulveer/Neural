"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  FilePlus2,
  FileText,
  Hash,
  Link2,
  ListTree,
  Loader2,
  PanelRight,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { createNote, deleteNote, updateNote } from "@/app/actions/notes";
import { LabNoteAiModal } from "@/components/notes/LabNoteAiModal";
import { ObsidianMarkdownPreview } from "@/components/notes/ObsidianMarkdownPreview";
import {
  SLASH_COMMANDS,
  type SlashCommandItem,
} from "@/components/notes/obsidian-templates";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import {
  computeBacklinks,
  computeNoteStats,
  extractOutline,
  extractTags,
  extractWikilinks,
  toggleCheckboxAtIndex,
} from "@/lib/obsidian-markdown";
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

type ViewMode = "edit" | "split" | "reading";
type SaveStatus = "saved" | "saving" | "unsaved";
type InspectorTab = "outline" | "links";

const WRAP_CHAR_MAP: Record<string, [string, string]> = {
  "*": ["*", "*"],
  "`": ["`", "`"],
  $: ["$", "$"],
  "(": ["(", ")"],
  "[": ["[", "]"],
};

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
  const [mode, setMode] = useState<ViewMode>(canEdit ? "split" : "reading");

  // Sidebar search & tag filter
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  // Right-hand inspector
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("outline");

  const activeNote = useMemo(
    () => notesList.find((n) => n.id === activeId) ?? notesList[0] ?? null,
    [notesList, activeId]
  );

  const [draftTitle, setDraftTitle] = useState(activeNote?.title ?? "");
  const [draftContent, setDraftContent] = useState(activeNote?.content ?? "");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);

  // @ Mention picker state
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");

  // [[ Wikilink autocomplete state
  const [wikilinkOpen, setWikilinkOpen] = useState(false);
  const [wikilinkQuery, setWikilinkQuery] = useState("");
  const [wikilinkIndex, setWikilinkIndex] = useState(0);

  // / Slash command state
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashIndex, setSlashIndex] = useState(0);

  const [creatingNote, setCreatingNote] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingNote, setDeletingNote] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  // Sync incoming server updates when not actively dirty
  const [prevInitialNotes, setPrevInitialNotes] = useState(initialNotes);
  if (initialNotes !== prevInitialNotes) {
    setPrevInitialNotes(initialNotes);
    setNotesList(initialNotes);
    if (!activeId && initialNotes[0]) {
      setActiveId(initialNotes[0].id);
    }
  }

  const closeAllPopovers = useCallback(() => {
    setMentionOpen(false);
    setWikilinkOpen(false);
    setSlashOpen(false);
  }, []);

  const selectNote = useCallback(
    (note: NoteItem) => {
      setActiveId(note.id);
      setDraftTitle(note.title);
      setDraftContent(note.content);
      setSaveStatus("saved");
      closeAllPopovers();
    },
    [closeAllPopovers]
  );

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

  // ⌘S / Ctrl+S manual save & ⌘E / Ctrl+E Edit/Reading toggle
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        if (!canEdit || !activeNote) return;
        e.preventDefault();
        persistNote(activeNote.id, draftTitle, draftContent);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
        if (!canEdit) return;
        e.preventDefault();
        setMode((prev) => (prev === "reading" ? "edit" : "reading"));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canEdit, activeNote, draftTitle, draftContent, persistNote]);

  const createNewNoteWithTitle = useCallback(
    async (title: string, switchToNote = true): Promise<NoteItem | null> => {
      if (!canEdit) return null;
      const cleanTitle = title.trim() || `Lab Note ${notesList.length + 1}`;
      const initialContent = `# ${cleanTitle}\n\n`;
      setCreatingNote(true);
      const res = await createNote({
        workspaceId,
        title: cleanTitle,
        content: initialContent,
      });
      setCreatingNote(false);

      if (!res.ok || !res.id) {
        pushToast({
          title: "Could not create note",
          detail: res.ok ? undefined : res.error,
          kind: "info",
        });
        return null;
      }

      const created: NoteItem = {
        id: res.id,
        title: cleanTitle,
        content: initialContent,
        updatedAt: res.updatedAt ?? new Date().toISOString(),
      };
      setNotesList((prev) => [created, ...prev]);
      if (switchToNote) {
        selectNote(created);
      }
      pushToast({ title: `Created "${cleanTitle}"`, kind: "success" });
      return created;
    },
    [canEdit, notesList.length, workspaceId, pushToast, selectNote]
  );

  const handleCreateNote = async () => {
    if (!canEdit) return;
    const title = `Lab Note ${notesList.length + 1}`;
    setCreatingNote(true);
    const defaultContent = `# ${title}\n\nWrite your derivation or experiment log here. Inline math: $E = mc^2$.\n`;
    const res = await createNote({
      workspaceId,
      title,
      content: defaultContent,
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
      title,
      content: defaultContent,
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

  // Update textarea content & restore selection cleanly
  const applyTextareaEdit = useCallback(
    (nextContent: string, selStart: number, selEnd: number) => {
      setDraftContent(nextContent);
      setSaveStatus("unsaved");
      const el = textareaRef.current;
      if (!el) return;
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(selStart, selEnd);
      });
    },
    []
  );

  const handleContentChange = (value: string) => {
    setDraftContent(value);
    setSaveStatus("unsaved");

    const el = textareaRef.current;
    if (!el) return;
    const cursor = el.selectionStart ?? value.length;
    const before = value.slice(0, cursor);

    // 1. Check [[ wikilink trigger
    const wikiMatch = before.match(/\[\[([^[\]\n]*)$/);
    if (wikiMatch) {
      setWikilinkQuery(wikiMatch[1]);
      setWikilinkIndex(0);
      setWikilinkOpen(true);
      setMentionOpen(false);
      setSlashOpen(false);
      return;
    }
    setWikilinkOpen(false);

    // 2. Check / slash command trigger (start of line or after whitespace)
    const slashMatch = before.match(/(?:^|\s)\/([a-zA-Z0-9-]*)$/);
    if (slashMatch) {
      setSlashQuery(slashMatch[1].toLowerCase());
      setSlashIndex(0);
      setSlashOpen(true);
      setMentionOpen(false);
      return;
    }
    setSlashOpen(false);

    // 3. Check @ mention trigger
    const mentionMatch = before.match(/(?:^|\s)@([A-Za-z0-9-]*)$/);
    if (mentionMatch) {
      setMentionQuery(mentionMatch[1].toLowerCase());
      setMentionOpen(true);
    } else {
      setMentionOpen(false);
      setMentionQuery("");
    }
  };

  const insertMentionToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftContent(
        (prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${token}`
      );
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

    setMentionOpen(false);
    setMentionQuery("");
    applyTextareaEdit(nextContent, nextPos, nextPos);
  };

  const insertWikilink = useCallback(
    (title: string) => {
      const el = textareaRef.current;
      const token = `[[${title}]]`;
      if (!el) {
        setDraftContent((prev) => `${prev}${token}`);
        setSaveStatus("unsaved");
        setWikilinkOpen(false);
        return;
      }
      const cursor = el.selectionStart ?? draftContent.length;
      const before = draftContent.slice(0, cursor);
      const after = draftContent.slice(cursor);
      const match = before.match(/\[\[([^[\]\n]*)$/);

      // Consume trailing ]] if auto-bracketed
      const trimmedAfter = after.startsWith("]]") ? after.slice(2) : after;

      if (match) {
        const start = cursor - match[0].length;
        const nextContent = `${draftContent.slice(0, start)}${token}${trimmedAfter}`;
        const nextPos = start + token.length;
        setWikilinkOpen(false);
        setWikilinkQuery("");
        applyTextareaEdit(nextContent, nextPos, nextPos);
      } else {
        const nextContent = `${before}${token}${trimmedAfter}`;
        const nextPos = cursor + token.length;
        setWikilinkOpen(false);
        setWikilinkQuery("");
        applyTextareaEdit(nextContent, nextPos, nextPos);
      }
    },
    [draftContent, applyTextareaEdit]
  );

  const insertSlashCommand = useCallback(
    (item: SlashCommandItem) => {
      const el = textareaRef.current;
      if (!el) {
        setDraftContent((prev) => `${prev}\n${item.snippet}`);
        setSaveStatus("unsaved");
        setSlashOpen(false);
        return;
      }
      const cursor = el.selectionStart ?? draftContent.length;
      const before = draftContent.slice(0, cursor);
      const after = draftContent.slice(cursor);
      const match = before.match(/\/([a-zA-Z0-9-]*)$/);

      const start = match ? cursor - match[0].length : cursor;
      const nextContent = `${draftContent.slice(0, start)}${item.snippet}${after}`;
      const nextPos =
        item.cursorOffset !== undefined
          ? start + item.cursorOffset
          : start + item.snippet.length;

      setSlashOpen(false);
      setSlashQuery("");
      applyTextareaEdit(nextContent, nextPos, nextPos);
    },
    [draftContent, applyTextareaEdit]
  );

  // Filtered lists for popovers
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

  const filteredWikilinkNotes = useMemo(() => {
    const q = wikilinkQuery.trim().toLowerCase();
    const candidates = notesList.filter((n) => n.id !== activeNote?.id);
    if (!q) return candidates.slice(0, 7);
    return candidates
      .filter((n) => n.title.toLowerCase().includes(q))
      .slice(0, 7);
  }, [notesList, activeNote?.id, wikilinkQuery]);

  const showCreateWikilinkOption = useMemo(() => {
    const q = wikilinkQuery.trim();
    if (!q) return false;
    return !notesList.some(
      (n) => n.title.trim().toLowerCase() === q.toLowerCase()
    );
  }, [wikilinkQuery, notesList]);

  const filteredSlashCommands = useMemo(() => {
    const q = slashQuery.trim().toLowerCase();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q) ||
        cmd.hint.toLowerCase().includes(q)
    );
  }, [slashQuery]);

  // Wrap/unwrap helper for ⌘B / ⌘I
  const toggleWrapSelection = useCallback(
    (marker: string) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const selected = draftContent.slice(start, end);
      const len = marker.length;

      // Unwrap if already wrapped outside selection
      if (
        start >= len &&
        draftContent.slice(start - len, start) === marker &&
        draftContent.slice(end, end + len) === marker
      ) {
        const next =
          draftContent.slice(0, start - len) +
          selected +
          draftContent.slice(end + len);
        applyTextareaEdit(next, start - len, end - len);
        return;
      }

      // Unwrap if selection itself includes markers
      if (
        selected.length >= len * 2 &&
        selected.startsWith(marker) &&
        selected.endsWith(marker)
      ) {
        const inner = selected.slice(len, -len);
        const next =
          draftContent.slice(0, start) + inner + draftContent.slice(end);
        applyTextareaEdit(next, start, start + inner.length);
        return;
      }

      const next =
        draftContent.slice(0, start) +
        marker +
        selected +
        marker +
        draftContent.slice(end);
      applyTextareaEdit(next, start + len, end + len);
    },
    [draftContent, applyTextareaEdit]
  );

  // Obsidian textarea keyboard ergonomics
  const handleTextareaKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (!canEdit) return;
    const el = e.currentTarget;

    // 1. Popover keyboard navigation ([[ wikilink, / slash, @ mention)
    if (wikilinkOpen) {
      const totalItems =
        filteredWikilinkNotes.length + (showCreateWikilinkOption ? 1 : 0);
      if (e.key === "Escape") {
        e.preventDefault();
        setWikilinkOpen(false);
        return;
      }
      if (e.key === "ArrowDown" && totalItems > 0) {
        e.preventDefault();
        setWikilinkIndex((prev) => (prev + 1) % totalItems);
        return;
      }
      if (e.key === "ArrowUp" && totalItems > 0) {
        e.preventDefault();
        setWikilinkIndex((prev) => (prev - 1 + totalItems) % totalItems);
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && totalItems > 0) {
        e.preventDefault();
        if (wikilinkIndex < filteredWikilinkNotes.length) {
          insertWikilink(filteredWikilinkNotes[wikilinkIndex].title);
        } else if (showCreateWikilinkOption) {
          const newTitle = wikilinkQuery.trim();
          insertWikilink(newTitle);
          void createNewNoteWithTitle(newTitle, false);
        }
        return;
      }
    }

    if (slashOpen) {
      const total = filteredSlashCommands.length;
      if (e.key === "Escape") {
        e.preventDefault();
        setSlashOpen(false);
        return;
      }
      if (e.key === "ArrowDown" && total > 0) {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % total);
        return;
      }
      if (e.key === "ArrowUp" && total > 0) {
        e.preventDefault();
        setSlashIndex((prev) => (prev - 1 + total) % total);
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && total > 0) {
        e.preventDefault();
        insertSlashCommand(filteredSlashCommands[slashIndex] ?? filteredSlashCommands[0]);
        return;
      }
    }

    if (mentionOpen && e.key === "Escape") {
      e.preventDefault();
      setMentionOpen(false);
      return;
    }

    // 2. Formatting shortcuts: ⌘B, ⌘I, ⌘K / ⌘Shift+K
    if (e.metaKey || e.ctrlKey) {
      const key = e.key.toLowerCase();
      if (key === "b") {
        e.preventDefault();
        toggleWrapSelection("**");
        return;
      }
      if (key === "i") {
        e.preventDefault();
        toggleWrapSelection("*");
        return;
      }
      if (key === "k") {
        e.preventDefault();
        e.stopPropagation();
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const selected = draftContent.slice(start, end) || "text";
        const snippet = `[${selected}](url)`;
        const next =
          draftContent.slice(0, start) + snippet + draftContent.slice(end);
        const urlStart = start + selected.length + 3;
        applyTextareaEdit(next, urlStart, urlStart + 3);
        return;
      }
    }

    // 3. Selection wrapping for *, `, $, (, [
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (
      start !== end &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      WRAP_CHAR_MAP[e.key]
    ) {
      e.preventDefault();
      const [openCh, closeCh] = WRAP_CHAR_MAP[e.key];
      const selected = draftContent.slice(start, end);
      const next =
        draftContent.slice(0, start) +
        openCh +
        selected +
        closeCh +
        draftContent.slice(end);
      applyTextareaEdit(next, start + openCh.length, end + openCh.length);
      return;
    }

    // 4. Tab / Shift+Tab indentation
    if (e.key === "Tab") {
      e.preventDefault();
      const lineStart = draftContent.lastIndexOf("\n", start - 1) + 1;
      const lineEndIdx = draftContent.indexOf("\n", end);
      const lineEnd = lineEndIdx === -1 ? draftContent.length : lineEndIdx;
      const block = draftContent.slice(lineStart, lineEnd);
      const lines = block.split("\n");

      if (e.shiftKey) {
        let removedFirst = 0;
        let removedTotal = 0;
        const outdented = lines.map((line, idx) => {
          const m = line.match(/^( {1,2}|\t)/);
          if (!m) return line;
          const len = m[1].length;
          if (idx === 0) removedFirst = len;
          removedTotal += len;
          return line.slice(len);
        });
        const next =
          draftContent.slice(0, lineStart) +
          outdented.join("\n") +
          draftContent.slice(lineEnd);
        const newStart = Math.max(lineStart, start - removedFirst);
        const newEnd = Math.max(newStart, end - removedTotal);
        applyTextareaEdit(next, newStart, newEnd);
      } else {
        const indented = lines.map((line) => `  ${line}`);
        const next =
          draftContent.slice(0, lineStart) +
          indented.join("\n") +
          draftContent.slice(lineEnd);
        const newStart = start + 2;
        const newEnd = end + lines.length * 2;
        applyTextareaEdit(next, newStart, newEnd);
      }
      return;
    }

    // 5. Smart List Continuation on Enter
    if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
      if (start !== end) return;
      const lineStart = draftContent.lastIndexOf("\n", start - 1) + 1;
      const currentLine = draftContent.slice(lineStart, start);

      // Checkbox: - [ ] or - [x] or * [ ]
      const cbMatch = currentLine.match(
        /^([ \t]*(?:[-*+]|\d+\.)[ \t]+)\[[ xX]\]([ \t]+)(.*)$/
      );
      if (cbMatch) {
        e.preventDefault();
        if (cbMatch[3].trim() === "") {
          // Clear empty list prefix
          const next =
            draftContent.slice(0, lineStart) + draftContent.slice(start);
          applyTextareaEdit(next, lineStart, lineStart);
        } else {
          const nextPrefix = `\n${cbMatch[1]}[ ]${cbMatch[2]}`;
          const next =
            draftContent.slice(0, start) +
            nextPrefix +
            draftContent.slice(start);
          const pos = start + nextPrefix.length;
          applyTextareaEdit(next, pos, pos);
        }
        return;
      }

      // Bullet list: - or * or +
      const bulletMatch = currentLine.match(/^([ \t]*[-*+][ \t]+)(.*)$/);
      if (bulletMatch) {
        e.preventDefault();
        if (bulletMatch[2].trim() === "") {
          const next =
            draftContent.slice(0, lineStart) + draftContent.slice(start);
          applyTextareaEdit(next, lineStart, lineStart);
        } else {
          const nextPrefix = `\n${bulletMatch[1]}`;
          const next =
            draftContent.slice(0, start) +
            nextPrefix +
            draftContent.slice(start);
          const pos = start + nextPrefix.length;
          applyTextareaEdit(next, pos, pos);
        }
        return;
      }

      // Numbered list: 1. 2. ...
      const numMatch = currentLine.match(/^([ \t]*)(\d+)\.([ \t]+)(.*)$/);
      if (numMatch) {
        e.preventDefault();
        if (numMatch[4].trim() === "") {
          const next =
            draftContent.slice(0, lineStart) + draftContent.slice(start);
          applyTextareaEdit(next, lineStart, lineStart);
        } else {
          const nextNum = Number(numMatch[2]) + 1;
          const nextPrefix = `\n${numMatch[1]}${nextNum}.${numMatch[3]}`;
          const next =
            draftContent.slice(0, start) +
            nextPrefix +
            draftContent.slice(start);
          const pos = start + nextPrefix.length;
          applyTextareaEdit(next, pos, pos);
        }
      }
    }
  };

  // Workspace-wide derived metadata for sidebar & links
  const notesWithMeta = useMemo(() => {
    const backlinkCounts = new Map<string, number>();
    for (const targetNote of notesList) {
      const bl = computeBacklinks(targetNote, notesList);
      backlinkCounts.set(targetNote.id, bl.length);
    }

    return notesList.map((note) => {
      const contentToUse =
        activeNote?.id === note.id ? draftContent : note.content;
      const tags = extractTags(contentToUse);
      return {
        note,
        tags,
        backlinkCount: backlinkCounts.get(note.id) ?? 0,
      };
    });
  }, [notesList, activeNote?.id, draftContent]);

  const allWorkspaceTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of notesWithMeta) {
      for (const t of item.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [notesWithMeta]);

  const filteredSidebarNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notesWithMeta.filter(({ note, tags }) => {
      if (selectedTag && !tags.includes(selectedTag)) return false;
      if (!q) return true;
      const content = activeNote?.id === note.id ? draftContent : note.content;
      return (
        note.title.toLowerCase().includes(q) ||
        content.toLowerCase().includes(q) ||
        tags.some((t) => t.includes(q))
      );
    });
  }, [notesWithMeta, searchQuery, selectedTag, activeNote?.id, draftContent]);

  const existingNoteTitles = useMemo(
    () => new Set(notesList.map((n) => n.title.trim().toLowerCase())),
    [notesList]
  );

  // Active note outline, backlinks, outgoing links, and stats
  const outline = useMemo(() => extractOutline(draftContent), [draftContent]);

  const backlinks = useMemo(() => {
    if (!activeNote) return [];
    return computeBacklinks(
      { id: activeNote.id, title: draftTitle || activeNote.title },
      notesList
    );
  }, [activeNote, draftTitle, notesList]);

  const outgoingLinks = useMemo(() => {
    const links = extractWikilinks(draftContent);
    const seen = new Set<string>();
    return links
      .filter((l) => {
        const key = l.target.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((l) => ({
        ...l,
        exists: existingNoteTitles.has(l.target.toLowerCase()),
      }));
  }, [draftContent, existingNoteTitles]);

  const noteStats = useMemo(
    () => computeNoteStats(draftContent),
    [draftContent]
  );

  const handleSelectNoteByTitle = useCallback(
    (title: string) => {
      const target = notesList.find(
        (n) => n.title.trim().toLowerCase() === title.trim().toLowerCase()
      );
      if (target) {
        selectNote(target);
      }
    },
    [notesList, selectNote]
  );

  const handleCreateNoteFromLink = useCallback(
    async (title: string) => {
      if (!canEdit) return;
      await createNewNoteWithTitle(title, true);
    },
    [canEdit, createNewNoteWithTitle]
  );

  const handleToggleCheckbox = useCallback(
    (checkboxIndex: number) => {
      if (!canEdit || !activeNote) return;
      const updated = toggleCheckboxAtIndex(draftContent, checkboxIndex);
      if (updated === draftContent) return;
      setDraftContent(updated);
      setSaveStatus("unsaved");
      void persistNote(activeNote.id, draftTitle, updated);
    },
    [canEdit, activeNote, draftContent, draftTitle, persistNote]
  );

  const handleApplyStructuredMarkdown = (markdown: string) => {
    if (!canEdit || !activeNote) return;
    setDraftContent(markdown);
    setSaveStatus("unsaved");
    setAiModalOpen(false);
    pushToast({
      title: "Structured note applied",
      detail: "Autosaving note…",
      kind: "success",
    });
  };

  const handleScrollToHeading = (slug: string) => {
    if (mode === "edit") {
      setMode("split");
      window.requestAnimationFrame(() => {
        const el = previewContainerRef.current?.querySelector(
          `#${CSS.escape(slug)}`
        );
        el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return;
    }
    const el = previewContainerRef.current?.querySelector(
      `#${CSS.escape(slug)}`
    );
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Lab Notes
          </h1>
          <p className="font-mono text-[11px] text-ink-muted uppercase tracking-wider mt-0.5">
            Obsidian Markdown · [[Wikilinks]] · #Tags · KaTeX · @NR- / @ref-
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedTag && (
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className="inline-flex items-center gap-1 cursor-pointer"
              title="Clear tag filter"
            >
              <NeoBadge variant="ink" className="normal-case">
                #{selectedTag}
                <X className="w-3 h-3" strokeWidth={2} />
              </NeoBadge>
            </button>
          )}
          <NeoBadge variant="inset">
            {pluralize(notesList.length, "NOTE")}
          </NeoBadge>
        </div>
      </div>

      {/* Three-Pane Obsidian Layout */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch min-h-[600px]">
        {/* Left Rail (240px) */}
        <aside className="w-full lg:w-[240px] shrink-0 neo-inset p-3 flex flex-col gap-2.5">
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

          {/* Quick Search Input */}
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={2}
            />
            <NeoInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              className="pl-8 pr-7 py-1.5 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3 h-3" strokeWidth={2} />
              </button>
            )}
          </div>

          {/* Tag Filter Chips */}
          {allWorkspaceTags.length > 0 && (
            <div className="flex flex-wrap gap-1 pb-1 border-b border-hairline">
              {allWorkspaceTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setSelectedTag((prev) => (prev === tag ? null : tag))
                    }
                    className={cn(
                      "px-2 py-0.5 rounded-full font-mono text-[10px] border transition-colors cursor-pointer",
                      active
                        ? "bg-ink text-surface border-ink font-semibold"
                        : "bg-surface/80 text-ink-muted border-hairline hover:border-ink hover:text-ink"
                    )}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          )}

          {/* Notes List */}
          <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[500px] pr-0.5">
            {filteredSidebarNotes.length === 0 ? (
              <p className="font-mono text-[11px] text-ink-muted text-center py-6">
                {notesList.length === 0 ? "No notes yet." : "No matching notes."}
              </p>
            ) : (
              filteredSidebarNotes.map(({ note, tags, backlinkCount }) => {
                const isActive = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => selectNote(note)}
                    className={cn(
                      "w-full text-left px-3 py-2 rounded-[8px] transition-all cursor-pointer flex items-start gap-2",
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
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-sans text-xs font-bold truncate text-ink">
                          {note.title}
                        </span>
                        {backlinkCount > 0 && (
                          <span
                            title={`${backlinkCount} backlink${backlinkCount === 1 ? "" : "s"}`}
                            className="shrink-0 font-mono text-[10px] px-1.5 py-0.2 rounded bg-inset border border-hairline text-ink-muted"
                          >
                            ←{backlinkCount}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-ink-muted truncate mt-0.5">
                        {note.updatedAt.slice(0, 16)}
                      </div>
                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className="font-mono text-[9px] px-1.5 py-0.2 rounded-full bg-inset/90 border border-hairline text-ink-muted"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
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
            <NeoCard
              elevation="low"
              className="h-full flex flex-col"
              bodyClassName="flex-1 flex flex-col gap-3 p-4"
            >
              {/* Note Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
                <div className="flex-1 min-w-[180px]">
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

                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Segmented Edit | Split | Reading */}
                  <div className="neo-inset p-0.5 flex items-center gap-0.5 rounded-[8px]">
                    {(["edit", "split", "reading"] as ViewMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        disabled={!canEdit && m !== "reading"}
                        title={
                          m === "reading" || m === "edit"
                            ? `${m} mode (⌘E)`
                            : "Split view"
                        }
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
                          closeAllPopovers();
                          setAiModalOpen(true);
                        }}
                        title="Lab Note AI Actions (Extract Tasks & Structure Note)"
                      >
                        <span aria-hidden="true">✦</span>
                        <span>AI</span>
                      </NeoButton>
                      <NeoButton
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setMentionQuery("");
                          setMentionOpen((prev) => !prev);
                          setWikilinkOpen(false);
                          setSlashOpen(false);
                        }}
                        title="Insert @mention link"
                      >
                        <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                        <span className="hidden sm:inline">Link</span>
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
                        <span className="hidden sm:inline">Save</span>
                      </NeoButton>
                      <NeoButton
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteModalOpen(true)}
                        title="Delete note"
                        aria-label="Delete note"
                        className="min-w-[34px] min-h-[34px] p-1.5"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={2} />
                      </NeoButton>
                    </>
                  )}

                  {/* Inspector Toggle */}
                  <NeoButton
                    size="sm"
                    variant={inspectorOpen ? "primary" : "ghost"}
                    onClick={() => setInspectorOpen((prev) => !prev)}
                    aria-pressed={inspectorOpen}
                    title="Toggle Outline & Links Inspector"
                    className="min-w-[34px] min-h-[34px] p-1.5"
                  >
                    <PanelRight className="w-4 h-4" strokeWidth={2} />
                  </NeoButton>
                </div>
              </div>

              {/* @ Mention Picker Popover */}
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
                            <NeoBadge
                              variant="inset"
                              className="text-[9px] px-1.5"
                            >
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

              {/* [[ Wikilink Autocomplete Popover */}
              {wikilinkOpen && canEdit && (
                <div className="neo-raised p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      Link Note [[{wikilinkQuery || "…"}]] · ↑↓ Enter
                    </span>
                    <button
                      type="button"
                      onClick={() => setWikilinkOpen(false)}
                      className="font-mono text-[10px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      ESC
                    </button>
                  </div>
                  <div className="space-y-1 max-h-44 overflow-y-auto">
                    {filteredWikilinkNotes.map((n, idx) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => insertWikilink(n.title)}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-[6px] border flex items-center justify-between gap-2 cursor-pointer transition-colors",
                          wikilinkIndex === idx
                            ? "neo-pressed text-ink"
                            : "bg-inset/70 border-hairline hover:bg-pressed text-ink"
                        )}
                      >
                        <span className="font-sans text-xs font-semibold truncate">
                          {n.title}
                        </span>
                        <span className="font-mono text-[10px] text-ink-muted shrink-0">
                          [[note]]
                        </span>
                      </button>
                    ))}
                    {showCreateWikilinkOption && (
                      <button
                        type="button"
                        onClick={() => {
                          const newTitle = wikilinkQuery.trim();
                          insertWikilink(newTitle);
                          void createNewNoteWithTitle(newTitle, false);
                        }}
                        className={cn(
                          "w-full text-left px-2.5 py-1.5 rounded-[6px] border flex items-center gap-2 cursor-pointer transition-colors",
                          wikilinkIndex === filteredWikilinkNotes.length
                            ? "neo-pressed text-ink"
                            : "bg-inset/70 border-dashed border-ink-muted hover:border-ink text-ink"
                        )}
                      >
                        <FilePlus2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                        <span className="font-mono text-xs font-semibold truncate">
                          + Create &amp; link &ldquo;{wikilinkQuery.trim()}&rdquo;
                        </span>
                      </button>
                    )}
                    {filteredWikilinkNotes.length === 0 &&
                      !showCreateWikilinkOption && (
                        <p className="font-mono text-[10px] text-ink-muted px-2 py-1">
                          Type a note title to link or create…
                        </p>
                      )}
                  </div>
                </div>
              )}

              {/* / Slash Command Popover */}
              {slashOpen && canEdit && (
                <div className="neo-raised p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      <Sparkles className="w-3 h-3" strokeWidth={2} />
                      Slash Commands · ↑↓ Enter
                    </span>
                    <button
                      type="button"
                      onClick={() => setSlashOpen(false)}
                      className="font-mono text-[10px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      ESC
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-52 overflow-y-auto">
                    {filteredSlashCommands.length === 0 ? (
                      <p className="font-mono text-[10px] text-ink-muted px-2 py-1">
                        No matching commands.
                      </p>
                    ) : (
                      filteredSlashCommands.map((cmd, idx) => (
                        <button
                          key={cmd.id}
                          type="button"
                          onClick={() => insertSlashCommand(cmd)}
                          className={cn(
                            "w-full text-left px-2.5 py-1.5 rounded-[6px] border flex items-center justify-between gap-2 cursor-pointer transition-colors",
                            slashIndex === idx
                              ? "neo-pressed text-ink"
                              : "bg-inset/70 border-hairline hover:bg-pressed text-ink"
                          )}
                        >
                          <div className="min-w-0">
                            <div className="font-sans text-xs font-semibold truncate">
                              {cmd.label}
                            </div>
                            <div className="font-mono text-[10px] text-ink-muted truncate">
                              {cmd.hint}
                            </div>
                          </div>
                          <NeoBadge
                            variant="inset"
                            className="text-[9px] px-1.5 shrink-0"
                          >
                            {cmd.category}
                          </NeoBadge>
                        </button>
                      ))
                    )}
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
                    onKeyDown={handleTextareaKeyDown}
                    disabled={!canEdit}
                    placeholder="Write Markdown with $math$, [[Wikilinks]], #tags, / commands, or @NR- task links..."
                    className="neo-inset w-full h-full min-h-[430px] p-4 font-mono text-xs leading-relaxed text-ink outline-none focus:ring-2 focus:ring-ink/20 resize-none"
                  />
                )}

                {(mode === "reading" || mode === "split") && (
                  <div
                    ref={previewContainerRef}
                    className="neo-base p-5 overflow-y-auto min-h-[430px] max-h-[620px] bg-surface"
                  >
                    <ObsidianMarkdownPreview
                      content={draftContent}
                      workspaceId={workspaceId}
                      existingNoteTitles={existingNoteTitles}
                      canEdit={canEdit}
                      onSelectNoteByTitle={handleSelectNoteByTitle}
                      onCreateNoteFromLink={handleCreateNoteFromLink}
                      onToggleCheckbox={handleToggleCheckbox}
                      onSelectTag={(tag) =>
                        setSelectedTag((prev) => (prev === tag ? null : tag))
                      }
                      onCodeCopied={(lang) =>
                        pushToast({
                          title: "Code copied",
                          detail: lang,
                          kind: "success",
                        })
                      }
                    />
                  </div>
                )}
              </div>

              {/* Bottom Status Bar */}
              <div className="neo-inset px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                <div className="flex flex-wrap items-center gap-3">
                  <span>{noteStats.words} words</span>
                  <span>{noteStats.chars} chars</span>
                  <span>~{noteStats.readMinutes} min read</span>
                  <span>{pluralize(backlinks.length, "backlink")}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-ink">
                  {saveStatus === "saving" && (
                    <>
                      <Loader2
                        className="w-3 h-3 animate-spin"
                        strokeWidth={2}
                      />
                      <span>Saving…</span>
                    </>
                  )}
                  {saveStatus === "saved" && (
                    <>
                      <Check className="w-3 h-3" strokeWidth={2} />
                      <span>Saved</span>
                    </>
                  )}
                  {saveStatus === "unsaved" && <span>Unsaved</span>}
                </div>
              </div>
            </NeoCard>
          )}
        </div>

        {/* Collapsible Right-Hand Obsidian Inspector (~250px on lg:) */}
        {inspectorOpen && activeNote && (
          <aside className="w-full lg:w-[250px] shrink-0 neo-inset p-3 flex flex-col gap-3">
            {/* Inspector Tabs */}
            <div className="neo-base p-0.5 grid grid-cols-2 gap-0.5 rounded-[8px]">
              <button
                type="button"
                onClick={() => setInspectorTab("outline")}
                className={cn(
                  "px-2 py-1.5 rounded-[6px] font-mono text-[10px] font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all",
                  inspectorTab === "outline"
                    ? "neo-pressed text-ink"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                <ListTree className="w-3.5 h-3.5" strokeWidth={2} />
                Outline
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("links")}
                className={cn(
                  "px-2 py-1.5 rounded-[6px] font-mono text-[10px] font-semibold uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all",
                  inspectorTab === "links"
                    ? "neo-pressed text-ink"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                Links
              </button>
            </div>

            {inspectorTab === "outline" ? (
              <div className="flex-1 overflow-y-auto space-y-1 max-h-[520px]">
                {outline.length === 0 ? (
                  <p className="font-mono text-[11px] text-ink-muted text-center py-6">
                    No H1–H3 headings yet.
                  </p>
                ) : (
                  outline.map((h) => (
                    <button
                      key={`${h.slug}-${h.line}`}
                      type="button"
                      onClick={() => handleScrollToHeading(h.slug)}
                      style={{ paddingLeft: `${(h.level - 1) * 10 + 8}px` }}
                      className="w-full text-left py-1.5 pr-2 rounded-[6px] hover:bg-surface/80 text-xs text-ink-muted hover:text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Hash className="w-3 h-3 shrink-0 opacity-60" strokeWidth={2} />
                      <span
                        className={cn(
                          "truncate",
                          h.level === 1 && "font-bold text-ink",
                          h.level === 2 && "font-semibold"
                        )}
                      >
                        {h.text}
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto space-y-4 max-h-[520px]">
                {/* Backlinks Section */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-muted inline-flex items-center gap-1">
                      <ArrowLeft className="w-3 h-3" strokeWidth={2} />
                      Backlinks
                    </span>
                    <NeoBadge variant="inset" className="text-[9px] px-1.5">
                      {backlinks.length}
                    </NeoBadge>
                  </div>
                  {backlinks.length === 0 ? (
                    <p className="font-mono text-[10px] text-ink-muted py-2">
                      No notes link here yet.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {backlinks.map((bl) => (
                        <button
                          key={bl.noteId}
                          type="button"
                          onClick={() => {
                            const target = notesList.find(
                              (n) => n.id === bl.noteId
                            );
                            if (target) selectNote(target);
                          }}
                          className="w-full text-left p-2 rounded-[8px] bg-surface/80 border border-hairline hover:border-ink transition-colors cursor-pointer space-y-1"
                        >
                          <div className="font-sans text-xs font-bold text-ink truncate">
                            {bl.title}
                          </div>
                          <p className="font-mono text-[10px] text-ink-muted line-clamp-2 leading-snug">
                            {bl.snippet}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Outgoing Links Section */}
                <div className="space-y-1.5 pt-2 border-t border-hairline">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-muted inline-flex items-center gap-1">
                      <ArrowUpRight className="w-3 h-3" strokeWidth={2} />
                      Outgoing
                    </span>
                    <NeoBadge variant="inset" className="text-[9px] px-1.5">
                      {outgoingLinks.length}
                    </NeoBadge>
                  </div>
                  {outgoingLinks.length === 0 ? (
                    <p className="font-mono text-[10px] text-ink-muted py-2">
                      No [[wikilinks]] in this note.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {outgoingLinks.map((link) => (
                        <button
                          key={link.target}
                          type="button"
                          onClick={() => {
                            if (link.exists) {
                              handleSelectNoteByTitle(link.target);
                            } else if (canEdit) {
                              void handleCreateNoteFromLink(link.target);
                            }
                          }}
                          className={cn(
                            "w-full text-left px-2.5 py-1.5 rounded-[6px] border flex items-center justify-between gap-2 transition-colors",
                            link.exists
                              ? "bg-surface/80 border-hairline hover:border-ink text-ink cursor-pointer"
                              : cn(
                                  "bg-surface/40 border-dashed border-ink-muted text-ink-muted",
                                  canEdit
                                    ? "hover:border-ink hover:text-ink cursor-pointer"
                                    : "cursor-default"
                                )
                          )}
                        >
                          <span className="font-mono text-[11px] truncate">
                            {link.target}
                          </span>
                          <span className="font-mono text-[9px] uppercase shrink-0">
                            {link.exists
                              ? "Open"
                              : canEdit
                                ? "+Create"
                                : "Missing"}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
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

      {canEdit && activeNote && (
        <LabNoteAiModal
          open={aiModalOpen}
          onClose={() => setAiModalOpen(false)}
          workspaceId={workspaceId}
          noteId={activeNote.id}
          noteTitle={draftTitle || activeNote.title}
          noteContent={draftContent}
          existingNoteTitles={existingNoteTitles}
          onApplyStructuredMarkdown={handleApplyStructuredMarkdown}
        />
      )}
    </div>
  );
}

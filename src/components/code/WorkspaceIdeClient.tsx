"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Loader2,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Play,
  Plus,
  Save,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import {
  createWorkspaceFile,
  deleteWorkspaceFile,
  renameWorkspaceFile,
  seedStarterTemplate,
  updateWorkspaceFile,
  type WorkspaceFileRecord,
} from "@/app/actions/code";
import {
  WORKSPACE_FILE_LANGUAGES,
  type WorkspaceFileLanguage,
} from "@/lib/code-languages";
import { NeoMonacoEditor } from "@/components/code/NeoMonacoEditor";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoInput, NeoSelect } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import { cn } from "@/lib/utils";

const SandpackRunner = dynamic(
  () =>
    import("@/components/code/SandpackRunner").then((m) => m.SandpackRunner),
  {
    ssr: false,
    loading: () => (
      <div className="neo-inset flex-1 flex items-center justify-center p-6">
        <span className="font-mono text-xs text-ink-muted">
          Loading Web Preview…
        </span>
      </div>
    ),
  }
);

interface WorkspaceIdeClientProps {
  workspaceId: string;
  initialFiles: WorkspaceFileRecord[];
  canEdit: boolean;
}

type SaveState = "saved" | "saving" | "unsaved";
type RunnerMode = "web" | "python" | "hide";

interface PyodideInstance {
  setStdout: (options: { batched: (text: string) => void }) => void;
  setStderr: (options: { batched: (text: string) => void }) => void;
  runPythonAsync: (code: string) => Promise<unknown>;
}

declare global {
  interface Window {
    loadPyodide?: (options: { indexURL: string }) => Promise<PyodideInstance>;
  }
}

const PYODIDE_BASE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

function inferLanguage(path: string): WorkspaceFileLanguage {
  const lower = path.toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx")) return "javascript";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md") || lower.endsWith(".mdx")) return "markdown";
  return "typescript";
}

function FileLanguageIcon({
  language,
  className,
}: {
  language: WorkspaceFileLanguage;
  className?: string;
}) {
  switch (language) {
    case "json":
      return <FileJson className={cn("w-3.5 h-3.5 shrink-0", className)} strokeWidth={2} />;
    case "markdown":
      return <FileText className={cn("w-3.5 h-3.5 shrink-0", className)} strokeWidth={2} />;
    case "html":
      return <Globe className={cn("w-3.5 h-3.5 shrink-0", className)} strokeWidth={2} />;
    default:
      return <FileCode2 className={cn("w-3.5 h-3.5 shrink-0", className)} strokeWidth={2} />;
  }
}

function LanguageShortLabel(language: WorkspaceFileLanguage): string {
  switch (language) {
    case "typescript":
      return "TS";
    case "javascript":
      return "JS";
    case "python":
      return "PY";
    case "html":
      return "HTML";
    case "css":
      return "CSS";
    case "json":
      return "JSON";
    case "markdown":
      return "MD";
  }
}

export function WorkspaceIdeClient({
  workspaceId,
  initialFiles,
  canEdit,
}: WorkspaceIdeClientProps) {
  const { pushToast } = useToast();
  const safeInitialFiles = useMemo(
    () => (Array.isArray(initialFiles) ? initialFiles : []),
    [initialFiles]
  );

  const [files, setFiles] = useState<WorkspaceFileRecord[]>(safeInitialFiles);
  const [openTabIds, setOpenTabIds] = useState<string[]>(() =>
    safeInitialFiles.length > 0 ? [safeInitialFiles[0].id] : []
  );
  const [activeFileId, setActiveFileId] = useState<string | null>(() =>
    safeInitialFiles.length > 0 ? safeInitialFiles[0].id : null
  );

  // Track dirty file IDs so background sync refreshes never clobber unsaved edits
  const dirtyIdsRef = useRef<Set<string>>(new Set());
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(() => new Set());
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const saveTimerRef = useRef<number | null>(null);
  const filesRef = useRef(files);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // Merge incoming server refreshes without overwriting unsaved local edits
  useEffect(() => {
    setFiles((prev) => {
      const safePrev = Array.isArray(prev) ? prev : [];
      const prevMap = new Map(safePrev.map((f) => [f.id, f]));
      const nextList: WorkspaceFileRecord[] = [];
      const seen = new Set<string>();

      for (const remote of safeInitialFiles) {
        seen.add(remote.id);
        const local = prevMap.get(remote.id);
        if (!local) {
          nextList.push(remote);
        } else if (dirtyIdsRef.current.has(remote.id)) {
          nextList.push(local);
        } else if (remote.updatedAt !== local.updatedAt || remote.path !== local.path) {
          nextList.push(remote);
        } else {
          nextList.push(local);
        }
      }

      // Preserve any dirty local file not yet reflected in initialFiles
      for (const local of safePrev) {
        if (!seen.has(local.id) && dirtyIdsRef.current.has(local.id)) {
          nextList.push(local);
        }
      }

      return nextList.sort((a, b) => a.path.localeCompare(b.path));
    });
  }, [safeInitialFiles]);

  // UI state
  const [treeCollapsed, setTreeCollapsed] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(
    () => new Set()
  );
  const [runnerOverride, setRunnerOverride] = useState<RunnerMode | null>(null);

  // New file modal
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
  const [newFileLang, setNewFileLang] =
    useState<WorkspaceFileLanguage>("typescript");
  const [newFileLangManual, setNewFileLangManual] = useState(false);
  const [creatingFile, setCreatingFile] = useState(false);

  // Inline rename
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renamingPending, setRenamingPending] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceFileRecord | null>(
    null
  );
  const [deletingPending, setDeletingPending] = useState(false);

  // Starter template seeding
  const [seedingTemplate, setSeedingTemplate] = useState<
    "web-react" | "python-lab" | null
  >(null);

  // Pyodide state
  const pyodideRef = useRef<PyodideInstance | null>(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [pyRunning, setPyRunning] = useState(false);
  const [pyLogs, setPyLogs] = useState<
    Array<{ id: string; stream: "stdout" | "stderr" | "info"; text: string }>
  >([]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === activeFileId) ?? files[0] ?? null,
    [files, activeFileId]
  );

  const effectiveRunnerMode: RunnerMode = useMemo(() => {
    if (runnerOverride) return runnerOverride;
    if (activeFile?.language === "python") return "python";
    return "web";
  }, [runnerOverride, activeFile]);

  const activeSaveState: SaveState = useMemo(() => {
    if (!activeFile) return "saved";
    if (savingIds.has(activeFile.id)) return "saving";
    if (dirtyIds.has(activeFile.id)) return "unsaved";
    return "saved";
  }, [activeFile, savingIds, dirtyIds]);

  const openFiles = useMemo(() => {
    const safeFiles = Array.isArray(files) ? files : [];
    const safeTabIds = Array.isArray(openTabIds) ? openTabIds : [];
    const map = new Map(safeFiles.map((f) => [f.id, f]));
    const resolved = safeTabIds
      .map((id) => map.get(id))
      .filter((f): f is WorkspaceFileRecord => Boolean(f));
    if (resolved.length === 0 && activeFile) {
      return [activeFile];
    }
    return resolved;
  }, [files, openTabIds, activeFile]);

  const hasWebFiles = useMemo(
    () => (Array.isArray(files) ? files : []).some((f) => f.language !== "python"),
    [files]
  );

  // Group files by folder for the left file tree
  const groupedTree = useMemo(() => {
    const folders = new Map<string, WorkspaceFileRecord[]>();
    for (const file of files) {
      const idx = file.path.lastIndexOf("/");
      const folder = idx === -1 ? "" : file.path.slice(0, idx);
      const list = folders.get(folder) ?? [];
      list.push(file);
      folders.set(folder, list);
    }
    return Array.from(folders.entries()).sort(([a], [b]) =>
      a.localeCompare(b)
    );
  }, [files]);

  const selectFile = useCallback((fileId: string) => {
    setActiveFileId(fileId);
    setOpenTabIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
  }, []);

  const closeTab = useCallback(
    (e: React.MouseEvent, fileId: string) => {
      e.stopPropagation();
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== fileId);
        if (activeFileId === fileId) {
          setActiveFileId(next[next.length - 1] ?? null);
        }
        return next;
      });
    },
    [activeFileId]
  );

  const performSave = useCallback(
    async (fileId: string, contentToSave: string) => {
      if (!canEdit) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      setSavingIds((prev) => new Set(prev).add(fileId));
      const res = await updateWorkspaceFile(workspaceId, {
        fileId,
        content: contentToSave,
      });

      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(fileId);
        return next;
      });

      if (res.ok) {
        // Only clear dirty if content hasn't changed since save started
        const current = filesRef.current.find((f) => f.id === fileId);
        if (!current || current.content === contentToSave) {
          dirtyIdsRef.current.delete(fileId);
          setDirtyIds((prev) => {
            const next = new Set(prev);
            next.delete(fileId);
            return next;
          });
        }
        if (res.updatedAt) {
          setFiles((prev) =>
            (Array.isArray(prev) ? prev : []).map((f) =>
              f.id === fileId ? { ...f, updatedAt: res.updatedAt! } : f
            )
          );
        }
      } else {
        pushToast({
          title: "Save failed",
          detail: res.error,
          kind: "info",
        });
      }
    },
    [canEdit, workspaceId, pushToast]
  );

  const handleManualSave = useCallback(() => {
    if (!activeFile || !canEdit) return;
    void performSave(activeFile.id, activeFile.content);
  }, [activeFile, canEdit, performSave]);

  const handleEditorChange = useCallback(
    (nextContent: string) => {
      if (!activeFile || !canEdit) return;
      const targetId = activeFile.id;

      dirtyIdsRef.current.add(targetId);
      setDirtyIds((prev) => new Set(prev).add(targetId));
      setFiles((prev) =>
        (Array.isArray(prev) ? prev : []).map((f) =>
          f.id === targetId ? { ...f, content: nextContent } : f
        )
      );

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void performSave(targetId, nextContent);
      }, 1200);
    },
    [activeFile, canEdit, performSave]
  );

  // Global Cmd/Ctrl+S fallback when focus is outside Monaco
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleManualSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleManualSave]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || creatingFile) return;

    const trimmed = newFilePath.trim();
    if (!trimmed) return;

    setCreatingFile(true);
    const res = await createWorkspaceFile(workspaceId, {
      path: trimmed,
      language: newFileLang,
      content: "",
    });
    setCreatingFile(false);

    if (!res.ok || !res.data) {
      pushToast({
        title: "Could not create file",
        detail: res.ok ? "Unknown error" : res.error,
        kind: "info",
      });
      return;
    }

    const created = res.data;
    setFiles((prev) =>
      [...prev, created].sort((a, b) => a.path.localeCompare(b.path))
    );
    selectFile(created.id);
    setNewFileOpen(false);
    setNewFilePath("");
    setNewFileLangManual(false);
    pushToast({
      title: "File created",
      detail: created.path,
      kind: "success",
    });
  };

  const handleRenameSubmit = async (file: WorkspaceFileRecord) => {
    if (!canEdit || renamingPending) return;
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === file.path) {
      setRenamingId(null);
      return;
    }

    setRenamingPending(true);
    const res = await renameWorkspaceFile(workspaceId, {
      fileId: file.id,
      newPath: trimmed,
    });
    setRenamingPending(false);
    setRenamingId(null);

    if (!res.ok || !res.data) {
      pushToast({
        title: "Rename failed",
        detail: res.ok ? "Unknown error" : res.error,
        kind: "info",
      });
      return;
    }

    const updated = res.data;
    setFiles((prev) =>
      (Array.isArray(prev) ? prev : [])
        .map((f) => (f.id === updated.id ? updated : f))
        .sort((a, b) => a.path.localeCompare(b.path))
    );
    pushToast({
      title: "File renamed",
      detail: updated.path,
      kind: "success",
    });
  };

  const handleDeleteConfirm = async () => {
    if (!canEdit || !deleteTarget || deletingPending) return;
    setDeletingPending(true);
    const targetId = deleteTarget.id;
    const targetPath = deleteTarget.path;

    const res = await deleteWorkspaceFile(workspaceId, { fileId: targetId });
    setDeletingPending(false);

    if (!res.ok) {
      pushToast({
        title: "Delete failed",
        detail: res.error,
        kind: "info",
      });
      return;
    }

    dirtyIdsRef.current.delete(targetId);
    setDirtyIds((prev) => {
      const next = new Set(prev);
      next.delete(targetId);
      return next;
    });

    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== targetId);
      if (activeFileId === targetId) {
        setActiveFileId(next[0]?.id ?? null);
      }
      return next;
    });
    setOpenTabIds((prev) => prev.filter((id) => id !== targetId));
    setDeleteTarget(null);
    pushToast({
      title: "File deleted",
      detail: targetPath,
      kind: "success",
    });
  };

  const handleSeedTemplate = async (template: "web-react" | "python-lab") => {
    if (!canEdit || seedingTemplate) return;
    setSeedingTemplate(template);
    const res = await seedStarterTemplate(workspaceId, template);
    setSeedingTemplate(null);

    if (!res.ok || !res.data) {
      pushToast({
        title: "Template failed",
        detail: res.ok ? "Unknown error" : res.error,
        kind: "info",
      });
      return;
    }

    const seeded = [...res.data].sort((a, b) => a.path.localeCompare(b.path));
    setFiles(seeded);
    if (seeded.length > 0) {
      setOpenTabIds([seeded[0].id]);
      setActiveFileId(seeded[0].id);
    }
    pushToast({
      title:
        template === "web-react"
          ? "Web / React Sandbox ready"
          : "Python Lab ready",
      detail: `${seeded.length} starter files created`,
      kind: "success",
    });
  };

  const handleCopyFileRef = async () => {
    if (!activeFile) return;
    const refText = `@file:${activeFile.path}`;
    try {
      await navigator.clipboard.writeText(refText);
      pushToast({
        title: "Copied file reference",
        detail: refText,
        kind: "success",
      });
    } catch {
      pushToast({
        title: "Clipboard unavailable",
        detail: refText,
        kind: "info",
      });
    }
  };

  const appendPyLog = useCallback(
    (stream: "stdout" | "stderr" | "info", text: string) => {
      setPyLogs((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          stream,
          text,
        },
      ]);
    },
    []
  );

  const ensurePyodide = useCallback(async (): Promise<PyodideInstance> => {
    if (pyodideRef.current) {
      return pyodideRef.current;
    }

    setPyLoading(true);
    appendPyLog("info", "Loading Python WebAssembly runtime...");

    try {
      if (!window.loadPyodide) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>(
            `script[src="${PYODIDE_BASE_URL}pyodide.js"]`
          );
          if (existing) {
            if (window.loadPyodide) {
              resolve();
              return;
            }
            existing.addEventListener("load", () => resolve(), { once: true });
            existing.addEventListener(
              "error",
              () => reject(new Error("Failed to load Pyodide script.")),
              { once: true }
            );
            return;
          }

          const script = document.createElement("script");
          script.src = `${PYODIDE_BASE_URL}pyodide.js`;
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () =>
            reject(new Error("Failed to load Pyodide script."));
          document.head.appendChild(script);
        });
      }

      if (!window.loadPyodide) {
        throw new Error("Pyodide loader did not initialize.");
      }

      const instance = await window.loadPyodide({
        indexURL: PYODIDE_BASE_URL,
      });
      pyodideRef.current = instance;
      appendPyLog("info", "Python 3.12 WebAssembly runtime ready.");
      return instance;
    } finally {
      setPyLoading(false);
    }
  }, [appendPyLog]);

  const handleRunPython = async () => {
    if (pyLoading || pyRunning) return;

    const targetPyFile =
      activeFile?.language === "python"
        ? activeFile
        : files.find((f) => f.language === "python");

    if (!targetPyFile) {
      appendPyLog(
        "stderr",
        "No Python (.py) file found in this workspace to execute."
      );
      return;
    }

    try {
      const pyodide = await ensurePyodide();
      setPyRunning(true);
      appendPyLog("info", `>>> Running ${targetPyFile.path}`);

      pyodide.setStdout({
        batched: (text: string) => appendPyLog("stdout", text),
      });
      pyodide.setStderr({
        batched: (text: string) => appendPyLog("stderr", text),
      });

      await pyodide.runPythonAsync(targetPyFile.content);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      appendPyLog("stderr", msg);
    } finally {
      setPyRunning(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 h-[calc(100vh-140px)] min-h-[560px]">
      {/* Top IDE Bar */}
      <div className="neo-raised px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setTreeCollapsed((prev) => !prev)}
            title={treeCollapsed ? "Show file tree" : "Collapse file tree"}
            className="p-1.5 rounded-[8px] border-[1.5px] border-hairline bg-surface text-ink-muted hover:text-ink hover:border-ink cursor-pointer"
          >
            {treeCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" strokeWidth={2} />
            ) : (
              <PanelLeftClose className="w-4 h-4" strokeWidth={2} />
            )}
          </button>

          <Code2 className="w-4 h-4 text-ink shrink-0" strokeWidth={2} />
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold text-ink leading-tight">
              Workspace IDE
            </h1>
            <p className="font-mono text-[11px] text-ink-muted truncate">
              {files.length} {files.length === 1 ? "file" : "files"} ·{" "}
              {canEdit ? "Read/Write" : "Reviewer Read-Only"}
            </p>
          </div>
        </div>

        {/* Runner Toggle Pill */}
        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="neo-inset p-1 rounded-[10px] inline-flex items-center gap-1"
            role="group"
            aria-label="Live runner mode"
          >
            {(
              [
                { id: "web", label: "Web", icon: Globe },
                { id: "python", label: "Python", icon: Terminal },
                { id: "hide", label: "Hide", icon: X },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const isSelected = effectiveRunnerMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRunnerOverride(opt.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] font-mono text-[11px] font-semibold uppercase tracking-wide cursor-pointer transition-all",
                    isSelected
                      ? "neo-raised text-ink"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  <Icon className="w-3 h-3" strokeWidth={2} />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Three-Pane Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        {/* Left Pane: File Tree */}
        {!treeCollapsed && (
          <aside className="neo-base w-full lg:w-[220px] shrink-0 flex flex-col overflow-hidden max-h-[240px] lg:max-h-none">
            <div className="px-3 py-2.5 border-b border-hairline flex items-center justify-between gap-2 shrink-0">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                Files
              </span>
              {canEdit && (
                <NeoButton
                  size="sm"
                  variant="secondary"
                  onClick={() => setNewFileOpen(true)}
                  className="px-2 py-1 text-[11px]"
                >
                  <Plus className="w-3 h-3" strokeWidth={2} />
                  New File
                </NeoButton>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {files.length === 0 ? (
                <div className="p-2 text-center space-y-2">
                  <p className="font-mono text-[11px] text-ink-muted">
                    No files yet.
                  </p>
                  {canEdit && (
                    <p className="font-sans text-xs text-ink-muted">
                      Choose a starter template in the editor pane or click New
                      File.
                    </p>
                  )}
                </div>
              ) : (
                (Array.isArray(groupedTree) ? groupedTree : []).map(([folder, folderFiles]) => {
                  const isFolderCollapsed =
                    folder !== "" && collapsedFolders.has(folder);
                  const safeFolderFiles = Array.isArray(folderFiles) ? folderFiles : [];

                  return (
                    <div key={folder || "__root__"} className="space-y-0.5">
                      {folder !== "" && (
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedFolders((prev) => {
                              const next = new Set(prev);
                              if (next.has(folder)) next.delete(folder);
                              else next.add(folder);
                              return next;
                            })
                          }
                          className="w-full flex items-center gap-1.5 px-2 py-1 rounded-[6px] text-left font-mono text-[11px] text-ink-muted hover:text-ink hover:bg-inset/60 cursor-pointer"
                        >
                          {isFolderCollapsed ? (
                            <>
                              <ChevronRight className="w-3 h-3 shrink-0" strokeWidth={2} />
                              <Folder className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3 h-3 shrink-0" strokeWidth={2} />
                              <FolderOpen className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                            </>
                          )}
                          <span className="truncate">{folder}</span>
                        </button>
                      )}

                      {!isFolderCollapsed &&
                        safeFolderFiles.map((file) => {
                          const baseName = file.path.includes("/")
                            ? file.path.slice(file.path.lastIndexOf("/") + 1)
                            : file.path;
                          const isActive = activeFile?.id === file.id;
                          const isDirty = dirtyIds.has(file.id);

                          if (renamingId === file.id) {
                            return (
                              <form
                                key={file.id}
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void handleRenameSubmit(file);
                                }}
                                className="px-1 py-0.5"
                              >
                                <NeoInput
                                  autoFocus
                                  value={renameValue}
                                  disabled={renamingPending}
                                  onChange={(e) => setRenameValue(e.target.value)}
                                  onBlur={() => void handleRenameSubmit(file)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                      setRenamingId(null);
                                    }
                                  }}
                                  className="px-2 py-1 text-xs font-mono"
                                />
                              </form>
                            );
                          }

                          return (
                            <div
                              key={file.id}
                              className={cn(
                                "group flex items-center justify-between gap-1 px-2 py-1.5 rounded-[8px] transition-colors",
                                folder !== "" && "ml-3",
                                isActive
                                  ? "neo-pressed text-ink font-semibold"
                                  : "text-ink-muted hover:text-ink hover:bg-inset/60"
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => selectFile(file.id)}
                                className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <FileLanguageIcon language={file.language} />
                                <span className="font-mono text-xs truncate">
                                  {baseName}
                                </span>
                                {isDirty && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-ink shrink-0"
                                    title="Unsaved changes"
                                  />
                                )}
                              </button>

                              {canEdit && (
                                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingId(file.id);
                                      setRenameValue(file.path);
                                    }}
                                    title="Rename file"
                                    aria-label={`Rename ${file.path}`}
                                    className="p-1 rounded-[6px] text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" strokeWidth={2} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(file)}
                                    title="Delete file"
                                    aria-label={`Delete ${file.path}`}
                                    className="p-1 rounded-[6px] text-ink-muted hover:text-[#B42318] hover:bg-surface cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" strokeWidth={2} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Center Pane: Editor & Save Bar */}
        <section className="neo-base flex-1 min-w-0 min-h-[320px] flex flex-col overflow-hidden">
          {files.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
              <div className="neo-raised p-6 max-w-md w-full space-y-4">
                <div className="w-10 h-10 rounded-[10px] neo-inset flex items-center justify-center mx-auto">
                  <Code2 className="w-5 h-5 text-ink" strokeWidth={2} />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">
                    Initialize Workspace Codebase
                  </h2>
                  <p className="font-sans text-sm text-ink-muted mt-1">
                    {canEdit
                      ? "Seed a starter sandbox or create your first file to start coding with live Web and Python previews."
                      : "This workspace has no code files yet."}
                  </p>
                </div>

                {canEdit && (
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <NeoButton
                      variant="primary"
                      className="flex-1"
                      loading={seedingTemplate === "web-react"}
                      disabled={seedingTemplate !== null}
                      onClick={() => void handleSeedTemplate("web-react")}
                    >
                      <Globe className="w-3.5 h-3.5" strokeWidth={2} />
                      Start Web / React Sandbox
                    </NeoButton>
                    <NeoButton
                      variant="secondary"
                      className="flex-1"
                      loading={seedingTemplate === "python-lab"}
                      disabled={seedingTemplate !== null}
                      onClick={() => void handleSeedTemplate("python-lab")}
                    >
                      <Terminal className="w-3.5 h-3.5" strokeWidth={2} />
                      Start Python Lab
                    </NeoButton>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Open File Tabs */}
              <div className="border-b border-hairline bg-inset/50 px-2 pt-1.5 flex items-center gap-1 overflow-x-auto shrink-0">
                {(Array.isArray(openFiles) ? openFiles : []).map((tab) => {
                  const isTabActive = activeFile?.id === tab.id;
                  const isTabDirty = dirtyIds.has(tab.id);
                  const tabName = tab.path.includes("/")
                    ? tab.path.slice(tab.path.lastIndexOf("/") + 1)
                    : tab.path;
                  return (
                    <div
                      key={tab.id}
                      onClick={() => selectFile(tab.id)}
                      role="tab"
                      aria-selected={isTabActive}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectFile(tab.id);
                        }
                      }}
                      className={cn(
                        "group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-t-[8px] border-[1.5px] border-b-0 font-mono text-xs cursor-pointer shrink-0 transition-colors",
                        isTabActive
                          ? "bg-surface border-ink text-ink font-semibold"
                          : "bg-transparent border-transparent text-ink-muted hover:text-ink hover:bg-surface/60"
                      )}
                    >
                      <FileLanguageIcon language={tab.language} />
                      <span>{tabName}</span>
                      {isTabDirty && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-ink"
                          title="Unsaved"
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => closeTab(e, tab.id)}
                        aria-label={`Close ${tab.path}`}
                        className="p-0.5 rounded-[4px] text-ink-muted hover:text-ink hover:bg-inset cursor-pointer"
                      >
                        <X className="w-3 h-3" strokeWidth={2} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Breadcrumb & Save Bar */}
              {activeFile && (
                <div className="px-3 py-2 border-b border-hairline flex flex-wrap items-center justify-between gap-2 bg-surface shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs text-ink truncate">
                      {activeFile.path.split("/").join(" > ")}
                    </span>
                    <NeoBadge variant="inset">
                      {LanguageShortLabel(activeFile.language)}
                    </NeoBadge>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <NeoButton
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleCopyFileRef()}
                      title="Copy @file: reference for Lab Notes or Tasks"
                    >
                      <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                      Copy @file:
                    </NeoButton>

                    {canEdit && (
                      <>
                        <span
                          className="font-mono text-[11px] text-ink-muted inline-flex items-center gap-1 px-2"
                          aria-live="polite"
                        >
                          {activeSaveState === "saving" ? (
                            <>
                              <Loader2
                                className="w-3 h-3 animate-spin"
                                strokeWidth={2}
                              />
                              Saving...
                            </>
                          ) : activeSaveState === "unsaved" ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-ink" />
                              Unsaved
                            </>
                          ) : (
                            <>
                              <Check className="w-3 h-3" strokeWidth={2} />
                              Saved
                            </>
                          )}
                        </span>

                        <NeoButton
                          size="sm"
                          variant="primary"
                          onClick={handleManualSave}
                          disabled={
                            activeSaveState === "saved" ||
                            activeSaveState === "saving"
                          }
                          title="Save file (Ctrl+S / Cmd+S)"
                        >
                          <Save className="w-3.5 h-3.5" strokeWidth={2} />
                          Save
                        </NeoButton>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Monaco Editor */}
              {activeFile ? (
                <NeoMonacoEditor
                  fileId={activeFile.id}
                  path={activeFile.path}
                  language={activeFile.language}
                  value={activeFile.content}
                  canEdit={canEdit}
                  onChange={handleEditorChange}
                  onSave={handleManualSave}
                />
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-center">
                  <p className="font-mono text-xs text-ink-muted">
                    Select a file from the left tree to start editing.
                  </p>
                </div>
              )}
            </>
          )}
        </section>

        {/* Right Pane: Toggleable Live Runner */}
        {effectiveRunnerMode !== "hide" && (
          <aside className="neo-base w-full lg:w-[380px] xl:w-[420px] shrink-0 flex flex-col p-3 gap-2.5 min-h-[280px]">
            {effectiveRunnerMode === "web" ? (
              files.length === 0 || !hasWebFiles ? (
                <div className="neo-inset flex-1 flex flex-col items-center justify-center p-6 text-center">
                  <Monitor className="w-7 h-7 text-ink-muted mb-2" strokeWidth={2} />
                  <p className="font-sans text-sm font-semibold text-ink">
                    No web files in workspace
                  </p>
                  <p className="font-mono text-xs text-ink-muted mt-1 max-w-[260px]">
                    Add an <code className="text-ink">App.tsx</code>,{" "}
                    <code className="text-ink">index.html</code>, or{" "}
                    <code className="text-ink">styles.css</code> file to preview it live.
                  </p>
                </div>
              ) : (
                <SandpackRunner files={files} />
              )
            ) : (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Terminal className="w-4 h-4 text-ink shrink-0" strokeWidth={2} />
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink truncate">
                      Python Console
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <NeoButton
                      size="sm"
                      variant="secondary"
                      onClick={() => setPyLogs([])}
                      disabled={pyLogs.length === 0}
                    >
                      Clear
                    </NeoButton>
                    <NeoButton
                      size="sm"
                      variant="primary"
                      loading={pyLoading || pyRunning}
                      onClick={() => void handleRunPython()}
                    >
                      <Play className="w-3 h-3" strokeWidth={2} />
                      Run Python
                    </NeoButton>
                  </div>
                </div>

                {pyLoading && (
                  <div className="neo-raised px-3 py-2 flex items-center gap-2 shrink-0">
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin text-ink"
                      strokeWidth={2}
                    />
                    <span className="font-mono text-xs text-ink">
                      Loading Python WebAssembly runtime...
                    </span>
                  </div>
                )}

                <div className="neo-inset flex-1 min-h-0 p-3 overflow-y-auto font-mono text-xs space-y-1">
                  {pyLogs.length === 0 ? (
                    <p className="text-ink-muted">
                      Click <strong>Run Python</strong> to execute the active{" "}
                      <code>.py</code> file in WebAssembly (Pyodide).
                    </p>
                  ) : (
                    (Array.isArray(pyLogs) ? pyLogs : []).map((entry) => (
                      <pre
                        key={entry.id}
                        className={cn(
                          "whitespace-pre-wrap break-words leading-relaxed",
                          entry.stream === "stderr"
                            ? "text-[#B42318]"
                            : entry.stream === "info"
                              ? "text-ink-muted"
                              : "text-ink"
                        )}
                      >
                        {entry.text}
                      </pre>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* New File Modal */}
      <NeoModal
        open={newFileOpen}
        onClose={() => {
          if (!creatingFile) setNewFileOpen(false);
        }}
        title="Create Workspace File"
        subtitle="Use a relative path such as src/App.tsx or main.py"
      >
        <form onSubmit={(e) => void handleCreateFile(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="new-file-path"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              File Path
            </label>
            <NeoInput
              id="new-file-path"
              autoFocus
              placeholder="e.g. src/model.py or utils/math.ts"
              value={newFilePath}
              onChange={(e) => {
                const val = e.target.value;
                setNewFilePath(val);
                if (!newFileLangManual) {
                  setNewFileLang(inferLanguage(val));
                }
              }}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="new-file-lang"
              className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
            >
              Language
            </label>
            <NeoSelect
              id="new-file-lang"
              value={newFileLang}
              onChange={(e) => {
                setNewFileLang(e.target.value as WorkspaceFileLanguage);
                setNewFileLangManual(true);
              }}
            >
              {(Array.isArray(WORKSPACE_FILE_LANGUAGES)
                ? WORKSPACE_FILE_LANGUAGES
                : []
              ).map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </NeoSelect>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <NeoButton
              variant="secondary"
              onClick={() => setNewFileOpen(false)}
              disabled={creatingFile}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="submit"
              variant="primary"
              loading={creatingFile}
              disabled={!newFilePath.trim()}
            >
              Create File
            </NeoButton>
          </div>
        </form>
      </NeoModal>

      {/* Delete Confirmation Modal */}
      <NeoModal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deletingPending) setDeleteTarget(null);
        }}
        title="Delete File"
        subtitle="This action permanently removes the file from the workspace."
      >
        <div className="space-y-4">
          <p className="font-sans text-sm text-ink">
            Are you sure you want to delete{" "}
            <code className="font-mono text-xs px-1.5 py-0.5 rounded-[4px] neo-inset">
              {deleteTarget?.path}
            </code>
            ?
          </p>
          <div className="flex items-center justify-end gap-2">
            <NeoButton
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deletingPending}
            >
              Cancel
            </NeoButton>
            <NeoButton
              variant="destructive"
              loading={deletingPending}
              onClick={() => void handleDeleteConfirm()}
            >
              Delete File
            </NeoButton>
          </div>
        </div>
      </NeoModal>
    </div>
  );
}

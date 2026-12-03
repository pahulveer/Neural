"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  FileText,
  KanbanSquare,
  LayoutDashboard,
  Moon,
  Network,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Users,
  Webhook,
} from "lucide-react";
import { NeoModal } from "@/components/ui/NeoModal";
import { NeoInput } from "@/components/ui/NeoInput";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

interface SearchTaskItem {
  id: string;
  code: string;
  title: string;
  status: string;
  type: string;
  href: string;
}

interface SearchNoteItem {
  id: string;
  title: string;
  updatedAt: string;
  href: string;
}

interface SearchNodeItem {
  id: string;
  label: string;
  type: string;
  href: string;
}

interface SearchRefItem {
  id: string;
  title: string;
  year: number;
  href: string;
}

interface SearchApiItem {
  id: string;
  name: string;
  method: string;
  url: string;
  href: string;
}

interface SearchResponsePayload {
  query: string;
  tasks: SearchTaskItem[];
  labNotes: SearchNoteItem[];
  graphNodes: SearchNodeItem[];
  references: SearchRefItem[];
  apiEndpoints: SearchApiItem[];
}

interface PaletteRow {
  key: string;
  section: string;
  title: string;
  subtitle?: string;
  badge: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceCode: string;
  onOpenQuickCapture: () => void;
}

const EMPTY_RESULTS: SearchResponsePayload = {
  query: "",
  tasks: [],
  labNotes: [],
  graphNodes: [],
  references: [],
  apiEndpoints: [],
};

export function CommandPaletteModal({
  open,
  onClose,
  workspaceId,
  workspaceCode,
  onOpenQuickCapture,
}: CommandPaletteModalProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useAppPreferences();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevOpen, setPrevOpen] = useState(open);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResponsePayload>(EMPTY_RESULTS);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      setResults(EMPTY_RESULTS);
    }
  }

  const latestQueryRef = useRef("");
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    latestQueryRef.current = query.trim();
  }, [query]);

  useEffect(() => {
    if (!open) return;

    const trimmedQuery = query.trim();
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/workspaces/${workspaceId}/search?q=${encodeURIComponent(trimmedQuery)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as SearchResponsePayload;
        if (latestQueryRef.current !== trimmedQuery) return;
        setResults(data);
        setActiveIndex(0);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          // Ignore transient network errors in palette
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, workspaceId]);

  const navigate = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router]
  );

  const quickActions = useMemo<PaletteRow[]>(() => {
    const base = `/w/${workspaceId}`;
    const all: PaletteRow[] = [
      {
        key: "act-dashboard",
        section: "Quick Actions",
        title: "Jump to Dashboard",
        subtitle: "Workspace overview & milestones",
        badge: "NAV",
        Icon: LayoutDashboard,
        onSelect: () => navigate(base),
      },
      {
        key: "act-board",
        section: "Quick Actions",
        title: "Jump to Task Board",
        subtitle: "Kanban tasks & sprints",
        badge: "NAV",
        Icon: KanbanSquare,
        onSelect: () => navigate(`${base}/board`),
      },
      {
        key: "act-graph",
        section: "Quick Actions",
        title: "Jump to Neural Graph",
        subtitle: "Interactive knowledge graph",
        badge: "NAV",
        Icon: Network,
        onSelect: () => navigate(`${base}/graph`),
      },
      {
        key: "act-references",
        section: "Quick Actions",
        title: "Jump to References",
        subtitle: "Papers, DOIs & BibTeX vault",
        badge: "NAV",
        Icon: BookOpen,
        onSelect: () => navigate(`${base}/references`),
      },
      {
        key: "act-notes",
        section: "Quick Actions",
        title: "Jump to Lab Notes",
        subtitle: "Markdown & KaTeX research notes",
        badge: "NAV",
        Icon: FileText,
        onSelect: () => navigate(`${base}/notes`),
      },
      {
        key: "act-api-lab",
        section: "Quick Actions",
        title: "Jump to API Lab",
        subtitle: "Test & save HTTP endpoints",
        badge: "NAV",
        Icon: Webhook,
        onSelect: () => navigate(`${base}/api-lab`),
      },
      {
        key: "act-team",
        section: "Quick Actions",
        title: "Jump to Team",
        subtitle: "Collaborators & invite links",
        badge: "NAV",
        Icon: Users,
        onSelect: () => navigate(`${base}/team`),
      },
      {
        key: "act-settings",
        section: "Quick Actions",
        title: "Jump to Settings",
        subtitle: "Workspace & display preferences",
        badge: "NAV",
        Icon: SlidersHorizontal,
        onSelect: () => navigate(`${base}/settings`),
      },
      {
        key: "act-theme",
        section: "Quick Actions",
        title:
          theme === "dark"
            ? "Toggle Dark/Light Theme (Switch to Light)"
            : "Toggle Dark/Light Theme (Switch to Dark)",
        subtitle: "Switch Neo-Skeuo surface palette",
        badge: "THEME",
        Icon: theme === "dark" ? Sun : Moon,
        onSelect: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        key: "act-capture",
        section: "Quick Actions",
        title: "Open Quick Capture",
        subtitle: "Create a task, note, or reference",
        badge: "CREATE",
        Icon: Plus,
        onSelect: () => {
          onClose();
          onOpenQuickCapture();
        },
      },
    ];

    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(q))
    );
  }, [navigate, onClose, onOpenQuickCapture, query, theme, toggleTheme, workspaceId]);

  const workspaceRows = useMemo<PaletteRow[]>(() => {
    const rows: PaletteRow[] = [];

    for (const t of results.tasks) {
      rows.push({
        key: `task-${t.id}`,
        section: "Tasks",
        title: `${t.code} · ${t.title}`,
        subtitle: `Status: ${t.status.replace("_", " ")}`,
        badge: t.type.toUpperCase(),
        Icon: KanbanSquare,
        onSelect: () => navigate(t.href),
      });
    }

    for (const n of results.labNotes) {
      rows.push({
        key: `note-${n.id}`,
        section: "Lab Notes",
        title: n.title,
        subtitle: `Updated ${n.updatedAt.slice(0, 10)}`,
        badge: "NOTE",
        Icon: FileText,
        onSelect: () => navigate(n.href),
      });
    }

    for (const g of results.graphNodes) {
      rows.push({
        key: `node-${g.id}`,
        section: "Graph Nodes",
        title: g.label,
        subtitle: `Graph entity`,
        badge: g.type.toUpperCase(),
        Icon: Network,
        onSelect: () => navigate(g.href),
      });
    }

    for (const r of results.references) {
      rows.push({
        key: `ref-${r.id}`,
        section: "References",
        title: r.title,
        subtitle: `Year: ${r.year}`,
        badge: "REF",
        Icon: BookOpen,
        onSelect: () => navigate(r.href),
      });
    }

    for (const a of results.apiEndpoints) {
      rows.push({
        key: `api-${a.id}`,
        section: "Saved API Endpoints",
        title: a.name,
        subtitle: a.url,
        badge: a.method.toUpperCase(),
        Icon: Webhook,
        onSelect: () => navigate(a.href),
      });
    }

    return rows;
  }, [navigate, results]);

  const allRows = useMemo(
    () => [...quickActions, ...workspaceRows],
    [quickActions, workspaceRows]
  );

  const clampedIndex =
    allRows.length === 0 ? 0 : Math.min(activeIndex, allRows.length - 1);

  useEffect(() => {
    const el = itemRefs.current[clampedIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [clampedIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (allRows.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % allRows.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + allRows.length) % allRows.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      allRows[clampedIndex]?.onSelect();
    }
  };

  const sections = useMemo(() => {
    const grouped: Array<{ title: string; items: Array<{ row: PaletteRow; index: number }> }> = [];
    const map = new Map<string, Array<{ row: PaletteRow; index: number }>>();

    allRows.forEach((row, index) => {
      const existing = map.get(row.section);
      if (existing) {
        existing.push({ row, index });
      } else {
        const list = [{ row, index }];
        map.set(row.section, list);
        grouped.push({ title: row.section, items: list });
      }
    });

    return grouped;
  }, [allRows]);

  return (
    <NeoModal
      open={open}
      onClose={onClose}
      title="Command Palette"
      subtitle={`${workspaceCode} · SEARCH & QUICK ACTIONS`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-3" onKeyDown={handleKeyDown}>
        <div className="relative">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={2}
          />
          <NeoInput
            data-autofocus
            value={query}
            onChange={(e) => {
              const next = e.target.value;
              latestQueryRef.current = next.trim();
              setQuery(next);
              setResults(EMPTY_RESULTS);
              setActiveIndex(0);
              setLoading(next.trim().length > 0);
            }}
            placeholder="Search tasks, notes, graph nodes, references, API endpoints, or commands..."
            className="pl-9 pr-16"
            aria-label="Command palette search"
          />
          <span className="font-mono text-[10px] text-ink-muted uppercase tracking-wider absolute right-3 top-1/2 -translate-y-1/2">
            {loading ? "Searching…" : "↑↓ ↵ ESC"}
          </span>
        </div>

        <div className="max-h-[55vh] overflow-y-auto space-y-4 pr-1">
          {sections.length === 0 ? (
            <div className="neo-inset p-6 text-center font-mono text-xs text-ink-muted">
              {loading
                ? "Searching workspace…"
                : "No matching commands or workspace items found."}
            </div>
          ) : (
            <>
              {sections.map((section) => (
                <div key={section.title} className="space-y-1.5">
                  <div className="px-1 font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                    {section.title}
                  </div>
                  <div className="space-y-1">
                    {section.items.map(({ row, index }) => {
                      const isActive = index === clampedIndex;
                      const Icon = row.Icon;
                      return (
                        <button
                          key={row.key}
                          ref={(el) => {
                            itemRefs.current[index] = el;
                          }}
                          type="button"
                          onClick={row.onSelect}
                          onMouseEnter={() => setActiveIndex(index)}
                          className={cn(
                            "w-full px-3 py-2 rounded-[8px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer",
                            isActive
                              ? "neo-pressed text-ink"
                              : "hover:bg-inset/60 text-ink"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className="w-4 h-4 text-ink-muted shrink-0"
                              strokeWidth={2}
                            />
                            <div className="min-w-0">
                              <div className="font-sans text-sm font-medium text-ink truncate">
                                {row.title}
                              </div>
                              {row.subtitle && (
                                <div className="font-mono text-[11px] text-ink-muted truncate">
                                  {row.subtitle}
                                </div>
                              )}
                            </div>
                          </div>
                          <NeoBadge variant="inset" className="shrink-0">
                            {row.badge}
                          </NeoBadge>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="px-2 py-1.5 font-mono text-[11px] text-ink-muted text-center">
                  Searching workspace…
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </NeoModal>
  );
}

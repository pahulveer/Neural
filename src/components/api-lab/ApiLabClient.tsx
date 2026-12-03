"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import hljs from "highlight.js/lib/core";
import jsonLang from "highlight.js/lib/languages/json";
import {
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  Loader2,
  Play,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { createTask } from "@/app/actions/tasks";
import {
  createApiEndpoint,
  deleteApiEndpoint,
  updateApiEndpoint,
  type ApiEndpointRecord,
  type ApiHeaderRow,
  type ApiMethod,
} from "@/app/actions/api-lab";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput, NeoTextarea } from "@/components/ui/NeoInput";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import { cn } from "@/lib/utils";

hljs.registerLanguage("json", jsonLang);

export interface ApiLabGraphNodeOption {
  id: string;
  label: string;
  type: string;
}

interface ApiLabClientProps {
  workspaceId: string;
  initialEndpoints: ApiEndpointRecord[];
  graphNodes: ApiLabGraphNodeOption[];
  initialSelectedId?: string;
  canEdit: boolean;
}

interface ExecuteResponseState {
  ok: boolean;
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  headers: Record<string, string>;
  body: string;
  isJson: boolean;
  truncated: boolean;
  error?: string;
}

interface ApiAiAnalysis {
  summary: string;
  diagnosis: string;
  suggestedBugTask?: {
    title: string;
    description: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
  } | null;
}

const METHODS: ApiMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

const METHOD_BADGE_CLASSES: Record<ApiMethod, string> = {
  GET: "bg-[#E4EDE7] text-[#224B36] border-[#2E5E45] dark:bg-[#1B2921] dark:text-[#98CFB0] dark:border-[#3D7A5B]",
  POST: "bg-[#E6ECF2] text-[#2B4C6F] border-[#3B5E85] dark:bg-[#1E2630] dark:text-[#9FC0E3] dark:border-[#537AA6]",
  PUT: "bg-[#F3EBDC] text-[#7A5218] border-[#8F6424] dark:bg-[#2C251B] dark:text-[#E2BC7D] dark:border-[#A87A35]",
  PATCH:
    "bg-[#EDE6F2] text-[#5B3E6E] border-[#6E4D85] dark:bg-[#261E2E] dark:text-[#C8AEE0] dark:border-[#8562A3]",
  DELETE:
    "bg-[#F3E2E0] text-[#7D2B24] border-[#94372E] dark:bg-[#2E1C1A] dark:text-[#E59C95] dark:border-[#A6443B]",
};

function parseHeadersJson(raw: string): ApiHeaderRow[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => ({
        key: typeof item?.key === "string" ? item.key : "",
        value: typeof item?.value === "string" ? item.value : "",
        enabled: typeof item?.enabled === "boolean" ? item.enabled : true,
      }));
    }
  } catch {
    // fallback
  }
  return [];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function getStatusBadgeClass(status: number): string {
  if (status >= 200 && status < 300) {
    return "bg-[#E4EDE7] text-[#224B36] border-[#2E5E45] dark:bg-[#1B2921] dark:text-[#98CFB0] dark:border-[#3D7A5B]";
  }
  if (status >= 300 && status < 500) {
    return "bg-[#F3EBDC] text-[#7A5218] border-[#8F6424] dark:bg-[#2C251B] dark:text-[#E2BC7D] dark:border-[#A87A35]";
  }
  return "bg-[#F3E2E0] text-[#7D2B24] border-[#94372E] dark:bg-[#2E1C1A] dark:text-[#E59C95] dark:border-[#A6443B]";
}

export function ApiLabClient({
  workspaceId,
  initialEndpoints,
  graphNodes,
  initialSelectedId,
  canEdit,
}: ApiLabClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [endpoints, setEndpoints] = useState<ApiEndpointRecord[]>(initialEndpoints);
  const [sidebarFilter, setSidebarFilter] = useState("");

  const startingEndpoint =
    (initialSelectedId &&
      initialEndpoints.find((ep) => ep.id === initialSelectedId)) ||
    initialEndpoints[0] ||
    null;

  const [selectedId, setSelectedId] = useState<string | null>(
    startingEndpoint?.id ?? null
  );
  const [name, setName] = useState(
    startingEndpoint?.name ?? "New API Request"
  );
  const [method, setMethod] = useState<ApiMethod>(
    startingEndpoint?.method ?? "GET"
  );
  const [url, setUrl] = useState(
    startingEndpoint?.url ?? "https://api.github.com/repos/vercel/next.js"
  );
  const [headers, setHeaders] = useState<ApiHeaderRow[]>(
    startingEndpoint
      ? parseHeadersJson(startingEndpoint.headersJson)
      : [{ key: "Accept", value: "application/json", enabled: true }]
  );
  const [body, setBody] = useState(startingEndpoint?.body ?? "");
  const [linkedNodeId, setLinkedNodeId] = useState<string>(
    startingEndpoint?.linkedNodeId ?? ""
  );

  const [requestTab, setRequestTab] = useState<"headers" | "body">("headers");
  const [responseTab, setResponseTab] = useState<"body" | "headers">("body");
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingTarget, setDeletingTarget] =
    useState<ApiEndpointRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const [response, setResponse] = useState<ExecuteResponseState | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ApiAiAnalysis | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [loggingBug, setLoggingBug] = useState(false);
  const [bugLogged, setBugLogged] = useState(false);

  const resetAnalysis = useCallback(() => {
    setAnalysis(null);
    setAnalysisError(null);
    setAnalysisOpen(false);
    setBugLogged(false);
  }, []);

  const selectEndpoint = useCallback(
    (ep: ApiEndpointRecord) => {
      setSelectedId(ep.id);
      setName(ep.name);
      setMethod(ep.method);
      setUrl(ep.url);
      setHeaders(parseHeadersJson(ep.headersJson));
      setBody(ep.body);
      setLinkedNodeId(ep.linkedNodeId ?? "");
      setResponse(null);
      resetAnalysis();
    },
    [resetAnalysis]
  );

  const startNewRequest = useCallback(() => {
    setSelectedId(null);
    setName("Untitled Request");
    setMethod("GET");
    setUrl("https://");
    setHeaders([{ key: "Accept", value: "application/json", enabled: true }]);
    setBody("");
    setLinkedNodeId("");
    setResponse(null);
    resetAnalysis();
  }, [resetAnalysis]);

  const selectedEndpoint = useMemo(
    () => endpoints.find((ep) => ep.id === selectedId) ?? null,
    [endpoints, selectedId]
  );

  const isDirty = useMemo(() => {
    if (!selectedEndpoint) return true;
    return (
      selectedEndpoint.name !== name ||
      selectedEndpoint.method !== method ||
      selectedEndpoint.url !== url ||
      selectedEndpoint.headersJson !== JSON.stringify(headers) ||
      selectedEndpoint.body !== body ||
      (selectedEndpoint.linkedNodeId ?? "") !== linkedNodeId
    );
  }, [selectedEndpoint, name, method, url, headers, body, linkedNodeId]);

  const filteredEndpoints = useMemo(() => {
    const q = sidebarFilter.trim().toLowerCase();
    if (!q) return endpoints;
    return endpoints.filter(
      (ep) =>
        ep.name.toLowerCase().includes(q) ||
        ep.url.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q)
    );
  }, [endpoints, sidebarFilter]);

  const handleSend = useCallback(async () => {
    if (!canEdit) return;
    const trimmedUrl = url.trim();
    if (
      !trimmedUrl.startsWith("http://") &&
      !trimmedUrl.startsWith("https://")
    ) {
      pushToast({
        title: "Invalid URL",
        detail: "URL must start with http:// or https://",
      });
      return;
    }

    setSending(true);
    resetAnalysis();
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/api-lab/execute`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            method,
            url: trimmedUrl,
            headers,
            body,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok && data?.error && data?.status === undefined) {
        setResponse({
          ok: false,
          status: res.status,
          statusText: "Proxy Error",
          durationMs: data.durationMs ?? 0,
          sizeBytes: 0,
          headers: {},
          body: "",
          isJson: false,
          truncated: false,
          error: data.error,
        });
      } else {
        setResponse(data as ExecuteResponseState);
      }
    } catch (err) {
      setResponse({
        ok: false,
        status: 0,
        statusText: "Network Error",
        durationMs: 0,
        sizeBytes: 0,
        headers: {},
        body: "",
        isJson: false,
        truncated: false,
        error: err instanceof Error ? err.message : "Failed to execute request",
      });
    } finally {
      setSending(false);
    }
  }, [body, canEdit, headers, method, pushToast, resetAnalysis, url, workspaceId]);

  const handleAnalyzeResponse = async () => {
    if (!response || analyzing) return;
    setAnalysisOpen(true);
    setAnalyzing(true);
    setAnalysisError(null);
    setBugLogged(false);

    try {
      const payloadBody = (
        response.error ? response.error : response.body
      ).slice(0, 12000);
      const res = await fetch(`/api/workspaces/${workspaceId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "analyze_api_response",
          method,
          url: url.trim(),
          status: response.status,
          durationMs: response.durationMs,
          responseBody: payloadBody,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        analysis?: ApiAiAnalysis;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.analysis) {
        setAnalysisError(data.error ?? "Unable to analyze response.");
        return;
      }

      setAnalysis(data.analysis);
    } catch {
      setAnalysisError("Network error while analyzing response.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLogBugToBoard = async () => {
    if (!canEdit || !analysis?.suggestedBugTask || loggingBug || bugLogged) {
      return;
    }
    const bug = analysis.suggestedBugTask;
    setLoggingBug(true);
    const res = await createTask({
      workspaceId,
      title: bug.title.slice(0, 160),
      description: bug.description.slice(0, 2000),
      type: "bug",
      priority: bug.priority.toLowerCase() as "high" | "medium" | "low",
      status: "backlog",
    });
    setLoggingBug(false);

    if (!res.ok) {
      pushToast({
        title: "Could not log bug",
        detail: res.error,
        kind: "info",
      });
      return;
    }

    setBugLogged(true);
    pushToast({
      title: "Bug logged to board",
      detail: bug.title,
      kind: "success",
    });
    router.refresh();
  };

  const handleSave = useCallback(async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      if (selectedId) {
        const res = await updateApiEndpoint(workspaceId, {
          id: selectedId,
          name: name.trim() || "Untitled Request",
          method,
          url: url.trim(),
          headers,
          body,
          linkedNodeId: linkedNodeId || null,
        });
        if (res.ok && res.endpoint) {
          setEndpoints((prev) =>
            prev.map((ep) => (ep.id === res.endpoint!.id ? res.endpoint! : ep))
          );
          pushToast({
            title: "Endpoint saved",
            detail: `${method} ${name.trim() || "Untitled Request"}`,
            kind: "success",
          });
        } else {
          pushToast({
            title: "Save failed",
            detail: !res.ok ? res.error : "Unable to update endpoint",
          });
        }
      } else {
        const res = await createApiEndpoint(workspaceId, {
          name: name.trim() || "Untitled Request",
          method,
          url: url.trim(),
          headers,
          body,
          linkedNodeId: linkedNodeId || null,
        });
        if (res.ok && res.endpoint) {
          setEndpoints((prev) => [res.endpoint!, ...prev]);
          setSelectedId(res.endpoint.id);
          setResponse(null);
          pushToast({
            title: "Endpoint created",
            detail: `${method} ${res.endpoint.name}`,
            kind: "success",
          });
        } else {
          pushToast({
            title: "Save failed",
            detail: !res.ok ? res.error : "Unable to create endpoint",
          });
        }
      }
    } finally {
      setSaving(false);
    }
  }, [
    body,
    canEdit,
    headers,
    linkedNodeId,
    method,
    name,
    pushToast,
    selectedId,
    url,
    workspaceId,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        if (!canEdit) return;
        e.preventDefault();
        void handleSend();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit, handleSend]);

  const handleDeleteConfirm = async () => {
    if (!deletingTarget || !canEdit) return;
    setDeleting(true);
    try {
      const res = await deleteApiEndpoint(workspaceId, {
        id: deletingTarget.id,
      });
      if (res.ok) {
        const remaining = endpoints.filter((ep) => ep.id !== deletingTarget.id);
        setEndpoints(remaining);
        if (selectedId === deletingTarget.id) {
          if (remaining[0]) {
            selectEndpoint(remaining[0]);
          } else {
            startNewRequest();
          }
        }
        pushToast({
          title: "Endpoint deleted",
          detail: deletingTarget.name,
          kind: "success",
        });
        setDeletingTarget(null);
      } else {
        pushToast({
          title: "Delete failed",
          detail: res.error,
        });
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleFormatJson = () => {
    try {
      const parsed = JSON.parse(body);
      setBody(JSON.stringify(parsed, null, 2));
    } catch {
      pushToast({
        title: "Invalid JSON",
        detail: "Request body could not be parsed as JSON.",
      });
    }
  };

  const formattedResponse = useMemo(() => {
    if (!response) return { text: "", highlightedHtml: null as string | null };
    if (response.isJson && !response.truncated) {
      try {
        const pretty = JSON.stringify(JSON.parse(response.body), null, 2);
        const highlightedHtml = hljs.highlight(pretty, {
          language: "json",
        }).value;
        return { text: pretty, highlightedHtml };
      } catch {
        return { text: response.body, highlightedHtml: null };
      }
    }
    return { text: response.body, highlightedHtml: null };
  }, [response]);

  const handleCopyResponse = async () => {
    if (!formattedResponse.text) return;
    try {
      await navigator.clipboard.writeText(formattedResponse.text);
      setCopiedResponse(true);
      window.setTimeout(() => setCopiedResponse(false), 1800);
    } catch {
      pushToast({ title: "Copy failed", detail: "Clipboard access denied." });
    }
  };

  return (
    <div className="neo-page-transition flex flex-col lg:flex-row gap-4 items-start">
      {/* Left Sidebar (~260px): Saved Endpoints */}
      <NeoCard className="w-full lg:w-[260px] shrink-0 p-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Saved Endpoints
            </div>
            <div className="font-display text-sm font-bold text-ink">
              API Lab ({endpoints.length})
            </div>
          </div>
          {canEdit && (
            <NeoButton
              variant="primary"
              size="sm"
              onClick={startNewRequest}
              title="New Request"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>New</span>
            </NeoButton>
          )}
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={2}
          />
          <NeoInput
            value={sidebarFilter}
            onChange={(e) => setSidebarFilter(e.target.value)}
            placeholder="Filter endpoints..."
            className="pl-8 py-1.5 text-xs"
            aria-label="Filter saved endpoints"
          />
        </div>

        <div className="space-y-1.5 max-h-[480px] overflow-y-auto pr-0.5">
          {filteredEndpoints.length === 0 ? (
            <div className="neo-inset p-4 text-center font-mono text-[11px] text-ink-muted">
              {endpoints.length === 0
                ? "No saved endpoints yet."
                : "No endpoints match your filter."}
            </div>
          ) : (
            filteredEndpoints.map((ep) => {
              const active = ep.id === selectedId;
              return (
                <div
                  key={ep.id}
                  className={cn(
                    "group rounded-[8px] px-2.5 py-2 flex items-center justify-between gap-2 transition-colors",
                    active
                      ? "neo-pressed"
                      : "hover:bg-inset/60 border border-transparent"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => selectEndpoint(ep)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] border shrink-0",
                          METHOD_BADGE_CLASSES[ep.method]
                        )}
                      >
                        {ep.method}
                      </span>
                      <span className="font-sans text-xs font-semibold text-ink truncate">
                        {ep.name}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-ink-muted truncate mt-1">
                      {ep.url}
                    </div>
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setDeletingTarget(ep)}
                      aria-label={`Delete ${ep.name}`}
                      className="p-1.5 rounded-[6px] text-ink-muted hover:text-ink hover:bg-inset opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </NeoCard>

      {/* Main Request & Response Workspace */}
      <div className="flex-1 min-w-0 w-full space-y-4">
        {/* Request Builder Card */}
        <NeoCard className="p-4 space-y-4">
          {/* Endpoint Name + Graph Link */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                Endpoint Name
              </label>
              <NeoInput
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit}
                placeholder="e.g., Get GitHub Repo"
                className="font-semibold"
              />
            </div>
            <div className="w-full sm:w-64">
              <label className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                <Link2 className="w-3 h-3" strokeWidth={2} />
                <span>Linked Graph Node</span>
              </label>
              <select
                value={linkedNodeId}
                onChange={(e) => setLinkedNodeId(e.target.value)}
                disabled={!canEdit}
                className="neo-inset w-full px-3 py-2 text-xs text-ink font-sans outline-none cursor-pointer disabled:opacity-60"
              >
                <option value="">None (Unlinked)</option>
                {graphNodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    [{node.type.toUpperCase()}] {node.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Top Request Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as ApiMethod)}
              aria-label="HTTP Method"
              className={cn(
                "neo-raised px-3 py-2 font-mono text-xs font-bold rounded-[8px] cursor-pointer outline-none shrink-0",
                METHOD_BADGE_CLASSES[method]
              )}
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <NeoInput
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://api.example.com/v1/resource"
              className="font-mono text-xs flex-1"
              aria-label="Request URL"
            />

            <div className="flex items-center gap-2 shrink-0">
              <NeoButton
                variant="primary"
                size="md"
                onClick={() => void handleSend()}
                disabled={!canEdit || sending}
                title={
                  canEdit
                    ? "Send Request (⌘Enter)"
                    : "Reviewers cannot execute proxy requests"
                }
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                ) : (
                  <Play className="w-4 h-4" strokeWidth={2} />
                )}
                <span>{sending ? "Sending…" : "Send"}</span>
              </NeoButton>

              {!canEdit && (
                <NeoBadge
                  variant="inset"
                  title="Reviewers have read-only access in API Lab"
                >
                  Read-only
                </NeoBadge>
              )}

              <NeoButton
                variant="secondary"
                size="md"
                onClick={() => void handleSave()}
                disabled={!canEdit || saving}
                title={
                  canEdit
                    ? "Save Endpoint"
                    : "Reviewers cannot save endpoints"
                }
              >
                <Save className="w-4 h-4" strokeWidth={2} />
                <span>{saving ? "Saving…" : "Save"}</span>
                {isDirty && canEdit && (
                  <span
                    className="w-2 h-2 rounded-full bg-ink inline-block"
                    aria-label="Unsaved changes"
                  />
                )}
              </NeoButton>
            </div>
          </div>

          {/* Request Tabs: Headers | Body */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRequestTab("headers")}
                  className={cn(
                    "px-3 py-1 rounded-[8px] font-mono text-xs font-semibold cursor-pointer transition-colors",
                    requestTab === "headers"
                      ? "neo-pressed text-ink"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  Headers ({headers.filter((h) => h.enabled && h.key.trim()).length})
                </button>
                <button
                  type="button"
                  onClick={() => setRequestTab("body")}
                  className={cn(
                    "px-3 py-1 rounded-[8px] font-mono text-xs font-semibold cursor-pointer transition-colors",
                    requestTab === "body"
                      ? "neo-pressed text-ink"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  Body
                </button>
              </div>

              {requestTab === "body" && (
                <NeoButton
                  variant="ghost"
                  size="sm"
                  onClick={handleFormatJson}
                >
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Format JSON</span>
                </NeoButton>
              )}
            </div>

            {requestTab === "headers" ? (
              <div className="space-y-2">
                {headers.map((row, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                  >
                    <input
                      type="checkbox"
                      checked={row.enabled}
                      onChange={(e) =>
                        setHeaders((prev) =>
                          prev.map((h, i) =>
                            i === idx ? { ...h, enabled: e.target.checked } : h
                          )
                        )
                      }
                      aria-label={`Enable header row ${idx + 1}`}
                      className="w-4 h-4 accent-ink cursor-pointer shrink-0"
                    />
                    <NeoInput
                      value={row.key}
                      onChange={(e) =>
                        setHeaders((prev) =>
                          prev.map((h, i) =>
                            i === idx ? { ...h, key: e.target.value } : h
                          )
                        )
                      }
                      placeholder="Header name (e.g. Authorization)"
                      className="font-mono text-xs"
                    />
                    <NeoInput
                      value={row.value}
                      onChange={(e) =>
                        setHeaders((prev) =>
                          prev.map((h, i) =>
                            i === idx ? { ...h, value: e.target.value } : h
                          )
                        )
                      }
                      placeholder="Value"
                      className="font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setHeaders((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove header row ${idx + 1}`}
                      className="p-2 rounded-[8px] text-ink-muted hover:text-ink hover:bg-inset cursor-pointer shrink-0 self-end sm:self-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  </div>
                ))}

                <NeoButton
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setHeaders((prev) => [
                      ...prev,
                      { key: "", value: "", enabled: true },
                    ])
                  }
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Add Header</span>
                </NeoButton>
              </div>
            ) : (
              <div>
                <NeoTextarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={8}
                  placeholder={
                    method === "GET"
                      ? "GET requests do not send a body."
                      : '{\n  "query": "sparse circuits"\n}'
                  }
                  className="font-mono text-xs leading-relaxed"
                />
              </div>
            )}
          </div>
        </NeoCard>

        {/* Response Pane */}
        <NeoCard className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                Response
              </span>
              {response && (
                <>
                  <NeoBadge
                    className={cn(
                      "border",
                      getStatusBadgeClass(response.status)
                    )}
                  >
                    {response.status > 0
                      ? `${response.status} ${response.statusText}`
                      : response.statusText}
                  </NeoBadge>
                  <NeoBadge variant="inset">
                    {response.durationMs} ms
                  </NeoBadge>
                  <NeoBadge variant="inset">
                    {formatBytes(response.sizeBytes)}
                  </NeoBadge>
                  {response.truncated && (
                    <NeoBadge variant="pressed">Truncated (512 KB)</NeoBadge>
                  )}
                </>
              )}
            </div>

            {response && (
              <div className="flex flex-wrap items-center gap-2">
                {!response.error && (
                  <>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setResponseTab("body")}
                        className={cn(
                          "px-2.5 py-1 rounded-[8px] font-mono text-xs font-semibold cursor-pointer",
                          responseTab === "body"
                            ? "neo-pressed text-ink"
                            : "text-ink-muted hover:text-ink"
                        )}
                      >
                        Body
                      </button>
                      <button
                        type="button"
                        onClick={() => setResponseTab("headers")}
                        className={cn(
                          "px-2.5 py-1 rounded-[8px] font-mono text-xs font-semibold cursor-pointer",
                          responseTab === "headers"
                            ? "neo-pressed text-ink"
                            : "text-ink-muted hover:text-ink"
                        )}
                      >
                        Headers ({Object.keys(response.headers).length})
                      </button>
                    </div>

                    <NeoButton
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopyResponse()}
                    >
                      {copiedResponse ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                      ) : (
                        <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                      )}
                      <span>{copiedResponse ? "Copied" : "Copy Response"}</span>
                    </NeoButton>
                  </>
                )}

                <NeoButton
                  variant="secondary"
                  size="sm"
                  loading={analyzing}
                  disabled={analyzing}
                  onClick={() => void handleAnalyzeResponse()}
                  title="Analyze API response with Gemini"
                >
                  {!analyzing && <span aria-hidden="true">✦</span>}
                  <span>Analyze</span>
                </NeoButton>
              </div>
            )}
          </div>

          {response && (analysisOpen || analyzing || analysis || analysisError) && (
            <div className="neo-inset p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>AI Insight</span>
                  </span>
                  <NeoBadge
                    variant="raised"
                    className="text-[10px] px-2 py-0.5 normal-case"
                  >
                    Powered by Gemini
                  </NeoBadge>
                </div>
                <button
                  type="button"
                  onClick={() => setAnalysisOpen((prev) => !prev)}
                  aria-label={analysisOpen ? "Collapse AI insight" : "Expand AI insight"}
                  className="p-1.5 rounded-[6px] text-ink-muted hover:text-ink hover:bg-surface/70 cursor-pointer"
                >
                  {analysisOpen ? (
                    <ChevronUp className="w-4 h-4" strokeWidth={2} />
                  ) : (
                    <ChevronDown className="w-4 h-4" strokeWidth={2} />
                  )}
                </button>
              </div>

              {analysisOpen && (
                <div className="space-y-3 pt-2 border-t border-hairline">
                  {analyzing && (
                    <div className="flex items-center gap-2.5 text-xs font-mono text-ink-muted">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-ink" strokeWidth={2} />
                      <span>Diagnosing status, headers, and response body…</span>
                    </div>
                  )}

                  {!analyzing && analysisError && (
                    <p
                      role="alert"
                      className="font-mono text-xs text-[#B42318] dark:text-[#F4A19D]"
                    >
                      {analysisError}
                    </p>
                  )}

                  {!analyzing && analysis && (
                    <>
                      <div className="space-y-1">
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                          Summary
                        </div>
                        <p className="text-xs text-ink leading-relaxed">
                          {analysis.summary}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                          Diagnosis
                        </div>
                        <p className="text-xs text-ink leading-relaxed">
                          {analysis.diagnosis}
                        </p>
                      </div>

                      {analysis.suggestedBugTask && (
                        <div className="neo-raised p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <NeoBadge className="px-2 py-0.5 text-[10px] gap-1 bg-[#F4E6E4] text-[#7D2B24] border-[#96423A] dark:bg-[#2C1D1B] dark:text-[#E59E96] dark:border-[#9E4A42]">
                                <Bug className="w-3 h-3 shrink-0" strokeWidth={2} />
                                <span>BUG</span>
                              </NeoBadge>
                              <NeoBadge
                                variant={
                                  analysis.suggestedBugTask.priority === "HIGH"
                                    ? "ink"
                                    : analysis.suggestedBugTask.priority === "MEDIUM"
                                      ? "raised"
                                      : "inset"
                                }
                                className="px-2 py-0.5 text-[10px]"
                              >
                                {analysis.suggestedBugTask.priority}
                              </NeoBadge>
                            </div>

                            {canEdit && (
                              <NeoButton
                                type="button"
                                size="sm"
                                variant={bugLogged ? "secondary" : "primary"}
                                loading={loggingBug}
                                disabled={loggingBug || bugLogged}
                                onClick={() => void handleLogBugToBoard()}
                              >
                                {bugLogged ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" strokeWidth={2} />
                                    <span>Logged to Board</span>
                                  </>
                                ) : (
                                  <>
                                    <Bug className="w-3.5 h-3.5" strokeWidth={2} />
                                    <span>Log Bug to Board</span>
                                  </>
                                )}
                              </NeoButton>
                            )}
                          </div>

                          <div>
                            <div className="font-sans text-xs font-bold text-ink">
                              {analysis.suggestedBugTask.title}
                            </div>
                            {analysis.suggestedBugTask.description && (
                              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                                {analysis.suggestedBugTask.description}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {!response ? (
            <div className="neo-inset p-8 text-center font-mono text-xs text-ink-muted">
              Configure a request above and click <strong>Send</strong> (or
              press <code>⌘Enter</code>) to inspect the response.
            </div>
          ) : response.error ? (
            <div className="neo-inset p-4 font-mono text-xs text-[#7D2B24] dark:text-[#E59C95]">
              {response.error}
            </div>
          ) : responseTab === "body" ? (
            <div className="neo-inset p-3 max-h-[420px] overflow-auto">
              {formattedResponse.highlightedHtml ? (
                <pre className="neo-code-pre font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
                  <code
                    className="hljs language-json"
                    dangerouslySetInnerHTML={{
                      __html: formattedResponse.highlightedHtml,
                    }}
                  />
                </pre>
              ) : (
                <pre className="font-mono text-xs leading-relaxed text-ink whitespace-pre-wrap break-words">
                  {formattedResponse.text || "(Empty response body)"}
                </pre>
              )}
            </div>
          ) : (
            <div className="neo-inset p-3 max-h-[420px] overflow-auto">
              <table className="w-full text-left border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-hairline text-ink-muted">
                    <th className="py-1.5 pr-4 font-semibold">Header</th>
                    <th className="py-1.5 font-semibold">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(response.headers).map(([k, v]) => (
                    <tr key={k} className="border-b border-hairline/60">
                      <td className="py-1.5 pr-4 font-semibold text-ink align-top">
                        {k}
                      </td>
                      <td className="py-1.5 text-ink-muted break-all">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </NeoCard>
      </div>

      {/* Delete Confirmation Modal */}
      <NeoModal
        open={deletingTarget !== null}
        onClose={() => setDeletingTarget(null)}
        title="Delete Endpoint"
        subtitle="CONFIRM REMOVAL"
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="font-sans text-sm text-ink">
            Remove saved endpoint{" "}
            <strong className="font-semibold">{deletingTarget?.name}</strong>?
            This cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-2">
            <NeoButton
              variant="secondary"
              size="sm"
              onClick={() => setDeletingTarget(null)}
            >
              Cancel
            </NeoButton>
            <NeoButton
              variant="primary"
              size="sm"
              disabled={deleting}
              onClick={() => void handleDeleteConfirm()}
            >
              {deleting ? "Deleting…" : "Delete"}
            </NeoButton>
          </div>
        </div>
      </NeoModal>
    </div>
  );
}

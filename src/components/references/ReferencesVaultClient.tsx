"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createReference,
  deleteReference,
  updateReference,
} from "@/app/actions/references";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput, NeoTextarea } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";
import {
  formatApaCitation,
  formatIeeeCitation,
  generateBibtex,
} from "@/lib/citations";
import { pluralize } from "@/lib/utils";

export interface ReferenceItem {
  id: string;
  title: string;
  authors: string;
  year: number;
  doi: string;
  sourceUrl: string;
  abstract: string;
  tags: string[];
  bibtex: string;
  createdAt: string;
}

interface ReferencesVaultClientProps {
  workspaceId: string;
  initialReferences: ReferenceItem[];
  canEdit: boolean;
  highlightedRefId?: string | null;
}

interface FormState {
  title: string;
  authors: string;
  year: string;
  doi: string;
  sourceUrl: string;
  abstract: string;
  tagsText: string;
  bibtex: string;
}

const EMPTY_FORM: FormState = {
  title: "",
  authors: "",
  year: String(new Date().getFullYear()),
  doi: "",
  sourceUrl: "",
  abstract: "",
  tagsText: "",
  bibtex: "",
};

export function ReferencesVaultClient({
  workspaceId,
  initialReferences,
  canEdit,
  highlightedRefId = null,
}: ReferencesVaultClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();

  useEffect(() => {
    if (!highlightedRefId) return;
    const el = document.getElementById(`ref-${highlightedRefId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedRefId]);

  const [query, setQuery] = useState("");
  const [expandedAbstracts, setExpandedAbstracts] = useState<Set<string>>(
    new Set()
  );

  // Modal state (shared for create & edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReferenceItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredRefs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialReferences;
    return initialReferences.filter((r) => {
      const hay = [
        r.title,
        r.authors,
        r.doi,
        String(r.year),
        ...r.tags,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [initialReferences, query]);

  const toggleAbstract = (id: string) => {
    setExpandedAbstracts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({
        title: `Copied ${label}`,
        detail: text.slice(0, 64) + (text.length > 64 ? "..." : ""),
        kind: "success",
      });
    } catch {
      pushToast({
        title: "Clipboard unavailable",
        detail: "Please copy manually.",
        kind: "info",
      });
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    setLookupInput("");
    setLookupMessage(null);
    setFormError(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (ref: ReferenceItem) => {
    setEditingId(ref.id);
    setLookupInput("");
    setLookupMessage(null);
    setFormError(null);
    setForm({
      title: ref.title,
      authors: ref.authors,
      year: String(ref.year),
      doi: ref.doi,
      sourceUrl: ref.sourceUrl,
      abstract: ref.abstract,
      tagsText: ref.tags.join(", "),
      bibtex: ref.bibtex,
    });
    setModalOpen(true);
  };

  const handleLookup = async () => {
    if (!lookupInput.trim()) return;
    setLookupLoading(true);
    setLookupMessage(null);

    try {
      const res = await fetch("/api/references/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: lookupInput.trim(), workspaceId }),
      });
      const data = (await res.json()) as {
        error?: string;
        title?: string;
        authors?: string;
        year?: number;
        doi?: string;
        sourceUrl?: string;
        abstract?: string;
        tags?: string[];
        bibtex?: string;
      };

      if (!res.ok) {
        setLookupMessage(
          data.error ?? "Lookup failed — please enter metadata manually below."
        );
        setLookupLoading(false);
        return;
      }

      setForm((prev) => ({
        ...prev,
        title: data.title ?? prev.title,
        authors: data.authors ?? prev.authors,
        year: data.year ? String(data.year) : prev.year,
        doi: data.doi ?? prev.doi,
        sourceUrl: data.sourceUrl ?? prev.sourceUrl,
        abstract: data.abstract ?? prev.abstract,
        tagsText:
          data.tags && data.tags.length > 0
            ? data.tags.join(", ")
            : prev.tagsText,
        bibtex: data.bibtex ?? prev.bibtex,
      }));
      setLookupMessage("Metadata resolved. Review fields and save.");
      pushToast({ title: "Metadata resolved", kind: "success" });
    } catch {
      setLookupMessage(
        "Network unavailable — falling back to manual entry below."
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    const tags = form.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      workspaceId,
      title: form.title,
      authors: form.authors,
      year: Number.parseInt(form.year, 10) || new Date().getFullYear(),
      doi: form.doi,
      sourceUrl: form.sourceUrl,
      abstract: form.abstract,
      tags,
      bibtex: form.bibtex,
    };

    const res = editingId
      ? await updateReference({ ...payload, referenceId: editingId })
      : await createReference(payload);

    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error);
      pushToast({ title: "Save failed", detail: res.error, kind: "info" });
      return;
    }

    setModalOpen(false);
    pushToast({
      title: editingId ? "Reference updated" : "Reference added",
      detail: form.title,
      kind: "success",
    });
    router.refresh();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const res = await deleteReference({
      workspaceId,
      referenceId: deleteTarget.id,
    });
    setDeleting(false);
    if (!res.ok) {
      pushToast({ title: "Delete failed", detail: res.error, kind: "info" });
      return;
    }
    const removedTitle = deleteTarget.title;
    setDeleteTarget(null);
    pushToast({ title: "Reference removed", detail: removedTitle, kind: "success" });
    router.refresh();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Smart Reference Vault
          </h1>
          <p className="font-mono text-[11px] text-ink-muted uppercase tracking-wider mt-0.5">
            {pluralize(initialReferences.length, "source")} · Crossref &amp; arXiv resolver · 1-click citations
          </p>
        </div>
        <NeoBadge variant="inset">
          {filteredRefs.length} / {initialReferences.length} SHOWN
        </NeoBadge>
      </div>

      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={2}
          />
          <NeoInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, author, DOI, or tag..."
            className="pl-9"
          />
        </div>
        {canEdit && (
          <NeoButton onClick={openAddModal} className="shrink-0">
            <Plus className="w-4 h-4" strokeWidth={2} />
            ADD REFERENCE
          </NeoButton>
        )}
      </div>

      {/* Reference Cards */}
      {filteredRefs.length === 0 ? (
        <NeoCard elevation="base">
          <div className="neo-inset py-12 px-4 text-center">
            <p className="font-sans text-sm font-bold text-ink">
              {initialReferences.length === 0
                ? "No references in this workspace yet."
                : "No references match your filter."}
            </p>
            <p className="font-mono text-xs text-ink-muted mt-1">
              {canEdit
                ? "Click + ADD REFERENCE to resolve a DOI, arXiv ID, or enter a source manually."
                : "Try clearing the search query."}
            </p>
          </div>
        </NeoCard>
      ) : (
        <div className="space-y-4">
          {filteredRefs.map((ref) => {
            const isExpanded = expandedAbstracts.has(ref.id);
            const bibtex = generateBibtex(ref);
            const apa = formatApaCitation(ref);
            const ieee = formatIeeeCitation(ref);

            return (
              <div
                key={ref.id}
                id={`ref-${ref.id}`}
                className={
                  highlightedRefId === ref.id
                    ? "rounded-[12px] ring-2 ring-ink"
                    : undefined
                }
              >
                <NeoCard elevation="low" className="transition-shadow">
                <div className="space-y-3">
                  {/* Title & Year Row */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <NeoBadge variant="ink">{ref.year}</NeoBadge>
                        {ref.doi && (
                          <span className="font-mono text-[11px] text-ink-muted">
                            DOI: {ref.doi}
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-[17px] font-bold text-ink leading-snug">
                        {ref.title}
                      </h2>
                      <p className="font-sans text-xs text-ink-muted mt-1">
                        {ref.authors}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ref.sourceUrl && (
                        <a
                          href={ref.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="neo-raised rounded-[8px] p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink hover:bg-inset transition-colors"
                          title="Open source URL"
                          aria-label="Open source URL"
                        >
                          <ExternalLink className="w-4 h-4" strokeWidth={2} />
                        </a>
                      )}
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(ref)}
                            className="neo-raised rounded-[8px] p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink hover:bg-inset transition-colors cursor-pointer"
                            title="Edit reference"
                            aria-label="Edit reference"
                          >
                            <Pencil className="w-4 h-4" strokeWidth={2} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(ref)}
                            className="neo-raised rounded-[8px] p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-[#B42318] hover:bg-inset transition-colors cursor-pointer"
                            title="Delete reference"
                            aria-label="Delete reference"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={2} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Tags */}
                  {ref.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ref.tags.map((tag) => (
                        <NeoBadge key={tag} variant="inset">
                          #{tag}
                        </NeoBadge>
                      ))}
                    </div>
                  )}

                  {/* Collapsible Abstract */}
                  {ref.abstract && (
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleAbstract(ref.id)}
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" strokeWidth={2} />
                            Hide Abstract
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" strokeWidth={2} />
                            Show Abstract
                          </>
                        )}
                      </button>
                      {isExpanded && (
                        <div className="neo-inset mt-2 p-3 text-xs text-ink leading-relaxed font-sans">
                          {ref.abstract}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Citation Actions */}
                  <div className="pt-2 border-t border-hairline flex flex-wrap items-center gap-2">
                    <NeoButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCopy("BibTeX", bibtex)}
                    >
                      <Copy className="w-3 h-3" strokeWidth={2} />
                      Copy BibTeX
                    </NeoButton>
                    <NeoButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCopy("APA", apa)}
                    >
                      <Copy className="w-3 h-3" strokeWidth={2} />
                      Copy APA
                    </NeoButton>
                    <NeoButton
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCopy("IEEE", ieee)}
                    >
                      <Copy className="w-3 h-3" strokeWidth={2} />
                      Copy IEEE
                    </NeoButton>
                  </div>
                </div>
                </NeoCard>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Reference Modal */}
      <NeoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Reference" : "Add Reference"}
        subtitle="DOI · ARXIV · GITHUB · MANUAL ENTRY"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          {/* DOI / arXiv / GitHub Auto-Fetcher */}
          <div className="neo-inset p-3 space-y-2">
            <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Auto-Fill via DOI, arXiv ID, or GitHub URL
            </label>
            <div className="flex items-center gap-2">
              <NeoInput
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="DOI, arXiv ID, or GitHub URL..."
                className="bg-surface"
              />
              <NeoButton
                type="button"
                size="sm"
                onClick={handleLookup}
                loading={lookupLoading}
                className="shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
                Resolve
              </NeoButton>
            </div>
            {lookupMessage && (
              <p className="font-mono text-[11px] text-ink-muted">
                {lookupMessage}
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                Title *
              </label>
              <NeoInput
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Authors *
                </label>
                <NeoInput
                  value={form.authors}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, authors: e.target.value }))
                  }
                  placeholder="Bricken, T., Templeton, A., ..."
                  required
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Year *
                </label>
                <NeoInput
                  type="number"
                  value={form.year}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, year: e.target.value }))
                  }
                  min={1900}
                  max={2100}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  DOI
                </label>
                <NeoInput
                  value={form.doi}
                  onChange={(e) => setForm((f) => ({ ...f, doi: e.target.value }))}
                  placeholder="10.48550/arXiv.2309.08600"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                  Source URL
                </label>
                <NeoInput
                  value={form.sourceUrl}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, sourceUrl: e.target.value }))
                  }
                  placeholder="https://arxiv.org/abs/..."
                />
              </div>
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                Tags (comma-separated)
              </label>
              <NeoInput
                value={form.tagsText}
                onChange={(e) =>
                  setForm((f) => ({ ...f, tagsText: e.target.value }))
                }
                placeholder="SAE, monosemanticity, circuits"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                Abstract
              </label>
              <NeoTextarea
                rows={3}
                value={form.abstract}
                onChange={(e) =>
                  setForm((f) => ({ ...f, abstract: e.target.value }))
                }
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                BibTeX (auto-generated if left blank)
              </label>
              <NeoTextarea
                rows={3}
                className="font-mono text-xs"
                value={form.bibtex}
                onChange={(e) =>
                  setForm((f) => ({ ...f, bibtex: e.target.value }))
                }
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="neo-inset px-3 py-2 font-mono text-xs text-red-700 dark:text-red-300"
              >
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <NeoButton
                type="button"
                variant="secondary"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </NeoButton>
              <NeoButton type="submit" loading={submitting}>
                {editingId ? "Save Changes" : "Save Reference"}
              </NeoButton>
            </div>
          </form>
        </div>
      </NeoModal>

      <NeoModal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Delete Reference"
        subtitle={deleteTarget?.title}
      >
        <div className="space-y-4">
          <p className="text-sm text-ink-muted leading-relaxed">
            This will permanently remove{" "}
            <span className="font-semibold text-ink">{deleteTarget?.title}</span>{" "}
            from the Reference Vault. This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-hairline">
            <NeoButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </NeoButton>
            <NeoButton
              type="button"
              variant="destructive"
              size="sm"
              loading={deleting}
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              Delete Reference
            </NeoButton>
          </div>
        </div>
      </NeoModal>
    </div>
  );
}

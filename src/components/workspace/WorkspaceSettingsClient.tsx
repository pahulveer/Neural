"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Download,
  FileText,
  Printer,
  Save,
  Trash2,
} from "lucide-react";
import {
  deleteWorkspaceAction,
  updateWorkspaceAction,
} from "@/app/actions/workspace";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoInput, NeoTextarea } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { NeoSwitch } from "@/components/ui/NeoSwitch";
import { useToast } from "@/components/ui/NeoToast";
import type { WorkspaceMemberRole } from "@/lib/workspace-auth";

interface WorkspaceSettingsClientProps {
  workspace: {
    id: string;
    name: string;
    code: string;
    description: string;
  };
  memberRole: WorkspaceMemberRole;
}

export function WorkspaceSettingsClient({
  workspace,
  memberRole,
}: WorkspaceSettingsClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const { theme, toggleTheme, calmMode, toggleCalmMode, mounted } =
    useAppPreferences();

  const isLead = memberRole === "LEAD";

  const [name, setName] = useState(workspace.name);
  const [code, setCode] = useState(workspace.code);
  const [description, setDescription] = useState(workspace.description);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLead) return;

    setSaving(true);
    setErrorMsg(null);

    const res = await updateWorkspaceAction({
      workspaceId: workspace.id,
      name,
      code,
      description,
    });

    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    pushToast({
      kind: "success",
      title: "Workspace updated",
      detail: name.trim(),
    });
    router.refresh();
  };

  const handleDeleteWorkspace = async () => {
    if (!isLead || confirmName.trim() !== workspace.name) return;

    setDeleting(true);
    const res = await deleteWorkspaceAction({ workspaceId: workspace.id });
    setDeleting(false);

    if (!res.ok) {
      pushToast({
        kind: "info",
        title: "Delete failed",
        detail: res.error,
      });
      return;
    }

    pushToast({
      kind: "success",
      title: "Workspace deleted",
      detail: workspace.name,
    });
    setDeleteModalOpen(false);
    router.push("/projects");
    router.refresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-ink">
            Export &amp; Settings
          </h1>
          <p className="font-mono text-[11px] text-ink-muted mt-0.5">
            {workspace.code} · Manage workspace metadata, preferences &amp; exports
          </p>
        </div>
        <NeoBadge variant="inset">ROLE: {memberRole}</NeoBadge>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* 1. Workspace Settings */}
        <NeoCard
          title="Workspace Settings"
          subtitle={
            isLead
              ? "Edit project identity & lifecycle"
              : "Read-only — Lead role required to edit"
          }
          headerRight={
            <NeoBadge variant={isLead ? "raised" : "inset"}>
              {isLead ? "LEAD ACCESS" : "LEAD ONLY"}
            </NeoBadge>
          }
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label
                htmlFor="ws-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Workspace Name
              </label>
              <NeoInput
                id="ws-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!isLead || saving}
                placeholder="Sparse Circuits Lab"
                required
                minLength={2}
                maxLength={80}
              />
            </div>

            <div>
              <label
                htmlFor="ws-code"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Lab Code
              </label>
              <NeoInput
                id="ws-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={!isLead || saving}
                placeholder="LAB // SPARSE-01"
                required
                minLength={2}
                maxLength={40}
              />
            </div>

            <div>
              <label
                htmlFor="ws-desc"
                className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5"
              >
                Description
              </label>
              <NeoTextarea
                id="ws-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!isLead || saving}
                placeholder="Research scope, objectives, and methodology..."
                maxLength={300}
              />
            </div>

            {errorMsg && (
              <div className="neo-inset px-3 py-2 font-mono text-xs text-ink">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
              {isLead ? (
                <>
                  <NeoButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setConfirmName("");
                      setDeleteModalOpen(true);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Delete Workspace</span>
                  </NeoButton>

                  <NeoButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={saving}
                  >
                    <Save className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Save Changes</span>
                  </NeoButton>
                </>
              ) : (
                <p className="font-mono text-[11px] text-ink-muted">
                  Contact a workspace LEAD to modify project settings or delete this workspace.
                </p>
              )}
            </div>
          </form>
        </NeoCard>

        <div className="space-y-5">
          {/* 2. Preferences */}
          <NeoCard
            title="Preferences"
            subtitle="Persisted locally in your browser"
            bodyClassName="p-0"
          >
            <div className="divide-y divide-hairline">
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <div>
                  <div className="font-sans text-sm font-bold text-ink">
                    Theme Mode
                  </div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    {mounted
                      ? theme === "dark"
                        ? "Dark Charcoal (Matte Charcoal Tactile)"
                        : "Light Paper (Warm Architectural Paper)"
                      : "Light Paper (Warm Architectural Paper)"}
                  </div>
                </div>
                <NeoSwitch
                  checked={mounted && theme === "dark"}
                  onChange={() => toggleTheme()}
                  label="Toggle Theme Mode"
                />
              </div>

              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <div>
                  <div className="font-sans text-sm font-bold text-ink">
                    Reduced Motion (Calm Mode)
                  </div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    Disables tactile pulses &amp; spring animations
                  </div>
                </div>
                <NeoSwitch
                  checked={mounted && calmMode}
                  onChange={() => toggleCalmMode()}
                  label="Toggle Reduced Motion"
                />
              </div>
            </div>
          </NeoCard>

          {/* 3. One-Click Research Exports */}
          <NeoCard
            title="One-Click Research Exports"
            subtitle="Compile workspace artifacts for sharing or publication"
            bodyClassName="p-0"
          >
            <div className="divide-y divide-hairline">
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="neo-inset w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-ink" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-sans text-sm font-bold text-ink">
                      Project Summary (.md)
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      Overview, milestones, tasks, lab notes &amp; references
                    </div>
                  </div>
                </div>
                <a
                  href={`/api/workspaces/${workspace.id}/export/markdown`}
                  download
                  className="shrink-0"
                >
                  <NeoButton variant="secondary" size="sm">
                    <Download className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Export .MD</span>
                  </NeoButton>
                </a>
              </div>

              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="neo-inset w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4 text-ink" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-sans text-sm font-bold text-ink">
                      Bibliography (.bib)
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      All workspace citations in standard BibTeX format
                    </div>
                  </div>
                </div>
                <a
                  href={`/api/workspaces/${workspace.id}/export/bibtex`}
                  download
                  className="shrink-0"
                >
                  <NeoButton variant="secondary" size="sm">
                    <Download className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Export .BIB</span>
                  </NeoButton>
                </a>
              </div>

              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="neo-inset w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0">
                    <Printer className="w-4 h-4 text-ink" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-sans text-sm font-bold text-ink">
                      Print / Save as PDF Report
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted">
                      Clean monochrome ink layout with KaTeX math support
                    </div>
                  </div>
                </div>
                <Link
                  href={`/w/${workspace.id}/export/print`}
                  className="shrink-0"
                >
                  <NeoButton variant="primary" size="sm">
                    <Printer className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Open Report</span>
                  </NeoButton>
                </Link>
              </div>
            </div>
          </NeoCard>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <NeoModal
        open={deleteModalOpen}
        onClose={() => !deleting && setDeleteModalOpen(false)}
        title="Delete Workspace"
        subtitle="Permanent & irreversible action"
      >
        <div className="space-y-4">
          <div className="neo-inset p-3.5 text-xs text-ink space-y-1.5">
            <p className="font-semibold">
              This will permanently delete <span className="font-mono">{workspace.name}</span> and all its milestones, tasks, lab notes, references, and neural graph data.
            </p>
            <p className="font-mono text-[11px] text-ink-muted">
              Type <span className="text-ink font-semibold">{workspace.name}</span> below to confirm.
            </p>
          </div>

          <NeoInput
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={workspace.name}
            disabled={deleting}
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <NeoButton
              variant="ghost"
              size="sm"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deleting}
            >
              Cancel
            </NeoButton>
            <NeoButton
              variant="primary"
              size="sm"
              loading={deleting}
              disabled={confirmName.trim() !== workspace.name}
              onClick={handleDeleteWorkspace}
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Confirm Delete</span>
            </NeoButton>
          </div>
        </div>
      </NeoModal>
    </div>
  );
}

"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, LogOut, Plus, Users, X } from "lucide-react";
import {
  createWorkspaceAction,
  joinByTokenAction,
  respondToDirectInviteAction,
} from "@/app/actions/workspace";
import { signOut } from "@/lib/auth-client";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoProgress } from "@/components/ui/NeoProgress";
import { NeoSwitch } from "@/components/ui/NeoSwitch";
import { NeoModal } from "@/components/ui/NeoModal";
import {
  NeoInput,
  NeoSelect,
  NeoTextarea,
} from "@/components/ui/NeoInput";

export interface ProjectSummary {
  id: string;
  name: string;
  code: string;
  description: string;
  role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
  memberCount: number;
  completedMilestones: number;
  totalMilestones: number;
}

export interface PendingInviteItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceCode: string;
  invitedByName: string;
  invitedByUsername: string;
  defaultRole: "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}

interface ProjectsHubClientProps {
  user: {
    name: string;
    username: string;
  };
  projects: ProjectSummary[];
  pendingInvites: PendingInviteItem[];
}

export function ProjectsHubClient({
  user,
  projects,
  pendingInvites,
}: ProjectsHubClientProps) {
  const router = useRouter();
  const { theme, toggleTheme, mounted } = useAppPreferences();
  const [isPending, startTransition] = useTransition();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [role, setRole] = useState<
    "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER"
  >("LEAD");
  const [createError, setCreateError] = useState<string | null>(null);

  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    startTransition(async () => {
      const res = await createWorkspaceAction({
        name,
        code,
        description,
        role,
      });
      if (!res.ok) {
        setCreateError(res.error);
        return;
      }
      setCreateOpen(false);
      setName("");
      setCode("");
      setDescription("");
      if (res.workspaceId) {
        router.push(`/w/${res.workspaceId}`);
      } else {
        router.refresh();
      }
    });
  };

  const handleJoinByToken = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    startTransition(async () => {
      const res = await joinByTokenAction({ tokenOrUrl: joinInput });
      if (!res.ok) {
        setJoinError(res.error);
        return;
      }
      setJoinInput("");
      if (res.workspaceId) {
        router.push(`/w/${res.workspaceId}`);
      }
    });
  };

  const handleRespondInvite = (inviteId: string, accept: boolean) => {
    startTransition(async () => {
      const res = await respondToDirectInviteAction({ inviteId, accept });
      if (res.ok && accept && res.workspaceId) {
        router.push(`/w/${res.workspaceId}`);
      } else {
        router.refresh();
      }
    });
  };

  const labelClass =
    "block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1.5";

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <header className="h-14 bg-canvas border-b border-hairline px-4 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="neo-raised w-8 h-8 rounded-[8px] flex items-center justify-center font-sans font-bold text-sm text-ink">
            N
          </div>
          <span className="font-sans font-bold text-sm tracking-tight text-ink">
            NEURAL
          </span>
          <span className="hidden sm:inline font-mono text-[10px] text-ink-muted uppercase tracking-widest">
            {"// WORKSPACE HUB"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline font-mono text-xs text-ink-muted">
            @{user.username}
          </span>

          <NeoSwitch
            checked={mounted && theme === "dark"}
            onChange={() => toggleTheme()}
            title="Toggle color theme"
          />

          <NeoButton variant="secondary" size="sm" onClick={handleSignOut}>
            <LogOut className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Sign Out</span>
          </NeoButton>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-4 lg:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-hairline pb-5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
              SIGNED IN AS @{user.username} · {user.name}
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink mt-1">
              Your Research Workspaces
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleJoinByToken} className="flex items-center gap-2">
              <NeoInput
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="Paste invite token or URL..."
                className="w-52 py-1.5 font-mono text-xs"
              />
              <NeoButton
                type="submit"
                variant="secondary"
                size="sm"
                disabled={isPending || !joinInput.trim()}
              >
                Join
              </NeoButton>
            </form>

            <NeoButton
              variant="primary"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>New Project</span>
            </NeoButton>
          </div>
        </div>

        {joinError && (
          <p className="font-mono text-xs text-ink font-semibold" role="alert">
            {joinError}
          </p>
        )}

        {pendingInvites.length > 0 && (
          <NeoCard
            title="Pending Direct Invites"
            subtitle="Direct @username invitations awaiting your response"
            bodyClassName="p-0"
          >
            <ul className="divide-y divide-hairline">
              {pendingInvites.map((inv) => (
                <li
                  key={inv.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-sans text-sm font-bold text-ink">
                        {inv.workspaceName}
                      </span>
                      <NeoBadge variant="inset">{inv.defaultRole}</NeoBadge>
                    </div>
                    <div className="font-mono text-[11px] text-ink-muted mt-0.5">
                      {inv.workspaceCode} · Invited by {inv.invitedByName} (@
                      {inv.invitedByUsername})
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <NeoButton
                      variant="primary"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleRespondInvite(inv.id, true)}
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Accept</span>
                    </NeoButton>
                    <NeoButton
                      variant="secondary"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleRespondInvite(inv.id, false)}
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Decline</span>
                    </NeoButton>
                  </div>
                </li>
              ))}
            </ul>
          </NeoCard>
        )}

        {projects.length === 0 ? (
          <NeoCard title="No Workspaces Yet">
            <div className="py-10 text-center space-y-3">
              <p className="font-sans text-sm font-semibold text-ink">
                Create your first research project or join via an invite link.
              </p>
              <NeoButton
                variant="primary"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Create Project</span>
              </NeoButton>
            </div>
          </NeoCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((proj) => {
              const completedStr = String(proj.completedMilestones).padStart(
                2,
                "0"
              );
              const totalStr = String(proj.totalMilestones).padStart(2, "0");
              const pct =
                proj.totalMilestones > 0
                  ? Math.round(
                      (proj.completedMilestones / proj.totalMilestones) * 100
                    )
                  : 0;

              return (
                <Link
                  key={proj.id}
                  href={`/w/${proj.id}`}
                  className="group block"
                >
                  <NeoCard
                    elevation="low"
                    className="h-full transition-transform duration-100 group-hover:-translate-y-0.5"
                    bodyClassName="p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                          {proj.code}
                        </div>
                        <h2 className="font-display text-xl font-bold tracking-tight text-ink mt-1 flex items-center gap-1.5">
                          <span className="truncate">{proj.name}</span>
                          <ArrowUpRight
                            className="w-4 h-4 text-ink-muted group-hover:text-ink shrink-0"
                            strokeWidth={2}
                          />
                        </h2>
                      </div>
                      <NeoBadge
                        variant={proj.role === "LEAD" ? "ink" : "raised"}
                      >
                        {proj.role}
                      </NeoBadge>
                    </div>

                    <p className="text-[13px] text-ink-muted line-clamp-2 leading-relaxed">
                      {proj.description}
                    </p>

                    <div className="space-y-2 pt-2 border-t border-hairline">
                      <NeoProgress value={pct} className="h-3" />
                      <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted">
                        <span>
                          MILESTONES {completedStr} / {totalStr}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" strokeWidth={2} />
                          {proj.memberCount} MEMBER
                          {proj.memberCount === 1 ? "" : "S"}
                        </span>
                      </div>
                    </div>
                  </NeoCard>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      <NeoModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Research Project"
        subtitle="NEW WORKSPACE"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className={labelClass} htmlFor="cp-name">
              Project Name
            </label>
            <NeoInput
              id="cp-name"
              type="text"
              required
              placeholder="e.g. Diffusion Steering Study"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="cp-code">
                Lab Code
              </label>
              <NeoInput
                id="cp-code"
                type="text"
                required
                placeholder="DIFFUSION-02"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="cp-role">
                Your Role
              </label>
              <NeoSelect
                id="cp-role"
                value={role}
                onChange={(e) =>
                  setRole(
                    e.target.value as
                      | "LEAD"
                      | "DEVELOPER"
                      | "RESEARCHER"
                      | "REVIEWER"
                  )
                }
              >
                <option value="LEAD">LEAD</option>
                <option value="DEVELOPER">DEVELOPER</option>
                <option value="RESEARCHER">RESEARCHER</option>
                <option value="REVIEWER">REVIEWER</option>
              </NeoSelect>
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="cp-desc">
              Description
            </label>
            <NeoTextarea
              id="cp-desc"
              rows={2}
              placeholder="Short research objective..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {createError && (
            <p className="font-mono text-xs text-ink font-semibold" role="alert">
              {createError}
            </p>
          )}

          <div className="pt-2 border-t border-hairline flex items-center justify-end gap-2">
            <NeoButton
              variant="secondary"
              size="sm"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </NeoButton>
            <NeoButton type="submit" variant="primary" size="sm" loading={isPending}>
              Create Project
            </NeoButton>
          </div>
        </form>
      </NeoModal>
    </div>
  );
}

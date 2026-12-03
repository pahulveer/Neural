"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ChevronsUpDown,
  FileText,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  Webhook,
  X,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { useWorkspaceSync } from "@/hooks/useWorkspaceSync";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoAvatar } from "@/components/ui/NeoAvatar";
import { NeoSwitch } from "@/components/ui/NeoSwitch";
import { NeoModal } from "@/components/ui/NeoModal";
import { CommandPaletteModal } from "@/components/layout/CommandPaletteModal";
import { QuickCaptureModal } from "@/components/layout/QuickCaptureModal";
import { AiCopilotModal } from "@/components/layout/AiCopilotModal";
import {
  TeamCollaborationClient,
  type ActiveLinkInviteItem,
  type TeamMemberItem,
} from "@/components/workspace/TeamCollaborationClient";
import { cn } from "@/lib/utils";

interface WorkspaceSummary {
  id: string;
  name: string;
  code: string;
  role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}

interface WorkspaceShellProps {
  workspace: {
    id: string;
    name: string;
    code: string;
  };
  user: {
    id: string;
    name: string;
    username: string;
  };
  memberRole: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
  userWorkspaces: WorkspaceSummary[];
  members: TeamMemberItem[];
  linkInvites: ActiveLinkInviteItem[];
  children: React.ReactNode;
}

export function WorkspaceShell({
  workspace,
  user,
  memberRole,
  userWorkspaces,
  members,
  linkInvites,
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, mounted } = useAppPreferences();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const { activeMembers, lastSyncedAt } = useWorkspaceSync(workspace.id, {
    paused: pendingHref !== null,
  });

  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiCopilotOpen, setAiCopilotOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (pathname !== prevPathname) {
    setPrevPathname(pathname);
    if (pendingHref !== null) {
      setPendingHref(null);
    }
  }

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    setMobileOpen(false);
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      e.button !== 0
    ) {
      return;
    }
    if (href !== pathname) {
      setPendingHref(href);
    }
  };

  const activePath = pendingHref ?? pathname;

  const base = `/w/${workspace.id}`;
  const showQuickCapture =
    !pathname.startsWith(`${base}/team`) &&
    !pathname.startsWith(`${base}/settings`);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const syncLabel = (() => {
    if (!lastSyncedAt) return "Syncing…";
    const diffSec = Math.max(0, Math.floor((nowMs - lastSyncedAt) / 1000));
    if (diffSec < 6) return "Synced";
    if (diffSec < 60) return `Updated ${diffSec}s ago`;
    const mins = Math.floor(diffSec / 60);
    return `Updated ${mins}m ago`;
  })();
  const navItems = [
    { href: base, label: "01 Dashboard", icon: LayoutDashboard, exact: true },
    { href: `${base}/board`, label: "02 Task Board", icon: KanbanSquare, exact: false },
    { href: `${base}/graph`, label: "03 Neural Graph", icon: Network, exact: false },
    { href: `${base}/references`, label: "04 References", icon: BookOpen, exact: false },
    { href: `${base}/notes`, label: "05 Lab Notes", icon: FileText, exact: false },
    { href: `${base}/api-lab`, label: "06 API Lab", icon: Webhook, exact: false },
    { href: `${base}/team`, label: "07 Team", icon: Users, exact: false },
  ];

  const handleSignOut = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  const breadcrumb = workspace.code.replace(/\s*\/\/\s*/g, " > ");

  const sidebarContent = (
    <aside className="w-[230px] h-full bg-surface border-r border-hairline flex flex-col justify-between select-none">
      <div>
        {/* Brand Header */}
        <div className="px-4 pt-5 pb-4 flex items-center justify-between">
          <Link
            href={base}
            prefetch={true}
            onClick={(e) => handleNavClick(e, base)}
            className="flex items-center gap-3"
          >
            <div className="neo-raised w-9 h-9 rounded-[8px] flex items-center justify-center font-sans font-bold text-base text-ink">
              N
            </div>
            <div>
              <span className="font-sans font-bold text-base tracking-tight text-ink block leading-none">
                NEURAL
              </span>
              <span className="font-mono text-[11px] text-ink-muted uppercase tracking-widest mt-0.5 block">
                Research Lab
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-ink hover:bg-inset/70"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="px-3 py-2 space-y-1" aria-label="Workspace navigation">
          <div className="px-2.5 pb-1.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
            Workspace Panels
          </div>

          {navItems.map((item) => {
            const isActive = item.exact
              ? activePath === item.href
              : activePath.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={(e) => handleNavClick(e, item.href)}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2 rounded-[8px] text-[13px] font-medium transition-all duration-100",
                  isActive
                    ? "neo-pressed text-ink font-semibold"
                    : "text-ink-muted hover:text-ink hover:bg-inset/60"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Active Project Card + User Footer (pb-12 clearance) */}
      <div className="px-3 pt-3 pb-12 space-y-3 relative">
        <div className="relative">
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            className="neo-raised w-full p-3 text-left cursor-pointer hover:bg-surface transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
                Active Project
              </span>
              <ChevronsUpDown
                className="w-3.5 h-3.5 text-ink-muted shrink-0"
                strokeWidth={2}
              />
            </div>
            <div className="font-sans text-xs font-bold text-ink truncate mt-1">
              {workspace.name}
            </div>
            <div className="mt-2">
              <NeoBadge variant="inset">{memberRole}</NeoBadge>
            </div>
          </button>

          {switcherOpen && (
            <div className="neo-raised-lg absolute left-0 right-0 bottom-full mb-2 z-40 py-1.5">
              {userWorkspaces.map((ws) => (
                <Link
                  key={ws.id}
                  href={`/w/${ws.id}`}
                  onClick={() => {
                    setSwitcherOpen(false);
                    setMobileOpen(false);
                  }}
                  className={cn(
                    "block px-3 py-1.5 text-xs hover:bg-inset/70 transition-colors",
                    ws.id === workspace.id
                      ? "font-bold text-ink"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  <div className="truncate">{ws.name}</div>
                  <div className="font-mono text-[11px] text-ink-muted">
                    {ws.role}
                  </div>
                </Link>
              ))}
              <div className="border-t border-hairline mt-1 pt-1">
                <Link
                  href="/projects"
                  onClick={() => setSwitcherOpen(false)}
                  className="block px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted hover:text-ink"
                >
                  All Workspaces →
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="px-1 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-sans text-xs font-semibold text-ink truncate">
              @{user.username}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Link
              href={`${base}/settings`}
              prefetch={true}
              onClick={(e) => handleNavClick(e, `${base}/settings`)}
              title="Settings"
              aria-label="Settings"
              className={cn(
                "p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] transition-all duration-100",
                activePath.startsWith(`${base}/settings`)
                  ? "neo-pressed text-ink"
                  : "text-ink-muted hover:text-ink hover:bg-inset/70"
              )}
            >
              <SlidersHorizontal className="w-4 h-4" strokeWidth={2} />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-ink hover:bg-inset/70 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      <div className="no-print hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </div>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/35"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header (56px) */}
        <header className="no-print sticky top-0 z-30 h-14 bg-canvas/95 border-b border-hairline px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 min-w-[36px] min-h-[36px] flex items-center justify-center border border-hairline rounded-[8px] bg-surface text-ink"
            >
              <Menu className="w-4 h-4" strokeWidth={2} />
            </button>

            <div className="font-mono text-xs tracking-wider text-ink font-medium truncate">
              {breadcrumb}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-muted"
              aria-live="polite"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-ink/60" />
              {syncLabel}
            </span>
            {/* Circular NeoAvatar Presence Stack */}
            {activeMembers.length > 0 && (
              <div
                className="hidden sm:flex items-center -space-x-1.5"
                aria-label="Active collaborators"
              >
                {activeMembers.slice(0, 5).map((m) => {
                  const initials = m.name
                    .replace(/^Dr\.\s*/i, "")
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <NeoAvatar
                      key={m.userId}
                      initials={initials}
                      size="sm"
                      online
                      title={`@${m.username} • ${m.role}`}
                    />
                  );
                })}
              </div>
            )}

            {/* Team Trigger */}
            <NeoButton
              variant="secondary"
              size="sm"
              onClick={() => setTeamModalOpen(true)}
            >
              <Users className="w-3.5 h-3.5" strokeWidth={2} />
              <span className="hidden md:inline">Team ({members.length})</span>
            </NeoButton>

            {/* Theme NeoSwitch */}
            <NeoSwitch
              checked={mounted && theme === "dark"}
              onChange={() => toggleTheme()}
              title={
                theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
            />

            {/* Global ⌘K Command Palette Trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Search & Commands (⌘K)"
              className="neo-inset px-2.5 py-1.5 rounded-full flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span className="hidden sm:inline font-mono text-[11px]">
                ⌘K Search...
              </span>
            </button>

            {/* ✦ Ask AI Copilot Trigger */}
            <NeoButton
              variant="secondary"
              size="sm"
              onClick={() => setAiCopilotOpen(true)}
              title="Ask NEURAL AI Copilot"
              aria-label="Ask AI"
              className="rounded-full px-2.5 py-1.5 text-[11px] font-mono normal-case border-ink shadow-[0_1px_0_var(--ink)]"
            >
              <span aria-hidden="true">✦</span>
              <span className="hidden sm:inline">Ask AI</span>
            </NeoButton>

            {/* Primary + QUICK CAPTURE CTA */}
            {showQuickCapture && (
              <NeoButton
                variant="primary"
                size="sm"
                onClick={() => setCaptureOpen(true)}
                title="Quick Capture"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Quick Capture</span>
              </NeoButton>
            )}
          </div>
        </header>

        <div className="no-print sticky top-14 z-20 h-[2px] w-full overflow-hidden pointer-events-none">
          {pendingHref && (
            <div
              role="progressbar"
              aria-label="Loading workspace page"
              className="h-full w-full bg-ink animate-neo-nav-bar"
            />
          )}
        </div>

        <main className="print-main flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Global Command Palette Modal */}
      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        workspaceId={workspace.id}
        workspaceCode={workspace.code}
        onOpenQuickCapture={() => setCaptureOpen(true)}
      />

      {/* Workspace AI Copilot Modal */}
      <AiCopilotModal
        open={aiCopilotOpen}
        onClose={() => setAiCopilotOpen(false)}
        workspaceId={workspace.id}
        workspaceCode={workspace.code}
      />

      {/* Quick Capture Modal */}
      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        workspaceId={workspace.id}
        workspaceCode={workspace.code}
        memberRole={memberRole}
      />

      {/* Team & Collaboration Modal */}
      <NeoModal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title="Team & Collaboration"
        subtitle={`${workspace.code} · ROLE: ${memberRole}`}
        maxWidthClass="max-w-4xl"
      >
        <TeamCollaborationClient
          workspaceId={workspace.id}
          currentUserId={user.id}
          currentUserRole={memberRole}
          members={members}
          linkInvites={linkInvites}
        />
      </NeoModal>
    </div>
  );
}

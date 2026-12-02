"use client";

import React, { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Link2, Search, Trash2, UserPlus } from "lucide-react";
import {
  createLinkInviteAction,
  inviteByUsernameAction,
  removeMemberAction,
  revokeInviteAction,
  updateMemberRoleAction,
} from "@/app/actions/workspace";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoAvatar } from "@/components/ui/NeoAvatar";
import { NeoInput, NeoSelect } from "@/components/ui/NeoInput";
import { useToast } from "@/components/ui/NeoToast";

export interface TeamMemberItem {
  id: string;
  userId: string;
  name: string;
  username: string;
  role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}

export interface ActiveLinkInviteItem {
  id: string;
  token: string;
  defaultRole: "DEVELOPER" | "RESEARCHER" | "REVIEWER";
  allowRoleSelection: boolean;
}

interface SearchUserResult {
  id: string;
  name: string;
  username: string | null;
}

interface TeamCollaborationClientProps {
  workspaceId: string;
  currentUserId: string;
  currentUserRole: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
  members: TeamMemberItem[];
  linkInvites: ActiveLinkInviteItem[];
}

export function TeamCollaborationClient({
  workspaceId,
  currentUserId,
  currentUserRole,
  members,
  linkInvites,
}: TeamCollaborationClientProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const isLead = currentUserRole === "LEAD";
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const [linkRole, setLinkRole] = useState<
    "DEVELOPER" | "RESEARCHER" | "REVIEWER"
  >("RESEARCHER");
  const [allowChoice, setAllowChoice] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUserResult[]>([]);
  const [directRole, setDirectRole] = useState<
    "DEVELOPER" | "RESEARCHER" | "REVIEWER"
  >("RESEARCHER");

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !isLead) {
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/users/search?q=${encodeURIComponent(q)}`
        );
        if (!res.ok) return;
        const data = (await res.json()) as { users: SearchUserResult[] };
        setSearchResults(data.users ?? []);
      } catch {
        // Ignore transient search error
      }
    }, 200);

    return () => window.clearTimeout(timer);
  }, [searchQuery, isLead]);

  const handleCopy = async (token: string) => {
    const url = `${window.location.origin}/join/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(token);
      pushToast({ title: "Invite link copied", detail: `/join/${token}`, kind: "info" });
      setTimeout(() => setCopiedToken(null), 1500);
    } catch {
      pushToast({
        title: "Clipboard unavailable",
        detail: `Copy manually: /join/${token}`,
        kind: "info",
      });
    }
  };

  const handleCreateLink = () => {
    setError(null);
    startTransition(async () => {
      const res = await createLinkInviteAction({
        workspaceId,
        defaultRole: linkRole,
        allowRoleSelection: allowChoice,
      });
      if (!res.ok) setError(res.error);
      else {
        pushToast({ title: "Invite link generated", kind: "success" });
        router.refresh();
      }
    });
  };

  const handleRevoke = (inviteId: string) => {
    setError(null);
    startTransition(async () => {
      const res = await revokeInviteAction({ workspaceId, inviteId });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  };

  const handleInviteUser = (targetUserId: string, username: string | null) => {
    setError(null);
    startTransition(async () => {
      const res = await inviteByUsernameAction({
        workspaceId,
        targetUserId,
        role: directRole,
      });
      if (!res.ok) {
        setError(res.error);
      } else {
        pushToast({
          title: `Invited @${username ?? "user"}`,
          detail: `Role: ${directRole}`,
          kind: "success",
        });
        setSearchQuery("");
        setSearchResults([]);
        router.refresh();
      }
    });
  };

  const handleRoleChange = (
    memberId: string,
    role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER"
  ) => {
    setError(null);
    startTransition(async () => {
      const res = await updateMemberRoleAction({
        workspaceId,
        memberId,
        role,
      });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  };

  const handleRemove = (memberId: string) => {
    setError(null);
    startTransition(async () => {
      const res = await removeMemberAction({ workspaceId, memberId });
      if (!res.ok) setError(res.error);
      else router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="neo-inset px-3.5 py-2 font-mono text-xs text-ink font-semibold">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <NeoCard
          title="Workspace Members"
          subtitle={`${members.length} collaborator${members.length === 1 ? "" : "s"}`}
          className="lg:col-span-7"
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-hairline">
            {members.map((m) => {
              const initials = m.name
                .replace(/^Dr\.\s*/i, "")
                .split(/\s+/)
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              const isSelf = m.userId === currentUserId;

              return (
                <li
                  key={m.id}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <NeoAvatar initials={initials} size="md" />
                    <div className="min-w-0">
                      <div className="font-sans text-sm font-semibold text-ink truncate">
                        {m.name}{" "}
                        {isSelf && (
                          <span className="font-mono text-[10px] font-normal text-ink-muted">
                            (you)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-ink-muted">
                        @{m.username}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isLead ? (
                      <>
                        <NeoSelect
                          aria-label={`Role for ${m.name}`}
                          value={m.role}
                          disabled={isPending}
                          onChange={(e) =>
                            handleRoleChange(
                              m.id,
                              e.target.value as TeamMemberItem["role"]
                            )
                          }
                          className="w-32 py-1 font-mono text-[10px] font-semibold uppercase"
                        >
                          <option value="LEAD">LEAD</option>
                          <option value="DEVELOPER">DEVELOPER</option>
                          <option value="RESEARCHER">RESEARCHER</option>
                          <option value="REVIEWER">REVIEWER</option>
                        </NeoSelect>
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRemove(m.id)}
                            title="Remove member"
                            aria-label="Remove member"
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-[#B42318] hover:bg-inset/70 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={2} />
                          </button>
                        )}
                      </>
                    ) : (
                      <NeoBadge variant={m.role === "LEAD" ? "ink" : "raised"}>
                        {m.role}
                      </NeoBadge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </NeoCard>

        <div className="lg:col-span-5 space-y-4">
          <NeoCard
            title="Invite by @username"
            subtitle={
              isLead
                ? "Direct invitation to collaborator's hub"
                : "Only LEAD members can dispatch invites"
            }
          >
            {isLead ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-2.5"
                      strokeWidth={2}
                    />
                    <NeoInput
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSearchQuery(val);
                        if (!val.trim()) setSearchResults([]);
                      }}
                      placeholder="Search @username..."
                      className="pl-8 py-1.5 text-xs"
                    />
                  </div>
                  <NeoSelect
                    value={directRole}
                    onChange={(e) =>
                      setDirectRole(
                        e.target.value as "DEVELOPER" | "RESEARCHER" | "REVIEWER"
                      )
                    }
                    className="w-32 py-1.5 font-mono text-[10px] font-semibold uppercase"
                  >
                    <option value="RESEARCHER">RESEARCHER</option>
                    <option value="DEVELOPER">DEVELOPER</option>
                    <option value="REVIEWER">REVIEWER</option>
                  </NeoSelect>
                </div>

                {searchResults.length > 0 && (
                  <ul className="neo-base divide-y divide-hairline overflow-hidden">
                    {searchResults.map((u) => (
                      <li
                        key={u.id}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink truncate">
                            {u.name}
                          </div>
                          <div className="font-mono text-[10px] text-ink-muted">
                            @{u.username ?? "user"}
                          </div>
                        </div>
                        <NeoButton
                          variant="primary"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleInviteUser(u.id, u.username)}
                        >
                          <UserPlus className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>Invite</span>
                        </NeoButton>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                Contact a workspace LEAD to invite additional researchers.
              </p>
            )}
          </NeoCard>

          <NeoCard
            title="Shareable Invite Link"
            subtitle="Anyone with this link can join the workspace"
          >
            <div className="space-y-3">
              {isLead && (
                <div className="space-y-2.5 pb-3 border-b border-hairline">
                  <div className="flex items-center justify-between gap-2">
                    <NeoSelect
                      value={linkRole}
                      onChange={(e) =>
                        setLinkRole(
                          e.target.value as
                            | "DEVELOPER"
                            | "RESEARCHER"
                            | "REVIEWER"
                        )
                      }
                      className="py-1.5 font-mono text-[10px] font-semibold uppercase"
                    >
                      <option value="RESEARCHER">Default: RESEARCHER</option>
                      <option value="DEVELOPER">Default: DEVELOPER</option>
                      <option value="REVIEWER">Default: REVIEWER</option>
                    </NeoSelect>

                    <NeoButton
                      variant="primary"
                      size="sm"
                      loading={isPending}
                      onClick={handleCreateLink}
                    >
                      <Link2 className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Generate</span>
                    </NeoButton>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowChoice}
                      onChange={(e) => setAllowChoice(e.target.checked)}
                      className="accent-ink"
                    />
                    <span>Let joiner pick their own role</span>
                  </label>
                </div>
              )}

              {linkInvites.length === 0 ? (
                <p className="font-mono text-xs text-ink-muted">
                  No active link invites.
                </p>
              ) : (
                <ul className="divide-y divide-hairline">
                  {linkInvites.map((inv) => (
                    <li
                      key={inv.id}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] text-ink truncate">
                          /join/{inv.token}
                        </div>
                        <div className="font-mono text-[9px] text-ink-muted uppercase">
                          {inv.allowRoleSelection
                            ? `Role: Pick (default ${inv.defaultRole})`
                            : `Role: ${inv.defaultRole}`}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <NeoButton
                          variant="secondary"
                          size="sm"
                          onClick={() => handleCopy(inv.token)}
                        >
                          {copiedToken === inv.token ? (
                            <Check className="w-3 h-3" strokeWidth={2} />
                          ) : (
                            <Copy className="w-3 h-3" strokeWidth={2} />
                          )}
                          <span>
                            {copiedToken === inv.token ? "Copied" : "Copy"}
                          </span>
                        </NeoButton>

                        {isLead && (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleRevoke(inv.id)}
                            title="Revoke link"
                            aria-label="Revoke link"
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-[#B42318] hover:bg-inset/70 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={2} />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </NeoCard>
        </div>
      </div>
    </div>
  );
}

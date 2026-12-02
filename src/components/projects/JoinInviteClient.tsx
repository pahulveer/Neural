"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { joinByTokenAction } from "@/app/actions/workspace";
import { NeoCard } from "@/components/ui/NeoCard";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoSelect } from "@/components/ui/NeoInput";

interface JoinInviteClientProps {
  token: string;
  workspaceId: string;
  workspaceName: string;
  workspaceCode: string;
  workspaceDescription: string;
  defaultRole: "DEVELOPER" | "RESEARCHER" | "REVIEWER";
  allowRoleSelection: boolean;
  alreadyMember: boolean;
  invitedByName: string;
}

export function JoinInviteClient({
  token,
  workspaceId,
  workspaceName,
  workspaceCode,
  workspaceDescription,
  defaultRole,
  allowRoleSelection,
  alreadyMember,
  invitedByName,
}: JoinInviteClientProps) {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<
    "DEVELOPER" | "RESEARCHER" | "REVIEWER"
  >(defaultRole);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleJoin = () => {
    setError(null);
    startTransition(async () => {
      const res = await joinByTokenAction({
        tokenOrUrl: token,
        chosenRole: allowRoleSelection ? selectedRole : undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(`/w/${workspaceId}`);
      router.refresh();
    });
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/projects"
            className="font-mono text-xs text-ink-muted hover:text-ink"
          >
            ← Back to Workspaces
          </Link>
          <NeoBadge variant="inset">INVITATION</NeoBadge>
        </div>

        <NeoCard elevation="medium" bodyClassName="p-6 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            {workspaceCode} · INVITED BY {invitedByName.toUpperCase()}
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            {workspaceName}
          </h1>
          <p className="text-sm text-ink-muted leading-relaxed">
            {workspaceDescription}
          </p>
        </NeoCard>

        <NeoCard elevation="low" bodyClassName="p-5 space-y-4">
          {alreadyMember ? (
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-ink font-medium">
                You are already a member of this workspace.
              </span>
              <Link href={`/w/${workspaceId}`}>
                <NeoButton variant="primary" size="sm">
                  <span>Open Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
                </NeoButton>
              </Link>
            </div>
          ) : (
            <>
              {allowRoleSelection ? (
                <div>
                  <label
                    htmlFor="join-role"
                    className="block font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted mb-1.5"
                  >
                    Select Your Collaboration Role
                  </label>
                  <NeoSelect
                    id="join-role"
                    value={selectedRole}
                    onChange={(e) =>
                      setSelectedRole(
                        e.target.value as
                          | "DEVELOPER"
                          | "RESEARCHER"
                          | "REVIEWER"
                      )
                    }
                  >
                    <option value="RESEARCHER">RESEARCHER</option>
                    <option value="DEVELOPER">DEVELOPER</option>
                    <option value="REVIEWER">REVIEWER</option>
                  </NeoSelect>
                </div>
              ) : (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-muted font-mono text-xs uppercase">
                    Assigned Role
                  </span>
                  <NeoBadge variant="ink">{defaultRole}</NeoBadge>
                </div>
              )}

              {error && (
                <p className="font-mono text-xs text-ink font-semibold" role="alert">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-hairline">
                <NeoButton
                  variant="primary"
                  loading={isPending}
                  onClick={handleJoin}
                >
                  <span>Join Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
                </NeoButton>
              </div>
            </>
          )}
        </NeoCard>
      </div>
    </div>
  );
}

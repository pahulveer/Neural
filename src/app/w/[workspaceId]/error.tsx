"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Workspace route error:", error);
  }, [error]);

  return (
    <div className="py-10 flex items-center justify-center">
      <NeoCard
        title="Workspace Error"
        subtitle="An unexpected error interrupted this panel"
        headerRight={<NeoBadge variant="pressed">ERROR</NeoBadge>}
        className="max-w-lg w-full"
      >
        <div className="space-y-4">
          <div className="neo-inset p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-ink shrink-0 mt-0.5" strokeWidth={2} />
            <div className="min-w-0 space-y-1">
              <p className="font-sans text-sm font-semibold text-ink">
                Unable to render workspace view
              </p>
              <p className="font-mono text-xs text-ink-muted break-words">
                {error.message || "Please try again or return to your workspaces."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Link href="/projects">
              <NeoButton variant="secondary" size="sm">
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
                <span>All Workspaces</span>
              </NeoButton>
            </Link>
            <NeoButton variant="primary" size="sm" onClick={() => reset()}>
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Retry</span>
            </NeoButton>
          </div>
        </div>
      </NeoCard>
    </div>
  );
}

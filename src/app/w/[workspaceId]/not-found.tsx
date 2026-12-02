import React from "react";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoCard } from "@/components/ui/NeoCard";

export default function WorkspaceNotFound() {
  return (
    <div className="py-12 flex items-center justify-center">
      <NeoCard
        title="Workspace Not Found"
        subtitle="404 · Missing or inaccessible resource"
        headerRight={<NeoBadge variant="inset">404</NeoBadge>}
        className="max-w-md w-full"
      >
        <div className="space-y-4">
          <div className="neo-inset p-4 flex items-start gap-3">
            <Compass className="w-5 h-5 text-ink shrink-0 mt-0.5" strokeWidth={2} />
            <p className="font-sans text-sm text-ink-muted">
              The workspace or panel you requested does not exist or you no longer have access to it.
            </p>
          </div>

          <div className="flex justify-end">
            <Link href="/projects">
              <NeoButton variant="primary" size="sm">
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Return to Workspaces</span>
              </NeoButton>
            </Link>
          </div>
        </div>
      </NeoCard>
    </div>
  );
}

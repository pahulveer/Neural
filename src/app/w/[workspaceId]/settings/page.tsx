import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireWorkspaceMember } from "@/lib/workspace-auth";
import { WorkspaceSettingsClient } from "@/components/workspace/WorkspaceSettingsClient";

async function SettingsPageInner({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  await connection();
  const { workspaceId } = await params;
  const { workspace, member } = await requireWorkspaceMember(workspaceId);

  return (
    <WorkspaceSettingsClient
      workspace={{
        id: workspace.id,
        name: workspace.name,
        code: workspace.code,
        description: workspace.description,
      }}
      memberRole={member.role}
    />
  );
}

export default function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-7 w-48 neo-inset animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="h-80 neo-raised animate-pulse" />
            <div className="h-80 neo-raised animate-pulse" />
          </div>
        </div>
      }
    >
      <SettingsPageInner params={params} />
    </Suspense>
  );
}

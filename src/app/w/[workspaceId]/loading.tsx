import React from "react";
import { NeoCard } from "@/components/ui/NeoCard";

function SkeletonRow({ widthClass = "w-full" }: { widthClass?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className="w-5 h-5 rounded-[6px] neo-inset animate-pulse shrink-0" />
        <div className={`h-3.5 rounded-[4px] neo-inset animate-pulse ${widthClass}`} />
      </div>
      <div className="w-16 h-5 rounded-full neo-inset animate-pulse shrink-0" />
    </div>
  );
}

export default function WorkspaceLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading workspace">
      {/* Header Skeleton */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 w-52 rounded-[6px] neo-inset animate-pulse" />
          <div className="h-3.5 w-72 rounded-[4px] neo-inset animate-pulse" />
        </div>
        <div className="h-6 w-24 rounded-full neo-inset animate-pulse" />
      </div>

      {/* Tactile Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <NeoCard title="Loading Panel" subtitle="Synchronizing workspace state">
          <div className="divide-y divide-hairline">
            <SkeletonRow widthClass="w-3/4" />
            <SkeletonRow widthClass="w-5/6" />
            <SkeletonRow widthClass="w-2/3" />
            <SkeletonRow widthClass="w-4/5" />
          </div>
        </NeoCard>

        <NeoCard title="Loading Activity" subtitle="Fetching records">
          <div className="divide-y divide-hairline">
            <SkeletonRow widthClass="w-4/5" />
            <SkeletonRow widthClass="w-2/3" />
            <SkeletonRow widthClass="w-3/4" />
            <SkeletonRow widthClass="w-1/2" />
          </div>
        </NeoCard>
      </div>
    </div>
  );
}

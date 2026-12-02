"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export interface ActiveMemberPresence {
  userId: string;
  name: string;
  username: string;
  role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}

export function useWorkspaceSync(workspaceId: string) {
  const router = useRouter();
  const [activeMembers, setActiveMembers] = useState<ActiveMemberPresence[]>(
    []
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const lastTimestampRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/sync`, {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          activeMembers: ActiveMemberPresence[];
          latestUpdateTimestamp: string;
        };

        if (cancelled) return;
        setActiveMembers(data.activeMembers ?? []);
        setLastSyncedAt(Date.now());

        if (lastTimestampRef.current === null) {
          lastTimestampRef.current = data.latestUpdateTimestamp;
        } else if (
          data.latestUpdateTimestamp &&
          data.latestUpdateTimestamp !== lastTimestampRef.current
        ) {
          lastTimestampRef.current = data.latestUpdateTimestamp;
          router.refresh();
        }
      } catch {
        // Ignore transient network errors during background sync
      }
    };

    poll();
    const timer = window.setInterval(poll, 4000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        poll();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [workspaceId, router]);

  return { activeMembers, lastSyncedAt };
}

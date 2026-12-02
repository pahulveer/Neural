"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export interface ActiveMemberPresence {
  userId: string;
  name: string;
  username: string;
  role: "LEAD" | "DEVELOPER" | "RESEARCHER" | "REVIEWER";
}

export interface UseWorkspaceSyncOptions {
  paused?: boolean;
}

export function useWorkspaceSync(
  workspaceId: string,
  options: UseWorkspaceSyncOptions = {}
) {
  const { paused = false } = options;
  const router = useRouter();
  const [activeMembers, setActiveMembers] = useState<ActiveMemberPresence[]>(
    []
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const lastTimestampRef = useRef<string | null>(null);
  const pausedRef = useRef(paused);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    let cancelled = false;

    const poll = async () => {
      if (document.visibilityState !== "visible" || pausedRef.current) return;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/sync`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok || cancelled || pausedRef.current) return;
        const data = (await res.json()) as {
          activeMembers: ActiveMemberPresence[];
          latestUpdateTimestamp: string;
        };

        if (cancelled || pausedRef.current) return;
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
        // Ignore transient network errors or aborts during background sync
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    };

    poll();
    const timer = window.setInterval(poll, 4000);
    const onVisibility = () => {
      if (document.visibilityState === "visible" && !pausedRef.current) {
        poll();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      abortRef.current?.abort();
      abortRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [workspaceId, router]);

  return { activeMembers, lastSyncedAt };
}

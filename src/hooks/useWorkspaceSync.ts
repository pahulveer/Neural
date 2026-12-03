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

const BASE_POLL_MS = 10_000;
const MAX_BACKOFF_MS = 60_000;
const SLOW_THRESHOLD_MS = 5_000;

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
    if (paused) return;

    let cancelled = false;
    let timerId: number | null = null;
    let inFlight = false;
    let backoffMultiplier = 1;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNext = () => {
      clearTimer();
      if (
        cancelled ||
        pausedRef.current ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const delay = Math.min(
        BASE_POLL_MS * backoffMultiplier,
        MAX_BACKOFF_MS
      );
      timerId = window.setTimeout(() => {
        void runPoll();
      }, delay);
    };

    const runPoll = async () => {
      if (
        cancelled ||
        pausedRef.current ||
        document.visibilityState !== "visible" ||
        inFlight
      ) {
        return;
      }

      inFlight = true;
      const controller = new AbortController();
      abortRef.current = controller;
      const startedAt = performance.now();
      let hadIssue = false;

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/sync`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          hadIssue = true;
        } else if (!cancelled && !pausedRef.current) {
          const data = (await res.json()) as {
            activeMembers: ActiveMemberPresence[];
            latestUpdateTimestamp: string;
          };

          if (!cancelled && !pausedRef.current) {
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
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          hadIssue = true;
        }
      } finally {
        const elapsed = performance.now() - startedAt;
        if (hadIssue || elapsed > SLOW_THRESHOLD_MS) {
          backoffMultiplier = Math.min(backoffMultiplier * 2, 6);
        } else {
          backoffMultiplier = 1;
        }
        inFlight = false;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        scheduleNext();
      }
    };

    // Wait one full interval before the first poll on mount (SSR just rendered fresh data)
    scheduleNext();

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        clearTimer();
        return;
      }
      if (document.visibilityState === "visible" && !pausedRef.current) {
        clearTimer();
        void runPoll();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearTimer();
      abortRef.current?.abort();
      abortRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [workspaceId, router, paused]);

  return { activeMembers, lastSyncedAt };
}

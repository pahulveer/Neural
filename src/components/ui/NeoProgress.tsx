"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface NeoProgressProps {
  value: number;
  ariaLabel?: string;
  className?: string;
}

export function NeoProgress({
  value,
  ariaLabel = "Progress",
  className,
}: NeoProgressProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn(
        "neo-inset h-4 w-full rounded-full p-0.5 overflow-hidden",
        className
      )}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-ink transition-all duration-300"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface NeoAvatarProps {
  initials: string;
  title?: string;
  size?: "sm" | "md" | "lg";
  online?: boolean;
  className?: string;
}

const sizeClasses = {
  sm: "w-7 h-7 text-[10px]",
  md: "w-8 h-8 text-[11px]",
  lg: "w-9 h-9 text-xs",
};

export function NeoAvatar({
  initials,
  title,
  size = "md",
  online = false,
  className,
}: NeoAvatarProps) {
  return (
    <div
      title={title}
      className={cn(
        "relative rounded-full border-[1.5px] border-ink bg-surface flex items-center justify-center shrink-0",
        "font-mono font-bold text-ink select-none shadow-[0_1px_0_var(--ink)]",
        sizeClasses[size],
        className
      )}
    >
      {initials}
      {online && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-ink border-[1.5px] border-surface"
        />
      )}
    </div>
  );
}

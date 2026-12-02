"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type NeoBadgeVariant = "raised" | "inset" | "pressed" | "ink";

interface NeoBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: NeoBadgeVariant;
}

const variantClasses: Record<NeoBadgeVariant, string> = {
  raised:
    "bg-surface text-ink border border-ink shadow-[0_1px_0_var(--ink)]",
  inset:
    "bg-inset text-ink border border-ink shadow-[inset_0_1px_2px_var(--inset-shadow)]",
  pressed:
    "bg-pressed text-ink border border-ink",
  ink:
    "bg-ink text-surface border border-ink",
};

export function NeoBadge({
  variant = "raised",
  className,
  children,
  ...props
}: NeoBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full",
        "font-mono text-[10px] font-semibold uppercase tracking-wider select-none leading-tight",
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

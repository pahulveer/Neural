"use client";

import React from "react";
import { CheckCircle2, CircleDashed, Clock, Eye } from "lucide-react";
import { cn } from "@/lib/utils";

export type NeoBadgeVariant = "raised" | "inset" | "pressed" | "ink";
export type NeoBadgeStatus = "backlog" | "in_progress" | "review" | "done";

interface NeoBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: NeoBadgeVariant;
  status?: NeoBadgeStatus;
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

const statusConfig: Record<
  NeoBadgeStatus,
  {
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    className: string;
  }
> = {
  backlog: {
    Icon: CircleDashed,
    className:
      "bg-[#EAE4DA] text-[#5C564E] border-[#787167] shadow-[inset_0_1px_2px_var(--inset-shadow)] dark:bg-[#252320] dark:text-[#C5BEB3] dark:border-[#787167]",
  },
  in_progress: {
    Icon: Clock,
    className:
      "bg-[#E6ECF2] text-[#2B4C6F] border-[#3B5E85] shadow-[0_1px_0_#3B5E85] dark:bg-[#1E2630] dark:text-[#9FC0E3] dark:border-[#537AA6]",
  },
  review: {
    Icon: Eye,
    className:
      "bg-[#F3EBDC] text-[#7A5218] border-[#8F6424] shadow-[0_1px_0_#8F6424] dark:bg-[#2C251B] dark:text-[#E2BC7D] dark:border-[#A87A35]",
  },
  done: {
    Icon: CheckCircle2,
    className:
      "bg-[#E4EDE7] text-[#224B36] border-[#2E5E45] shadow-[0_1px_0_#2E5E45] dark:bg-[#1B2921] dark:text-[#98CFB0] dark:border-[#3D7A5B]",
  },
};

export function NeoBadge({
  variant = "raised",
  status,
  className,
  children,
  ...props
}: NeoBadgeProps) {
  const statusMeta = status ? statusConfig[status] : null;
  const StatusIcon = statusMeta?.Icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full",
        "font-mono text-[11px] font-semibold uppercase tracking-wider select-none leading-tight border",
        statusMeta ? statusMeta.className : variantClasses[variant],
        className
      )}
      {...props}
    >
      {StatusIcon && <StatusIcon className="w-3 h-3 shrink-0" strokeWidth={2} />}
      {children}
    </span>
  );
}

"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type NeoButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type NeoButtonSize = "sm" | "md" | "lg";

interface NeoButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: NeoButtonVariant;
  size?: NeoButtonSize;
  loading?: boolean;
}

const variantClasses: Record<NeoButtonVariant, string> = {
  primary:
    "neo-raised rounded-[8px] text-ink hover:bg-surface active:bg-pressed active:translate-y-[1px] active:shadow-[inset_0_2px_5px_var(--pressed-shadow)]",
  secondary:
    "bg-surface text-ink border-[1.5px] border-hairline rounded-[8px] hover:border-ink active:bg-pressed active:translate-y-[1px]",
  ghost:
    "bg-transparent text-ink-muted border-[1.5px] border-transparent rounded-[8px] hover:text-ink hover:bg-inset/70",
  destructive:
    "bg-surface text-[#B42318] border-[1.5px] border-[#B42318] rounded-[8px] shadow-[inset_0_1px_0_var(--highlight),0_2px_0_#B42318,0_3px_6px_var(--shadow-soft)] hover:bg-[#B42318]/5 active:bg-[#B42318]/10 active:translate-y-[1px] active:shadow-[inset_0_2px_5px_var(--pressed-shadow)]",
};

const sizeClasses: Record<NeoButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs gap-1.5",
  md: "px-4 py-2 text-xs gap-2",
  lg: "px-5 py-2.5 text-sm gap-2",
};

export function NeoButton({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  ...props
}: NeoButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-sans font-semibold uppercase tracking-wide",
        "transition-all duration-100 ease-out cursor-pointer select-none",
        "disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none disabled:transform-none",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {loading && (
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" strokeWidth={2} />
      )}
      {children}
    </button>
  );
}

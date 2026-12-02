"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function NeoInput({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "neo-inset w-full px-3 py-2 text-sm text-ink placeholder:text-ink-muted/75",
        "outline-none focus:ring-2 focus:ring-ink/20 transition-shadow",
        "disabled:opacity-60 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  );
}

export function NeoTextarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "neo-inset w-full px-3 py-2 text-sm text-ink placeholder:text-ink-muted/75",
        "outline-none focus:ring-2 focus:ring-ink/20 transition-shadow",
        "disabled:opacity-60 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  );
}

export function NeoSelect({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "neo-inset w-full px-3 py-2 text-sm text-ink",
        "outline-none focus:ring-2 focus:ring-ink/20 transition-shadow",
        "disabled:opacity-60 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

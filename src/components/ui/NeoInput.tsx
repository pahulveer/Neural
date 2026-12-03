"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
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

export function NeoPasswordInput({
  className,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <NeoInput
        type={visible ? "text" : "password"}
        className={cn("pr-10", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-[6px] text-ink-muted hover:text-ink transition-colors cursor-pointer"
      >
        {visible ? (
          <EyeOff className="w-4 h-4" strokeWidth={2} />
        ) : (
          <Eye className="w-4 h-4" strokeWidth={2} />
        )}
      </button>
    </div>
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

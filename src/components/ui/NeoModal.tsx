"use client";

import React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface NeoModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function NeoModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = "max-w-md",
  children,
}: NeoModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/35"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          "neo-raised-lg w-full overflow-hidden flex flex-col max-h-[90vh]",
          maxWidthClass
        )}
      >
        <header className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold tracking-tight text-ink truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="font-mono text-[10px] text-ink-muted uppercase tracking-wider truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-ink-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </header>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

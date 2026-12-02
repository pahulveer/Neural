"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface NeoCardProps {
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  elevation?: "low" | "medium" | "high" | "base";
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

const elevationClasses = {
  base: "neo-base",
  low: "neo-raised",
  medium: "neo-raised-md",
  high: "neo-raised-lg",
};

export function NeoCard({
  title,
  subtitle,
  headerRight,
  elevation = "low",
  className,
  bodyClassName,
  children,
}: NeoCardProps) {
  return (
    <section
      className={cn(
        elevationClasses[elevation],
        "flex flex-col overflow-hidden",
        className
      )}
    >
      {(title || headerRight) && (
        <header className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-ink truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="font-mono text-[11px] text-ink-muted truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </header>
      )}
      <div className={cn("p-5 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}

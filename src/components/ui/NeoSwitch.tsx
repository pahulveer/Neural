"use client";

import React from "react";
import { motion } from "framer-motion";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

interface NeoSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  title?: string;
  className?: string;
}

export function NeoSwitch({
  checked,
  onChange,
  label,
  title,
  className,
}: NeoSwitchProps) {
  const { isReducedEffects } = useAppPreferences();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ?? title}
      title={title}
      onClick={() => onChange(!checked)}
      className={cn(
        "neo-inset relative inline-flex items-center w-11 h-6 rounded-full p-0.5 cursor-pointer transition-colors",
        checked ? "bg-pressed" : "bg-inset",
        className
      )}
    >
      <motion.span
        layout
        transition={
          isReducedEffects
            ? { duration: 0.08 }
            : { type: "spring", stiffness: 500, damping: 32 }
        }
        className={cn(
          "w-4 h-4 rounded-full bg-surface border-[1.5px] border-ink shadow-[0_1px_2px_var(--shadow-soft)]",
          checked ? "ml-auto" : "mr-auto"
        )}
      />
    </button>
  );
}

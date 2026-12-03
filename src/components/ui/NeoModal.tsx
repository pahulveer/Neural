"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};

function useIsMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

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
  const mounted = useIsMounted();
  const { isReducedEffects } = useAppPreferences();
  const prefersReducedMotion = useReducedMotion();
  const shouldReduceMotion = isReducedEffects || Boolean(prefersReducedMotion);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const container = dialogRef.current;
    if (container && !container.contains(document.activeElement)) {
      const preferredTarget = container.querySelector<HTMLElement>(
        '[data-autofocus]:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled])'
      );
      if (preferredTarget) {
        preferredTarget.focus();
      } else {
        container.focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) {
          e.preventDefault();
          dialogRef.current.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            document.activeElement === dialogRef.current
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          key="neo-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            aria-hidden="true"
            onClick={onClose}
            className="absolute inset-0 bg-ink/35"
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: {
                duration: shouldReduceMotion ? 0.08 : 0.15,
                ease: "easeOut",
              },
            }}
            exit={{
              opacity: 0,
              transition: {
                duration: shouldReduceMotion ? 0.08 : 0.12,
                ease: "easeIn",
              },
            }}
          />
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 8, scale: 0.97 }
            }
            animate={
              shouldReduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 6, scale: 0.98 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0.08 }
                : { type: "spring", stiffness: 420, damping: 34, mass: 0.8 }
            }
            className={cn(
              "relative neo-raised-lg w-full overflow-hidden flex flex-col max-h-[90vh] outline-none",
              maxWidthClass
            )}
          >
            <header className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold tracking-tight text-ink truncate">
                  {title}
                </h2>
                {subtitle && (
                  <p className="font-mono text-[11px] text-ink-muted uppercase tracking-wider truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-ink-muted hover:text-ink hover:bg-inset/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </header>
            <div className="p-5 overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

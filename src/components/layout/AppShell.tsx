"use client";

import React from "react";
import { ToastProvider } from "@/components/ui/NeoToast";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <div className="min-h-screen bg-canvas text-ink">{children}</div>
    </ToastProvider>
  );
}

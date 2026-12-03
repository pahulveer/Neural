"use client";

import React, { useMemo, useState } from "react";
import {
  SandpackConsole,
  SandpackPreview,
  SandpackProvider,
} from "@codesandbox/sandpack-react";
import { Terminal, Monitor } from "lucide-react";
import { useAppPreferences } from "@/components/providers/AppProvider";
import type { WorkspaceFileRecord } from "@/app/actions/code";
import { cn } from "@/lib/utils";

interface SandpackRunnerProps {
  files: WorkspaceFileRecord[];
}

export function SandpackRunner({ files }: SandpackRunnerProps) {
  const { theme } = useAppPreferences();
  const [showConsole, setShowConsole] = useState(false);

  const safeFiles = useMemo(
    () => (Array.isArray(files) ? files : []),
    [files]
  );

  const { template, sandpackFiles, hasWebFiles } = useMemo(() => {
    const webFiles = safeFiles.filter((f) => f.language !== "python");
    if (webFiles.length === 0) {
      return {
        template: "react-ts" as const,
        sandpackFiles: {} as Record<string, string>,
        hasWebFiles: false,
      };
    }

    const mapped: Record<string, string> = {};
    for (const file of webFiles) {
      const normalized = file.path.startsWith("/") ? file.path : `/${file.path}`;
      mapped[normalized] = file.content;
    }

    const hasReactFiles = webFiles.some((f) => {
      const lower = f.path.toLowerCase();
      return (
        lower.endsWith(".tsx") ||
        lower.endsWith(".jsx") ||
        lower === "app.ts" ||
        lower === "app.js"
      );
    });

    if (!hasReactFiles && mapped["/index.html"]) {
      return {
        template: "static" as const,
        sandpackFiles: mapped,
        hasWebFiles: true,
      };
    }

    if (!mapped["/App.tsx"] && mapped["/src/App.tsx"]) {
      mapped["/App.tsx"] = `export { default } from "./src/App";\n`;
    }

    if (!mapped["/App.tsx"] && !mapped["/App.jsx"]) {
      mapped["/App.tsx"] = `export default function App() {
  return (
    <div style={{ padding: 20, fontFamily: "system-ui, sans-serif" }}>
      <p>Create an <code>App.tsx</code> file to preview your React component.</p>
    </div>
  );
}
`;
    }

    return {
      template: "react-ts" as const,
      sandpackFiles: mapped,
      hasWebFiles: true,
    };
  }, [safeFiles]);

  if (safeFiles.length === 0 || !hasWebFiles) {
    return (
      <div className="neo-inset flex-1 flex flex-col items-center justify-center p-6 text-center">
        <Monitor className="w-7 h-7 text-ink-muted mb-2" strokeWidth={2} />
        <p className="font-sans text-sm font-semibold text-ink">
          No web files in workspace
        </p>
        <p className="font-mono text-xs text-ink-muted mt-1 max-w-[260px]">
          Add an <code className="text-ink">App.tsx</code>,{" "}
          <code className="text-ink">index.html</code>, or{" "}
          <code className="text-ink">styles.css</code> file to preview it live.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      <div className="flex items-center justify-between px-1 shrink-0">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
          Sandpack · {template === "static" ? "Static HTML" : "React TS"}
        </span>
        <button
          type="button"
          onClick={() => setShowConsole((prev) => !prev)}
          className={cn(
            "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] font-mono text-[11px] border-[1.5px] cursor-pointer transition-colors",
            showConsole
              ? "neo-pressed text-ink"
              : "border-hairline bg-surface text-ink-muted hover:text-ink hover:border-ink"
          )}
        >
          <Terminal className="w-3 h-3" strokeWidth={2} />
          Console {showConsole ? "On" : "Off"}
        </button>
      </div>

      <div className="neo-inset flex-1 min-h-0 overflow-hidden flex flex-col">
        <SandpackProvider
          template={template}
          files={sandpackFiles}
          theme={theme === "dark" ? "dark" : "light"}
          options={{
            autorun: true,
            autoReload: true,
          }}
        >
          <div className="flex-1 min-h-0 flex flex-col [&_.sp-wrapper]:h-full [&_.sp-layout]:h-full [&_.sp-preview-container]:h-full">
            <div className={cn("min-h-0", showConsole ? "h-[65%]" : "flex-1")}>
              <SandpackPreview
                showOpenInCodeSandbox={false}
                showRefreshButton={true}
                style={{ height: "100%" }}
              />
            </div>
            {showConsole && (
              <div className="h-[35%] min-h-[120px] border-t-[1.5px] border-ink overflow-hidden">
                <SandpackConsole style={{ height: "100%" }} />
              </div>
            )}
          </div>
        </SandpackProvider>
      </div>
    </div>
  );
}

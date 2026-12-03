"use client";

import React, { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import type { BeforeMount, OnMount } from "@monaco-editor/react";
import { Lock } from "lucide-react";
import { useAppPreferences } from "@/components/providers/AppProvider";
import { NeoBadge } from "@/components/ui/NeoBadge";
import type { WorkspaceFileLanguage } from "@/app/actions/code";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-surface p-6">
      <div className="neo-inset px-4 py-3 flex items-center gap-3">
        <div className="w-2.5 h-2.5 rounded-full bg-ink animate-pulse" />
        <span className="font-mono text-xs text-ink-muted">
          Initializing Neo-Skeuo Editor…
        </span>
      </div>
    </div>
  ),
});

interface NeoMonacoEditorProps {
  fileId: string;
  path: string;
  language: WorkspaceFileLanguage;
  value: string;
  canEdit: boolean;
  onChange: (value: string) => void;
  onSave?: () => void;
}

const registerThemesAndDefaults: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("neural-paper-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "", foreground: "22211F", background: "FAF8F4" },
      { token: "comment", foreground: "6E6A63", fontStyle: "italic" },
      { token: "keyword", foreground: "5B4B3A", fontStyle: "bold" },
      { token: "string", foreground: "3B5E4D" },
      { token: "number", foreground: "7A4E2D" },
      { token: "type", foreground: "3F5266" },
      { token: "identifier", foreground: "22211F" },
      { token: "delimiter", foreground: "6E6A63" },
      { token: "operator", foreground: "4A4742" },
    ],
    colors: {
      "editor.background": "#FAF8F4",
      "editor.foreground": "#22211F",
      "editor.lineHighlightBackground": "#F3EFE7",
      "editor.selectionBackground": "#DFD9CE",
      "editor.inactiveSelectionBackground": "#EAE5DC",
      "editorCursor.foreground": "#22211F",
      "editorLineNumber.foreground": "#9A948A",
      "editorLineNumber.activeForeground": "#22211F",
      "editorGutter.background": "#FAF8F4",
      "editorIndentGuide.background1": "#E2DDD3",
      "editorIndentGuide.activeBackground1": "#B8B2A6",
      "editorWidget.background": "#F3EFE7",
      "editorWidget.border": "#22211F",
    },
  });

  monaco.editor.defineTheme("neural-charcoal-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "", foreground: "EAE6DE", background: "1E1E21" },
      { token: "comment", foreground: "918D84", fontStyle: "italic" },
      { token: "keyword", foreground: "D4B48C", fontStyle: "bold" },
      { token: "string", foreground: "9BBF9E" },
      { token: "number", foreground: "D9A077" },
      { token: "type", foreground: "9BB4CC" },
      { token: "identifier", foreground: "EAE6DE" },
      { token: "delimiter", foreground: "918D84" },
      { token: "operator", foreground: "C8C3B9" },
    ],
    colors: {
      "editor.background": "#1E1E21",
      "editor.foreground": "#EAE6DE",
      "editor.lineHighlightBackground": "#27272B",
      "editor.selectionBackground": "#38383E",
      "editor.inactiveSelectionBackground": "#2A2A2F",
      "editorCursor.foreground": "#EAE6DE",
      "editorLineNumber.foreground": "#6E6A63",
      "editorLineNumber.activeForeground": "#EAE6DE",
      "editorGutter.background": "#1E1E21",
      "editorIndentGuide.background1": "#2C2C31",
      "editorIndentGuide.activeBackground1": "#4E4E56",
      "editorWidget.background": "#161618",
      "editorWidget.border": "#EAE6DE",
    },
  });

  // Configure TS/JS defaults for clean JSX/TSX editing without false module errors
  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    target: monaco.languages.typescript.ScriptTarget.ESNext,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
    allowNonTsExtensions: true,
    allowJs: true,
    esModuleInterop: true,
  });
  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
  });
  monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: false,
  });
};

export function NeoMonacoEditor({
  fileId,
  path,
  language,
  value,
  canEdit,
  onChange,
  onSave,
}: NeoMonacoEditorProps) {
  const { theme } = useAppPreferences();
  const onSaveRef = useRef(onSave);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const monacoTheme =
    theme === "dark" ? "neural-charcoal-dark" : "neural-paper-light";

  useEffect(() => {
    if (monacoRef.current) {
      monacoRef.current.editor.setTheme(monacoTheme);
    }
  }, [monacoTheme]);

  const handleMount: OnMount = (editor, monaco) => {
    monacoRef.current = monaco;
    monaco.editor.setTheme(monacoTheme);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveRef.current?.();
    });
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-surface">
      {!canEdit && (
        <div className="px-3 py-1.5 border-b border-hairline bg-inset/70 flex items-center justify-between gap-2 shrink-0">
          <NeoBadge variant="inset" className="gap-1.5">
            <Lock className="w-3 h-3" strokeWidth={2} />
            Read-Only · Reviewer Mode
          </NeoBadge>
          <span className="font-mono text-[11px] text-ink-muted">
            Editing disabled for reviewer role
          </span>
        </div>
      )}

      <div className="flex-1 min-h-0">
        <MonacoEditor
          key={fileId}
          path={path}
          language={language}
          value={value}
          theme={monacoTheme}
          beforeMount={registerThemesAndDefaults}
          onMount={handleMount}
          onChange={(nextValue) => {
            if (canEdit) {
              onChange(nextValue ?? "");
            }
          }}
          options={{
            readOnly: !canEdit,
            fontFamily: "var(--font-jetbrains-mono), 'JetBrains Mono', monospace",
            fontSize: 13,
            lineHeight: 21,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: "on",
            padding: { top: 12, bottom: 12 },
            renderLineHighlight: "line",
            smoothScrolling: true,
            cursorBlinking: "smooth",
            bracketPairColorization: { enabled: true },
          }}
        />
      </div>
    </div>
  );
}

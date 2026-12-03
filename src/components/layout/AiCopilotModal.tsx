"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { Check, Copy, Loader2, Sparkles } from "lucide-react";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoInput } from "@/components/ui/NeoInput";
import { NeoModal } from "@/components/ui/NeoModal";
import { useToast } from "@/components/ui/NeoToast";

const STARTER_PROMPTS = [
  "Summarize workspace status",
  "Identify priorities & blockers",
  "Explain our system architecture",
  "Plan an MVP architecture & create starter tasks",
] as const;

interface ActionPerformed {
  tool: string;
  summary: string;
}

interface AiCopilotModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceCode: string;
}

export function AiCopilotModal({
  open,
  onClose,
  workspaceId,
  workspaceCode,
}: AiCopilotModalProps) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [question, setQuestion] = useState("");
  const [askedQuestion, setAskedQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [actionsPerformed, setActionsPerformed] = useState<ActionPerformed[]>(
    []
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const runAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 2 || loading) return;

    setQuestion(trimmed);
    setAskedQuestion(trimmed);
    setLoading(true);
    setError(null);
    setCopied(false);
    setActionsPerformed([]);

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ask_workspace",
          question: trimmed,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        answer?: string;
        actionsPerformed?: ActionPerformed[];
        error?: string;
      };

      if (!res.ok || !data.ok || !data.answer) {
        setError(data.error ?? "Unable to get an answer from Gemini.");
        return;
      }

      const actions = Array.isArray(data.actionsPerformed)
        ? data.actionsPerformed
        : [];
      setActionsPerformed(actions);
      setAnswer(data.answer);

      if (actions.length > 0) {
        router.refresh();
      }
    } catch {
      setError("Network error while contacting AI Copilot.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAsk(question);
  };

  const handleCopy = async () => {
    if (!answer) return;
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      pushToast({ title: "Copilot response copied", kind: "success" });
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast({ title: "Clipboard unavailable", kind: "info" });
    }
  };

  return (
    <NeoModal
      open={open}
      onClose={onClose}
      title="NEURAL AI Copilot"
      subtitle={`${workspaceCode} · WORKSPACE-GROUNDED COPILOT`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Starter Prompt Chips */}
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            Starter Prompts
          </div>
          <div className="flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => void runAsk(chip)}
                className="neo-raised px-3 py-1.5 rounded-full font-mono text-[11px] font-medium text-ink hover:bg-pressed/60 active:translate-y-[1px] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ✦ {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Question Form */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <NeoInput
            data-autofocus
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            disabled={loading}
            placeholder="Ask about tasks (NR-101), lab notes, graph nodes, or references..."
            aria-label="Ask workspace AI Copilot"
          />
          <NeoButton
            type="submit"
            variant="primary"
            size="md"
            loading={loading}
            disabled={loading || question.trim().length < 2}
            className="shrink-0"
          >
            {!loading && <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />}
            <span>Ask</span>
          </NeoButton>
        </form>

        {/* Error Display */}
        {error && (
          <div
            role="alert"
            className="neo-inset px-3.5 py-2.5 border-[#B42318] text-xs font-mono text-[#B42318] dark:text-[#F4A19D]"
          >
            {error}
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="neo-inset p-5 flex items-center gap-3 text-xs font-mono text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-ink" strokeWidth={2} />
            <span>
              Reading workspace tasks, notes, graph nodes, and references…
            </span>
          </div>
        )}

        {/* Response Container */}
        {!loading && answer && (
          <div className="neo-inset p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-hairline">
              <div className="flex items-center gap-2 min-w-0">
                <NeoBadge variant="raised" className="text-[10px] px-2 py-0.5 normal-case">
                  <Sparkles className="w-3 h-3 shrink-0" strokeWidth={2} />
                  <span>Powered by Gemini</span>
                </NeoBadge>
                {askedQuestion && (
                  <span className="font-mono text-[11px] text-ink-muted truncate">
                    {askedQuestion}
                  </span>
                )}
              </div>
              <NeoButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleCopy}
                className="h-7 px-2.5 text-[11px] font-mono shrink-0"
              >
                {copied ? (
                  <Check className="w-3 h-3" strokeWidth={2} />
                ) : (
                  <Copy className="w-3 h-3" strokeWidth={2} />
                )}
                <span>{copied ? "Copied" : "Copy"}</span>
              </NeoButton>
            </div>

            {actionsPerformed.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-2 border-b border-hairline">
                {actionsPerformed.map((act, idx) => (
                  <span
                    key={`${act.tool}-${idx}`}
                    className="neo-raised px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-ink"
                  >
                    <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} />
                    <span>{act.summary}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="max-h-[46vh] overflow-y-auto pr-1 space-y-2.5 text-sm text-ink leading-relaxed">
              <ReactMarkdown
                remarkPlugins={[remarkMath]}
                rehypePlugins={[rehypeKatex, rehypeHighlight]}
                components={{
                  h1: ({ children }) => (
                    <h1 className="font-display text-base font-bold text-ink border-b border-hairline pb-1 mt-2">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="font-display text-sm font-bold text-ink mt-3">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink mt-2">
                      {children}
                    </h3>
                  ),
                  p: ({ children }) => (
                    <p className="font-sans text-sm text-ink leading-relaxed">
                      {children}
                    </p>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc pl-5 space-y-1 font-sans text-sm">
                      {children}
                    </ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="list-decimal pl-5 space-y-1 font-sans text-sm">
                      {children}
                    </ol>
                  ),
                  code: ({ className, children }) => {
                    const isBlock = Boolean(
                      className &&
                        (className.includes("hljs") ||
                          className.includes("language-"))
                    );
                    if (isBlock) {
                      return (
                        <code className={className}>{children}</code>
                      );
                    }
                    return (
                      <code className="bg-surface border border-hairline rounded px-1.5 py-0.5 font-mono text-xs text-ink">
                        {children}
                      </code>
                    );
                  },
                  pre: ({ children }) => (
                    <pre className="neo-base p-3 overflow-x-auto font-mono text-xs leading-relaxed my-2">
                      {children}
                    </pre>
                  ),
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-2 border-ink pl-3 text-ink-muted italic my-2">
                      {children}
                    </blockquote>
                  ),
                }}
              >
                {answer}
              </ReactMarkdown>
            </div>
          </div>
        )}

        {!loading && !answer && !error && (
          <div className="neo-inset p-5 text-center font-mono text-xs text-ink-muted">
            Ask a question or pick a starter prompt above to analyze this workspace.
          </div>
        )}
      </div>
    </NeoModal>
  );
}

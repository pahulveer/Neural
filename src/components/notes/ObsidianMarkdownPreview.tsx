"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Bug,
  Check,
  ChevronRight,
  Copy,
  Info,
  Lightbulb,
  Square,
  CheckSquare,
} from "lucide-react";
import { NeoBadge } from "@/components/ui/NeoBadge";
import { NeoButton } from "@/components/ui/NeoButton";
import { slugifyHeading } from "@/lib/obsidian-markdown";
import { cn } from "@/lib/utils";

interface ObsidianMarkdownPreviewProps {
  content: string;
  workspaceId: string;
  existingNoteTitles: Set<string>;
  canEdit: boolean;
  onSelectNoteByTitle: (title: string) => void;
  onCreateNoteFromLink: (title: string) => void;
  onToggleCheckbox: (checkboxIndex: number) => void;
  onSelectTag: (tag: string) => void;
  onCodeCopied: (lang: string) => void;
}

const HEX_COLOR_RE = /^(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function preprocessProseSegment(segment: string, workspaceId: string): string {
  return (
    segment
      // @NR-123 task mentions
      .replace(
        /(^|[\s(])@(NR-\d+)\b/g,
        `$1[@$2](/w/${workspaceId}/board?task=$2)`
      )
      // @ref-01 reference mentions
      .replace(
        /(^|[\s(])@(ref-[a-zA-Z0-9_-]+)\b/g,
        `$1[@$2](/w/${workspaceId}/references?ref=$2)`
      )
      // [[Target|Alias]] or [[Target]] wikilinks
      .replace(/\[\[([^[\]\n]+)\]\]/g, (full, inner: string) => {
        const trimmed = inner.trim();
        if (!trimmed) return full;
        const pipeIdx = trimmed.indexOf("|");
        const target = (pipeIdx !== -1 ? trimmed.slice(0, pipeIdx) : trimmed).trim();
        const alias = pipeIdx !== -1 ? trimmed.slice(pipeIdx + 1).trim() : "";
        if (!target) return full;
        const label = alias || target;
        return `[${label}](#wikilink:${encodeURIComponent(target)})`;
      })
      // #tag and #parent/child (ignoring headings, hex colors, pure numbers, URLs)
      .replace(
        /(^|[\s(])#([a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)(?=$|[\s.,;:!?)\]}'"])/gm,
        (full, prefix: string, tag: string) => {
          if (!/[a-zA-Z]/.test(tag)) return full;
          if (!tag.includes("/") && HEX_COLOR_RE.test(tag)) return full;
          return `${prefix}[#${tag}](#tag:${encodeURIComponent(tag.toLowerCase())})`;
        }
      )
  );
}

/**
 * Applies mention, wikilink, and tag preprocessing only to prose segments,
 * leaving fenced code blocks and inline code spans untouched.
 */
function preprocessMarkdown(content: string, workspaceId: string): string {
  const codeOrProseRe =
    /(^[ \t]*(?:`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[ \t]*(?:`{3,}|~{3,})[ \t]*$|`[^`\n]+`)/gm;
  let result = "";
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeOrProseRe.exec(content)) !== null) {
    if (match.index > lastIndex) {
      result += preprocessProseSegment(
        content.slice(lastIndex, match.index),
        workspaceId
      );
    }
    result += match[0];
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    result += preprocessProseSegment(content.slice(lastIndex), workspaceId);
  }

  return result;
}

function extractTextContent(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextContent).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextContent(node.props.children);
  }
  return "";
}

function extractCodeLanguage(node: React.ReactNode): string {
  const queue: React.ReactNode[] = [node];
  while (queue.length > 0) {
    const item = queue.shift();
    if (Array.isArray(item)) {
      queue.push(...item);
      continue;
    }
    if (
      React.isValidElement<{ className?: string; children?: React.ReactNode }>(
        item
      )
    ) {
      const cls = item.props.className ?? "";
      const match = cls.match(/language-([a-zA-Z0-9_+-]+)/);
      if (match?.[1]) return match[1].toUpperCase();
      if (item.props.children) queue.push(item.props.children);
    }
  }
  return "CODE";
}

function NeoCodeBlock({
  children,
  onCopy,
}: {
  children: React.ReactNode;
  onCopy: (lang: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const langLabel = extractCodeLanguage(children);
  const rawText = extractTextContent(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      onCopy(langLabel);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="neo-inset overflow-hidden my-3">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-hairline bg-surface/65">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
          {langLabel}
        </span>
        <NeoButton
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-6 px-2 text-[11px] font-mono"
        >
          {copied ? (
            <Check className="w-3 h-3" strokeWidth={2} />
          ) : (
            <Copy className="w-3 h-3" strokeWidth={2} />
          )}
          <span>{copied ? "Copied" : "Copy"}</span>
        </NeoButton>
      </div>
      <pre className="neo-code-pre p-3 overflow-x-auto font-mono text-xs leading-relaxed m-0">
        {children}
      </pre>
    </div>
  );
}

type CalloutType =
  | "NOTE"
  | "TIP"
  | "WARNING"
  | "BUG"
  | "IMPORTANT"
  | "ABSTRACT";

const CALLOUT_META: Record<
  CalloutType,
  {
    label: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    containerClass: string;
    headerClass: string;
  }
> = {
  NOTE: {
    label: "Note",
    Icon: Info,
    containerClass:
      "border-[#3B5E85] bg-[#E6ECF2]/60 dark:border-[#537AA6] dark:bg-[#1E2630]/60",
    headerClass: "text-[#2B4C6F] dark:text-[#9FC0E3]",
  },
  TIP: {
    label: "Tip",
    Icon: Lightbulb,
    containerClass:
      "border-[#2E5E45] bg-[#E4EDE7]/60 dark:border-[#3D7A5B] dark:bg-[#1B2921]/60",
    headerClass: "text-[#224B36] dark:text-[#98CFB0]",
  },
  WARNING: {
    label: "Warning",
    Icon: AlertTriangle,
    containerClass:
      "border-[#8F6424] bg-[#F3EBDC]/70 dark:border-[#A87A35] dark:bg-[#2C251B]/65",
    headerClass: "text-[#7A5218] dark:text-[#E2BC7D]",
  },
  BUG: {
    label: "Bug",
    Icon: Bug,
    containerClass:
      "border-[#B42318] bg-[#FDECEC]/65 dark:border-[#D9534F] dark:bg-[#2E1A1A]/65",
    headerClass: "text-[#912018] dark:text-[#F4A19D]",
  },
  IMPORTANT: {
    label: "Important",
    Icon: AlertCircle,
    containerClass:
      "border-[#6B46C1] bg-[#EFEAF8]/65 dark:border-[#8B6AD9] dark:bg-[#241E33]/65",
    headerClass: "text-[#553C9A] dark:text-[#C4B0F2]",
  },
  ABSTRACT: {
    label: "Abstract",
    Icon: BookOpen,
    containerClass:
      "border-ink bg-inset/75 dark:border-ink dark:bg-inset/75",
    headerClass: "text-ink",
  },
};

function parseCalloutFromBlockquote(children: React.ReactNode): {
  type: CalloutType;
  fold: "-" | "+" | null;
  title: string;
  body: React.ReactNode[];
} | null {
  const childArray = React.Children.toArray(children).filter(
    (c) => !(typeof c === "string" && c.trim() === "")
  );
  if (childArray.length === 0) return null;

  const first = childArray[0];
  if (!React.isValidElement<{ children?: React.ReactNode }>(first)) {
    return null;
  }

  const firstChildren = React.Children.toArray(first.props.children);
  if (firstChildren.length === 0 || typeof firstChildren[0] !== "string") {
    return null;
  }

  const firstText = firstChildren[0];
  const newlineIdx = firstText.indexOf("\n");
  const headerLine =
    newlineIdx !== -1 ? firstText.slice(0, newlineIdx) : firstText;

  const match = headerLine.match(
    /^\[!(NOTE|TIP|WARNING|BUG|IMPORTANT|ABSTRACT)\]([+-])?(?:[ \t]+(.*))?$/i
  );
  if (!match) return null;

  const type = match[1].toUpperCase() as CalloutType;
  const fold = (match[2] as "-" | "+" | undefined) ?? null;
  const title = match[3]?.trim() || CALLOUT_META[type].label;

  const restOfFirstText =
    newlineIdx !== -1 ? firstText.slice(newlineIdx + 1) : "";
  const updatedFirstChildren = [
    ...(restOfFirstText ? [restOfFirstText] : []),
    ...firstChildren.slice(1),
  ];

  const body: React.ReactNode[] = [];
  if (updatedFirstChildren.length > 0) {
    body.push(
      React.cloneElement(first, { key: "callout-first-p" }, updatedFirstChildren)
    );
  }
  body.push(...childArray.slice(1));

  return { type, fold, title, body };
}

function stripCheckboxPrefix(children: React.ReactNode): {
  found: boolean;
  checked: boolean;
  rest: React.ReactNode;
} {
  const arr = React.Children.toArray(children);
  if (arr.length === 0) {
    return { found: false, checked: false, rest: children };
  }

  const first = arr[0];
  if (typeof first === "string") {
    const match = first.match(/^\[([ xX])\](?:[ \t]+([\s\S]*)|$)/);
    if (match) {
      const checked = match[1].toLowerCase() === "x";
      const remainingText = match[2] ?? "";
      return {
        found: true,
        checked,
        rest: [remainingText, ...arr.slice(1)],
      };
    }
  }

  if (React.isValidElement<{ children?: React.ReactNode }>(first)) {
    const inner = stripCheckboxPrefix(first.props.children);
    if (inner.found) {
      return {
        found: true,
        checked: inner.checked,
        rest: [
          React.cloneElement(first, { key: "cb-inner" }, inner.rest),
          ...arr.slice(1),
        ],
      };
    }
  }

  return { found: false, checked: false, rest: children };
}

export function ObsidianMarkdownPreview({
  content,
  workspaceId,
  existingNoteTitles,
  canEdit,
  onSelectNoteByTitle,
  onCreateNoteFromLink,
  onToggleCheckbox,
  onSelectTag,
  onCodeCopied,
}: ObsidianMarkdownPreviewProps) {
  const renderedMarkdown = useMemo(
    () => preprocessMarkdown(content, workspaceId),
    [content, workspaceId]
  );

  // Deterministic per-render counters for heading anchors and task checkboxes
  const slugCounts = new Map<string, number>();
  let checkboxCounter = 0;

  const nextHeadingSlug = (children: React.ReactNode): string => {
    const base = slugifyHeading(extractTextContent(children));
    const count = (slugCounts.get(base) ?? 0) + 1;
    slugCounts.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  };

  return (
    <article className="prose-neo space-y-3 text-sm text-ink leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          h1: ({ children }) => (
            <h1
              id={nextHeadingSlug(children)}
              className="font-display text-xl font-bold text-ink border-b border-hairline pb-1.5 mt-2 scroll-mt-4"
            >
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2
              id={nextHeadingSlug(children)}
              className="font-display text-lg font-bold text-ink mt-4 scroll-mt-4"
            >
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3
              id={nextHeadingSlug(children)}
              className="font-display text-base font-bold text-ink mt-3 scroll-mt-4"
            >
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
          li: ({ children }) => {
            const parsed = stripCheckboxPrefix(children);
            if (!parsed.found) {
              return <li>{children}</li>;
            }
            const idx = checkboxCounter++;
            return (
              <li className="list-none -ml-5 flex items-start gap-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={parsed.checked}
                  disabled={!canEdit}
                  onClick={() => {
                    if (canEdit) onToggleCheckbox(idx);
                  }}
                  className={cn(
                    "mt-0.5 shrink-0 rounded-[4px] transition-colors",
                    canEdit
                      ? "cursor-pointer hover:text-ink"
                      : "cursor-default opacity-80",
                    parsed.checked ? "text-ink" : "text-ink-muted"
                  )}
                  title={
                    canEdit
                      ? parsed.checked
                        ? "Mark incomplete"
                        : "Mark complete"
                      : "Read-only"
                  }
                >
                  {parsed.checked ? (
                    <CheckSquare className="w-4 h-4" strokeWidth={2} />
                  ) : (
                    <Square className="w-4 h-4" strokeWidth={2} />
                  )}
                </button>
                <span
                  className={cn(
                    "flex-1 min-w-0",
                    parsed.checked && "line-through text-ink-muted"
                  )}
                >
                  {parsed.rest}
                </span>
              </li>
            );
          },
          pre: ({ children }) => (
            <NeoCodeBlock onCopy={onCodeCopied}>{children}</NeoCodeBlock>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(
              className &&
                (className.includes("hljs") || className.includes("language-"))
            );
            if (isBlock) {
              return (
                <code
                  className={cn(
                    "font-mono text-xs bg-transparent p-0 border-0",
                    className
                  )}
                >
                  {children}
                </code>
              );
            }
            return (
              <code className="bg-inset border border-hairline rounded px-1.5 py-0.5 font-mono text-xs">
                {children}
              </code>
            );
          },
          blockquote: ({ children }) => {
            const callout = parseCalloutFromBlockquote(children);
            if (!callout) {
              return (
                <blockquote className="border-l-2 border-ink pl-3 italic text-ink-muted my-2">
                  {children}
                </blockquote>
              );
            }

            const meta = CALLOUT_META[callout.type];
            const CalloutIcon = meta.Icon;

            if (callout.fold) {
              return (
                <details
                  open={callout.fold === "+"}
                  className={cn(
                    "group rounded-[10px] border-[1.5px] px-3.5 py-2.5 my-3 shadow-[0_2px_0_var(--shadow-soft)]",
                    meta.containerClass
                  )}
                >
                  <summary
                    className={cn(
                      "flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider cursor-pointer select-none list-none",
                      meta.headerClass
                    )}
                  >
                    <ChevronRight
                      className="w-3.5 h-3.5 shrink-0 transition-transform group-open:rotate-90"
                      strokeWidth={2}
                    />
                    <CalloutIcon className="w-4 h-4 shrink-0" strokeWidth={2} />
                    <span>{callout.title}</span>
                  </summary>
                  {callout.body.length > 0 && (
                    <div className="mt-2 space-y-2 text-sm text-ink">
                      {callout.body}
                    </div>
                  )}
                </details>
              );
            }

            return (
              <div
                className={cn(
                  "rounded-[10px] border-[1.5px] px-3.5 py-2.5 my-3 shadow-[0_2px_0_var(--shadow-soft)]",
                  meta.containerClass
                )}
              >
                <div
                  className={cn(
                    "flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider",
                    meta.headerClass
                  )}
                >
                  <CalloutIcon className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span>{callout.title}</span>
                </div>
                {callout.body.length > 0 && (
                  <div className="mt-2 space-y-2 text-sm text-ink">
                    {callout.body}
                  </div>
                )}
              </div>
            );
          },
          a: ({ href, children }) => {
            if (href?.startsWith("#wikilink:")) {
              const target = decodeURIComponent(href.slice("#wikilink:".length));
              const exists = existingNoteTitles.has(target.toLowerCase());
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (exists) {
                      onSelectNoteByTitle(target);
                    } else if (canEdit) {
                      onCreateNoteFromLink(target);
                    }
                  }}
                  title={
                    exists
                      ? `Open note "${target}"`
                      : canEdit
                        ? `Create note "${target}"`
                        : `Unresolved link: ${target}`
                  }
                  className={cn(
                    "inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[6px] font-mono text-xs font-semibold transition-colors align-baseline",
                    exists
                      ? "bg-inset border border-ink text-ink hover:bg-pressed cursor-pointer"
                      : cn(
                          "bg-inset/50 border border-dashed border-ink-muted text-ink-muted",
                          canEdit
                            ? "hover:border-ink hover:text-ink cursor-pointer"
                            : "cursor-default"
                        )
                  )}
                >
                  <span className="opacity-60">[[</span>
                  <span>{children}</span>
                  <span className="opacity-60">]]</span>
                </button>
              );
            }

            if (href?.startsWith("#tag:")) {
              const tag = decodeURIComponent(href.slice("#tag:".length));
              return (
                <button
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  className="inline-flex align-baseline cursor-pointer"
                  title={`Filter notes by #${tag}`}
                >
                  <NeoBadge
                    variant="inset"
                    className="text-[10px] px-2 py-0.5 hover:bg-pressed transition-colors normal-case"
                  >
                    #{tag}
                  </NeoBadge>
                </button>
              );
            }

            const isInternalMention =
              href?.startsWith(`/w/${workspaceId}/board`) ||
              href?.startsWith(`/w/${workspaceId}/references`);
            if (isInternalMention && href) {
              return (
                <Link
                  href={href}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-inset border border-ink font-mono text-[11px] font-semibold text-ink hover:bg-pressed transition-colors no-underline"
                >
                  {children}
                </Link>
              );
            }

            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-ink/50 hover:decoration-ink font-medium"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="neo-inset overflow-x-auto my-3">
              <table className="w-full text-left border-collapse font-sans text-xs">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-ink/25 bg-surface/70 px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-hairline px-3 py-2 text-ink">
              {children}
            </td>
          ),
        }}
      >
        {renderedMarkdown}
      </ReactMarkdown>
    </article>
  );
}

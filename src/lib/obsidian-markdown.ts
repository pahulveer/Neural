export interface WikilinkMatch {
  target: string;
  alias: string | null;
  raw: string;
}

export interface OutlineHeading {
  level: 1 | 2 | 3;
  text: string;
  slug: string;
  line: number;
}

export interface BacklinkItem {
  noteId: string;
  title: string;
  snippet: string;
}

export interface NoteStats {
  words: number;
  chars: number;
  readMinutes: number;
}

/**
 * Replaces fenced code blocks and inline code spans with spaces of equal length
 * so regexes can match against prose without losing character offsets.
 */
function maskCodeBlocks(content: string): string {
  // Mask fenced code blocks (``` or ~~~)
  let masked = content.replace(
    /^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1\2[ \t]*$/gm,
    (match) => match.replace(/[^\n]/g, " ")
  );
  // Mask unclosed trailing fenced block if any
  masked = masked.replace(
    /^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*$/gm,
    (match) => match.replace(/[^\n]/g, " ")
  );
  // Mask inline code spans (`...`)
  masked = masked.replace(/`[^`\n]+`/g, (match) => " ".repeat(match.length));
  return masked;
}

/**
 * Creates a URL/DOM-safe slug from heading text.
 */
export function slugifyHeading(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias ?? target)
    .replace(/[`*_~]/g, "")
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "section";
}

/**
 * Parses [[Target Title]] and [[Target Title|Display Alias]] outside code blocks.
 */
export function extractWikilinks(content: string): WikilinkMatch[] {
  const masked = maskCodeBlocks(content);
  const results: WikilinkMatch[] = [];
  const regex = /\[\[([^[\]\n]+)\]\]/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(masked)) !== null) {
    const inner = match[1].trim();
    if (!inner) continue;
    const pipeIdx = inner.indexOf("|");
    if (pipeIdx !== -1) {
      const target = inner.slice(0, pipeIdx).trim();
      const alias = inner.slice(pipeIdx + 1).trim();
      if (!target) continue;
      results.push({
        target,
        alias: alias || null,
        raw: content.slice(match.index, match.index + match[0].length),
      });
    } else {
      results.push({
        target: inner,
        alias: null,
        raw: content.slice(match.index, match.index + match[0].length),
      });
    }
  }

  return results;
}

const HEX_COLOR_RE = /^(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Parses inline #tag and #parent/child tags outside code blocks, headings, URLs, and hex colors.
 * Returns deduplicated lowercase tags.
 */
export function extractTags(content: string): string[] {
  const masked = maskCodeBlocks(content);
  const seen = new Set<string>();
  const regex = /(?:^|[\s(])#([a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)(?=$|[\s.,;:!?)\]}'"])/gm;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(masked)) !== null) {
    const tag = match[1];
    // Must contain at least one letter (ignores #123) and must not be a hex color (#FAF8F4, #22211F)
    if (!/[a-zA-Z]/.test(tag)) continue;
    if (!tag.includes("/") && HEX_COLOR_RE.test(tag)) continue;
    seen.add(tag.toLowerCase());
  }

  return Array.from(seen);
}

/**
 * Parses H1, H2, and H3 headings outside code fences.
 */
export function extractOutline(content: string): OutlineHeading[] {
  const lines = content.split(/\r?\n/);
  const headings: OutlineHeading[] = [];
  const slugCounts = new Map<string, number>();
  let inFence = false;
  let fenceChar = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^[ \t]*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }
    if (inFence) continue;

    const headingMatch = line.match(/^[ \t]{0,3}(#{1,3})[ \t]+(.+?)[ \t]*#*[ \t]*$/);
    if (!headingMatch) continue;

    const level = headingMatch[1].length as 1 | 2 | 3;
    const rawText = headingMatch[2].trim();
    const cleanText = rawText
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, a) => a ?? t)
      .replace(/[`*_~]/g, "")
      .trim();

    const baseSlug = slugifyHeading(rawText);
    const count = (slugCounts.get(baseSlug) ?? 0) + 1;
    slugCounts.set(baseSlug, count);
    const slug = count === 1 ? baseSlug : `${baseSlug}-${count}`;

    headings.push({
      level,
      text: cleanText || rawText,
      slug,
      line: i + 1,
    });
  }

  return headings;
}

/**
 * Scans allNotes for [[currentNote.title]] (case-insensitive) and returns ~100 char context snippets.
 */
export function computeBacklinks<
  T extends { id: string; title: string; content: string }
>(currentNote: { id: string; title: string }, allNotes: T[]): BacklinkItem[] {
  const targetTitle = currentNote.title.trim().toLowerCase();
  if (!targetTitle) return [];

  const backlinks: BacklinkItem[] = [];

  for (const note of allNotes) {
    if (note.id === currentNote.id) continue;
    const masked = maskCodeBlocks(note.content);
    const regex = /\[\[([^[\]\n]+)\]\]/g;
    let match: RegExpExecArray | null;
    let matchedIndex = -1;
    let matchedLen = 0;

    while ((match = regex.exec(masked)) !== null) {
      const inner = match[1].trim();
      const pipeIdx = inner.indexOf("|");
      const linkTarget = (pipeIdx !== -1 ? inner.slice(0, pipeIdx) : inner)
        .trim()
        .toLowerCase();
      if (linkTarget === targetTitle) {
        matchedIndex = match.index;
        matchedLen = match[0].length;
        break;
      }
    }

    if (matchedIndex === -1) continue;

    const start = Math.max(0, matchedIndex - 45);
    const end = Math.min(note.content.length, matchedIndex + matchedLen + 55);
    let snippet = note.content.slice(start, end).replace(/\s+/g, " ").trim();
    if (start > 0) snippet = `…${snippet}`;
    if (end < note.content.length) snippet = `${snippet}…`;

    backlinks.push({
      noteId: note.id,
      title: note.title,
      snippet,
    });
  }

  return backlinks;
}

/**
 * Toggles the Nth (0-based) Markdown task list item (`- [ ]` <-> `- [x]`) outside code fences.
 */
export function toggleCheckboxAtIndex(
  content: string,
  checkboxIndex: number
): string {
  if (checkboxIndex < 0) return content;
  const lines = content.split(/\r?\n/);
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  let inFence = false;
  let fenceChar = "";
  let currentIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(/^[ \t]*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }
    if (inFence) continue;

    const taskMatch = line.match(/^([ \t]*(?:[-*+]|\d+\.)[ \t]+\[)([ xX])(\](?:[ \t]+|$).*)$/);
    if (!taskMatch) continue;

    if (currentIdx === checkboxIndex) {
      const nextMark = taskMatch[2].toLowerCase() === "x" ? " " : "x";
      lines[i] = `${taskMatch[1]}${nextMark}${taskMatch[3]}`;
      return lines.join(newline);
    }
    currentIdx++;
  }

  return content;
}

/**
 * Computes word count, character count, and estimated reading time in minutes.
 */
export function computeNoteStats(content: string): NoteStats {
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = content.length;
  const readMinutes = Math.max(1, Math.ceil(words / 200));
  return { words, chars, readMinutes };
}

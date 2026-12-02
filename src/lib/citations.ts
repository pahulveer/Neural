export interface CitationInput {
  title: string;
  authors: string;
  year: number;
  doi?: string;
  sourceUrl?: string;
  bibtex?: string;
}

function buildCiteKey(authors: string, year: number, title: string): string {
  const firstAuthor = authors.split(/[,;&]|\band\b/i)[0]?.trim() ?? "author";
  const lastName =
    firstAuthor
      .split(/\s+/)
      .filter(Boolean)
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "ref";
  const firstWord =
    title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .split(/\s+/)
      .find((w) => w.length > 3 && !["with", "from", "that", "this"].includes(w)) ||
    "paper";
  return `${lastName}${year}${firstWord}`;
}

export function generateBibtex(ref: CitationInput): string {
  if (ref.bibtex && ref.bibtex.trim().length > 0) {
    return ref.bibtex.trim();
  }
  const key = buildCiteKey(ref.authors, ref.year, ref.title);
  const lines = [
    `@article{${key},`,
    `  title={${ref.title}},`,
    `  author={${ref.authors}},`,
    `  year={${ref.year}},`,
  ];
  if (ref.doi) {
    lines.push(`  doi={${ref.doi}},`);
  }
  if (ref.sourceUrl) {
    lines.push(`  url={${ref.sourceUrl}},`);
  }
  lines.push("}");
  return lines.join("\n");
}

export function formatApaCitation(ref: CitationInput): string {
  const authors = ref.authors.trim().replace(/\.+$/, "");
  const title = ref.title.trim().replace(/\.+$/, "");
  const locator = ref.doi
    ? `https://doi.org/${ref.doi.replace(/^https?:\/\/doi\.org\//i, "")}`
    : ref.sourceUrl?.trim() ?? "";

  return locator
    ? `${authors}. (${ref.year}). ${title}. ${locator}`
    : `${authors}. (${ref.year}). ${title}.`;
}

export function formatIeeeCitation(ref: CitationInput): string {
  const authors = ref.authors.trim().replace(/\.+$/, "");
  const title = ref.title.trim().replace(/\.+$/, "");
  const parts = [`${authors}, "${title},"`, `${ref.year}.`];
  if (ref.doi) {
    parts.push(`doi: ${ref.doi.replace(/^https?:\/\/doi\.org\//i, "")}.`);
  } else if (ref.sourceUrl) {
    parts.push(`[Online]. Available: ${ref.sourceUrl.trim()}`);
  }
  return parts.join(" ");
}

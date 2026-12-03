import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateBibtex } from "@/lib/citations";
import {
  getCurrentUser,
  mapWorkspaceAuthError,
  requireWorkspaceMember,
} from "@/lib/workspace-auth";

const lookupBodySchema = z.object({
  query: z.string().trim().min(2),
  workspaceId: z.string().optional(),
});

function extractArxivId(raw: string): string | null {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/arxiv\.org\/(?:abs|pdf)\/([a-z\-]+\/\d{7}|\d{4}\.\d{4,5}(?:v\d+)?)/i);
  if (urlMatch) return urlMatch[1];

  const prefixMatch = trimmed.match(/^arxiv:\s*([a-z\-]+\/\d{7}|\d{4}\.\d{4,5}(?:v\d+)?)$/i);
  if (prefixMatch) return prefixMatch[1];

  if (/^\d{4}\.\d{4,5}(?:v\d+)?$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function extractGithubTarget(raw: string):
  | { owner: string; repo: string; kind: "repo" }
  | { owner: string; repo: string; kind: "pull" | "issues"; num: string }
  | null {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.hostname.toLowerCase() !== "github.com") return null;
  if (url.port !== "" || url.username !== "" || url.password !== "") {
    return null;
  }

  const segments = url.pathname.split("/").filter(Boolean);
  const validSegment = /^[a-zA-Z0-9._-]+$/;

  if (segments.length === 2) {
    const owner = segments[0];
    const repo = segments[1].replace(/\.git$/i, "");
    if (
      !validSegment.test(owner) ||
      !validSegment.test(repo) ||
      owner === "." ||
      owner === ".." ||
      repo === "." ||
      repo === ".."
    ) {
      return null;
    }
    return { owner, repo, kind: "repo" };
  }

  if (
    segments.length === 4 &&
    (segments[2] === "pull" || segments[2] === "issues") &&
    /^\d+$/.test(segments[3])
  ) {
    const owner = segments[0];
    const repo = segments[1].replace(/\.git$/i, "");
    if (
      !validSegment.test(owner) ||
      !validSegment.test(repo) ||
      owner === "." ||
      owner === ".." ||
      repo === "." ||
      repo === ".."
    ) {
      return null;
    }
    return { owner, repo, kind: segments[2], num: segments[3] };
  }

  return null;
}

function buildGithubCiteKey(owner: string, repo: string, year: number): string {
  const cleanOwner = owner.toLowerCase().replace(/[^a-z0-9]/g, "") || "github";
  const cleanRepo = repo.toLowerCase().replace(/[^a-z0-9]/g, "") || "repo";
  return `${cleanOwner}${year}${cleanRepo}`;
}

function buildGithubBibtex(params: {
  owner: string;
  repo: string;
  title: string;
  authors: string;
  year: number;
  url: string;
}): string {
  const key = buildGithubCiteKey(params.owner, params.repo, params.year);
  return [
    `@misc{${key},`,
    `  title={${params.title}},`,
    `  author={${params.authors}},`,
    `  year={${params.year}},`,
    `  howpublished={\\url{${params.url}}},`,
    `  url={${params.url}},`,
    `}`,
  ].join("\n");
}

function extractDoi(raw: string): string | null {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/doi\.org\/(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i);
  if (urlMatch) return urlMatch[1];

  const prefixMatch = trimmed.match(/^doi:\s*(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)$/i);
  if (prefixMatch) return prefixMatch[1];

  if (/^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function stripTags(input: string): string {
  return input.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function formatAuthorsForLimit(authors: string[], maxLen = 400): string {
  const clean = authors.map((a) => a.trim()).filter(Boolean);
  if (clean.length === 0) return "";

  const full = clean.join(", ");
  if (full.length <= maxLen) return full;

  const suffix = ", et al.";
  const budget = maxLen - suffix.length;
  if (budget <= 0) return full.slice(0, maxLen);

  const kept: string[] = [];
  let currentLen = 0;

  for (const author of clean) {
    const addition = kept.length === 0 ? author.length : author.length + 2;
    if (currentLen + addition > budget) break;
    kept.push(author);
    currentLen += addition;
  }

  if (kept.length === 0) {
    return `${clean[0].slice(0, budget).trimEnd()}${suffix}`;
  }

  return `${kept.join(", ")}${suffix}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = lookupBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid DOI, arXiv ID, or URL." },
        { status: 400 }
      );
    }

    if (parsed.data.workspaceId) {
      await requireWorkspaceMember(parsed.data.workspaceId);
    } else {
      const user = await getCurrentUser();
      if (!user) {
        return NextResponse.json(
          { error: "Please sign in to continue." },
          { status: 401 }
        );
      }
    }

    const query = parsed.data.query;
    const githubTarget = extractGithubTarget(query);
    const arxivId = extractArxivId(query);
    const doi = extractDoi(query);

    if (githubTarget) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "User-Agent": "NEURAL-Research-Workspace",
      };
      if (process.env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
      }

      const repoEndpoint = `https://api.github.com/repos/${encodeURIComponent(
        githubTarget.owner
      )}/${encodeURIComponent(githubTarget.repo)}`;

      try {
        if (githubTarget.kind === "repo") {
          const res = await fetch(repoEndpoint, {
            signal: controller.signal,
            headers,
            cache: "no-store",
          });
          clearTimeout(timer);

          if (res.status === 403 || res.status === 429) {
            return NextResponse.json(
              {
                error:
                  "GitHub API rate limit reached. Falling back to manual entry.",
              },
              { status: 429 }
            );
          }
          if (!res.ok) {
            return NextResponse.json(
              {
                error:
                  "GitHub repository not found. Please enter details manually.",
              },
              { status: res.status === 404 ? 404 : 502 }
            );
          }

          const repoJson = (await res.json()) as {
            full_name?: string;
            description?: string | null;
            html_url?: string;
            language?: string | null;
            stargazers_count?: number;
            topics?: string[];
            created_at?: string;
            updated_at?: string;
            owner?: { login?: string };
          };

          const title =
            repoJson.full_name ?? `${githubTarget.owner}/${githubTarget.repo}`;
          const authors = repoJson.owner?.login ?? githubTarget.owner;
          const dateStr = repoJson.created_at ?? repoJson.updated_at ?? "";
          const yearMatch = dateStr.match(/^(\d{4})/);
          const year = yearMatch
            ? Number.parseInt(yearMatch[1], 10)
            : new Date().getFullYear();
          const sourceUrl =
            repoJson.html_url ??
            `https://github.com/${githubTarget.owner}/${githubTarget.repo}`;
          const stats = [
            repoJson.language ?? null,
            typeof repoJson.stargazers_count === "number"
              ? `${repoJson.stargazers_count.toLocaleString("en-US")} stars`
              : null,
          ]
            .filter(Boolean)
            .join(" · ");
          const abstract = [repoJson.description?.trim() ?? "", stats]
            .filter(Boolean)
            .join(" — ");
          const tags = Array.from(
            new Set(
              [repoJson.language, ...(repoJson.topics ?? [])].filter(
                (t): t is string => Boolean(t && t.trim())
              )
            )
          ).slice(0, 12);

          const bibtex = buildGithubBibtex({
            owner: githubTarget.owner,
            repo: githubTarget.repo,
            title,
            authors,
            year,
            url: sourceUrl,
          });

          return NextResponse.json({
            title,
            authors,
            year,
            doi: "",
            sourceUrl,
            abstract,
            tags,
            bibtex,
          });
        }

        const itemEndpoint =
          githubTarget.kind === "pull"
            ? `${repoEndpoint}/pulls/${githubTarget.num}`
            : `${repoEndpoint}/issues/${githubTarget.num}`;

        const [itemRes, repoRes] = await Promise.all([
          fetch(itemEndpoint, {
            signal: controller.signal,
            headers,
            cache: "no-store",
          }),
          fetch(repoEndpoint, {
            signal: controller.signal,
            headers,
            cache: "no-store",
          }).catch(() => null),
        ]);
        clearTimeout(timer);

        if (itemRes.status === 403 || itemRes.status === 429) {
          return NextResponse.json(
            {
              error:
                "GitHub API rate limit reached. Falling back to manual entry.",
            },
            { status: 429 }
          );
        }
        if (!itemRes.ok) {
          return NextResponse.json(
            {
              error:
                "GitHub issue/PR not found. Please enter details manually.",
            },
            { status: itemRes.status === 404 ? 404 : 502 }
          );
        }

        const itemJson = (await itemRes.json()) as {
          title?: string;
          number?: number;
          body?: string | null;
          html_url?: string;
          created_at?: string;
          updated_at?: string;
          user?: { login?: string };
        };
        const repoJson =
          repoRes && repoRes.ok
            ? ((await repoRes.json()) as {
                language?: string | null;
                topics?: string[];
              })
            : null;

        const num = itemJson.number ?? githubTarget.num;
        const title = `${itemJson.title ?? `${githubTarget.owner}/${githubTarget.repo}`} #${num}`;
        const authors = itemJson.user?.login ?? githubTarget.owner;
        const dateStr = itemJson.created_at ?? itemJson.updated_at ?? "";
        const yearMatch = dateStr.match(/^(\d{4})/);
        const year = yearMatch
          ? Number.parseInt(yearMatch[1], 10)
          : new Date().getFullYear();
        const sourceUrl =
          itemJson.html_url ??
          `https://github.com/${githubTarget.owner}/${githubTarget.repo}/${githubTarget.kind}/${githubTarget.num}`;
        const rawBody = (itemJson.body ?? "").replace(/\s+/g, " ").trim();
        const abstract =
          rawBody.length > 360 ? `${rawBody.slice(0, 357)}...` : rawBody;
        const tags = Array.from(
          new Set(
            [repoJson?.language, ...(repoJson?.topics ?? [])].filter(
              (t): t is string => Boolean(t && t.trim())
            )
          )
        ).slice(0, 12);

        const bibtex = buildGithubBibtex({
          owner: githubTarget.owner,
          repo: githubTarget.repo,
          title,
          authors,
          year,
          url: sourceUrl,
        });

        return NextResponse.json({
          title,
          authors,
          year,
          doi: "",
          sourceUrl,
          abstract,
          tags,
          bibtex,
        });
      } catch {
        clearTimeout(timer);
        return NextResponse.json(
          { error: "GitHub API unreachable. Falling back to manual entry." },
          { status: 504 }
        );
      }
    }

    if (arxivId) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(
          `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(arxivId)}`,
          { signal: controller.signal, cache: "no-store" }
        );
        clearTimeout(timer);

        if (!res.ok) {
          return NextResponse.json(
            { error: "arXiv lookup failed. Please enter details manually." },
            { status: 502 }
          );
        }

        const xml = await res.text();
        const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/i);
        if (!entryMatch) {
          return NextResponse.json(
            { error: "No arXiv paper found for that ID." },
            { status: 404 }
          );
        }

        const entry = entryMatch[1];
        const titleRaw = entry.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "";
        const summaryRaw = entry.match(/<summary>([\s\S]*?)<\/summary>/i)?.[1] ?? "";
        const publishedRaw = entry.match(/<published>([\s\S]*?)<\/published>/i)?.[1] ?? "";
        const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi)];

        const title = decodeXmlEntities(stripTags(titleRaw));
        const abstract = decodeXmlEntities(stripTags(summaryRaw));
        const authors = formatAuthorsForLimit(
          authorMatches
            .map((m) => decodeXmlEntities(stripTags(m[1])))
            .filter(Boolean)
        );
        const yearMatch = publishedRaw.match(/^(\d{4})/);
        const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : new Date().getFullYear();
        const sourceUrl = `https://arxiv.org/abs/${arxivId}`;
        const inferredDoi = `10.48550/arXiv.${arxivId.replace(/v\d+$/i, "")}`;

        if (!title) {
          return NextResponse.json(
            { error: "arXiv entry had no title. Please enter manually." },
            { status: 404 }
          );
        }

        const bibtex = generateBibtex({
          title,
          authors: authors || "Unknown",
          year,
          doi: inferredDoi,
          sourceUrl,
        });

        return NextResponse.json({
          title,
          authors: authors || "Unknown",
          year,
          doi: inferredDoi,
          sourceUrl,
          abstract,
          bibtex,
        });
      } catch {
        clearTimeout(timer);
        return NextResponse.json(
          { error: "arXiv API unreachable. Falling back to manual entry." },
          { status: 504 }
        );
      }
    }

    if (doi) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(
          `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
          {
            signal: controller.signal,
            headers: {
              Accept: "application/json",
              "User-Agent": "NeuralResearchLab/1.0 (mailto:lab@neural.local)",
            },
            cache: "no-store",
          }
        );
        clearTimeout(timer);

        if (!res.ok) {
          return NextResponse.json(
            { error: "Crossref could not resolve that DOI. Enter details manually." },
            { status: 404 }
          );
        }

        const json = (await res.json()) as {
          message?: {
            title?: string[];
            author?: Array<{ given?: string; family?: string; name?: string }>;
            published?: { "date-parts"?: number[][] };
            "published-print"?: { "date-parts"?: number[][] };
            "published-online"?: { "date-parts"?: number[][] };
            abstract?: string;
            URL?: string;
          };
        };

        const msg = json.message;
        if (!msg) {
          return NextResponse.json(
            { error: "Empty Crossref response." },
            { status: 404 }
          );
        }

        const title = stripTags(msg.title?.[0] ?? "");
        const authors = formatAuthorsForLimit(
          (msg.author ?? [])
            .map((a) => {
              if (a.family && a.given) return `${a.family}, ${a.given}`;
              return a.name ?? a.family ?? "";
            })
            .filter(Boolean)
        );
        const year =
          msg.published?.["date-parts"]?.[0]?.[0] ??
          msg["published-print"]?.["date-parts"]?.[0]?.[0] ??
          msg["published-online"]?.["date-parts"]?.[0]?.[0] ??
          new Date().getFullYear();
        const abstract = msg.abstract ? stripTags(msg.abstract) : "";
        const sourceUrl = msg.URL ?? `https://doi.org/${doi}`;
        const bibtex = generateBibtex({
          title: title || doi,
          authors: authors || "Unknown",
          year,
          doi,
          sourceUrl,
        });

        return NextResponse.json({
          title: title || doi,
          authors: authors || "Unknown",
          year,
          doi,
          sourceUrl,
          abstract,
          bibtex,
        });
      } catch {
        clearTimeout(timer);
        return NextResponse.json(
          { error: "Crossref API unreachable. Falling back to manual entry." },
          { status: 504 }
        );
      }
    }

    return NextResponse.json(
      {
        error:
          "Unrecognized identifier. Enter a DOI (10.xxxx/...), arXiv ID (2305.12345), or URL — or fill fields manually below.",
      },
      { status: 422 }
    );
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    const status =
      code === "UNAUTHENTICATED"
        ? 401
        : code === "WORKSPACE_NOT_FOUND"
          ? 404
          : 403;
    return NextResponse.json(
      { error: mapWorkspaceAuthError(err, "Unauthorized.") },
      { status }
    );
  }
}

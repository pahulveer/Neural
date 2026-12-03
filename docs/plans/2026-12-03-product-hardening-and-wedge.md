# NEURAL Product Hardening & Wedge Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Turn the current prototype into a defensible niche product by making it portable and tested, then going deep on one wedge — peer-reviewed research artifacts — instead of adding broad features.

**Architecture:** Four phases in strict order: (0) hardening and proof, (1) full data portability, (2) the review-artifact wedge, (3) one external integration. Every phase ends with `npm run lint`, `npx tsc --noEmit --incremental false`, and a passing test suite. No new feature starts until Phase 0 is green.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Drizzle ORM + libSQL/SQLite, Zod, Vitest (new), `@upstash/redis` (new, optional adapter), undici (already present).

---

## Ground rules for the implementing agent

- Work in a dedicated worktree. Do not commit to `main` directly.
- One task at a time. Run the named command, read the actual output, then proceed.
- TDD: write the failing test, watch it fail, write minimal implementation, watch it pass, commit.
- Exact file paths below are relative to the repo root (`C:\Git\Neural`).
- If a command output differs from what is stated, stop and report — do not "fix" the test to pass.
- Never change design tokens, the neo-skeuo primitives, or the existing UI language while doing this work.

---

# Phase 0 — Hardening and proof

## Task 1: Install the test harness

**Files:**
- Modify: `package.json`
- Create: `vitest.config.ts`
- Create: `tests/setup.ts`
- Create: `tests/lib/utils.test.ts`

**Step 1: Add dev dependencies**

Run:
```bash
npm install -D vitest@^3 jsdom@^25 @testing-library/react@^16
```

Expected: `package.json` devDependencies contain `vitest`, `jsdom`, `@testing-library/react`.

**Step 2: Add scripts to `package.json`**

Replace the `"scripts"` block with:
```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint",
  "test": "vitest run",
  "test:watch": "vitest",
  "db:push": "drizzle-kit push",
  "db:seed": "tsx src/db/seed.ts"
}
```

**Step 3: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
```

**Step 4: Create `tests/setup.ts`**

```ts
// Shared test setup. Keep empty until a global stub is genuinely needed.
export {};
```

**Step 5: Write the first failing test**

Create `tests/lib/utils.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { createId, sanitizeRedirect } from "@/lib/utils";

describe("sanitizeRedirect", () => {
  it("keeps local absolute paths", () => {
    expect(sanitizeRedirect("/w/ws-1/board")).toBe("/w/ws-1/board");
  });

  it("rejects external and protocol-relative URLs", () => {
    expect(sanitizeRedirect("https://evil.example")).toBe("/projects");
    expect(sanitizeRedirect("//evil.example")).toBe("/projects");
    expect(sanitizeRedirect("/\\evil.example")).toBe("/projects");
  });

  it("defaults to /projects", () => {
    expect(sanitizeRedirect(null)).toBe("/projects");
  });
});

describe("createId", () => {
  it("uses a UUID suffix and is collision resistant", () => {
    const a = createId("task");
    const b = createId("task");
    expect(a).toMatch(/^task-[0-9a-f-]{36}$/);
    expect(a).not.toBe(b);
  });
});
```

**Step 6: Run test to verify it passes**

Run: `npm test`
Expected: all 5 tests PASS. If they fail because the functions do not exist, the repo is not at the expected commit — stop and report.

**Step 7: Commit**

```bash
git add package.json package-lock.json vitest.config.ts tests
git commit -m "test: add vitest harness and smoke tests"
```

---

## Task 2: Fix the resolver/save contract (live bug A1)

**Files:**
- Modify: `src/lib/citations.ts`
- Modify: `src/app/api/references/lookup/route.ts`
- Create: `tests/lib/citations.test.ts`

**Step 1: Write the failing test**

Create `tests/lib/citations.test.ts`:
```ts
import { describe, expect, it } from "vitest";
import { truncateAuthors } from "@/lib/citations";

describe("truncateAuthors", () => {
  const long = "Jumper, John, Evans, Richard, Pritzel, Alexander, Green, Tim, Figurnov, Michael, Ronneberger, Olaf, Tunyasuvunakool, Kathryn, Bates, Russ, Zidek, Augustin, Pota, Anna, Bridgland, Alex, Meyer, Clemens";

  it("keeps short author strings unchanged", () => {
    expect(truncateAuthors("Bricken, T., Templeton, A.")).toBe("Bricken, T., Templeton, A.");
  });

  it("caps output at 400 characters", () => {
    const out = truncateAuthors(long);
    expect(out.length).toBeLessThanOrEqual(400);
    expect(out).toContain("et al.");
  });

  it("never returns an empty string for non-empty input", () => {
    expect(truncateAuthors("A very long single surname that repeats ".repeat(30)).length).toBeGreaterThan(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npm test -- tests/lib/citations.test.ts`
Expected: FAIL — `truncateAuthors` is not exported.

**Step 3: Write minimal implementation**

Append to `src/lib/citations.ts`:
```ts
/** Zod on the save action caps authors at 400 chars; keep resolver output compatible. */
export function truncateAuthors(authors: string, max = 400): string {
  const clean = authors.trim();
  if (clean.length <= max) return clean;
  const marker = ", et al.";
  const cut = Math.max(1, max - marker.length);
  const head = clean.slice(0, cut);
  const lastComma = head.lastIndexOf(",");
  const safeHead = lastComma > 0 ? head.slice(0, lastComma) : head;
  return `${safeHead}${marker}`.slice(0, max);
}
```

**Step 4: Run test to verify it passes**

Run: `npm test`
Expected: all tests PASS.

**Step 5: Apply it in the lookup route**

In `src/app/api/references/lookup/route.ts`, import `truncateAuthors` alongside `generateBibtex`, then wrap both author joins:
- around line 415-418 (arXiv): `const authors = truncateAuthors(authorMatches...join(", "))`
- around line 508 (Crossref/GitHub): `const authors = truncateAuthors(<existing join>)`

Expected: `npm run lint` clean, `npx tsc --noEmit --incremental false` clean.

**Step 6: Commit**

```bash
git add src/lib/citations.ts src/app/api/references/lookup/route.ts tests/lib/citations.test.ts
git commit -m "fix(references): cap resolver authors to save-schema limit"
```

---

## Task 3: Restore the initial milestone (live bug A2)

**Files:**
- Create: `src/lib/workspace-init.ts`
- Modify: `src/app/actions/workspace.ts`
- Create: `tests/lib/workspace-init.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { buildInitialMilestone } from "@/lib/workspace-init";

describe("buildInitialMilestone", () => {
  it("returns one ordered, incomplete milestone for a workspace", () => {
    const row = buildInitialMilestone("ws-1", "m-1");
    expect(row).toEqual({
      id: "m-1",
      workspaceId: "ws-1",
      title: "Define research question and success criteria",
      completed: false,
      order: 1,
    });
  });
});
```

**Step 2: Run test — expect FAIL** (`buildInitialMilestone` not exported).

**Step 3: Implement**

Create `src/lib/workspace-init.ts`:
```ts
import type { milestones } from "@/db/schema";

export function buildInitialMilestone(
  workspaceId: string,
  id: string
): typeof milestones.$inferInsert {
  return {
    id,
    workspaceId,
    title: "Define research question and success criteria",
    completed: false,
    order: 1,
  };
}
```

**Step 4: Wire into the action**

In `src/app/actions/workspace.ts`:
- import `milestones` from `@/db/schema`
- import `buildInitialMilestone` from `@/lib/workspace-init`
- immediately after the `workspaceMembers` insert (currently ends at line 69), insert the milestone:
```ts
await db.insert(milestones).values(
  buildInitialMilestone(workspaceId, createId("ms"))
);
```

**Step 5: Verify**

Run: `npm test && npm run lint && npx tsc --noEmit --incremental false`
Expected: all green.

**Step 6: Commit**

```bash
git add src/lib/workspace-init.ts src/app/actions/workspace.ts tests/lib/workspace-init.test.ts
git commit -m "fix(workspace): seed an initial milestone on creation"
```

---

## Task 4: Make rate limiting deployment-safe (carried N1)

**Files:**
- Modify: `src/lib/rate-limit.ts`
- Create: `src/lib/rate-limit-store.ts`
- Create: `tests/lib/rate-limit.test.ts`

**Step 1: Write failing tests**

```ts
import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/lib/rate-limit-store";

describe("memory rate-limit store", () => {
  it("allows up to the limit then denies", () => {
    const store = createMemoryStore();
    for (let i = 0; i < 3; i++) {
      expect(store.take("u:1", 3, 60_000, 1000).allowed).toBe(true);
    }
    const denied = store.take("u:1", 3, 60_000, 1000);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("expires old entries", () => {
    const store = createMemoryStore();
    store.take("u:2", 1, 1000, 0);
    expect(store.take("u:2", 1, 1000, 2000).allowed).toBe(true);
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement the store abstraction**

Create `src/lib/rate-limit-store.ts`:
```ts
export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimitStore {
  take(key: string, limit: number, windowMs: number, now: number): RateLimitResult;
}

export function createMemoryStore(): RateLimitStore {
  const buckets = new Map<string, number[]>();
  return {
    take(key, limit, windowMs, now) {
      const cutoff = now - windowMs;
      const active = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
      if (active.length >= limit) {
        const retry = Math.max(1000, (active[0] ?? now) + windowMs - now);
        buckets.set(key, active);
        return { allowed: false, retryAfterSeconds: Math.ceil(retry / 1000) };
      }
      active.push(now);
      buckets.set(key, active);
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}
```

Rewrite `src/lib/rate-limit.ts` to delegate to a selected store:
```ts
import { createMemoryStore, type RateLimitStore } from "@/lib/rate-limit-store";

let store: RateLimitStore = createMemoryStore();

export function setRateLimitStore(next: RateLimitStore): void {
  store = next;
}

export function checkRateLimit(key: string, limit: number, windowMs: number) {
  return store.take(key, limit, windowMs, Date.now());
}
```

**Step 4: Add the production adapter (optional but required before ship)**

Add `@upstash/redis`, create `src/lib/rate-limit-upstash.ts` implementing `RateLimitStore` with `INCR` + `EXPIRE` + `TTL`, and select it in `src/lib/rate-limit.ts` when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are present. If they are absent in production, log a single warning that limits are process-local.

**Step 5: Verify and commit**

```bash
npm test && npm run lint && npx tsc --noEmit --incremental false
git add src/lib/rate-limit.ts src/lib/rate-limit-store.ts src/lib/rate-limit-upstash.ts tests/lib/rate-limit.test.ts package.json package-lock.json
git commit -m "fix(rate-limit): pluggable store with shared production adapter"
```

---

## Task 5: Reuse proxy agents (carried N2)

**Files:**
- Modify: `src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts`
- Create: `tests/lib/agent-cache.test.ts`

**Step 1: Write a failing test for the cache key**

```ts
import { describe, expect, it } from "vitest";
import { agentCacheKey } from "@/lib/agent-cache";

describe("agentCacheKey", () => {
  it("is stable for the same hostname and pinned addresses", () => {
    const a = [{ address: "1.1.1.1", family: 4 as const }];
    expect(agentCacheKey("example.com", a)).toBe(agentCacheKey("example.com", a));
  });

  it("differs when the pinned address changes", () => {
    expect(agentCacheKey("example.com", [{ address: "1.1.1.1", family: 4 as const }]))
      .not.toBe(agentCacheKey("example.com", [{ address: "8.8.8.8", family: 4 as const }]));
  });
});
```

**Step 2: Run — expect FAIL.**

**Step 3: Implement `src/lib/agent-cache.ts`**

```ts
export interface PinnedAddress { address: string; family: 4 | 6 }

export function agentCacheKey(hostname: string, addresses: PinnedAddress[]): string {
  return `${hostname.toLowerCase()}|${addresses
    .map((a) => `${a.family}:${a.address.toLowerCase()}`)
    .sort()
    .join(",")}`;
}
```

**Step 4: Use a bounded agent cache in the route**

Replace `const agent = new Agent({...})` with a cached lookup:
```ts
const key = agentCacheKey(targetHostname, pinnedAddresses);
const agent = getCachedAgent(key, () => new Agent({ connect: { lookup: ...existing callback... } }));
```
Keep the `lookup` callback exactly as it is (hostname mismatch + pinned addresses). Remove `await agent.close()` from `finally`. Cap the cache at 100 entries with a 60s TTL; close evicted agents.

**Step 5: Verify, manual smoke, commit**

Run tests and lint/tsc, then in the browser send two requests to `https://example.com` in API Lab and confirm both return 200.

```bash
git add src/lib/agent-cache.ts src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts tests/lib/agent-cache.test.ts
git commit -m "perf(api-lab): cache pinned undici agents"
```

---

## Tasks 6–9: Polish bundle (one commit each)

Each task: write a small test where a pure function exists, otherwise use the manual check stated. Keep commits separate.

- **Task 6 — Progressbar accessible name.** Modify `src/components/ui/NeoProgress.tsx` to accept `label?: string` and set `aria-label={label}`. Pass `"Milestone progress"` from `src/app/w/[workspaceId]/page.tsx`, `src/components/workspace/PrintReportClient.tsx` and `src/components/projects/ProjectsHubClient.tsx`. Verify with `npm run lint` and Lighthouse: Accessibility 100, no `aria-progressbar-name`.
- **Task 7 — Pluralization.** Add `plural(count, singular, plural = singular + "s")` to `src/lib/utils.ts`, test it, and use it in the graph header, references header, notes header and projects cards. Verify live: "1 node", "1 source", "0 sources".
- **Task 8 — Palette search state.** In `src/components/layout/CommandPaletteModal.tsx`, keep a `searching` boolean tied to the in-flight fetch; while true show `"Searching…"` and hide the "No matching commands…" empty state. Verify live: typing shows a neutral searching state, then results.
- **Task 9 — Clear stale API Lab response.** In `src/components/api-lab/ApiLabClient.tsx`, call `setResponse(null)` on a successful create/update in `handleSave`, and in `startNewRequest`. Verify live: after a blocked URL then a successful save, the response pane is empty.

---

# Phase 1 — Full data portability

## Task 10: Workspace JSON export

**Files:**
- Create: `src/app/api/workspaces/[workspaceId]/export/json/route.ts`
- Create: `tests/lib/workspace-backup.test.ts`
- Modify: `src/lib/workspace-backup.ts` (create it)

**Step 1: Define and test the pure serializer**

Contract: `serializeWorkspace(input)` returns a versioned JSON string; it must round-trip through `parseWorkspaceBackup` without loss for the fields we own, and `parseWorkspaceBackup` must reject malformed data.

Test: build a small fixture with one workspace, one member, one task, one note, one reference, one node, one edge, one comment, one milestone, one endpoint; assert `parseWorkspaceBackup(serializeWorkspace(fixture))` deep-equals a normalized projection; assert an invalid `version` throws.

**Step 2: Implement the serializer/parser in `src/lib/workspace-backup.ts`**

Shape:
```ts
{
  format: "neural-workspace",
  version: 1,
  exportedAt: ISO,
  workspace: {...},
  members: [...],
  milestones: [...],
  tasks: [...],
  comments: [...],
  references: [...],
  notes: [...],
  graphNodes: [...],
  graphEdges: [...],
  apiEndpoints: [...],
}
```
Do **not** include sessions, accounts, verification rows, or password hashes. Use Zod schemas in the parser with `.strict()` on top-level keys.

**Step 3: Implement the GET route**

Mirror `export/markdown/route.ts`: `requireWorkspaceMember`, parallel selects scoped by `workspaceId`, serialize, return with `Content-Type: application/json`, `Content-Disposition: attachment; filename="neural-<slug>-backup.json"`, `Cache-Control: no-store`.

**Step 4: Verify**

Live: call the endpoint while signed in; confirm the JSON contains all created artifacts and no auth/session data. Attempt while signed out → 401.

**Step 5: Commit.**

---

## Task 11: Workspace restore/import

**Files:**
- Create: `src/app/actions/workspace-restore.ts`
- Create: `src/components/workspace/RestoreWorkspaceClient.tsx`
- Modify: `src/components/workspace/WorkspaceSettingsClient.tsx`
- Create: `tests/actions/workspace-restore.test.ts`

**Step 1: Test the merge policy (pure function)**

Contract: `planRestore(backup, existingIds)` returns `{ insert: [...], skip: [...] }` keyed by stable ID, so re-importing the same backup is a no-op (idempotent). Test: importing twice yields zero inserts on the second call.

**Step 2: Implement the action**

`restoreWorkspaceAction({ workspaceId, backup })`:
1. `requireWorkspaceMember(workspaceId, ["LEAD"])`.
2. Parse backup with `parseWorkspaceBackup`; return a friendly error on failure.
3. Run inserts inside `db.transaction`, preserving IDs, with `.onConflictDoNothing()`.
4. `revalidatePath` for `/projects`, `/w/[id]` and every panel.
5. Return `{ ok: true, inserted: number, skipped: number }`.

**Step 3: Add UI**

In `WorkspaceSettingsClient`, add a "Restore from backup" card with a file input (accept `.json`), preview of counts, and a confirm modal that requires typing the workspace name. Use `browser.files.upload` for testing; never a native picker in automation.

**Step 4: Verify**

Create a workspace, add a task and note, export JSON, delete the workspace, recreate it, restore the backup, confirm the task and note reappear with original IDs. Restore twice; second run reports 0 inserted.

**Step 5: Commit.**

---

# Phase 2 — The wedge: peer-reviewed research artifacts

Scope discipline: this phase adds review state and version history to **notes and references only**. Do not touch tasks, graph or API Lab.

## Task 12: Schema for versions and reviews

**Files:**
- Modify: `src/db/schema.ts`
- Create: `tests/db/review-state.test.ts`

**Step 1: Define the transitions as a pure function and test them**

```ts
export type ReviewStatus = "draft" | "in_review" | "approved" | "changes_requested";
export function nextReviewStatus(current: ReviewStatus, decision: "submit" | "approve" | "request_changes"): ReviewStatus
```
Tests: draft→submit→in_review; in_review→approve→approved; in_review→request_changes→changes_requested; approved→submit→in_review; invalid transition returns current unchanged.

**Step 2: Extend the schema**

- Add a `reviewStatus` text enum column (`draft` | `in_review` | `approved` | `changes_requested`, default `"draft"`) to `notes` and `references`.
- Add `artifactVersions` table: `id`, `workspaceId`, `artifactType` (`note`|`reference`), `artifactId`, `version` integer, `title`, `body`, `metadataJson`, `createdBy`, `createdAt`, unique index on (`artifactId`, `version`).
- Add `reviewDecisions` table: `id`, `workspaceId`, `artifactType`, `artifactId`, `version`, `decision` enum, `note`, `reviewerUserId`, `createdAt`.
- Add relations for both.
- Run `npm run db:push` locally.

**Step 3: Verify and commit.**

---

## Task 13: Version + review actions

**Files:**
- Create: `src/app/actions/artifact-review.ts`
- Create: `tests/actions/artifact-review.test.ts`

Actions (all use `requireWorkspaceMember` and workspace-scoped writes):
- `saveArtifactVersion({ workspaceId, artifactType, artifactId, title, body, metadata })` — insert version N+1, update the artifact.
- `submitForReview({ workspaceId, artifactType, artifactId })` — role LEAD/DEVELOPER/RESEARCHER.
- `decideReview({ workspaceId, artifactType, artifactId, decision, note })` — role LEAD/REVIEWER, records `reviewDecisions` and sets status via `nextReviewStatus`.
- `listArtifactHistory({ workspaceId, artifactType, artifactId })` — versions + decisions ordered by version.

Tests cover the pure status transitions and the authorization matrix using mocked `requireWorkspaceMember`.

Commit.

---

## Task 14: Review UI in Notes and References

**Files:**
- Modify: `src/components/notes/LabNotesClient.tsx`
- Modify: `src/components/references/ReferencesVaultClient.tsx`
- Create: `src/components/workspace/ArtifactReviewPanel.tsx`

Add a compact review strip: status badge, "Submit for review" for editors, Approve / Request changes for LEAD/REVIEWER, and a collapsible history list (version number, author, timestamp, note). Keep it inside the existing card/drawer visual language; no new design tokens.

Verify live: create note → submit → approve → history shows both events; reviewer sees read-only editor but active review controls.

Commit.

---

## Task 15: Manuscript export includes the review trail

**Files:**
- Modify: `src/app/api/workspaces/[workspaceId]/export/markdown/route.ts`
- Modify: `src/components/workspace/PrintReportClient.tsx`

Append an "Artifact review history" section listing approved versions with reviewer notes, and include review status next to each note/reference. Verify via the export endpoint and print page.

Commit.

---

# Phase 3 — One integration

## Task 16: BibTeX bulk import

**Files:**
- Create: `src/lib/bibtex-import.ts`
- Create: `src/app/actions/references-import.ts`
- Modify: `src/components/references/ReferencesVaultClient.tsx`
- Create: `tests/lib/bibtex-import.test.ts`

**Step 1: Test the parser**

Fixture: two `@article` entries with `title`, `author`, `year`, `doi`, `url`. Assert two parsed records; assert malformed input returns a clear error rather than throwing; assert duplicate DOIs are flagged.

**Step 2: Implement the parser** in `src/lib/bibtex-import.ts` using a small, deterministic parser (no new dependency for v1).

**Step 3: Action + UI**

`importReferencesAction({ workspaceId, entries })` requires editor role, filters duplicates against existing DOIs, inserts inside a transaction, returns `{ imported, skipped }`. Add a "Import BibTeX" button in the References header opening a modal with a textarea and a preview table before commit.

**Step 4: Verify**

Paste a two-entry BibTeX file, preview shows 2 rows, import creates 2 references, re-import reports 2 skipped.

**Step 5: Commit.**

---

# Explicit cuts (do not build in this plan)

- Real-time collaborative editing / CRDT.
- AI summaries, chat over notes, auto-tagging.
- Mobile/native app.
- Plugin system, themes, billing, public API.
- A second design language or theme pack.
- Extending the wedge to tasks, graph or API Lab.

# Definition of done for v1

1. `npm test`, `npm run lint`, and `npx tsc --noEmit --incremental false` all pass on a clean checkout.
2. A fresh account can create a workspace, complete one reviewed artifact, export a JSON backup, restore it, and export a manuscript — without reading docs.
3. Lighthouse Accessibility is 100 on the dashboard.
4. No known bug from `full-audit-report.md` remains open.
5. All commits in this plan are merged; no worktree left behind.

# Success signals to watch after shipping

- % of workspaces with at least one submitted review in week 1.
- % of users who export a backup (portability is a trust signal).
- Retention of workspaces created by a fresh account past day 7.
- Cold-start p95 of `/api/sync` under 1s after the first request.

---

*End of plan. No source code was changed while writing it.*

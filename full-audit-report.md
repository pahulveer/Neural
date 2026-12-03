# NEURAL — Full Project Analysis & Live Site Audit

**Date:** 2026-12-03
**Role:** UI/UX developer + reviewer
**Repo:** `C:\Git\Neural` at `f13a653` (`main`, clean tree apart from report artifacts)
**Live site:** `https://neural-dun.vercel.app`
**Account used:** `@creberus` (credentials supplied by the owner; password not reproduced here)
**Method:** Static read-only review of the full source tree, plus a live browser walkthrough of every reachable page and flow. No source files were modified. One temporary workspace was created for the walkthrough and **deleted afterwards**; the account was returned to its original "No Workspaces Yet" state.

---

## 1. Executive summary

The deployed app is a coherent, polished research workspace. The command palette, API Lab with an SSRF-hardened proxy, deep links, KaTeX notes, exports and print report all work in the live environment. No console errors were observed on any page, and Lighthouse reports **Accessibility 96 / Best Practices 100 / SEO 100** on the dashboard.

The audit found **2 medium functional bugs**, **1 medium performance observation**, and **5 low-severity polish/accessibility issues**. Nothing blocking or high-severity was found in this pass.

| # | Severity | Finding | Source |
|---|---|---|---|
| A1 | **Medium** | DOI/arXiv resolver produces an authors string longer than the save schema allows — saving fails with a raw Zod error | Live + code |
| A2 | **Medium** | New workspaces have 0 milestones; dashboard, projects and exports show an empty milestone section | Live + code |
| A3 | **Medium** | `/api/.../sync` shows 19s→14s→11s→7s→2s→0.7s response times on first load (cold-start signature) while polling every 4s | Live |
| A4 | Low | Lighthouse: `progressbar` has no accessible name | Live |
| A5 | Low | Pluralization: "1 NODES", "1 SOURCES", "0 SOURCES" | Live |
| A6 | Low | Command palette shows "No matching commands…" while a search is still in flight | Live |
| A7 | Low | Graph inspector overlaps the selected node at narrow widths | Live |
| A8 | Low | API Lab keeps a stale response after saving a new endpoint | Live |

---

## 2. Project analysis (static)

### 2.1 Architecture as it stands

- **Framework:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Framer Motion.
- **Data:** Drizzle ORM over libSQL/SQLite (`local.db` locally, Turso-compatible URL in production). 13 domain tables plus 4 Better Auth tables.
- **Auth:** Better Auth with email/password + username plugin; `requireWorkspaceMember()` centralizes authentication, workspace-existence, membership and role checks.
- **Server actions:** tasks, notes, references, graph, workspace, quick-capture, API Lab. All use Zod validation and workspace-scoped writes.
- **Route handlers:** Better Auth catch-all, reference lookup (Crossref/arXiv/GitHub), user search, command-palette search, workspace sync, API Lab execute proxy, Markdown and BibTeX exports.
- **UI:** a small neo-skeuo design system (`neo-base/raised/inset/pressed`, 1.5px ink borders, tactile lip), plus feature clients for board, graph, notes, references, API Lab, projects, team, settings and print report.
- **State/preferences:** theme, calm mode and OS reduced-motion in `AppProvider`; workspace data from server components with 4s sync polling and `router.refresh()`.
- **Current HEAD fixes:** UUID IDs (`createId`), redirect sanitization, mapped auth errors, focus-trapped/portal modals, DNS-pinned SSRF proxy, in-memory rate limits, typed deep links across panels, export routes and print report.

### 2.2 Verified improvements over earlier reviews

| Earlier finding | Current state |
|---|---|
| Open redirect in login/signup | Fixed — `sanitizeRedirect()` used at `login/page.tsx:16` |
| `Date.now()` ID collisions | Fixed — `createId()` uses `crypto.randomUUID()` |
| Demo credentials on login page | Removed — live login shows no demo hint |
| Modal Escape/backdrop/focus | Fixed — `NeoModal` implements all three |
| Mention deep links ignored query params | Fixed — `@NR-101` opened the task drawer in the live audit |
| Raw auth error strings | Fixed — `mapWorkspaceAuthError()` |
| SSRF via DNS rebinding | Fixed — validated IPs pinned into undici `Agent.connect.lookup` |
| Reviewers executing proxy requests | Fixed — route role allowlist + disabled Send |
| Command-palette stale results | Fixed — results cleared and stale responses discarded |

### 2.3 Remaining static observations

- **A1** — `src/app/api/references/lookup/route.ts:415-418` (arXiv) and the Crossref branch at `:508` join every author into one string with no length cap. `src/app/actions/references.ts:22` enforces `max(400)`. The resolver can therefore emit data the save action rejects.
- **A2** — `src/app/actions/workspace.ts:55-70` inserts the workspace and the membership but no longer inserts an initial milestone. Every downstream surface (dashboard `00 / 00`, projects hub, Markdown export, print report) consequently starts empty.
- **N1 (carried from the re-run report)** — `src/lib/rate-limit.ts` uses a module-level `Map`, so API Lab limits are per process and ineffective across serverless instances.
- **N2 (carried)** — a new undici `Agent` is created and closed per proxy request, preventing connection reuse.
- Minor: `src/app/w/[workspaceId]/error.tsx:37` renders `error.message` directly to the user; acceptable for an error boundary but can expose internals.

---

## 3. Live audit

### 3.1 Method and safety

- Logged in as `@creberus`; the account had no workspaces.
- With the owner's approval, created one workspace (`Audit Sandbox`, code `AUDIT-01`) via the UI, exercised every panel, then **deleted it** via Settings → Delete Workspace. Final state verified: "No Workspaces Yet".
- All actions were UI-driven read/observation except the test workspace and its contents. No network probing beyond the app's own API Lab proxy with public URLs and obviously blocked localhost/private addresses.
- Browser viewport was approximately 772 × 950 CSS px, so screenshots show the tablet/narrow layout.

### 3.2 Page-by-page results

| Page | Result |
|---|---|
| `/login` | Clean sign-in form; no demo credentials; redirected here unauthenticated. Login succeeded. |
| `/projects` | Workspace hub, join field, create modal, pending invites area. Confirmed the new workspace shows `MILESTONES 00 / 00`. |
| Dashboard | "Synced 17s ago" freshness indicator present. Empty-state copy now correctly says "Open Quick Capture → Task". Graph preview empty area is a large blank box with only a small footer label. |
| Board | 4 columns (2×2 at this width), priority + type + assignee filters, New Task modal with type selector. Created `NR-101` (Spec/High), added a comment, moved to In Review, approved → moved to Done with an `[APPROVED]` comment. Character counters visible in the drawer. |
| Graph | Empty canvas with Add Node / Connect / Auto-Layout. Created a hypothesis node linked to `NR-101`; inspector opened with label/type/link fields. Dark mode rendered correctly. Inspector overlaps the node at this width. |
| References | DOI resolver for `10.1038/s41586-021-03819-2` populated title, authors, year, abstract, BibTeX. Save failed until authors were manually shortened (A1). After saving, card renders with Copy BibTeX/APA/IEEE. |
| Notes | Created a note; Markdown + inline/display KaTeX rendered (2 `.katex` nodes); autosave reached "SAVED"; `@NR-101` link opened the task drawer on the board — deep links work. |
| API Lab | Sent `https://example.com` → 200, 62 ms, 577 B, response body/headers rendered. `http://localhost`, `http://127.0.0.1`, and the cloud metadata IP were all blocked with clear messages. Saved an endpoint successfully. |
| Team | Member list, role selector, username search, invite-link generator all present and enabled for LEAD. |
| Settings | Workspace metadata form, preferences, export cards, delete-workspace confirmation with typed name. |
| Exports | `/api/.../export/markdown` → 200 `text/markdown` with proper `Content-Disposition`; `/export/bibtex` → 200 `application/x-bibtex`. Print report renders a clean monochrome document with KaTeX. |
| Command palette | `⌘K` / button opens palette; recent items across all five content types; query "example" returned the saved API endpoint after a brief search. Escape closes it. |
| 404 / error states | `/w/[id]/projects` rendered the workspace 404 card with a return link. Workspace `not-found.tsx` and `error.tsx` exist with retry actions. |

### 3.3 Console, network and quality

- **Console errors:** none on any page.
- **Network:** `/api/sync` returned 200 throughout; server actions returned 200. One expected `net::ERR_ABORTED` on a prefetch while navigating.
- **Performance:** the first four sync polls took ~19s, 14s, 11s and 7s before settling to ~0.7s — a cold-start signature on the deployed runtime (A3). Server actions also took ~3s on first write.
- **Lighthouse (dashboard):** Accessibility **0.96**, Best Practices **1.00**, SEO **1.00**. Single failure: `aria-progressbar-name` — the milestone progress bar has no accessible name (A4).
- **Responsive:** at 772px, dashboard stacks to one column, board to 2×2, graph toolbar wraps above the canvas. No horizontal overflow (`scrollWidth === clientWidth` on the dashboard).

---

## 4. Detailed findings

### A1 — Resolver output exceeds the save validation limit — Medium
**Evidence (live):** resolving the AlphaFold DOI filled Authors with ~441 characters. Save returned `{ ok: false, error: "Too big: expected string to have <=400 characters" }`; the modal stayed open. After manually shortening the authors, the save succeeded.
**Cause:** `lookup/route.ts` joins all authors; `actions/references.ts:22` caps authors at 400.
**Fix:** truncate the resolved author list to fit (e.g. first N authors + "et al." to ≤400 chars) in the lookup route, and return a friendly validation message in the modal.

### A2 — New workspaces have no milestones — Medium
**Evidence (live and code):** projects hub and dashboard both show `00 / 00`; Markdown export says "_No milestones recorded_"; print report says the same. `createWorkspaceAction` inserts only workspace + membership.
**Fix:** either restore an initial milestone insert (as in the original seed flow) or remove milestone sections from new-workspace surfaces until milestones are created explicitly.

### A3 — Cold-start latency on sync polling — Medium (performance)
**Evidence (live):** `/api/sync` durations 19231 ms → 14604 ms → 11519 ms → 7522 ms → 2595 ms → 779 ms over consecutive 4s polls.
**Fix:** investigate cold starts / DB connection warm-up; consider reducing poll frequency, using a shared DB client, or gating refresh on visibility with backoff.

### A4 — Progress bar has no accessible name — Low
**Evidence:** Lighthouse `aria-progressbar-name`; `NeoProgress` sets `role="progressbar"` and values but no `aria-label`.
**Fix:** accept an `aria-label` prop and pass e.g. "Milestone progress".

### A5 — Pluralization — Low
**Evidence:** live text showed "1 NODES", "1 SOURCES", "0 SOURCES", "1 NOTES".
**Fix:** simple singular/plural helper in the affected headings and badges.

### A6 — Palette empty state during search — Low
**Evidence:** typing "example" immediately showed "No matching commands or workspace items found." together with "SEARCHING…" before results arrived.
**Fix:** show a neutral "Searching…" state and reserve the empty state for a completed query with zero results.

### A7 — Graph inspector occludes the selected node — Low
**Evidence:** at 772px the right-hand inspector covered most of the selected node card; only part of the label was readable.
**Fix:** dock the inspector below the canvas on narrow viewports or offset the viewport when it opens.

### A8 — Stale response after saving an endpoint — Low
**Evidence:** after saving, the response pane still showed the previous `400 PROXY ERROR` from a blocked URL test.
**Fix:** clear `response` on a successful create/update, or on endpoint switch.

---

## 5. What is working well

- Authentication flow, session persistence and redirects are clean; the login page no longer leaks demo credentials.
- Every surface is reachable, with no runtime console errors.
- Board workflow (create → edit → comment → review → approve) works end to end with visible feedback.
- Deep links between notes, tasks, references and graph nodes now resolve correctly.
- KaTeX rendering, autosave status and the mention picker work in the real environment.
- API Lab proxy works for public URLs and blocks localhost, loopback, link-local and metadata addresses with clear messages.
- Exports and the print-ready report produce well-formed files/documents.
- Command palette is fast, grouped and keyboard operable.
- Dark mode applies consistently and persists to `localStorage`.
- NeoModal implements Escape, backdrop dismissal, focus trap and focus restoration.
- Lighthouse Best Practices and SEO are perfect; Accessibility is 96 with one small fix pending.

---

## 6. Recommended next steps

1. Fix A1 (truncate resolved authors) and A2 (initial milestone or remove empty sections).
2. Investigate A3 cold starts and reduce the initial sync burst.
3. Add `aria-label` to `NeoProgress` and pluralization helper (A4, A5).
4. Address A6–A8 as polish.
5. Replace the in-memory rate limiter with a shared atomic store (N1) and reuse undici agents (N2) from the earlier re-run report.
6. Add a small test suite for the resolver/save contract, milestone creation and deep-link routing.

---

## 7. Cleanup confirmation

The temporary `Audit Sandbox` workspace (and its task, note, reference, graph node and saved endpoint) was deleted through the Settings UI. Final verified state on `/projects`: **"No Workspaces Yet"**. No pre-existing user data was modified or removed.

---

*End of report. No source files were changed; this document is the only artifact created in this pass.*

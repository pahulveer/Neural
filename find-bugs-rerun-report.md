# NEURAL — Bug Hunt Re-Run Report: Commit `f13a653`

**Date:** 2026-12-03
**Role:** Read-only security/code reviewer (`@find-bugs` workflow, re-run)
**Target:** Commit `f13a653` — *"fix: harden API Lab proxy and fix command palette stale results (F1-F7)"* — 294 insertions across 7 files, including a new `src/lib/rate-limit.ts` and the `undici` dependency.
**Reason for re-run:** The previous report's findings were addressed by this follow-up commit. This pass verifies each fix and audits the fixes for regressions.
**Checks:** `npx tsc --noEmit --incremental false` — clean. `npm run lint` — clean. Runtime `node -v` — v24.20.0 (satisfies undici 8's `>=22.19.0` engine requirement). `node_modules/undici` present.
**Files changed by this review:** none. This document is the only new artifact.

---

## 1. Verdict

**Six of the seven original findings are fully fixed. One is partially fixed. The fixes themselves introduce two minor issues; no new high-severity defect was found.**

| Original finding | Status | Evidence |
|---|---|---|
| F1 — DNS-rebinding SSRF | **Fixed** | DNS resolved once; validated IPs pinned into a custom undici `Agent` `connect.lookup`; hostname mismatch rejected. |
| F2 — REVIEWER can execute proxy requests | **Fixed** | Route now requires `LEAD`/`DEVELOPER`/`RESEARCHER`; UI disables Send and shows a read-only badge; `⌘Enter` guarded by `canEdit`. |
| F3 — No rate limiting | **Partially fixed** | In-memory per-user (20/min) and per-workspace (60/min) limits with `Retry-After`. Process-local only — ineffective across serverless instances. See N1. |
| F4 — Header CR/LF unhandled 500 | **Fixed** | Zod refinements reject CR/LF/NUL and invalid names; construction wrapped in try/catch returning 400. |
| F5 — Raw upstream error echoed | **Fixed** | Errors mapped to safe messages; details logged server-side only. |
| F6 — False-success delete | **Fixed** | `.returning()` + empty-result check returns `"Endpoint not found."` |
| F7 — Stale palette results | **Fixed** | Results cleared on input change and on close; stale responses ignored via `latestQueryRef`. |

---

## 2. New findings

### N1 — Rate limiting is process-local — **Medium** (partial fix of F3)

**File:** `src/lib/rate-limit.ts:1-42`, used by `execute/route.ts:242-276`

**Problem**
The limiter stores timestamps in a module-level `Map`. Limits are therefore per Node process. On a multi-instance or serverless deployment — which this app appears to target, given `preferredRegion = "bom1"` on the routes — each warm instance has its own bucket, so the effective global limit is `instances × 20/min` per user and `instances × 60/min` per workspace. There is no shared store or atomic increment.

**Evidence**
`const buckets = new Map<string, number[]>();` at line 1; no Redis/KV/Durable Object backend. The check-and-push at lines 24-40 is synchronous and only correct within a single JS event loop.

**Fix**
Move counters to a shared store with atomic operations (Upstash Redis, Vercel KV, Turso, or a Durable Object). Keep the in-memory implementation only as a local-dev fallback. Alternatively, enforce quotas at the edge/WAF layer.

**References**
OWASP A04:2021 Insecure Design; CWE-770.

---

### N2 — A new undici `Agent` is created per request — **Low** (performance)

**File:** `execute/route.ts:343-364`, closed at line 483

**Problem**
A fresh `Agent` is constructed for every proxy call and closed in `finally`. This prevents connection reuse (keep-alive) and adds allocation/teardown overhead on each request. It is not a correctness bug, but it undermines throughput precisely where the rate limiter now caps request volume.

**Fix**
Create one shared `Agent` per validated destination set (or per origin) and reuse it; alternatively use a single dispatcher with a custom `lookup` that validates against the request-scoped pinned addresses via `AsyncLocalStorage`.

---

## 3. Fix-by-fix verification detail

### F1 — DNS pinning
`assertSafeTargetUrl()` now returns `{ url, hostname, addresses }`. For IP-literal URLs it returns the single literal address; for hostnames it uses `dns.lookup(..., { all: true })` and validates every record. The undici `Agent` at line 343 supplies `connect.lookup`, which:
- rejects any hostname that does not match the validated target (`SSRF_HOSTNAME_MISMATCH`),
- returns the full pinned address array when `options.all` is requested,
- otherwise returns the first validated address and family.

`undiciFetch` is called with `dispatcher: agent` at line 367, and `redirect: "error"` remains. The TOCTOU window between validation and connection is closed. The `finally` block closes the agent.

### F2 — Role enforcement
The route calls `requireWorkspaceMember(workspaceId, ["LEAD","DEVELOPER","RESEARCHER"])` (line ~234) and captures `user.id` for audit logging. `ApiLabClient.handleSend()` now returns early when `!canEdit`, the Send button is `disabled={!canEdit || sending}` with an explanatory title, a read-only `NeoBadge` is shown, and the `⌘Enter` handler checks `canEdit`.

### F3 — Rate limits
`checkRateLimit("api-lab:user:<id>", 20, 60_000)` and `checkRateLimit("api-lab:ws:<id>", 60, 60_000)` run after authentication and before body parsing / DNS resolution. Denials return 429 with `Retry-After`. See N1 for the deployment caveat.

### F4 — Header validation
`key` must contain no CR/LF/NUL (plus an optional token regex check); `value` must contain no CR/LF/NUL. Header construction is wrapped in try/catch returning `{ error: "Invalid request header." }` with status 400.

### F5 — Error handling
Known classes map to: timeout → 504, redirect → 400, hostname mismatch → 400, ENOTFOUND/EAI_AGAIN → 502, everything else → generic 502. Raw errors go to `console.error` only. Success and failure both emit a structured `console.info` audit record with workspace, user, method, hostname, status and duration.

### F6 — Delete result
`db.delete(...).returning({ id })` replaces the discarded result; an empty array returns `{ ok: false, error: "Endpoint not found." }`.

### F7 — Palette staleness
`EMPTY_RESULTS` constant reused for initial state, close, and input change. `latestQueryRef` is updated synchronously in `onChange` and in an effect; responses whose `data.query` no longer matches are discarded before `setResults`.

---

## 4. Updated security checklist (delta)

| Item | Status after fix |
|---|---|
| Injection | Clean — plus header name/value validation added. |
| XSS | Clean — unchanged; `hljs` output only. |
| Authentication | Clean. |
| Authorization / IDOR | Clean — route-level role allowlist added. |
| CSRF | No issue found; cookie flags still unverified. |
| Race conditions | F1 closed via DNS pinning. Minor client race on endpoint switch mid-send remains unraised. |
| Session | No changes. |
| Cryptography | Clean — `crypto.randomUUID()` retained. |
| Information disclosure | F5 closed — raw errors mapped. |
| DoS | F4 closed; F3 partially closed (see N1); 10s timeout and 512 KB cap retained. |
| Business logic | F6 closed. |

---

## 5. Limitations

- F1's fix was verified by code inspection, not by a live DNS-rebinding attack.
- N1's impact depends on deployment topology, which was not inspected.
- No test suite exists to lock in any of these fixes.
- No browser/UI execution was performed.

---

## 6. Recommendation

Address **N1** by replacing the in-memory bucket store with a shared atomic store, then add regression tests for: DNS pinning (hostname mismatch), role denial for reviewers, rate-limit 429 with `Retry-After`, header CRLF rejection, delete-not-found, and palette query staleness. N2 can be deferred.

---

*End of re-run report. No source files were modified.*

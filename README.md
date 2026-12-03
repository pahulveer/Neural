# NEURAL — AI-Powered R&D & Engineering Workspace

**NEURAL** unifies Kanban execution, Obsidian-style lab notes, interactive architecture graphs, citation management, and hardened HTTP API testing in one collaborative workspace backed by Turso/libSQL and the Google Gemini API. Teams can query live project context and execute workspace actions through an agentic AI layer without leaving their flow.

**Live Demo:** [https://neural-dun.vercel.app](https://neural-dun.vercel.app)

[![Next.js](https://img.shields.io/badge/Next.js-16-22211F?style=flat-square&logo=nextdotjs&logoColor=FAF8F4)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-22211F?style=flat-square&logo=react&logoColor=FAF8F4)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-22211F?style=flat-square&logo=typescript&logoColor=FAF8F4)](https://www.typescriptlang.org/)
[![Turso / Drizzle](https://img.shields.io/badge/Turso%20%2F%20Drizzle-0.45.4-22211F?style=flat-square&logo=turso&logoColor=FAF8F4)](https://orm.drizzle.team/)
[![Google Gemini API](https://img.shields.io/badge/Google_Gemini_API-@google%2Fgenai-22211F?style=flat-square&logo=googlegemini&logoColor=FAF8F4)](https://ai.google.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-22211F?style=flat-square&logo=tailwindcss&logoColor=FAF8F4)](https://tailwindcss.com/)

---

## Why NEURAL?

R&D and engineering teams routinely split context across issue trackers, markdown vaults, architecture diagrams, citation managers, and REST clients—creating stale documentation and manual handoffs between research and implementation. **NEURAL** consolidates all five workflows around a single Turso/libSQL workspace schema and layers an agentic **Google Gemini API** assistant on top—reading live tasks, notes, graph nodes, and references to synthesize architectures, extract Kanban tickets, restructure lab notes, and diagnose live API failures in place.

---

## Deep AI Integration (Google Gemini API)

NEURAL integrates **`@google/genai`** (`^3.7.0`) in [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) using **`gemini-4-hydrogen`** by default (overridable via `GEMINI_MODEL`), guarded by `requireWorkspaceMember()`, Zod request/output schemas, 45s request timeouts (`AbortSignal.timeout`), and a 15 req/min per-user sliding-window rate limit.

| Surface | Gemini Capability & Behavior | Key Implementation Files |
| :--- | :--- | :--- |
| **Agentic Workspace Copilot (`✦ Ask AI`)** | Grounded in a live read-only snapshot of workspace `tasks`, `notes`, `graphNodes`, and `references`. Uses native Gemini **Function Calling** (`create_task`, `create_graph_node`, `create_lab_note`, capped at 6 tool calls/turn) with strict RBAC enforcement (`REVIEWER` stays read-only with tool declarations omitted). | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`ask_workspace`), [`src/components/layout/AiCopilotModal.tsx`](src/components/layout/AiCopilotModal.tsx), [`src/components/workspace/WorkspaceShell.tsx`](src/components/workspace/WorkspaceShell.tsx) |
| **Neural Graph Synthesizer (`✦ AI Synthesize`)** | Uses **Structured JSON Outputs** (`responseMimeType: "application/json"`, Zod-validated) to synthesize up to 10 nodes and 15 labeled edges from a prompt or up to 20 recent Lab Notes, arranged by topological tiers and saved atomically inside a Drizzle transaction. | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`generate_graph`), [`src/components/graph/NeuralGraphClient.tsx`](src/components/graph/NeuralGraphClient.tsx) |
| **Lab Notes Intelligence (`✦ AI`)** | Two workflows inside Lab Notes: one-click **task extraction** (`TASK`, `BUG`, `SPEC`, `FEATURE`) pushed straight to the Kanban board, and **Obsidian-style Markdown restructuring** that preserves equations, `[[wikilinks]]`, `#tags`, and `@NR-` / `@ref-` mentions. | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`extract_tasks`, `structure_note`), [`src/components/notes/LabNoteAiModal.tsx`](src/components/notes/LabNoteAiModal.tsx), [`src/components/notes/LabNotesClient.tsx`](src/components/notes/LabNotesClient.tsx) |
| **API Lab Diagnostician (`✦ Analyze`)** | Inspects HTTP method, URL, status code, latency, and response body via Structured JSON Output to summarize payloads, diagnose failures, and generate pre-filled **Bug** tickets for the Task Board. | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`analyze_api_response`), [`src/components/api-lab/ApiLabClient.tsx`](src/components/api-lab/ApiLabClient.tsx) |

---

## Core Workspace Panels & Features

- **01 Dashboard ([`src/app/w/[workspaceId]/page.tsx`](src/app/w/[workspaceId]/page.tsx)):** Displays milestone completion progress (`NeoProgress`), prioritized task queue, embedded `NeuralGraphPreview`, workspace discussion, and sequential visibility-aware sync (`useWorkspaceSync` in [`src/hooks/useWorkspaceSync.ts`](src/hooks/useWorkspaceSync.ts) with 10s base polling, `document.visibilityState` pause, and exponential backoff).
- **02 Task Board ([`src/components/board/KanbanBoardClient.tsx`](src/components/board/KanbanBoardClient.tsx), [`src/app/actions/tasks.ts`](src/app/actions/tasks.ts)):** `@dnd-kit` drag-and-drop Kanban (`backlog`, `in_progress`, `review`, `done`) with engineering types (`Task`, `Bug`, `Spec`, `Feature`), search/priority/type/assignee filters, threaded task comments, and role-gated `In Review → Approved` transitions (`reviewTask` for `LEAD` and `REVIEWER`).
- **03 Neural Graph ([`src/components/graph/NeuralGraphClient.tsx`](src/components/graph/NeuralGraphClient.tsx)):** Interactive `@xyflow/react` canvas supporting 8 node types (`hypothesis`, `paper`, `dataset`, `task`, `service`, `api`, `spec`, `bug`), labeled directional edges, `computeAutoLayout` arrangement, persisted coordinates, and a responsive inspector panel.
- **04 Reference Vault ([`src/components/references/ReferencesVaultClient.tsx`](src/components/references/ReferencesVaultClient.tsx), [`src/app/api/references/lookup/route.ts`](src/app/api/references/lookup/route.ts)):** Automated Crossref (DOI), arXiv XML, and GitHub repository/issue/PR metadata lookup with one-click BibTeX, APA, and IEEE citation formatting ([`src/lib/citations.ts`](src/lib/citations.ts)).
- **05 Lab Notes ([`src/components/notes/LabNotesClient.tsx`](src/components/notes/LabNotesClient.tsx), [`src/components/notes/ObsidianMarkdownPreview.tsx`](src/components/notes/ObsidianMarkdownPreview.tsx)):** Obsidian-style Markdown editor with `[[wikilinks]]` (plus one-click creation for unresolved links), live backlinks & heading outline inspector, `@NR-101` and `@ref-...` deep links, KaTeX math (`remark-math` + `rehype-katex`), `highlight.js` code blocks (`rehype-highlight`), callouts (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, `> [!BUG]`), interactive `- [ ]` checklists, `/` slash-command templates, `#tag` filtering, and `Ctrl+E` / `⌘E` Edit/Reading mode toggle.
- **06 API Lab ([`src/components/api-lab/ApiLabClient.tsx`](src/components/api-lab/ApiLabClient.tsx), [`src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts`](src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts)):** Built-in HTTP client (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) with saved workspace endpoints linked to Neural Graph nodes, JSON response highlighting, and a hardened server-side proxy.
- **07 Team, Settings & Exports:** Workspace RBAC (`LEAD`, `DEVELOPER`, `RESEARCHER`, `REVIEWER`), shareable `/join/[token]` invite links and direct `@username` invites, Markdown (`.md`) and BibTeX (`.bib`) exports, print-ready lab reports (`/w/[workspaceId]/export/print`), and the global **`⌘K` Command Palette** ([`src/components/layout/CommandPaletteModal.tsx`](src/components/layout/CommandPaletteModal.tsx)) searching across tasks, notes, graph nodes, references, and API endpoints.

---

## System Architecture

```mermaid
flowchart TB
  subgraph Client["Client UI (React 19 + Neo-Skeuo Design System)"]
    UI["Workspace Shell & Panels (Dark/Light Themes, Calm Mode)"]
    Sync["useWorkspaceSync (Visibility-Aware Polling)"]
  end

  subgraph Server["Next.js 16 App Router (Server Components, Actions & API Routes - bom1)"]
    SA["Server Actions (workspace, tasks, graph, notes, references, api-lab)"]
    API["Route Handlers (/api/auth, /api/workspaces/[id]/ai, api-lab/execute, search, sync, export)"]
  end

  subgraph Auth["Authentication & Authorization"]
    BA["Better Auth (HttpOnly Session Cookies + Username Plugin)"]
    RBAC["requireWorkspaceMember (LEAD, DEVELOPER, RESEARCHER, REVIEWER)"]
  end

  subgraph Data["Data Layer"]
    DRZ["Drizzle ORM (Parameterized Queries - src/db/schema.ts)"]
    DB[("Turso / libSQL or Local SQLite")]
  end

  subgraph External["External Integrations"]
    GEM["Google Gemini API (@google/genai)"]
    PROXY["Undici DNS-Pinned HTTP Proxy (API Lab)"]
    LOOKUP["Crossref DOI / arXiv XML / GitHub API"]
  end

  UI --> SA
  UI --> API
  Sync --> API
  SA --> RBAC
  API --> RBAC
  RBAC --> BA
  BA --> DRZ
  RBAC --> DRZ
  DRZ --> DB
  API --> GEM
  API --> PROXY
  API --> LOOKUP
```

---

## Security & Engineering Highlights

### SSRF Defense (`src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts`)
- **DNS-Pinned `undici` Agent:** Resolves hostnames once via `dns.lookup(hostname, { all: true, verbatim: true })`, validates every IP, and binds an `undici` `Agent` custom `connect.lookup` handler to those pinned addresses (with hostname mismatch rejection) to prevent DNS rebinding.
- **Network & IP Blocking:** Restricts URLs to `http:` and `https:`, rejects `localhost`, `.localhost`, and `.local`, and blocks private (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), loopback (`127.0.0.0/8`, `::1`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), and IPv4-mapped IPv6 (`::ffff:`) ranges.
- **Header, Redirect & Resource Caps:** Disables redirects (`redirect: "error"`), rejects CR/LF/NUL characters and invalid header names, strips hop-by-hop headers (`host`, `connection`, `cookie`, `transfer-encoding`, etc.), and enforces a **10,000 ms** timeout and **512 KB** streaming response cap.

### RBAC Matrix (`src/lib/workspace-auth.ts`)

| Capability | `LEAD` | `DEVELOPER` | `RESEARCHER` | `REVIEWER` |
| :--- | :---: | :---: | :---: | :---: |
| View workspace, board, graph, references, notes, API lab, exports | Yes | Yes | Yes | Yes |
| Create, edit & drag tasks across columns | Yes | Yes | Yes | No |
| Delete tasks | Any | Own | Own | No |
| Approve or request changes (`reviewTask`) | Yes | No | No | Yes |
| Post task & workspace comments | Yes | Yes | Yes | Yes |
| Create / edit / delete graph nodes, notes, references & API endpoints | Yes | Yes | Yes | No |
| Execute API Lab HTTP proxy (`api-lab/execute`) | Yes | Yes | Yes | No |
| Run Gemini AI Copilot queries (`ask_workspace`) | Read + Tools | Read + Tools | Read + Tools | Read-only |
| Run Gemini AI mutations (`generate_graph`, `extract_tasks`, `structure_note`) | Yes | Yes | Yes | No |
| Manage team roles, invites, workspace settings & deletion | Yes | No | No | No |

### Resilience, Data Integrity & UX
- **Sliding-Window Rate Limiting ([`src/lib/rate-limit.ts`](src/lib/rate-limit.ts)):** Enforces `15 req/min` per user on AI routes and `20 req/min` per user + `60 req/min` per workspace on API Lab proxy execution with `Retry-After` headers.
- **Structured Audit Logging:** API Lab proxy executions emit structured JSON `console.info` events (`event: "api_lab_execute"`, `workspaceId`, `userId`, `method`, `hostname`, `status`, `durationMs`).
- **UUID Primary Keys & Isolation:** All application IDs are generated via `crypto.randomUUID()` (`createId` in [`src/lib/utils.ts`](src/lib/utils.ts)), and database operations are parameterized and scoped by `workspaceId`.
- **Accessible Neo-Skeuo UI:** [`NeoModal`](src/components/ui/NeoModal.tsx) implements `Tab` / `Shift+Tab` focus trapping, `Escape` dismissal, and previous-focus restoration; [`NeoProgress`](src/components/ui/NeoProgress.tsx) provides accessible `progressbar` labeling; and `Calm Mode` honors `prefers-reduced-motion`. In [`full-audit-report.md`](full-audit-report.md), Lighthouse scored **1.00** Best Practices, **1.00** SEO, and **0.96** Accessibility (prior to adding `aria-label` to `NeoProgress`).

---

## Project Structure

```text
src/
├── app/
│   ├── actions/                        # Server Actions (api-lab, graph, notes, quick-capture, references, tasks, workspace)
│   ├── api/
│   │   ├── auth/[...all]/              # Better Auth catch-all route handler
│   │   ├── references/lookup/          # Crossref DOI, arXiv XML & GitHub metadata lookup
│   │   ├── users/search/               # @username search for workspace invites
│   │   └── workspaces/[workspaceId]/
│   │       ├── ai/                     # Google Gemini API handler (Copilot, Graph, Notes, API Lab)
│   │       ├── api-lab/execute/        # DNS-pinned SSRF-safe Undici HTTP proxy
│   │       ├── export/                 # Markdown (.md) & BibTeX (.bib) exports
│   │       ├── search/                 # Global ⌘K Command Palette search API
│   │       └── sync/                   # Workspace presence & change-timestamp polling
│   ├── join/[token]/                   # Shareable invite acceptance route
│   ├── login/ & signup/                # Better Auth authentication pages
│   ├── projects/                       # Multi-workspace hub
│   ├── w/[workspaceId]/                # Scoped workspace routes (dashboard, board, graph, references, notes, api-lab, team, settings, export/print)
│   ├── globals.css                     # Light/Dark Neo-Skeuo CSS tokens & elevation classes
│   └── layout.tsx                      # Root layout, fonts, AppProvider, AppShell
├── components/
│   ├── api-lab/                        # ApiLabClient
│   ├── board/                          # KanbanBoardClient, KanbanColumn, KanbanCard, TaskDetailDrawer
│   ├── dashboard/                      # NeuralGraphPreview
│   ├── graph/                          # NeuralGraphClient, NeoGraphNode, NeoGraphEdge
│   ├── layout/                         # AppShell, AiCopilotModal, CommandPaletteModal, QuickCaptureModal
│   ├── notes/                          # LabNotesClient, LabNoteAiModal, ObsidianMarkdownPreview, obsidian-templates
│   ├── projects/                       # ProjectsHubClient, JoinInviteClient
│   ├── providers/                      # AppProvider (theme, calm mode)
│   ├── references/                     # ReferencesVaultClient
│   ├── ui/                             # NeoAvatar, NeoBadge, NeoButton, NeoCard, NeoInput, NeoModal, NeoProgress, NeoSwitch, NeoToast
│   └── workspace/                      # WorkspaceShell, TeamCollaborationClient, TaskReviewActions, WorkspaceSettingsClient, PrintReportClient
├── db/
│   ├── index.ts                        # @libsql/client + Drizzle ORM instance
│   ├── schema.ts                       # SQLite/Turso tables & Drizzle relations
│   └── seed.ts                         # Local development seed script
├── hooks/
│   └── useWorkspaceSync.ts             # Visibility-aware polling & presence hook
└── lib/
    ├── auth.ts & auth-client.ts        # Better Auth server & React client config
    ├── citations.ts                    # BibTeX, APA & IEEE citation formatters
    ├── obsidian-markdown.ts            # Wikilinks, backlinks, outline, tag & checklist parsers
    ├── rate-limit.ts                   # Sliding-window rate limiter
    ├── utils.ts                        # UUID ID generator, redirect sanitizer, Tailwind helpers
    └── workspace-auth.ts               # getCurrentUser, requireUser, requireWorkspaceMember
```

---

## Local Development & Deployment

### Prerequisites
- **Node.js** 20+ and **npm**
- A **Turso** database (`turso db create`) — or use local SQLite (`file:local.db`) for quick local testing
- A **Google AI Studio** API key (`GEMINI_API_KEY`)

### 1. Configure `.env.local`

Create `.env.local` in the repository root:

```env
# Database: Local SQLite ("file:local.db") or Remote Turso ("libsql://<db>-<org>.turso.io")
DATABASE_URL="file:local.db"
DATABASE_AUTH_TOKEN="your-turso-token"

# Better Auth
BETTER_AUTH_SECRET="your-32-char-random-auth-secret"
BETTER_AUTH_URL="http://localhost:3000"

# Google Gemini API
GEMINI_API_KEY="your-gemini-api-key"
# Optional: defaults to gemini-4-hydrogen
GEMINI_MODEL="gemini-4-hydrogen"
```

> Leave `DATABASE_AUTH_TOKEN=""` when running against local SQLite (`file:local.db`).

### 2. Install, Push Schema & Start Dev Server

```bash
npm install
npx drizzle-kit push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to create an account and launch a workspace.

### 3. Production Verification

```bash
npm run lint
npx tsc --noEmit
npm run build
```

### 4. Vercel Deployment Notes
- Configure `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `GEMINI_API_KEY` (plus optional `GEMINI_MODEL`) in Vercel Project Environment Variables.
- Set `BETTER_AUTH_URL` to your canonical production URL (e.g., `https://neural-dun.vercel.app`); [`src/lib/auth.ts`](src/lib/auth.ts) also trusts `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, and `https://*.vercel.app` origins.
- Workspace layouts and API route handlers pin `export const preferredRegion = "bom1"` to keep compute close to the Turso database region.

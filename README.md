# NEURAL — AI-Powered R&D & Engineering Workspace

**NEURAL** unifies fragmented research and engineering workflows—task triage, architecture mapping, literature citations, Markdown/LaTeX lab notes, and live HTTP endpoint testing—into a single collaborative workspace backed by Turso/SQLite and the Google Gemini API. Teams can plan systems with an agentic AI Copilot, synthesize interactive node graphs from notes, extract Kanban tickets from experiments, and verify APIs behind a hardened proxy without context switching.

**Live Demo:** [https://neural-dun.vercel.app](https://neural-dun.vercel.app)

---

## Deep AI Integration (Google Gemini API)

NEURAL uses the official **`@google/genai`** SDK (`^3.7.0`) targeting **`gemini-4-hydrogen`** by default (configurable via `GEMINI_MODEL`) inside [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts), protected by membership/RBAC checks, Zod schemas, 45s abort timeouts, and a 15 req/min per-user rate limit.

| AI Surface | Capability & Gemini Mechanism | Implementation Paths |
| :--- | :--- | :--- |
| **Agentic Workspace Copilot (`✦ Ask AI`)** | Native Gemini **Function Calling** (`create_task`, `create_graph_node`, `create_lab_note`, up to 6 tool calls/turn) grounded in live Turso workspace state (`tasks`, `notes`, `graphNodes`, `references`) with strict RBAC enforcement (`REVIEWER` stays read-only with tool declarations omitted). | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`ask_workspace`), [`src/components/layout/AiCopilotModal.tsx`](src/components/layout/AiCopilotModal.tsx), [`src/components/workspace/WorkspaceShell.tsx`](src/components/workspace/WorkspaceShell.tsx) |
| **AI Neural Graph Synthesizer (`03 Neural Graph`)** | **Structured JSON Outputs** (`responseMimeType: "application/json"`, Zod-validated) converting prompts or up to 20 recent Lab Notes into connected architecture nodes and labeled edges with topological tier layout, persisted atomically in a Drizzle transaction. | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`generate_graph`), [`src/components/graph/NeuralGraphClient.tsx`](src/components/graph/NeuralGraphClient.tsx) |
| **Lab Notes Intelligence (`05 Lab Notes`)** | One-click **structured task extraction** (`TASK`, `BUG`, `SPEC`, `FEATURE`) pushed directly to the Kanban board, plus **Obsidian-style Markdown restructuring** that preserves equations, `[[wikilinks]]`, `#tags`, and `@NR-` / `@ref-` mentions. | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`extract_tasks`, `structure_note`), [`src/components/notes/LabNoteAiModal.tsx`](src/components/notes/LabNoteAiModal.tsx), [`src/components/notes/LabNotesClient.tsx`](src/components/notes/LabNotesClient.tsx) |
| **API Lab Diagnostician (`06 API Lab`)** | Analyzes live HTTP status, latency, and response payloads via structured JSON output and generates pre-filled **Bug** tickets ready to send to the Kanban Task Board. | [`src/app/api/workspaces/[workspaceId]/ai/route.ts`](src/app/api/workspaces/[workspaceId]/ai/route.ts) (`analyze_api_response`), [`src/components/api-lab/ApiLabClient.tsx`](src/components/api-lab/ApiLabClient.tsx) |

---

## Workspace Modules (01–07 + Global Features)

| Module / Feature | What It Does | Key Files |
| :--- | :--- | :--- |
| **01 Dashboard** | Project overview with milestone progress, prioritized task queue, embedded Neural Graph preview, and workspace-level lab discussion. | [`src/app/w/[workspaceId]/page.tsx`](src/app/w/[workspaceId]/page.tsx), [`src/components/dashboard/NeuralGraphPreview.tsx`](src/components/dashboard/NeuralGraphPreview.tsx) |
| **02 Task Board** | `@dnd-kit` drag-and-drop Kanban (`backlog`, `in_progress`, `review`, `done`) supporting engineering types (`task`, `bug`, `spec`, `feature`), `NR-XXX` codes, threaded comments, and role-gated `In Review → Approved` (`reviewTask`) gates. | [`src/components/board/KanbanBoardClient.tsx`](src/components/board/KanbanBoardClient.tsx), [`src/app/actions/tasks.ts`](src/app/actions/tasks.ts) |
| **03 Neural Graph** | `@xyflow/react` node-edge canvas with 8 node types (`hypothesis`, `paper`, `dataset`, `task`, `service`, `api`, `spec`, `bug`), directional labeled edges, persisted coordinates, and AI graph synthesis. | [`src/components/graph/NeuralGraphClient.tsx`](src/components/graph/NeuralGraphClient.tsx), [`src/app/actions/graph.ts`](src/app/actions/graph.ts) |
| **04 References** | Server-side Crossref DOI, arXiv XML, and GitHub repo/issue/PR metadata lookup with one-click BibTeX, APA, and IEEE citation formatting and tag filtering. | [`src/components/references/ReferencesVaultClient.tsx`](src/components/references/ReferencesVaultClient.tsx), [`src/app/api/references/lookup/route.ts`](src/app/api/references/lookup/route.ts), [`src/lib/citations.ts`](src/lib/citations.ts) |
| **05 Lab Notes** | Split/edit/reading Markdown workspace with Obsidian-style `[[wikilinks]]`, backlinks, heading outline inspector, callouts (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, `> [!BUG]`), interactive `- [ ]` checklists, `/` slash templates, `#tags`, KaTeX math, `highlight.js` syntax highlighting, and `@NR-101` / `@ref-...` deep links. | [`src/components/notes/LabNotesClient.tsx`](src/components/notes/LabNotesClient.tsx), [`src/components/notes/ObsidianMarkdownPreview.tsx`](src/components/notes/ObsidianMarkdownPreview.tsx), [`src/lib/obsidian-markdown.ts`](src/lib/obsidian-markdown.ts) |
| **06 API Lab** | Saved HTTP endpoint runner (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) with graph-node linking, JSON response highlighting, hardened SSRF-safe server proxy, and Gemini response diagnostics. | [`src/components/api-lab/ApiLabClient.tsx`](src/components/api-lab/ApiLabClient.tsx), [`src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts`](src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts) |
| **07 Team** | RBAC role management (`LEAD`, `DEVELOPER`, `RESEARCHER`, `REVIEWER`), shareable `/join/[token]` invite links, `@username` invites, and live collaborator presence polling. | [`src/components/workspace/TeamCollaborationClient.tsx`](src/components/workspace/TeamCollaborationClient.tsx), [`src/hooks/useWorkspaceSync.ts`](src/hooks/useWorkspaceSync.ts) |
| **Global `⌘K` Command Palette** | Unified workspace search across tasks, lab notes, graph nodes, references, and API endpoints, plus fast navigation, Quick Capture, and theme switching. | [`src/components/layout/CommandPaletteModal.tsx`](src/components/layout/CommandPaletteModal.tsx), [`src/app/api/workspaces/[workspaceId]/search/route.ts`](src/app/api/workspaces/[workspaceId]/search/route.ts) |
| **Dark/Light Neo-Skeuo UI** | Tactile Neo-Skeuomorphic design system (`1.5px` ink borders, raised/inset/pressed surfaces) with Light/Dark theme switching and Calm Mode (`prefers-reduced-motion`). | [`src/app/globals.css`](src/app/globals.css), [`src/components/providers/AppProvider.tsx`](src/components/providers/AppProvider.tsx) |
| **Exports & Print Reports** | Download full workspace summaries as Markdown (`.md`), bibliographies as BibTeX (`.bib`), or formatted print/PDF reports. | [`src/app/api/workspaces/[workspaceId]/export/markdown/route.ts`](src/app/api/workspaces/[workspaceId]/export/markdown/route.ts), [`src/app/api/workspaces/[workspaceId]/export/bibtex/route.ts`](src/app/api/workspaces/[workspaceId]/export/bibtex/route.ts), [`src/app/w/[workspaceId]/export/print/page.tsx`](src/app/w/[workspaceId]/export/print/page.tsx) |

---

## Security & Architecture Highlights

- **Four-Role Workspace RBAC ([`src/lib/workspace-auth.ts`](src/lib/workspace-auth.ts)):** Every Server Action and API route enforces membership and role authorization via `requireWorkspaceMember(workspaceId, allowedRoles)`:
  - `LEAD`: Full workspace admin, invites/roles, mutations, AI tools, API Lab, and `reviewTask` approval.
  - `DEVELOPER` & `RESEARCHER`: Create/edit tasks, graph nodes/edges, references, lab notes, API endpoints, and AI mutations (delete restricted to own tasks or `LEAD`).
  - `REVIEWER`: Read-only on mutations, AI tool calls, and API Lab proxy execution; authorized alongside `LEAD` to approve or request changes on `review` tasks (`reviewTask` in [`src/app/actions/tasks.ts`](src/app/actions/tasks.ts)), and able to post comments.
- **DNS-Pinned SSRF Protection via `undici` ([`src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts`](src/app/api/workspaces/[workspaceId]/api-lab/execute/route.ts)):**
  - Enforces `http:`/`https:` only, blocks `localhost`, `.localhost`, `.local`, and private/loopback/link-local/CGNAT/ULA/IPv4-mapped IPv6 ranges.
  - Resolves DNS once with `dns.lookup(..., { all: true, verbatim: true })`, validates every returned IP, and pins those exact addresses inside an `undici` `Agent` custom `lookup` to prevent DNS rebinding.
  - Disables HTTP redirects (`redirect: "error"`), strips hop-by-hop headers (`host`, `cookie`, etc.), and enforces a 10,000 ms timeout and 512 KB streaming response limit.
- **Per-User & Per-Workspace Rate Limiting ([`src/lib/rate-limit.ts`](src/lib/rate-limit.ts)):** `checkRateLimit` enforces 15 req/min per user on `/api/workspaces/[workspaceId]/ai` and 20 req/min per user + 60 req/min per workspace on `/api/workspaces/[workspaceId]/api-lab/execute`.
- **Parameterized Drizzle Queries & Strict Validation:** Schema and queries ([`src/db/schema.ts`](src/db/schema.ts)) use parameterized Drizzle ORM expressions scoped by `workspaceId`, paired with `zod` input validation and `HttpOnly` session cookies managed by Better Auth ([`src/lib/auth.ts`](src/lib/auth.ts)).
- **Structured Audit Logging:** API Lab executions emit structured JSON audit logs (`event: "api_lab_execute"`, `workspaceId`, `userId`, `method`, `hostname`, `status`, `durationMs`).

---

## Tech Stack

| Layer | Technology | Version (`package.json`) |
| :--- | :--- | :--- |
| **Framework & Language** | Next.js (App Router), React, TypeScript | `16.4.6`, `19.3.0`, `^5` |
| **Styling & Animation** | Tailwind CSS (`@tailwindcss/turbopack`), Framer Motion, Lucide React | `4.3.3`, `^14.14.0`, `^1.85.0` |
| **Database & ORM** | Drizzle ORM, Turso / libSQL (`@libsql/client`), Drizzle Kit | `^0.45.4`, `^0.18.0`, `^0.31.11` |
| **Authentication** | Better Auth (`better-auth`) | `^1.7.29` |
| **AI Integration** | Google GenAI SDK (`@google/genai`) | `^3.7.0` |
| **Graph & Kanban** | `@xyflow/react`, `@dnd-kit/core`, `@dnd-kit/sortable` | `^13.0.3`, `^6.3.1`, `^10.0.0` |
| **Markdown, Math & Code** | `react-markdown`, KaTeX (`katex`, `remark-math`, `rehype-katex`), Highlight.js (`highlight.js`, `rehype-highlight`) | `^10.1.0`, `^0.19.1`, `^11.12.0` |
| **HTTP Proxy & Validation** | Undici (`undici`), Zod (`zod`) | `^8.14.0`, `^4.6.7` |
| **Hosting** | Vercel (`preferredRegion = "bom1"`) | — |

---

## Quick Start & Environment Variables

### 1. Environment Configuration

Create `.env.local` in the project root:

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

> **Note:** Leave `DATABASE_AUTH_TOKEN=""` when running against local SQLite (`file:local.db`).

### 2. Install, Push Schema, and Run

```bash
npm install
npx drizzle-kit push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to sign up, create a workspace, or accept an invite link.

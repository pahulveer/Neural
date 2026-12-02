# NEURAL

**Research collaboration workspace for projects, Kanban workflows, knowledge graphs, citations, and math-enabled lab notes.**

[![Next.js](https://img.shields.io/badge/Next.js-16.4.6-22211F?style=flat-square&logo=nextdotjs&logoColor=FAF8F4)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3.0-22211F?style=flat-square&logo=react&logoColor=FAF8F4)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-%5E5-22211F?style=flat-square&logo=typescript&logoColor=FAF8F4)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3.3-22211F?style=flat-square&logo=tailwindcss&logoColor=FAF8F4)](https://tailwindcss.com/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45.4-22211F?style=flat-square&logo=drizzle&logoColor=FAF8F4)](https://orm.drizzle.team/)
[![Turso](https://img.shields.io/badge/Turso%2FlibSQL-0.18.0-22211F?style=flat-square&logo=turso&logoColor=FAF8F4)](https://turso.tech/)
[![Better Auth](https://img.shields.io/badge/Better_Auth-1.7.29-22211F?style=flat-square)](https://www.better-auth.com/)

---

## Preview

<!-- Drop screenshots or GIFs of the Workspace Dashboard, Kanban Board, and Neural Graph here -->
<!--
| Workspace Dashboard | Interactive Kanban Board | Neural Graph View |
| :---: | :---: | :---: |
| ![Dashboard](docs/preview-dashboard.png) | ![Kanban Board](docs/preview-board.png) | ![Neural Graph](docs/preview-graph.png) |
-->

_Screenshots coming soon — add captures of the Workspace Dashboard (`/w/[workspaceId]`), Kanban Board (`/w/[workspaceId]/board`), and Neural Graph (`/w/[workspaceId]/graph`) above._

---

## Overview & Design Philosophy

**NEURAL** unifies academic and personal research workflows into a single, local-first-ready web workspace backed by SQLite/Turso. Teams and solo researchers can manage milestones, triage tasks on a Kanban board, map hypotheses and literature in a node graph, curate DOI/arXiv citations, and write LaTeX-enabled lab notes without switching tools.

### Neo-Skeuomorphic UI System

The interface is built on a custom **Neo-Skeuo UI Kit** defined in `src/app/globals.css` and `src/components/ui/`:

- **Color Palette:**
  - **Light Mode (Default):** Warm architectural paper (`#F3EFE7` canvas, `#FAF8F4` raised surface, `#EAE5DC` inset tracks, `#DFD9CE` pressed state) paired with charcoal ink (`#22211F`) and muted ink (`#6E6A63`).
  - **Dark Mode:** Matte charcoal tactile (`#161618` canvas, `#1E1E21` raised surface, `#121214` inset tracks, `#27272B` pressed state) with warm off-white ink (`#EAE6DE`).
- **Elevation Model:** Crisp `1.5px solid var(--ink)` borders combined with tactile bottom-lip shadows across four surface primitives: `.neo-base`, `.neo-raised` (Low, Medium, High), `.neo-inset`, and `.neo-pressed`.
- **Typography:** `Balsamiq Sans` (`--font-sans`), `Architects Daughter` (`--font-display`), and `JetBrains Mono` (`--font-mono`) loaded via `next/font/google`, paired with `lucide-react` iconography.
- **Themes & Accessibility:** Controlled via `data-theme="light" | "dark"` on `<html>`, includes a Calm Mode preference (respecting `prefers-reduced-motion`), and supports keyboard drag-and-drop navigation on the Kanban board.

---

## Core Features

- **Workspace Hub & Multi-Project Support (`/projects`, `/w/[workspaceId]`)**
  - Create multiple isolated research workspaces, view active memberships, accept or decline direct workspace invites, and switch between projects seamlessly.
- **Workspace Dashboard (`/w/[workspaceId]`)**
  - Displays project milestone progress, prioritized task queue, an embedded Neural Graph preview, and workspace-level lab discussion.
- **Interactive Kanban Board (`/w/[workspaceId]/board`)**
  - Powered by `@dnd-kit/core` and `@dnd-kit/sortable` with pointer and keyboard drag-and-drop across `backlog`, `in_progress`, `review`, and `done` columns.
  - Optimistic UI state updates with automatic rollback on server error, slide-over task detail drawer with threaded comments, and a role-gated review workflow (`approve` / `request_changes`).
- **Neural Graph View (`/w/[workspaceId]/graph`)**
  - Built on `@xyflow/react` with custom Neo-Skeuomorphic nodes (`hypothesis`, `paper`, `dataset`, `task`), labeled directional edges, a node inspector panel, and persisted canvas coordinates (`posX`, `posY`).
- **Smart Reference Vault (`/w/[workspaceId]/references`)**
  - Server-side Crossref DOI and arXiv XML auto-lookup via `POST /api/references/lookup`, one-click BibTeX/APA/IEEE citation formatting and copy, tag filtering, and manual entry fallback.
- **Lab Notes (`/w/[workspaceId]/notes`)**
  - Split-pane Markdown editor and live preview rendered with `react-markdown`, `remark-math`, and `rehype-katex` for LaTeX equations.
  - Supports auto-save and deep-linked `@NR-` task and `@ref-` reference mentions.
- **Real-Time Collaboration & Invites (`/w/[workspaceId]/team`, `/join/[token]`)**
  - Generate shareable invite links (with optional role selection) or send direct `@username` invites via `/api/users/search`.
  - Live presence bar and periodic polling sync via `GET /api/workspaces/[workspaceId]/sync` and `useWorkspaceSync`.
- **Exports & Settings (`/w/[workspaceId]/settings`, `/w/[workspaceId]/export/print`)**
  - Export workspace summaries as Markdown (`GET /api/workspaces/[workspaceId]/export/markdown`), bibliographies as BibTeX (`GET /api/workspaces/[workspaceId]/export/bibtex`), or print-ready PDF reports (`/w/[workspaceId]/export/print`).
  - Configure Light/Dark theme, Calm Mode, workspace metadata, and workspace deletion.

---

## System Architecture

```mermaid
flowchart TB
  subgraph Client["Next.js App Router (Client & Server Components)"]
    UI["Pages & Neo-Skeuo UI<br/>(/projects, /w/[id], /board, /graph, /references, /notes, /team, /settings)"]
    Sync["useWorkspaceSync Hook<br/>(Presence & Polling)"]
  end

  subgraph Server["Server Boundary"]
    SA["Server Actions<br/>(workspace, tasks, graph, references, notes, quick-capture)"]
    API["Route Handlers<br/>(/api/auth, /api/references/lookup, /api/users/search, /api/workspaces/[id]/sync & export)"]
  end

  subgraph Security["Auth, Validation & Authorization"]
    BA["Better Auth<br/>(Session Cookies + Username Plugin)"]
    ZOD["Zod Schemas<br/>(Input Validation)"]
    RBAC["requireWorkspaceMember()<br/>(Membership & Role Guard)"]
  end

  subgraph Data["Persistence Layer"]
    DRZ["Drizzle ORM<br/>(src/db/schema.ts)"]
    DB[("SQLite (local.db) / Turso (libSQL)")]
  end

  UI --> SA
  UI --> API
  Sync --> API
  SA --> ZOD
  API --> ZOD
  SA --> RBAC
  API --> RBAC
  RBAC --> BA
  BA --> DRZ
  RBAC --> DRZ
  DRZ --> DB
```

### Role-Based Access Control (RBAC) Matrix

Every workspace mutation and read endpoint enforces membership and role checks through `requireWorkspaceMember(workspaceId, allowedRoles)` in `src/lib/workspace-auth.ts`:

| Capability | `LEAD` | `DEVELOPER` | `RESEARCHER` | `REVIEWER` |
| :--- | :---: | :---: | :---: | :---: |
| View workspace, board, graph, references, notes, exports | Yes | Yes | Yes | Yes |
| Create / edit / drag tasks across columns | Yes | Yes | Yes | No |
| Delete any task | Yes | Own tasks | Own tasks | No |
| Approve or request changes on tasks (`reviewTask`) | Yes | No | No | Yes |
| Add task & workspace comments | Yes | Yes | Yes | Yes |
| Create / edit / delete graph nodes & edges | Yes | Yes | Yes | No |
| Create / edit / delete references & lab notes | Yes | Yes | Yes | No |
| Create / revoke invites & manage member roles | Yes | No | No | No |
| Update workspace metadata or delete workspace | Yes | No | No | No |

---

## Database Schema

Defined in `src/db/schema.ts` using Drizzle ORM (`drizzle-orm/sqlite-core`):

```mermaid
erDiagram
  user ||--o{ session : "has"
  user ||--o{ account : "has"
  user ||--o{ workspace_members : "joins"
  user ||--o{ workspace_invites : "sends / receives"
  user ||--o{ tasks : "assigned"
  user ||--o{ comments : "authors"

  workspaces ||--o{ workspace_members : "contains"
  workspaces ||--o{ workspace_invites : "issues"
  workspaces ||--o{ milestones : "tracks"
  workspaces ||--o{ tasks : "owns"
  workspaces ||--o{ graph_nodes : "contains"
  workspaces ||--o{ graph_edges : "contains"
  workspaces ||--o{ references : "stores"
  workspaces ||--o{ notes : "stores"
  workspaces ||--o{ comments : "hosts"

  tasks ||--o{ comments : "has"
  graph_nodes ||--o{ graph_edges : "source / target"
```

- **Auth Tables (Better Auth):** `user` (with `username` and `displayUsername`), `session`, `account`, `verification`.
- **Workspace & Collaboration:** `workspaces`, `workspace_members` (unique `(workspaceId, userId)` + `role` + `lastSeenAt`), `workspace_invites` (link tokens & direct user invites with expiration).
- **Research Modules:** `milestones`, `tasks` (`NR-XXX` code, status, priority, order), `graph_nodes` (`hypothesis | paper | dataset | task`, coordinates), `graph_edges`, `references` (DOI, URL, BibTeX, JSON tags), `notes`, `comments`.

---

## Project Structure

```text
src/
├── app/
│   ├── actions/                # Server Actions (workspace, tasks, graph, references, notes, quick-capture)
│   ├── api/
│   │   ├── auth/[...all]/      # Better Auth catch-all route handler
│   │   ├── references/lookup/  # Crossref DOI & arXiv XML metadata lookup
│   │   ├── users/search/       # @username search for workspace invites
│   │   └── workspaces/[workspaceId]/
│   │       ├── export/         # Markdown (.md) and BibTeX (.bib) export endpoints
│   │       └── sync/           # Workspace presence & change-timestamp polling endpoint
│   ├── join/[token]/           # Shareable invite acceptance route
│   ├── login/                  # Sign-in page (email or @username)
│   ├── signup/                 # Registration page
│   ├── projects/               # Workspace Hub (create/join/switch projects)
│   ├── w/[workspaceId]/        # Scoped workspace routes (dashboard, board, graph, references, notes, team, settings, export/print)
│   ├── globals.css             # Light/Dark CSS variables & Neo-Skeuo utility classes
│   ├── layout.tsx              # Root layout, Google Fonts, AppProvider, AppShell
│   └── page.tsx                # Authenticated root redirect to active workspace or /projects
├── components/
│   ├── board/                  # KanbanBoardClient, KanbanColumn, KanbanCard, TaskDetailDrawer
│   ├── dashboard/              # NeuralGraphPreview
│   ├── graph/                  # NeuralGraphClient, NeoGraphNode, NeoGraphEdge
│   ├── layout/                 # AppShell, QuickCaptureModal
│   ├── notes/                  # LabNotesClient (Markdown + KaTeX + @mentions)
│   ├── projects/               # ProjectsHubClient, JoinInviteClient
│   ├── providers/              # AppProvider (theme, calm mode, preferences)
│   ├── references/             # ReferencesVaultClient
│   ├── ui/                     # Neo-Skeuo primitives (NeoCard, NeoButton, NeoInput, NeoModal, NeoBadge, etc.)
│   └── workspace/              # WorkspaceShell, TeamCollaborationClient, WorkspaceSettingsClient, PrintReportClient
├── db/
│   ├── index.ts                # @libsql/client + Drizzle instance
│   ├── schema.ts               # SQLite table definitions & Drizzle relations
│   └── seed.ts                 # Deterministic local development seed script
├── hooks/
│   └── useWorkspaceSync.ts     # Client polling hook for live presence & data sync
└── lib/
    ├── auth.ts                 # Better Auth server config (SQLite adapter, username & nextCookies plugins)
    ├── auth-client.ts          # Better Auth React client
    ├── citations.ts            # BibTeX, APA, and IEEE citation formatters
    ├── utils.ts                # Classname & formatting helpers
    └── workspace-auth.ts       # getCurrentUser, requireUser, requireWorkspaceMember
```

---

## Tech Stack

| Layer | Technology | Version (`package.json`) |
| :--- | :--- | :--- |
| Framework | Next.js (App Router), React, TypeScript | `16.4.6`, `19.3.0`, `^5` |
| Styling & UI | Tailwind CSS, `@tailwindcss/turbopack`, Framer Motion, Lucide React, `clsx`, `tailwind-merge` | `4.3.3`, `^14.14.0`, `^1.85.0`, `^2.1.1`, `^3.7.3` |
| DnD & Graph | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@xyflow/react` | `^6.3.1`, `^10.0.0`, `^3.2.2`, `^13.0.3` |
| Auth | Better Auth (`better-auth`) | `^1.7.29` |
| Database & ORM | Drizzle ORM, `@libsql/client`, Drizzle Kit | `^0.45.4`, `^0.18.0`, `^0.31.11` |
| Markdown & Math | `react-markdown`, `remark-math`, `rehype-katex`, `katex` | `^10.1.0`, `^6.0.0`, `^7.0.1`, `^0.19.1` |
| Validation | Zod | `^4.6.7` |

---

## Getting Started (Local Development)

### Prerequisites

- **Node.js** 20+ and **npm**

### Setup

1. **Clone the repository and install dependencies:**

   ```bash
   git clone <your-repo-url>
   cd Neural
   npm install
   ```

2. **Configure environment variables:**

   ```bash
   cp .env.example .env.local
   ```

   Update `BETTER_AUTH_SECRET` in `.env.local` with a random 32+ character string (e.g., `openssl rand -base64 32`).

3. **Push the Drizzle schema to local SQLite (`file:local.db`):**

   ```bash
   npm run db:push
   ```

4. **(Optional) Seed sample research data:**

   ```bash
   npm run db:seed
   ```

5. **Start the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

### Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes | SQLite file URL for local dev (`file:local.db`) or Turso libSQL URL (`libsql://<db>-<org>.turso.io`). |
| `DATABASE_AUTH_TOKEN` | Prod only | Turso database authentication token. Leave empty for local `file:local.db`. |
| `BETTER_AUTH_SECRET` | Yes | 32+ character random secret used by Better Auth to sign session tokens. |
| `BETTER_AUTH_URL` | Yes | Canonical base URL of the app (`http://localhost:3000` locally, `https://your-app.vercel.app` in production). |

### Available Scripts

| Script | Command | Description |
| :--- | :--- | :--- |
| `dev` | `next dev` | Starts the Next.js development server. |
| `build` | `next build` | Creates an optimized production build. |
| `start` | `next start` | Runs the compiled production server. |
| `lint` | `eslint` | Runs ESLint across the codebase. |
| `db:push` | `drizzle-kit push` | Pushes `src/db/schema.ts` changes to the configured database. |
| `db:seed` | `tsx src/db/seed.ts` | Populates the database with sample workspaces, tasks, graph nodes, references, and notes. |

---

## Deployment (Turso + Vercel)

1. **Create a Turso Database:**
   - Install the Turso CLI, create a database (`turso db create neural`), and generate an auth token (`turso db tokens create neural`).
2. **Push the Schema Remotely:**
   - Set `DATABASE_URL` (`libsql://...`) and `DATABASE_AUTH_TOKEN` in your local shell or `.env`, then run `npm run db:push`.
3. **Configure Vercel Environment Variables:**
   - In your Vercel project settings, add `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`.
4. **Set Canonical Auth URL:**
   - Ensure `BETTER_AUTH_URL` matches your production domain (e.g., `https://your-app.vercel.app`) so Better Auth sets and validates session cookies correctly (`src/lib/auth.ts` also trusts `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, and `https://*.vercel.app`).

---

## Security & Engineering Highlights

- **HttpOnly Session Management:** Better Auth (`better-auth` with `nextCookies()`) manages authentication and `HttpOnly` session cookies backed by Drizzle SQLite tables.
- **Centralized Workspace Authorization:** All Server Actions and workspace API routes call `requireWorkspaceMember(workspaceId, allowedRoles)` to verify authentication, workspace existence, membership, and RBAC permissions.
- **Strict Input Validation:** Every mutation and API lookup route validates payloads with `zod` schemas before touching the database.
- **Cross-Workspace Isolation:** Queries and updates scope records by both entity `id` and `workspaceId` to prevent cross-tenant access or modification.
- **Sanitized Markdown Rendering:** Lab notes render through `react-markdown` with `remark-math` and `rehype-katex` without enabling raw HTML injection.
- **Keyboard Accessibility:** The Kanban board integrates `@dnd-kit` `KeyboardSensor` alongside `PointerSensor` so cards can be reordered and moved across columns without a mouse.

# NEURAL — Application Architecture

## 1. Overview
**NEURAL** is a Neo-Skeuomorphic research collaboration web application built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Better Auth, and SQLite/Turso via Drizzle ORM.

---

## 2. Tech Stack
- **Framework:** Next.js 16 (App Router, React 19, TypeScript strict mode)
- **Styling:** Tailwind CSS v4 with CSS custom properties for Light/Dark themes and Neo-Skeuo surface utilities (`.neo-base`, `.neo-raised`, `.neo-inset`, `.neo-pressed`)
- **Authentication & RBAC:** Better Auth (session cookies + username plugin) with `requireWorkspaceMember()` enforcing `LEAD`, `DEVELOPER`, `RESEARCHER`, and `REVIEWER` roles
- **Interactive Modules:**
  - `@dnd-kit/core` & `@dnd-kit/sortable` — Kanban Task Board
  - `@xyflow/react` — Neural Graph View
  - `lucide-react` — 2px stroke iconography
- **Database & ORM:** SQLite / Turso via Drizzle ORM (`@libsql/client`) + seed script
- **Markdown & Math:** `react-markdown`, `remark-math`, `rehype-katex`

---

## 3. Directory Structure

```text
src/
├── app/
│   ├── layout.tsx                                # Root layout: Google Fonts (Balsamiq Sans, Architects Daughter, JetBrains Mono), AppProvider, AppShell
│   ├── globals.css                               # Neo-Skeuo theme tokens and surface primitives
│   ├── login/page.tsx & signup/page.tsx          # Authentication pages
│   ├── projects/page.tsx                         # (/projects) Workspace Hub & direct invites
│   ├── join/[token]/page.tsx                     # (/join/[token]) Invite link acceptance
│   ├── w/[workspaceId]/
│   │   ├── layout.tsx                            # WorkspaceShell, RBAC guard, live presence sync
│   │   ├── page.tsx                              # (/w/[workspaceId]) Workspace Dashboard
│   │   ├── board/page.tsx                        # (/w/[workspaceId]/board) Kanban Task Board
│   │   ├── graph/page.tsx                        # (/w/[workspaceId]/graph) Neural Graph View
│   │   ├── references/page.tsx                   # (/w/[workspaceId]/references) Smart Reference Vault
│   │   ├── notes/page.tsx                        # (/w/[workspaceId]/notes) Lab Notes (Markdown + KaTeX)
│   │   ├── team/page.tsx                         # (/w/[workspaceId]/team) Members & Invites
│   │   ├── settings/page.tsx                     # (/w/[workspaceId]/settings) Workspace Settings & Preferences
│   │   └── export/print/page.tsx                 # (/w/[workspaceId]/export/print) Printable Report
│   ├── actions/                                  # Server Actions (workspace, tasks, graph, references, notes, quick-capture)
│   └── api/                                      # Route Handlers (/api/auth, /api/references/lookup, /api/users/search, /api/workspaces/[workspaceId]/sync & export)
├── components/
│   ├── providers/AppProvider.tsx                 # Theme (light/dark), Calm Mode, reduced-motion preferences
│   ├── layout/                                   # AppShell, QuickCaptureModal
│   ├── workspace/                                # WorkspaceShell, DashboardClient, TeamCollaborationClient, PrintReportClient
│   ├── board/                                    # KanbanBoardClient, KanbanColumn, KanbanCard, TaskDetailDrawer
│   ├── graph/                                    # NeuralGraphClient, NeoGraphNode, NeoGraphEdge
│   ├── references/                               # ReferencesVaultClient
│   ├── notes/                                    # LabNotesClient
│   ├── projects/                                 # ProjectsHubClient, JoinInviteClient
│   └── ui/                                       # NeoButton, NeoCard, NeoModal, NeoInput, NeoBadge, NeoAvatar, NeoToast
├── db/                                           # Drizzle schema, client, and seed script
├── hooks/                                        # useWorkspaceSync polling & presence hook
└── lib/                                          # Shared utilities (utils, citations, auth, auth-client, workspace-auth)
```

---

## 4. State & Preferences Architecture
- **Theme (`light` | `dark`):** Persisted in `localStorage` (`neural-theme`) and applied to `document.documentElement.dataset.theme`.
- **Calm Mode (`boolean`):** Persisted in `localStorage` (`neural-calm-mode`), also respects `window.matchMedia('(prefers-reduced-motion: reduce)')` via `useAppPreferences().isReducedEffects`.
- **Workspace Role (`LEAD` | `DEVELOPER` | `RESEARCHER` | `REVIEWER`):** Stored per-workspace in `workspace_members` and enforced server-side via `requireWorkspaceMember()`.

---

## 5. Data Model
SQLite / Turso + Drizzle ORM tables (`src/db/schema.ts`):
1. `user`, `session`, `account`, `verification` — Better Auth identity and session tables
2. `workspaces` — Research workspace metadata (`id`, `name`, `code`, `description`)
3. `workspace_members` — Workspace memberships, roles, and `lastSeenAt` presence timestamps
4. `workspace_invites` — Shareable token links and direct `@username` invitations
5. `milestones` — Project milestones with completion state and ordering
6. `tasks` — Kanban items (`backlog`, `in_progress`, `review`, `done`), priority, assignee, task code (`NR-XXX`)
7. `comments` — Workspace and task-linked comments with author, role, and timestamp
8. `references` — Academic papers/sources with DOI, arXiv ID, URL, authors, year, abstract, tags, BibTeX
9. `notes` — Lab notes in Markdown + KaTeX with `@NR-` and `@ref-` mention links
10. `graph_nodes` & `graph_edges` — Neural Graph entities (`hypothesis`, `paper`, `dataset`, `task`) and labeled directional edges

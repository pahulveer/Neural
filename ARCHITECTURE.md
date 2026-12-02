# NEURAL — Application Architecture

## 1. Overview
**Neural** is a local-first academic and personal research collaboration web application built with Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion, and SQLite (via Drizzle ORM, ready for Turso/libSQL).

---

## 2. Tech Stack
- **Framework:** Next.js 16 (App Router, React 19, TypeScript strict mode)
- **Styling:** Tailwind CSS v4 with CSS custom properties for Light/Dark themes and Soft Manga-Brutalist utilities
- **Animations:** Framer Motion + CSS `@keyframes` for speedlines and impact frames
- **Interactive Modules:**
  - `@dnd-kit/core` & `@dnd-kit/sortable` — Kanban Task Board
  - `@xyflow/react` — Neural Graph View
  - `lucide-react` — 2px stroke iconography
- **Database & ORM:** SQLite via Drizzle ORM (`@libsql/client`, Turso-compatible) + deterministic seed script
- **Markdown & Math:** `react-markdown`, `remark-math`, `rehype-katex`

---

## 3. Directory Structure

```text
src/
├── app/
│   ├── layout.tsx              # Root layout: Google Fonts, AppProvider, AppShell
│   ├── globals.css             # Theme tokens, halftone utilities, speedline keyframes
│   ├── page.tsx                # (/) Workspace Dashboard
│   ├── board/page.tsx          # (/board) Kanban Task Board
│   ├── graph/page.tsx          # (/graph) Neural Graph View
│   ├── references/page.tsx     # (/references) Smart Reference Vault
│   ├── notes/page.tsx          # (/notes) Lab Notes (Markdown + KaTeX)
│   ├── settings/page.tsx       # (/settings) Export & Settings
│   └── api/                    # Route Handlers (Phase 2–4)
├── components/
│   ├── providers/
│   │   └── AppProvider.tsx     # Theme (light/dark), Calm Mode, Role state + localStorage
│   ├── layout/
│   │   ├── AppShell.tsx        # Responsive sidebar + top bar + main panel gutter
│   │   ├── Sidebar.tsx         # Halftone-header nav rail with active ink indicators
│   │   └── TopBar.tsx          # Workspace badge, Role switcher, Calm Mode & Theme toggles
│   └── ui/
│       ├── MangaPanel.tsx      # Core 2px-bordered card with optional halftone header & spring reveal
│       ├── BrutalButton.tsx    # Tactile press button with speedline burst & variants
│       ├── SpeechBubble.tsx    # Directional-tail manga comment bubble with overshoot pop
│       ├── SfxStamp.tsx        # Angled manga SFX stamp (CLEAR!, LOCKED!, etc.)
│       └── Badge.tsx           # Monospace brutalist status/priority tag
├── db/                         # (Phase 2) Drizzle schema, client, and seed script
└── lib/                        # Shared utilities (cn, citations, formatting)
```

---

## 4. State & Preferences Architecture
- **Theme (`light` | `dark`):** Persisted in `localStorage` (`neural-theme`), applied to `document.documentElement.dataset.theme` and `.dark` class for Tailwind compatibility.
- **Calm Mode (`boolean`):** Persisted in `localStorage` (`neural-calm-mode`), also respects `window.matchMedia('(prefers-reduced-motion: reduce)')`. Exposed via `useAppPreferences()` hook so every motion primitive (`MangaPanel`, `BrutalButton`, `SpeechBubble`, `SfxStamp`) disables SFX/speedlines automatically when active.
- **Active Role (`Lead` | `Researcher` | `Reviewer`):** Workspace role indicator in the top bar for collaborative context.

---

## 5. Planned Data Model (Phase 2)
SQLite + Drizzle ORM tables:
1. `workspaces` — Active research project metadata, summary, and role context
2. `milestones` — Project milestones with target dates and completion progress
3. `tasks` — Kanban items (`backlog`, `in_progress`, `review`, `done`), priority, assignee, task code (`NRL-XXX`)
4. `comments` — Task-linked speech-bubble comments with author, role, and timestamp
5. `references` — Academic papers/sources with DOI, arXiv ID, URL, authors, year, BibTeX/APA/IEEE metadata, tags, notes
6. `notes` — Lab notes in Markdown + LaTeX with `@mention` links to tasks/references
7. `graph_nodes` — Neural Graph entities (`hypothesis`, `paper`, `dataset`, `task`) with coordinates & linked entity IDs
8. `graph_edges` — Labeled directional edges between graph nodes
9. `activity_logs` — Audit trail of workspace actions for the dashboard feed

---

## 6. Phased Execution Plan
- **Phase 1 (Current):** `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, Next.js + Tailwind + Fonts setup, theme/halftone/speedline CSS, `AppProvider`, `MangaPanel`, `BrutalButton`, `SpeechBubble`, `SfxStamp`, `AppShell`, and placeholder route shells.
- **Phase 2:** Drizzle + SQLite (`@libsql/client`) schema, connection helper, and rich research seed script.
- **Phase 3:** Workspace Dashboard (`/`) & Interactive Kanban Board (`/board`) with full CRUD, `@dnd-kit` drag-and-drop, Impact-Frame SFX, and Speech-Bubble comments.
- **Phase 4:** Neural Graph View (`/graph`), Smart Reference Vault (`/references` + Crossref/arXiv API), Lab Notes (`/notes` Markdown + KaTeX + `@mention`), and Export/Settings (`/settings`).

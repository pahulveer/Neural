# NEURAL — Design System: Neo-Skeuo UI Kit

> **Core Principle:** Warm architectural paper meets tactile neo-skeuomorphic depth. Monochrome charcoal ink (`#22211F`), crisp `1.5px` borders, soft bottom-lip elevation, and beveled inset controls. No neon accents, no glassmorphism, no comic halftones or jagged tails.

---

## 1. Color Palette

Themes are controlled via `data-theme="light" | "dark"` on `<html>` and mapped to CSS custom properties in `src/app/globals.css`.

### Light Mode — *"Warm Architectural Paper"* (Default)
| Token | CSS Variable | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg-canvas` | `#F3EFE7` | App background, workspace canvas |
| Base / Raised Surface | `--bg-surface` | `#FAF8F4` | Cards, raised buttons, avatars, modals |
| Inset Surface | `--bg-inset` | `#EAE5DC` | Inputs, recessed graph viewport, progress tracks, Kanban column tracks |
| Pressed Surface | `--bg-pressed` | `#DFD9CE` | Active nav item, active/pressed buttons, active pills |
| Primary Ink | `--ink` | `#22211F` | Primary text, `1.5px` borders, icons, tactile bottom lip |
| Muted Ink | `--ink-muted` | `#6E6A63` | Secondary labels, timestamps, metadata |
| Hairline Divider | `--ink-hairline` | `rgba(34, 33, 31, 0.14)` | `1px` table headers, row dividers, sidebar rail |

### Dark Mode — *"Matte Charcoal Tactile"*
| Token | CSS Variable | Hex | Usage |
| :--- | :--- | :--- | :--- |
| Canvas | `--bg-canvas` | `#161618` | App background, workspace canvas |
| Base / Raised Surface | `--bg-surface` | `#1E1E21` | Cards, raised buttons, avatars, modals |
| Inset Surface | `--bg-inset` | `#121214` | Inputs, recessed graph viewport, progress tracks, Kanban column tracks |
| Pressed Surface | `--bg-pressed` | `#27272B` | Active nav item, active/pressed buttons, active pills |
| Primary Ink | `--ink` | `#EAE6DE` | Primary text, `1.5px` borders, icons, tactile bottom lip |
| Muted Ink | `--ink-muted` | `#918D84` | Secondary labels, timestamps, metadata |
| Hairline Divider | `--ink-hairline` | `rgba(234, 230, 222, 0.14)` | `1px` table headers, row dividers, sidebar rail |

---

## 2. Surface & Elevation Primitives

Border radius scale: `4px` (micro), `8px` (buttons/monogram/inputs), `12px` (cards/tracks), `20px` / `full` (pills/avatars).

1. **`.neo-base`**: `--bg-surface`, `1.5px solid var(--ink)`, `rounded-[12px]`, subtle top highlight `inset 0 1px 0 var(--highlight)`.
2. **`.neo-raised`** (Cards, Primary Buttons, Active Modals): `--bg-surface`, `1.5px solid var(--ink)`, soft tactile bottom lip + layered elevation shadow:
   - **Level 1 (Low — Cards):** `0 2px 0 var(--ink), 0 3px 6px var(--shadow-soft)`
   - **Level 2 (Medium — Interactive Hover / Buttons):** `0 3px 0 var(--ink), 0 6px 12px var(--shadow-med)`
   - **Level 3 (High — Modals / Drawers / Dragged Cards):** `0 4px 0 var(--ink), 0 10px 20px var(--shadow-high)`
3. **`.neo-inset`** (Inputs, Graph Viewport, Recessed Tracks): `--bg-inset`, `1.5px solid var(--ink)`, inner top/left bevel `inset 0 2px 4px var(--inset-shadow), inset 0 -1px 0 var(--highlight)`.
4. **`.neo-pressed`** (Active Nav Item, Pressed Buttons): `--bg-pressed`, `1.5px solid var(--ink)`, `inset 0 2px 5px var(--pressed-shadow)` with `translateY(1px)` tactile press feedback.

---

## 3. Typography & Iconography

| Role | Font Family | CSS Variable | Usage |
| :--- | :--- | :--- | :--- |
| Body & UI | `Balsamiq Sans` | `--font-sans` (`--font-balsamiq-sans`) | Body copy, UI labels, form controls, card content |
| Headings & Display | `Architects Daughter` | `--font-display` (`--font-architects-daughter`) | Display metrics (`04 / 07`), page titles, section & card headings |
| Technical & Metadata | `JetBrains Mono` | `--font-mono` (`--font-jetbrains-mono`) | Task IDs (`NR-104`), breadcrumbs (`LAB > SPARSE CIRCUITS`), status badges |

- **Icons:** `lucide-react` strictly `strokeWidth={2}` at `16px` (Regular), `20px` (Medium), or `24px` (Large).

# Callout Atelier 1.0.1 — Release Notes

## 🔧 Version 1.0.1 (Maintenance & Polish)

- **Animated Dashboard Icon**: Replaced the Dashboard mode and header icons with the new animated `generative-dashboard` icon, crisp `2 2 28 28` framing, and instant hover/click replay (`speed: 1`).
- **Obsidian Review & Lint Compliance**: Replaced `document.createElementNS` with `svg.createSvg('animate', ...)` in `src/utils.ts`, removed a redundant type assertion in `ChangelogService.ts`, and replaced `!important` rules in `styles.css` with higher-specificity selectors.
- **Privacy & Permissions Disclosure**: Clarified `vault.getMarkdownFiles()`, `navigator.clipboard.writeText()`, and `requestUrl` usage in `README.md`.

---

## 🚀 Version 1.0.0 Release

**Callout Atelier** brings **unified Studio modals** for Single and Multi-Callout authoring, **`>[!` inline autocomplete**, **collapsible callout controls**, a **4-tab Bento Settings UI** with interactive animated icons, and full per-box preset persistence.

---

## ✨ Studio Modals & Inline Authoring

### 1. Unified Callout Atelier Studio
- **Single Callout Studio**: Opens with **Obsidian Glass** as the default preset, complete with live preview, Bento cards for Content & Identity, Icon & Typography, Borders & Layout (including **Compact Mode** and **Collapsible** `None` / `Open (+)` / `Closed (-)`), Colors & Glow, and the Gradient Studio.
- **Multi-Callout Dashboard Studio**: Interactive drag-and-merge grid matrix paired with per-box Studio editing, unified **Layout Presets**, and a seamless **Single / Dashboard** mode switcher.
- **Smart Diff Serialization**: Emits clean Markdown with only your overrides relative to the active preset or standard callout defaults.
- **Live Preview Context Menu**: Right-click any rendered callout in Live Preview and choose **Edit in Callout Studio** to open it directly for editing.

### 2. Instant `>[!` Autocomplete
- Type `>[!` in any note to search and insert standard callouts, custom style presets, and multi-callout dashboard layouts directly from the editor.

### 3. Full Multi-Callout Preset Persistence
- Saving a Multi-Callout layout preset persists **every box's** colors, linear/radial gradients, neon glows, icons, fonts, font sizes, border styles/widths/radii, alignment flags, list columns, collapsible state, types, titles, and content (`CustomLayout.boxes`).
- Command Palette layout commands emit the full saved box metadata and content.

---

## 🎨 Curated Presets (Single, Gradient & Multi-Callout)

- **8 Single-Callout Starter Presets**: `Nordic Slate`, `Obsidian Glass`, `Swiss Editorial`, `Sage Botanical`, `Amber Warmth`, `Cyan Telemetry`, `Rose Quartz` (`radial-gradient`), and `Cobalt Blueprint`.
- **8 Gradient Studio Presets**: `Dusk Iris`, `Midnight Teal`, `Solaris`, `Nordic Mist`, `Aurora`, `Sakura Veil`, `Espresso Gold`, and `Prismatic`.
- **4 Multi-Callout Dashboard Layouts**: `Editorial Bento` (2×2), `Studio Workspace` (3×3), `Telemetry Trio` (1×3), and `Minimalist Quad` (2×2) — editable in Settings with one-click **Reset to Default**.

---

## ⚙️ Bento Settings & Architecture

- **4-Tab Bento Settings**: *Presets & Palettes* (`Single Styles`, `Multi-Callout Layouts`, `Color Palette`), *Standard Callouts*, *Defaults & Commands*, and *Syntax Guide* (collapsible sections).
- **Interactive Animated UI Icons**: Bundled lightweight animated icons with one-shot load playback and hover/click replay.
- **Hex Color Picker**: Two-way synced native color picker swatch next to the hex input in *Custom Named Colors*.
- **Engine & Performance**: Bounded LRU metadata/style caches, cross-window safe DOM checks (`Node.ELEMENT_NODE`), `AnimatedIconController` lifecycle management, and `data-sc-col-key` fast-path column reflow.

---

## 🧪 Quality & Test Coverage
- **142 Automated Unit Tests across 38 Suites** passing (`npm test`).
- **0 ESLint Errors/Warnings** (`eslint main.ts src --max-warnings 0`) and clean `tsc --noEmit` production build.

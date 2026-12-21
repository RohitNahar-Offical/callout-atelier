# Callout Atelier 1.1.1 — Release Notes

## ✨ Version 1.1.1 (Architecture Overhaul, Smart Contrast & Compatibility)
- **Multi-Callout Dashboard Rendering Fixes**: Enabled named dashboard layouts (e.g. `> [!multi-callout] (studio-workspace)`) in `CalloutProcessor`, added case-insensitive custom layout matching, `DEFAULT_SETTINGS.customLayouts` fallback, stale `.sc-area-child` cleanup on removal, and fixed Live Preview bottom clipping and stray scrollbars so Reading View and Live Preview match.
- **Hue-Preserving WCAG Contrast Guard & Auto Contrast**: Live contrast badge (`AA` / `Low` / `N/A`) with per-field tooltip breakdown for **Text**, **Title**, **Icon**, and **Link**. **Auto contrast** now adjusts lightness while preserving your chosen hue/saturation (only touching failing fields) and syncs the open HSV color picker thumb and hue slider in real time.
- **Callout Studio Coexistence & Live Discovery**: Added scoped `[data-sc-*]` `!important` rules in `styles.css`, `Prec.highest` for Live Preview inline pills, and post-processor priority `-100` for Reading View so Callout Atelier works alongside Callout Studio. Added live, read-only Callout Studio type discovery in `>[!` / `[!` autocomplete and the Quick Callout Switcher.
- **Quick Callout Switcher & Editor Commands**: Added `QuickCalloutModal` (`FuzzySuggestModal`), `toggle-callout-fold`, `wrap-selection-callout`, prose-safe `(` metadata autocomplete, and live command lifecycle cleanup via `refreshStyleCommands()`.
- **Settings & UX Polish**: Renamed context menu to **Callout Atelier (Create / Edit)...** and command palette entry to **Create / Edit Callout (Single & Multi)...**, removed Copy Markdown buttons from Settings preset cards and stacked card footers to prevent name truncation, switched animated UI icons to replay on **click** only, and added validated Merge/Replace JSON import + 6-field `StandardStyleEditorModal`.
- **Single-Pass Style Engine & Modular Refactor**: Simplified `styles.css` (-37.9% lines) and refactored core/modal/settings code into modular, unit-testable components while preserving v1.1.0 Markdown syntax and `data.json` compatibility.

---

## ✨ Version 1.1.0 (Inline Callout Pills & Studio Upgrades)

### 🏷️ Inline Callout Pills (`[!type: label]`)
- **Mid-Sentence Callout Pills**: Drop styled pills right inside paragraphs, lists, and tables using `[!type: label]` or `[!type (meta): label]` (e.g. `[!tip (neon:cyan): Verified]`), rendered identically in **Reading View** and **Live Preview**.
- **Click-to-Edit & Code-Safe**: Clicking a rendered pill in Live Preview reveals the raw Markdown for instant editing; tokens inside inline code, fenced code blocks, and Markdown links are automatically preserved.
- **8 Starter Inline Pill Presets**: `verified-badge`, `cyber-alert`, `glass-chip`, `draft-note`, `editorial-tag`, `hot-fix`, `aurora-pill`, and `blueprint-ref` — editable and previewable in **Settings → Presets & Palettes → Inline Pills**.
- **Mid-Line `[!` Autocomplete**: Typing `[!` mid-sentence suggests Inline Pill presets, custom styles, and standard types, inserting `[!name: Label]` with the label selected for immediate typing.

### 🎛️ Studio, Neon Glow & Settings Polish
- **3-Mode Callout Studio**: Added **Inline Pill** mode (`Single | Dashboard | Inline Pill`) with live sentence preview, auto-detection when editing existing pills, and progressive disclosure (hiding block-only layout controls).
- **Searchable Callout Type Combobox**: Filter standard callouts, custom styles, and inline pills by typing across all Studio modes, or create custom `[!name]` types on the fly.
- **Add to Command Palette Toggle**: Save Preset dialogs now include an **Add to Command Palette** toggle for Single, Dashboard, and Inline Pill presets.
- **Outer Neon Glow & Auto-Scroll Picker**: Decoupled neon glow (`box-shadow` only) from border color/width/style, fixed Live Preview paint clipping, and added smooth auto-scroll when opening the Color Picker or Gradient Studio.
- **Scoped UI Icon Animations**: Hovering or clicking a Settings/Studio button animates only that specific icon without re-triggering sibling icons.
- **Redesigned 3-Tab Bento Settings UI**: Streamlined top navigation (*Presets & Palettes*, *Defaults & Commands*, *Syntax Guide*), moved **Standard Callouts** into the *Presets & Palettes* sub-tabs (`Single Styles | Multi-Callout Layouts | Inline Pills | Standard Callouts | Color Palette`), and added horizontal multi-column layouts for **Color Palette** and **Defaults & Commands**.


---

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
- **148 Automated Unit Tests across 40 Suites** passing (`npm test`).
- **0 ESLint Errors/Warnings** (`eslint main.ts src --max-warnings 0`) and clean `tsc --noEmit` production build.

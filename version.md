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


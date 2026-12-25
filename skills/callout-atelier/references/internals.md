# Internals

How the plugin actually works: the render pipeline, the DOM contract, the settings schema, and the places where documented behaviour and real behaviour part ways. Read this when debugging, when writing CSS snippets or a theme against the plugin, or when contributing. Accurate for **Callout Atelier v1.1.3**.

## Contents

- [Source map](#source-map)
- [Processing pipeline](#processing-pipeline)
- [Precedence](#precedence)
- [DOM contract: attributes and CSS variables](#dom-contract-attributes-and-css-variables)
- [Classes the processor adds](#classes-the-processor-adds)
- [Settings schema](#settings-schema)
- [Import and export formats](#import-and-export-formats)
- [Commands](#commands)
- [Settings UI map](#settings-ui-map)
- [Known bugs and inconsistencies](#known-bugs-and-inconsistencies)
- [Build and development](#build-and-development)

---

## Source map

```
main.ts                        plugin class, command registration, post-processor hookup,
                               live-preview observer, editor-menu item
src/types.ts                   CalloutStyle, CustomLayout, SpecialCalloutsSettings,
                               CalloutConfig, GridConfig
src/constants.ts               palettes, default styles, starter inline pills, font tables,
                               BG_TINT_OPACITY=15
src/parser.ts                  extractMetadata, parseMetadata (LRU cache 500),
                               serializeMetadata, parseGridLayout, findMetadataSpan,
                               isLikelyMetadata
src/core/InlineCalloutParser.ts  mid-line [!type (meta): label] scanner (code/link-safe)
src/core/layoutLookup.ts       pure CustomLayout & box preset lookup/adapter (zero Obsidian imports)
src/core/StyleTokenEngine.ts   shared Layer 3-6 resolver (LRU cache 200) for blocks, pills & previews
src/rendering/InlineCalloutEngine.ts  CM6 ViewPlugin + Reading View post-processor for inline pills
src/processor.ts               CalloutProcessor: processCallout, applyConfig,
                               applyStyleObject, column layout, grid layout, custom layouts,
                               icon application, observer lifecycle
src/utils.ts                   resolveColor, neonStyles, createTransparentBg, toPx,
                               debounce, smartSplit, clearUtilsCaches, unwrapNestedSvg,
                               normalizeSmilAnimation
src/utils/colorMath.ts         HSV/Hex color conversion helpers
src/settings/SettingsTab.ts    Slim 3-tab orchestrator + StyleEditorModal, StandardStyleEditorModal,
                               ImportSettingsModal, ConfirmResetModal
src/settings/PresetSectionController.ts  Presets & Palettes (Single, Multi, Inline, Standard, Colors)
src/settings/StandardAndDefaultsView.ts Standard Callouts & Defaults/Commands Bento views
src/settings/SettingsContext.ts Shared BaseSettingsSection primitives & tab/sub-tab types
src/modals/*.ts                BaseScModal, InsertCalloutModal (Single/Inline),
                               MultiColumnBuilderModal, IconPickerModal, ChangelogModal
src/ui/*.ts                    UIComponents, VirtualizedIconGrid, iconUtils, animatedIcons,
                               CalloutEditorSuggest (>[! and [! autocomplete)
styles.css                     every visual rule; the only place !important lives
```

Roughly 6,500 lines, of which `SettingsTab.ts` is about a third.

---

## Processing pipeline

The plugin registers a single markdown post-processor. For every rendered element it finds each `.callout` and runs `processCallout`:

1. If `data-callout` is `multi-callout`, hide the title (add `sc-hidden`) — the wrapper continues processing so named layouts are extracted and applied.
2. Locate `.callout-title`; abort if missing.
3. Take `.callout-title-inner` (falling back to the title element), creating it if needed, and read its text.
4. Build a cache key from `calloutType + pipeMetadata + fullText + storedMeta`. A `WeakMap` skips an element already processed with the same key.
5. Apply modified standard style if the callout type has user-modified `bg`/`text`/`titleColor`/`link`.
6. Apply custom style if a saved preset's name equals the callout type.
7. **Fast-path**: if no pipe metadata, no `(` in the title text, and no stored metadata, return early.
8. `extractMetadata` reads the title text — accepts leading `(metadata) Title` **or** trailing `Title (metadata)`. The title text is replaced with the remainder.
9. Combine pipe metadata and extracted metadata.
10. `parseMetadata` parses into a `CalloutConfig` (LRU-cached, 500 entries).
11. `style:` preset applied via `applyStyleObject`.
12. `applyConfig` writes every parsed parameter as CSS custom properties + data attributes via `setCssProps`.
13. Grid position (`N:M`) → `applyGridLayout` sets CSS Grid placement on the wrapper (`--sc-grid-col-start/span`, `--sc-grid-row-start/span`).
14. `col:` → column layout with `requestAnimationFrame`, 120 ms retry, and mutation observer.
15. Custom layout name → `applyCustomLayoutAreas` sets CSS grid areas.

All styling is applied by setting CSS custom properties and data attributes via Obsidian's `setCssProps`. No inline styles are written directly, and every `!important` lives in `styles.css` under a data-attribute selector.

Errors inside `processCallout` are caught and logged; a broken callout never breaks the page.

---

## Precedence

Later writes win, because each step overwrites the same CSS variable:

```
built-in type defaults
  → modified standard style (settings)
    → custom preset matching the callout type
      → style: preset from metadata
        → inline metadata parameters
```

So inline metadata always wins over a preset, per property. Properties a later step does not touch survive from the earlier one — this is why `(style:card, bg:red)` keeps the card's font and border while replacing only the background.

Two flag pairs resolve by branch rather than by order: `no-icon` beats `icon:`, and `center` beats `title:center`.

---

## DOM contract: attributes and CSS variables

Everything below is set on the `.callout` element unless noted. This table is the reference for writing snippets or debugging a theme conflict.

| Feature | Attribute | CSS variables |
|---|---|---|
| Background | `data-sc-bg` | `--sc-bg-color` (a `color-mix(… 15%, transparent)`) |
| Text color | `data-sc-text` | `--sc-text-color` (applied to `> .callout-content`) |
| Title color | `data-sc-title-color` | `--sc-title-color` (title **and** its icon) |
| Icon color | `data-sc-icon-color` | `--sc-icon-color` (declared after the title rule, so it wins) |
| Border | `data-sc-border` | `--sc-border` (shorthand: `width style color`) |
| No border | `data-sc-no-border` | — |
| Border width | `data-sc-bw` | `--sc-border-width` |
| Border style | `data-sc-bs` | `--sc-border-style` |
| Radius | `data-sc-radius` | `--sc-radius` |
| Neon | `data-sc-neon` | `--sc-neon-border`, `--sc-neon-shadow` |
| Gradient | `data-sc-gradient` + `data-sc-no-border` | `--sc-gradient` |
| Font | `data-sc-font` | `--sc-font-family`, `--font-interface` |
| Font size | `data-sc-fontsize` | `--sc-font-size` |
| Compact | `data-compact="true"` | — |
| Dense | `data-dense="true"` (set alongside compact) | — |
| Center | `data-center="true"` | — |
| Title center | `data-title-center="true"` | — |
| Link color | `data-link-color="<color>"` | `--link-color`, `--link-color-hover`, `--link-internal-color`, `--link-external-color`, `--sc-link-color` |
| Link stroke | `data-link-border="dark-border"` \| `"light-border"` | — |
| Text/title stroke | `data-sc-text-border` on the content or title element | `--sc-text-border-color` |
| Columns | `data-col="N"` | `--smart-list-cols` |
| Grid position | `data-grid-pos`, `data-grid-cols`, `data-grid-row` | `--sc-grid-col-start`, `--sc-grid-col-span`, `--sc-grid-row-start`, `--sc-grid-row-span` |
| Grid span | `data-grid-span` | overrides col span via `Math.min(span, totalColumns)` |
| Custom layout | `data-sc-custom-layout` | `--sc-grid-cols`, `--sc-grid-areas` |
| Layout box binding | `data-sc-layout-box="<layout>:<areaId>"` | Resolved via Layer 4.5 (skipped when `style:none`) |
| No icon | `data-sc-no-icon="true"` | — |

`data-grid-pos`, `data-grid-row`, and `data-grid-span` drive real CSS Grid placement on the `.sc-grid-item-wrapper` wrapper element; CSS targeting `.callout[data-grid-cols]` for width has no effect because sizing lives on the wrapper, not the outer callout.

---

## Classes the processor adds

| Class | Applied to | Purpose / variables |
|---|---|---|
| `.sc-grid-item-wrapper` | the element directly under `.callout-content` | grid placement via `--sc-grid-col-start/span`, `--sc-grid-row-start/span` |
| `.sc-wrapper-bq` / `.sc-wrapper-p` | that same wrapper | strips blockquote/paragraph border, margin, padding |
| `.sc-area-inner` | the callout inside a wrapper | `--sc-callout-width: 100%`, fills grid cell |
| `.sc-area-child` | children of a custom-layout wrapper | `grid-area: var(--sc-grid-area)` |
| `.sc-multi-col-list` | each `ul`/`ol` under `col:` | grid with `--sc-list-cols` / `--sc-list-rows` |
| `.sc-multi-col-item` | each `li` | `--sc-col` / `--sc-row` placement |
| `.sc-hidden` | hidden icons / empty structural nodes | `display: none` |
| `.special-callouts-ui` | plugin modals and the settings tab | scopes all UI styling |

`.callout { overflow: hidden }` is set globally by the plugin so radii clip correctly. This also clips overflowing content — worth knowing when something inside a callout disappears.

---

## Settings schema

Stored in `.obsidian/plugins/special-callouts/data.json`:

```json
{
  "customColors":   [{ "name": "brand", "hex": "#1a73e8" }],
  "standardColors": { "red": "#e74c3c", "blue": "#3498db", "...": "..." },
  "customStyles":   [ /* CalloutStyle objects */ ],
  "standardStyles": { "note": { /* CalloutStyle */ }, "...": {} },
  "customLayouts":  [{
    "name": "my_dashboard",
    "cols": 3,
    "rows": 2,
    "gridAreas": "\"area1 area1 area2\" \"area3 area4 area2\"",
    "showInCommandPalette": false
  }],
  "defaultPreset": "core-insight",
  "defaultLayoutPreset": "note-overview",
  "defaultInlinePreset": "status-verified",
  "lastVersion": "1.1.3",
  "continuousIconAnimation": false
}
```

`CalloutStyle`:

| Field | Type | Notes |
|---|---|---|
| `name` | string | lowercase, hyphenated; doubles as the callout type |
| `bg` `border` `text` `link` | string | hex; `bg` may also hold a full `linear-gradient(...)` |
| `icon` | string | Lucide id |
| `iconColor` | string? | overrides the colour inherited from `titleColor` |
| `titleColor` | string? | |
| `font` | string? | one of the five font keys |
| `fontSize` | number? | 1–5 |
| `borderWidth` | string? | `'4'` or `'4px'` — normalized via `toPx()` |
| `borderStyle` | string? | |
| `borderRadius` | string? | used verbatim, so **include the unit** |
| `neon` | string? | hex |
| `gradient` | string? | |
| `noIcon` `compact` `center` `titleCenter` | bool? | |
| `showInCommandPalette` | bool? | whether an `insert-<name>` command is registered |

`standardStyles` holds one entry per built-in type. A type is only re-styled when its `bg`, `text`, `titleColor` or `link` differ from the shipped default — changing only, say, `borderStyle` there will not trigger it.

Defaults for the built-in types (`note` `#448aff`, `tip` `#00bfa5`, `warning` `#ff9100`, `danger` `#ff1744`, and so on) live in `src/constants.ts` as `DEFAULT_STANDARD_STYLES`.

---

## Import and export formats

Three separate clipboard-based flows, all in the settings tab:

- **Style export** — the current form as a single `CalloutStyle` JSON object.
- **Layout export ("Export All")** — the whole `customLayouts` array.
- **Style import** — accepts either a `CalloutStyle` JSON object *or* raw callout markdown.

The markdown importer is more capable than it looks: it finds the first `[!type]` line, resolves aliases (`summary`/`tldr` → `abstract`, `hint`/`important` → `tip`, `check`/`done` → `success`, `help`/`faq` → `question`, `caution`/`attention` → `warning`, `fail`/`missing` → `failure`, `error` → `danger`, `cite` → `quote`), inherits from an existing preset or standard style of that type, then overlays whatever metadata it can parse. A pasted `> [!note] (bg:#123456, neon:#ff0000) Title` becomes a saved preset.

It reads metadata from parentheses, and — unlike the renderer — also accepts the pipe form. That asymmetry is the origin of the pipe-syntax confusion described below.

---

## Commands

Registered in `main.ts`, all available from the command palette and assignable to hotkeys:

| Id | Name | Behaviour |
|---|---|---|
| `open-special-callout-studio` | Callout Studio (Create / Edit Single & Multi)... | Unified studio modal. If the selection or current line contains `[!multi-callout]`, opens `MultiColumnBuilderModal`; otherwise `InsertCalloutModal`. |
| `view-changelog` | View What's New / Changelog | Fetches `version.md` and opens `ChangelogModal`. |
| `insert-<style-name>` | Insert "<name>" Callout | One per saved custom style with `showInCommandPalette === true`. |
| `insert-layout-<layout-name>` | Insert "<name>" Layout | One per saved custom layout with `showInCommandPalette === true`. |

Older command IDs (`insert-special-callout-modal`, `insert-special-callout-single`, `multi-column-dashboard-builder`, `insert-custom-callout`, `insert-multi-column-layout`, `change-current-callout-icon`) do **not** exist in v1.1.3 — they were superseded by the unified studio plus per-style and per-layout commands.

---

## Settings UI Map

**Settings → Community plugins → Callout Atelier** (3-tab Bento UI):

1. **Presets & Palettes (`line-md-paint-drop-half-filled`)** — Centered sub-tabs:
   - **Single Styles (`line-md-single-callout`)**: searchable preset cards, Starter Presets, Bento `StyleEditorModal`.
   - **Multi-Callout Layouts (`line-md-grid-3`)**: Starter Layouts, opens `MultiColumnBuilderModal` in preset mode.
   - **Inline Pills (`generative-pill`)**: searchable `inlinePresets` cards, Starter Pills, Inline Pill editor.
   - **Standard Callouts (`line-md-star-alt`)**: cards for Obsidian's 13 canonical callout types (`note`, `tip`, `warning`, `danger`, etc.).
   - **Color Palette (`line-md-paint-drop-filled`)**: full-width horizontal grids for standard hex overrides + custom named colors.
2. **Defaults & Commands (`line-md-cog-loop`)** — Full-width horizontal Bento layout:
   - **Studio & Behavior Defaults**: `Default Studio Preset` (`core-insight`), `Continuous Icon Animation` toggle with **`i` info panel** (documenting Obsidian icon registry / Iconize / Colorful Folders animated icons). Inline callout pills are always enabled out of the box — there is no `enableInlineCallouts` toggle.
   - **Command Palette & Hotkeys**: tabbed (`Styles` | `Layouts` | `Inline Pills`) multi-column grid of `showInCommandPalette` toggles with Enable/Disable All.
   - **Backup & Data** + **Support Callout Atelier** side-by-side at the bottom.
3. **Plugin Guide (`line-md-text-box-multiple`)** — Collapsible sections covering Block Callouts (`>[!`), Inline Callout Pills (`[!`), Colors & Gradients, Typography & Readability, Borders & Icons, and Multi-Callout Grids.

---

## Known bugs and inconsistencies

### Fixed since v1.0.x

- **Metadata position**: trailing `Title (metadata)` is now parsed in addition to leading `(metadata) Title`. Older docs claiming metadata must be immediately after `]` are outdated for v2.0.x.
- **Font names**: `code` and `heading` are not accepted; the five values are `mono`, `serif`, `sans`, `hand`, `marker`.
- **Cache size**: the parser LRU cache holds 500 entries (not 250).
- **Neon glow**: built with `color-mix`, so 3-digit hex and bare CSS keywords work. Pre-v1.0.8 concatenated alpha suffixes and silently lost the glow on short hexes.
- **Units**: `border-width:4px` and `radius:20px` no longer produce `4pxpx`; `toPx()` normalizes all paths.
- **Grouped values**: `key:(a, b)` works on every parameter since v1.0.9, not just `text:`/`title:`/`link:`.
- **Preset names with colons**: `style:Note: Important` keeps the whole name; pre-v1.0.9 was cut at the first colon.
- **Type aliases**: `tldr`/`summary` → `abstract`, etc. resolve to canonical types; aliases are not separate settings entries.
- **Layout names vs flags**: `no-icon`, `noicon`, `center`, `compact`, `dense` are reserved; a layout cannot be named after one.

### Open

1. **Grid position/row/span now drive real CSS Grid.** `data-grid-pos`, `data-grid-row`, and `data-grid-span` control `--sc-grid-col-start/span` and `--sc-grid-row-start/span` on the `.sc-grid-item-wrapper`. Earlier versions treated only `M` as meaningful; row and span are now honored.
2. **A deleted preset loses its command** on the next `refreshStyleCommands()` call (triggered on save/delete/disable). Creating one registers its command straight away.
3. **Presets have no `dense` toggle** in the settings UI, though the inline parameter exists.
4. **`gradient:` splits on `-`**, so a custom color name containing a hyphen cannot be used as a gradient stop. Inline shorthand only; a preset stores the finished CSS function and is passed through untouched.
5. **The settings preview card assumes `bg` is a hex.** It builds its swatch by appending an alpha suffix to the value, so a gradient preset previews as an empty card even though it renders correctly in a note.
6. **Fifteen `sc-style-*` rules are defined but never applied.** Dead weight in the stylesheet rather than a defect; tests check the dangerous direction (applied but undefined) and deliberately do not fail on this one.
7. **`createPanelHeader` suppresses its own separator border.** Cosmetic; fixing it changes how the settings tab looks.

---

## Build and development

```bash
npm install
npm run dev        # esbuild watch
npm run typecheck  # npx tsc --noEmit
npm test           # node:test + node:assert/strict
npm run build      # tsc + esbuild
```

The tests build the real source with esbuild rather than keeping a copy of it, so they cannot drift from the code. Two structural guard tests exist:

- `settings-roundtrip.test.mjs` — every field the style form saves must be restored when a preset is reopened.
- `styles.test.mjs` — every generated `sc-style-*` / `sc-var-*` class the code applies must exist in `styles.css`, and nothing may assign `element.style`, `innerHTML` or `!important` from TypeScript.

esbuild bundles `main.ts` into a single `main.js`. TypeScript, `obsidian` typings, `minAppVersion` 1.4.0, `isDesktopOnly: false`.

A release is exactly three files — `main.js`, `manifest.json`, `styles.css` — dropped into `<vault>/.obsidian/plugins/callout-atelier/`.

When changing the processor, keep to the established pattern: set a data attribute plus CSS custom properties from TypeScript, and put the actual declaration in `styles.css`. Writing to `element.style` directly fails Obsidian's plugin review.

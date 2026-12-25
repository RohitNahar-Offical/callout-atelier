---
name: callout-atelier
description: Deterministic markdown generation, styling, and debugging guide for AI coding and authoring agents using the Callout Atelier plugin in Obsidian (v1.1.3). Covers inline metadata syntax, parameter matrices, multi-column list reflow (col:N), short-syntax custom dashboard layouts (multi-callout with Layer 4.5 box preset inheritance, style:none, and style:<layout>.<boxId>), inline callout pills, and DOM/CSS contract.
---

# Callout Atelier — AI Agent Operational Guide (v1.1.3)

This skill instructs AI agents on emitting, transforming, and debugging Obsidian callouts styled with the **Callout Atelier** plugin (`callout-atelier`). All styling is driven by plain markdown metadata embedded directly in note files (or inherited from saved dashboard layouts).

---

## 1. Core Syntax & Grammar

### Canonical Form

```markdown
> [!type] (param:value, param:value, flag) Title Text
> Content lines...
```

### Inline Callout Pills (`[!type: label]`)

Mid-sentence styled pills work inside paragraphs, lists, and tables in both Reading View and Live Preview:

```markdown
Release status: [!status-verified: Ready] — see [!tip (neon:cyan): Migration Notes].
```

- Starter inline pill presets: `status-verified`, `critical-risk`, `insight-pill`, `fleeting-note`, `evergreen-ref`, `priority-now`, `moc-link`, `concept-axiom`, `key-term`, `action-item`, `question-open`, `source-cite`, `idea-spark`, `deadline-due` (legacy names like `verified-badge` still resolve via aliases).
- Inline pills are always enabled in both Reading View and Live Preview.
- Tokens inside inline code (`` `[!note: x]` ``), fenced code blocks, and Markdown links are skipped.

### Grammar Rules for Generation

1. **Metadata Position**: The parenthesized block `(...)` may appear **immediately after `]`** (leading) OR at the **end of the title text** (trailing). The parser (`extractMetadata`) accepts both:
   - `> [!note] (bg:red) Title`  (VALID — leading, recommended)
   - `> [!note] Title (bg:red)`  (VALID — trailing, supported since v2.0.x)
   - `> [!note|bg:red] Title`   (INVALID — pipe syntax is never rendered by the renderer)
   
   The insert command always emits leading metadata: `> [!type] (meta) Title`.

2. **Key-Value Separation**: Comma-separated (`param:value, flag`). Keys are case-insensitive (`BG:red` works).

3. **Grouped Parameters**: Nested parentheses expand to repeated key:value pairs: `text:(white, dark-border)` → `text:white, text:dark-border`. Works on every parameter since v1.0.9. Groups cannot nest inside groups.

4. **Callout Type**:
   - Standard: `note`, `tip`, `warning`, `danger`, `success`, `question`, `example`, `quote`, `todo`, `info`, `abstract`, `failure`, `bug`.
   - Obsidian aliases resolve to canonical types: `summary`/`tldr` → `abstract`, `hint`/`important` → `tip`, `check`/`done` → `success`, `help`/`faq` → `question`, `caution`/`attention` → `warning`, `fail`/`missing` → `failure`, `error` → `danger`, `cite` → `quote`.
   - Container: `multi-callout` (wrapper for grid dashboards).
   - Saved Presets: `> [!preset-name]` applies a custom preset whose name matches the type; or `style:my-preset` inside metadata.

5. **Parentheses Safety**: Non-metadata parenthesized text in titles (e.g. `(Phase 1)`) is preserved — only a balanced `(...)` that looks like metadata is consumed.

---

## 2. Precedence Hierarchy (Highest to Lowest)

Each step overwrites the same CSS custom properties, so later writes win:

1. **Inline Metadata Parameters** — `(bg:red, compact)` — applied last (Layer 6), always wins per-property
2. **`style:` Preset or Layout Box** — `(style:ocean-deep)` or `(style:<layout>.<boxId>)` — Layer 5 (`style:none` opts out of Layer 4.5 and Layer 5)
3. **Parent Layout Box Preset** — `data-sc-layout-box="<layout>:<areaId>"` inside `> [!multi-callout] (<layout>)` (Layer 4.5, direct from `customLayouts[].boxes[]`)
4. **Custom Preset matching Callout Type** — `> [!core-insight]` where a saved custom style has that name (Layer 4)
5. **Modified Standard Style** — user-edited `note`/`tip`/etc. in settings (Layer 3, only when dirty vs built-in defaults)
6. **Obsidian Native Theme Styles** — fallback for anything unset (unmodified standard callouts never inject plugin defaults)

Two flag pairs resolve by branch rather than by order: `no-icon` beats `icon:`; `center` beats `title:center`.

---

## 3. Exhaustive Parameter Matrix

| Parameter | Aliases | Value | Default | Notes |
|---|---|---|---|---|
| `bg:` | `background:` | Hex, named, CSS color | — | `color-mix(in srgb, <color> 15%, transparent)` — a **tint**, not a fill. For solid panels use `gradient:`. |
| `border:` | — | Hex, named, `none` | Type accent | Replaces Obsidian's left stripe with a 4-side border. `border:none` strips it. |
| `border-width:` | `bw:` | Number or `Npx` | `1px` | `bw:4` and `bw:4px` equivalent; `toPx()` normalizes units. |
| `border-style:` | `bs:` | Any CSS keyword | `solid` | `solid`, `dashed`, `dotted`, `double`, `groove`, `ridge`, `inset`, `outset` all pass through. |
| `radius:` | — | Number or `Npx` | `8px` | `radius:0` sharp corners; large values approach a pill. |
| `text:` | — | Color, `dark-border`, `light-border` | Theme text | Content text only. `dark-border`/`light-border` add a `-webkit-text-stroke` + shadow. |
| `title:` | — | Color, `center`, `dark-border`, `light-border` | Theme title | Colors title text **and icon**. `center` centers title only. Grouped form combines. |
| `icon-color:` | `iconcolor:` | Color | Inherits title | Overrides icon color independently. |
| `link:` | — | Color, `dark-border`, `light-border` | Theme accent | Colors `<a>` and `[[wikilinks]]` inside the callout. |
| `gradient:` | — | `c1-c2` | — | `linear-gradient(90deg, c1, c2)`, full opacity. Automatically sets `border:none` unless explicit `border:` follows. Hyphenated color names break the split — use hex. |
| `neon:` | — | Color | — | 2px solid border + outer/inner glow via `color-mix`. Best on dark `bg:`. |
| `font:` | — | `mono`, `serif`, `sans`, `hand`, `marker` | Theme font | `mono` → `var(--font-monospace)`; `serif`/`sans` start from theme variables; `hand`/`marker` visibly change on most setups. |
| `font-size:` | — | Integer `1`–`5` | `3` (1em) | `1`=0.85em, `2`=0.92em, `3`=1em, `4`=1.2em, `5`=1.5em. Out-of-range ignored. |
| `icon:` | — | Lucide, animated, or Obsidian-registered id | Type default | e.g. `sparkles`, `cpu`, `terminal`, or icons from **Iconize** / **Colorful Folders** / `addIcon()`. Re-applied on next tick to resist Obsidian's native icon reset. |
| `no-icon` | `noicon` | Flag | `false` | Hides the icon. Beats `icon:`. |
| `col:` | `column:` | Integer `1`–`6` | None | Reflows `ul`/`ol` lists inside the callout into N columns (newspaper order). |
| `span:` | — | Integer ≥ 1 | None | Grid colSpan inside a `multi-callout` container; clamped to column count. |
| `compact` | `padding:0` | Flag | `false` | Reduces padding. Essential for dashboard tiles. `padding:0` is an alias. |
| `dense` | — | Flag | `false` | `compact` + tighter line-height (`1.3`) and reduced list/paragraph margins. Superset of compact. |
| `center` | — | Flag | `false` | Centers title, content, and alignment. Beats `title:center`. |
| `title:center` | — | Flag | `false` | Centers title only; content stays left-aligned. Ignored if `center` also present. |
| `style:` | — | Preset name, `<layout>.<boxId>`, or `none` | None | Layer 5: applies a saved custom style or saved layout box preset before inline params. `style:none` opts a dashboard panel out of Layer 4.5/5 inheritance so type changes, cleared fields, and turned-off flags stick. |
| *(layout name)* | — | Bare word | None | On `multi-callout` wrapper: applies a saved Visual Layout Builder grid. Reserved flag names (`no-icon`, `noicon`, `center`, `compact`, `dense`) cannot be layout names. |

---

## 4. Multi-Column Dashboard Grid (`multi-callout`)

### Structure

```markdown
> [!multi-callout]
> > [!info] (1:3, compact, bg:#3498db) Metric A
> > **1,280**
>
> > [!success] (2:3, compact, bg:#2ecc71) Metric B
> > **$42,500**
>
> > [!warning] (3:3, compact, bg:#f39c12) Metric C
> > **3 Pending**
```

### Critical Generation Rules

1. **Separator Line**: A single `>` line MUST separate consecutive nested panels. Omitting it merges children into one blockquote.
2. **Position `(N:M)` / Row `R`**: `M` sets the grid column count; `N` selects the starting column; `R` selects the grid row. `span:N` overrides how many columns a panel occupies (clamped to `M`). Row and span are honored — panels do not merely wrap in source order.
   - `(1:2)` + `(2:2)` = two 50% columns
   - `(1:3)` + `(2:3)` + `(3:3)` = three 33% columns
   - Use `(N:M:R)` to place a panel in a specific row; use `span:N` to span multiple columns.
3. **Span `(span:N)`**: Makes a panel span N grid columns inside a multi-callout container; clamped to column count.
4. **Flags on Children**: Never put `compact`/`center` on the `[!multi-callout]` header — always on each child panel.
5. **Saved Layout**: Apply a custom Visual Layout Builder layout as a bare word on the wrapper: `> [!multi-callout] (my_dashboard)`. Children map to `area1`, `area2`, … in document order.
6. **Responsive**: Below 600px viewport, panels collapse into full-width stacked cards.

### Dataview in Dashboards

Always add `LIMIT` to Dataview queries inside panels — an unbounded query makes one panel much taller and the grid stretches its neighbours to match. `TABLE` queries are unaffected by `col:`.

---

## 5. Multi-Column Lists (`col:N`)

`col:N` reflows `ul`/`ol` lists inside a single callout into N newspaper-style columns (`ceil(itemCount / N)` rows per column, filling column-by-column top-to-bottom).

```markdown
> [!todo] (col:3, compact, bg:#1a1a2e, text:#dfe6e9, title:#00cec9) Sprint Backlog
> - [x] Database migration
> - [x] Authentication tokens
> - [ ] Webhook integration
> - [ ] Unit test coverage
```

- Only `ul`, `ol`, and Dataview list containers are columnised; paragraphs, tables, headings, code blocks are untouched.
- Applied on `requestAnimationFrame`, retried at 120ms, with a mutation observer (debounced 50ms) for async content (Dataview, embedded blocks).
- 2–4 is the practical range; no responsive breakpoint — columns don't collapse on mobile.

---

## 6. Copy-Paste Agent Templates

### Developer Terminal Card
```markdown
> [!note] (bg:#0f0e17, text:#00ff41, title:#00ff41, font:mono, border:none, no-icon) ~/production-server
> $ git pull origin main
> $ npm run build && pm2 restart app
```

### High-Priority Neon Alert
```markdown
> [!danger] (bg:#1a0000, neon:#ff0044, text:#ff6b6b, title:#ff0044, radius:8px, compact) Critical Failure
> Service **auth-gateway** is unreachable. Failover cluster activated.
```

### Stat Tile Row (3-Column)
```markdown
> [!multi-callout]
> > [!info] (1:3, gradient:#2c3e50-#3498db, text:#ffffff, title:#ffffff, compact, radius:10px) Total Users
> > ## 14,820
>
> > [!success] (2:3, gradient:#1b5e20-#2e7d32, text:#ffffff, title:#ffffff, compact, radius:10px) Revenue
> > ## $89,400
>
> > [!warning] (3:3, gradient:#e65100-#f57c00, text:#ffffff, title:#ffffff, compact, radius:10px) Churn Rate
> > ## 1.2%
```

### Centered Quote Banner
```markdown
> [!quote] (gradient:#6a11cb-#2575fc, text:#ffffff, title:#ffffff, center, radius:12px, font:serif) Architecture Principle
> Simplicity is prerequisite for reliability.
```

---

## 7. Anti-Hallucination & Failure Recovery

| AI Mistake | Why It Fails | Correct Action |
|---|---|---|
| `> [!note|bg:red] Title` | Pipe syntax is never parsed by the renderer. | `> [!note] (bg:red) Title` |
| Expecting `bg:#000` to be solid black | `bg:` is a 15% translucent tint. | `gradient:#000000-#000000` for 100% opacity. |
| `gradient:brand-blue-purple` | Hyphenated color names break the 2-color split. | `gradient:#1a73e8-#764ba2` |
| `font:code` or `font:heading` | Not accepted values; ignored silently. | `font:mono` / `font:serif` / `font:sans` / `font:hand` / `font:marker` |
| `> [!multi-callout] (compact)` | Flags on wrapper are ignored (or harmful pre-v1.0.9). | Put `compact` on each child panel instead. |
| Forgetting `>` between panels | Children merge into one blockquote. | Insert a blank `>` separator line. |
| `dense` without `compact` | `dense` implies `compact` automatically. | `dense` alone is sufficient. |
| `padding:5` | Only `padding:0` is recognized (alias for `compact`). | Use `compact`. |

---

## 8. Registered Plugin Commands & Settings Schema

### Commands (registered in `main.ts`)

| Command ID | Name | Action |
|---|---|---|
| `open-special-callout-studio` | Callout Studio (Create / Edit Single & Multi)... | Unified studio modal; switches to Multi-Column Builder when selection/line contains `[!multi-callout]`, otherwise Single Callout inserter. |
| `view-changelog` | View What's New / Changelog | Fetches `version.md` and opens `ChangelogModal`. |
| `insert-<style-name>` | Insert "<name>" Callout | One per saved custom style whose `showInCommandPalette` is true. |
| `insert-layout-<layout-name>` | Insert "<name>" Layout | One per saved custom layout whose `showInCommandPalette` is true. |

Older command IDs (`insert-special-callout-modal`, `multi-column-dashboard-builder`, `change-current-callout-icon`, etc.) do not exist in v1.1.3 — they were superseded by the unified studio plus per-style and per-layout commands.

### Settings Schema (`.obsidian/plugins/callout-atelier/data.json`)

```json
{
  "customColors": [{ "name": "brand", "hex": "#1a73e8" }],
  "standardColors": { "red": "#e74c3c", "blue": "#3498db", "...": "..." },
  "customStyles": [ { "name": "...", "bg": "...", "border": "...", "text": "...", "link": "...", "icon": "...", "iconColor": "...", "titleColor": "...", "font": "...", "fontSize": 3, "borderWidth": "1px", "borderStyle": "solid", "borderRadius": "8px", "neon": "...", "gradient": "...", "noIcon": false, "compact": false, "center": false, "titleCenter": false, "showInCommandPalette": false } ],
  "standardStyles": { "note": { /* CalloutStyle */ }, "...": {} },
  "customLayouts": [{ "name": "my_dashboard", "cols": 3, "rows": 2, "gridAreas": "\"area1 area1 area2\" \"area3 area4 area2\"", "showInCommandPalette": false }],
  "defaultPreset": "core-insight",
  "defaultLayoutPreset": "note-overview",
  "defaultInlinePreset": "status-verified",
  "lastVersion": "1.1.3",
  "continuousIconAnimation": false
}
```

### Source Map

| File | Responsibility |
|---|---|
| `main.ts` | Plugin class, command registration, markdown post-processor hook, live-preview observer, editor-menu item |
| `src/types.ts` | `CalloutStyle`, `CustomLayout`, `SpecialCalloutsSettings`, `CalloutConfig`, `GridConfig` |
| `src/constants.ts` | Palettes, default styles, font tables, `BG_TINT_OPACITY=15` |
| `src/parser.ts` | `extractMetadata`, `parseMetadata` (LRU cache 500), `serializeMetadata`, `parseGridLayout`, `findMetadataSpan` |
| `src/processor.ts` | `processCallout`, DOM styling via `setCssProps`, column layout, grid layout, custom layouts, icon application |
| `src/utils.ts` | `resolveColor`, `neonStyles`, `createTransparentBg`, `toPx`, `debounce`, `smartSplit`, `unwrapNestedSvg`, `normalizeSmilAnimation` |
| `src/settings/SettingsTab.ts` | Settings UI incl. Visual Layout Builder |
| `src/modals/*.ts` | `BaseScModal`, `InsertCalloutModal`, `MultiColumnBuilderModal`, `IconPickerModal`, `ChangelogModal` |
| `src/ui/*.ts` | `UIComponents`, `VirtualizedIconGrid`, `iconUtils` |
| `styles.css` | All visual rules; every `!important` lives here under data-attribute selectors |

### DOM Contract (key attributes on `.callout`)

`data-sc-bg`, `data-sc-text`, `data-sc-title-color`, `data-sc-icon-color`, `data-sc-border`, `data-sc-no-border`, `data-sc-bw`, `data-sc-bs`, `data-sc-radius`, `data-sc-neon`, `data-sc-gradient`, `data-sc-font`, `data-sc-fontsize`, `data-compact`, `data-dense`, `data-center`, `data-title-center`, `data-link-color`, `data-link-border`, `data-col`, `data-grid-pos`, `data-grid-cols`, `data-grid-row`, `data-grid-span`, `data-sc-custom-layout`, `data-sc-no-icon`.

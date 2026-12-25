# Settings Tab & Preset Management

## 1. Tabbed Interface Architecture

In [src/settings/SettingsTab.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/settings/SettingsTab.ts) (orchestrating `PresetSectionController.ts`, `StandardAndDefaultsView.ts`, and `SettingsContext.ts`), the configuration interface is organized into **3 primary panels** stretched across the top navigation bar:

```
[🎨 Presets & Palettes]   [⚙️ Defaults & Commands]   [📖 Plugin Guide]
```

Inside **Presets & Palettes**, a centered secondary pill navigation switches between **5 sub-tabs**:
- **Single Styles** (`line-md-single-callout`) — custom block callout presets
- **Multi-Callout Layouts** (`line-md-grid-3`) — dashboard grid templates
- **Inline Pills** (`generative-pill`) — mid-sentence inline pill presets
- **Standard Callouts** (`line-md-star-alt`) — overrides for Obsidian's 13 canonical callout types
- **Color Palette** (`line-md-paint-drop-filled`) — built-in & custom named colors (full-width horizontal grids)

### 1. Custom Presets (Presets & Palettes → Single Styles)

- Filterable search bar over `customStyles`.
- Live mini-card previews (rendered callout with gradient/border/tint).
- Actions per style: **Edit** (opens `StyleEditorModal`), **Duplicate** (appends `-copy`), **Copy JSON**, **Reset to default** (for starter presets), **Delete**.
- Card footer uses a stacked full-width layout (`.sc-card-meta-bar`) so preset names and syntax snippets never truncate behind action buttons.
- Animated UI icons in Settings and Studio replay on **click** only (not hover).
- **Starter Presets** button: bulk-imports `QUICK_START_PRESETS` (`core-insight`, `key-concept`, `literature-note`, `synthesis-hub`, `open-question`, `action-plan`, `decision-log`, `reflection-box`) into `customStyles`.
- Empty state: offers "+ Create First Style".

### 2. Multi-Column Layouts (Presets & Palettes → Multi)

- Visual layout manager with grid dimension badges (`cols × rows`).
- Mini visual grid preview using saved `gridAreas` and per-box colors.
- Actions per layout: **Edit** (opens `MultiColumnBuilderModal` in preset mode), **Copy JSON**, **Reset to default** (for starter layouts), **Delete**.
- Each layout card shows the insert snippet: `> [!multi-callout] (name)`.

### 3. Inline Pills (Presets & Palettes → Inline Pills)

- Searchable grid of `inlinePresets` with live pill previews rendered via `buildInlineCalloutPill()`.
- **Starter Pills** button: imports the 14 curated PKM inline pill presets (`status-verified`, `critical-risk`, `insight-pill`, `fleeting-note`, `evergreen-ref`, `priority-now`, `moc-link`, `concept-axiom`, `key-term`, `action-item`, `question-open`, `source-cite`, `idea-spark`, `deadline-due`).
- Actions per pill: **Edit** (opens `StyleEditorModal` in Inline Pill mode), **Duplicate**, **Copy JSON**, **Reset to default** (for starter pills), and **Delete**.

### 4. Standard Callouts (Presets & Palettes → Standard Callouts)

Color and icon overrides for Obsidian's 13 canonical callout types (`note`, `abstract`, `info`, `todo`, `tip`, `success`, `question`, `warning`, `failure`, `danger`, `bug`, `example`, `quote`). Each card shows a preview, the `[!type]` badge, **Customize** (opens `StandardStyleEditorModal`), and **Reset to default**.

Aliases (`summary`→`abstract`, `tldr`→`abstract`, `hint`→`tip`, `important`→`tip`, `check`→`success`, `done`→`success`, `help`→`question`, `faq`→`question`, `caution`→`warning`, `attention`→`warning`, `fail`→`failure`, `missing`→`failure`, `error`→`danger`, `cite`→`quote`) resolve to their canonical type and do not create separate settings rows.

### 5. Color Palette (Presets & Palettes → Color Palette)

- Full-width stacked cards with responsive multi-column horizontal chip grids (`repeat(auto-fill, minmax(150px, 1fr))`).
- **Built-in Color Keywords** (`standardColors`): 10 defaults (red, blue, green, yellow, orange, purple, pink, teal, grey, gray). Each editable via native `<input type="color">`.
- **Custom Named Colors** (`customColors`): user-defined `{ name, hex }` tokens usable directly in markdown: `> [!note] (bg:brand, text:accent)`.
- Add row with name + hex + color picker; delete per entry.

### 6. Defaults & Commands

- Full-width horizontal Bento layout (`DefaultsBentoView`):
  - **Studio & Behavior Defaults**: one shared preview box with **`Callout | Dashboard | Pill`** tabs (auto-switching when focusing/changing any selector), a compact 3-column row of vertical dropdowns (**Default Callout**, **Default Dashboard**, **Default Pill**), a **Reset** button that restores all 3 defaults, and the **Continuous Icon Animation** toggle (`continuousIconAnimation`). Inline callout pills are always enabled out of the box.
  - **Command Palette & Hotkeys**: tabbed (`Styles` | `Layouts` | `Inline Pills`) responsive multi-column grid of per-item `showInCommandPalette` toggles with **Enable All / Disable All** actions.
  - **Backup & Data** + **Support Callout Atelier**: side-by-side bottom row with **Export JSON**, **Import JSON...**, **Reset All Settings**, and GitHub Sponsors link.

### 7. Plugin Guide

Collapsible sections covering: Core Syntax, Colors & Gradients, Typography & Readability, Borders & Icons, Layouts/Lists/Multi-Callout Grids — each with example code blocks.

---

## 2. Default Studio Presets & Playback (`defaultPreset` / `defaultLayoutPreset` / `defaultInlinePreset`)

Settings stored at the top level of `SpecialCalloutsSettings` (`DEFAULT_SETTINGS` in `src/constants.ts`):

| Setting | Options / Values | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `defaultPreset` | Any saved `customStyles` name, standard callout key, or `''` | `'core-insight'` | Preset pre-loaded when opening Callout Atelier for a new single callout |
| `defaultLayoutPreset` | Any saved `customLayouts` name | `'note-overview'` | Layout pre-loaded when opening Callout Atelier in Dashboard mode |
| `defaultInlinePreset` | Any saved `inlinePresets` name or standard callout key | `'status-verified'` | Preset pre-loaded when opening Callout Atelier in Inline Pill mode |
| `continuousIconAnimation` | Boolean | `false` | Loops single-shot animated icons (e.g. `line-md`) continuously in Editing & Reading views |
| `lastVersion` | Semver string | `''` | Tracks last seen version to show `ChangelogModal` once after update |

> Note: `enableInlineCallouts` remains accepted in JSON imports for backward compatibility, while inline pills are always rendered in Reading View and Live Preview. The Corner Radius slider in Studio clamps its display readout to `30px` for capsule presets (`999px`) without altering saved preset values unless dragged.

---

## 3. Integrated Color Palette System

The Color Palette section allows users to define named colors (`brand: #6366f1`, `accent: #ec4899`):

- Names can be used directly in markdown metadata: `> [!note] (bg:brand, text:accent)`.
- `standardColors` are the 10 built-in keywords; `customColors` are user-added `{ name, hex }` entries.
- `resolveColor()` in `src/utils.ts` checks standard palette first, then custom colors, then passes unknown values through as-is (assumed hex/CSS color).

---

## 4. Preset Export & Import

### JSON Schema

Settings are serialized to Obsidian's `data.json` via `saveData()` / `loadData()`:

```json
{
  "customColors": [{ "name": "brand", "hex": "#6366f1" }],
  "standardColors": { "red": "#e74c3c", "blue": "#3498db" },
  "customStyles": [
    {
      "name": "glass-hero",
      "bg": "#7c4dff",
      "border": "#7c4dff",
      "text": "",
      "link": "",
      "icon": "sparkles",
      "iconColor": "",
      "titleColor": "",
      "font": "",
      "fontSize": 3,
      "borderWidth": "1px",
      "borderStyle": "solid",
      "borderRadius": "8px",
      "neon": "",
      "gradient": "",
      "compact": false,
      "center": false,
      "titleCenter": false,
      "noIcon": false,
      "showInCommandPalette": false
    }
  ],
  "standardStyles": { "note": { "name": "note", "bg": "#448aff", … }, … },
  "customLayouts": [
    {
      "name": "dashboard",
      "cols": 2,
      "rows": 2,
      "gridAreas": "\"area1 area1\" \"area2 area3\"",
      "boxes": [ { "id": "area1", … } ],
      "showInCommandPalette": false
    }
  ],
  "defaultPreset": "core-insight",
  "defaultLayoutPreset": "note-overview",
  "defaultInlinePreset": "status-verified",
  "lastVersion": "1.1.3",
  "continuousIconAnimation": false
}
```

### Import Handling

- **Merge Mode**: Adds new styles/layouts/colors while preserving existing user modifications.
- Arrays are replaced wholesale on load; objects (`standardColors`, `standardStyles`) are shallow-merged with defaults so saved keys survive schema changes.

# Settings Tab & Preset Management

## 1. Tabbed Interface Architecture

In [src/settings/SettingsTab.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/settings/SettingsTab.ts), the configuration interface is organized into **4 primary panels** (pill navigation):

```
[🎨 Presets & Palettes]  [📝 Standard Callouts]  [⚙️ Defaults & Commands]  [📖 Syntax Guide]
```

Inside **Presets & Palettes**, a secondary pill navigation switches between:
- **Single Styles** — custom callout presets
- **Multi-Callout Layouts** — dashboard grid templates
- **Color Palette** — built-in & custom named colors

### 1. Custom Presets (Presets & Palettes → Single Styles)

- Filterable search bar over `customStyles`.
- Live mini-card previews (rendered callout with gradient/border/tint).
- Actions per style: **Edit** (opens `StyleEditorModal`), **Duplicate** (appends `-copy`), **Delete**.
- **Starter Presets** button: bulk-imports `QUICK_START_PRESETS` (Ocean Deep, Neon Glow, Forest, Sunset) into `customStyles`.
- Empty state: offers "+ Create First Style".

### 2. Multi-Column Layouts (Presets & Palettes → Multi)

- Visual layout manager with grid dimension badges (`cols × rows`).
- Mini visual grid preview using saved `gridAreas` and per-box colors.
- Actions per layout: **Edit** (opens `MultiColumnBuilderModal` in preset mode), **Delete**.
- Each layout card shows the insert snippet: `> [!multi-callout] (name)`.

### 3. Color Palette (Presets & Palettes → Colors)

- **Built-in Color Keywords** (`standardColors`): 10 defaults (red, blue, green, yellow, orange, purple, pink, teal, grey, gray). Each editable via native `<input type="color">`.
- **Custom Named Colors** (`customColors`): user-defined `{ name, hex }` tokens usable directly in markdown: `> [!note] (bg:brand, text:accent)`.
- Add row with name + hex + color picker; delete per entry.

### 4. Standard Callouts

Color and icon overrides for Obsidian's 13 canonical callout types (`note`, `abstract`, `info`, `todo`, `tip`, `success`, `question`, `warning`, `failure`, `danger`, `bug`, `example`, `quote`). Each card shows a preview, the `[!type]` badge, **Customize** (opens `StandardStyleEditorModal`), and **Reset to default**.

Aliases (`summary`→`abstract`, `tldr`→`abstract`, `hint`→`tip`, `important`→`tip`, `check`→`success`, `done`→`success`, `help`→`question`, `faq`→`question`, `caution`→`warning`, `attention`→`warning`, `fail`→`failure`, `missing`→`failure`, `error`→`danger`, `cite`→`quote`) resolve to their canonical type and do not create separate settings rows.

### 5. Defaults & Commands

- **New Callout Defaults** (`defaultPreset`): live-preview box + **Default Studio Preset** selector (choosing any saved style/preset, standard callout, or `None`; defaults to `'obsidian-glass'`) + **Continuous Icon Animation** toggle (`continuousIconAnimation`).
- **Command Palette & Hotkeys**: per-item `showInCommandPalette` toggles for custom styles and multi-layouts. Granular Enable All / Disable All. Notice reminds user to reload Obsidian to register new commands.
- **Backup & Data**: **Export JSON** (copies full settings JSON to clipboard), **Import JSON...** (opens `ImportSettingsModal`), **Reset All Settings** (opens `ConfirmResetModal`).
- Sponsor card linking to GitHub Sponsors.

### 6. Syntax Guide

Collapsible sections covering: Core Syntax, Colors & Gradients, Typography & Readability, Borders & Icons, Layouts/Lists/Multi-Callout Grids — each with example code blocks.

---

## 2. Default Studio Preset & Playback (`defaultPreset` / `continuousIconAnimation`)

Settings stored at the top level of `SpecialCalloutsSettings` (`DEFAULT_SETTINGS` in `src/constants.ts`):

| Setting | Options / Values | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `defaultPreset` | Any saved `customStyles` name, standard callout key, or `''` | `'obsidian-glass'` | Preset pre-loaded when opening Callout Studio for a new callout |
| `continuousIconAnimation` | Boolean | `false` | Loops single-shot animated icons (e.g. `line-md`) continuously in Editing & Reading views |
| `lastVersion` | Semver string | `''` | Tracks last seen version to show `ChangelogModal` once after update |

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
  "defaultPreset": "obsidian-glass",
  "lastVersion": "2.1.0",
  "continuousIconAnimation": false
}
```

### Import Handling

- **Merge Mode**: Adds new styles/layouts/colors while preserving existing user modifications.
- Arrays are replaced wholesale on load; objects (`standardColors`, `standardStyles`) are shallow-merged with defaults so saved keys survive schema changes.

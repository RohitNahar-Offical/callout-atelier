<p align="center">
  <img src="https://img.shields.io/github/v/release/RohitNahar-Offical/callout-atelier?style=flat&color=f39c12&label=Release" alt="Version"/>
  <img src="https://img.shields.io/github/downloads/RohitNahar-Offical/callout-atelier/total?style=flat&color=blueviolet&label=Downloads" alt="Downloads"/>
  <a href="https://github.com/sponsors/RohitNahar-Offical"><img src="https://img.shields.io/badge/Sponsor-RohitNahar--Offical-ea4aaa?style=flat&logo=github-sponsors" alt="Sponsor RohitNahar-Offical"/></a>
</p>

# Callout Atelier: Custom Callouts, Inline Pills, Gradients & Multi-Column Dashboards for Obsidian

> **Turn plain Obsidian callouts into colorful cards, inline highlight badges, and multi-column note dashboards—no CSS coding required.**

**Callout Atelier** is an easy-to-use Obsidian plugin for **note-taking, idea capture, and personal knowledge management (PKM)**. Design custom callouts, **inline callout pills**, **gradient backgrounds**, **neon glows**, and **multi-column dashboards** with a simple visual editor—or type short options directly in Markdown. Everything looks the same in both **Live Preview** and **Reading View**.

---

## Why People Love Callout Atelier

- **Visual Callout Builder (No CSS Needed)** — Right-click anywhere in a note to design single callouts, side-by-side dashboards, or inline badges with a live preview.
- **Smart Color Theme Generator** — Pick one color and a mood (*Editorial*, *Vivid*, *Pastel*, *Neon*, or *AAA Crisp*) to generate a matching, easy-to-read palette automatically. Colors adapt smoothly between **Light Mode** and **Dark Mode**, with a built-in readability checker.
- **Ready-Made Note-Taking Presets** — Start immediately with 8 block callouts (*Core Insight*, *Key Concept*, *Literature Note*, *Synthesis Hub*, *Open Question*, *Action Plan*, *Decision Log*, *Reflection Box*), 4 dashboards, and 14 inline badges built for study, research, and project notes.
- **Inline Callout Pills** — Add colorful little badges right inside a sentence, bullet list, or table (like `[!status-verified: Done]` or `[!deadline-due: Friday]`).
- **Multi-Column Callout Dashboards** — Place callouts side by side in clean rows and grids using the drag-to-merge layout builder.
- **Multi-Column Lists** — Turn long bullet lists, checklists, and Dataview results into 2–6 neat columns with `(col:3)`.
- **Fast Autocomplete** — Type `>[!` for callouts and dashboards, `[!` mid-sentence for inline pills, or `(` to browse styling options without memorizing syntax.
- **Same Look Everywhere** — Custom colors, fonts, borders, icons, and layouts match across **Live Preview** and **Reading View**, and work peacefully alongside **Callout Studio**.
- **Safe Updates & Easy Backups** — Your saved presets are never deleted when updating, older preset names keep working automatically, and you can export/import your setup between vaults.

---

## Visual Preview

Open the visual editor anytime:

- **Right-click** inside any note, callout, or inline pill → **Callout Atelier (Create / Edit)...**
- **Type `>[!`** for callouts & dashboards, **`[!`** mid-sentence for inline pills, or **`(`** for styling options.
- Or open the **Command Palette** (`Ctrl+P` / `Cmd+P`) → **Create / Edit Callout (Single & Multi)...**

<table>
  <thead>
    <tr>
      <th width="50%" align="center">Single Callout Editor</th>
      <th width="50%" align="center">Smart Color Theme Generator</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-single-callout.jpg" alt="Callout Atelier single callout editor showing Core Insight preset" width="420" /><br/>
        <sub><em>Design single callouts, pick icons, adjust fonts, borders, and folding</em></sub>
      </td>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-color-picker.jpg" alt="Callout Atelier OKLCH color theme generator with readability badge and color picker" width="420" /><br/>
        <sub><em>One-click color palettes, readability checker, and custom color picker</em></sub>
      </td>
    </tr>
    <tr>
      <th width="50%" align="center">Multi-Column Dashboard Preview</th>
      <th width="50%" align="center">Dashboard Layouts &amp; Grid Builder</th>
    </tr>
    <tr>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-dashboard-builder.jpg" alt="Callout Atelier multi-column dashboard preview with Note Overview layout" width="420" /><br/>
        <sub><em>Edit each dashboard card live with quick switcher buttons</em></sub>
      </td>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-grid-matrix.jpg" alt="Callout Atelier layout presets and drag-to-merge grid matrix" width="420" /><br/>
        <sub><em>One-click dashboard templates and drag-to-merge layout builder</em></sub>
      </td>
    </tr>
    <tr>
      <th colspan="2" align="center">Inline Callout Pill Editor</th>
    </tr>
    <tr>
      <td colspan="2" align="center">
        <img src="assets/desktop/studio-inline-pill-gradient.jpg" alt="Callout Atelier inline callout pill editor with live sentence preview" width="520" /><br/>
        <sub><em>Preview inline badges inside a sentence before inserting them</em></sub>
      </td>
    </tr>
  </tbody>
</table>

---

## Inline Callout Pills

Highlight important statuses, dates, terms, and ideas right inside normal text—no big box required:

```markdown
Project update: [!status-verified: Ready] — review [!key-term: Key Notes] before [!deadline-due: Friday].
```

- **Quick insert:** Type `[!` mid-sentence to choose a badge and immediately type your label.
- **Easy editing:** Click a badge in Live Preview to edit its text, or right-click it → **Callout Atelier (Create / Edit)...** to restyle it visually.
- **14 built-in badges:** `status-verified`, `critical-risk`, `insight-pill`, `fleeting-note`, `evergreen-ref`, `priority-now`, `moc-link`, `concept-axiom`, `key-term`, `action-item`, `question-open`, `source-cite`, `idea-spark`, and `deadline-due`.
- Turn inline pills on or off anytime in **Settings → Defaults & Commands**.

---

## Quick Formatting Cheat Sheet

You can always use the visual editor, or type short options right inside parentheses:

- **Block callout:** `> [!core-insight] Title` or `> [!note] (border:blue, icon:sparkles) Title`
- **Dashboard (short syntax):** `> [!multi-callout] (note-overview)` — panels automatically inherit their styles from the saved layout preset, so you don't need to repeat inline metadata. Add inline overrides only when tweaking a single panel (e.g. `>> [!info] (title:#ff0000) Core Thesis`), use `style:<layout>.<boxId>` to reuse any box's style directly, or use `style:none` to opt a panel out of the layout preset.
- **Inline pill:** `[!status-verified: Done]` or `[!tip (neon:cyan): Helpful Hint]`

### Starter Presets Included
- **8 Block Callouts:** `core-insight` *(default)*, `key-concept`, `literature-note`, `synthesis-hub`, `open-question`, `action-plan`, `decision-log`, `reflection-box`
- **4 Dashboard Layouts:** `note-overview`, `research-canvas`, `sprint-snapshot`, `weekly-review`
- **14 Inline Pills:** `status-verified`, `critical-risk`, `insight-pill`, `fleeting-note`, `evergreen-ref`, `priority-now`, `moc-link`, `concept-axiom`, `key-term`, `action-item`, `question-open`, `source-cite`, `idea-spark`, `deadline-due`

### Colors & Visual Effects
| Option | Example | What it does |
| :--- | :--- | :--- |
| `bg` | `bg:#3b82f6` | Soft tinted background color |
| `text` | `text:white` | Body text color |
| `title` | `title:cyan` or `title:(center, cyan)` | Title color and/or center alignment |
| `link` | `link:orange` | Color for links inside the callout |
| `gradient` | `gradient:blue-purple` | Smooth multi-color gradient background |
| `neon` | `neon:#00f2ff` | Glowing border effect |
| `icon` | `icon:sparkles` | Any Lucide icon, animated SVG, or icon-pack icon |
| `icon-color` | `icon-color:gold` | Custom icon color |
| `no-icon` | `(no-icon)` | Hides the icon |

> **Animated & Custom Icons:** Callout Atelier automatically finds icons installed in Obsidian—including Lucide icons, **animated SVG icons**, and icons from plugins like **Iconize** or **Colorful Folders**. You can turn on **Continuous Icon Animation** in **Settings → Defaults & Commands**.

### Borders, Text & Layout
| Option | Example | What it does |
| :--- | :--- | :--- |
| `bw` | `bw:3` | Border thickness in pixels |
| `bs` | `bs:dashed` | Border line style (`solid`, `dashed`, `dotted`, `double`, `none`) |
| `radius` | `radius:12` | Rounded corner size |
| `font` | `font:mono` | Font style (`mono`, `serif`, `sans`, `hand`, `marker`) |
| `font-size` | `font-size:4` | Text size from `1` (small) to `5` (large) |
| `col` | `(col:3)` | Splits bullet lists into 2–6 columns |
| `center` | `(center)` | Centers the title and body text |
| `compact` / `dense` | `(compact)` | Tighter spacing for compact notes |

For full step-by-step examples, visit the [Usage Guide](docs/USAGE_GUIDE.md) and [`docs/`](docs/).

---

## AI Assistant Skill

Want AI assistants to write clean Callout Atelier syntax for your notes? Copy the included skill folder:

```bash
cp -r skills/callout-atelier ~/.claude/skills/
```

| File | What's inside |
| :--- | :--- |
| [`SKILL.md`](skills/callout-atelier/SKILL.md) | Core syntax rules and quick checklist |
| [`references/parameters.md`](skills/callout-atelier/references/parameters.md) | Full list of styling options and colors |
| [`references/layouts.md`](skills/callout-atelier/references/layouts.md) | Multi-column lists, dashboards, and Dataview tips |
| [`references/recipes.md`](skills/callout-atelier/references/recipes.md) | Ready-to-copy callout examples |
| [`references/internals.md`](skills/callout-atelier/references/internals.md) | Technical overview and settings structure |

---

## How to Install

### From Obsidian Community Plugins (Recommended)
1. Open **Settings → Community Plugins** in Obsidian (turn off Restricted Mode if asked).
2. Click **Browse** and search for **Callout Atelier**, or open [community.obsidian.md/plugins/callout-atelier](https://community.obsidian.md/plugins/callout-atelier).
3. Click **Install**, then **Enable**.

### Early Beta via BRAT
1. Install **BRAT** from **Settings → Community Plugins**.
2. Go to **Settings → BRAT → Add Beta plugin**.
3. Paste: `https://github.com/RohitNahar-Offical/callout-atelier`
4. Click **Add Plugin**, then enable **Callout Atelier**.

### Manual Install
1. Download `main.js`, `styles.css`, and `manifest.json` from the [latest GitHub release](https://github.com/RohitNahar-Offical/callout-atelier/releases).
2. Copy them into `YourVault/.obsidian/plugins/callout-atelier/`.
3. Enable **Callout Atelier** in **Settings → Community Plugins**.

---

## Frequently Asked Questions

- **Do I need to know CSS to customize callouts?**
  No. Use the visual builder to pick colors, icons, borders, gradients, and dashboard layouts with live previews.
- **How do I make side-by-side or multi-column callouts in Obsidian?**
  Open **Callout Atelier → Dashboard** to choose a layout template or drag cells together visually.
- **Will updating delete my saved presets or break old notes?**
  No. Your existing presets stay safe, new starter presets are added without overwriting yours, and older names like `obsidian-glass`, `editorial-bento`, and `verified-badge` continue to display automatically.
- **Does it work in Light Mode and Dark Mode?**
  Yes. Built-in automatic contrast adaptation keeps colors clear and readable in both Light and Dark themes.
- **Does it work with Dataview lists?**
  Yes. Add `(col:2)` through `(col:6)` to flow checklists, bullet lists, and Dataview lists into balanced columns.

---

## 🔒 Privacy & Permissions

Callout Atelier collects **zero telemetry or analytics**, and all callout rendering and settings stay **100% local** in your vault. The following Obsidian APIs and permissions are used strictly for specific features:

- **Vault Enumeration (`app.vault.getMarkdownFiles()`):** Used solely in the Callout Studio rich-text editor (`src/ui/UIComponents.ts`) when you type `[[` to suggest internal note titles (`basename`) for wikilink autocomplete. File contents and folder paths are never read, scanned, transmitted, or persisted.
- **Clipboard Access (`navigator.clipboard.writeText()`):** Used solely as a write-only action when you explicitly click **Export JSON** in plugin settings (`src/settings/SettingsTab.ts`) to copy your settings backup to the system clipboard. The plugin **never reads** from your clipboard.
- **External Network Requests (`raw.githubusercontent.com` & `github.com`):**
  - **Release Notes (`requestUrl`):** `src/services/ChangelogService.ts` fetches the read-only `version.md` file from `raw.githubusercontent.com/RohitNahar-Offical/callout-atelier` once after a plugin update (or when you manually run **View What's New / Changelog**). No vault data, settings, or user information is ever transmitted.
  - **Optional Support Links (`github.com`):** `src/modals/ChangelogModal.ts` and `src/settings/SettingsTab.ts` contain optional links to `github.com/sponsors/RohitNahar-Offical` that only open in your browser if you explicitly click them. No background requests are made to `github.com`.

---

## Support & Feedback

- **Report a bug or request a feature:** [GitHub Issues](https://github.com/RohitNahar-Offical/callout-atelier/issues)
- **Support development:**

<a href="https://github.com/sponsors/RohitNahar-Offical">
  <img src="https://img.shields.io/badge/Sponsor-RohitNahar--Offical-ea4aaa?style=for-the-badge&logo=github-sponsors" alt="Sponsor RohitNahar-Offical" />
</a>

---

## More Plugins by Rohit Nahar

- **[Colorful Folders](https://github.com/RohitNahar-Offical/colorful-folders-obsidian)** ([Obsidian Community Store](https://community.obsidian.md/plugins/colorful-folders)) — Color-code folders, tags, and your Graph View automatically with smart and animated icons.

---

## License

MIT — See [LICENSE](LICENSE) for details.

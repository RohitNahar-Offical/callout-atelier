<p align="center">
  <a href="https://github.com/RohitNahar-Offical/callout-atelier/releases"><img src="https://img.shields.io/badge/Obsidian-Install%20via%20BRAT%20%2F%20Release-7c3aed?logo=obsidian&logoColor=white" alt="Install via BRAT or Release"/></a>
  <a href="https://github.com/sponsors/RohitNahar-Offical"><img src="https://img.shields.io/badge/Sponsor-RohitNahar--Offical-ea4aaa?style=flat&logo=github-sponsors" alt="Sponsor RohitNahar-Offical"/></a>
  <img src="https://img.shields.io/github/stars/RohitNahar-Offical/callout-atelier?style=flat&color=3498db" alt="Stars"/>
  <img src="https://img.shields.io/github/issues/RohitNahar-Offical/callout-atelier?style=flat&color=e74c3c" alt="Issues"/>
  <img src="https://img.shields.io/github/license/RohitNahar-Offical/callout-atelier?style=flat&color=2ecc71" alt="License"/>
  <img src="https://img.shields.io/github/v/release/RohitNahar-Offical/callout-atelier?style=flat&color=f39c12" alt="Version"/>
  <img src="https://img.shields.io/github/v/release/RohitNahar-Offical/callout-atelier?include_prereleases&label=BRAT%20beta&style=flat&color=ff69b4" alt="BRAT Beta Version"/>
  <img src="https://img.shields.io/github/downloads/RohitNahar-Offical/callout-atelier/total?style=flat&color=blueviolet" alt="Downloads"/>
  <a href="skills/special-callouts/"><img src="https://img.shields.io/badge/AI%20Agent%20Skill-ready-8b5cf6?style=flat" alt="AI Agent Skill"/></a>
</p>

<p align="center">
 <a href="https://github.com/sponsors/RohitNahar-Offical">❤️ Sponsor</a>
</p>

# Callout Atelier — Custom Callouts, Gradients & Bento Dashboards for Obsidian

> **Craft Bento callout dashboards, gradients, neon glows, and multi-column lists with one click — all in one visual Studio.**

**Callout Atelier** is an Obsidian plugin that turns plain Markdown callouts into custom styled cards, neon glow alerts, multi-column checklists, and responsive CSS Grid Bento dashboards—visually via the **Callout Studio** or directly in Markdown across **Live Preview** and **Reading View**.

---

## ✨ Highlights

- **Unified Bento Studio** — Right-click anywhere in a note (or use the command palette) to design single callouts and multi-panel dashboards with a live interactive preview.
- **Instant `>[!` Autocomplete** — Type `>[!` in any note to search and insert built-in callout types, custom presets, or multi-callout dashboard layouts directly from the editor.
- **Multi-Stop Gradient Studio** — Mix 2 or more colors with custom hex/HSV pickers, angles (`0°–360°`), directions (`Horiz`, `Vert`, `Diag`, `Radial`, `Conic`), rainbow mode, and curated presets.
- **Drag-to-Merge Grid Matrix** — Build custom multi-column dashboard layouts visually or start from 1-click curated presets (*Editorial Bento*, *Studio Workspace*, *Telemetry Trio*, *Minimalist Quad*).
- **Identical Live Preview & Reading View** — Custom icons, colors, typography, borders, and grids render consistently across both modes.
- **Multi-Column Lists (`col:N`)** — Automatically flow long bullet lists, tasks, and Dataview query results into 2–4 balanced columns.
- **Reusable Presets & Backup** — Save custom callout styles (`style:MyStyle`) and grid layouts, and export/import settings across vaults.

---

## 🎛️ Callout Studio

Create, customize, and preview callouts in real time before inserting or updating them in your note:

- **Right-click** anywhere in a note (or inside an existing callout) → **Callout Studio (Create / Edit)...**
- **Type `>[!`** in any note to trigger the inline **Callout Autocomplete** menu for built-in types, custom presets, and multi-callout layouts.
- Or press `Ctrl+P` / `Cmd+P` (**Command Palette**) → **Callout Studio (Create / Edit Single & Multi)**

| Single Callout Studio | Multi-Stop Gradient Mixer |
| :---: | :---: |
| ![Obsidian Callout Studio single callout editor with Obsidian Glass default](assets/studio-single-callout.jpg) | ![Obsidian Gradient Studio multi-stop linear and radial gradient mixer](assets/studio-gradient-mixer.jpg) |
| *Full-width markdown editor, typography, borders & 4×2 color tiles* | *Unlimited color stops, angles, radial/conic/rainbow & curated presets* |

| Multi-Column Dashboard Studio | Layout Presets & Grid Matrix |
| :---: | :---: |
| ![Obsidian Multi-Column Dashboard Studio Bento grid preview](assets/studio-dashboard-builder.jpg) | ![Obsidian Layout Presets and drag-to-merge Grid Matrix builder](assets/studio-grid-matrix.jpg) |
| *Live dashboard preview with quick box switcher pills* | *1-click curated layout templates and drag-to-merge grid matrix canvas* |

---



## 📖 Quick Metadata Reference

Syntax: `> [!type] (param:value, param2:value2) Title` or `> [!type] Title (param:value, param2:value2)`

### Colors & Effects
| Parameter | Example | Description |
| :--- | :--- | :--- |
| `bg` | `bg:#ff0000` | Background tint color |
| `text` | `text:white` | Body text color |
| `title` | `title:cyan` or `title:(center, cyan)` | Title color and/or centering |
| `link` | `link:orange` | Link color |
| `gradient` | `gradient:blue-purple` | Multi-color gradient (`c1-c2` or CSS `linear`/`radial`/`conic`) |
| `neon` | `neon:#00f2ff` | Neon border + glow |
| `icon` | `icon:sun` | Lucide icon name |
| `icon-color` | `icon-color:cyan` | Icon color (defaults to title color) |
| `no-icon` | `(no-icon)` | Hide callout icon |

### Borders, Typography & Layout
| Parameter | Example | Description |
| :--- | :--- | :--- |
| `border-width` / `bw` | `bw:4` | Border thickness (`px`) |
| `border-style` / `bs` | `bs:dashed` | `solid`, `dashed`, `dotted`, `double`, `groove`, `ridge`, `inset`, `outset`, `none` |
| `radius` | `radius:20` | Corner roundness (`px`) |
| `font` | `font:mono` | `mono`, `serif`, `sans`, `hand`, `marker` |
| `font-size` | `font-size:4` | Scale `1` (smallest) → `5` (largest) |
| `col` | `(col:3)` | Multi-column list layout (`2`–`4`) |
| `center` | `(center)` | Center title and body content |
| `compact` / `dense` | `(compact)` | Reduced padding (`dense` also tightens line-height) |
| Grid | `(1:2)` or `(1-2:2:1)` | Position & span inside `[!multi-callout]` |

Full documentation is available in the [Usage Guide](docs/USAGE_GUIDE.md) and [`docs/`](docs/).

---

## 🤖 AI Agent Skill

Let AI coding assistants write accurate callout and dashboard markdown for you using **[skills/special-callouts/](skills/special-callouts/)**:

```bash
cp -r skills/special-callouts ~/.claude/skills/
```

| File | Contents |
| :--- | :--- |
| [`SKILL.md`](skills/special-callouts/SKILL.md) | Syntax rules, common traps, debugging checklist |
| [`references/parameters.md`](skills/special-callouts/references/parameters.md) | Every parameter, alias, color resolution, and edge case |
| [`references/layouts.md`](skills/special-callouts/references/layouts.md) | Multi-column lists, grids, custom visual layouts, Dataview |
| [`references/recipes.md`](skills/special-callouts/references/recipes.md) | Ready-made patterns and tested color pairs |
| [`references/internals.md`](skills/special-callouts/references/internals.md) | Render pipeline, DOM/CSS contract, settings schema |

---

## 📦 Installation

### BRAT (Recommended)
1. Install the **BRAT** (*Beta Reviewers Auto-update Tester*) plugin from **Settings → Community Plugins**.
2. Open **Settings → BRAT** and click **Add Beta plugin**.
3. Enter the repository URL:
   ```text
   https://github.com/RohitNahar-Offical/callout-atelier
   ```
4. Click **Add Plugin**, then enable **Callout Atelier** in **Settings → Community Plugins**.

### Manual Installation
1. Download `main.js`, `styles.css`, and `manifest.json` from the [latest release](https://github.com/RohitNahar-Offical/callout-atelier/releases).
2. Place them in `VaultFolder/.obsidian/plugins/callout-atelier/`.
3. Enable the plugin in **Settings → Community Plugins**.

---

## ❓ FAQ & Use Cases

- **How do I create multi-column callouts or Bento dashboards in Obsidian?**
  Use `> [!multi-callout]` with nested callouts or open **Callout Studio → Dashboard** to drag-and-merge cells visually.
- **Does it work in both Live Preview and Reading View?**
  Yes. Custom colors, gradients, neon glows, Lucide icons, fonts, and CSS Grid layouts render identically in both modes.
- **Can I style Dataview lists inside callouts?**
  Yes. Adding `(col:2)` through `(col:6)` automatically reflows bullet lists, checklists, and Dataview query output into balanced columns.

---

## 📁 Project Structure

```text
callout-atelier/
├── .github/workflows/       # CI (lint, test, build) & Release workflows
├── assets/                  # Studio preview screenshots for README
├── docs/                    # Architecture, features, UI & developer documentation
│   ├── architecture/        # Core architecture, DOM/CSS system & lifecycle
│   ├── features/            # Syntax parsing, Bento dashboards, multi-col lists & effects
│   ├── internals-and-developer-guide/
│   ├── ui-and-modals/       # Callout Studio & Settings documentation
│   ├── README.md            # Documentation index
│   └── USAGE_GUIDE.md       # Complete user guide
├── skills/special-callouts/ # AI Agent skill & reference docs
├── src/                     # Plugin TypeScript source
│   ├── modals/              # Callout Studio, Dashboard Builder, Icon Picker & Changelog
│   ├── services/            # Animated icon controller & changelog service
│   ├── settings/            # Tabbed Settings UI
│   ├── ui/                  # Editor >[! suggest, virtualized icon grid & UI helpers
│   ├── utils/               # Color math & shared utilities
│   ├── constants.ts         # Default presets, palettes & settings schema
│   ├── parser.ts            # Metadata & grid parameter parser
│   ├── processor.ts         # Reading View & Live Preview callout processor
│   └── types.ts             # TypeScript interfaces
├── tests/                   # Node.js test suite (node:test)
├── main.ts                  # Plugin entry point & commands
├── styles.css               # Callout, Bento grid & Studio modal styles
└── manifest.json            # Obsidian plugin manifest
```

---

## 🔒 Privacy & Permissions

Callout Atelier collects **zero telemetry or analytics**, and all callout rendering and settings stay **100% local** in your vault. The following Obsidian APIs and permissions are used strictly for specific features:

- **Vault Enumeration (`vault.getMarkdownFiles()`):** Used solely in the Callout Studio rich-text editor (`src/ui/UIComponents.ts`) when you type `[[` to suggest internal note titles (`basename`) for wikilink autocomplete. File contents are never read, scanned, or stored.
- **Clipboard Access (`navigator.clipboard.writeText()`):** Used solely when you click **Export JSON** in plugin settings (`src/settings/SettingsTab.ts`) to copy your settings backup to the system clipboard. The plugin **never reads** from your clipboard.
- **Network Request (`requestUrl`):** Used solely in `main.ts` to fetch the read-only `version.md` release notes from this plugin's GitHub repository (`raw.githubusercontent.com/RohitNahar-Offical/callout-atelier`) once after a plugin update (or when running **View What's New / Changelog**). No vault data, settings, or user information is ever transmitted.

---

## 🤝 Contributing & Support

- **Bugs & Issues:** Report issues at [callout-atelier Issues](https://github.com/RohitNahar-Offical/callout-atelier/issues) with your Obsidian version, callout markdown, and a screenshot.
- **Sponsor:**

<a href="https://github.com/sponsors/RohitNahar-Offical">
  <img src="https://img.shields.io/badge/Sponsor-RohitNahar--Offical-ea4aaa?style=for-the-badge&logo=github-sponsors" alt="Sponsor RohitNahar-Offical" />
</a>

---

## 📄 License

MIT — See [LICENSE](LICENSE) for details.

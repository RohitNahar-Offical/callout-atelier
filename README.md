<p align="center">
  <a href="https://community.obsidian.md/plugins/callout-atelier"><img src="https://img.shields.io/badge/Obsidian-Community%20Plugin-7c3aed?logo=obsidian&logoColor=white" alt="Install from Obsidian Community Plugins"/></a>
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

# Callout Atelier — Custom Callouts, Inline Pills, Gradients & Multi-Column Dashboards for Obsidian

> **Craft multi-column callout dashboards, inline callout pills, gradients, neon glows, and multi-column lists with one click — all in one visual Studio.**

**Callout Atelier** is an Obsidian plugin that turns plain Markdown callouts into custom styled cards, mid-sentence inline callout pills, neon glow alerts, multi-column checklists, and responsive CSS Grid multi-column dashboards—visually via the **Callout Studio** or directly in Markdown across **Live Preview** and **Reading View**.

---

## ✨ Highlights

- **Unified 3-Mode Callout Studio** — Right-click anywhere in a note (or use the command palette) to design **Single** callouts, **Dashboard** multi-column grids, and **Inline Pills** with a live interactive preview and searchable type picker.
- **Inline Callout Pills (`[!type: label]`)** — Drop compact styled pills mid-sentence inside paragraphs, lists, or tables with custom presets, gradients, neon glows, fonts, and click-to-edit in Live Preview.
- **Instant `>[!` & `[!` Autocomplete** — Type `>[!` for block callouts/dashboards or `[!` mid-line for inline pills directly from the editor.
- **Multi-Stop Gradient Studio** — Mix 2 or more colors with custom hex/HSV pickers, angles (`0°–360°`), directions (`Horiz`, `Vert`, `Diag`, `Radial`, `Conic`), rainbow mode, and curated presets.
- **Drag-to-Merge Grid Matrix** — Build custom multi-column dashboard layouts visually or start from 1-click curated presets (*Editorial Bento*, *Studio Workspace*, *Telemetry Trio*, *Minimalist Quad*).
- **Identical Live Preview & Reading View** — Custom icons, colors, typography, borders, and grids render consistently across both modes.
- **Multi-Column Lists (`col:N`)** — Automatically flow long bullet lists, tasks, and Dataview query results into 2–4 balanced columns.
- **Reusable Presets & Backup** — Save custom callout styles (`style:MyStyle`) and grid layouts, and export/import settings across vaults.

---

## 🎛️ Callout Studio

Create, customize, and preview callouts in real time before inserting or updating them in your note:

- **Right-click** anywhere in a note (or inside an existing callout / inline pill) → **Callout Studio (Create / Edit)...**
- **Type `>[!`** for block callouts & dashboard layouts, or **`[!` mid-line** for **Inline Callout Pills** autocomplete.  (If you have callout studio plugin installed try to disable it because it suppress this function it will be fixed in upcoming version )
- Or press `Ctrl+P` / `Cmd+P` (**Command Palette**) → **Callout Studio (Create / Edit Single & Multi)**

<table>
  <thead>
    <tr>
      <th width="50%" align="center">Single Callout Studio</th>
      <th width="50%" align="center">Colors, Glow &amp; HSV Picker</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-single-callout.jpg" alt="Callout Studio single callout editor with Obsidian Glass default" width="420" /><br/>
        <sub><em>3-mode Studio header, markdown toolbar, typography, borders &amp; collapsible flags</em></sub>
      </td>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-color-picker.jpg" alt="Callout Studio colors, neon glow, and visual HSV color picker" width="420" /><br/>
        <sub><em>4×2 color tiles, outer neon glow, and visual HSV + palette color picker</em></sub>
      </td>
    </tr>
    <tr>
      <th width="50%" align="center">Multi-Column Dashboard Studio</th>
      <th width="50%" align="center">Layout Presets &amp; Grid Matrix</th>
    </tr>
    <tr>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-dashboard-builder.jpg" alt="Multi-Column Dashboard Studio Bento grid preview" width="420" /><br/>
        <sub><em>Live dashboard preview with quick box switcher pills</em></sub>
      </td>
      <td width="50%" align="center">
        <img src="assets/desktop/studio-grid-matrix.jpg" alt="Layout Presets and drag-to-merge Grid Matrix builder" width="420" /><br/>
        <sub><em>1-click curated layout templates and drag-to-merge grid matrix canvas</em></sub>
      </td>
    </tr>
    <tr>
      <th colspan="2" align="center">Inline Callout Pill Studio &amp; Multi-Stop Gradient Mixer</th>
    </tr>
    <tr>
      <td colspan="2" align="center">
        <img src="assets/desktop/studio-inline-pill-gradient.jpg" alt="Inline Callout Pill Studio with live sentence preview and multi-stop Gradient Studio" width="520" /><br/>
        <sub><em>Live sentence pill preview, compact pill controls, and multi-stop Gradient Studio</em></sub>
      </td>
    </tr>
  </tbody>
</table>

---

## 🏷️ Inline Callout Pills (`[!type: label]`)

Drop compact, styled callout pills directly inside sentences, bullet lists, and Markdown tables—rendered identically in **Live Preview** and **Reading View**:

```markdown
Release status: [!verified-badge: Ready] — see [!tip (neon:cyan): Migration Notes] or [!cyber-alert (gradient:purple-pink): Breaking].
```

- **Mid-Line `[!` Autocomplete**: Type `[!` anywhere inside a line to pick from your Inline Pill presets, custom styles, or standard callout types; inserts `[!name: Label]` with `Label` selected for immediate typing.
- **Click-to-Edit in Live Preview**: Click any rendered pill in Live Preview to reveal its raw Markdown, or right-click it → **Callout Studio (Create / Edit)...** to open it directly in **Inline Pill** mode.

- **8 Starter Inline Pill Presets**: `verified-badge`, `cyber-alert`, `glass-chip`, `draft-note`, `editorial-tag`, `hot-fix`, `aurora-pill`, and `blueprint-ref` — manage, duplicate, or reset them in **Settings → Presets & Palettes → Inline Pills**, and toggle rendering globally under **Settings → Defaults & Commands → Inline Callout Pills**.

---

## 📖 Quick Metadata Reference

Block Syntax: `> [!type] (param:value, param2:value2) Title` or `> [!type] Title (param:value, param2:value2)`  
Inline Pill Syntax: `[!type: Label]` or `[!type (param:value): Label]` (e.g. `[!verified-badge: Done]`, `[!tip (neon:cyan): Ready]`)

> **Starter Inline Pill Presets:** `verified-badge`, `cyber-alert`, `glass-chip`, `draft-note`, `editorial-tag`, `hot-fix`, `aurora-pill`, `blueprint-ref` — manage or customize them in **Settings → Presets & Palettes → Inline Pills**.

### Colors & Effects
| Parameter | Example | Description |
| :--- | :--- | :--- |
| `bg` | `bg:#ff0000` | Background tint color |
| `text` | `text:white` | Body text color |
| `title` | `title:cyan` or `title:(center, cyan)` | Title color and/or centering |
| `link` | `link:orange` | Link color |
| `gradient` | `gradient:blue-purple` | Multi-color gradient (`c1-c2` or CSS `linear`/`radial`/`conic`) |
| `neon` | `neon:#00f2ff` | Neon border + glow |
| `icon` | `icon:sun` | Lucide icon name, animated SVG, or any Obsidian-registered icon |
| `icon-color` | `icon-color:cyan` | Icon color (defaults to title color) |
| `no-icon` | `(no-icon)` | Hide callout icon |

> **🎨 Animated & Custom Icon Packs:** Callout Atelier automatically discovers icons from **Obsidian's icon registry** (`getIconIds()`), including built-in Lucide icons, **animated SVG icons**, and icons registered by other plugins or icon packs—such as **Iconize**, **Colorful Folders** (for animated icons), or any plugin that registers icons through Obsidian. Enable **Continuous Icon Animation** in **Settings → Defaults & Commands** to loop single-shot animated icons.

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

### Obsidian Community Plugins (Official — Recommended)
Callout Atelier is officially available in the **Obsidian Community Plugins** store:
1. Open **Settings → Community Plugins** in Obsidian (disable Restricted Mode if prompted).
2. Click **Browse** and search for **Callout Atelier**, or open it directly on the Obsidian Plugin Store: [community.obsidian.md/plugins/callout-atelier](https://community.obsidian.md/plugins/callout-atelier)
3. Click **Install**, then toggle **Enable**.

### BRAT (Beta / Early Releases)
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

## 🔒 Privacy & Permissions

Callout Atelier collects **zero telemetry or analytics**, and all callout rendering and settings stay **100% local** in your vault. The following Obsidian APIs and permissions are used strictly for specific features:

- **Vault Enumeration (`app.vault.getMarkdownFiles()`):** Used solely in the Callout Studio rich-text editor (`src/ui/UIComponents.ts`) when you type `[[` to suggest internal note titles (`basename`) for wikilink autocomplete. File contents and folder paths are never read, scanned, transmitted, or persisted.
- **Clipboard Access (`navigator.clipboard.writeText()`):** Used solely as a write-only action when you explicitly click **Export JSON** in plugin settings (`src/settings/SettingsTab.ts`) to copy your settings backup to the system clipboard. The plugin **never reads** from your clipboard.
- **External Network Requests (`raw.githubusercontent.com` & `github.com`):**
  - **Release Notes (`requestUrl`):** `src/services/ChangelogService.ts` fetches the read-only `version.md` file from `raw.githubusercontent.com/RohitNahar-Offical/callout-atelier` once after a plugin update (or when you manually run **View What's New / Changelog**). No vault data, settings, or user information is ever transmitted.
  - **Optional Support Links (`github.com`):** `src/modals/ChangelogModal.ts` and `src/settings/SettingsTab.ts` contain optional links to `github.com/sponsors/RohitNahar-Offical` that only open in your browser if you explicitly click them. No background requests are made to `github.com`.

---

## 🤝 Contributing & Support

- **Bugs & Issues:** Report issues at [callout-atelier Issues](https://github.com/RohitNahar-Offical/callout-atelier/issues) with your Obsidian version, callout markdown, and a screenshot.
- **Sponsor:**

<a href="https://github.com/sponsors/RohitNahar-Offical">
  <img src="https://img.shields.io/badge/Sponsor-RohitNahar--Offical-ea4aaa?style=for-the-badge&logo=github-sponsors" alt="Sponsor RohitNahar-Offical" />
</a>

---

## 🎨 More Plugins by Rohit Nahar

- **[Colorful Folders](https://github.com/RohitNahar-Offical/colorful-folders-obsidian)** ([Obsidian Community Store](https://community.obsidian.md/plugins/colorful-folders)) — My first Obsidian plugin: automatically color-code folders, tags, and your Graph View with curated palettes, and auto-assign smart/animated icons to visualize your vault structure instantly.

---

## 📄 License

MIT — See [LICENSE](LICENSE) for details.

# Callout Studio & Visual Builders

## 1. Unified Studio Modal Architecture

Special Callouts provides a unified 3-mode modal system (`Single` | `Dashboard` | `Inline Pill`) so users can design block callouts, multi-column Bento dashboards, and mid-sentence inline pills in one place.

```mermaid
graph LR
    User[User / Command Palette] --> Studio[Callout Studio]
    Studio --> ModeSwitch{Mode Switcher}
    ModeSwitch --> Single[InsertCalloutModal: Single Mode]
    ModeSwitch --> Multi[MultiColumnBuilderModal: Dashboard Mode]
    ModeSwitch --> Inline[InsertCalloutModal: Inline Pill Mode]
    
    Single --> LivePreview1[Sticky Live Callout Preview]
    Multi --> LivePreview2[Live Multi-Box Preview]
    Inline --> LivePreview3[Live Sentence Pill Preview]
    
    Single --> SavePreset1[💾 Save as Preset]
    Multi --> SavePreset2[💾 Save as Preset]
    Inline --> SavePreset3[💾 Save as Inline Pill]
    
    Single --> Insert[Insert / Update Note]
    Multi --> Insert
    Inline --> Insert
```

Both modals extend `BaseScModal` (`src/modals/BaseScModal.ts`), which provides:
- Consistent header, bento cards, segmented controls, compact sliders, toggles
- Expandable visual HSV color board rows
- Universal 2-column callout bento editor (rendered via `renderUniversalCalloutBento`)
- Gradient Studio (multi-stop mixer with direction/angle/presets)
- Live preview component lifecycle management

---

## 2. Single Callout Studio (`InsertCalloutModal.ts`)

Located in [src/modals/InsertCalloutModal.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/modals/InsertCalloutModal.ts):

### Features & Workflow

1. **Sticky Live Preview**: Real-time rendering card reflecting all current color, border, typography, and flag configurations instantly (rendered via `renderUnifiedCalloutNode` in `src/ui/UIComponents.ts`, or `buildInlineCalloutPill` in **Inline Pill** mode).

2. **Universal Bento Customization Sections** (shared with `BaseScModal`):
   - **Content & Identity**: Searchable Callout Type combobox (filtering standard types, custom presets, and inline pills, or creating custom `[!name]` types), Header Title / Pill Label, optional content editor with markdown toolbar.
   - **Typography**: Font family, font size (1–5).
   - **Borders**: Border width/style, corner radius.
   - **Colors**: Background tint/gradient, Border color, Text color, Link color, Title & Icon colors, Outer Neon glow, plus a live **WCAG Contrast Guard** badge (`Text` / `Title` / `Icon` / `Link` breakdown) and hue-preserving **Auto contrast** fixer (`adjustColorForContrast` in `src/utils/colorMath.ts`). Clicking **Auto contrast** (or typing/clearing a color) also syncs the open HSV color picker's thumb and hue slider in real time.

3. **Quick Callout Switcher (`QuickCalloutModal.ts`) & Editor Autocomplete (`CalloutEditorSuggest.ts`)**:
   - Fuzzy switcher across standard callouts, custom presets, inline pills, multi-callout layouts, and live **Callout Studio** types (read-only via `src/services/externalCallouts.ts`).
   - `CalloutEditorSuggest` supports `>[!` block autocomplete, `[!` inline pill autocomplete, and prose-safe `(` metadata key/value autocomplete (including live **Callout Studio** types).

4. **💾 Save as Preset (with Command Palette Toggle)**: Save the current configuration directly into `customStyles` or `inlinePresets`, with an **Add to Command Palette** toggle right in the save dialog.

4. **Existing Callout & Pill Detection**: Automatically detects when the cursor is inside an existing single callout, multi-callout dashboard, or inline pill (`[!type: label]`) and opens in the matching mode for in-place editing.

5. **Mode Switcher**: Seamless 3-way switch between **Single**, **Dashboard** (`MultiColumnBuilderModal`), and **Inline Pill** mode (which hides block-only controls like list columns and collapsible state).

---

## 3. Multi-Column Visual Grid Builder (`MultiColumnBuilderModal.ts`)

Located in [src/modals/MultiColumnBuilderModal.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/modals/MultiColumnBuilderModal.ts):

### Interactive Capabilities

1. **Dimension Selectors**: Configure dynamic grid matrices from $1\times2$ up to $6\times6$ (cols and rows, capped at 6).

2. **Persistent Visual Matrix Canvas**:
   - Click and drag across grid cells to merge areas into spans (`setGridDimensions`, `mergeSelectedCells`, `splitSelectedArea`).
   - Clicking boxes or preset templates keeps the user in layout mode until explicitly clicking **Edit Box Content**.
   - Orphan area cleanup when resizing the grid.

3. **Preset Template Palette**: Instant 1-click loading of predefined layouts:
   - `hero_2` — Hero + 2 Cards (2×2)
   - `header_sidebar` — Header + Sidebar (3×3)
   - `cols_3` — 3 Equal Columns (1×3)
   - `quad_2x2` — 2×2 Quad Grid
   - Plus any saved `customLayouts`.

4. **Per-Box Customization**:
   - Callout Type (`note`, `info`, `tip`, `warning`, `quote`, etc., plus custom styles).
   - Virtualized Icon Picker (`IconPickerModal`) with real-time fuzzy search across all icons registered in Obsidian (`getIconIds()`), including Lucide icons, bundled animated icons, and icons from external plugins such as **Iconize** or **Colorful Folders**.
   - Background Color / Gradient, Border Color, Title & Icon Colors.
   - Neon glow, Radius, Font, Flags (`compact`, `center`, `no-icon`, etc.).

5. **💾 Save as Preset**: Save the entire multi-box layout into `customLayouts` for reuse across vault notes via `> [!multi-callout] (layoutName)`.

### Preset vs Editor Mode

- When opened from the editor with an active `Editor`, the primary action is **Insert Dashboard Callout** (writes `> [!multi-callout]` block to the note).
- When opened from Settings (preset mode, no editor), the primary action is **Save Layout Preset**.

---

## 4. Markdown Editor Toolbar & Real-Time Suggesters

Inside modal text editing areas, [UIComponents.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/ui/UIComponents.ts) (`createMarkdownEditorWithToolbar`) provides a rich markdown editing toolbar:

- **Formatting Actions**: Bold (`**`), Italic (`*`), Strikethrough (`~~`), Highlight (`==`), Inline Code, Code Block, Links (`[]()`), Wikilinks (`[[...]]`), Bullet List, Task List.
- **Auto-Suggestions**:
  - Typing `[[` pops up vault note suggestions (cached at session level).
  - Typing `#` pops up tag suggestions (from `app.metadataCache`).
- **Keyboard Shortcuts**: `Ctrl+B` (Bold), `Ctrl+I` (Italic), `Ctrl+K` (Insert Markdown Link), Arrow/Enter/Tab navigation in suggester, `Escape` to close.

Native copy/cut/paste are blocked on the textarea to keep editing inside the studio.

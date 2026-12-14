# Callout Studio & Visual Builders

## 1. Unified Studio Modal Architecture

Special Callouts provides an integrated modal system that allows users to switch seamlessly between **Single Callouts** and **Multi-Column Dashboards** without losing unsaved configurations.

```mermaid
graph LR
    User[User / Command Palette] --> Studio[Callout Studio]
    Studio --> ModeSwitch{Mode Switcher}
    ModeSwitch --> Single[InsertCalloutModal: Single Mode]
    ModeSwitch --> Multi[MultiColumnBuilderModal: Multi Mode]
    
    Single --> LivePreview1[Sticky Live Callout Preview]
    Multi --> LivePreview2[Live Multi-Box Preview]
    
    Single --> SavePreset1[💾 Save as Preset]
    Multi --> SavePreset2[💾 Save as Preset]
    
    Single --> Insert[Insert / Update Note]
    Multi --> Insert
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

1. **Sticky Live Preview**: Real-time rendering card reflecting all current color, border, typography, and flag configurations instantly (rendered via `renderUnifiedCalloutNode` in `src/ui/UIComponents.ts`).

2. **Universal Bento Customization Sections** (shared with `BaseScModal`):
   - **Content & Identity**: Callout Type selector (built-in standard types + `custom:<name>` custom presets), Header Title, optional content editor with markdown toolbar.
   - **Typography**: Font family, font size (1–5).
   - **Borders**: Border width/style, corner radius.
   - **Colors**: Background tint/gradient, Border color, Text color, Link color, Title & Icon colors, Neon glow.

3. **💾 Save as Preset**: Save the current single callout configuration directly as a named `CalloutStyle` into `customStyles` for reuse via `> [!my-preset]` and in the Command Palette.

4. **Existing Callout Detection**: Automatically detects when cursor/selection is inside an existing single callout (`findCalloutAtCursor`) and switches to "Edit Callout" mode, updating the note cleanly in-place via `editor.replaceRange`.

5. **Mode Switcher**: One-click switch to Multi-Column Dashboard mode (`MultiColumnBuilderModal`).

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
   - Lucide Icon Picker with real-time fuzzy search (`IconPickerModal`).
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
- **Keyboard Shortcuts**: `Ctrl+B` (Bold), `Ctrl+I` (Italic), `Ctrl+K` (Wikilink), Arrow/Enter/Tab navigation in suggester, `Escape` to close.

Native copy/cut/paste are blocked on the textarea to keep editing inside the studio.

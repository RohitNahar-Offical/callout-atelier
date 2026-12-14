# Multi-Callout Dashboards & Grid Math

## 1. Concept & Container Structure

A multi-callout dashboard groups multiple sub-callouts inside an invisible outer container:

```markdown
> [!multi-callout]
>> [!info] (1-2:2:1, bg:#7c4dff, neon:cyan, icon:sparkles) Hero Banner
>> Main featured section spanning top row...
>>
>> [!tip] (1:2:2, bg:#00e676, icon:flame) Feature Column A
>> Details for feature A...
>>
>> [!note] (2:2:2, bg:#448aff, icon:pencil) Feature Column B
>> Details for feature B...
```

The outer `[!multi-callout]` acts as a CSS Grid layout wrapper (`display: flex; flex-wrap: wrap`), while each inner sub-callout defines its placement using the **Position Token**. The outer container's own title is hidden (`display: none`) so it never competes with child titles.

---

## 2. The Position Token Math

The position token follows the structure `Position:Columns[:Row]`:

$$\text{Format: } \text{colStart}[-\text{colEnd}] : \text{totalColumns} [: \text{rowStart}[-\text{rowEnd}]]$$

Parsed by `parseGridLayout()` in [src/parser.ts:419] via `GRID_REGEX`.

### Examples & Breakdown

1. `(1:2)`: Column 1 of 2 (left half, 50% width).
2. `(2:2)`: Column 2 of 2 (right half, 50% width).
3. `(1-2:2:1)`: Spans columns 1–2 across a 2-column grid, pinned to Row 1 (100% width hero banner).
4. `(1:3:2)`: Column 1 of 3, placed in Row 2 (33.3% width).
5. `(1-2:3:1-2)`: Spans columns 1–2 and rows 1–2 across a 3-column grid (2×2 block).

### Layout Computation

`applyGridLayout()` in [src/processor.ts:438] computes:

- `colSpan = colEnd - colStart + 1` (defaults to 1).
- `rowSpan = rowEnd - rowStart + 1` (defaults to 1).
- Effective span is clamped by `config.span` if provided, bounded by `totalColumns`.

CSS custom properties injected on the wrapper:
- `--sc-grid-col-start`, `--sc-grid-col-span`, `--sc-grid-row-start`, `--sc-grid-row-span`
- Plus `data-grid-pos`, `data-grid-cols`, `data-grid-row`, `data-grid-span` attributes.

The wrapper receives class `sc-grid-item-wrapper`; the inner callout receives `sc-area-inner` and `--sc-callout-width: 100%`.

The outer multi-callout content container receives `--sc-multi-cols` equal to the grid's total column count.

---

## 3. Visual Presets & Matrix Generator

The plugin includes built-in preset templates in `MultiColumnBuilderModal.applyPresetLayout()`:

| Preset Key | Rows × Cols | Layout Matrix |
| :--- | :--- | :--- |
| `hero_2` | 2×2 | `['area1','area1']`, `['area2','area3']` |
| `header_sidebar` | 3×3 | `['area1','area1','area1']`, `['area2','area3','area3']`, `['area2','area3','area3']` |
| `cols_3` | 1×3 | `['area1','area2','area3']` |
| `quad_2x2` | 2×2 | `['area1','area2']`, `['area3','area4']` |

Users can also save custom layouts to `customLayouts` via the Studio, each storing `cols`, `rows`, `gridAreas` (CSS `grid-template-areas` string), and per-box `CustomLayoutBoxPreset` (colors, icons, fonts, flags).

Custom layouts are inserted via `> [!multi-callout] (layoutName)` — the bare layout name is resolved by `parseMetadata` against `customLayoutNames`.

---

## 4. Mobile Responsiveness

On narrow viewports, `styles.css` collapses the multi-callout container so sub-callouts stack as full-width cards without horizontal overflow.

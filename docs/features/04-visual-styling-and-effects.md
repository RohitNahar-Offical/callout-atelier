# Visual Styling, Neon Glow & Color Science

## 1. The Neon Glow Effect (`neon:color`)

The `neon:` effect wraps the callout with a glowing ambient border and shadow.

### CSS `color-mix` Algorithm

Earlier versions concatenated hex strings (e.g. `hex + '40'`), which failed on CSS color keywords (`cyan`, `lime`) or short hexes (`#f00`).

In [src/utils.ts:175](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/utils.ts) (`neonStyles`), glows are composed using modern CSS `color-mix`:

```ts
export function neonStyles(color: string): Record<string, string> {
    const glow = (percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;
    return {
        '--sc-neon-border': `2px solid ${color}`,
        '--sc-neon-shadow': `0 0 8px 2px ${glow(25)}, inset 0 0 8px 2px ${glow(12)}`
    };
}
```

This guarantees 100% compatibility across standard color keywords, HSL, RGB, and 3/6-digit hex values. Results are cached (`neonCache`, 100 entries).

---

## 2. Gradients & Gradient Borders (`gradient:`)

Special Callouts supports full linear gradients and multi-color blends:

1. **Inline 2-Stop Shorthand**:
   - Format: `gradient:color1-color2` (e.g. `gradient:purple-blue`, `gradient:#ff007f-#7928ca`).
   - Parsed into: `linear-gradient(90deg, color1, color2)` via `resolveGradientCss()` in [src/utils.ts:128].

2. **Full CSS Gradients**:
   - Format: `gradient:linear-gradient(90deg, #f12711, #f5af19)`.
   - Detected by `isCssGradient()` and passed through unchanged into `--sc-gradient`.

3. **Gradient + Custom Border Support**:
   - Callouts with gradients can simultaneously declare custom borders, glows, and corner radii via `--sc-border`, `--sc-radius`, and `--sc-neon-border`.

Note: a saved style stores the composed `linear-gradient(…)` in its `bg` field; inline metadata writes the `c1-c2` shorthand. `isCssGradient()` tells them apart so the finished form is never mixed into `color-mix()` (which would drop the background).

---

## 3. Center Alignment Grouping & Fold Arrow Anchoring

When `title:center` or `center` is active:

- **Unified Center Unit**: The header icon and title text center together as an atomic group in both Reading View and Live Preview.
- **Right-Anchored Collapse Toggle**: The fold arrow is anchored to the right edge so fold state toggles remain reachable without shifting the centered title block.
- `center` and `title:center` are mutually exclusive; setting one clears the other (`data-center` vs `data-title-center`).

---

## 4. Background Tints vs Solid Fills (`bg:`)

In Obsidian callouts, background colors are rendered as **15% transparent tints** over the note background so dark/light theme contrast is preserved:

```ts
export function createTransparentBg(color: string, opacity = 15): string {
    return `color-mix(in srgb, ${color} ${opacity}%, transparent)`;
}
```

`BG_TINT_OPACITY = 15` (`src/constants.ts:26`). Results cached (`transparentBgCache`, 200 entries).

If a user desires a solid, fully opaque background, `gradient:color-color` can be used instead.

---

## 5. Typography & Fonts (`font:` & `fontSize:`)

### Font Families

The `font:` parameter maps friendly names to Obsidian's theme-aware CSS font variables and web stacks (`FONT_FAMILIES` in `src/constants.ts:158`):

| Name | Resolved Font Family |
| :--- | :--- |
| `mono` | `var(--font-monospace)` |
| `serif` | `var(--font-interface-theme), ui-serif, serif` |
| `sans` | `var(--font-interface), ui-sans-serif, sans-serif` |
| `hand` | `"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive` |
| `marker` | `"Permanent Marker", "Segoe Print", "Chalkboard", cursive` |

### Font Sizes (`fontSize:1` to `5`)

(`FONT_SIZES` in `src/constants.ts:169`):

- `fontSize:1`: `0.85em` (Compact notes)
- `fontSize:2`: `0.92em`
- `fontSize:3`: `1em` (Default)
- `fontSize:4`: `1.2em`
- `fontSize:5`: `1.5em` (Hero banners)

Values outside 1–5 are ignored at parse time. `fontSize:3` is serialized as `null` (omitted) since it is the default.

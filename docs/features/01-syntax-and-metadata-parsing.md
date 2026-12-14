# Syntax, Grammar & Metadata Parsing

## 1. Metadata Grammar & Lexical Specification

Special Callouts parses inline metadata enclosed in parentheses following the callout type identifier:

```markdown
> [!type] (param1:val, param2:val, flag1, ...) Title
```

Metadata may appear **immediately after `]`** (native pipe style) or **anywhere in the title** (leading `(meta) Title` or trailing `Title (meta)`). Nested parentheses are tracked by depth so grouped values stay intact.

### Supported Parameters & Shorthands

| Canonical Key | Shorthands / Aliases | Accepted Values | Example |
| :--- | :--- | :--- | :--- |
| `bg:` | `background:` | Hex (`#ff0000`), Palette name (`red`, `purple`, `brand`) | `bg:#7c4dff`, `bg:red` |
| `text:` | — | Hex, Palette name, Stroke shorthand | `text:white`, `text:(white, dark-border)` |
| `title:` | `titleColor:`, `title-color:` | Hex, Palette name, Stroke shorthand, `center` | `title:cyan`, `title:(center, red)` |
| `link:` | — | Hex, Palette name, Stroke shorthand | `link:orange`, `link:(blue, light-border)` |
| `iconColor:` | `icon-color:`, `iconcolor:` | Hex, Palette name | `iconColor:#00e5ff` |
| `icon:` | — | Lucide icon name | `icon:sparkles`, `icon:flame` |
| `border:` | — | `none`, Hex, Palette name | `border:none`, `border:#00e676` |
| `borderWidth:` | `border-width:`, `bw:` | Number or Px (unitless at parse) | `bw:2`, `borderWidth:3px` |
| `borderStyle:` | `border-style:`, `bs:` | `solid`, `dashed`, `dotted`, `double`, `groove`, `ridge`, `inset`, `outset` | `bs:dashed` |
| `radius:` | — | Number or Px (unitless at parse) | `radius:12` |
| `gradient:` | — | 2-stop shorthand (`c1-c2`), Full CSS gradient | `gradient:red-blue`, `gradient:linear-gradient(90deg,…)` |
| `neon:` | — | Palette name or Hex | `neon:cyan` |
| `font:` | — | `mono`, `serif`, `sans`, `hand`, `marker` | `font:mono` |
| `fontSize:` | `font-size:` | `1` to `5` | `fontSize:3` |
| `col:` | `column:` | Integer ≥ 1 | `col:3` |
| `span:` | — | Integer ≥ 1 | `span:2` |
| `style:` | — | Custom Style Name | `style:MyCustomStyle` |
| Grid token | Bare token `N:M` or `N:M:R` | Grid configuration | `1:2`, `1-2:3:1` |

### Standalone Flags

- `compact` (or `padding:0`): Minimizes inner padding.
- `dense`: Compact padding plus tighter line-height (superset of compact).
- `center`: Centers title and body text.
- `title:center`: Centers only the title line.
- `no-icon` (or `noicon`): Hides the callout header icon.

> Built-in flags always win over a saved layout of the same name (e.g. a layout named `compact` cannot shadow the `compact` flag). Reserved flag names: `no-icon`, `noicon`, `center`, `compact`, `dense` (`src/constants.ts:17`).

---

## 2. Grouped Values Syntax

Parentheses inside metadata values allow grouping properties together:

```markdown
> [!note] (text:(white, dark-border), title:(center, cyan, light-border)) Styled Box
```

The lexical scanner (`smartSplit` in `src/utils.ts`) tracks nesting depth and ensures commas inside nested parentheses do not split top-level parameters. `expandGroups` turns `key:(v1, v2)` into `key:v1, key:v2`.

---

## 3. High-Performance Lexical Scanner & LRU Cache

In [src/parser.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/parser.ts):

1. **Pre-flight Fast Paths**:
   - `extractMetadata()` returns `null` in O(1) if the title contains no `(` or `)`.
   - `parseMetadata()` returns defaults immediately for empty/whitespace-only content.

2. **LRU Bounded Cache**:
   - `parseCache` and `extractCache` are each bounded at **500 entries** (`MAX_CACHE_SIZE`). When full, the oldest entry is evicted before inserting a new one.
   - Cached configs are cloned on read (`{ ...cached.config }`) to prevent mutation leakage.
   - `clearMetadataCache()` clears both caches plus the utils color caches.

3. **Lossless Roundtrip Guarantee**:
   - `serializeMetadata()` guarantees algebraic idempotency:
     $$\text{parse}(\text{serialize}(\text{parse}(x))) \equiv \text{parse}(x)$$
   - Verified by a property test in `tests/parser.test.mjs` across 8 sample inputs.

4. **Layout Token Extraction**:
   - A bare grid token (`1:3`, `2,4`, `2/4`) is pulled out of the metadata via `LAYOUT_REGEX` before the remaining params are split, so it is never mistaken for a `key:value` pair.

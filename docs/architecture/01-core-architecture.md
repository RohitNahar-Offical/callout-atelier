# Core Architecture & Dual-Engine Rendering

## 1. High-Level Architectural Overview

Special Callouts enhances Obsidian's native callout system (`> [!type]`) with metadata-driven visual effects, responsive grid layouts, list columns, and custom icons.

The core challenge in Obsidian is that the app operates under **two completely different rendering paradigms**:

1. **Reading View (Markdown Preview)**: Static HTML parsed and built once (or on save) inside `.markdown-preview-section`.
2. **Editing View (Live Preview / Source Mode)**: Dynamic, virtualized CodeMirror 6 (CM6) editor where Callout blocks are rendered as interactive `WidgetType` decorations that are mounted, recycled, and destroyed as the viewport scrolls or the cursor moves.

```mermaid
graph TD
    MD[Markdown Source Note] --> LP[Live Preview / CM6 Editor]
    MD --> RV[Reading View / Markdown Preview]

    subgraph Live Preview Pipeline
        LP --> CM6Widget[CM6 Callout WidgetType]
        CM6Widget --> LPObserver[Workspace MutationObserver]
        LPObserver --> RAF[requestAnimationFrame batching]
        RAF --> ProcessorLP[CalloutProcessor.processCallout]
    end

    subgraph Reading View Pipeline
        RV --> PostProc[registerMarkdownPostProcessor]
        PostProc --> ProcessorRV[CalloutProcessor.processCallout]
    end

    ProcessorLP --> Parser[Parser: extractMetadata & parseMetadata]
    ProcessorRV --> Parser

    Parser --> Cache[LRU Metadata & Token Cache]
    Parser --> Apply[DOM Enhancement: setCssProps, Icons, Grid]
```

---

## 2. The Dual-Engine Pipeline: How & Why

### The Problem

If a plugin only relies on `registerMarkdownPostProcessor`, it works in Reading View, but **fails in Live Preview**. CodeMirror 6 uses virtual scrolling and creates/destroys DOM widgets dynamically without invoking the markdown post-processor on recycled nodes.

### The Solution

Special Callouts employs a dual-trigger architecture:

1. **`registerMarkdownPostProcessor` in [main.ts:62-72]** (`src/../main.ts`, priority `-100`):
   - Captures rendered sections in Reading View and initial blocks in Live Preview ahead of third-party inline tokenizers (such as Callout Studio).
   - Safely collects root elements if the passed container itself has class `.callout`, plus all nested `.callout` descendants.
   - Live Preview inline pills (`InlineCalloutEngine.createEditorExtension()`) are also wrapped in `Prec.highest(...)` so Callout Atelier pills take precedence over competing extensions.

2. **Continuous Workspace `MutationObserver` in [main.ts:88]** (`src/../main.ts`):
   - Observes `this.app.workspace.containerEl || activeDocument.body` with `{ childList: true, subtree: true }`.
   - Intercepts newly appended `.callout` DOM nodes (CM6 widget mounts) and batches them via `window.requestAnimationFrame` before calling `processor.processCallout(node)`.
   - Fast-path skips non-editor structural UI nodes (tree-item, nav-folder, workspace-ribbon, status-bar, menu, tooltip, suggestion).

---

## 3. The Lifecycle of `processCallout()`

When `processCallout(calloutEl)` receives a `.callout` element, it executes a strict, high-performance sequence:

1. **Outer `multi-callout` Handling**:
   - If `calloutEl` is `data-callout="multi-callout"`, it hides its own header (`:scope > .callout-title`) via `sc-hidden` and **continues processing** so named layouts like `> [!multi-callout] (research-canvas)` (or legacy aliases like `studio-workspace`) are extracted and applied via `applyCustomLayoutAreas()`.
   - When a `(layoutName)` is removed from a `multi-callout`, `clearCustomLayoutAreas()` removes stale `.sc-area-child`, `--sc-grid-area`, and `.sc-area-inner` state from its children.
   - Built-in layouts in `DEFAULT_SETTINGS.customLayouts` act as a fallback in `CalloutProcessor`, `StyleTokenEngine`, and `CalloutModel`, and custom layout matching is case-insensitive.

2. **Direct-Child Title Resolution**:
   - Queries `:scope > .callout-title` (falls back to `.callout-title`) to avoid grabbing nested descendant titles.

3. **Safe Text Node Isolation**:
   - Isolates title text inside `.callout-title-inner` without wiping sibling nodes (`.callout-icon`, `.callout-fold`). Creates the inner span if missing and moves text nodes into it.

4. **Zero-Allocation Cache Check**:
   - Computes `cacheKey = `${type}_${pipeMeta}_${fullText}_${storedMeta}_${layoutBoxRef}``.
   - If `processedElements.get(calloutEl) === cacheKey`, execution returns in $O(1)$ without redundant work (stored in a `WeakMap<HTMLElement, string>`).

5. **Layered Style Resolution (`StyleTokenEngine` + `layoutLookup`)**:
   - Resolves layers in order: **Layer 3** (modified `standardStyles`) → **Layer 4** (`customStyles` matching callout type) → **Layer 4.5** (parent `multi-callout` layout box preset via `data-sc-layout-box`, skipped when `style:none` is set) → **Layer 5** (`style:<name>` or `style:<layout>.<boxId>`) → **Layer 6** (inline metadata overrides).
   - `findCustomLayout()` and `findLayoutBox()` in `src/core/layoutLookup.ts` serve as the single runtime lookup source across `CalloutProcessor`, `StyleTokenEngine`, and `CalloutModel`.

6. **Metadata Extraction & Sanitization**:
   - Calls `extractMetadata()` using an LRU-bounded token cache (500 entries).
   - Strips `(metadata)` from text nodes recursively while preserving child formatting spans.
   - Stores extracted metadata in `data-sc-meta` so subsequent re-renders in Live Preview never lose configuration (fixes the 1ms icon-flash bug).

7. **Batched CSS Variable Injection**:
   - Applies styles using `calloutEl.setCssProps({...})` in a single batched operation.

8. **Icon Mounting**:
   - Sets `--callout-icon` for Live Preview.
   - Invokes `forceApplyIcon()` with a 3-layer persistence mechanism for Reading View.

---

## 4. Settings & Command Registration

`main.ts` loads settings (`loadSettings`), constructs `CalloutProcessor` and `InlineCalloutEngine`, registers the settings tab, registers static commands (`Create / Edit Callout (Single & Multi)...`, `Quick insert / apply callout style...`, `Toggle callout fold state (none / open / closed)`, `Wrap selection in default callout`, `View What's New / Changelog`), dynamically syncs per-preset commands via `refreshStyleCommands()` (removing disabled/deleted ones — dynamic entries like `Insert "<name>" Callout` / `Insert "<name>" Layout` / `Insert "<name>" Inline Pill`), and registers a right-click `editor-menu` hover submenu (**`Callout Atelier (Create / Edit)... ▸`**) containing icon shortcuts for **Callout**, **Dashboard**, **Pill**, and **Edit** (auto-detecting the callout type at the cursor).

For side-by-side compatibility with third-party callout plugins (e.g., **Callout Studio**), Callout Atelier scopes `!important` overrides strictly to `[data-sc-*]` attributes in `styles.css`, gives inline pills `Prec.highest` / sort order `-100`, and discovers live external callout types via `src/services/externalCallouts.ts`.

On `unload()`, `processor.cleanup()`, `inlineEngine.cleanup()`, and cache clear helpers disconnect all observers, clear pending timeouts, and dispose the animated-SVG `IntersectionObserver`.

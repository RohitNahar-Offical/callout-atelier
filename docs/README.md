# Callout Atelier — Comprehensive Technical Documentation

Welcome to the comprehensive architecture and operational guide for the **Callout Atelier** Obsidian plugin (v1.1.3). This documentation explains **how the plugin works, why it was engineered this way, and how all its subsystems interact**.

---

## 📚 Documentation Hierarchy

```
docs/
├── README.md                                  # You are here (Master Index & Navigation)
│
├── architecture/                              # Core Architecture & System Design
│   ├── 01-core-architecture.md                # System topology, render pipelines, Reading vs Live Preview
│   ├── 02-dom-and-css-system.md               # CSS Variable binding, styling contracts, theme isolation
│   └── 03-lifecycle-and-observers.md          # MutationObservers, async column retry, SMIL SVG lifecycle
│
├── features/                                  # Feature Deep Dives & Algorithms
│   ├── 01-syntax-and-metadata-parsing.md      # Metadata grammar, parser state machine, LRU cache
│   ├── 02-multi-callout-dashboards.md         # Grid math, matrix generator, CSS Grid layout, nested callouts
│   ├── 03-list-multicolumn-reflow.md          # Multi-column lists (`col:N`), height balance, Dataview
│   └── 04-visual-styling-and-effects.md       # Neon glow algorithm, gradients, borders, font typography
│
├── ui-and-modals/                             # Interactive User Interfaces
│   ├── 01-studio-and-builders.md              # Studio modal, visual grid builder, editor toolbar, Save as Preset
│   └── 02-settings-and-management.md          # Modern tabbed settings, universal defaults, palette manager
│
└── internals-and-developer-guide/             # Engineering Handbook & Troubleshooting
    ├── 01-developer-handbook.md               # Build pipeline, test suite, O(1) performance
    └── 02-troubleshooting-and-gotchas.md      # Icon lifecycle, DOM mutation pitfalls, CodeMirror 6 Gotchas
```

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
├── skills/callout-atelier/ # AI Agent skill & reference docs
├── src/                     # Plugin TypeScript source
│   ├── modals/              # Callout Studio (Single/Dashboard/Inline), QuickCalloutModal, SavePresetDialogModal, SettingsModals, Icon Picker & Changelog
│   ├── core/                # CalloutModel, ColorEngine, GridMatrix, InlineCalloutParser, layoutLookup, PresetContentMigrator, StyleTokenEngine & migration (shared pure core)
│   ├── rendering/           # calloutDomApplier & InlineCalloutEngine (CM6 live preview & Reading View inline pills)
│   ├── services/            # Animated icon controller, changelog service, editorActions & externalCallouts (Callout Studio discovery)
│   ├── settings/            # Modular Bento Settings UI (SettingsTab, PresetSectionController, StandardAndDefaultsView, SyntaxGuideView, SettingsContext)
│   ├── ui/                  # Editor >[! / [! / ( suggest, ColorControls, animatedIcons, virtualized icon grid & UI helpers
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

## ⚡ Quick Navigation

### 1. [System Architecture](architecture/01-core-architecture.md)
Learn about the dual-engine rendering pipeline separating Reading View (`registerMarkdownPostProcessor`) from Live Preview (`MutationObserver` + `requestAnimationFrame` batching for CodeMirror 6 widgets).

### 2. [DOM & CSS System](architecture/02-dom-and-css-system.md)
Understand why direct inline style assignments are avoided in favor of dynamic CSS variable bindings (`el.setCssProps`) and how the 15% background tint, neon glow, and grid variables map to metadata parameters.

### 3. [Lifecycle & Observers](architecture/03-lifecycle-and-observers.md)
Deep dive into the 3-layer `forceApplyIcon` override, workspace-level `MutationObserver` for dynamically mounted CM6 widgets, SMIL animated SVG scroll recovery, and the 120ms column retry strategy.

### 4. [Syntax & Metadata Parsing](features/01-syntax-and-metadata-parsing.md)
Examine the balanced-parentheses lexical scanner, zero-allocation fast paths, LRU token cache (500 entries), lossless round-trip serialization, and every supported parameter/flag.

### 5. [Multi-Callout Dashboards](features/02-multi-callout-dashboards.md)
Learn how visual 2D grids are translated into portable markdown syntax `(Position:Columns:Row)` and rendered cleanly via CSS Grid `grid-template-areas`.

### 6. [Multi-Column Lists (`col:N`)](features/03-list-multicolumn-reflow.md)
Discover how bullet lists reflow into CSS Grid columns with height balancing and resilient retry timeouts for Dataview and other async embeds.

### 7. [Visual Effects & Color Science](features/04-visual-styling-and-effects.md)
Explore the mathematics of CSS `color-mix` neon glows (2px border, 25%/12% glow), multi-stop linear gradients (90deg), 15% transparent background tints, and unified center alignment.

### 8. [Studio & Interactive Builders](ui-and-modals/01-studio-and-builders.md)
A tour of the Callout Studio modal, visual matrix drag/click selection, Save as Preset workflows, and Markdown Editor toolbar with real-time autocompletion.

### 9. [Settings & Palette Management](ui-and-modals/02-settings-and-management.md)
How the 3-tab Bento interface (*Presets & Palettes*, *Defaults & Commands*, *Plugin Guide*) manages single styles, multi-callout layouts, inline pill presets, standard callouts, horizontal color palettes, unified defaults (**Callout**, **Dashboard**, **Pill**) with a shared tabbed live preview, command palette toggles, and JSON export/import.

### 10. [Developer Handbook & Testing](internals-and-developer-guide/01-developer-handbook.md)
Full guide on building with `esbuild`, running the test suite in Node.js (`node:test`), and maintaining strict type safety via `tsc --noEmit`.

### 11. [Troubleshooting & Gotchas](internals-and-developer-guide/02-troubleshooting-and-gotchas.md)
Crucial debugging insights into Obsidian's native icon lifecycle, DOM text node replacement vs wiping, and CodeMirror 6 recycling.

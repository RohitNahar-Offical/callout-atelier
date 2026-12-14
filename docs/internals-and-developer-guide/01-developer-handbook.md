# Developer Handbook, Build Pipeline & Testing

## 1. Build Pipeline Architecture

The plugin uses `esbuild` for bundling and TypeScript for strict type verification.

### Key Scripts (`package.json`)

```bash
# Production bundle with typecheck then esbuild
npm run build

# TypeScript validation without emitting files
npx tsc --noEmit

# Node.js native test runner
npm test   # node --test

# Continuous watch-mode rebuild during development
npm run dev  # node esbuild.config.mjs (watch)
```

### Esbuild Configuration (`esbuild.config.mjs`)

- Entry point: `main.ts`, bundled to `main.js`.
- Format: CommonJS (`cjs`), target ES2018.
- Banner: generated-file notice prepended to output.
- Externalized (not bundled): `obsidian`, `electron`, all `@codemirror/*` packages, and Node builtin modules.
- Sourcemaps: inline in dev, disabled in production.
- Tree shaking enabled.

### TypeScript Configuration (`tsconfig.json`)

- Module: CommonJS, target ES6, `noImplicitAny: true`, `skipLibCheck: true`.
- `include` is limited to `main.ts`; all other `src/` files are pulled in via imports.

---

## 2. The Node.js Test Suite

Tests use Node's built-in `node:test` runner with `node:assert/strict`, executed via `npm test` (`node --test`).

### Test Files

| File | Coverage |
| :--- | :--- |
| `tests/parser.test.mjs` | Metadata extraction, parsing, flags, grouped values, grid tokens, serialize roundtrip property test, edge cases |
| `tests/utils.test.mjs` | `toPx`, `neonStyles`, `smartSplit`, `resolveColor`, hex helpers, `createTransparentBg`, gradient resolution |
| `tests/constants.test.mjs` | Callout type aliases (resolution, case-insensitivity, no shadowing) |
| `tests/settings-roundtrip.test.mjs` | Settings serialization roundtrips |
| `tests/styles.test.mjs` | CSS styling contracts |
| `tests/helpers.mjs` | Test helpers: `loadModule()`, `PALETTE` |

Run the full suite:
```bash
npm test
```

> The docs previously cited a fixed "125 tests / 35 suites" figure and `tests/modal.test.mjs`, neither of which exists in the repository. Test counts change as cases are added; run `npm test` to see the current tally. There is no `modal.test.mjs` file.

---

## 3. Releasing & Tagging Protocol

When releasing new versions:

1. **Tag Format**: Never prefix the release version or tag with `v` (e.g. use `2.0.0`, not `v2.0.0`).
2. **GPG Signing**: Always create a signed annotated tag (`git tag -s <version> -m "..."`).
3. **GitHub Release**: Use GitHub CLI `gh release create <version> main.js manifest.json styles.css --notes-file version.md --title "<version>"`.
4. **Changelog Integrity**: Ensure `CHANGELOG.md` has a matching `## [<version>]` header for CI/CD automated release extraction.
5. **Version Bump**: `npm version` runs `version-bump.mjs` and stages `manifest.json` + `versions.json`.

---

## 4. Performance Guarantees ($O(1)$ Hash Maps & RAF Debounce)

In [src/processor.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/processor.ts), standard linear $O(N)$ scans are replaced with precomputed HashMaps initialized on plugin startup and settings save:

```ts
export class CalloutProcessor {
    private modifiedStandardStyles = new Map<string, CalloutStyle>();
    private customStylesMap = new Map<string, CalloutStyle>();
    private customLayoutNames: string[] = [];

    private recomputeIndices(): void {
        this.modifiedStandardStyles.clear();
        this.customStylesMap.clear();
        // Populate O(1) maps from settings...
    }
}
```

Caching layers across the plugin:

| Cache | Location | Max Entries | Purpose |
| :--- | :--- | :--- | :--- |
| `parseCache` | `src/parser.ts` | 500 | Parsed `CalloutConfig` + layout/style params |
| `extractCache` | `src/parser.ts` | 500 | Extracted `{ content, title }` |
| `transparentBgCache` | `src/utils.ts` | 200 | `color-mix` tint results |
| `neonCache` | `src/utils.ts` | 100 | Neon border + shadow CSS |
| `processedElements` | `src/processor.ts` | WeakMap | Skip-identical re-processing of callout elements |
| `svgTemplates` | `src/processor.ts` | WeakMap | Animated SVG template clones |

Combined with `requestAnimationFrame` batching in the Live Preview observer and fast-path node rejection (skipping tree-item, nav-folder, ribbon, status-bar, menu, tooltip, suggestion nodes), the processor avoids main-thread blocking during note editing or vault reloading.

All observers and timers are tracked in `activeObservers` / `allPendingTimeouts` and disposed in `cleanup()` on plugin unload.

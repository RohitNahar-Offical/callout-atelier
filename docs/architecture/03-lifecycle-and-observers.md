# Lifecycle, Observers & Async Resilience

Special Callouts employs three specialized observer systems to ensure complete layout stability and prevent memory leaks.

---

## 1. The 3-Layer `forceApplyIcon` Architecture

### The Problem

When rendering custom callout icons, Obsidian's native callout renderer often triggers an asynchronous post-render pass that attempts to reset the icon to the default `pencil` icon.

### The 3-Layer Defense

In [src/services/AnimatedIconController.ts](file:///r:/Obsidian/Testsub1/.obsidian/plugins/special-callouts/src/services/AnimatedIconController.ts), `forceApplyIcon()` implements three distinct synchronization layers:

```mermaid
sequenceDiagram
    participant P as AnimatedIconController
    participant DOM as DOM .callout-icon
    participant Core as Obsidian Core Renderer
    
    P->>DOM: Layer 1: Synchronous setIcon()
    Note over DOM: Icon rendered immediately
    Core->>DOM: Async native pencil reset attempt
    P->>DOM: Layer 2: setTimeout(apply, 0)
    Note over DOM: Overrides next-tick reset
    P->>DOM: Layer 3: MutationObserver (150ms window)
    DOM-->>P: Intercepts any late childList mutations
    P->>DOM: Re-applies custom icon & disconnects observer
```

```ts
private forceApplyIcon(iconEl: HTMLElement, iconName: string): void {
    if (!iconEl || !iconName) return;

    const apply = () => {
        iconEl.empty();
        setIcon(iconEl, iconName);
        if (!iconEl.querySelector('svg')) {
            const alt = iconName.startsWith('lucide-') ? iconName.slice(7) : `lucide-${iconName}`;
            setIcon(iconEl, alt);
        }
        iconEl.removeClass('sc-hidden');

        // SMIL animated SVG scroll recovery support
        const svg = iconEl.querySelector('svg');
        if (svg) {
            svg.addClass('svg-icon');
            if (svg.querySelector('animate, animateTransform, set')) {
                this.trackAnimatedSvg(svg);
            }
        }
    };

    // Layer 1: Apply immediately
    apply();

    // Layer 2: Next tick override for Obsidian's post-render pencil reset
    const timerId = window.setTimeout(() => {
        this.allPendingTimeouts.delete(timerId);
        apply();
    }, 0);
    this.allPendingTimeouts.add(timerId);

    // Layer 3: Short-lived MutationObserver to intercept delayed native DOM resets
    if (typeof MutationObserver !== 'undefined') {
        let discTimerId: number | null = null;
        const observer = new MutationObserver(() => {
            if (discTimerId !== null) {
                window.clearTimeout(discTimerId);
                this.allPendingTimeouts.delete(discTimerId);
            }
            observer.disconnect();
            this.activeObservers.delete(observer);
            apply();
        });
        this.activeObservers.add(observer);
        observer.observe(iconEl, { childList: true });
        discTimerId = window.setTimeout(() => {
            if (discTimerId !== null) this.allPendingTimeouts.delete(discTimerId);
            observer.disconnect();
            this.activeObservers.delete(observer);
        }, 150);
        this.allPendingTimeouts.add(discTimerId);
    }
}
```

All timers and observers are tracked in `allPendingTimeouts` / `activeObservers` and cleaned up in `cleanup()` to prevent memory leaks.

### Layered Rate-Limiting & Retries

`forceApplyIcon()` is rate-limited to ~5 mutation bursts per 500ms. Icon retries back off at `400ms → 1200ms → 2500ms → 5000ms → 8000ms`, avoiding cascading re-renders when the DOM stabilizes. The `svgTemplates` WeakMap lives in `AnimatedIconController.ts` and stores the original SVG template node so cloned replacements can restart SMIL animations cleanly.

---

## 2. Animated Icons Across Reading & Editing Views (SMIL Lifecycle)

### Root Challenges in Obsidian

1. **Nested `<svg>` Wrapper from `addIcon()`**: External icon packs register full `<svg xmlns="..." viewBox="0 0 24 24">...</svg>` strings via Obsidian's `addIcon()`. `setIcon()` wraps those inside an outer `<svg viewBox="0 0 100 100">`, distorting sizing and isolating the inner SMIL root.
2. **Reading View Detached Mounting**: `registerMarkdownPostProcessor` processes `.callout` elements *before* Obsidian attaches them to the live DOM (`isConnected === false`), while hidden preview tabs remain `display: none` until toggled.
3. **Chromium SMIL Off-Screen Throttling**: Chromium suppresses SMIL `endEvent` dispatches off-screen, breaking chained syncbase loops (`begin="0;prev.end+0.15s"`).
4. **Single-Shot vs. Continuous Packs & Cold-Boot Batching**: Packs like `line-md` use single-shot `fill="freeze"` animations (`0.3s`–`0.4s`), whereas `generative` loops natively. External plugins may also register thousands of icons in async idle batches after initial load.

### How Both Views Work Together

- **Unified Icon Pipeline (`renderNormalizedIcon` in `src/ui/iconUtils.ts`)**:
  - Resolves icons via Obsidian's fast-path `setIcon()`, falling back to `lucide-` and an $O(1)$ case-insensitive registry map (`resolveRegisteredIconName`) only when needed.
  - Calls `unwrapNestedSvg()` (`src/utils.ts`) to replace Obsidian's outer `100×100` wrapper with the inner `<svg>` at its native `viewBox`, stripping inline `width`/`height` so `--icon-size` (`18px`) scales uniformly across Reading View, Live Preview, Studio Previews, and the Icon Picker.
- **Smooth Speed & Continuous Loop Pacemaker (`normalizeSmilAnimation` in `src/utils.ts`)**:
  - Scales SMIL (`dur`, `begin`) and inline `<style>` durations (`0.3×` speed) for smooth playback.
  - When **Settings → Defaults & Commands → Continuous Icon Animation** (`continuousIconAnimation`) is enabled, single-shot SMIL icons are paced by a unique per-SVG syncbase driver (`sc_loop_*` with a breathing pause) so multi-stroke animations loop non-stop without document-wide ID collisions.
- **State-Tracked `IntersectionObserver` (`trackAnimatedSvg` in `src/services/AnimatedIconController.ts`)**:
  - Tracks each SVG in `svgVisibilityState: WeakMap<SVGElement, 'initial-detached' | 'initial-connected' | 'visible' | 'offscreen'>`.
  - Clones and replaces from `svgTemplates` **only** on `'offscreen' → 'visible'` or `'initial-detached' → 'visible'` transitions (pre-seeding `'visible'` on the clone before `observe(fresh)`), avoiding infinite re-cloning loops while ensuring Reading View nodes start cleanly once attached.
- **View-Switch Sync & Startup Retries (`main.ts` & `src/services/AnimatedIconController.ts`)**:
  - `layout-change` is debounced (`80ms`) and scoped to the active `MarkdownView` container (`reprocessContainer` + `restartAnimatedIcons`, guarded by `hasTrackedAnimatedIcons` and skipping `width === 0` hidden panes) so switching between Editing and Reading views replays animations cleanly.
  - `schedulePendingIconRetry()` retries unresolved startup icons (`400ms` → `8000ms`) and avoids caching incomplete callouts in `processedElements` until their SVG mounts.

```ts
private trackAnimatedSvg(svg: SVGElement): void {
    if (!this.animatedSvgObserver && typeof IntersectionObserver !== 'undefined') {
        this.animatedSvgObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const targetSvg = entry.target as SVGElement;
                if (!entry.isIntersecting) {
                    this.svgVisibilityState.set(targetSvg, 'offscreen');
                    return;
                }

                const state = this.svgVisibilityState.get(targetSvg);
                if (state === 'offscreen' || state === 'initial-detached') {
                    const template = this.svgTemplates.get(targetSvg);
                    if (template && targetSvg.parentElement) {
                        const fresh = template.cloneNode(true) as SVGElement;
                        this.svgTemplates.set(fresh, template);
                        this.svgVisibilityState.set(fresh, 'visible');
                        this.animatedSvgObserver?.unobserve(targetSvg);
                        targetSvg.parentElement.replaceChild(fresh, targetSvg);
                        this.animatedSvgObserver?.observe(fresh);
                        return;
                    }
                }

                this.svgVisibilityState.set(targetSvg, 'visible');
            });
        }, { root: null, threshold: 0.01 });
    }

    if (!this.svgTemplates.has(svg)) {
        this.svgTemplates.set(svg, svg.cloneNode(true) as SVGElement);
    }
    this.hasTrackedAnimatedIcons = true;
    this.svgVisibilityState.set(svg, svg.isConnected ? 'initial-connected' : 'initial-detached');
    this.animatedSvgObserver?.observe(svg);
}
```

---

## 3. List Multi-Column Dynamic Retry & Observer

For plugins like **Dataview**, **Tasks**, and **Homepage**, markdown lists inside callouts are populated asynchronously after initial DOM mounting.

1. **Initial Animation Frame**: `applyColumnsToContainer()` runs via `window.requestAnimationFrame` after styling.
2. **Single Lightweight Fallback**: `scheduleColumnRetry()` registers a single 120ms fallback timer with lifecycle tracking (cleared if re-triggered or if the element is disconnected).
3. **Content `MutationObserver`**: `setupObserver()` tracks `childList`, `subtree`, and `characterData` mutations inside `.callout-content`, ensuring dynamic queries automatically reflow without manual user reloads. Each callout holds at most one active observer, stored in a `WeakMap<HTMLElement, MutationObserver>` and tracked in `activeObservers`.

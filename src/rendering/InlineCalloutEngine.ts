// eslint-disable-next-line import/no-extraneous-dependencies -- Provided by Obsidian runtime (externalized in esbuild)
import { Prec, RangeSetBuilder } from '@codemirror/state';
// eslint-disable-next-line import/no-extraneous-dependencies -- Provided by Obsidian runtime (externalized in esbuild)
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from '@codemirror/view';
import { findInlineCalloutMatches, InlineCalloutMatch } from '../core/InlineCalloutParser';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { SpecialCalloutsSettings } from '../types';
import { renderNormalizedIcon } from '../ui/iconUtils';

export type { InlineCalloutMatch };
export { findInlineCalloutMatches };

/**
 * Creates a styled `.sc-inline-callout` DOM element using Obsidian's `createSpan`.
 */
export function buildInlineCalloutPill(
    match: InlineCalloutMatch,
    engine: StyleTokenEngine,
    continuousAnim: boolean
): HTMLSpanElement {
    const tokens = engine.resolveInlineCallout(match.type, match.metadata);
    const pill = createSpan({ cls: 'sc-inline-callout' });

    for (const [k, v] of Object.entries(tokens.attrs)) {
        pill.setAttribute(k, v);
    }
    if (Object.keys(tokens.cssProps).length > 0) {
        pill.setCssProps(tokens.cssProps);
    }

    if (!tokens.noIcon && tokens.icon) {
        const iconSpan = pill.createSpan({ cls: 'sc-inline-callout-icon' });
        renderNormalizedIcon(iconSpan, tokens.icon, {
            standardSizeClass: true,
            continuous: continuousAnim
        });
    }

    pill.createSpan({ cls: 'sc-inline-callout-text', text: match.label });
    return pill;
}

class InlineCalloutWidget extends WidgetType {
    constructor(
        private readonly match: InlineCalloutMatch,
        private readonly engine: StyleTokenEngine,
        private readonly continuousAnim: boolean,
        private readonly signature: string
    ) {
        super();
    }

    eq(other: InlineCalloutWidget): boolean {
        return (
            other.match.type === this.match.type &&
            other.match.metadata === this.match.metadata &&
            other.match.label === this.match.label &&
            other.continuousAnim === this.continuousAnim &&
            other.signature === this.signature
        );
    }

    toDOM(view: EditorView): HTMLElement {
        const pill = buildInlineCalloutPill(this.match, this.engine, this.continuousAnim);
        pill.addClass('sc-inline-callout-live');
        pill.setAttribute('title', 'Click to edit inline callout');
        pill.addEventListener('mousedown', (evt) => {
            evt.preventDefault();
            try {
                const pos = view.posAtDOM(pill);
                view.dispatch({ selection: { anchor: pos + 2 } });
                view.focus();
            } catch {
                // Ignore if detached during concurrent editor update
            }
        });
        return pill;
    }

    ignoreEvent(): boolean {
        return false;
    }
}

/**
 * Coordinates Inline Callout rendering in both Reading View and Live Preview (CodeMirror 6).
 */
export class InlineCalloutEngine {
    private readonly tokenEngine: StyleTokenEngine;
    private settings: SpecialCalloutsSettings;
    private settingsVersion = 0;

    constructor(settings: SpecialCalloutsSettings) {
        this.settings = settings;
        this.tokenEngine = new StyleTokenEngine(settings);
    }

    updateSettings(settings: SpecialCalloutsSettings): void {
        this.settings = settings;
        this.tokenEngine.updateSettings(settings);
        this.settingsVersion++;
    }

    cleanup(): void {
        this.tokenEngine.cleanup();
    }

    getTokenEngine(): StyleTokenEngine {
        return this.tokenEngine;
    }

    /**
     * Unwraps `#hex` `<a class="tag">` elements that Obsidian's Reading View parser creates
     * inside inline pill metadata (e.g. `gradient:linear-gradient(135deg, #421925, #00231f)`),
     * merging adjacent text nodes so `findInlineCalloutMatches` sees the complete pill token.
     */
    private coalesceHexTagLinks(rootEl: HTMLElement): void {
        const tagLinks = rootEl.querySelectorAll<HTMLAnchorElement>('a.tag');
        if (tagLinks.length === 0) return;

        const parentsToNormalize = new Set<Node>();
        const doc = rootEl.ownerDocument;

        for (let i = 0; i < tagLinks.length; i++) {
            const tagEl = tagLinks[i];
            if (tagEl.closest('code, pre, textarea, .sc-inline-callout')) continue;
            const tagText = (tagEl.textContent || '').trim();
            if (!/^#[0-9a-fA-F]{3,8}$/.test(tagText)) continue;

            const parent = tagEl.parentNode;
            if (!parent) continue;

            // Only unwrap if this #hex tag sits inside an open `[!...]` inline callout sequence
            let prevText = '';
            let prev: Node | null = tagEl.previousSibling;
            while (prev) {
                prevText = (prev.textContent || '') + prevText;
                prev = prev.previousSibling;
            }
            const lastOpen = prevText.lastIndexOf('[!');
            const lastClose = prevText.lastIndexOf(']');
            if (lastOpen === -1 || lastClose > lastOpen) continue;

            let nextText = '';
            let next: Node | null = tagEl.nextSibling;
            while (next) {
                nextText += next.textContent || '';
                next = next.nextSibling;
            }
            if (!nextText.includes(']')) continue;

            parent.replaceChild(doc.createTextNode(tagText), tagEl);
            parentsToNormalize.add(parent);
        }

        parentsToNormalize.forEach((p) => p.normalize());
    }

    /**
     * Reading View post-processor: walks text nodes once, skipping code/link elements.
     */
    processReadingView(rootEl: HTMLElement): void {
        if (this.settings.enableInlineCallouts === false) return;
        if (!rootEl.textContent || !rootEl.textContent.includes('[!')) return;

        this.coalesceHexTagLinks(rootEl);

        const doc = rootEl.ownerDocument;
        const walker = doc.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => {
                const parent = node.parentElement;
                if (!parent) return NodeFilter.FILTER_REJECT;
                if (parent.closest('code, pre, a, textarea, script, style, .sc-inline-callout')) {
                    return NodeFilter.FILTER_REJECT;
                }
                return node.nodeValue && node.nodeValue.includes('[!')
                    ? NodeFilter.FILTER_ACCEPT
                    : NodeFilter.FILTER_SKIP;
            }
        });

        const textNodes: Text[] = [];
        let current = walker.nextNode();
        while (current) {
            textNodes.push(current as Text);
            current = walker.nextNode();
        }

        const continuous = Boolean(this.settings.continuousIconAnimation);

        for (let i = 0; i < textNodes.length; i++) {
            const textNode = textNodes[i];
            const value = textNode.nodeValue || '';
            const matches = findInlineCalloutMatches(value);
            if (matches.length === 0) continue;

            const frag = createFragment();
            let cursor = 0;
            for (let m = 0; m < matches.length; m++) {
                const match = matches[m];
                if (match.from > cursor) {
                    frag.appendChild(doc.createTextNode(value.slice(cursor, match.from)));
                }
                frag.appendChild(buildInlineCalloutPill(match, this.tokenEngine, continuous));
                cursor = match.to;
            }
            if (cursor < value.length) {
                frag.appendChild(doc.createTextNode(value.slice(cursor)));
            }
            textNode.parentNode?.replaceChild(frag, textNode);
        }
    }

    /**
     * Builds the CodeMirror 6 Live Preview ViewPlugin for Inline Callouts.
     */
    createEditorExtension() {
        const tokenEngine = this.tokenEngine;
        const getSnapshot = () => ({
            settings: this.settings,
            version: this.settingsVersion
        });

        const plugin = ViewPlugin.fromClass(
            class {
                decorations: DecorationSet;
                private lastSettingsVersion = getSnapshot().version;
                private hasVisibleInlineTokens = false;

                constructor(view: EditorView) {
                    this.decorations = this.buildDecorations(view);
                }

                update(update: ViewUpdate): void {
                    const snap = getSnapshot();
                    const versionChanged = this.lastSettingsVersion !== snap.version;
                    if (
                        update.docChanged ||
                        update.viewportChanged ||
                        versionChanged ||
                        (update.selectionSet && this.hasVisibleInlineTokens)
                    ) {
                        this.lastSettingsVersion = snap.version;
                        this.decorations = this.buildDecorations(update.view);
                    }
                }

                private buildDecorations(view: EditorView): DecorationSet {
                    const snap = getSnapshot();
                    if (snap.settings.enableInlineCallouts === false || view.composing) {
                        this.hasVisibleInlineTokens = false;
                        return Decoration.none;
                    }

                    const doc = view.state.doc;
                    // Fast-path: check if any visible range even contains `[!` before scanning fences
                    let anyTokenInViewport = false;
                    for (const { from, to } of view.visibleRanges) {
                        if (doc.sliceString(from, to).includes('[!')) {
                            anyTokenInViewport = true;
                            break;
                        }
                    }
                    if (!anyTokenInViewport) {
                        this.hasVisibleInlineTokens = false;
                        return Decoration.none;
                    }

                    const builder = new RangeSetBuilder<Decoration>();
                    const selections = view.state.selection.ranges;
                    const continuous = Boolean(snap.settings.continuousIconAnimation);
                    const sig = String(snap.version);
                    const processedLines = new Set<number>();
                    let foundInline = false;

                    for (const { from, to } of view.visibleRanges) {
                        let inFencedCode = false;
                        // Scan preceding lines (bounded) to determine fence state at `from`
                        const startLineNum = doc.lineAt(from).number;
                        const fenceScanStart = Math.max(1, startLineNum - 120);
                        for (let ln = fenceScanStart; ln < startLineNum; ln++) {
                            if (/^\s*(?:```|~~~)/.test(doc.line(ln).text)) {
                                inFencedCode = !inFencedCode;
                            }
                        }

                        let line = doc.line(startLineNum);
                        while (line.from <= to) {
                            const lineText = line.text;
                            if (/^\s*(?:```|~~~)/.test(lineText)) {
                                inFencedCode = !inFencedCode;
                            } else if (!inFencedCode && !processedLines.has(line.number)) {
                                processedLines.add(line.number);
                                // Skip callout header lines (`> [!type]`) while allowing inline pills inside blockquotes (`> [!pill: Label]`)
                                if (lineText.includes('[!') && !/^\s*(?:>\s*)+\[![^\]:]+\](?:[+-]|\s|$)/.test(lineText)) {
                                    const matches = findInlineCalloutMatches(lineText);
                                    for (let i = 0; i < matches.length; i++) {
                                        foundInline = true;
                                        const m = matches[i];
                                        const absFrom = line.from + m.from;
                                        const absTo = line.from + m.to;

                                        let overlapsCursor = false;
                                        for (let s = 0; s < selections.length; s++) {
                                            const sel = selections[s];
                                            if (sel.from <= absTo && sel.to >= absFrom) {
                                                overlapsCursor = true;
                                                break;
                                            }
                                        }
                                        if (overlapsCursor) continue;

                                        builder.add(
                                            absFrom,
                                            absTo,
                                            Decoration.replace({
                                                widget: new InlineCalloutWidget(
                                                    m,
                                                    tokenEngine,
                                                    continuous,
                                                    sig
                                                )
                                            })
                                        );
                                    }
                                }
                            }
                            if (line.to >= doc.length) break;
                            line = doc.line(line.number + 1);
                        }
                    }

                    this.hasVisibleInlineTokens = foundInline;
                    return builder.finish();
                }
            },
            {
                decorations: (v) => v.decorations
            }
        );
        return Prec.highest(plugin);
    }
}

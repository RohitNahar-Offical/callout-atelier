/**
 * Unit & contract tests for CalloutProcessor (src/processor.ts) and calloutDomApplier (src/rendering/calloutDomApplier.ts).
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createObsidianStub, loadModule, loadModuleWithStubs } from './helpers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const processorSource = readFileSync(join(here, '..', 'src', 'processor.ts'), 'utf8');

const { DEFAULT_CALLOUT_CONFIG, DEFAULT_SETTINGS } = await loadModule('src/constants.ts');
const { CalloutProcessor } = await loadModuleWithStubs(
    'src/processor.ts',
    { obsidian: createObsidianStub() }
);
const { applyResolvedCalloutStyle, applyListColumns } = await loadModuleWithStubs(
    'src/rendering/calloutDomApplier.ts',
    { obsidian: createObsidianStub() }
);

function createMockEl(tagName = 'DIV', classes = []) {
    const attrs = new Map();
    const cssProps = new Map();
    const classSet = new Set(classes);
    const children = [];

    const el = {
        tagName: tagName.toUpperCase(),
        children,
        parentElement: null,
        classList: {
            contains: (c) => classSet.has(c),
            add: (...cs) => cs.forEach(c => classSet.add(c)),
            remove: (...cs) => cs.forEach(c => classSet.delete(c)),
            toggle: (c, force) => {
                if (force === undefined ? !classSet.has(c) : force) classSet.add(c);
                else classSet.delete(c);
            }
        },
        addClass(...cs) { cs.forEach(c => classSet.add(c)); },
        removeClass(...cs) { cs.forEach(c => classSet.delete(c)); },
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        hasAttribute(k) { return attrs.has(k); },
        removeAttribute(k) { attrs.delete(k); },
        setCssProps(props) {
            for (const [k, v] of Object.entries(props)) {
                cssProps.set(k, v);
            }
        },
        getCssProp(k) { return cssProps.get(k); },
        empty() { children.length = 0; },
        appendChild(child) {
            child.parentElement = el;
            children.push(child);
            return child;
        },
        prepend(child) {
            child.parentElement = el;
            children.unshift(child);
            return child;
        },
        createDiv(opts = {}) {
            const d = createMockEl('DIV', opts.cls ? opts.cls.split(/\s+/) : []);
            el.appendChild(d);
            return d;
        },
        matches(sel) {
            return sel.split(',').some(part => {
                const s = part.trim().replace(/^:scope\s*>\s*/, '');
                if (s.startsWith('.')) return classSet.has(s.slice(1));
                return el.tagName === s.toUpperCase();
            });
        },
        closest(sel) {
            let cur = el;
            while (cur) {
                if (cur.matches(sel)) return cur;
                cur = cur.parentElement;
            }
            return null;
        },
        contains(target) {
            let cur = target;
            while (cur) {
                if (cur === el) return true;
                cur = cur.parentElement;
            }
            return false;
        },
        querySelector(sel) {
            const parts = sel.split(',').map(s => s.trim());
            for (const part of parts) {
                const directOnly = part.startsWith(':scope >');
                const cls = part.replace(/^:scope\s*>\s*/, '').replace(/^\./, '');
                if (directOnly) {
                    const hit = children.find(c => c.classList.contains(cls));
                    if (hit) return hit;
                } else {
                    const queue = [...children];
                    while (queue.length > 0) {
                        const node = queue.shift();
                        if (node.matches(part)) return node;
                        queue.push(...node.children);
                    }
                }
            }
            return null;
        },
        querySelectorAll(sel) {
            const results = [];
            const queue = [...children];
            while (queue.length > 0) {
                const node = queue.shift();
                if (node.matches(sel)) results.push(node);
                queue.push(...node.children);
            }
            return results;
        }
    };
    return el;
}

describe('CalloutProcessor contract & lifecycle', () => {
    test('uses cross-window safe Node.ELEMENT_NODE check for title children', () => {
        assert.ok(
            processorSource.includes('child.nodeType === Node.ELEMENT_NODE'),
            'processor.ts should use Node.ELEMENT_NODE check for cross-window safety without deprecated instanceOf'
        );
    });

    test('preserves data-callout-metadata support for Obsidian pipe syntax', () => {
        assert.ok(
            processorSource.includes("getAttribute('data-callout-metadata')"),
            'processor.ts should read data-callout-metadata for > [!type|meta] syntax'
        );
    });

    test('cleanup() disconnects observers and clears pending column retry timers', () => {
        assert.ok(
            processorSource.includes('cleanup(): void'),
            'CalloutProcessor should expose cleanup()'
        );
        assert.ok(
            processorSource.includes('this.activeObservers.forEach') &&
            processorSource.includes('this.allPendingTimeouts.forEach'),
            'cleanup() should disconnect all activeObservers and clear allPendingTimeouts'
        );
    });

    test('updateSettings() refreshes customLayoutNames from settings', () => {
        assert.ok(
            processorSource.includes('this.customLayoutNames = getAllCustomLayoutNames(this.settings)') &&
            processorSource.includes('this.recomputeIndices()'),
            'updateSettings() should keep customLayoutNames in sync via getAllCustomLayoutNames(this.settings)'
        );
    });

    test('processCallout() bypasses fast-path early return when element carries data-sc-styled', () => {
        assert.ok(
            processorSource.includes("!calloutEl.hasAttribute('data-sc-styled')"),
            'processCallout() must never early-return without resetting an element marked data-sc-styled'
        );
    });
});

describe('calloutDomApplier behavioral stale-state reset & style application', () => {
    test('applyResolvedCalloutStyle clears stale attributes, CSS vars, neon host, hidden icon, and list columns on reset', () => {
        const embedHost = createMockEl('DIV', ['cm-embed-block', 'cm-callout']);
        const calloutEl = createMockEl('DIV', ['callout']);
        calloutEl.setAttribute('data-callout', 'note');
        embedHost.appendChild(calloutEl);

        const titleEl = calloutEl.createDiv({ cls: 'callout-title' });
        const iconEl = titleEl.createDiv({ cls: 'callout-icon' });
        const contentEl = calloutEl.createDiv({ cls: 'callout-content' });
        const ulEl = createMockEl('UL');
        ulEl.appendChild(createMockEl('LI'));
        ulEl.appendChild(createMockEl('LI'));
        contentEl.appendChild(ulEl);

        const styledConfig = {
            ...DEFAULT_CALLOUT_CONFIG,
            bg: '#1e293b',
            border: '#38bdf8',
            neon: '#38bdf8',
            noIcon: true,
            compact: true,
            dense: true,
            center: true,
            col: 2,
            textBorder: 'dark-border',
            titleBorder: 'light-border'
        };

        applyResolvedCalloutStyle(calloutEl, styledConfig);
        applyListColumns(calloutEl, 2);

        assert.equal(calloutEl.getAttribute('data-sc-styled'), 'true');
        assert.equal(calloutEl.hasAttribute('data-sc-bg'), true);
        assert.equal(calloutEl.hasAttribute('data-sc-neon'), true);
        assert.equal(embedHost.hasAttribute('data-sc-neon-host'), true);
        assert.equal(iconEl.classList.contains('sc-hidden'), true);
        assert.equal(calloutEl.getAttribute('data-col'), '2');
        assert.equal(ulEl.classList.contains('sc-multi-col-list'), true);
        assert.equal(contentEl.getAttribute('data-sc-text-border'), 'dark-border');
        assert.equal(titleEl.getAttribute('data-sc-text-border'), 'light-border');

        // Re-apply an empty default config (simulating preset deletion / metadata removal)
        applyResolvedCalloutStyle(calloutEl, { ...DEFAULT_CALLOUT_CONFIG }, { clearMetaAttr: true });

        assert.equal(calloutEl.hasAttribute('data-sc-styled'), false);
        assert.equal(calloutEl.hasAttribute('data-sc-bg'), false);
        assert.equal(calloutEl.hasAttribute('data-sc-border'), false);
        assert.equal(calloutEl.hasAttribute('data-sc-neon'), false);
        assert.equal(calloutEl.hasAttribute('data-compact'), false);
        assert.equal(calloutEl.hasAttribute('data-dense'), false);
        assert.equal(calloutEl.hasAttribute('data-center'), false);
        assert.equal(calloutEl.hasAttribute('data-col'), false);
        assert.equal(calloutEl.getCssProp('--sc-bg-color'), '');
        assert.equal(calloutEl.getCssProp('--sc-neon-shadow'), '');
        assert.equal(calloutEl.getCssProp('--smart-list-cols'), '');
        assert.equal(embedHost.hasAttribute('data-sc-neon-host'), false);
        assert.equal(iconEl.classList.contains('sc-hidden'), false);
        assert.equal(ulEl.classList.contains('sc-multi-col-list'), false);
        assert.equal(contentEl.hasAttribute('data-sc-text-border'), false);
        assert.equal(titleEl.hasAttribute('data-sc-text-border'), false);
    });

    test('applyResolvedCalloutStyle sets --sc-gradient and preserves border unless border:none', () => {
        const calloutEl = createMockEl('DIV', ['callout']);
        calloutEl.setAttribute('data-callout', 'tip');
        calloutEl.createDiv({ cls: 'callout-title' });
        calloutEl.createDiv({ cls: 'callout-content' });

        applyResolvedCalloutStyle(calloutEl, {
            ...DEFAULT_CALLOUT_CONFIG,
            gradient: 'red-blue'
        }, { standardColors: { red: '#e74c3c', blue: '#3498db' } });

        assert.equal(calloutEl.hasAttribute('data-sc-gradient'), true);
        assert.equal(calloutEl.getCssProp('--sc-gradient'), 'linear-gradient(90deg, #e74c3c, #3498db)');
        assert.equal(calloutEl.hasAttribute('data-sc-no-border'), false);
        assert.equal(calloutEl.getAttribute('data-sc-styled'), 'true');
    });

    test('CalloutProcessor.clearGridWrapper removes sc-area-inner when unwrapping sc-grid-item-wrapper while preserving it for custom-layout children', () => {
        const hadNode = 'Node' in globalThis;
        const prevNode = globalThis.Node;
        const hadWindow = 'window' in globalThis;
        const prevWindow = globalThis.window;

        if (!hadNode) {
            globalThis.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
        }
        if (!hadWindow) {
            globalThis.window = {
                setTimeout: (...args) => setTimeout(...args),
                clearTimeout: (id) => clearTimeout(id),
                requestAnimationFrame: (cb) => { cb(); return 0; }
            };
        }

        try {
            const processor = new CalloutProcessor(structuredClone(DEFAULT_SETTINGS));

            const buildNestedCallout = (wrapperClasses) => {
                const outer = createMockEl('DIV', ['callout']);
                outer.setAttribute('data-callout', 'multi-callout');
                const outerContent = outer.createDiv({ cls: 'callout-content' });
                const wrapper = createMockEl('BLOCKQUOTE', wrapperClasses);
                outerContent.appendChild(wrapper);

                const childCallout = createMockEl('DIV', ['callout', 'sc-area-inner']);
                childCallout.setAttribute('data-callout', 'note');
                childCallout.setAttribute('data-sc-styled', 'true');
                const titleEl = childCallout.createDiv({ cls: 'callout-title' });
                const innerTitle = titleEl.createDiv({ cls: 'callout-title-inner' });
                innerTitle.textContent = 'Panel Title';
                innerTitle.childNodes = [];
                childCallout.createDiv({ cls: 'callout-content' });
                wrapper.appendChild(childCallout);

                return { outer, wrapper, childCallout };
            };

            // Case 1: unwrapping sc-grid-item-wrapper (layout token removed) removes sc-area-inner
            const gridCase = buildNestedCallout(['sc-wrapper-bq', 'sc-grid-item-wrapper']);
            gridCase.wrapper.setCssProps({ '--sc-grid-col-start': '1' });
            processor.processCallout(gridCase.childCallout);

            assert.equal(gridCase.wrapper.classList.contains('sc-grid-item-wrapper'), false);
            assert.equal(gridCase.childCallout.classList.contains('sc-area-inner'), false);
            assert.equal(gridCase.childCallout.getCssProp('--sc-callout-width'), '');

            // Case 2: data-sc-custom-layout child (sc-area-child without sc-grid-item-wrapper) preserves sc-area-inner
            const customLayoutCase = buildNestedCallout(['sc-wrapper-bq', 'sc-area-child']);
            customLayoutCase.outer.setAttribute('data-sc-custom-layout', '');
            processor.processCallout(customLayoutCase.childCallout);

            assert.equal(customLayoutCase.wrapper.classList.contains('sc-area-child'), true);
            assert.equal(customLayoutCase.childCallout.classList.contains('sc-area-inner'), true);

            processor.cleanup();
        } finally {
            if (!hadNode) delete globalThis.Node;
            else globalThis.Node = prevNode;
            if (!hadWindow) delete globalThis.window;
            else globalThis.window = prevWindow;
        }
    });

    test('processCallout applies data-sc-custom-layout and grid areas on multi-callout with (research-canvas)', () => {
        const hadNode = Object.prototype.hasOwnProperty.call(globalThis, 'Node');
        const prevNode = globalThis.Node;
        const hadWindow = Object.prototype.hasOwnProperty.call(globalThis, 'window');
        const prevWindow = globalThis.window;
        try {
            globalThis.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
            globalThis.window = {
                setTimeout: globalThis.setTimeout.bind(globalThis),
                clearTimeout: globalThis.clearTimeout.bind(globalThis),
                requestAnimationFrame: (cb) => { cb(); return 1; }
            };

            const processor = new CalloutProcessor({ ...DEFAULT_SETTINGS, customLayouts: [] });

            const outer = createMockEl('DIV', ['callout']);
            outer.setAttribute('data-callout', 'multi-callout');
            const outerTitle = outer.createDiv({ cls: 'callout-title' });
            const outerTitleInner = outerTitle.createDiv({ cls: 'callout-title-inner' });
            outerTitleInner.textContent = '(research-canvas)';
            outerTitleInner.childNodes = [];
            const outerContent = outer.createDiv({ cls: 'callout-content' });

            for (let i = 1; i <= 3; i++) {
                const child = outerContent.createDiv({ cls: 'callout' });
                child.setAttribute('data-callout', 'note');
                const ct = child.createDiv({ cls: 'callout-title' });
                const cti = ct.createDiv({ cls: 'callout-title-inner' });
                cti.textContent = `Box ${i}`;
                cti.childNodes = [];
                child.createDiv({ cls: 'callout-content' });
            }

            processor.processCallout(outer);

            assert.equal(outerTitle.classList.contains('sc-hidden'), true);
            assert.equal(outer.getAttribute('data-sc-custom-layout'), '');
            assert.equal(outer.getCssProp('--sc-grid-cols'), 'repeat(3, 1fr)');
            assert.ok(outer.getCssProp('--sc-grid-areas').includes('"area1 area1 area1"'));
            assert.equal(outerContent.children[0].classList.contains('sc-area-child'), true);
            assert.equal(outerContent.children[0].getCssProp('--sc-grid-area'), 'area1');
            assert.equal(outerContent.children[1].getCssProp('--sc-grid-area'), 'area2');
            assert.equal(outerContent.children[2].getCssProp('--sc-grid-area'), 'area3');

            // Case-insensitive custom layout name matching + clearing stale sc-area-child when removed
            const mixedProcessor = new CalloutProcessor({
                ...DEFAULT_SETTINGS,
                customLayouts: [{
                    name: 'MyCustomGrid',
                    cols: 2,
                    rows: 1,
                    gridAreas: '"area1 area2"',
                    boxes: []
                }]
            });
            const mixedOuter = createMockEl('DIV', ['callout']);
            mixedOuter.setAttribute('data-callout', 'multi-callout');
            const mixedTitle = mixedOuter.createDiv({ cls: 'callout-title' });
            const mixedTitleInner = mixedTitle.createDiv({ cls: 'callout-title-inner' });
            mixedTitleInner.textContent = '(mycustomgrid)';
            mixedTitleInner.childNodes = [];
            const mixedContent = mixedOuter.createDiv({ cls: 'callout-content' });
            const c1 = mixedContent.createDiv({ cls: 'callout' });
            c1.setAttribute('data-callout', 'note');
            const c1t = c1.createDiv({ cls: 'callout-title' }).createDiv({ cls: 'callout-title-inner' });
            c1t.textContent = 'A';
            c1t.childNodes = [];
            c1.createDiv({ cls: 'callout-content' });

            mixedProcessor.processCallout(mixedOuter);
            assert.equal(mixedOuter.getAttribute('data-sc-custom-layout'), '');
            assert.equal(mixedContent.children[0].classList.contains('sc-area-child'), true);
            assert.equal(mixedContent.children[0].getCssProp('--sc-grid-area'), 'area1');

            // Remove layout name and reprocess -> stale sc-area-child and --sc-grid-area cleared
            mixedOuter.removeAttribute('data-sc-meta');
            mixedTitleInner.textContent = '';
            mixedProcessor.processCallout(mixedOuter);
            assert.equal(mixedOuter.getAttribute('data-sc-custom-layout'), null);
            assert.equal(mixedContent.children[0].classList.contains('sc-area-child'), false);
            assert.equal(mixedContent.children[0].getCssProp('--sc-grid-area'), '');

            mixedProcessor.cleanup();
            processor.cleanup();
        } finally {
            if (!hadNode) delete globalThis.Node;
            else globalThis.Node = prevNode;
            if (!hadWindow) delete globalThis.window;
            else globalThis.window = prevWindow;
        }
    });

    test('stamps data-sc-layout-box, applies box preset styles without inline metadata, respects inline overrides, avoids loops, and clears on layout removal', () => {
        const prevNode = globalThis.Node;
        const hadNode = 'Node' in globalThis;
        const prevWindow = globalThis.window;
        const hadWindow = 'window' in globalThis;
        globalThis.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
        globalThis.window = {
            requestAnimationFrame: (cb) => { cb(); return 1; },
            setTimeout: () => 1,
            clearTimeout: () => {}
        };

        try {
            const processor = new CalloutProcessor(structuredClone(DEFAULT_SETTINGS));
            const outer = createMockEl('DIV', ['callout']);
            outer.setAttribute('data-callout', 'multi-callout');
            const outerTitleInner = outer.createDiv({ cls: 'callout-title' }).createDiv({ cls: 'callout-title-inner' });
            outerTitleInner.textContent = '(note-overview)';
            outerTitleInner.childNodes = [];
            const content = outer.createDiv({ cls: 'callout-content' });

            // Child 1: NO inline metadata -> should inherit note-overview area1 (#1e1b4b bg, #818cf8 border)
            const child1 = content.createDiv({ cls: 'callout' });
            child1.setAttribute('data-callout', 'info');
            const c1Title = child1.createDiv({ cls: 'callout-title' });
            const c1Inner = c1Title.createDiv({ cls: 'callout-title-inner' });
            c1Inner.textContent = 'Core Thesis';
            c1Inner.childNodes = [];
            child1.createDiv({ cls: 'callout-content' });

            // Child 2: Inline bg override -> Layer 6 (#ff0000) must win over area2 (#064e3b)
            const child2 = content.createDiv({ cls: 'callout' });
            child2.setAttribute('data-callout', 'tip');
            const c2Title = child2.createDiv({ cls: 'callout-title' });
            const c2Inner = c2Title.createDiv({ cls: 'callout-title-inner' });
            c2Inner.textContent = '(bg:#ff0000) Overridden';
            c2Inner.childNodes = [];
            child2.createDiv({ cls: 'callout-content' });

            processor.processCallout(outer);
            assert.equal(child1.getAttribute('data-sc-layout-box'), 'note-overview:area1');
            assert.equal(child1.hasAttribute('data-sc-bg'), true);
            assert.equal(child1.getCssProp('--sc-border'), '3px solid #818cf8');

            assert.equal(child2.getAttribute('data-sc-layout-box'), 'note-overview:area2');
            assert.ok(String(child2.getCssProp('--sc-bg-color')).includes('#ff0000'), 'inline bg override must win');

            // Re-running processCallout with unchanged layout keeps binding stable (no loop / no error)
            processor.processCallout(outer);
            assert.equal(child1.getAttribute('data-sc-layout-box'), 'note-overview:area1');

            // Removing layout name strips data-sc-layout-box and clears inherited box style
            outer.removeAttribute('data-sc-meta');
            outerTitleInner.textContent = '';
            processor.processCallout(outer);
            assert.equal(child1.getAttribute('data-sc-layout-box'), null);
            assert.equal(child1.hasAttribute('data-sc-bg'), false);
            assert.equal(child2.getAttribute('data-sc-layout-box'), null);
            // Child 2 still keeps its inline override
            assert.ok(String(child2.getCssProp('--sc-bg-color')).includes('#ff0000'));

            // Unknown/deleted layout name clears safely without crashing
            outerTitleInner.textContent = '(deleted-layout)';
            processor.processCallout(outer);
            assert.equal(child1.getAttribute('data-sc-layout-box'), null);

            // style:none on a panel prevents Layer 4.5 box styling from re-applying
            outerTitleInner.textContent = '(note-overview)';
            c1Inner.textContent = '(style:none) Plain Info';
            child1.setAttribute('data-sc-meta', 'style:none');
            processor.processCallout(outer);
            assert.equal(child1.getAttribute('data-sc-layout-box'), 'note-overview:area1');
            assert.equal(child1.hasAttribute('data-sc-bg'), false);
            assert.equal(child1.getCssProp('--sc-border'), '');

            processor.cleanup();
        } finally {
            if (!hadNode) delete globalThis.Node;
            else globalThis.Node = prevNode;
            if (!hadWindow) delete globalThis.window;
            else globalThis.window = prevWindow;
        }
    });
});

/**
 * Behavioral tests for StyleTokenEngine.resolveCalloutConfig (Layers 3-6, precedence,
 * native standard callout preservation, invariants) and quoted-line InlineCalloutEngine fix.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createObsidianStub, loadModule, loadModuleWithStubs } from './helpers.mjs';

const { StyleTokenEngine } = await loadModule('src/core/StyleTokenEngine.ts');
const {
    calloutStyleFromBoxPreset,
    findCustomLayout,
    findLayoutBox,
    parseLayoutBoxRef
} = await loadModule('src/core/layoutLookup.ts');
const { DEFAULT_SETTINGS, DEFAULT_STANDARD_STYLES } = await loadModule('src/constants.ts');
const { findInlineCalloutMatches } = await loadModule('src/core/InlineCalloutParser.ts');

const makeSettings = (overrides = {}) => ({
    ...structuredClone(DEFAULT_SETTINGS),
    ...overrides
});

describe('StyleTokenEngine.resolveCalloutConfig', () => {
    it('preserves Obsidian native theme defaults for unstyled standard callouts and aliases', () => {
        const engine = new StyleTokenEngine(makeSettings());

        for (const [calloutType, meta] of [
            ['note', ''],
            ['note', 'compact'],
            ['tldr', 'compact, radius:12px'],
            ['error', 'title:center']
        ]) {
            const { config } = engine.resolveCalloutConfig(calloutType, meta);
            assert.equal(config.bg, '', `${calloutType} (${meta}) must not inject default bg`);
            assert.equal(config.border, '', `${calloutType} (${meta}) must not inject default border`);
            assert.equal(config.icon, null, `${calloutType} (${meta}) must not inject default icon`);
        }

        const compactNote = engine.resolveCalloutConfig('note', 'compact');
        assert.equal(compactNote.config.compact, true);
        assert.equal(compactNote.config.bg, '');
    });

    it('applies modified standardStyles across all 6 dirty-checked fields including aliases', () => {
        const fields = [
            { field: 'bg', value: '#112233', configKey: 'bg' },
            { field: 'border', value: '#223344', configKey: 'border' },
            { field: 'icon', value: 'star', configKey: 'icon' },
            { field: 'text', value: '#eeeeee', configKey: 'text' },
            { field: 'titleColor', value: '#ffaa00', configKey: 'titleColor' },
            { field: 'link', value: '#33ccff', configKey: 'link' }
        ];

        for (const { field, value, configKey } of fields) {
            const settings = makeSettings();
            settings.standardStyles.abstract = {
                ...DEFAULT_STANDARD_STYLES.abstract,
                [field]: value
            };
            settings.standardStyles.danger = {
                ...DEFAULT_STANDARD_STYLES.danger,
                [field]: value
            };
            const engine = new StyleTokenEngine(settings);

            // Alias resolution: tldr -> abstract, error -> danger
            const resAbstract = engine.resolveCalloutConfig('tldr', '');
            assert.equal(resAbstract.config[configKey], value, `tldr should inherit modified abstract.${field}`);

            const resDanger = engine.resolveCalloutConfig('error', '');
            assert.equal(resDanger.config[configKey], value, `error should inherit modified danger.${field}`);
        }
    });

    it('enforces layer precedence (modifiedStandard < customStyles by type < style:<name> < inline) and resolves palette colors on presets', () => {
        const settings = makeSettings({
            customColors: [{ name: 'brand', hex: '#1a73e8' }],
            customStyles: [
                {
                    name: 'note',
                    bg: 'brand',
                    border: 'red',
                    text: '#111111',
                    link: '',
                    icon: 'layers',
                    font: 'sans'
                },
                {
                    name: 'hero-card',
                    bg: 'blue',
                    border: 'brand',
                    text: '#f8fafc',
                    link: 'green',
                    icon: 'sparkles',
                    neon: 'brand',
                    compact: true
                }
            ]
        });
        settings.standardStyles.note = {
            ...DEFAULT_STANDARD_STYLES.note,
            bg: '#000000',
            border: '#111111',
            titleColor: '#cccccc'
        };

        const engine = new StyleTokenEngine(settings);

        // Layer 4 (customStyles['note']) overrides Layer 3 (modified standardStyles['note']), resolving palette names
        const l4 = engine.resolveCalloutConfig('note', '');
        assert.equal(l4.config.bg, '#1a73e8');
        assert.equal(l4.config.border, '#e74c3c');
        assert.equal(l4.config.titleColor, '#cccccc'); // preserved from Layer 3 since Layer 4 didn't set titleColor
        assert.equal(l4.config.icon, 'layers');

        // Layer 5 (style:hero-card) overrides Layer 4, resolving customColors & standardColors
        const l5 = engine.resolveCalloutConfig('note', 'style:hero-card');
        assert.equal(l5.styleParam, 'hero-card');
        assert.equal(l5.config.bg, '#3498db');
        assert.equal(l5.config.border, '#1a73e8');
        assert.equal(l5.config.neon, '#1a73e8');
        assert.equal(l5.config.link, '#2ecc71');
        assert.equal(l5.config.icon, 'sparkles');
        assert.equal(l5.config.compact, true);

        // Layer 6 (inline metadata) overrides Layer 5
        const l6 = engine.resolveCalloutConfig('note', 'style:hero-card, bg:green, icon:flame');
        assert.equal(l6.config.bg, '#2ecc71');
        assert.equal(l6.config.icon, 'flame');
        assert.equal(l6.config.border, '#1a73e8'); // retained from Layer 5
    });

    it('clears inherited gradient when inline bg: is set without gradient:, and preserves border on gradient: unless border:none', () => {
        const settings = makeSettings({
            customStyles: [
                {
                    name: 'grad-preset',
                    bg: '#1e1b4b',
                    border: '#818cf8',
                    text: '#e2e8f0',
                    link: '',
                    icon: 'sparkles',
                    gradient: 'linear-gradient(135deg, #4f46e5, #9333ea)'
                }
            ]
        });
        const engine = new StyleTokenEngine(settings);

        const bgOverride = engine.resolveCalloutConfig('grad-preset', 'bg:#0f172a');
        assert.equal(bgOverride.config.bg, '#0f172a');
        assert.equal(bgOverride.config.gradient, '');

        const gradPreservesBorder = engine.resolveCalloutConfig('grad-preset', 'gradient:red-blue');
        assert.equal(gradPreservesBorder.config.gradient, 'red-blue');
        assert.equal(gradPreservesBorder.config.border, '#818cf8');

        const gradWithNoBorder = engine.resolveCalloutConfig('grad-preset', 'gradient:red-blue, border:none');
        assert.equal(gradWithNoBorder.config.gradient, 'red-blue');
        assert.equal(gradWithNoBorder.config.border, 'none');
    });

    it('enforces branch invariants: no-icon beats icon:, center beats title:center, dense implies compact', () => {
        const engine = new StyleTokenEngine(makeSettings());

        const { config } = engine.resolveCalloutConfig(
            'note',
            'icon:rocket, no-icon, title:center, center, dense'
        );
        assert.equal(config.noIcon, true);
        assert.equal(config.icon, null);
        assert.equal(config.center, true);
        assert.equal(config.titleCenter, false);
        assert.equal(config.dense, true);
        assert.equal(config.compact, true);
    });
});

describe('Quoted-line Inline Pill fix (InlineCalloutEngine & InlineCalloutParser)', () => {
    it('recognizes quoted-line inline pills while skipping block callout headers, inline code, and escaped tokens', async () => {
        const cmDecorations = [];

        class MockRangeSetBuilder {
            constructor() { this.items = []; }
            add(from, to, value) { this.items.push({ from, to, value }); }
            finish() { return this.items; }
        }
        class MockWidgetType {}
        const MockDecoration = {
            none: [],
            replace: (spec) => ({ type: 'replace', spec })
        };
        const MockViewPlugin = {
            fromClass: (cls, spec) => ({ cls, spec })
        };

        const { InlineCalloutEngine } = await loadModuleWithStubs('src/rendering/InlineCalloutEngine.ts', {
            obsidian: createObsidianStub(),
            '@codemirror/state': {
                Prec: { highest: (ext) => ext },
                RangeSetBuilder: MockRangeSetBuilder
            },
            '@codemirror/view': {
                Decoration: MockDecoration,
                EditorView: class EditorView {},
                ViewPlugin: MockViewPlugin,
                WidgetType: MockWidgetType
            }
        });

        const engine = new InlineCalloutEngine(makeSettings());
        const ext = engine.createEditorExtension();

        const rawLines = [
            '> [!note] Callout header only',
            '> [!note]+ Collapsible header only',
            '> [!status-verified: Ready] for release',
            '>> [!tip: Nested quote pill] inside blockquote',
            'Code `[!tip: skipped]` and \\[!note: escaped]'
        ];
        const fullDoc = rawLines.join('\n');
        const lineMeta = [];
        let offset = 0;
        for (let i = 0; i < rawLines.length; i++) {
            const text = rawLines[i];
            lineMeta.push({ number: i + 1, from: offset, to: offset + text.length, text });
            offset += text.length + 1;
        }

        const mockView = {
            composing: false,
            visibleRanges: [{ from: 0, to: fullDoc.length }],
            state: {
                doc: {
                    length: fullDoc.length,
                    sliceString: (a, b) => fullDoc.slice(a, b),
                    line: (num) => lineMeta[num - 1],
                    lineAt: (pos) => lineMeta.find(l => pos >= l.from && pos <= l.to) || lineMeta[0]
                },
                selection: { ranges: [{ from: fullDoc.length, to: fullDoc.length }] }
            }
        };

        const instance = new ext.cls(mockView);
        cmDecorations.push(...instance.decorations);

        assert.equal(cmDecorations.length, 2);
        assert.equal(cmDecorations[0].value.spec.widget.match.type, 'status-verified');
        assert.equal(cmDecorations[0].value.spec.widget.match.label, 'Ready');
        assert.equal(cmDecorations[1].value.spec.widget.match.type, 'tip');
        assert.equal(cmDecorations[1].value.spec.widget.match.label, 'Nested quote pill');

        // Also confirm parser directly handles quoted lines and skips inline code / escaped tokens
        const directMatches = findInlineCalloutMatches('> [!status-verified: Ready] `[!x: y]` \\[!x: y]');
        assert.equal(directMatches.length, 1);
        assert.equal(directMatches[0].type, 'status-verified');
        assert.equal(directMatches[0].label, 'Ready');
    });
});

describe('layoutLookup & Layer 4.5 / style:<layout>.<boxId> resolution', () => {
    it('findCustomLayout handles saved, default, legacy alias, case-insensitive, and missing names', () => {
        const settings = makeSettings();
        settings.customLayouts.push({
            name: 'v1.0',
            cols: 2,
            rows: 1,
            gridAreas: '"hero side"',
            boxes: [
                { id: 'hero', bgColor: '#101820', borderColor: '#f2aa4c', col: 2 },
                { id: 'side', bgColor: '#222222', borderColor: '#888888' }
            ]
        });

        assert.equal(findCustomLayout('V1.0', settings)?.name, 'v1.0');
        assert.equal(findCustomLayout('note-overview', settings)?.name, 'note-overview');
        assert.equal(findCustomLayout('editorial-bento', settings)?.name, 'note-overview');
        assert.equal(findCustomLayout('does-not-exist', settings), undefined);
    });

    it('parseLayoutBoxRef splits using lastIndexOf so separators in layout names survive', () => {
        assert.deepEqual(parseLayoutBoxRef('v1.0.hero', '.'), { layoutName: 'v1.0', boxId: 'hero' });
        assert.deepEqual(parseLayoutBoxRef('ns:grid:area2', ':'), { layoutName: 'ns:grid', boxId: 'area2' });
        assert.equal(parseLayoutBoxRef('no-separator', ':'), null);
        assert.equal(parseLayoutBoxRef(':area1', ':'), null);
        assert.equal(parseLayoutBoxRef('layout:', ':'), null);
    });

    it('findLayoutBox resolves exact id, custom named grid-area bounds, and positional fallback', () => {
        const customGrid = {
            name: 'named',
            cols: 2,
            rows: 1,
            gridAreas: '"hero side"',
            boxes: [
                { id: 'side', bgColor: '#222222' },
                { id: 'hero', bgColor: '#111111' }
            ]
        };
        assert.equal(findLayoutBox(customGrid, 'hero')?.bgColor, '#111111');
        // area1 maps via gridAreas bounds[0] -> 'hero' even though boxes[0] is 'side'
        assert.equal(findLayoutBox(customGrid, 'area1')?.bgColor, '#111111');
        assert.equal(findLayoutBox(customGrid, 'area2')?.bgColor, '#222222');
        assert.equal(findLayoutBox(customGrid, 'area9'), undefined);
        assert.equal(calloutStyleFromBoxPreset({ id: 'x', bgColor: '#abc', iconName: 'star', compact: true }).icon, 'star');
    });

    it('enforces Layer 3 < Layer 4 < Layer 4.5 (layoutBoxRef) < Layer 5 (style:layout.boxId) < Layer 6 (inline)', () => {
        const settings = makeSettings({
            customColors: [{ name: 'brand', hex: '#1a73e8' }],
            customStyles: [
                {
                    name: 'note',
                    bg: '#010101',
                    border: '#020202',
                    text: '#030303',
                    link: '',
                    icon: 'layers'
                }
            ]
        });
        settings.customLayouts.push({
            name: 'v1.0',
            cols: 2,
            rows: 1,
            gridAreas: '"area1 area2"',
            boxes: [
                {
                    id: 'area1',
                    bgColor: 'brand',
                    borderColor: '#111111',
                    textColor: '#aaaaaa',
                    gradient: 'linear-gradient(90deg, #111, #222)',
                    col: 2
                },
                {
                    id: 'area2',
                    bgColor: '#222222',
                    borderColor: '#333333',
                    titleColor: '#eeeeee'
                }
            ]
        });
        const engine = new StyleTokenEngine(settings);

        // Layer 4.5 overrides Layer 4 (customStyles['note']) and preserves box.col
        const implicit = engine.resolveCalloutConfig('note', '', { layoutBoxRef: 'v1.0:area1' });
        assert.equal(implicit.config.bg, '#1a73e8');
        assert.equal(implicit.config.border, '#111111');
        assert.equal(implicit.config.text, '#aaaaaa');
        assert.equal(implicit.config.col, 2);

        // Cache isolation: same type & empty metadata with different layoutBoxRef must not collide
        const implicit2 = engine.resolveCalloutConfig('note', '', { layoutBoxRef: 'v1.0:area2' });
        assert.equal(implicit2.config.bg, '#222222');
        assert.equal(implicit2.config.titleColor, '#eeeeee');
        assert.equal(implicit2.config.col, null);

        // Layer 5 explicit style:<layout>.<boxId> overrides Layer 4.5 (works with dot inside layout name)
        const explicit = engine.resolveCalloutConfig('note', 'style:v1.0.area2', { layoutBoxRef: 'v1.0:area1' });
        assert.equal(explicit.config.bg, '#222222');
        assert.equal(explicit.config.border, '#333333');
        assert.equal(explicit.config.titleColor, '#eeeeee');

        // Layer 6 inline bg clears inherited gradient and overrides Layer 4.5 & Layer 5
        const inlineOverride = engine.resolveCalloutConfig('note', 'bg:#ff0000, title:#00ff00', { layoutBoxRef: 'v1.0:area1' });
        assert.equal(inlineOverride.config.bg, '#ff0000');
        assert.equal(inlineOverride.config.gradient, '');
        assert.equal(inlineOverride.config.titleColor, '#00ff00');

        // Deleted/missing layout gracefully falls back to Layer 4 without throwing
        const missing = engine.resolveCalloutConfig('note', '', { layoutBoxRef: 'gone:area1' });
        assert.equal(missing.config.bg, '#010101');

        // Explicit style:none opts out of Layer 4.5 so panel type/customStyles/inline apply cleanly
        const optedOut = engine.resolveCalloutConfig('note', 'style:none', { layoutBoxRef: 'v1.0:area1' });
        assert.equal(optedOut.config.bg, '#010101');
        assert.equal(optedOut.config.gradient, '');
        assert.equal(optedOut.config.col, null);

        const optedOutInline = engine.resolveCalloutConfig('note', 'style:none, border:#abcdef', { layoutBoxRef: 'v1.0:area1' });
        assert.equal(optedOutInline.config.bg, '#010101');
        assert.equal(optedOutInline.config.border, '#abcdef');
    });
});

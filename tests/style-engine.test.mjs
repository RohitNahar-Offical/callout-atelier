/**
 * Behavioral tests for StyleTokenEngine.resolveCalloutConfig (Layers 3-6, precedence,
 * native standard callout preservation, invariants) and quoted-line InlineCalloutEngine fix.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createObsidianStub, loadModule, loadModuleWithStubs } from './helpers.mjs';

const { StyleTokenEngine } = await loadModule('src/core/StyleTokenEngine.ts');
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

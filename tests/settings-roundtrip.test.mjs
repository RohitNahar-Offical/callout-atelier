/**
 * Settings schema round-trip, modal/model source contracts, and validated Merge/Replace import.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createObsidianStub, loadModule, loadModuleWithStubs } from './helpers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const settingsModalsSource = readFileSync(join(root, 'src', 'modals', 'SettingsModals.ts'), 'utf8');
const baseModalSource = readFileSync(join(root, 'src', 'modals', 'BaseScModal.ts'), 'utf8');
const insertModalSource = readFileSync(join(root, 'src', 'modals', 'InsertCalloutModal.ts'), 'utf8');
const multiSource = readFileSync(join(root, 'src', 'modals', 'MultiColumnBuilderModal.ts'), 'utf8');
const calloutModelSource = readFileSync(join(root, 'src', 'core', 'CalloutModel.ts'), 'utf8');
const gridMatrixSource = readFileSync(join(root, 'src', 'core', 'GridMatrix.ts'), 'utf8');
const { validateImportPayload, applyImportPayload } = await loadModuleWithStubs('src/modals/SettingsModals.ts', {
    obsidian: createObsidianStub()
});
const { DEFAULT_SETTINGS, MODIFIED_STANDARD_FIELDS } = await loadModule('src/constants.ts');
const dataJsonPath = join(root, 'data.json');
const sampleDataJsonRaw = existsSync(dataJsonPath)
    ? readFileSync(dataJsonPath, 'utf8')
    : JSON.stringify(DEFAULT_SETTINGS);

describe('style form & modal source contracts', () => {
    test('StyleEditorModal initializes with full clone of existing style in SettingsModals.ts', () => {
        assert.ok(
            settingsModalsSource.includes('this.style = existingStyle ? { ...existingStyle } :'),
            'StyleEditorModal should clone existing style object directly'
        );
    });

    test('StyleEditorModal saves style into plugin settings in SettingsModals.ts', () => {
        assert.ok(
            settingsModalsSource.includes('this.plugin.settings.customStyles'),
            'StyleEditorModal should update customStyles array on save'
        );
    });

    test('StandardStyleEditorModal exposes all 6 fields tracked by MODIFIED_STANDARD_FIELDS', () => {
        const stdModalSection = settingsModalsSource.slice(
            settingsModalsSource.indexOf('export class StandardStyleEditorModal'),
            settingsModalsSource.indexOf('export class ImportSettingsModal')
        );
        for (const field of ['bg', 'border', 'titleColor', 'text', 'link', 'icon']) {
            assert.ok(
                stdModalSection.includes(`this.style.${field}`),
                `StandardStyleEditorModal should expose ${field}`
            );
        }
        assert.deepEqual(
            [...MODIFIED_STANDARD_FIELDS].sort(),
            ['bg', 'border', 'icon', 'link', 'text', 'titleColor']
        );
    });

    test('GridMatrix & MultiColumnBuilderModal save and restore box colors and styles in layout presets', () => {
        assert.ok(
            gridMatrixSource.includes('boxes: CustomLayoutBoxPreset[]') &&
            gridMatrixSource.includes('if (area.bgColor) box.bgColor = area.bgColor;') &&
            gridMatrixSource.includes('if (area.gradient) box.gradient = area.gradient;') &&
            multiSource.includes('gridStateToLayout(this.gridState, name, showCmd)'),
            'gridStateToLayout should persist per-box colors, gradients, and styling into CustomLayout.boxes'
        );
        assert.ok(
            gridMatrixSource.includes('saved?.bgColor') &&
            gridMatrixSource.includes('saved?.borderColor') &&
            gridMatrixSource.includes('saved?.gradient') &&
            gridMatrixSource.includes('saved?.neon') &&
            multiSource.includes('layoutToGridState(layout, this.selectedText)'),
            'layoutToGridState should restore saved per-box colors and styling from CustomLayout.boxes'
        );
    });

    test('Studio modals & CalloutModel preserve collapsible fold state and Smart Diff serialization', () => {
        assert.ok(
            baseModalSource.includes("text: 'Collapsible'") &&
            baseModalSource.includes('normalizeCalloutFold(val)'),
            'BaseScModal should render Collapsible control and normalize fold state'
        );
        assert.ok(
            insertModalSource.includes('parseSingleCalloutMarkdown(detected.text, settings)') &&
            insertModalSource.includes('serializeSingleCalloutMarkdown(this.draft, this.settings') &&
            calloutModelSource.includes('const foldToken = normalizeCalloutFold(draft.fold);') &&
            calloutModelSource.includes('`> [!${draft.type}]${foldToken}${metaStr}${titlePart}`'),
            'InsertCalloutModal should delegate fold & Smart Diff round-trip to CalloutModel'
        );
        assert.ok(
            multiSource.includes('serializeMultiCalloutMarkdown({') &&
            calloutModelSource.includes('draftToCalloutConfig(areaDraft, settings, baseOverride)') &&
            calloutModelSource.includes("`>> [!${area.type || 'note'}]${foldToken}${metaPart}"),
            'MultiColumnBuilderModal & CalloutModel should preserve sub-callout fold markers and pass settings for Smart Diff'
        );
    });
});

describe('ImportSettingsModal validation & Merge/Replace runtime', () => {
    test('loads repo root data.json losslessly and preserves all v1.1.0 schema keys and CustomLayoutBoxPreset fields', () => {
        const parsedRaw = JSON.parse(sampleDataJsonRaw);
        const validation = validateImportPayload(sampleDataJsonRaw);
        assert.equal(validation.ok, true);
        assert.equal(validation.payload.customStyles.length, parsedRaw.customStyles.length);
        assert.equal(validation.payload.inlinePresets.length, parsedRaw.inlinePresets.length);
        assert.equal(validation.payload.customLayouts.length, parsedRaw.customLayouts.length);
        assert.equal(validation.payload.defaultPreset, parsedRaw.defaultPreset);
        assert.equal(validation.payload.continuousIconAnimation, parsedRaw.continuousIconAnimation);
        assert.equal(validation.payload.enableInlineCallouts, parsedRaw.enableInlineCallouts);

        const bento = validation.payload.customLayouts.find(
            l => l.name === 'note-overview' || l.name === 'editorial-bento'
        );
        assert.ok(bento);
        assert.equal(bento.boxes[0].bgColor, '#1e1b4b');
        assert.equal(bento.boxes[0].borderColor, '#818cf8');
        assert.equal(bento.boxes[0].iconColor, '#c084fc');
        assert.equal(bento.boxes[0].linkColor, '#a5b4fc');
        assert.equal(bento.boxes[0].iconName, 'sparkles');
        assert.ok(bento.boxes[0].gradient.includes('linear-gradient'));

        const fresh = structuredClone(DEFAULT_SETTINGS);
        applyImportPayload(fresh, validation.payload, 'replace');
        assert.equal(fresh.customStyles.length, parsedRaw.customStyles.length);
        assert.equal(fresh.inlinePresets.length, parsedRaw.inlinePresets.length);
        assert.equal(fresh.customLayouts.length, parsedRaw.customLayouts.length);
        assert.deepEqual(fresh.standardColors, parsedRaw.standardColors);
    });

    test('rejects malformed JSON and invalid item shapes cleanly', () => {
        const invalidCases = [
            '',
            '{bad json',
            '[]',
            '"hello"',
            '{}',
            JSON.stringify({ customStyles: 'not-an-array' }),
            JSON.stringify({ customStyles: [{ bg: '#111111' }] }),
            JSON.stringify({ inlinePresets: [{ name: '   ' }] }),
            JSON.stringify({ customLayouts: [{ name: 'bad', cols: 0, rows: 2, gridAreas: '"a"' }] }),
            JSON.stringify({ customLayouts: [{ name: 'bad', cols: 2, rows: Infinity, gridAreas: '"a"' }] }),
            JSON.stringify({ customLayouts: [{ name: 'bad', cols: 2, rows: 2, gridAreas: '' }] }),
            JSON.stringify({ customLayouts: [{ name: 'bad', cols: 2, rows: 2, gridAreas: '"a"', boxes: [{ type: 'note' }] }] }),
            JSON.stringify({ customColors: [{ name: 'brand' }] }),
            JSON.stringify({ customColors: [{ name: 'brand', hex: 'not-a-hex' }] }),
            JSON.stringify({ standardColors: { red: 'invalid' } }),
            JSON.stringify({ standardStyles: { note: { bg: 123 } } }),
            JSON.stringify({ defaultPreset: 42 }),
            JSON.stringify({ enableInlineCallouts: 'yes' })
        ];

        for (const raw of invalidCases) {
            const res = validateImportPayload(raw);
            assert.equal(res.ok, false, `Expected rejection for: ${raw}`);
            assert.ok(res.error.length > 0);
        }
    });

    test('applyImportPayload supports Merge (preserve existing + case-insensitive update) vs Replace', () => {
        const base = {
            ...structuredClone(DEFAULT_SETTINGS),
            customStyles: [
                { name: 'existing-one', bg: '#111111', border: '#222222', text: '', link: '', icon: 'star' },
                { name: 'Shared-Name', bg: '#000000', border: '#000000', text: '', link: '', icon: 'info' }
            ],
            customColors: [{ name: 'brand', hex: '#123456' }],
            customLayouts: [
                { name: 'keep-layout', cols: 2, rows: 1, gridAreas: '"area1 area2"' }
            ]
        };

        const incomingValidation = validateImportPayload({
            customStyles: [
                { name: 'shared-name', bg: '#abcdef', border: '#fedcba', text: '#ffffff', link: '', icon: 'zap' },
                { name: 'added-two', bg: '#334455', border: '#667788', text: '', link: '', icon: 'flame' }
            ],
            customColors: [{ name: 'accent', hex: '#ff00aa' }]
        });
        assert.equal(incomingValidation.ok, true);

        const merged = applyImportPayload(structuredClone(base), incomingValidation.payload, 'merge');
        assert.equal(merged.customStyles.length, 3);
        assert.equal(merged.customStyles[0].name, 'existing-one');
        assert.equal(merged.customStyles[1].bg, '#abcdef');
        assert.equal(merged.customStyles[2].name, 'added-two');
        assert.equal(merged.customColors.length, 2);
        // Sections omitted from payload remain intact
        assert.equal(merged.customLayouts.length, 1);
        assert.equal(merged.customLayouts[0].name, 'keep-layout');

        const replaced = applyImportPayload(structuredClone(base), incomingValidation.payload, 'replace');
        assert.equal(replaced.customStyles.length, 2);
        assert.equal(replaced.customStyles.some(s => s.name === 'existing-one'), false);
        assert.equal(replaced.customColors.length, 1);
        assert.equal(replaced.customColors[0].name, 'accent');
        // Unincluded sections in partial payload stay untouched even on replace
        assert.equal(replaced.customLayouts.length, 1);
    });
});

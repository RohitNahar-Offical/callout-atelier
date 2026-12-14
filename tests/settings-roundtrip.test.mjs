/**
 * The style form's save/load round-trip, checked against the source.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '..', 'src', 'settings', 'SettingsTab.ts'), 'utf8');
const baseModalSource = readFileSync(join(here, '..', 'src', 'modals', 'BaseScModal.ts'), 'utf8');
const insertModalSource = readFileSync(join(here, '..', 'src', 'modals', 'InsertCalloutModal.ts'), 'utf8');
const multiSource = readFileSync(join(here, '..', 'src', 'modals', 'MultiColumnBuilderModal.ts'), 'utf8');

describe('style form structure', () => {
    test('StyleEditorModal initializes with full clone of existing style', () => {
        assert.ok(
            source.includes('this.style = existingStyle ? { ...existingStyle } :'),
            'StyleEditorModal should clone existing style object directly'
        );
    });

    test('StyleEditorModal saves style into plugin settings', () => {
        assert.ok(
            source.includes('this.plugin.settings.customStyles'),
            'StyleEditorModal should update customStyles array on save'
        );
    });

    test('MultiColumnBuilderModal saves and restores box colors and styles in layout presets', () => {
        assert.ok(
            multiSource.includes('boxes: CustomLayoutBoxPreset[]') &&
            multiSource.includes('if (area.bgColor) box.bgColor = area.bgColor;') &&
            multiSource.includes('if (area.gradient) box.gradient = area.gradient;'),
            'saveCurrentAsPreset should persist per-box colors, gradients, and styling into CustomLayout.boxes'
        );
        assert.ok(
            multiSource.includes('saved?.bgColor') &&
            multiSource.includes('saved?.borderColor') &&
            multiSource.includes('saved?.gradient') &&
            multiSource.includes('saved?.neon'),
            'applyCustomLayout should restore saved per-box colors and styling from CustomLayout.boxes'
        );
    });

    test('Studio modals preserve collapsible fold state and pass settings for Smart Diff serialization', () => {
        assert.ok(
            baseModalSource.includes("text: 'Collapsible'") &&
            baseModalSource.includes('normalizeCalloutFold(val)'),
            'BaseScModal should render Collapsible control and normalize fold state'
        );
        assert.ok(
            insertModalSource.includes('SINGLE_CALLOUT_HEADER_RE') &&
            insertModalSource.includes('draftToCalloutConfig(this.toDraft(), this.settings)') &&
            insertModalSource.includes('[!${this.calloutType}]${foldToken}'),
            'InsertCalloutModal should parse/serialize fold markers and pass settings for Smart Diff'
        );
        assert.ok(
            multiSource.includes('draftToCalloutConfig(this.areaToDraft(area), this.settings)') &&
            multiSource.includes("[!${area.type || 'note'}]${foldToken}"),
            'MultiColumnBuilderModal should preserve sub-callout fold markers and pass settings for Smart Diff'
        );
    });
});

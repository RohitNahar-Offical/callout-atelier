/**
 * The stylesheet contract between TypeScript and styles.css.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function collectSources(dir, found = []) {
    for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) collectSources(full, found);
        else if (full.endsWith('.ts')) found.push(full);
    }
    return found;
}

const sources = [...collectSources(join(root, 'src')), join(root, 'main.ts')];
const coreSources = sources.filter(f => !f.includes('modals') && !f.includes('settings'));

describe('the styling contract', () => {
    test('no !important outside the stylesheet', () => {
        const offenders = [];
        for (const file of sources) {
            readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
                const trimmed = line.trim();
                if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
                if (line.includes('!important')) offenders.push(`${file.slice(root.length + 1)}:${i + 1}`);
            });
        }
        assert.deepEqual(
            offenders,
            [],
            'every !important belongs in styles.css, under a data-attribute selector'
        );
    });

    test('no static layout styles assigned straight onto core elements in processor', () => {
        const offenders = [];
        for (const file of coreSources) {
            const lines = readFileSync(file, 'utf8').split('\n');
            lines.forEach((line, i) => {
                if (line.trim().startsWith('//') || line.trim().startsWith('*')) return;
                if (/\.style\.[a-zA-Z]+\s*=/.test(line) || /\.style\.setProperty\(/.test(line)) {
                    offenders.push(`${file.slice(root.length + 1)}:${i + 1}`);
                }
            });
        }
        assert.deepEqual(offenders, [], 'use a data attribute plus a CSS custom property instead');
    });

    test('compact mode and live preview fold rules exist in styles.css', () => {
        const css = readFileSync(join(root, 'styles.css'), 'utf8');
        assert.ok(
            css.includes('--callout-padding: 6px 10px;') &&
            css.includes('.sc-live-callout[data-compact="true"]'),
            'styles.css should override Obsidian callout padding variables for compact mode'
        );
        assert.ok(
            css.includes('.sc-live-callout[data-center="true"]>.callout-title>.callout-fold'),
            'styles.css should position .callout-fold cleanly in centered Studio previews'
        );
    });

    test('plugin identity is callout-atelier across manifest and source', () => {
        const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
        assert.equal(manifest.id, 'callout-atelier');
        assert.equal(manifest.name, 'Callout Atelier');
        for (const file of sources) {
            const text = readFileSync(file, 'utf8');
            assert.equal(
                /special-callouts-enhanced|Special Callouts Enhanced/i.test(text),
                false,
                `Found stale Special Callouts Enhanced reference in ${file.slice(root.length + 1)}`
            );
        }
    });

    test('mobile @media (max-width: 600px) collapse rules exist in styles.css', () => {
        const css = readFileSync(join(root, 'styles.css'), 'utf8');
        const mediaStart = css.indexOf('@media (max-width: 600px)');
        assert.ok(mediaStart !== -1, 'styles.css should define @media (max-width: 600px)');
        const mediaBlock = css.slice(mediaStart, mediaStart + 1200);
        assert.ok(
            mediaBlock.includes('.callout[data-callout="multi-callout"]>.callout-content') &&
            mediaBlock.includes('.callout[data-sc-custom-layout]>.callout-content') &&
            mediaBlock.includes('grid-template-columns: 1fr') &&
            mediaBlock.includes('grid-template-areas: none') &&
            mediaBlock.includes('.sc-multi-col-list') &&
            mediaBlock.includes('.sc-grid-item-wrapper') &&
            mediaBlock.includes('.sc-area-child'),
            'mobile media query should collapse multi-callout grids, custom layouts, and multi-column lists to 1fr'
        );
    });

    test('every .sc-* selector in ColorControls, QuickCalloutModal, CalloutEditorSuggest, and SettingsModals exists in styles.css', () => {
        const css = readFileSync(join(root, 'styles.css'), 'utf8');
        const checkedFiles = [
            'src/ui/ColorControls.ts',
            'src/modals/QuickCalloutModal.ts',
            'src/ui/CalloutEditorSuggest.ts',
            'src/modals/SettingsModals.ts'
        ];
        // Structural marker classes that intentionally carry no standalone CSS rules
        const unstyledMarkers = new Set(['sc-grad-tile', 'sc-section-desc']);
        const missing = [];

        for (const rel of checkedFiles) {
            const src = readFileSync(join(root, rel), 'utf8');
            // Match class names (sc-...) while excluding CSS custom properties (--sc-...)
            const matches = [...src.matchAll(/(?:^|[^-a-zA-Z0-9_])(sc-[a-z0-9-]+)/g)].map(m => m[1]);
            for (const cls of new Set(matches)) {
                if (unstyledMarkers.has(cls)) continue;
                if (!css.includes(`.${cls}`)) {
                    missing.push(`${rel}: .${cls}`);
                }
            }
        }

        // Explicitly assert shared SPEC §4.6 feature classes
        for (const requiredClass of [
            '.sc-contrast-bar',
            '.sc-contrast-badge',
            '.sc-contrast-fix-btn',
            '.sc-quick-switcher-row',
            '.sc-quick-switcher-icon',
            '.sc-quick-switcher-info',
            '.sc-quick-switcher-name',
            '.sc-quick-switcher-sub',
            '.sc-quick-switcher-badge',
            '.sc-suggest-row',
            '.sc-suggest-icon',
            '.sc-suggest-name',
            '.sc-suggest-badge',
            '.sc-suggest-swatch',
            '.sc-import-mode-row',
            '.sc-import-error'
        ]) {
            assert.ok(css.includes(requiredClass), `styles.css should define ${requiredClass}`);
        }

        assert.deepEqual(missing, [], `Missing CSS rules in styles.css: ${missing.join(', ')}`);
    });
});

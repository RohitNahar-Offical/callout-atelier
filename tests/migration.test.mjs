import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers.mjs';

const { DEFAULT_SETTINGS } = await loadModule('src/constants.ts');
const {
    LEGACY_INLINE_ALIASES,
    LEGACY_LAYOUT_ALIASES,
    LEGACY_STYLE_ALIASES,
    migrateSettings,
    resolveLegacyAlias
} = await loadModule('src/core/migration.ts');
const { StyleTokenEngine } = await loadModule('src/core/StyleTokenEngine.ts');

describe('migrateSettings non-destructive upgrade', () => {
    it('adds missing PKM starter presets, inline pills, and layouts while preserving existing user data', () => {
        const legacyData = {
            lastVersion: '1.1.0',
            defaultPreset: 'obsidian-glass',
            customStyles: [
                { name: 'obsidian-glass', bg: '#123456', border: '#abcdef', icon: 'star' },
                { name: 'my-personal-note', bg: '#111111', border: '#222222', icon: 'heart' }
            ],
            inlinePresets: [
                { name: 'verified-badge', bg: '#064e3b', border: '#10b981', icon: 'check' }
            ],
            customLayouts: [
                { name: 'editorial-bento', cols: 2, rows: 2, gridAreas: '"area1 area1" "area2 area3"' }
            ]
        };

        const result = migrateSettings(legacyData, '1.1.1');
        assert.equal(result.migrated, true);
        assert.ok(result.addedStyles > 0);
        assert.ok(result.addedInlinePresets > 0);
        assert.ok(result.addedLayouts > 0);

        // User's existing presets and customizations remain untouched
        const oldGlass = result.settings.customStyles.find(s => s.name === 'obsidian-glass');
        assert.ok(oldGlass);
        assert.equal(oldGlass.bg, '#123456');
        assert.ok(result.settings.customStyles.some(s => s.name === 'my-personal-note'));
        assert.equal(result.settings.defaultPreset, 'obsidian-glass');

        // New PKM starters were appended
        assert.ok(result.settings.customStyles.some(s => s.name === 'core-insight'));
        assert.ok(result.settings.inlinePresets.some(p => p.name === 'status-verified'));
        assert.ok(result.settings.customLayouts.some(l => l.name === 'note-overview'));

        // Legacy entries are still preserved
        assert.ok(result.settings.inlinePresets.some(p => p.name === 'verified-badge'));
        assert.ok(result.settings.customLayouts.some(l => l.name === 'editorial-bento'));
    });

    it('skips additive merge when lastVersion already matches manifestVersion', () => {
        const upToDate = {
            lastVersion: '1.1.1',
            customStyles: [{ name: 'only-mine', bg: '#000000', border: '#ffffff' }],
            inlinePresets: [],
            customLayouts: []
        };

        const result = migrateSettings(upToDate, '1.1.1');
        assert.equal(result.migrated, false);
        assert.equal(result.settings.customStyles.length, 1);
        assert.equal(result.settings.inlinePresets.length, 0);
        assert.equal(result.settings.customLayouts.length, 0);
    });
});

describe('legacy preset alias fallback', () => {
    it('resolves legacy block, inline, and layout aliases cleanly', () => {
        assert.equal(resolveLegacyAlias('obsidian-glass', LEGACY_STYLE_ALIASES), 'core-insight');
        assert.equal(resolveLegacyAlias('VERIFIED-BADGE', LEGACY_INLINE_ALIASES), 'status-verified');
        assert.equal(resolveLegacyAlias('editorial-bento', LEGACY_LAYOUT_ALIASES), 'note-overview');
        assert.equal(resolveLegacyAlias('non-existent', LEGACY_STYLE_ALIASES), null);
    });

    it('StyleTokenEngine falls back to redesigned PKM presets when old names are absent', () => {
        const engine = new StyleTokenEngine(DEFAULT_SETTINGS);

        // Block fallback: obsidian-glass -> core-insight
        const block = engine.resolveCalloutConfig('obsidian-glass');
        assert.equal(block.config.bg, '#1e1b4b');
        assert.equal(block.config.border, '#818cf8');
        assert.equal(block.config.icon, 'sparkles');

        // Inline fallback: verified-badge -> status-verified
        const pill = engine.resolveInlineCallout('verified-badge');
        assert.equal(pill.icon, 'check-circle-2');
        assert.equal(pill.cssProps['--sc-inline-border'], '#10b981');
    });

    it('StyleTokenEngine prefers user-defined legacy preset over alias fallback', () => {
        const customSettings = {
            ...DEFAULT_SETTINGS,
            customStyles: [
                ...DEFAULT_SETTINGS.customStyles,
                { name: 'obsidian-glass', bg: '#ff0000', border: '#00ff00', icon: 'heart' }
            ]
        };
        const engine = new StyleTokenEngine(customSettings);
        const block = engine.resolveCalloutConfig('obsidian-glass');
        assert.equal(block.config.bg, '#ff0000');
        assert.equal(block.config.border, '#00ff00');
        assert.equal(block.config.icon, 'heart');
    });
});

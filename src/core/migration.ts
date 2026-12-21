/**
 * Non-destructive settings migration and legacy preset alias resolution.
 *
 * Ensures existing users upgrading to the PKM-focused preset catalog:
 * 1. Keep every existing preset, layout, color, and custom tweak intact.
 * 2. Automatically receive newly introduced starter block presets, inline pills,
 *    and dashboard layouts (additive merge — never overwrites or deletes).
 * 3. Keep old Markdown notes rendering via legacy fallback aliases if an older
 *    preset name no longer exists (e.g. after a Reset to Defaults).
 */

import {
    DEFAULT_SETTINGS,
    buildStarterCalloutStyles,
    buildStarterCustomLayouts,
    buildStarterInlinePresets
} from '../constants';
import { SpecialCalloutsSettings } from '../types';

/**
 * Legacy block preset name -> redesigned PKM block preset name.
 */
export const LEGACY_STYLE_ALIASES: Readonly<Record<string, string>> = {
    'obsidian-glass': 'core-insight',
    'nordic-slate': 'key-concept',
    'swiss-editorial': 'literature-note',
    'sage-botanical': 'synthesis-hub',
    'amber-warmth': 'open-question',
    'cobalt-blueprint': 'action-plan',
    'cyan-telemetry': 'decision-log',
    'rose-quartz': 'reflection-box'
};

/**
 * Legacy inline pill name -> redesigned PKM inline pill name.
 */
export const LEGACY_INLINE_ALIASES: Readonly<Record<string, string>> = {
    'verified-badge': 'status-verified',
    'cyber-alert': 'critical-risk',
    'glass-chip': 'insight-pill',
    'draft-note': 'fleeting-note',
    'editorial-tag': 'evergreen-ref',
    'hot-fix': 'priority-now',
    'aurora-pill': 'moc-link',
    'blueprint-ref': 'concept-axiom'
};

/**
 * Legacy multi-callout layout name -> redesigned PKM dashboard layout name.
 */
export const LEGACY_LAYOUT_ALIASES: Readonly<Record<string, string>> = {
    'editorial-bento': 'note-overview',
    'studio-workspace': 'research-canvas',
    'telemetry-trio': 'sprint-snapshot',
    'minimal-quad': 'weekly-review'
};

/**
 * Resolves a legacy preset name to its redesigned PKM counterpart (lowercased),
 * or returns null when no alias exists.
 */
export function resolveLegacyAlias(
    name: string | null | undefined,
    aliasMap: Readonly<Record<string, string>>
): string | null {
    if (!name) return null;
    const key = name.trim().toLowerCase();
    return aliasMap[key] || null;
}

export interface MigrationResult {
    settings: SpecialCalloutsSettings;
    migrated: boolean;
    addedStyles: number;
    addedInlinePresets: number;
    addedLayouts: number;
}

/**
 * Merges missing starter items into a user's saved array without modifying or
 * removing any existing item (case-insensitive match by `.name`).
 */
function mergeMissingByName<T extends { name: string }>(
    existing: T[],
    starters: T[]
): { merged: T[]; added: number } {
    const merged = existing.slice();
    const seen = new Set(existing.map(item => item.name.toLowerCase()));
    let added = 0;

    for (const starter of starters) {
        const key = starter.name.toLowerCase();
        if (!seen.has(key)) {
            merged.push(starter);
            seen.add(key);
            added++;
        }
    }

    return { merged, added };
}

/**
 * Safely hydrates and migrates saved plugin data.
 * Pure & Obsidian-free so it can be unit-tested directly with node:test.
 */
export function migrateSettings(
    saved: Partial<SpecialCalloutsSettings> | null | undefined,
    manifestVersion: string
): MigrationResult {
    const raw: Partial<SpecialCalloutsSettings> = saved || {};
    const settings: SpecialCalloutsSettings = Object.assign({}, DEFAULT_SETTINGS, raw);

    const hasSavedStyles = Array.isArray(raw.customStyles);
    const hasSavedInline = Array.isArray(raw.inlinePresets);
    const hasSavedLayouts = Array.isArray(raw.customLayouts);

    settings.customStyles = Array.isArray(raw.customStyles) ? raw.customStyles.slice() : buildStarterCalloutStyles();
    settings.inlinePresets = Array.isArray(raw.inlinePresets) ? raw.inlinePresets.slice() : buildStarterInlinePresets();
    settings.customColors = Array.isArray(raw.customColors) ? raw.customColors.slice() : [];
    settings.customLayouts = Array.isArray(raw.customLayouts) ? raw.customLayouts.slice() : buildStarterCustomLayouts();
    settings.standardStyles = Object.assign({}, DEFAULT_SETTINGS.standardStyles, raw.standardStyles);
    settings.standardColors = Object.assign({}, DEFAULT_SETTINGS.standardColors, raw.standardColors);

    if (typeof raw.defaultPreset !== 'string') {
        settings.defaultPreset = DEFAULT_SETTINGS.defaultPreset;
    }

    let addedStyles = 0;
    let addedInlinePresets = 0;
    let addedLayouts = 0;

    const isVersionUpgrade = raw.lastVersion !== manifestVersion;
    if (isVersionUpgrade) {
        if (hasSavedStyles) {
            const res = mergeMissingByName(settings.customStyles, buildStarterCalloutStyles());
            settings.customStyles = res.merged;
            addedStyles = res.added;
        }
        if (hasSavedInline) {
            const res = mergeMissingByName(settings.inlinePresets, buildStarterInlinePresets());
            settings.inlinePresets = res.merged;
            addedInlinePresets = res.added;
        }
        if (hasSavedLayouts) {
            const res = mergeMissingByName(settings.customLayouts, buildStarterCustomLayouts());
            settings.customLayouts = res.merged;
            addedLayouts = res.added;
        }
    }

    return {
        settings,
        migrated: addedStyles > 0 || addedInlinePresets > 0 || addedLayouts > 0,
        addedStyles,
        addedInlinePresets,
        addedLayouts
    };
}

/**
 * Pure CustomLayout & Box Preset lookup and adapter utilities (zero Obsidian imports).
 * Single Source of Truth shared by StyleTokenEngine, CalloutModel, and CalloutProcessor.
 * Note: This is runtime lookup logic only — it does NOT modify settings migration code.
 */

import { DEFAULT_SETTINGS } from '../constants';
import { CalloutStyle, CustomLayout, CustomLayoutBoxPreset, SpecialCalloutsSettings } from '../types';
import { parseGridAreasBounds } from './GridMatrix';
import { LEGACY_LAYOUT_ALIASES, resolveLegacyAlias } from './migration';

export interface ParsedLayoutBoxRef {
    layoutName: string;
    boxId: string;
}

/**
 * Returns the deduplicated list of all recognizable layout names
 * (saved user layouts, built-in defaults, and legacy read-only aliases).
 */
export function getAllCustomLayoutNames(settings?: SpecialCalloutsSettings): string[] {
    const savedNames = (settings?.customLayouts || []).map(l => l.name);
    const defaultNames = (DEFAULT_SETTINGS.customLayouts || []).map(l => l.name);
    const legacyNames = Object.keys(LEGACY_LAYOUT_ALIASES);
    return Array.from(new Set([...savedNames, ...defaultNames, ...legacyNames]));
}

/**
 * Finds a CustomLayout by name (case-insensitive), checking:
 *   1. User-saved `settings.customLayouts`
 *   2. Built-in `DEFAULT_SETTINGS.customLayouts`
 *   3. Read-only legacy layout name aliases (e.g. `editorial-bento` -> `note-overview`)
 */
export function findCustomLayout(
    name: string | null | undefined,
    settings?: SpecialCalloutsSettings,
    opts?: { includeDefaults?: boolean; includeLegacyAliases?: boolean }
): CustomLayout | undefined {
    const raw = (name || '').trim().toLowerCase();
    if (!raw) return undefined;

    const includeDefaults = opts?.includeDefaults !== false;
    const includeLegacy = opts?.includeLegacyAliases !== false;

    const search = (target: string): CustomLayout | undefined => {
        const saved = (settings?.customLayouts || []).find(l => l.name.toLowerCase() === target);
        if (saved) return saved;
        if (includeDefaults) {
            return (DEFAULT_SETTINGS.customLayouts || []).find(l => l.name.toLowerCase() === target);
        }
        return undefined;
    };

    const direct = search(raw);
    if (direct) return direct;

    if (includeLegacy) {
        const legacyTarget = resolveLegacyAlias(raw, LEGACY_LAYOUT_ALIASES);
        if (legacyTarget) return search(legacyTarget);
    }
    return undefined;
}

/**
 * Parses a `"<layoutName>:<boxId>"` or `"<layoutName>.<boxId>"` reference using `lastIndexOf`
 * so layout names containing the separator still parse cleanly.
 */
export function parseLayoutBoxRef(
    ref: string | null | undefined,
    separator: ':' | '.' = ':'
): ParsedLayoutBoxRef | null {
    const trimmed = (ref || '').trim();
    if (!trimmed) return null;
    const sepIdx = trimmed.lastIndexOf(separator);
    if (sepIdx <= 0 || sepIdx >= trimmed.length - 1) return null;
    const layoutName = trimmed.slice(0, sepIdx).trim();
    const boxId = trimmed.slice(sepIdx + 1).trim();
    if (!layoutName || !boxId) return null;
    return { layoutName, boxId };
}

/**
 * Resolves a box preset inside a CustomLayout by explicit `boxId`, falling back to
 * grid-area bounds mapping and positional index for implicit `area<N>` references.
 */
export function findLayoutBox(
    layout: CustomLayout | undefined,
    boxIdOrAreaId: string | null | undefined,
    opts?: { allowPositionalFallback?: boolean }
): CustomLayoutBoxPreset | undefined {
    if (!layout?.boxes || layout.boxes.length === 0) return undefined;
    const key = (boxIdOrAreaId || '').trim().toLowerCase();
    if (!key) return undefined;

    const exact = layout.boxes.find(b => b.id && b.id.toLowerCase() === key);
    if (exact) return exact;

    if (opts?.allowPositionalFallback !== false) {
        const areaMatch = /^area(\d+)$/.exec(key);
        if (areaMatch) {
            const idx = Number(areaMatch[1]) - 1;
            if (idx >= 0) {
                const bounds = parseGridAreasBounds(layout.gridAreas);
                const boundId = bounds[idx]?.id?.toLowerCase();
                if (boundId) {
                    const byBound = layout.boxes.find(b => b.id && b.id.toLowerCase() === boundId);
                    if (byBound) return byBound;
                }
                if (idx < layout.boxes.length) {
                    return layout.boxes[idx];
                }
            }
        }
    }

    return undefined;
}

/**
 * Resolves a layout box preset from a string reference (e.g. `"note-overview:area1"` or `"note-overview.area1"`).
 */
export function resolveLayoutBoxPreset(
    ref: string | null | undefined,
    settings?: SpecialCalloutsSettings,
    separator: ':' | '.' = ':'
): { layout: CustomLayout; box: CustomLayoutBoxPreset } | null {
    const parsed = parseLayoutBoxRef(ref, separator);
    if (!parsed) return null;
    const layout = findCustomLayout(parsed.layoutName, settings);
    if (!layout) return null;
    const box = findLayoutBox(layout, parsed.boxId);
    if (!box) return null;
    return { layout, box };
}

/**
 * Adapter: converts a `CustomLayoutBoxPreset` into a `CalloutStyle` so it reuses
 * `mergeCalloutStyleIntoConfig()` and `draftToCalloutConfig()` with zero duplication.
 */
export function calloutStyleFromBoxPreset(box: CustomLayoutBoxPreset): CalloutStyle {
    return {
        name: box.type || 'note',
        bg: box.bgColor || '',
        border: box.borderColor || '',
        text: box.textColor || '',
        link: box.linkColor || '',
        titleColor: box.titleColor || '',
        icon: box.iconName || '',
        iconColor: box.iconColor || '',
        font: box.font || '',
        fontSize: box.fontSize,
        borderWidth: box.borderWidth || '',
        borderStyle: box.borderStyle || '',
        borderRadius: box.borderRadius || '',
        neon: box.neon || '',
        gradient: box.gradient || '',
        compact: Boolean(box.compact),
        center: Boolean(box.center),
        titleCenter: Boolean(box.titleCenter),
        noIcon: Boolean(box.noIcon)
    };
}

/**
 * Pure Callout Draft, Smart Diff, and Markdown Parse/Serialize Model (zero Obsidian imports).
 * Single Source of Truth shared by StyleTokenEngine, Studio Modals, Quick Switcher, and unit tests.
 */

import { DEFAULT_STANDARD_STYLES, resolveCalloutType } from '../constants';
import { extractMetadata, parseGridLayout, parseMetadata, serializeMetadata } from '../parser';
import {
    CalloutConfig,
    CalloutDraft,
    CalloutStyle,
    CustomLayout,
    CustomLayoutBoxPreset,
    SpecialCalloutsSettings
} from '../types';
import {
    SINGLE_CALLOUT_HEADER_RE,
    SUB_CALLOUT_HEADER_RE,
    isCssGradient,
    normalizeCalloutFold,
    resolveColor,
    stripMultiCalloutContentLine
} from '../utils';
import {
    GridAreaBlock,
    areaToDraft,
    doesGridMatchLayout,
    parseGridAreasBounds
} from './GridMatrix';
import {
    calloutStyleFromBoxPreset,
    findCustomLayout,
    findLayoutBox,
    getAllCustomLayoutNames,
    resolveLayoutBoxPreset
} from './layoutLookup';

export type { CalloutDraft };

function capitalizeType(raw: string): string {
    if (!raw) return 'Note';
    return raw
        .split(/[-_\s]+/)
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
}

/**
 * Returns the default Lucide icon ID for a canonical or aliased Obsidian callout type.
 */
export function getDefaultIconForType(type: string): string {
    const canonical = resolveCalloutType(type || 'note');
    return DEFAULT_STANDARD_STYLES[canonical]?.icon || 'pencil';
}

/**
 * Creates a clean `CalloutDraft` with optional field overrides.
 */
export function createDefaultDraft(overrides?: Partial<CalloutDraft>): CalloutDraft {
    return {
        type: 'note',
        title: 'Note',
        content: '',
        bgColor: '#448aff',
        borderColor: '#448aff',
        titleColor: '',
        iconColor: '',
        textColor: '',
        linkColor: '',
        neon: '',
        gradient: '',
        iconName: 'pencil',
        font: '',
        fontSize: 3,
        borderWidth: '1px',
        borderStyle: 'solid',
        borderRadius: '8px',
        colCount: null,
        compact: false,
        center: false,
        titleCenter: false,
        noIcon: false,
        fold: '',
        ...overrides
    };
}

/**
 * Maps a `CalloutStyle` (or partial style) into a `CalloutDraft`.
 */
export function draftFromStyle(
    style: Partial<CalloutStyle>,
    overrides?: Partial<CalloutDraft>
): CalloutDraft {
    const type = style.name || overrides?.type || 'note';
    return createDefaultDraft({
        type,
        title: overrides?.title ?? capitalizeType(type),
        bgColor: style.bg ?? '#448aff',
        borderColor: style.border ?? style.bg ?? '#448aff',
        titleColor: style.titleColor || '',
        iconColor: style.iconColor || '',
        textColor: style.text || '',
        linkColor: style.link || '',
        neon: style.neon || '',
        gradient: style.gradient || '',
        iconName: style.icon || getDefaultIconForType(type),
        font: style.font || '',
        fontSize: style.fontSize ?? 3,
        borderWidth: style.borderWidth || (style.boldBorder ? '4px' : '1px'),
        borderStyle: style.borderStyle || 'solid',
        borderRadius: style.borderRadius || '8px',
        compact: Boolean(style.compact),
        center: Boolean(style.center),
        titleCenter: Boolean(style.titleCenter),
        noIcon: Boolean(style.noIcon),
        ...overrides
    });
}

/**
 * Converts a `CalloutDraft` into a persistable `CalloutStyle` preset.
 */
export function styleFromDraft(
    draft: CalloutDraft,
    name: string,
    showInCommandPalette = false
): CalloutStyle {
    return {
        name,
        bg: draft.bgColor,
        border: draft.borderColor,
        text: draft.textColor || '',
        link: draft.linkColor || '',
        titleColor: draft.titleColor || '',
        iconColor: draft.iconColor || '',
        icon: draft.iconName || 'pencil',
        font: draft.font || '',
        fontSize: draft.fontSize,
        borderWidth: draft.borderWidth,
        borderStyle: draft.borderStyle,
        borderRadius: draft.borderRadius,
        neon: draft.neon || '',
        gradient: draft.gradient || '',
        compact: Boolean(draft.compact),
        center: Boolean(draft.center),
        titleCenter: Boolean(draft.titleCenter),
        noIcon: Boolean(draft.noIcon),
        showInCommandPalette
    };
}

/**
 * Maps a `CalloutDraft` into a partial `CalloutStyle` for live preview rendering.
 */
export function draftToCalloutStyle(draft: CalloutDraft): Partial<CalloutStyle> {
    return {
        bg: draft.bgColor,
        border: draft.borderColor,
        text: draft.textColor,
        link: draft.linkColor,
        titleColor: draft.titleColor,
        iconColor: draft.iconColor,
        icon: draft.iconName || getDefaultIconForType(draft.type),
        font: draft.font,
        fontSize: draft.fontSize,
        borderWidth: draft.borderWidth,
        borderStyle: draft.borderStyle,
        borderRadius: draft.borderRadius,
        neon: draft.neon,
        gradient: draft.gradient,
        compact: draft.compact,
        center: draft.center,
        titleCenter: draft.titleCenter,
        noIcon: draft.noIcon
    };
}

/**
 * Computes Smart Diff overrides between a `CalloutDraft` and a base style preset.
 */
function diffDraftAgainstStyleBase(
    draft: CalloutDraft,
    base: Partial<CalloutStyle>,
    baseCol?: number | null
): Partial<CalloutConfig> {
    const norm = (val?: string | null) => (val || '').trim().toLowerCase();
    const normPx = (val?: string | null) => {
        const s = (val || '').trim().toLowerCase();
        return /^\d+$/.test(s) ? `${s}px` : s;
    };

    const baseWidth = normPx(base.borderWidth || '1px');
    const baseStyle = norm(base.borderStyle || 'solid');
    const baseRadius = normPx(base.borderRadius || '8px');
    const baseFontSize = base.fontSize ?? 3;
    const baseIcon = base.icon || getDefaultIconForType(draft.type);
    const clearingInheritedGradient =
        Boolean((base.gradient || '').trim()) && !(draft.gradient || '').trim();
    const effCol = (draft.colCount ?? null) !== (baseCol ?? null) ? (draft.colCount ?? null) : null;

    return {
        bg: clearingInheritedGradient
            ? (draft.bgColor || base.bg || '')
            : (norm(draft.bgColor) !== norm(base.bg) ? draft.bgColor : ''),
        border: norm(draft.borderColor) !== norm(base.border) ? draft.borderColor : '',
        text: norm(draft.textColor) !== norm(base.text) ? draft.textColor : '',
        link: norm(draft.linkColor) !== norm(base.link) ? draft.linkColor : '',
        titleColor: norm(draft.titleColor) !== norm(base.titleColor) ? draft.titleColor : '',
        iconColor: norm(draft.iconColor) !== norm(base.iconColor) ? draft.iconColor : '',
        icon: norm(draft.iconName) !== norm(baseIcon) ? draft.iconName : '',
        font: norm(draft.font) !== norm(base.font) ? draft.font : '',
        fontSize: (draft.fontSize ?? 3) !== baseFontSize ? draft.fontSize : null,
        borderWidth: normPx(draft.borderWidth || '1px') !== baseWidth ? draft.borderWidth : '',
        borderStyle: norm(draft.borderStyle || 'solid') !== baseStyle ? draft.borderStyle : '',
        radius: normPx(draft.borderRadius || '8px') !== baseRadius ? draft.borderRadius : '',
        neon: norm(draft.neon) !== norm(base.neon) ? draft.neon : '',
        gradient: (draft.gradient || '').trim() !== (base.gradient || '').trim() ? draft.gradient : '',
        col: effCol,
        compact: Boolean(draft.compact) && !base.compact,
        center: Boolean(draft.center) && !base.center,
        titleCenter: Boolean(draft.titleCenter) && !base.titleCenter,
        noIcon: Boolean(draft.noIcon) && !base.noIcon
    };
}

/**
 * Maps a `CalloutDraft` into a minimal `CalloutConfig` using Smart Diff against
 * an optional explicit base style (e.g. layout box preset), matching custom preset,
 * or standard callout defaults (emitting only overrides).
 */
export function draftToCalloutConfig(
    draft: CalloutDraft,
    settings?: SpecialCalloutsSettings,
    baseStyleOverride?: Partial<CalloutStyle> & { col?: number | null }
): Partial<CalloutConfig> {
    if (baseStyleOverride) {
        return diffDraftAgainstStyleBase(draft, baseStyleOverride, baseStyleOverride.col);
    }

    const typeLower = (draft.type || '').trim().toLowerCase();
    const customBase =
        settings?.customStyles?.find(s => s.name.toLowerCase() === typeLower) ||
        settings?.inlinePresets?.find(s => s.name.toLowerCase() === typeLower);
    const stdKey = resolveCalloutType(typeLower);
    const stdBase = !customBase
        ? (settings?.standardStyles?.[stdKey] || DEFAULT_STANDARD_STYLES[stdKey])
        : undefined;

    const norm = (val?: string | null) => (val || '').trim().toLowerCase();

    if (customBase) {
        return diffDraftAgainstStyleBase(draft, customBase, null);
    }

    if (stdBase) {
        return {
            bg: norm(draft.bgColor) !== norm(stdBase.bg) ? draft.bgColor : '',
            border: norm(draft.borderColor) !== norm(stdBase.border || stdBase.bg) ? draft.borderColor : '',
            text: norm(draft.textColor) !== norm(stdBase.text) ? draft.textColor : '',
            link: norm(draft.linkColor) !== norm(stdBase.link) ? draft.linkColor : '',
            titleColor: norm(draft.titleColor) !== norm(stdBase.titleColor) ? draft.titleColor : '',
            iconColor: draft.iconColor,
            icon: norm(draft.iconName) !== norm(stdBase.icon) ? draft.iconName : '',
            font: draft.font,
            fontSize: draft.fontSize !== 3 ? draft.fontSize : null,
            borderWidth: draft.borderWidth !== '1px' ? draft.borderWidth : '',
            borderStyle: draft.borderStyle !== 'solid' ? draft.borderStyle : '',
            radius: draft.borderRadius !== '8px' ? draft.borderRadius : '',
            neon: draft.neon,
            gradient: draft.gradient,
            col: draft.colCount ?? null,
            compact: draft.compact,
            center: draft.center,
            titleCenter: draft.titleCenter,
            noIcon: draft.noIcon
        };
    }

    return {
        bg: draft.bgColor,
        border: draft.borderColor,
        text: draft.textColor,
        link: draft.linkColor,
        titleColor: draft.titleColor,
        iconColor: draft.iconColor,
        icon: draft.iconName,
        font: draft.font,
        fontSize: draft.fontSize !== 3 ? draft.fontSize : null,
        borderWidth: draft.borderWidth !== '1px' ? draft.borderWidth : '',
        borderStyle: draft.borderStyle !== 'solid' ? draft.borderStyle : '',
        radius: draft.borderRadius !== '8px' ? draft.borderRadius : '',
        neon: draft.neon,
        gradient: draft.gradient,
        col: draft.colCount ?? null,
        compact: draft.compact,
        center: draft.center,
        titleCenter: draft.titleCenter,
        noIcon: draft.noIcon
    };
}

/**
 * Serializes Smart Diff metadata tokens for a `CalloutDraft`.
 */
export function computeSmartDiffMetadata(
    draft: CalloutDraft,
    settings?: SpecialCalloutsSettings
): string {
    return serializeMetadata(draftToCalloutConfig(draft, settings));
}

/**
 * Applies a custom style preset or standard callout defaults onto a `CalloutDraft`.
 */
export function applyPresetToDraft(
    draft: CalloutDraft,
    typeOrCustom: string,
    settings: SpecialCalloutsSettings,
    opts?: { updateTitle?: boolean }
): CalloutDraft {
    const isExplicitCustom = typeOrCustom.startsWith('custom:');
    const rawName = isExplicitCustom ? typeOrCustom.slice(7) : typeOrCustom;
    const lowerName = rawName.toLowerCase();
    const prevType = draft.type;

    const custom = isExplicitCustom
        ? (settings.customStyles?.find(s => s.name === rawName) || settings.inlinePresets?.find(s => s.name === rawName))
        : (settings.customStyles?.find(s => s.name.toLowerCase() === lowerName) || settings.inlinePresets?.find(s => s.name.toLowerCase() === lowerName));

    if (custom) {
        draft.type = custom.name;
        if (opts?.updateTitle && (!draft.title || draft.title.toLowerCase() === 'note' || draft.title.toLowerCase() === prevType.toLowerCase())) {
            draft.title = custom.name;
        }
        draft.bgColor = custom.bg || '#448aff';
        draft.borderColor = custom.border || custom.bg || '#448aff';
        draft.textColor = custom.text || '';
        draft.linkColor = custom.link || '';
        draft.titleColor = custom.titleColor || '';
        draft.iconColor = custom.iconColor || '';
        draft.iconName = custom.icon || 'pencil';
        draft.font = custom.font || '';
        draft.fontSize = custom.fontSize ?? 3;
        draft.borderWidth = custom.borderWidth || '1px';
        draft.borderStyle = custom.borderStyle || 'solid';
        draft.borderRadius = custom.borderRadius || '8px';
        draft.neon = custom.neon || '';
        draft.gradient = custom.gradient || '';
        draft.compact = Boolean(custom.compact);
        draft.center = Boolean(custom.center);
        draft.titleCenter = Boolean(custom.titleCenter);
        draft.noIcon = Boolean(custom.noIcon);
        return draft;
    }

    draft.type = rawName;
    draft.gradient = '';
    if (opts?.updateTitle && (!draft.title || draft.title.toLowerCase() === prevType.toLowerCase())) {
        draft.title = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    }

    const canonical = resolveCalloutType(lowerName);
    const std = settings.standardStyles?.[canonical] || DEFAULT_STANDARD_STYLES[canonical];
    if (std) {
        draft.bgColor = std.bg || '#448aff';
        draft.borderColor = std.border || std.bg || '#448aff';
        draft.iconName = std.icon || getDefaultIconForType(rawName);
        if (!isExplicitCustom && !opts?.updateTitle) {
            draft.titleColor = std.titleColor || '';
            draft.textColor = std.text || '';
            draft.linkColor = std.link || '';
            draft.iconColor = std.iconColor || '';
            draft.neon = '';
            draft.compact = false;
            draft.center = false;
            draft.titleCenter = false;
            draft.noIcon = false;
        }
    } else {
        draft.iconName = getDefaultIconForType(rawName);
    }
    return draft;
}

/**
 * Builds an initial `CalloutDraft` using `settings.defaultPreset` (or `settings.defaultInlinePreset`
 * when `opts.inline` is true), falling back to classic `note`.
 */
export function createInitialDraftFromDefaultPreset(
    settings: SpecialCalloutsSettings,
    selectedText = '',
    opts?: { inline?: boolean }
): CalloutDraft {
    const content = selectedText || 'Callout content goes here...';
    const isInline = Boolean(opts?.inline);
    const fallbackKey = isInline ? 'status-verified' : 'core-insight';
    const presetKey = ((isInline ? settings.defaultInlinePreset : settings.defaultPreset) ?? fallbackKey).trim().toLowerCase();
    const inlinePreset = isInline && presetKey
        ? (settings.inlinePresets || []).find(s => s.name.toLowerCase() === presetKey)
        : undefined;
    const customPreset = !inlinePreset && presetKey
        ? (settings.customStyles || []).find(s => s.name.toLowerCase() === presetKey)
        : undefined;
    const canonical = presetKey ? resolveCalloutType(presetKey) : '';
    const stdPreset = !inlinePreset && !customPreset && canonical
        ? (settings.standardStyles?.[canonical] || DEFAULT_STANDARD_STYLES[canonical])
        : undefined;
    const preset = inlinePreset || customPreset || stdPreset;

    if (preset) {
        const rawName = inlinePreset ? inlinePreset.name : (customPreset ? customPreset.name : presetKey);
        return draftFromStyle(preset, {
            type: rawName,
            title: isInline ? (selectedText || capitalizeType(rawName)) : capitalizeType(rawName),
            content,
            bgColor: preset.bg || '',
            borderColor: preset.border || ''
        });
    }

    return createDefaultDraft({
        type: 'note',
        title: isInline ? (selectedText || 'Label') : 'Note',
        content
    });
}

/**
 * Merges a `CalloutStyle` layer onto a mutable `CalloutConfig`, resolving named palette/custom colors.
 */
export function mergeCalloutStyleIntoConfig(
    target: CalloutConfig,
    style: CalloutStyle,
    standardColors: Record<string, string>,
    customColors: Array<{ name: string; hex: string }>
): void {
    const resolveVal = (val?: string): string =>
        val ? resolveColor(val, standardColors, customColors) : '';

    const bgIsGradient = Boolean(style.bg && isCssGradient(style.bg));
    if (bgIsGradient) {
        target.gradient = style.bg;
    } else {
        if (style.gradient) {
            target.gradient = style.gradient;
        } else if (style.bg) {
            target.bg = resolveVal(style.bg);
            target.gradient = '';
        }
        if (style.bg && style.gradient) {
            target.bg = resolveVal(style.bg);
        }
    }

    if (style.text) target.text = resolveVal(style.text);
    if (style.link) target.link = resolveVal(style.link);
    if (style.titleColor) target.titleColor = resolveVal(style.titleColor);
    if (style.iconColor) target.iconColor = resolveVal(style.iconColor);
    if (style.border) target.border = resolveVal(style.border);

    const bw = style.borderWidth || (style.boldBorder ? '4px' : '');
    if (bw) target.borderWidth = bw;
    if (style.borderStyle) target.borderStyle = style.borderStyle;
    if (style.borderRadius) target.radius = style.borderRadius;
    if (style.neon) target.neon = resolveVal(style.neon);
    if (style.font) target.font = style.font;
    if (style.fontSize !== undefined && style.fontSize !== null) target.fontSize = style.fontSize;
    if (style.icon) target.icon = style.icon;
    if (style.noIcon) target.noIcon = true;
    if (style.compact) target.compact = true;
    if (style.center) target.center = true;
    if (style.titleCenter) target.titleCenter = true;
}

/**
 * Applies metadata parameter overrides on top of a `CalloutDraft`.
 */
export function applyMetadataToDraft(
    draft: CalloutDraft,
    metaStr: string,
    settings?: SpecialCalloutsSettings
): CalloutDraft {
    if (!metaStr.trim()) return draft;
    const layoutNames = getAllCustomLayoutNames(settings);
    const parsed = parseMetadata(
        metaStr,
        settings?.standardColors || {},
        settings?.customColors || [],
        layoutNames
    );
    const cfg = parsed.config;

    if (cfg.bg && !cfg.gradient) {
        draft.bgColor = cfg.bg;
        draft.gradient = '';
    } else if (cfg.bg) {
        draft.bgColor = cfg.bg;
    }
    if (cfg.gradient) draft.gradient = cfg.gradient;
    if (cfg.border) draft.borderColor = cfg.border;
    if (cfg.text) draft.textColor = cfg.text;
    if (cfg.link) draft.linkColor = cfg.link;
    if (cfg.titleColor) draft.titleColor = cfg.titleColor;
    if (cfg.iconColor) draft.iconColor = cfg.iconColor;
    if (cfg.icon) draft.iconName = cfg.icon;
    if (cfg.font) draft.font = cfg.font;
    if (cfg.fontSize) draft.fontSize = cfg.fontSize;
    if (cfg.borderWidth) draft.borderWidth = cfg.borderWidth;
    if (cfg.borderStyle) draft.borderStyle = cfg.borderStyle;
    if (cfg.radius) draft.borderRadius = cfg.radius;
    if (cfg.neon) draft.neon = cfg.neon;
    if (cfg.col !== null && cfg.col !== undefined) draft.colCount = cfg.col;
    if (cfg.compact) draft.compact = true;
    if (cfg.center) draft.center = true;
    if (cfg.titleCenter) draft.titleCenter = true;
    if (cfg.noIcon) draft.noIcon = true;

    return draft;
}

/**
 * Parses a single Obsidian callout block (`> [!type]+/- (meta) Title\n> body`) into a `CalloutDraft`.
 */
export function parseSingleCalloutMarkdown(
    markdown: string,
    settings?: SpecialCalloutsSettings
): CalloutDraft | null {
    const lines = markdown.split('\n');
    if (lines.length === 0) return null;

    const headMatch = lines[0].match(SINGLE_CALLOUT_HEADER_RE);
    if (!headMatch) return null;

    const rawType = headMatch[1].trim();
    if (rawType.toLowerCase() === 'multi-callout') {
        return null;
    }

    const pipeMeta = headMatch[2] ? headMatch[2].trim() : '';
    const fold = normalizeCalloutFold(headMatch[3]);
    let rawTitle = headMatch[4] ? headMatch[4].trim() : '';

    const layoutNames = getAllCustomLayoutNames(settings);
    let metaStr = pipeMeta;
    const extracted = extractMetadata(rawTitle, layoutNames);
    if (extracted) {
        metaStr = metaStr ? `${metaStr}, ${extracted.content}` : extracted.content;
        rawTitle = extracted.title;
    }

    const title = rawTitle || (rawType.charAt(0).toUpperCase() + rawType.slice(1));
    const content = lines.slice(1).map(l => l.replace(/^\s*>\s?/, '')).join('\n');

    const draft = createDefaultDraft({
        type: rawType,
        title,
        content,
        fold
    });

    const lower = rawType.toLowerCase();
    const canonical = resolveCalloutType(lower);
    const std = settings?.standardStyles?.[canonical] || DEFAULT_STANDARD_STYLES[canonical];
    if (std) {
        draft.bgColor = std.bg;
        draft.borderColor = std.border;
        draft.iconName = std.icon;
    }

    const custom =
        settings?.customStyles?.find(s => s.name.toLowerCase() === lower) ||
        settings?.inlinePresets?.find(s => s.name.toLowerCase() === lower);
    if (custom) {
        Object.assign(draft, draftFromStyle(custom, { type: rawType, title, content, fold }));
    }

    applyMetadataToDraft(draft, metaStr, settings);
    return draft;
}

/**
 * Serializes a `CalloutDraft` into single block callout or inline pill Markdown using Smart Diff.
 */
export function serializeSingleCalloutMarkdown(
    draft: CalloutDraft,
    settings?: SpecialCalloutsSettings,
    opts?: { inline?: boolean }
): string {
    const serialized = computeSmartDiffMetadata(draft, settings);
    const metaStr = serialized ? ` (${serialized})` : '';

    if (opts?.inline) {
        return `[!${draft.type}${metaStr}: ${draft.title || 'Label'}]`;
    }

    const foldToken = normalizeCalloutFold(draft.fold);
    const titlePart = draft.title ? ` ${draft.title}` : '';
    const header = `> [!${draft.type}]${foldToken}${metaStr}${titlePart}`;
    const body = (draft.content || '')
        .split('\n')
        .map(l => `> ${l}`)
        .join('\n');

    return `${header}\n${body}`;
}

export interface ParsedMultiCalloutResult {
    layoutName: string | null;
    cols: number;
    rows: number;
    matrix: string[][];
    areas: GridAreaBlock[];
    selectedAreaId: string;
}

/**
 * Parses a `> [!multi-callout]` Markdown block into grid dimensions, matrix, and `GridAreaBlock`s.
 */
export function parseMultiCalloutMarkdown(
    markdown: string,
    settings?: SpecialCalloutsSettings
): ParsedMultiCalloutResult | null {
    const lines = markdown.split('\n');
    const layoutNames = getAllCustomLayoutNames(settings);

    interface ParsedSubItem {
        type: string;
        metaStr: string;
        fold: CalloutDraft['fold'];
        title: string;
        contentLines: string[];
    }

    const items: ParsedSubItem[] = [];
    let currentItem: ParsedSubItem | null = null;
    let parentCustomLayoutName: string | null = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const headMatch = line.match(SUB_CALLOUT_HEADER_RE);
        if (headMatch) {
            const subType = headMatch[1].trim();
            if (subType.toLowerCase() === 'multi-callout') {
                const parentPipeMeta = headMatch[2] ? headMatch[2].trim() : '';
                const parentRawTitle = headMatch[4] ? headMatch[4].trim() : '';
                const parentExtracted = extractMetadata(parentRawTitle, layoutNames);
                const parentMetaStr = [parentPipeMeta, parentExtracted?.content].filter(Boolean).join(', ');
                if (parentMetaStr) {
                    const parentParsed = parseMetadata(
                        parentMetaStr,
                        settings?.standardColors || {},
                        settings?.customColors || [],
                        layoutNames
                    );
                    parentCustomLayoutName = parentParsed.config.customLayout;
                }
                continue;
            }

            if (currentItem) {
                items.push(currentItem);
            }
            const pipeMeta = headMatch[2] ? headMatch[2].trim() : '';
            const fold = normalizeCalloutFold(headMatch[3]);
            let rawTitle = headMatch[4] ? headMatch[4].trim() : '';
            let metaStr = pipeMeta;
            const extracted = extractMetadata(rawTitle, layoutNames);
            if (extracted) {
                metaStr = metaStr ? `${metaStr}, ${extracted.content}` : extracted.content;
                rawTitle = extracted.title;
            }
            currentItem = {
                type: subType,
                metaStr,
                fold,
                title: rawTitle,
                contentLines: []
            };
        } else if (currentItem) {
            const stripped = stripMultiCalloutContentLine(line);
            if (stripped !== null && (stripped !== '' || /^\s*(?:>\s?){2,}/.test(line))) {
                currentItem.contentLines.push(stripped);
            } else if (!/^\s*>/.test(line) && line.trim() !== '') {
                currentItem.contentLines.push(line);
            }
        }
    }
    if (currentItem) {
        items.push(currentItem);
    }

    if (items.length === 0) return null;

    let maxColsFound = 1;
    let maxRowsFound = 1;
    let parentBoundsList: ReturnType<typeof parseGridAreasBounds> = [];
    const parentLayout = parentCustomLayoutName
        ? findCustomLayout(parentCustomLayoutName, settings)
        : undefined;

    if (parentLayout) {
        maxColsFound = Math.max(1, parentLayout.cols);
        maxRowsFound = Math.max(1, parentLayout.rows);
        parentBoundsList = parseGridAreasBounds(parentLayout.gridAreas);
    }

    const areasMap = new Map<string, GridAreaBlock>();
    items.forEach((item, idx) => {
        const areaId = `area${idx + 1}`;
        const { config, layoutParam, styleParam } = parseMetadata(
            item.metaStr,
            settings?.standardColors || {},
            settings?.customColors || [],
            layoutNames
        );

        const explicitNone = styleParam === 'none';
        const explicitBox = !explicitNone && styleParam?.includes('.')
            ? resolveLayoutBoxPreset(styleParam, settings, '.')?.box
            : undefined;
        const implicitBox = !explicitNone && parentLayout
            ? findLayoutBox(parentLayout, areaId)
            : undefined;
        const effectiveBox = explicitBox || implicitBox;
        const boxStyle = effectiveBox ? calloutStyleFromBoxPreset(effectiveBox) : undefined;
        const typeLower = (item.type || '').trim().toLowerCase();
        const customTypeStyle =
            settings?.customStyles?.find(s => s.name.toLowerCase() === typeLower) ||
            settings?.inlinePresets?.find(s => s.name.toLowerCase() === typeLower);
        const resolveOptColor = (val?: string) =>
            val ? resolveColor(val, settings?.standardColors || {}, settings?.customColors || []) : '';

        let minCol = 0;
        let maxCol = 0;
        let minRow = 0;
        let maxRow = 0;

        if (layoutParam) {
            const gridConfig = parseGridLayout(layoutParam);
            if (gridConfig) {
                minCol = gridConfig.position - 1;
                const colSpan = gridConfig.colSpan || 1;
                if (gridConfig.columns > maxColsFound) maxColsFound = gridConfig.columns;
                if (colSpan === 1 && config.span && config.span > 1) {
                    maxCol = Math.max(
                        minCol,
                        Math.min(Math.max(maxColsFound, gridConfig.columns) - 1, minCol + config.span - 1)
                    );
                } else {
                    maxCol = minCol + colSpan - 1;
                }
                if (maxCol + 1 > maxColsFound) maxColsFound = maxCol + 1;
                minRow = (gridConfig.row || 1) - 1;
                maxRow = minRow + (gridConfig.rowSpan || 1) - 1;
                if (maxRow + 1 > maxRowsFound) maxRowsFound = maxRow + 1;
            }
        } else if (parentBoundsList[idx]) {
            minCol = parentBoundsList[idx].minCol;
            maxCol = parentBoundsList[idx].maxCol;
            minRow = parentBoundsList[idx].minRow;
            maxRow = parentBoundsList[idx].maxRow;
        } else {
            minCol = idx % 2;
            maxCol = minCol;
            minRow = Math.floor(idx / 2);
            maxRow = minRow;
            if (minCol + 1 > maxColsFound) maxColsFound = minCol + 1;
            if (maxRow + 1 > maxRowsFound) maxRowsFound = maxRow + 1;
        }

        const hasInlineBgWithoutGrad = Boolean(config.bg && !config.gradient);
        const baseBg = resolveOptColor(boxStyle?.bg) || resolveOptColor(customTypeStyle?.bg);
        const baseGradient = boxStyle?.gradient || customTypeStyle?.gradient || undefined;
        const effBg = config.bg || baseBg;
        const effGradient = hasInlineBgWithoutGrad
            ? ''
            : (config.gradient || baseGradient);

        areasMap.set(areaId, {
            id: areaId,
            label: item.title || `Area ${idx + 1}`,
            minRow: Math.max(0, minRow),
            maxRow: Math.max(0, maxRow),
            minCol: Math.max(0, minCol),
            maxCol: Math.max(0, maxCol),
            type: item.type || 'note',
            title: item.title || `Box ${idx + 1}`,
            content: item.contentLines.join('\n').trim(),
            bgColor: effBg,
            borderColor: config.border || resolveOptColor(boxStyle?.border) || resolveOptColor(customTypeStyle?.border),
            titleColor: config.titleColor || resolveOptColor(boxStyle?.titleColor) || resolveOptColor(customTypeStyle?.titleColor),
            iconColor: config.iconColor || resolveOptColor(boxStyle?.iconColor) || resolveOptColor(customTypeStyle?.iconColor),
            iconName: config.icon || boxStyle?.icon || customTypeStyle?.icon || undefined,
            textColor: config.text || resolveOptColor(boxStyle?.text) || resolveOptColor(customTypeStyle?.text) || undefined,
            linkColor: config.link || resolveOptColor(boxStyle?.link) || resolveOptColor(customTypeStyle?.link) || undefined,
            neon: config.neon || resolveOptColor(boxStyle?.neon) || resolveOptColor(customTypeStyle?.neon),
            gradient: effGradient,
            font: config.font || boxStyle?.font || customTypeStyle?.font || '',
            fontSize: config.fontSize ?? boxStyle?.fontSize ?? customTypeStyle?.fontSize ?? undefined,
            borderWidth: config.borderWidth || boxStyle?.borderWidth || customTypeStyle?.borderWidth || '',
            borderStyle: config.borderStyle || boxStyle?.borderStyle || customTypeStyle?.borderStyle || '',
            borderRadius: config.radius || boxStyle?.borderRadius || customTypeStyle?.borderRadius || '',
            col: config.col ?? effectiveBox?.col ?? undefined,
            compact: Boolean(config.compact || boxStyle?.compact || customTypeStyle?.compact),
            center: Boolean(config.center || boxStyle?.center || customTypeStyle?.center),
            titleCenter: Boolean(config.titleCenter || boxStyle?.titleCenter || customTypeStyle?.titleCenter),
            noIcon: Boolean(config.noIcon || boxStyle?.noIcon || customTypeStyle?.noIcon),
            fold: item.fold || ''
        });
    });

    const cols = Math.min(6, Math.max(1, maxColsFound));
    const rows = Math.min(6, Math.max(1, maxRowsFound));
    const matrix: string[][] = Array.from({ length: rows }, () => Array<string>(cols).fill(''));

    for (const area of areasMap.values()) {
        const rStart = Math.max(0, area.minRow);
        const rEnd = Math.min(rows - 1, area.maxRow);
        const cStart = Math.max(0, area.minCol);
        const cEnd = Math.min(cols - 1, area.maxCol);
        for (let r = rStart; r <= rEnd; r++) {
            for (let c = cStart; c <= cEnd; c++) {
                if (!matrix[r][c]) {
                    matrix[r][c] = area.id;
                }
            }
        }
    }

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (!matrix[r][c]) {
                const nextNum = areasMap.size + 1;
                const newId = `area${nextNum}`;
                areasMap.set(newId, {
                    id: newId,
                    label: `Box ${nextNum}`,
                    minRow: r,
                    maxRow: r,
                    minCol: c,
                    maxCol: c,
                    type: 'note',
                    title: `Box ${nextNum}`,
                    content: '',
                    bgColor: '#448aff',
                    borderColor: '#448aff'
                });
                matrix[r][c] = newId;
            }
        }
    }

    const areas = Array.from(areasMap.values());
    return {
        layoutName: parentCustomLayoutName,
        cols,
        rows,
        matrix,
        areas,
        selectedAreaId: areas[0]?.id || 'area1'
    };
}

/**
 * Returns true if a panel draft has a change that cannot be expressed as an additive
 * Layer 6 inline override on top of its parent `CustomLayoutBoxPreset` (such as changing
 * the callout type, clearing a color/string field, or turning off a boolean flag).
 */
function hasUnrepresentableBoxOverride(
    draft: CalloutDraft,
    box: CustomLayoutBoxPreset
): boolean {
    const norm = (val?: string | null) => (val || '').trim().toLowerCase();
    const boxType = norm(box.type || 'note');
    if (norm(draft.type || 'note') !== boxType) return true;

    // Turning off boolean flags inherited from the box preset
    if (box.compact && !draft.compact) return true;
    if (box.center && !draft.center) return true;
    if (box.titleCenter && !draft.titleCenter) return true;
    if (box.noIcon && !draft.noIcon) return true;

    // Clearing string/color/font properties inherited from the box preset
    const cleared = (baseVal?: string, draftVal?: string) => Boolean(norm(baseVal)) && !norm(draftVal);
    if (cleared(box.bgColor, draft.bgColor)) return true;
    if (cleared(box.borderColor, draft.borderColor)) return true;
    if (cleared(box.textColor, draft.textColor)) return true;
    if (cleared(box.linkColor, draft.linkColor)) return true;
    if (cleared(box.titleColor, draft.titleColor)) return true;
    if (cleared(box.iconColor, draft.iconColor)) return true;
    if (cleared(box.font, draft.font)) return true;
    if (cleared(box.neon, draft.neon)) return true;
    if (typeof box.col === 'number' && box.col > 1 && !(draft.colCount && draft.colCount > 1)) return true;

    return false;
}

/**
 * Serializes a dashboard grid into `> [!multi-callout]` Markdown.
 * When `layoutName` matches the grid structure, preserves `(layoutName)` on the parent header,
 * omits redundant `posToken`s, and (unless `portable: true`) diffs each panel directly against
 * its matching `customLayouts[].boxes[]` preset so only overrides are emitted inline.
 * When a panel changes its callout type, clears an inherited field, or turns off a box flag,
 * emits `style:none` so Layer 4.5 does not resurrect the old layout box properties.
 */
export function serializeMultiCalloutMarkdown(params: {
    areas: ReadonlyArray<GridAreaBlock>;
    cols: number;
    rows?: number;
    layoutName?: string | null;
    settings?: SpecialCalloutsSettings;
    portable?: boolean;
}): string {
    const { areas, cols, settings, portable } = params;
    const rows = params.rows ?? Math.max(1, ...areas.map(a => a.maxRow + 1));
    const trimmedLayoutName = (params.layoutName || '').trim();

    let preserveLayoutName: string | null = null;
    let matchedLayout: CustomLayout | undefined;
    if (trimmedLayoutName) {
        matchedLayout = findCustomLayout(trimmedLayoutName, settings, { includeDefaults: false });
        if (!settings?.customLayouts || (matchedLayout && doesGridMatchLayout(cols, rows, areas, matchedLayout))) {
            preserveLayoutName = matchedLayout ? matchedLayout.name : trimmedLayoutName;
        }
    }

    let multiMarkdown = preserveLayoutName
        ? `> [!multi-callout] (${preserveLayoutName})\n>\n`
        : `> [!multi-callout]\n>\n`;

    areas.forEach((area, idx) => {
        const colStart = area.minCol + 1;
        const colEnd = area.maxCol + 1;
        const rowStart = area.minRow + 1;
        const rowEnd = area.maxRow + 1;

        const posToken = (colEnd > colStart || rowEnd > rowStart)
            ? `${colStart}-${colEnd}:${cols}:${rowStart}-${rowEnd}`
            : `${colStart}:${cols}:${rowStart}`;

        const areaDraft = areaToDraft(area);
        const matchedBox = preserveLayoutName && matchedLayout && !portable
            ? findLayoutBox(matchedLayout, area.id || `area${idx + 1}`)
            : undefined;
        const optOutOfBox = Boolean(matchedBox && hasUnrepresentableBoxOverride(areaDraft, matchedBox));

        // Match areaToDraft()'s fallback '#448aff' so untouched boxes without bgColor/borderColor don't emit false diffs
        const baseOverride = matchedBox && !optOutOfBox
            ? {
                ...calloutStyleFromBoxPreset(matchedBox),
                bg: matchedBox.bgColor || '#448aff',
                border: matchedBox.borderColor || '#448aff',
                col: matchedBox.col ?? null
            }
            : undefined;
        const serialized = serializeMetadata(
            draftToCalloutConfig(areaDraft, settings, baseOverride),
            null,
            optOutOfBox ? 'none' : null
        );
        const metaParams = preserveLayoutName
            ? serialized
            : (serialized ? `${posToken}, ${serialized}` : posToken);
        const metaPart = metaParams ? ` (${metaParams})` : '';
        const foldToken = normalizeCalloutFold(area.fold);

        const subHeader = `>> [!${area.type || 'note'}]${foldToken}${metaPart} ${area.title || `Box ${idx + 1}`}\n`;
        const subLines = (area.content || '')
            .split('\n')
            .map(line => `>> ${line}`)
            .join('\n');

        multiMarkdown += `${subHeader}${subLines}\n>\n`;
    });

    return multiMarkdown;
}

/**
 * Builds multi-callout Markdown for a saved `CustomLayout` preset.
 * Defaults to short syntax (box styles resolved directly from `customLayouts[].boxes[]`).
 * Pass `{ portable: true }` to emit full self-contained inline metadata.
 */
export function buildLayoutMarkdown(layout: CustomLayout, opts?: { portable?: boolean }): string {
    const portable = Boolean(opts?.portable);
    let template = `> [!multi-callout] (${layout.name})\n>\n`;
    if (layout.boxes && layout.boxes.length > 0) {
        layout.boxes.forEach((box: CustomLayoutBoxPreset, idx: number) => {
            const meta = portable
                ? serializeMetadata({
                    bg: box.bgColor,
                    border: box.borderColor,
                    text: box.textColor,
                    link: box.linkColor,
                    titleColor: box.titleColor,
                    iconColor: box.iconColor,
                    icon: box.iconName,
                    font: box.font,
                    fontSize: box.fontSize !== undefined && box.fontSize !== 3 ? box.fontSize : null,
                    borderWidth: box.borderWidth && box.borderWidth !== '1px' ? box.borderWidth : '',
                    borderStyle: box.borderStyle && box.borderStyle !== 'solid' ? box.borderStyle : '',
                    radius: box.borderRadius && box.borderRadius !== '8px' ? box.borderRadius : '',
                    neon: box.neon,
                    gradient: box.gradient,
                    col: box.col ?? null,
                    compact: Boolean(box.compact),
                    center: Boolean(box.center),
                    titleCenter: Boolean(box.titleCenter),
                    noIcon: Boolean(box.noIcon)
                })
                : '';
            const metaPart = meta ? ` (${meta})` : '';
            const boxType = box.type || 'note';
            const boxTitle = box.title || `Panel ${idx + 1}`;
            const boxLines = (box.content || 'Content')
                .split('\n')
                .map((line) => `>> ${line}`)
                .join('\n');
            template += `>> [!${boxType}]${metaPart} ${boxTitle}\n${boxLines}\n>\n`;
        });
    } else {
        for (let i = 1; i <= layout.cols; i++) {
            template += `>> [!note] Panel ${i}\n>> Content\n>\n`;
        }
    }
    return template;
}

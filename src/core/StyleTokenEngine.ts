import {
    BG_TINT_OPACITY,
    DEFAULT_CALLOUT_CONFIG,
    DEFAULT_STANDARD_STYLES,
    isStandardStyleModified,
    resolveCalloutType
} from '../constants';
import { CalloutConfig, CalloutStyle, SpecialCalloutsSettings } from '../types';
import { parseMetadata } from '../parser';
import { createTransparentBg, neonStyles, resolveColor, resolveGradientCss, toPx } from '../utils';
import { mergeCalloutStyleIntoConfig } from './CalloutModel';
import {
    calloutStyleFromBoxPreset,
    getAllCustomLayoutNames,
    resolveLayoutBoxPreset
} from './layoutLookup';
import {
    LEGACY_INLINE_ALIASES,
    LEGACY_STYLE_ALIASES,
    resolveLegacyAlias
} from './migration';

const INLINE_FONT_SIZES: Record<number, string> = {
    1: '0.76em',
    2: '0.84em',
    3: '0.92em',
    4: '1.05em',
    5: '1.18em'
};

export interface ResolvedInlineCalloutTokens {
    canonicalType: string;
    icon: string;
    noIcon: boolean;
    cssProps: Record<string, string>;
    attrs: Record<string, string>;
}

export interface ResolvedBlockCalloutConfig {
    config: CalloutConfig;
    layoutParam: string | null;
    styleParam: string | null;
}

const TOKEN_CACHE_MAX = 200;

/**
 * Shared style resolution engine (Single Source of Truth) for Block Callouts,
 * Inline Callouts, and preview surfaces, ensuring consistent colors, gradients, neon glows, and fonts.
 */
export class StyleTokenEngine {
    private customStylesByKey = new Map<string, CalloutStyle>();
    private inlinePresetsByKey = new Map<string, CalloutStyle>();
    private customLayoutNames: string[] = [];
    private tokenCache = new Map<string, ResolvedInlineCalloutTokens>();
    private blockConfigCache = new Map<string, ResolvedBlockCalloutConfig>();
    private settings: SpecialCalloutsSettings;

    constructor(settings: SpecialCalloutsSettings) {
        this.settings = settings;
        this.rebuildStyleIndex(settings);
    }

    updateSettings(settings: SpecialCalloutsSettings): void {
        this.settings = settings;
        this.tokenCache.clear();
        this.blockConfigCache.clear();
        this.rebuildStyleIndex(settings);
    }

    cleanup(): void {
        this.tokenCache.clear();
        this.blockConfigCache.clear();
        this.customStylesByKey.clear();
        this.inlinePresetsByKey.clear();
        this.customLayoutNames = [];
    }

    private rebuildStyleIndex(settings: SpecialCalloutsSettings): void {
        this.customStylesByKey.clear();
        for (const style of settings.customStyles || []) {
            if (style?.name) {
                this.customStylesByKey.set(style.name.toLowerCase(), style);
            }
        }
        this.inlinePresetsByKey.clear();
        for (const style of settings.inlinePresets || []) {
            if (style?.name) {
                this.inlinePresetsByKey.set(style.name.toLowerCase(), style);
            }
        }
        this.customLayoutNames = getAllCustomLayoutNames(settings);
    }

    private findCustomStyle(name: string): CalloutStyle | undefined {
        const lower = name.toLowerCase();
        const direct = this.customStylesByKey.get(lower);
        if (direct) return direct;
        const legacyTarget = resolveLegacyAlias(lower, LEGACY_STYLE_ALIASES);
        return legacyTarget ? this.customStylesByKey.get(legacyTarget) : undefined;
    }

    private findInlinePreset(name: string): CalloutStyle | undefined {
        const lower = name.toLowerCase();
        const direct = this.inlinePresetsByKey.get(lower);
        if (direct) return direct;
        const legacyTarget = resolveLegacyAlias(lower, LEGACY_INLINE_ALIASES);
        return legacyTarget ? this.inlinePresetsByKey.get(legacyTarget) : undefined;
    }

    /**
     * Resolves a callout type / preset name to its base CalloutStyle if one exists.
     */
    resolveBaseStyle(typeName: string): { canonicalType: string; baseStyle: CalloutStyle | null } {
        const lower = (typeName || 'note').trim().toLowerCase();
        const inlineMatch = this.findInlinePreset(lower);
        if (inlineMatch) {
            return { canonicalType: lower, baseStyle: inlineMatch };
        }
        const customMatch = this.findCustomStyle(lower);
        if (customMatch) {
            return { canonicalType: lower, baseStyle: customMatch };
        }
        const canonical = resolveCalloutType(lower);
        const stdMatch =
            this.settings.standardStyles?.[canonical] ||
            DEFAULT_STANDARD_STYLES[canonical] ||
            null;
        return { canonicalType: canonical, baseStyle: stdMatch };
    }

    /**
     * Single Source of Truth for resolving block callout styling across Layers 3-6:
     *   Layer 3: Modified settings.standardStyles[canonical] (only when dirty vs DEFAULT_STANDARD_STYLES)
     *   Layer 4: settings.customStyles matching calloutType
     *   Layer 4.5: Parent multi-callout layout box preset (direct from customLayouts[].boxes[])
     *   Layer 5: style:<name> preset, style:<layout>.<boxId>, or bare pipe custom style name
     *   Layer 6: inline metadata parameters
     *
     * Never unconditionally merges DEFAULT_STANDARD_STYLES so Obsidian's native theme remains intact.
     */
    resolveCalloutConfig(
        calloutType: string | null | undefined,
        combinedMetadata = '',
        opts?: { pipeMetadata?: string; layoutBoxRef?: string }
    ): ResolvedBlockCalloutConfig {
        const typeKey = (calloutType || '').trim().toLowerCase();
        const metaKey = (combinedMetadata || '').trim();
        const pipeKey = (opts?.pipeMetadata || '').trim();
        const boxKey = (opts?.layoutBoxRef || '').trim().toLowerCase();
        const cacheKey = `${typeKey}\0${metaKey}\0${pipeKey}\0${boxKey}`;

        const cached = this.blockConfigCache.get(cacheKey);
        if (cached) {
            this.blockConfigCache.delete(cacheKey);
            this.blockConfigCache.set(cacheKey, cached);
            return {
                config: { ...cached.config },
                layoutParam: cached.layoutParam,
                styleParam: cached.styleParam
            };
        }

        const standardColors = this.settings.standardColors || {};
        const customColors = this.settings.customColors || [];
        const config: CalloutConfig = { ...DEFAULT_CALLOUT_CONFIG };

        // Layer 3: Modified standard callout style
        if (typeKey) {
            const canonical = resolveCalloutType(typeKey);
            const stdStyle = this.settings.standardStyles?.[canonical];
            const defStyle = DEFAULT_STANDARD_STYLES[canonical];
            if (isStandardStyleModified(stdStyle, defStyle) && stdStyle) {
                mergeCalloutStyleIntoConfig(config, stdStyle, standardColors, customColors);
            }

            // Layer 4: Custom style matching callout type name (with legacy alias fallback)
            const typeStyle = this.findCustomStyle(typeKey);
            if (typeStyle) {
                mergeCalloutStyleIntoConfig(config, typeStyle, standardColors, customColors);
            }
        }

        // Parse combined metadata
        let layoutParam: string | null = null;
        let styleParam: string | null = null;
        let inlineCfg: CalloutConfig | null = null;

        if (metaKey) {
            const parsed = parseMetadata(metaKey, standardColors, customColors, this.customLayoutNames);
            inlineCfg = parsed.config;
            layoutParam = parsed.layoutParam;
            styleParam = parsed.styleParam;
        }

        const disableLayoutBox = styleParam === 'none';

        // Layer 4.5: Implicit parent multi-callout layout box preset (direct from customLayouts[].boxes[])
        // Skipped when explicit `style:none` opts this panel out (e.g. type changed or box flag cleared).
        if (boxKey && !disableLayoutBox) {
            const boxMatch = resolveLayoutBoxPreset(opts?.layoutBoxRef, this.settings, ':');
            if (boxMatch) {
                mergeCalloutStyleIntoConfig(
                    config,
                    calloutStyleFromBoxPreset(boxMatch.box),
                    standardColors,
                    customColors
                );
                if (typeof boxMatch.box.col === 'number' && boxMatch.box.col > 1) {
                    config.col = boxMatch.box.col;
                }
            }
        }

        // Layer 5: style:<name> preset, style:<layout>.<boxId>, or bare pipe custom style name
        let resolvedStyleName = disableLayoutBox ? null : styleParam;
        if (!resolvedStyleName && !disableLayoutBox && pipeKey) {
            const pipeCustom = this.findCustomStyle(pipeKey);
            if (pipeCustom) resolvedStyleName = pipeCustom.name;
        }
        if (resolvedStyleName) {
            const manualStyle = this.findCustomStyle(resolvedStyleName);
            if (manualStyle) {
                mergeCalloutStyleIntoConfig(config, manualStyle, standardColors, customColors);
            } else if (resolvedStyleName.includes('.')) {
                const boxMatch = resolveLayoutBoxPreset(resolvedStyleName, this.settings, '.');
                if (boxMatch) {
                    mergeCalloutStyleIntoConfig(
                        config,
                        calloutStyleFromBoxPreset(boxMatch.box),
                        standardColors,
                        customColors
                    );
                    if (typeof boxMatch.box.col === 'number' && boxMatch.box.col > 1) {
                        config.col = boxMatch.box.col;
                    }
                }
            }
        }

        // Layer 6: Inline metadata overrides
        if (inlineCfg) {
            if (inlineCfg.bg && !inlineCfg.gradient) {
                config.bg = inlineCfg.bg;
                config.gradient = '';
            } else {
                if (inlineCfg.bg) config.bg = inlineCfg.bg;
                if (inlineCfg.gradient) config.gradient = inlineCfg.gradient;
            }

            if (inlineCfg.text) config.text = inlineCfg.text;
            if (inlineCfg.textBorder) config.textBorder = inlineCfg.textBorder;
            if (inlineCfg.link) config.link = inlineCfg.link;
            if (inlineCfg.linkBorder) config.linkBorder = inlineCfg.linkBorder;
            if (inlineCfg.titleColor) config.titleColor = inlineCfg.titleColor;
            if (inlineCfg.titleBorder) config.titleBorder = inlineCfg.titleBorder;
            if (inlineCfg.border) config.border = inlineCfg.border;
            if (inlineCfg.borderWidth) config.borderWidth = inlineCfg.borderWidth;
            if (inlineCfg.borderStyle) config.borderStyle = inlineCfg.borderStyle;
            if (inlineCfg.neon) config.neon = inlineCfg.neon;
            if (inlineCfg.radius) config.radius = inlineCfg.radius;
            if (inlineCfg.font) config.font = inlineCfg.font;
            if (inlineCfg.fontSize !== null) config.fontSize = inlineCfg.fontSize;
            if (inlineCfg.col !== null) config.col = inlineCfg.col;
            if (inlineCfg.customLayout) config.customLayout = inlineCfg.customLayout;
            if (inlineCfg.span !== null) config.span = inlineCfg.span;
            if (inlineCfg.compact) config.compact = true;
            if (inlineCfg.dense) config.dense = true;
            if (inlineCfg.noIcon) config.noIcon = true;
            if (inlineCfg.center) config.center = true;
            if (inlineCfg.titleCenter) config.titleCenter = true;
            if (inlineCfg.icon) config.icon = inlineCfg.icon;
            if (inlineCfg.iconColor) config.iconColor = inlineCfg.iconColor;
        }

        // Enforce branch invariants
        if (config.dense) config.compact = true;
        if (config.noIcon) config.icon = null;
        if (config.center) config.titleCenter = false;

        const result: ResolvedBlockCalloutConfig = { config, layoutParam, styleParam };
        if (this.blockConfigCache.size >= TOKEN_CACHE_MAX) {
            for (const firstKey of this.blockConfigCache.keys()) {
                this.blockConfigCache.delete(firstKey);
                break;
            }
        }
        this.blockConfigCache.set(cacheKey, {
            config: { ...config },
            layoutParam,
            styleParam
        });

        return result;
    }

    /**
     * Resolves complete CSS custom properties, attributes, and icon for an inline callout token.
     */
    resolveInlineCallout(typeName: string, rawMetadata = ''): ResolvedInlineCalloutTokens {
        const cacheKey = `${typeName}\0${rawMetadata}`;
        const cached = this.tokenCache.get(cacheKey);
        if (cached) {
            this.tokenCache.delete(cacheKey);
            this.tokenCache.set(cacheKey, cached);
            return cached;
        }

        const { canonicalType, baseStyle } = this.resolveBaseStyle(typeName);
        let config: CalloutConfig | null = null;
        let styleOverride: CalloutStyle | null = baseStyle;

        if (rawMetadata.trim()) {
            const parsed = parseMetadata(
                rawMetadata,
                this.settings.standardColors,
                this.settings.customColors
            );
            config = parsed.config;
            if (parsed.styleParam) {
                const manual = this.findCustomStyle(parsed.styleParam);
                if (manual) styleOverride = manual;
            }
        }

        const cssProps: Record<string, string> = {};
        const attrs: Record<string, string> = {
            'data-callout': canonicalType
        };

        const resolveVal = (val?: string): string =>
            val ? resolveColor(val, this.settings.standardColors, this.settings.customColors) : '';

        // 1. Apply base preset / standard callout style
        if (styleOverride) {
            if (styleOverride.bg) {
                cssProps['--sc-inline-bg'] = createTransparentBg(resolveVal(styleOverride.bg), BG_TINT_OPACITY);
            }
            if (styleOverride.border) {
                cssProps['--sc-inline-border'] = resolveVal(styleOverride.border);
            }
            const effectiveText = styleOverride.titleColor || styleOverride.text;
            if (effectiveText) {
                cssProps['--sc-inline-text'] = resolveVal(effectiveText);
            }
            if (styleOverride.iconColor || styleOverride.titleColor || styleOverride.border) {
                cssProps['--sc-inline-icon'] = resolveVal(
                    styleOverride.iconColor || styleOverride.titleColor || styleOverride.border
                );
            }
            if (styleOverride.gradient) {
                const grad = resolveGradientCss(
                    styleOverride.gradient,
                    this.settings.standardColors,
                    this.settings.customColors
                );
                if (grad) {
                    cssProps['--sc-inline-gradient'] = grad;
                    attrs['data-sc-gradient'] = '';
                }
            }
            if (styleOverride.neon) {
                const neonColor = resolveVal(styleOverride.neon);
                const neon = neonStyles(neonColor);
                if (!cssProps['--sc-inline-border']) {
                    cssProps['--sc-inline-border'] = neonColor;
                }
                cssProps['--sc-inline-glow'] = neon['--sc-neon-shadow'];
                attrs['data-sc-neon'] = '';
            }
            if (styleOverride.font && styleOverride.font !== 'default') {
                attrs['data-sc-font'] = styleOverride.font;
            }
            if (styleOverride.fontSize && INLINE_FONT_SIZES[styleOverride.fontSize]) {
                cssProps['--sc-inline-font-size'] = INLINE_FONT_SIZES[styleOverride.fontSize];
            }
            if (styleOverride.borderWidth) {
                cssProps['--sc-inline-bw'] = toPx(styleOverride.borderWidth);
            }
            if (styleOverride.borderStyle) {
                cssProps['--sc-inline-bs'] = styleOverride.borderStyle;
            }
            if (styleOverride.borderRadius) {
                cssProps['--sc-inline-radius'] = toPx(styleOverride.borderRadius);
            }
            if (styleOverride.compact) {
                attrs['data-sc-compact'] = '';
            }
        }

        // 2. Apply inline metadata overrides
        if (config) {
            if (config.bg && !config.gradient) {
                cssProps['--sc-inline-bg'] = createTransparentBg(config.bg, BG_TINT_OPACITY);
                delete cssProps['--sc-inline-gradient'];
                delete attrs['data-sc-gradient'];
            } else if (config.bg) {
                cssProps['--sc-inline-bg'] = createTransparentBg(config.bg, BG_TINT_OPACITY);
            }
            if (config.border) {
                if (config.border === 'none') {
                    attrs['data-sc-no-border'] = '';
                } else {
                    cssProps['--sc-inline-border'] = config.border;
                }
            }
            if (config.titleColor || config.text) {
                cssProps['--sc-inline-text'] = config.titleColor || config.text;
            }
            if (config.iconColor) {
                cssProps['--sc-inline-icon'] = config.iconColor;
            }
            if (config.gradient) {
                const grad = resolveGradientCss(
                    config.gradient,
                    this.settings.standardColors,
                    this.settings.customColors
                );
                if (grad) {
                    cssProps['--sc-inline-gradient'] = grad;
                    attrs['data-sc-gradient'] = '';
                }
            }
            if (config.neon) {
                const neon = neonStyles(config.neon);
                if (!cssProps['--sc-inline-border']) {
                    cssProps['--sc-inline-border'] = config.neon;
                }
                cssProps['--sc-inline-glow'] = neon['--sc-neon-shadow'];
                attrs['data-sc-neon'] = '';
            }
            if (config.font && config.font !== 'default') {
                attrs['data-sc-font'] = config.font;
            }
            if (config.fontSize && INLINE_FONT_SIZES[config.fontSize]) {
                cssProps['--sc-inline-font-size'] = INLINE_FONT_SIZES[config.fontSize];
            }
            if (config.borderWidth) {
                cssProps['--sc-inline-bw'] = toPx(config.borderWidth);
            }
            if (config.borderStyle) {
                cssProps['--sc-inline-bs'] = config.borderStyle;
            }
            if (config.radius) {
                cssProps['--sc-inline-radius'] = toPx(config.radius);
            }
            if (config.compact) {
                attrs['data-sc-compact'] = '';
            }
        }

        const noIcon = Boolean(config?.noIcon || styleOverride?.noIcon);
        const icon = noIcon ? '' : (config?.icon || styleOverride?.icon || 'info');

        const result: ResolvedInlineCalloutTokens = { canonicalType, icon, noIcon, cssProps, attrs };
        if (this.tokenCache.size >= TOKEN_CACHE_MAX) {
            for (const firstKey of this.tokenCache.keys()) {
                this.tokenCache.delete(firstKey);
                break;
            }
        }
        this.tokenCache.set(cacheKey, result);
        return result;
    }
}

import { BG_TINT_OPACITY, DEFAULT_STANDARD_STYLES, resolveCalloutType } from '../constants';
import { CalloutConfig, CalloutStyle, SpecialCalloutsSettings } from '../types';
import { parseMetadata } from '../parser';
import { createTransparentBg, neonStyles, resolveColor, resolveGradientCss, toPx } from '../utils';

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

const TOKEN_CACHE_MAX = 200;

/**
 * Shared style resolution engine (Single Source of Truth) for Inline Callouts
 * and preview surfaces, ensuring consistent colors, gradients, neon glows, and fonts.
 */
export class StyleTokenEngine {
    private customStylesByKey = new Map<string, CalloutStyle>();
    private inlinePresetsByKey = new Map<string, CalloutStyle>();
    private tokenCache = new Map<string, ResolvedInlineCalloutTokens>();
    private settings: SpecialCalloutsSettings;

    constructor(settings: SpecialCalloutsSettings) {
        this.settings = settings;
        this.rebuildStyleIndex(settings);
    }

    updateSettings(settings: SpecialCalloutsSettings): void {
        this.settings = settings;
        this.tokenCache.clear();
        this.rebuildStyleIndex(settings);
    }

    cleanup(): void {
        this.tokenCache.clear();
        this.customStylesByKey.clear();
        this.inlinePresetsByKey.clear();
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
    }

    /**
     * Resolves a callout type / preset name to its base CalloutStyle if one exists.
     */
    resolveBaseStyle(typeName: string): { canonicalType: string; baseStyle: CalloutStyle | null } {
        const lower = (typeName || 'note').trim().toLowerCase();
        const inlineMatch = this.inlinePresetsByKey.get(lower);
        if (inlineMatch) {
            return { canonicalType: lower, baseStyle: inlineMatch };
        }
        const customMatch = this.customStylesByKey.get(lower);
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
                const manual = this.customStylesByKey.get(parsed.styleParam.toLowerCase());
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
            if (config.bg) {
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

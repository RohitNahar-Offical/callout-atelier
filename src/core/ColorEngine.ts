/**
 * Advanced OKLCH Color Engine (zero Obsidian imports, node:test-ready).
 * Provides harmony palette generation, 60-30-10 dashboard palettes,
 * bidirectional Light <-> Dark polarity adaptation, gradient harmonization,
 * and dual WCAG 2.1 + APCA Lc contrast auditing & fixing.
 */

import { isCssGradient } from '../utils';
import {
    GradientLuminanceAnalysis,
    analyzeGradientLuminance,
    apcaContrast,
    contrastRatio,
    parseCssColorToRgba,
    parseGradientCss,
    pickReadableTextColor
} from '../utils/colorMath';
import {
    OklchColor,
    deltaEOklch,
    hexToOklch,
    maxSrgbChroma,
    normalizeHue,
    oklchToHex
} from '../utils/oklch';

export type HarmonyMode =
    | 'monochromatic'
    | 'analogous'
    | 'complementary'
    | 'split-complementary'
    | 'triadic'
    | 'tetradic';

export type ThemePolarity = 'dark' | 'light';

export type MoodPreset =
    | 'editorial'
    | 'vivid'
    | 'pastel'
    | 'neon'
    | 'high-contrast';

export interface ThemeSurface {
    polarity: ThemePolarity;
    bgPrimary: string;
    textNormal: string;
    accent?: string;
}

export interface PaletteRoleSet {
    bg: string;
    gradient?: string;
    border: string;
    titleColor: string;
    iconColor: string;
    text: string;
    link: string;
    neon?: string;
    hoverBg: string;
    focusRing: string;
}

export type ContrastFieldName = 'text' | 'title' | 'icon' | 'link' | 'border';

export interface ContrastFieldReport {
    field: ContrastFieldName;
    wcag: number;
    apca: number;
    status: 'aaa' | 'aa' | 'low' | 'na';
}

export interface ContrastReport {
    wcagMin: number;
    apcaMin: number;
    passing: boolean;
    unsolvableGradientSpan: boolean;
    isGradient: boolean;
    fields: ContrastFieldReport[];
}

export interface ColorEngineOptions {
    mode?: HarmonyMode;
    mood?: MoodPreset;
    polarity?: ThemePolarity;
    aaa?: boolean;
    preserveHue?: boolean;
}

export const HARMONY_OFFSETS: Readonly<Record<HarmonyMode, ReadonlyArray<number>>> = {
    monochromatic: [0],
    analogous: [0, 28, -28],
    complementary: [0, 180],
    'split-complementary': [0, 150, 210],
    triadic: [0, 120, 240],
    tetradic: [0, 90, 180, 270]
};

interface MoodProfile {
    chromaScale: number;
    surfaceChroma: number;
    darkBgL: number;
    lightBgL: number;
    borderL: { dark: number; light: number };
    neutralTextC: number;
    useGlow: boolean;
    aaa: boolean;
}

const MOOD_PROFILES: Readonly<Record<MoodPreset, MoodProfile>> = {
    editorial: {
        chromaScale: 0.72,
        surfaceChroma: 0.032,
        darkBgL: 0.24,
        lightBgL: 0.94,
        borderL: { dark: 0.60, light: 0.56 },
        neutralTextC: 0.018,
        useGlow: false,
        aaa: false
    },
    vivid: {
        chromaScale: 1.0,
        surfaceChroma: 0.055,
        darkBgL: 0.25,
        lightBgL: 0.94,
        borderL: { dark: 0.66, light: 0.52 },
        neutralTextC: 0.02,
        useGlow: false,
        aaa: false
    },
    pastel: {
        chromaScale: 0.62,
        surfaceChroma: 0.042,
        darkBgL: 0.27,
        lightBgL: 0.955,
        borderL: { dark: 0.72, light: 0.62 },
        neutralTextC: 0.014,
        useGlow: false,
        aaa: false
    },
    neon: {
        chromaScale: 1.15,
        surfaceChroma: 0.068,
        darkBgL: 0.21,
        lightBgL: 0.95,
        borderL: { dark: 0.72, light: 0.50 },
        neutralTextC: 0.018,
        useGlow: true,
        aaa: false
    },
    'high-contrast': {
        chromaScale: 0.85,
        surfaceChroma: 0.022,
        darkBgL: 0.19,
        lightBgL: 0.97,
        borderL: { dark: 0.76, light: 0.42 },
        neutralTextC: 0.01,
        useGlow: false,
        aaa: true
    }
};

const CACHE_MAX = 256;
const polarityCache = new Map<string, PaletteRoleSet>();

function cacheGet(key: string): PaletteRoleSet | undefined {
    const hit = polarityCache.get(key);
    if (!hit) return undefined;
    polarityCache.delete(key);
    polarityCache.set(key, hit);
    return { ...hit };
}

function cacheSet(key: string, value: PaletteRoleSet): void {
    if (polarityCache.size >= CACHE_MAX) {
        for (const firstKey of polarityCache.keys()) {
            polarityCache.delete(firstKey);
            break;
        }
    }
    polarityCache.set(key, { ...value });
}

export function clearColorEngineCache(): void {
    polarityCache.clear();
}

function clamp(v: number, min: number, max: number): number {
    if (v < min) return min;
    if (v > max) return max;
    return v;
}

/**
 * Aesthetic chroma bell curve: prevents muddy saturation near pure black/white.
 */
export function bellCurveChroma(baseChroma: number, l: number): number {
    const t = clamp((l - 0.12) / 0.84, 0, 1);
    return Math.max(0, baseChroma * Math.pow(Math.sin(Math.PI * t), 0.75));
}

/**
 * Subtle Bezold-Brücke warm/cool hue shift:
 * - Darkening yellows/oranges nudges slightly warmer (amber/ochre) to avoid olive muddiness.
 * - Lightening blues/purples nudges slightly cooler to avoid chalky wash-out.
 */
export function applyBezoldHueShift(h: number, targetL: number, originalL: number): number {
    const normH = normalizeHue(h);
    const dL = targetL - originalL;
    if (dL < -0.15 && normH >= 40 && normH <= 105) {
        const weight = Math.min(1, Math.abs(dL) / 0.5);
        return normalizeHue(normH - 10 * weight);
    }
    if (dL > 0.15 && normH >= 230 && normH <= 295) {
        const weight = Math.min(1, dL / 0.5);
        return normalizeHue(normH - 4 * weight);
    }
    return normH;
}

function resolveColorToOklch(raw?: string | null): OklchColor | null {
    if (!raw) return null;
    const rgba = parseCssColorToRgba(raw.trim());
    if (!rgba) return null;
    const toHex = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return hexToOklch(`#${toHex(rgba.r)}${toHex(rgba.g)}${toHex(rgba.b)}`);
}

/**
 * Searches OKLCH lightness against one or more background hex stops so the worst-case stop
 * satisfies WCAG (`targetWcag`) while keeping hue and aesthetic chroma intact.
 */
function solveForegroundOklch(
    seed: OklchColor,
    bgStops: ReadonlyArray<string>,
    preferLightText: boolean,
    targetWcag: number,
    maxChromaCap: number
): string {
    const minWorstWcag = (hex: string): number => {
        let worst = Infinity;
        for (let i = 0; i < bgStops.length; i++) {
            const r = contrastRatio(hex, bgStops[i]);
            if (r !== null && r < worst) worst = r;
        }
        return Number.isFinite(worst) ? worst : 0;
    };

    const tryDirection = (goLighter: boolean): { hex: string; wcag: number } => {
        let low = goLighter ? seed.l : 0.04;
        let high = goLighter ? 0.99 : seed.l;
        const limitHex = oklchToHex({
            l: goLighter ? 0.985 : 0.08,
            c: Math.min(maxChromaCap, 0.03),
            h: seed.h
        });
        let bestHex = limitHex;
        let bestWcag = minWorstWcag(limitHex);

        for (let i = 0; i < 16; i++) {
            const mid = (low + high) / 2;
            const shiftedH = applyBezoldHueShift(seed.h, mid, seed.l);
            const c = Math.min(
                maxChromaCap,
                bellCurveChroma(seed.c, mid),
                maxSrgbChroma(mid, shiftedH)
            );
            const candidate = oklchToHex({ l: mid, c, h: shiftedH });
            const wcag = minWorstWcag(candidate);
            if (wcag >= targetWcag) {
                bestHex = candidate;
                bestWcag = wcag;
                if (goLighter) high = mid;
                else low = mid;
            } else {
                if (goLighter) low = mid;
                else high = mid;
            }
        }
        return { hex: bestHex, wcag: bestWcag };
    };

    const currentHex = oklchToHex(seed);
    if (minWorstWcag(currentHex) >= targetWcag && seed.c <= maxChromaCap) {
        return currentHex;
    }

    const primary = tryDirection(preferLightText);
    if (primary.wcag >= targetWcag) return primary.hex;

    const secondary = tryDirection(!preferLightText);
    if (secondary.wcag >= targetWcag) return secondary.hex;

    // Fallback to tinted near-white or near-black
    const neutralFallback = pickReadableTextColor(bgStops[0] || (preferLightText ? '#1e1e1e' : '#ffffff'));
    if (minWorstWcag(neutralFallback) >= Math.max(primary.wcag, secondary.wcag)) {
        return neutralFallback;
    }
    return primary.wcag >= secondary.wcag ? primary.hex : secondary.hex;
}

function getEffectiveStops(
    bg: string | undefined,
    gradient: string | undefined,
    surface: ThemeSurface
): GradientLuminanceAnalysis {
    const surfaceRgb = parseCssColorToRgba(surface.bgPrimary) || (
        surface.polarity === 'dark' ? { r: 30, g: 30, b: 30, a: 1 } : { r: 255, g: 255, b: 255, a: 1 }
    );
    const analysis = analyzeGradientLuminance(bg || '', gradient || '', surfaceRgb);
    if (analysis) return analysis;

    const fallbackHex = surface.polarity === 'dark' ? '#1e1e1e' : '#ffffff';
    return {
        meanBg: fallbackHex,
        darkestBg: fallbackHex,
        lightestBg: fallbackHex,
        stops: [fallbackHex],
        isGradient: false
    };
}

/**
 * Generates a cohesive, aesthetically balanced OKLCH callout palette from a single seed hex color.
 */
export function generatePalette(seedHex: string, options: ColorEngineOptions = {}): PaletteRoleSet {
    const moodKey: MoodPreset = options.mood || 'editorial';
    const profile = MOOD_PROFILES[moodKey];
    const polarity: ThemePolarity = options.polarity || 'dark';
    const mode: HarmonyMode = options.mode || 'analogous';
    const targetWcag = (options.aaa ?? profile.aaa) ? 7.0 : 4.6;
    const isDark = polarity === 'dark';

    const rawSeed = resolveColorToOklch(seedHex) || { l: 0.62, c: 0.16, h: 255 };
    const h0 = normalizeHue(rawSeed.h);
    const baseC = clamp(rawSeed.c, 0.04, 0.24) * profile.chromaScale;

    const offsets = HARMONY_OFFSETS[mode];
    const hAccent = normalizeHue(h0 + (offsets[1] ?? 0));
    const hLink = normalizeHue(h0 + (offsets[2] ?? (offsets[1] ? offsets[1] : 18)));

    const bgL = isDark ? profile.darkBgL : profile.lightBgL;
    const bgC = Math.min(profile.surfaceChroma, maxSrgbChroma(bgL, h0));
    const bgHex = oklchToHex({ l: bgL, c: bgC, h: h0 });

    const borderL = isDark ? profile.borderL.dark : profile.borderL.light;
    const borderC = Math.min(baseC * 0.95, bellCurveChroma(baseC * 1.1, borderL), maxSrgbChroma(borderL, h0));
    const borderHex = oklchToHex({ l: borderL, c: borderC, h: applyBezoldHueShift(h0, borderL, rawSeed.l) });

    const bgStops = [bgHex];
    const textSeed: OklchColor = {
        l: isDark ? 0.90 : 0.24,
        c: profile.neutralTextC,
        h: h0
    };
    const textHex = solveForegroundOklch(textSeed, bgStops, isDark, targetWcag, profile.neutralTextC + 0.01);

    const titleSeed: OklchColor = {
        l: isDark ? 0.84 : 0.34,
        c: Math.min(baseC * 0.55, 0.10),
        h: h0
    };
    const titleHex = solveForegroundOklch(titleSeed, bgStops, isDark, targetWcag, 0.13);

    const iconSeed: OklchColor = {
        l: isDark ? 0.74 : 0.44,
        c: Math.min(baseC * 1.05, 0.18),
        h: hAccent
    };
    const iconHex = solveForegroundOklch(iconSeed, bgStops, isDark, Math.max(3.6, Math.min(targetWcag, 4.6)), 0.20);

    // Ensure link hue stays perceptually distinct from body text
    let linkSeed: OklchColor = {
        l: isDark ? 0.76 : 0.42,
        c: Math.min(Math.max(baseC, 0.11), 0.18),
        h: hLink
    };
    let linkHex = solveForegroundOklch(linkSeed, bgStops, isDark, targetWcag, 0.20);
    const linkOk = hexToOklch(linkHex);
    const textOk = hexToOklch(textHex);
    if (linkOk && textOk && deltaEOklch(linkOk, textOk) < 0.08) {
        linkSeed = { ...linkSeed, h: normalizeHue(h0 + 36), c: Math.min(0.18, Math.max(linkSeed.c, 0.13)) };
        linkHex = solveForegroundOklch(linkSeed, bgStops, isDark, targetWcag, 0.20);
    }

    const hoverL = isDark ? clamp(bgL + 0.05, 0, 1) : clamp(bgL - 0.04, 0, 1);
    const hoverBg = oklchToHex({ l: hoverL, c: bgC * 1.15, h: h0 });
    const focusRing = oklchToHex({
        l: isDark ? 0.72 : 0.52,
        c: Math.min(baseC * 1.0, maxSrgbChroma(isDark ? 0.72 : 0.52, h0)),
        h: h0
    });

    let neonHex: string | undefined;
    if (profile.useGlow) {
        const neonL = isDark ? 0.74 : 0.54;
        neonHex = oklchToHex({ l: neonL, c: Math.min(0.24, maxSrgbChroma(neonL, h0)), h: h0 });
    }

    // Subtle tonal gradient for vivid/neon/editorial depth
    let gradient: string | undefined;
    if (moodKey === 'neon' || moodKey === 'vivid') {
        const g1 = oklchToHex({ l: isDark ? bgL + 0.03 : bgL + 0.01, c: bgC * 1.2, h: h0 });
        const g2 = oklchToHex({ l: isDark ? bgL - 0.02 : bgL - 0.025, c: bgC * 1.1, h: normalizeHue(h0 + (offsets[1] ?? 24)) });
        gradient = `linear-gradient(135deg, ${g1} 0%, ${g2} 100%)`;
    }

    return {
        bg: bgHex,
        gradient,
        border: borderHex,
        titleColor: titleHex,
        iconColor: iconHex,
        text: textHex,
        link: linkHex,
        neon: neonHex,
        hoverBg,
        focusRing
    };
}

/**
 * Generates cohesive 60-30-10 dashboard box palettes for Multi-Column Builder grids.
 * Largest/primary box (`index 0`) gets the anchor hue, secondary gets harmony accents,
 * and supporting panels soften chroma for visual hierarchy.
 */
export function generateDashboardPalette(
    seedHex: string,
    boxCount: number,
    options: ColorEngineOptions = {}
): PaletteRoleSet[] {
    const count = Math.max(1, boxCount);
    const seed = resolveColorToOklch(seedHex) || { l: 0.62, c: 0.16, h: 255 };
    const mode: HarmonyMode = options.mode || (count === 3 ? 'triadic' : count >= 4 ? 'tetradic' : 'analogous');
    const offsets = HARMONY_OFFSETS[mode];
    const results: PaletteRoleSet[] = [];

    for (let i = 0; i < count; i++) {
        const offset = offsets[i % offsets.length] ?? 0;
        const chromaMultiplier = i === 0 ? 1.0 : i === 1 ? 0.85 : 0.62;
        const boxSeed = oklchToHex({
            l: seed.l,
            c: Math.max(0.03, seed.c * chromaMultiplier),
            h: normalizeHue(seed.h + offset)
        });
        results.push(generatePalette(boxSeed, { ...options, mode }));
    }
    return results;
}

/**
 * Harmonizes a CSS gradient string cleanly for the target polarity (`dark` | `light`),
 * preserving stop hues, gradient mode/angle, and directional depth.
 */
export function harmonizeGradient(
    gradientCss: string,
    targetPolarity: ThemePolarity,
    _surface?: ThemeSurface
): string {
    const trimmed = (gradientCss || '').trim();
    if (!trimmed) return '';
    const state = parseGradientCss(trimmed);
    if (state.stops.length === 0) return trimmed;

    const isDark = targetPolarity === 'dark';
    const mappedStops = state.stops.map((stopRaw) => {
        const rgba = parseCssColorToRgba(stopRaw.trim());
        if (!rgba) return stopRaw;
        const toHex = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
        const lch = hexToOklch(`#${toHex(rgba.r)}${toHex(rgba.g)}${toHex(rgba.b)}`);
        if (!lch) return stopRaw;

        const targetL = isDark
            ? (lch.l > 0.65 ? clamp(1.08 - lch.l, 0.20, 0.36) : clamp(lch.l, 0.18, 0.38))
            : (lch.l < 0.45 ? clamp(1.12 - lch.l, 0.84, 0.96) : clamp(lch.l, 0.86, 0.97));
        const targetC = isDark
            ? Math.min(lch.c, 0.14)
            : Math.min(lch.c * 0.72, 0.08);
        const shiftedH = applyBezoldHueShift(lch.h, targetL, lch.l);
        const mappedHex = oklchToHex({ l: targetL, c: targetC, h: shiftedH });

        if (rgba.a < 0.999) {
            const outRgba = parseCssColorToRgba(mappedHex);
            if (outRgba) {
                const alpha = isDark ? rgba.a : Math.min(rgba.a * 0.85, 0.28);
                return `rgba(${outRgba.r}, ${outRgba.g}, ${outRgba.b}, ${Number(alpha.toFixed(3))})`;
            }
        }
        return mappedHex;
    });

    if (state.mode === 'radial') {
        return `radial-gradient(circle, ${mappedStops.join(', ')})`;
    }
    if (state.mode === 'conic') {
        return `conic-gradient(from ${state.angle}deg, ${mappedStops.join(', ')})`;
    }
    return `linear-gradient(${state.angle}deg, ${mappedStops.join(', ')})`;
}

/**
 * Bidirectional polarity adapter transforming an entire callout palette coherently
 * for the active `ThemeSurface` (Dark <-> Light), preserving hue identity and leaving
 * already-appropriate colors untouched. Cached via bounded LRU.
 */
export function mapPaletteToPolarity(
    input: Partial<PaletteRoleSet>,
    surface: ThemeSurface,
    options?: { mood?: MoodPreset; aaa?: boolean }
): PaletteRoleSet {
    const targetWcag = options?.aaa ? 7.0 : 4.6;
    const isDark = surface.polarity === 'dark';
    const cacheKey = [
        surface.polarity,
        surface.bgPrimary,
        targetWcag,
        input.bg || '',
        input.gradient || '',
        input.border || '',
        input.titleColor || '',
        input.iconColor || '',
        input.text || '',
        input.link || '',
        input.neon || ''
    ].join('\0');

    const cached = cacheGet(cacheKey);
    if (cached) return cached;

    const rawBg = (input.bg || '').trim();
    const rawGrad = (input.gradient || '').trim();
    const effectiveGrad = rawGrad || (rawBg && isCssGradient(rawBg) ? rawBg : '');

    // 1. Adapt surface (bg & gradient)
    let nextBg = rawBg;
    if (rawBg && !isCssGradient(rawBg)) {
        const bgLch = resolveColorToOklch(rawBg);
        if (bgLch) {
            if (isDark && bgLch.l > 0.60) {
                const targetL = clamp(1.12 - bgLch.l, 0.22, 0.36);
                nextBg = oklchToHex({
                    l: targetL,
                    c: Math.min(bgLch.c, 0.12),
                    h: applyBezoldHueShift(bgLch.h, targetL, bgLch.l)
                });
            } else if (!isDark && bgLch.l < 0.48) {
                const targetL = clamp(1.12 - bgLch.l, 0.86, 0.96);
                nextBg = oklchToHex({
                    l: targetL,
                    c: Math.min(bgLch.c * 0.65, 0.08),
                    h: applyBezoldHueShift(bgLch.h, targetL, bgLch.l)
                });
            }
        }
    }

    const nextGrad = effectiveGrad
        ? harmonizeGradient(effectiveGrad, surface.polarity, surface)
        : undefined;

    // 2. Compute worst-case blended background stops for the adapted surface
    const analysis = getEffectiveStops(
        isCssGradient(nextBg) ? '' : nextBg,
        nextGrad,
        surface
    );
    const bgStops = analysis.stops;

    // 3. Adapt border
    let nextBorder = (input.border || '').trim();
    if (nextBorder && nextBorder.toLowerCase() !== 'none') {
        const borderLch = resolveColorToOklch(nextBorder);
        if (borderLch) {
            const borderRatio = contrastRatio(nextBorder, analysis.meanBg) ?? 2;
            if (borderRatio < 1.55) {
                const targetL = isDark ? clamp(borderLch.l + 0.24, 0.54, 0.72) : clamp(borderLch.l - 0.22, 0.42, 0.60);
                nextBorder = oklchToHex({
                    l: targetL,
                    c: Math.min(borderLch.c, maxSrgbChroma(targetL, borderLch.h)),
                    h: applyBezoldHueShift(borderLch.h, targetL, borderLch.l)
                });
            }
        }
    }

    // 4. Solve foreground roles strictly against worst-case stops
    const adaptRole = (raw: string | undefined, maxC: number, roleTarget: number): string => {
        const trimmed = (raw || '').trim();
        if (!trimmed) return '';
        const lch = resolveColorToOklch(trimmed);
        if (!lch) return trimmed;
        return solveForegroundOklch(lch, bgStops, isDark, roleTarget, maxC);
    };

    const nextText = adaptRole(input.text, 0.06, targetWcag);
    const nextTitle = adaptRole(input.titleColor, 0.16, targetWcag);
    const nextIcon = adaptRole(input.iconColor, 0.22, Math.max(3.6, Math.min(targetWcag, 4.6)));
    let nextLink = adaptRole(input.link, 0.22, targetWcag);

    // Ensure link remains visually distinct from body text if both are present
    if (nextLink && nextText) {
        const linkOk = hexToOklch(nextLink);
        const textOk = hexToOklch(nextText);
        if (linkOk && textOk && deltaEOklch(linkOk, textOk) < 0.08) {
            nextLink = solveForegroundOklch(
                { l: linkOk.l, c: Math.max(linkOk.c, 0.12), h: normalizeHue(linkOk.h + 28) },
                bgStops,
                isDark,
                targetWcag,
                0.22
            );
        }
    }

    // 5. Adapt neon glow core (softer ambient tint in light mode)
    let nextNeon = (input.neon || '').trim() || undefined;
    if (nextNeon && !isDark) {
        const neonLch = resolveColorToOklch(nextNeon);
        if (neonLch && neonLch.l > 0.72) {
            const targetL = clamp(neonLch.l - 0.18, 0.45, 0.62);
            nextNeon = oklchToHex({
                l: targetL,
                c: Math.min(neonLch.c * 0.85, maxSrgbChroma(targetL, neonLch.h)),
                h: neonLch.h
            });
        }
    }

    const baseBgLch = resolveColorToOklch(nextBg || analysis.meanBg) || { l: isDark ? 0.24 : 0.94, c: 0.02, h: 255 };
    const hoverBg = oklchToHex({
        l: isDark ? clamp(baseBgLch.l + 0.04, 0, 1) : clamp(baseBgLch.l - 0.04, 0, 1),
        c: baseBgLch.c,
        h: baseBgLch.h
    });
    const focusRing = nextBorder && nextBorder !== 'none' ? nextBorder : (isDark ? '#818cf8' : '#4f46e5');

    const result: PaletteRoleSet = {
        bg: nextBg,
        gradient: nextGrad,
        border: nextBorder,
        titleColor: nextTitle,
        iconColor: nextIcon,
        text: nextText,
        link: nextLink,
        neon: nextNeon,
        hoverBg,
        focusRing
    };
    cacheSet(cacheKey, result);
    return result;
}

/**
 * Dual WCAG 2.1 + APCA Lc contrast audit across all foreground roles and border,
 * evaluated against the worst-case gradient stop when a gradient is present.
 */
export function auditContrast(
    input: Partial<PaletteRoleSet>,
    surface: ThemeSurface,
    options?: { aaa?: boolean }
): ContrastReport {
    const analysis = getEffectiveStops(input.bg, input.gradient, surface);
    const stops = analysis.stops;
    const minReq = options?.aaa ? 7.0 : 4.5;

    // Detect gradient spans where neither pure white nor pure black achieves AA across all stops
    let unsolvableGradientSpan = false;
    if (analysis.isGradient && stops.length >= 2) {
        const whiteWorst = Math.min(...stops.map(s => contrastRatio('#ffffff', s) ?? 0));
        const blackWorst = Math.min(...stops.map(s => contrastRatio('#000000', s) ?? 0));
        if (whiteWorst < 4.5 && blackWorst < 4.5) {
            unsolvableGradientSpan = true;
        }
    }

    const fields: ContrastFieldReport[] = [];
    const evalField = (field: ContrastFieldName, raw: string | undefined, floor: number): void => {
        const trimmed = (raw || '').trim();
        if (!trimmed || (field === 'border' && trimmed.toLowerCase() === 'none')) return;

        let worstWcag = Infinity;
        let worstApca = Infinity;
        const targetStops = field === 'border' ? [surface.bgPrimary] : stops;

        for (const s of targetStops) {
            const w = contrastRatio(trimmed, s);
            const a = apcaContrast(trimmed, s);
            if (w !== null && w < worstWcag) worstWcag = w;
            if (a !== null && Math.abs(a) < Math.abs(worstApca)) worstApca = a;
        }

        if (!Number.isFinite(worstWcag) || !Number.isFinite(worstApca)) {
            fields.push({ field, wcag: 0, apca: 0, status: 'na' });
            return;
        }

        let status: ContrastFieldReport['status'];
        if (worstWcag >= 7.0) status = 'aaa';
        else if (worstWcag >= floor) status = 'aa';
        else status = 'low';

        fields.push({
            field,
            wcag: Number(worstWcag.toFixed(2)),
            apca: Math.round(Math.abs(worstApca)),
            status
        });
    };

    evalField('text', input.text, minReq);
    evalField('title', input.titleColor, minReq);
    evalField('icon', input.iconColor, 3.5);
    evalField('link', input.link, minReq);
    evalField('border', input.border, 1.5);

    const fgFields = fields.filter(f => f.field !== 'border' && f.status !== 'na');
    const wcagMin = fgFields.length > 0 ? Math.min(...fgFields.map(f => f.wcag)) : 0;
    const apcaMin = fgFields.length > 0 ? Math.min(...fgFields.map(f => f.apca)) : 0;
    const passing = fgFields.length > 0 && fgFields.every(f => f.status !== 'low') && !unsolvableGradientSpan;

    return {
        wcagMin,
        apcaMin,
        passing,
        unsolvableGradientSpan,
        isGradient: analysis.isGradient,
        fields
    };
}

/**
 * Normalizes extreme gradient stop lightness into a single readable polarity band
 * so a single foreground color clears WCAG AA across every stop.
 */
export function normalizeGradientStopsForContrast(
    gradientCss: string,
    surface: ThemeSurface
): string {
    return harmonizeGradient(gradientCss, surface.polarity, surface);
}

/**
 * One-click contrast repair preserving hue/chroma while guaranteeing worst-case stop readability.
 */
export function fixPaletteContrast(
    input: Partial<PaletteRoleSet>,
    surface: ThemeSurface,
    options?: { aaa?: boolean }
): PaletteRoleSet {
    const fixedGrad = input.gradient
        ? normalizeGradientStopsForContrast(input.gradient, surface)
        : undefined;
    return mapPaletteToPolarity(
        { ...input, gradient: fixedGrad },
        surface,
        { aaa: options?.aaa }
    );
}

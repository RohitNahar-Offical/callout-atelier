/**
 * Pure color math, HSV <-> Hex conversion, WCAG contrast utilities,
 * and gradient parse/compose helpers (zero Obsidian imports).
 */

import { BG_TINT_OPACITY } from '../constants';
import { isCssGradient, resolveColor, smartSplit } from '../utils';

export interface HsvColor {
    h: number;
    s: number;
    v: number;
}

export interface RgbColor {
    r: number;
    g: number;
    b: number;
}

export interface RgbaColor extends RgbColor {
    a: number;
}

export type PaletteEntry = { name: string; color?: string; hex?: string };

export type GradientMode = 'linear' | 'radial' | 'conic';

export interface GradientState {
    mode: GradientMode;
    angle: number;
    stops: string[];
}

export const GRADIENT_MIX_PRESETS: ReadonlyArray<{
    name: string;
    mode: GradientMode;
    angle: number;
    stops: string[];
}> = [
    { name: 'Dusk Iris', mode: 'linear', angle: 135, stops: ['#4f46e5', '#9333ea'] },
    { name: 'Midnight Teal', mode: 'linear', angle: 135, stops: ['#0f172a', '#0d9488'] },
    { name: 'Solaris', mode: 'linear', angle: 135, stops: ['#f59e0b', '#e11d48'] },
    { name: 'Nordic Mist', mode: 'linear', angle: 90, stops: ['#334155', '#475569', '#0ea5e9'] },
    { name: 'Aurora', mode: 'linear', angle: 120, stops: ['#059669', '#06b6d4', '#6366f1'] },
    { name: 'Sakura Veil', mode: 'radial', angle: 0, stops: ['#f472b6', '#c084fc', '#818cf8'] },
    { name: 'Espresso Gold', mode: 'linear', angle: 135, stops: ['#292524', '#d97706'] },
    { name: 'Prismatic', mode: 'linear', angle: 90, stops: ['#ec4899', '#8b5cf6', '#06b6d4', '#10b981'] }
];

export const EXTRA_STOP_CYCLE: ReadonlyArray<string> = [
    '#ff6b6b',
    '#f59e0b',
    '#10b981',
    '#06b6d4',
    '#a855f7',
    '#ec4899'
];

export function hexToHsv(hex: string): HsvColor {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return { h: 217, s: 73, v: 100 };

    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;

    let h = 0;
    if (d !== 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60;
        if (h < 0) h += 360;
    }

    const s = max === 0 ? 0 : (d / max) * 100;
    const v = max * 100;
    return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

export function hsvToHex(h: number, s: number, v: number): string {
    const sNorm = Math.max(0, Math.min(100, s)) / 100;
    const vNorm = Math.max(0, Math.min(100, v)) / 100;
    const c = vNorm * sNorm;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = vNorm - c;

    let r = 0;
    let g = 0;
    let b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }

    const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Parses a 3-digit or 6-digit hex color string into RGB channels (0..255).
 */
export function parseHexColor(raw: string): RgbColor | null {
    const match = /^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.exec((raw || '').trim());
    if (!match) return null;
    const hex = match[1];
    if (hex.length === 3) {
        return {
            r: parseInt(hex[0] + hex[0], 16),
            g: parseInt(hex[1] + hex[1], 16),
            b: parseInt(hex[2] + hex[2], 16)
        };
    }
    return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16)
    };
}

function clampByte(n: number): number {
    return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(rgb: RgbColor): string {
    const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
    return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

/**
 * Parses hex (#RGB, #RRGGBB, #RRGGBBAA) or rgb()/rgba() CSS colors into RGBA.
 * Returns null for CSS keywords, CSS variables, or unsupported color functions.
 */
export function parseCssColorToRgba(raw: string): RgbaColor | null {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;

    const hexRgb = parseHexColor(trimmed);
    if (hexRgb) return { ...hexRgb, a: 1 };

    const hex8 = /^#?([0-9a-fA-F]{8})$/.exec(trimmed);
    if (hex8) {
        const h = hex8[1];
        return {
            r: parseInt(h.slice(0, 2), 16),
            g: parseInt(h.slice(2, 4), 16),
            b: parseInt(h.slice(4, 6), 16),
            a: Math.max(0, Math.min(1, parseInt(h.slice(6, 8), 16) / 255))
        };
    }

    const rgbaMatch = /^rgba?\(\s*([^)]+)\s*\)$/i.exec(trimmed);
    if (!rgbaMatch) return null;

    const inner = rgbaMatch[1].trim();
    let channels: string[];
    let alphaRaw: string | undefined;

    if (inner.includes(',')) {
        const parts = inner.split(',').map(p => p.trim());
        if (parts.length < 3 || parts.length > 4) return null;
        channels = parts.slice(0, 3);
        alphaRaw = parts[3];
    } else {
        const slashParts = inner.split('/').map(p => p.trim());
        if (slashParts.length > 2) return null;
        channels = slashParts[0].split(/\s+/).filter(Boolean);
        if (channels.length !== 3) return null;
        alphaRaw = slashParts[1];
    }

    const parseChannel = (token: string): number | null => {
        if (token.endsWith('%')) {
            const pct = parseFloat(token.slice(0, -1));
            return Number.isFinite(pct) ? clampByte((pct / 100) * 255) : null;
        }
        const val = parseFloat(token);
        return Number.isFinite(val) ? clampByte(val) : null;
    };

    const r = parseChannel(channels[0]);
    const g = parseChannel(channels[1]);
    const b = parseChannel(channels[2]);
    if (r === null || g === null || b === null) return null;

    let a = 1;
    if (alphaRaw !== undefined) {
        if (alphaRaw.endsWith('%')) {
            const pct = parseFloat(alphaRaw.slice(0, -1));
            if (!Number.isFinite(pct)) return null;
            a = Math.max(0, Math.min(1, pct / 100));
        } else {
            const num = parseFloat(alphaRaw);
            if (!Number.isFinite(num)) return null;
            a = Math.max(0, Math.min(1, num));
        }
    }

    return { r, g, b, a };
}

function toRgb(color: RgbColor | string): RgbColor | null {
    if (typeof color !== 'string') return color;
    const rgba = parseCssColorToRgba(color);
    return rgba ? { r: rgba.r, g: rgba.g, b: rgba.b } : null;
}

/**
 * Computes WCAG 2.1 relative luminance (0.0 for black .. 1.0 for white).
 */
export function relativeLuminance(color: RgbColor | string): number {
    const rgb = toRgb(color);
    if (!rgb) return 0;
    const toLinear = (channel: number): number => {
        const srgb = Math.max(0, Math.min(255, channel)) / 255;
        return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/**
 * Computes WCAG 2.1 contrast ratio between foreground and background colors (1..21).
 * Returns null when either color cannot be resolved to RGB.
 */
export function contrastRatio(fg: RgbColor | string, bg: RgbColor | string): number | null {
    const fgRgb = toRgb(fg);
    const bgRgb = toRgb(bg);
    if (!fgRgb || !bgRgb) return null;

    const l1 = relativeLuminance(fgRgb);
    const l2 = relativeLuminance(bgRgb);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
}

/**
 * APCA 0.0.98G-4g polarity-sensitive perceptual contrast (Lc).
 * Positive Lc = dark text on light background; negative Lc = light text on dark background.
 */
export function apcaContrast(fg: RgbColor | string, bg: RgbColor | string): number | null {
    const fgRgb = typeof fg === 'string' ? parseCssColorToRgba(fg) : fg;
    const bgRgb = typeof bg === 'string' ? parseCssColorToRgba(bg) : bg;
    if (!fgRgb || !bgRgb) return null;

    const toApcaY = (c: RgbColor): number => {
        const y =
            0.2126729 * Math.pow(c.r / 255, 2.4) +
            0.7151522 * Math.pow(c.g / 255, 2.4) +
            0.0721750 * Math.pow(c.b / 255, 2.4);
        return y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414);
    };

    const yTxt = toApcaY(fgRgb);
    const yBg = toApcaY(bgRgb);
    if (Math.abs(yBg - yTxt) < 0.0005) return 0;

    let sApc: number;
    if (yBg > yTxt) {
        sApc = (Math.pow(yBg, 0.56) - Math.pow(yTxt, 0.57)) * 1.14;
        if (sApc < 0.1) return 0;
        return (sApc - 0.027) * 100;
    }
    sApc = (Math.pow(yBg, 0.65) - Math.pow(yTxt, 0.62)) * 1.14;
    if (sApc > -0.1) return 0;
    return (sApc + 0.027) * 100;
}

export function compositeOverSurface(fg: RgbaColor, surface: RgbColor): RgbColor {
    return blendOverSurface(fg, surface);
}

export interface GradientLuminanceAnalysis {
    meanBg: string;
    darkestBg: string;
    lightestBg: string;
    stops: string[];
    isGradient: boolean;
}

/**
 * Analyzes solid tint or multi-stop gradient backgrounds composited over the active theme surface.
 * Provides worst-case (`darkestBg` / `lightestBg`) and `meanBg` hex values for contrast auditing.
 */
export function analyzeGradientLuminance(
    bg: string,
    gradient: string,
    themeSurface: RgbColor | boolean | { polarity?: 'dark' | 'light'; bgPrimary?: string },
    standardColors: Record<string, string> = {},
    customColors: Array<{ name: string; hex: string }> = []
): GradientLuminanceAnalysis | null {
    let surface: RgbColor;
    if (typeof themeSurface === 'boolean') {
        surface = themeSurface ? { r: 30, g: 30, b: 30 } : { r: 255, g: 255, b: 255 };
    } else if ('r' in themeSurface) {
        surface = themeSurface;
    } else {
        surface = parseCssColorToRgba(themeSurface.bgPrimary || '') || (
            themeSurface.polarity === 'light' ? { r: 255, g: 255, b: 255 } : { r: 30, g: 30, b: 30 }
        );
    }

    const trimmedGradient = (gradient || '').trim();
    const trimmedBg = (bg || '').trim();
    const effectiveGradient = trimmedGradient || (trimmedBg && isCssGradient(trimmedBg) ? trimmedBg : '');

    if (effectiveGradient) {
        const state = parseGradientCss(effectiveGradient);
        if (state.stops.length === 0) return null;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let minLum = Infinity;
        let maxLum = -Infinity;
        let darkestBg = '';
        let lightestBg = '';
        const blendedStops: string[] = [];

        for (let i = 0; i < state.stops.length; i++) {
            const resolvedStop = resolveColor(state.stops[i], standardColors, customColors);
            const parsedStop = parseCssColorToRgba(resolvedStop);
            if (!parsedStop) return null;
            const blended = blendOverSurface(parsedStop, surface);
            const hex = rgbToHex(blended);
            const lum = relativeLuminance(blended);
            blendedStops.push(hex);
            sumR += blended.r;
            sumG += blended.g;
            sumB += blended.b;
            if (lum < minLum) {
                minLum = lum;
                darkestBg = hex;
            }
            if (lum > maxLum) {
                maxLum = lum;
                lightestBg = hex;
            }
        }

        const count = blendedStops.length;
        return {
            meanBg: rgbToHex({ r: sumR / count, g: sumG / count, b: sumB / count }),
            darkestBg,
            lightestBg,
            stops: blendedStops,
            isGradient: true
        };
    }

    if (!trimmedBg) return null;
    const resolvedBg = resolveColor(trimmedBg, standardColors, customColors);
    const parsedBg = parseCssColorToRgba(resolvedBg);
    if (!parsedBg) return null;

    const tintAlpha = (BG_TINT_OPACITY / 100) * parsedBg.a;
    const hex = rgbToHex(blendOverSurface({ r: parsedBg.r, g: parsedBg.g, b: parsedBg.b, a: tintAlpha }, surface));
    return {
        meanBg: hex,
        darkestBg: hex,
        lightestBg: hex,
        stops: [hex],
        isGradient: false
    };
}

/**
 * Chooses either dark slate (`#0f172a`) or light slate (`#f8fafc`) for >=4.5:1 readability over `bg`.
 */
export function pickReadableTextColor(bg: RgbColor | string): '#0f172a' | '#f8fafc' {
    const darkRatio = contrastRatio('#0f172a', bg);
    const lightRatio = contrastRatio('#f8fafc', bg);
    if (darkRatio === null && lightRatio === null) return '#f8fafc';
    return (darkRatio ?? 0) >= (lightRatio ?? 0) ? '#0f172a' : '#f8fafc';
}

function rgbToHsl(rgb: RgbColor): { h: number; s: number; l: number } {
    const r = rgb.r / 255;
    const g = rgb.g / 255;
    const b = rgb.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return { h: 0, s: 0, l };
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h: number;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return { h: h / 6, s, l };
}

function hslToRgb(h: number, s: number, l: number): RgbColor {
    if (s === 0) {
        const v = Math.round(l * 255);
        return { r: v, g: v, b: v };
    }
    const hue2rgb = (p: number, q: number, t: number): number => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return {
        r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
        g: Math.round(hue2rgb(p, q, h) * 255),
        b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
    };
}

function searchLightnessForContrast(
    h: number,
    s: number,
    startL: number,
    goLighter: boolean,
    bgRgb: RgbColor,
    targetRatio: number
): { hex: string; ratio: number } {
    let low = goLighter ? startL : 0;
    let high = goLighter ? 1 : startL;
    let bestHex = rgbToHex(hslToRgb(h, s, goLighter ? 1 : 0));
    let bestRatio = contrastRatio(bestHex, bgRgb) ?? 0;

    for (let i = 0; i < 16; i++) {
        const mid = (low + high) / 2;
        const candidateRgb = hslToRgb(h, s, mid);
        const candidateRatio = contrastRatio(candidateRgb, bgRgb) ?? 0;
        if (candidateRatio >= targetRatio) {
            bestHex = rgbToHex(candidateRgb);
            bestRatio = candidateRatio;
            if (goLighter) high = mid;
            else low = mid;
        } else {
            if (goLighter) low = mid;
            else high = mid;
        }
    }
    return { hex: bestHex, ratio: bestRatio };
}

/**
 * Adjusts a foreground color's lightness to meet `targetRatio` against `bg` while preserving its hue and saturation.
 * Leaves colors that already pass untouched. Falls back to `pickReadableTextColor(bg)` only when unresolvable.
 */
export function adjustColorForContrast(
    fg: string,
    bg: RgbColor | string,
    targetRatio = 4.6
): string {
    const bgRgb = typeof bg === 'string' ? parseHexColor(bg) : bg;
    if (!bgRgb) return pickReadableTextColor(bg);
    const fgRgb = parseHexColor(fg);
    if (!fgRgb) return pickReadableTextColor(bgRgb);

    const currentRatio = contrastRatio(fgRgb, bgRgb);
    if (currentRatio !== null && currentRatio >= targetRatio) {
        return rgbToHex(fgRgb);
    }

    const { h, s, l } = rgbToHsl(fgRgb);
    const lighterEdge = contrastRatio(hslToRgb(h, s, 1), bgRgb) ?? 0;
    const darkerEdge = contrastRatio(hslToRgb(h, s, 0), bgRgb) ?? 0;
    const primaryLighter = lighterEdge >= darkerEdge;

    const first = searchLightnessForContrast(h, s, l, primaryLighter, bgRgb, targetRatio);
    if (first.ratio >= targetRatio) return first.hex;

    const second = searchLightnessForContrast(h, s, l, !primaryLighter, bgRgb, targetRatio);
    if (second.ratio >= targetRatio) return second.hex;

    return pickReadableTextColor(bgRgb);
}

function blendOverSurface(fg: RgbaColor, surface: RgbColor): RgbColor {
    const inv = 1 - fg.a;
    return {
        r: Math.round(fg.r * fg.a + surface.r * inv),
        g: Math.round(fg.g * fg.a + surface.g * inv),
        b: Math.round(fg.b * fg.a + surface.b * inv)
    };
}

/**
 * Estimates the effective rendered background hex color of a callout given its `bg` / `gradient`
 * and active theme surface (`#1e1e1e` for dark, `#ffffff` for light).
 * Returns `null` when empty or when any color/stop is an unresolvable CSS keyword/function.
 */
export function estimateEffectiveBg(
    bg: string,
    gradient: string,
    themeIsDark: boolean,
    standardColors: Record<string, string> = {},
    customColors: Array<{ name: string; hex: string }> = []
): string | null {
    const surface: RgbColor = themeIsDark ? { r: 30, g: 30, b: 30 } : { r: 255, g: 255, b: 255 };
    const trimmedGradient = (gradient || '').trim();
    const trimmedBg = (bg || '').trim();

    const effectiveGradient = trimmedGradient || (trimmedBg && isCssGradient(trimmedBg) ? trimmedBg : '');
    if (effectiveGradient) {
        const state = parseGradientCss(effectiveGradient);
        if (state.stops.length === 0) return null;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        for (let i = 0; i < state.stops.length; i++) {
            const resolvedStop = resolveColor(state.stops[i], standardColors, customColors);
            const parsedStop = parseCssColorToRgba(resolvedStop);
            if (!parsedStop) return null;
            const blended = blendOverSurface(parsedStop, surface);
            sumR += blended.r;
            sumG += blended.g;
            sumB += blended.b;
        }
        const count = state.stops.length;
        return rgbToHex({
            r: sumR / count,
            g: sumG / count,
            b: sumB / count
        });
    }

    if (!trimmedBg) return null;

    const resolvedBg = resolveColor(trimmedBg, standardColors, customColors);
    const parsedBg = parseCssColorToRgba(resolvedBg);
    if (!parsedBg) return null;

    const tintAlpha = (BG_TINT_OPACITY / 100) * parsedBg.a;
    return rgbToHex(blendOverSurface({ r: parsedBg.r, g: parsedBg.g, b: parsedBg.b, a: tintAlpha }, surface));
}

function resolveStopColor(
    raw: string,
    paletteOrStd?: Record<string, string> | PaletteEntry[],
    customColors: Array<{ name: string; hex: string }> = []
): string {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    if (Array.isArray(paletteOrStd)) {
        const match = paletteOrStd.find(p => p.name.toLowerCase() === trimmed.toLowerCase());
        return match?.color || match?.hex || trimmed;
    }
    if (paletteOrStd) {
        return resolveColor(trimmed, paletteOrStd, customColors);
    }
    return trimmed;
}

/**
 * Parses a CSS gradient string or hyphenated shorthand (`red-blue`) into structured `GradientState`.
 */
export function parseGradientCss(raw: string): GradientState {
    const trimmed = (raw || '').trim();
    if (!trimmed) {
        return { mode: 'linear', angle: 90, stops: ['#667eea', '#764ba2'] };
    }

    if (isCssGradient(trimmed)) {
        const openIdx = trimmed.indexOf('(');
        const closeIdx = trimmed.lastIndexOf(')');
        const fnName = trimmed.slice(0, openIdx).toLowerCase();
        const inner = closeIdx > openIdx ? trimmed.slice(openIdx + 1, closeIdx) : '';
        const args = smartSplit(inner).map(s => s.trim()).filter(Boolean);

        let mode: GradientMode = 'linear';
        let angle = 90;
        let stopStartIdx = 0;

        if (fnName.includes('radial')) {
            mode = 'radial';
            angle = 0;
            if (args[0] && /\b(circle|ellipse|closest|farthest|at)\b/i.test(args[0])) {
                stopStartIdx = 1;
            }
        } else if (fnName.includes('conic')) {
            mode = 'conic';
            angle = 0;
            if (args[0]) {
                const degMatch = args[0].match(/(-?\d+(?:\.\d+)?)deg/i);
                if (degMatch) {
                    angle = Math.round(parseFloat(degMatch[1])) % 360;
                    if (angle < 0) angle += 360;
                    stopStartIdx = 1;
                } else if (/^(from|at)\b/i.test(args[0])) {
                    stopStartIdx = 1;
                }
            }
        } else if (args[0]) {
            const first = args[0].toLowerCase();
            const degMatch = first.match(/^(-?\d+(?:\.\d+)?)deg$/);
            if (degMatch) {
                angle = Math.round(parseFloat(degMatch[1])) % 360;
                if (angle < 0) angle += 360;
                stopStartIdx = 1;
            } else if (first === 'to right') { angle = 90; stopStartIdx = 1; }
            else if (first === 'to bottom') { angle = 180; stopStartIdx = 1; }
            else if (first === 'to bottom right') { angle = 135; stopStartIdx = 1; }
            else if (first === 'to top right') { angle = 45; stopStartIdx = 1; }
            else if (first.startsWith('to ')) { stopStartIdx = 1; }
        }

        const stops = args.slice(stopStartIdx).map(s => s.replace(/\s+\d+%$/, '').trim()).filter(Boolean);
        if (stops.length >= 2) {
            return { mode, angle, stops };
        }
        return { mode, angle, stops: ['#667eea', '#764ba2'] };
    }

    const parts = trimmed.split('-').map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
        return { mode: 'linear', angle: 90, stops: parts };
    }
    return { mode: 'linear', angle: 90, stops: [trimmed || '#667eea', '#764ba2'] };
}

/**
 * Composes a full CSS gradient declaration from `GradientState`, resolving palette names if supplied.
 */
export function composeGradientCss(
    state: GradientState,
    paletteOrStd?: Record<string, string> | PaletteEntry[],
    customColors: Array<{ name: string; hex: string }> = []
): string {
    const resolvedStops = state.stops.map(s => resolveStopColor(s, paletteOrStd, customColors) || '#667eea');
    if (state.mode === 'radial') {
        return `radial-gradient(circle, ${resolvedStops.join(', ')})`;
    }
    if (state.mode === 'conic') {
        return `conic-gradient(from ${state.angle}deg, ${resolvedStops.join(', ')})`;
    }
    return `linear-gradient(${state.angle}deg, ${resolvedStops.join(', ')})`;
}

/**
 * Serializes `GradientState` to compact `c1-c2` shorthand when 2-stop 90deg linear,
 * otherwise to a full CSS gradient function.
 */
export function serializeGradientValue(
    state: GradientState,
    paletteOrStd?: Record<string, string> | PaletteEntry[],
    customColors: Array<{ name: string; hex: string }> = []
): string {
    const canShorthand =
        state.mode === 'linear' &&
        state.angle === 90 &&
        state.stops.length === 2 &&
        state.stops.every(s => s.trim() && !/[-,\s()]/.test(s.trim()));
    if (canShorthand) {
        return `${state.stops[0].trim()}-${state.stops[1].trim()}`;
    }
    return composeGradientCss(state, paletteOrStd, customColors);
}

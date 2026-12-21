/**
 * Pure OKLab / OKLCH Color Space & CSS Color 4 Gamut Mapping (zero dependencies).
 * Implements Björn Ottosson's OKLab matrices with double-precision math.
 */

import type { RgbColor } from './colorMath';

export interface OklabColor {
    l: number;
    a: number;
    b: number;
}

export interface OklchColor {
    l: number;
    c: number;
    h: number;
}

export interface LinearRgb {
    r: number;
    g: number;
    b: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const JND_OK = 0.02;

function clamp01(v: number): number {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    return v;
}

export function normalizeHue(h: number): number {
    if (!Number.isFinite(h)) return 0;
    const mod = h % 360;
    return mod < 0 ? mod + 360 : mod;
}

export function srgbChannelToLinear(c: number): number {
    const v = clamp01(c);
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function linearChannelToSrgb(c: number): number {
    if (c <= 0.0031308) return 12.92 * c;
    return 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function srgbToLinear(rgb: RgbColor): LinearRgb {
    return {
        r: srgbChannelToLinear(rgb.r / 255),
        g: srgbChannelToLinear(rgb.g / 255),
        b: srgbChannelToLinear(rgb.b / 255)
    };
}

export function linearToSrgb(lin: LinearRgb): RgbColor {
    return {
        r: Math.round(clamp01(linearChannelToSrgb(lin.r)) * 255),
        g: Math.round(clamp01(linearChannelToSrgb(lin.g)) * 255),
        b: Math.round(clamp01(linearChannelToSrgb(lin.b)) * 255)
    };
}

export function isInSrgbGamut(lin: LinearRgb, epsilon = 0.0005): boolean {
    return (
        lin.r >= -epsilon && lin.r <= 1 + epsilon &&
        lin.g >= -epsilon && lin.g <= 1 + epsilon &&
        lin.b >= -epsilon && lin.b <= 1 + epsilon
    );
}

export function linearToOklab(lin: LinearRgb): OklabColor {
    const l = 0.4122214708 * lin.r + 0.5363325363 * lin.g + 0.0514459929 * lin.b;
    const m = 0.2119034982 * lin.r + 0.6806995451 * lin.g + 0.1073969566 * lin.b;
    const s = 0.0883024619 * lin.r + 0.2817188376 * lin.g + 0.6299787005 * lin.b;

    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);

    return {
        l: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    };
}

export function oklabToLinear(lab: OklabColor): LinearRgb {
    const l_ = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
    const m_ = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
    const s_ = lab.l - 0.0894841775 * lab.a - 1.2914855480 * lab.b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    return {
        r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        b: -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    };
}

export function oklabToOklch(lab: OklabColor): OklchColor {
    const c = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
    const h = c < 1e-6 ? 0 : normalizeHue(Math.atan2(lab.b, lab.a) * RAD_TO_DEG);
    return { l: lab.l, c, h };
}

export function oklchToOklab(lch: OklchColor): OklabColor {
    const rad = normalizeHue(lch.h) * DEG_TO_RAD;
    return {
        l: lch.l,
        a: lch.c * Math.cos(rad),
        b: lch.c * Math.sin(rad)
    };
}

export function srgbToOklab(rgb: RgbColor): OklabColor {
    return linearToOklab(srgbToLinear(rgb));
}

export function srgbToOklch(rgb: RgbColor): OklchColor {
    return oklabToOklch(srgbToOklab(rgb));
}

export function oklchToLinear(lch: OklchColor): LinearRgb {
    return oklabToLinear(oklchToOklab(lch));
}

export function deltaEOk(c1: OklabColor, c2: OklabColor): number {
    const dl = c1.l - c2.l;
    const da = c1.a - c2.a;
    const db = c1.b - c2.b;
    return Math.sqrt(dl * dl + da * da + db * db);
}

export function deltaEOklch(c1: OklchColor, c2: OklchColor): number {
    return deltaEOk(oklchToOklab(c1), oklchToOklab(c2));
}

/**
 * CSS Color 4 binary-search chroma reduction into sRGB gamut while holding lightness & hue constant.
 */
export function mapToSrgbGamut(lch: OklchColor): RgbColor {
    const l = clamp01(lch.l);
    if (l >= 0.9999) return { r: 255, g: 255, b: 255 };
    if (l <= 0.0001) return { r: 0, g: 0, b: 0 };

    const c = Math.max(0, lch.c);
    const h = normalizeHue(lch.h);

    const directLin = oklchToLinear({ l, c, h });
    if (isInSrgbGamut(directLin)) {
        return linearToSrgb(directLin);
    }

    let low = 0;
    let high = c;
    let bestLin = oklchToLinear({ l, c: 0, h });

    for (let i = 0; i < 18; i++) {
        const mid = (low + high) / 2;
        const candidateLin = oklchToLinear({ l, c: mid, h });
        if (isInSrgbGamut(candidateLin)) {
            bestLin = candidateLin;
            low = mid;
        } else {
            const clamped = {
                r: clamp01(candidateLin.r),
                g: clamp01(candidateLin.g),
                b: clamp01(candidateLin.b)
            };
            const dE = deltaEOk(linearToOklab(clamped), oklchToOklab({ l, c: mid, h }));
            if (dE < JND_OK && high - low < 0.002) {
                bestLin = clamped;
                break;
            }
            high = mid;
        }
        if (high - low < 0.0005) break;
    }

    return linearToSrgb(bestLin);
}

function rgbToHexInternal(rgb: RgbColor): string {
    const toHex = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function hexToOklch(hex: string): OklchColor | null {
    const cleaned = (hex || '').trim().replace(/^#/, '');
    let full = cleaned;
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
        full = `${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`;
    } else if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        return null;
    }
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return srgbToOklch({ r, g, b });
}

export function oklchToHex(lch: OklchColor): string {
    return rgbToHexInternal(mapToSrgbGamut(lch));
}

export function hueDistance(h1: number, h2: number): number {
    const diff = Math.abs(normalizeHue(h1) - normalizeHue(h2));
    return diff > 180 ? 360 - diff : diff;
}

/**
 * Estimates maximum in-gamut chroma at a given (L, h) in sRGB via fast binary search.
 */
export function maxSrgbChroma(l: number, h: number): number {
    const clampedL = clamp01(l);
    if (clampedL <= 0.001 || clampedL >= 0.999) return 0;
    const normH = normalizeHue(h);
    let low = 0;
    let high = 0.4;
    for (let i = 0; i < 14; i++) {
        const mid = (low + high) / 2;
        if (isInSrgbGamut(oklchToLinear({ l: clampedL, c: mid, h: normH }))) {
            low = mid;
        } else {
            high = mid;
        }
    }
    return low;
}

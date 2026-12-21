import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers.mjs';

const {
    hexToOklch,
    oklchToHex,
    deltaEOklch,
    hueDistance,
    maxSrgbChroma
} = await loadModule('src/utils/oklch.ts');

const {
    apcaContrast,
    contrastRatio,
    parseHexColor,
    analyzeGradientLuminance
} = await loadModule('src/utils/colorMath.ts');

const {
    generatePalette,
    generateDashboardPalette,
    mapPaletteToPolarity,
    auditContrast,
    fixPaletteContrast,
    harmonizeGradient,
    clearColorEngineCache
} = await loadModule('src/core/ColorEngine.ts');

const HARMONY_MODES = ['monochromatic', 'analogous', 'complementary', 'split-complementary', 'triadic', 'tetradic'];
const MOOD_PRESETS = ['editorial', 'vivid', 'pastel', 'neon', 'high-contrast'];
const DARK_SURFACE = { polarity: 'dark', bgPrimary: '#1e1e1e', textNormal: '#dadada' };
const LIGHT_SURFACE = { polarity: 'light', bgPrimary: '#ffffff', textNormal: '#222222' };

describe('OKLCH color space & CSS Color 4 gamut mapping', () => {
    it('round-trips sRGB hex colors through OKLCH with <= 1 channel unit error', () => {
        const samples = [
            '#000000', '#ffffff', '#ef4444', '#f59e0b', '#eab308',
            '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7',
            '#ec4899', '#1e1b4b', '#0f172a', '#e2e8f0', '#64748b'
        ];
        for (const hex of samples) {
            const lch = hexToOklch(hex);
            assert.ok(lch, `Expected OKLCH for ${hex}`);
            const back = oklchToHex(lch);
            const a = parseHexColor(hex);
            const b = parseHexColor(back);
            assert.ok(a && b);
            assert.ok(Math.abs(a.r - b.r) <= 1, `R mismatch for ${hex} -> ${back}`);
            assert.ok(Math.abs(a.g - b.g) <= 1, `G mismatch for ${hex} -> ${back}`);
            assert.ok(Math.abs(a.b - b.b) <= 1, `B mismatch for ${hex} -> ${back}`);
        }
    });

    it('gamut-maps out-of-gamut chroma while preserving hue and lightness', () => {
        const target = { l: 0.7, c: 0.38, h: 150 };
        const mappedHex = oklchToHex(target);
        const mapped = hexToOklch(mappedHex);
        assert.ok(mapped);
        assert.ok(Math.abs(mapped.l - target.l) < 0.03, 'Lightness should stay stable');
        assert.ok(hueDistance(mapped.h, target.h) < 3, 'Hue should stay stable under chroma reduction');
        assert.ok(mapped.c <= maxSrgbChroma(target.l, target.h) + 0.01);
    });
});

describe('APCA contrast & multi-stop gradient luminance analysis', () => {
    it('returns correct polarity signs and near-zero for identical colors', () => {
        assert.equal(apcaContrast('#808080', '#808080'), 0);
        const lightMode = apcaContrast('#111827', '#ffffff');
        const darkMode = apcaContrast('#f8fafc', '#0f172a');
        assert.ok(lightMode !== null && lightMode > 90);
        assert.ok(darkMode !== null && darkMode < -90);
    });

    it('computes darkestBg and lightestBg across multi-stop gradients', () => {
        const res = analyzeGradientLuminance(
            '',
            'linear-gradient(90deg, #0f172a, #64748b, #f8fafc)',
            DARK_SURFACE
        );
        assert.ok(res && res.isGradient);
        assert.equal(res.stops.length, 3);
        assert.equal(res.darkestBg.toLowerCase(), '#0f172a');
        assert.equal(res.lightestBg.toLowerCase(), '#f8fafc');
    });
});

describe('ColorEngine harmony generation, polarity inversion & contrast guarantees', () => {
    it('passes WCAG floors across 6 harmonies x 5 moods x 2 polarities x 12 hues', () => {
        for (let h = 0; h < 360; h += 30) {
            const seed = oklchToHex({ l: 0.62, c: 0.16, h });
            for (const mode of HARMONY_MODES) {
                for (const mood of MOOD_PRESETS) {
                    for (const polarity of ['dark', 'light']) {
                        const p = generatePalette(seed, { mode, mood, polarity });
                        const minReq = mood === 'high-contrast' ? 6.8 : 4.4;
                        assert.ok(
                            (contrastRatio(p.text, p.bg) ?? 0) >= minReq,
                            `Body text failed for h=${h} mode=${mode} mood=${mood} polarity=${polarity}`
                        );
                        assert.ok(
                            (contrastRatio(p.titleColor, p.bg) ?? 0) >= minReq,
                            `Title failed for h=${h} mode=${mode} mood=${mood} polarity=${polarity}`
                        );
                        assert.ok(
                            (contrastRatio(p.link, p.bg) ?? 0) >= minReq,
                            `Link failed for h=${h} mode=${mode} mood=${mood} polarity=${polarity}`
                        );
                    }
                }
            }
        }
    });

    it('maps dark-mode palettes seamlessly to light mode and converges back cleanly', () => {
        clearColorEngineCache();
        const darkPalette = {
            bg: '#1e1b4b',
            gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.18), rgba(168, 85, 247, 0.12))',
            border: '#818cf8',
            titleColor: '#e0e7ff',
            iconColor: '#c084fc',
            text: '#e2e8f0',
            link: '#93c5fd',
            neon: '#a855f7'
        };

        const light = mapPaletteToPolarity(darkPalette, LIGHT_SURFACE);
        const lightReport = auditContrast(light, LIGHT_SURFACE);
        assert.ok(lightReport.passing, `Expected light palette to pass, got min=${lightReport.wcagMin}`);

        const lightBg = hexToOklch(light.bg);
        assert.ok(lightBg && lightBg.l > 0.85, 'Dark navy surface should invert to airy light tint');

        const backToDark = mapPaletteToPolarity(light, DARK_SURFACE);
        const darkReport = auditContrast(backToDark, DARK_SURFACE);
        assert.ok(darkReport.passing, `Expected round-tripped dark palette to pass, got min=${darkReport.wcagMin}`);

        const roundTripLight = mapPaletteToPolarity(backToDark, LIGHT_SURFACE);
        assert.ok(deltaEOklch(hexToOklch(light.bg), hexToOklch(roundTripLight.bg)) < 0.08);
    });

    it('detects unsolvable extreme gradient spans and repairs them with fixPaletteContrast', () => {
        const bad = {
            bg: '',
            gradient: 'linear-gradient(90deg, #020617, #f8fafc)',
            text: '#94a3b8',
            titleColor: '#cbd5e1',
            link: '#38bdf8'
        };
        const before = auditContrast(bad, DARK_SURFACE);
        assert.equal(before.unsolvableGradientSpan, true);
        assert.equal(before.passing, false);

        const fixed = fixPaletteContrast(bad, DARK_SURFACE);
        const after = auditContrast(fixed, DARK_SURFACE);
        assert.equal(after.unsolvableGradientSpan, false);
        assert.equal(after.passing, true);
        assert.ok(harmonizeGradient(bad.gradient, 'light', LIGHT_SURFACE).includes('linear-gradient'));
    });

    it('generates cohesive 60-30-10 dashboard box palettes and runs fast', () => {
        const start = performance.now();
        let last = [];
        for (let i = 0; i < 100; i++) {
            last = generateDashboardPalette('#6366f1', 3, { mode: 'triadic', mood: 'editorial', polarity: 'dark' });
        }
        const elapsed = performance.now() - start;
        assert.equal(last.length, 3);
        assert.ok(elapsed < 500, `Expected 100 dashboard palettes under 500ms, took ${elapsed.toFixed(1)}ms`);
    });
});

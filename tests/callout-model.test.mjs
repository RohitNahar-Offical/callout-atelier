/**
 * Behavioral tests for CalloutModel, GridMatrix, and colorMath (pure, zero Obsidian imports).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers.mjs';

const {
    buildLayoutMarkdown,
    createDefaultDraft,
    parseSingleCalloutMarkdown,
    serializeSingleCalloutMarkdown,
    parseMultiCalloutMarkdown,
    serializeMultiCalloutMarkdown
} = await loadModule('src/core/CalloutModel.ts');

const {
    initGridMatrix,
    resizeGridMatrix,
    mergeGridCells,
    splitGridArea,
    layoutToGridState,
    gridStateToLayout,
    doesGridMatchLayout
} = await loadModule('src/core/GridMatrix.ts');

const {
    parseHexColor,
    relativeLuminance,
    contrastRatio,
    pickReadableTextColor,
    adjustColorForContrast,
    estimateEffectiveBg,
    parseGradientCss,
    composeGradientCss,
    serializeGradientValue
} = await loadModule('src/utils/colorMath.ts');

const { DEFAULT_SETTINGS } = await loadModule('src/constants.ts');

describe('CalloutModel single callout parse/serialize & Smart Diff', () => {
    it('round-trips leading/trailing metadata and collapsible fold markers (+ and -)', () => {
        const leadingMd = '> [!tip]+ (bg:#064e3b, compact, col:2) Architecture Notes\n> Line 1\n> Line 2';
        const parsedLeading = parseSingleCalloutMarkdown(leadingMd, DEFAULT_SETTINGS);
        assert.ok(parsedLeading);
        assert.equal(parsedLeading.type, 'tip');
        assert.equal(parsedLeading.fold, '+');
        assert.equal(parsedLeading.title, 'Architecture Notes');
        assert.equal(parsedLeading.bgColor, '#064e3b');
        assert.equal(parsedLeading.compact, true);
        assert.equal(parsedLeading.colCount, 2);
        assert.equal(parsedLeading.content, 'Line 1\nLine 2');

        const serializedLeading = serializeSingleCalloutMarkdown(parsedLeading, DEFAULT_SETTINGS);
        const reparsedLeading = parseSingleCalloutMarkdown(serializedLeading, DEFAULT_SETTINGS);
        assert.deepEqual(reparsedLeading, parsedLeading);

        const trailingMd = '> [!warning]- Watch Out (border:red, no-icon)\n> Careful here';
        const parsedTrailing = parseSingleCalloutMarkdown(trailingMd, DEFAULT_SETTINGS);
        assert.ok(parsedTrailing);
        assert.equal(parsedTrailing.fold, '-');
        assert.equal(parsedTrailing.title, 'Watch Out');
        assert.equal(parsedTrailing.borderColor, '#e74c3c');
        assert.equal(parsedTrailing.noIcon, true);
    });

    it('uses Smart Diff to omit default values on standard and custom preset callouts', () => {
        const defaultNote = createDefaultDraft({ type: 'note', title: 'Plain Note', content: 'Body' });
        const serializedNote = serializeSingleCalloutMarkdown(defaultNote, DEFAULT_SETTINGS);
        assert.equal(serializedNote, '> [!note] Plain Note\n> Body');

        const glassMd = '> [!core-insight] Studio Note\n> Clean body';
        const parsedGlass = parseSingleCalloutMarkdown(glassMd, DEFAULT_SETTINGS);
        assert.ok(parsedGlass);
        const serializedGlass = serializeSingleCalloutMarkdown(parsedGlass, DEFAULT_SETTINGS);
        assert.equal(serializedGlass, '> [!core-insight] Studio Note\n> Clean body');
    });

    it('round-trips inline pill serialization with overrides', () => {
        const draft = createDefaultDraft({
            type: 'status-verified',
            title: 'Shipped',
            bgColor: '#064e3b',
            borderColor: '#10b981',
            textColor: '#ecfdf5',
            titleColor: '#a7f3d0',
            iconColor: '#34d399',
            iconName: 'check-circle-2',
            neon: '#10b981',
            fontSize: 2,
            borderWidth: '1.5px',
            borderStyle: 'solid',
            borderRadius: '999px',
            compact: true
        });
        const pillMd = serializeSingleCalloutMarkdown(draft, DEFAULT_SETTINGS, { inline: true });
        assert.equal(pillMd, '[!status-verified (compact): Shipped]');
    });

    it('preserves explicit bg override and keeps inherited gradient cleared across Smart Diff round-trip', () => {
        const input = '> [!core-insight] (bg:#1e1b4b) Override\n> Body';
        const firstPass = parseSingleCalloutMarkdown(input, DEFAULT_SETTINGS);
        assert.ok(firstPass);
        assert.equal(firstPass.bgColor, '#1e1b4b');
        assert.equal(firstPass.gradient, '');

        const serialized = serializeSingleCalloutMarkdown(firstPass, DEFAULT_SETTINGS);
        assert.equal(serialized, input);

        const secondPass = parseSingleCalloutMarkdown(serialized, DEFAULT_SETTINGS);
        assert.ok(secondPass);
        assert.equal(secondPass.bgColor, '#1e1b4b');
        assert.equal(secondPass.gradient, '');
    });
});

describe('CalloutModel multi-callout & GridMatrix round-trips', () => {
    it('preserves (layoutName) without posTokens when dashboard still matches layout, and emits posTokens when grid diverges', () => {
        const editorial = DEFAULT_SETTINGS.customLayouts.find(l => l.name === 'note-overview');
        assert.ok(editorial);

        const state = layoutToGridState(editorial);
        assert.equal(doesGridMatchLayout(state.cols, state.rows, state.areas, editorial), true);

        const matchingMd = serializeMultiCalloutMarkdown({
            areas: state.areas,
            cols: state.cols,
            rows: state.rows,
            layoutName: editorial.name,
            settings: DEFAULT_SETTINGS
        });

        assert.ok(matchingMd.startsWith('> [!multi-callout] (note-overview)\n'));
        // Must NOT emit posTokens like 1-2:2:1 or 1:2:2 when preserving (note-overview)
        assert.equal(/\b\d+(?:-\d+)?:\d+:\d+(?:-\d+)?\b/.test(matchingMd), false);

        const parsedBack = parseMultiCalloutMarkdown(matchingMd, DEFAULT_SETTINGS);
        assert.ok(parsedBack);
        assert.equal(parsedBack.layoutName, 'note-overview');
        assert.equal(parsedBack.areas.length, 3);
        assert.equal(parsedBack.areas[0].minCol, 0);
        assert.equal(parsedBack.areas[0].maxCol, 1);

        // Diverge grid by resizing to 3 columns -> must drop (note-overview) and emit posTokens
        const diverged = resizeGridMatrix(state, 2, 3);
        assert.equal(doesGridMatchLayout(diverged.cols, diverged.rows, diverged.areas, editorial), false);

        const divergedMd = serializeMultiCalloutMarkdown({
            areas: diverged.areas,
            cols: diverged.cols,
            rows: diverged.rows,
            layoutName: editorial.name,
            settings: DEFAULT_SETTINGS
        });

        assert.ok(divergedMd.startsWith('> [!multi-callout]\n'));
        assert.equal(divergedMd.includes('(note-overview)'), false);
        assert.ok(/\b1-2:3:1\b/.test(divergedMd), 'diverged grid should emit explicit posTokens');
    });

    it('supports initGridMatrix, mergeGridCells, splitGridArea, resizeGridMatrix, and gridStateToLayout', () => {
        const initial = initGridMatrix(2, 2, 'Hello');
        assert.equal(initial.rows, 2);
        assert.equal(initial.cols, 2);
        assert.equal(initial.areas.length, 4);
        assert.equal(initial.areas[0].content, 'Hello');

        // Merge top row (0,0) to (0,1)
        const merged = mergeGridCells(initial, { r: 0, c: 0 }, { r: 0, c: 1 }, 'area1');
        assert.equal(merged.areas.length, 3);
        assert.equal(merged.areas[0].minRow, 0);
        assert.equal(merged.areas[0].maxRow, 0);
        assert.equal(merged.areas[0].minCol, 0);
        assert.equal(merged.areas[0].maxCol, 1);

        // Convert to CustomLayout and back
        const layout = gridStateToLayout(merged, 'custom-bento', true);
        assert.equal(layout.cols, 2);
        assert.equal(layout.rows, 2);
        assert.equal(layout.gridAreas, '"area1 area1" "area2 area3"');
        assert.equal(layout.showInCommandPalette, true);
        assert.equal(doesGridMatchLayout(merged.cols, merged.rows, merged.areas, layout), true);

        // Split merged top row back into 1x1 cells
        const split = splitGridArea(merged, 'area1');
        assert.equal(split.areas.length, 4);
        assert.equal(doesGridMatchLayout(split.cols, split.rows, split.areas, layout), false);

        // Resize to 3x3
        const expanded = resizeGridMatrix(split, 3, 3);
        assert.equal(expanded.rows, 3);
        assert.equal(expanded.cols, 3);
        assert.equal(expanded.areas.length, 9);
    });

    it('resizeGridMatrix preserves surviving area5 without ID collisions or overlaps across 3x3 -> 2x2 -> 3x3', () => {
        const g3 = initGridMatrix(3, 3);
        const area5Orig = g3.areas.find(a => a.id === 'area5');
        assert.ok(area5Orig);
        area5Orig.title = 'Custom Center';
        area5Orig.content = 'Keep me intact';
        area5Orig.bgColor = '#123456';

        // Shrink 3x3 -> 2x2: area5 lives at (1,1) which is inside 2x2, so it survives
        const g2 = resizeGridMatrix(g3, 2, 2);
        assert.equal(g2.rows, 2);
        assert.equal(g2.cols, 2);
        assert.equal(g2.areas.length, 4);
        const surviving5 = g2.areas.find(a => a.id === 'area5');
        assert.ok(surviving5);
        assert.equal(surviving5.title, 'Custom Center');
        assert.equal(surviving5.content, 'Keep me intact');
        assert.equal(surviving5.bgColor, '#123456');

        // Expand back 2x2 -> 3x3: must not collide with surviving area5 or produce duplicate areaIds
        const g3Again = resizeGridMatrix(g2, 3, 3);
        assert.equal(g3Again.rows, 3);
        assert.equal(g3Again.cols, 3);
        assert.equal(g3Again.areas.length, 9);

        const ids = g3Again.areas.map(a => a.id);
        assert.equal(new Set(ids).size, 9, 'Every cell area must have a unique id');

        const stillArea5 = g3Again.areas.find(a => a.id === 'area5');
        assert.ok(stillArea5);
        assert.equal(stillArea5.title, 'Custom Center');
        assert.equal(stillArea5.content, 'Keep me intact');
        assert.equal(stillArea5.bgColor, '#123456');

        // Verify matrix references match unique areas with no overlaps
        const seenMatrixIds = new Set();
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                const cellId = g3Again.matrix[r][c];
                assert.equal(seenMatrixIds.has(cellId), false, `Duplicate cell assignment for ${cellId}`);
                seenMatrixIds.add(cellId);
            }
        }
        assert.equal(seenMatrixIds.size, 9);
    });

    it('parseMultiCalloutMarkdown expands maxCol via span:2 without creating a synthetic box in column 2', () => {
        const md = [
            '> [!multi-callout]',
            '>',
            '>> [!info] (1:3:1, span:2) Wide',
            '>> Spans first two columns',
            '>',
            '>> [!tip] (3:3:1) Side',
            '>> Third column'
        ].join('\n');

        const parsed = parseMultiCalloutMarkdown(md, DEFAULT_SETTINGS);
        assert.ok(parsed);
        assert.equal(parsed.cols, 3);
        assert.equal(parsed.rows, 1);
        assert.equal(parsed.areas.length, 2, 'Should have only the 2 authored boxes, no synthetic box in col 2');
        assert.equal(parsed.areas[0].minCol, 0);
        assert.equal(parsed.areas[0].maxCol, 1);
        assert.equal(parsed.areas[1].minCol, 2);
        assert.equal(parsed.areas[1].maxCol, 2);
        assert.deepEqual(parsed.matrix, [['area1', 'area1', 'area2']]);
    });
});

describe('colorMath pure WCAG contrast & gradient helpers', () => {
    it('parses 3-digit and 6-digit hex colors and computes relativeLuminance & contrastRatio', () => {
        assert.deepEqual(parseHexColor('#fff'), { r: 255, g: 255, b: 255 });
        assert.deepEqual(parseHexColor('0f172a'), { r: 15, g: 23, b: 42 });
        assert.equal(parseHexColor('not-hex'), null);

        assert.equal(relativeLuminance('#000000'), 0);
        assert.equal(relativeLuminance('#ffffff'), 1);

        const maxContrast = contrastRatio('#ffffff', '#000000');
        assert.ok(maxContrast !== null && Math.abs(maxContrast - 21) < 0.01);
        assert.equal(contrastRatio('var(--accent)', '#000000'), null);
    });

    it('pickReadableTextColor picks >=4.5:1 slate color for light and dark backgrounds', () => {
        const onDark = pickReadableTextColor('#0f172a');
        assert.equal(onDark, '#f8fafc');
        assert.ok((contrastRatio(onDark, '#0f172a') ?? 0) >= 4.5);

        const onLight = pickReadableTextColor('#fef3c7');
        assert.equal(onLight, '#0f172a');
        assert.ok((contrastRatio(onLight, '#fef3c7') ?? 0) >= 4.5);
    });

    it('adjustColorForContrast preserves hue and leaves passing colors unchanged', () => {
        // Already passing -> unchanged
        const passing = adjustColorForContrast('#38bdf8', '#0f172a');
        assert.equal(passing.toLowerCase(), '#38bdf8');

        // Low-contrast purple on dark navy -> lightened purple (not flat white/black), >= 4.5:1
        const adjustedDark = adjustColorForContrast('#4c1d95', '#1e1b4b');
        assert.ok((contrastRatio(adjustedDark, '#1e1b4b') ?? 0) >= 4.5);
        assert.notEqual(adjustedDark.toLowerCase(), '#f8fafc');
        assert.notEqual(adjustedDark.toLowerCase(), '#0f172a');
        const darkRgb = parseHexColor(adjustedDark);
        assert.ok(darkRgb && darkRgb.b > darkRgb.g, 'Adjusted purple should preserve cool purple hue');

        // Low-contrast amber on white -> darkened amber (not flat black), >= 4.5:1
        const adjustedLight = adjustColorForContrast('#fbbf24', '#ffffff');
        assert.ok((contrastRatio(adjustedLight, '#ffffff') ?? 0) >= 4.5);
        assert.notEqual(adjustedLight.toLowerCase(), '#0f172a');
        const lightRgb = parseHexColor(adjustedLight);
        assert.ok(lightRgb && lightRgb.r > lightRgb.b, 'Adjusted amber should preserve warm hue');
    });

    it('estimateEffectiveBg blends BG_TINT_OPACITY over dark/light surfaces, parses rgba() gradients, and returns null for unresolvable CSS keywords', () => {
        // Pure #ffffff at 15% opacity over dark surface #1e1e1e (30,30,30): round(255*0.15 + 30*0.85) = 64 (#404040)
        assert.equal(estimateEffectiveBg('#ffffff', '', true), '#404040');
        // Pure #000000 at 15% opacity over light surface #ffffff (255,255,255): round(0*0.15 + 255*0.85) = 217 (#d9d9d9)
        assert.equal(estimateEffectiveBg('#000000', '', false), '#d9d9d9');

        // Named color lookup
        assert.equal(
            estimateEffectiveBg('brand', '', true, {}, [{ name: 'brand', hex: '#ffffff' }]),
            '#404040'
        );

        // Gradient with rgba() stops
        const gradBg = estimateEffectiveBg(
            '',
            'linear-gradient(135deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.2) 100%)',
            true
        );
        assert.ok(gradBg && /^#[0-9a-f]{6}$/i.test(gradBg));

        // Unresolvable CSS keywords or vars return null
        assert.equal(estimateEffectiveBg('rebeccapurple', '', true), null);
        assert.equal(estimateEffectiveBg('var(--background-secondary)', '', true), null);
        assert.equal(estimateEffectiveBg('', '', true), null);
    });

    it('round-trips linear, radial, and conic gradients cleanly', () => {
        const linear = parseGradientCss('red-blue');
        assert.deepEqual(linear, { mode: 'linear', angle: 90, stops: ['red', 'blue'] });
        assert.equal(serializeGradientValue(linear), 'red-blue');
        assert.equal(
            composeGradientCss(linear, { red: '#e74c3c', blue: '#3498db' }),
            'linear-gradient(90deg, #e74c3c, #3498db)'
        );

        const radial = parseGradientCss('radial-gradient(circle, #f472b6, #818cf8)');
        assert.equal(radial.mode, 'radial');
        assert.deepEqual(radial.stops, ['#f472b6', '#818cf8']);
        assert.equal(composeGradientCss(radial), 'radial-gradient(circle, #f472b6, #818cf8)');

        const conic = parseGradientCss('conic-gradient(from 45deg, #111111, #eeeeee)');
        assert.equal(conic.mode, 'conic');
        assert.equal(conic.angle, 45);
        assert.equal(serializeGradientValue(conic), 'conic-gradient(from 45deg, #111111, #eeeeee)');
    });
});

describe('Short-syntax multi-callout build/parse/Smart Diff round-trips', () => {
    it('buildLayoutMarkdown emits short syntax by default and full inline metadata when portable: true', () => {
        const overview = DEFAULT_SETTINGS.customLayouts.find(l => l.name === 'note-overview');
        assert.ok(overview);

        const shortMd = buildLayoutMarkdown(overview);
        assert.ok(shortMd.startsWith('> [!multi-callout] (note-overview)'));
        assert.ok(shortMd.includes('>> [!info] Core Thesis'));
        assert.equal(shortMd.includes('bg:#1e1b4b'), false, 'short syntax must omit duplicated box style props');

        const portableMd = buildLayoutMarkdown(overview, { portable: true });
        assert.ok(portableMd.includes('gradient:linear-gradient'), 'portable syntax must embed full inline metadata');
        assert.ok(portableMd.includes('border:#818cf8'));
        assert.ok(portableMd.includes('bg:#064e3b'));
    });

    it('parseMultiCalloutMarkdown hydrates short syntax from layout.boxes[] and Smart Diff emits only single-field edits', () => {
        const overview = DEFAULT_SETTINGS.customLayouts.find(l => l.name === 'note-overview');
        assert.ok(overview);

        const shortMd = buildLayoutMarkdown(overview);
        const parsed = parseMultiCalloutMarkdown(shortMd, DEFAULT_SETTINGS);
        assert.ok(parsed);
        assert.equal(parsed.layoutName, 'note-overview');
        assert.equal(parsed.areas.length, 3);
        assert.equal(parsed.areas[0].bgColor, '#1e1b4b');
        assert.equal(parsed.areas[0].borderColor, '#818cf8');
        assert.equal(parsed.areas[0].iconName, 'sparkles');
        assert.equal(parsed.areas[0].compact, true);
        assert.ok(parsed.areas[0].gradient?.includes('linear-gradient'));

        // Edit just ONE field on area1 -> only that override is emitted inline
        parsed.areas[0].titleColor = '#ff0000';
        const reserialized = serializeMultiCalloutMarkdown({
            areas: parsed.areas,
            cols: parsed.cols,
            rows: parsed.rows,
            layoutName: parsed.layoutName,
            settings: DEFAULT_SETTINGS
        });
        assert.ok(reserialized.includes('>> [!info] (title:#ff0000) Core Thesis'));
        assert.ok(reserialized.includes('>> [!tip] Key Takeaways'));
        assert.ok(reserialized.includes('>> [!note] Related Links'));

        // Portable serialization embeds full style metadata
        const portable = serializeMultiCalloutMarkdown({
            areas: parsed.areas,
            cols: parsed.cols,
            rows: parsed.rows,
            layoutName: parsed.layoutName,
            settings: DEFAULT_SETTINGS,
            portable: true
        });
        assert.ok(portable.includes('gradient:linear-gradient'));
        assert.ok(portable.includes('bg:#064e3b'));

        // Clearing inherited gradient with solid bg survives round-trip
        parsed.areas[0].gradient = '';
        parsed.areas[0].titleColor = '';
        const solidMd = serializeMultiCalloutMarkdown({
            areas: parsed.areas,
            cols: parsed.cols,
            rows: parsed.rows,
            layoutName: parsed.layoutName,
            settings: DEFAULT_SETTINGS
        });
        const reparsedSolid = parseMultiCalloutMarkdown(solidMd, DEFAULT_SETTINGS);
        assert.ok(reparsedSolid);
        assert.equal(reparsedSolid.areas[0].bgColor, '#1e1b4b');
        assert.equal(reparsedSolid.areas[0].gradient, '');
    });

    it('handles explicit style:<layout>.<boxId>, legacy alias, and extra 4th panel gracefully', () => {
        const md = [
            '> [!multi-callout] (editorial-bento)',
            '>',
            '>> [!tip] (style:note-overview.area3) Reordered Panel',
            '>> Body',
            '>',
            '>> [!note] Panel 2',
            '>> Body',
            '>',
            '>> [!note] Panel 3',
            '>> Body',
            '>',
            '>> [!warning] Extra Panel 4',
            '>> Extra body'
        ].join('\n');

        const parsed = parseMultiCalloutMarkdown(md, DEFAULT_SETTINGS);
        assert.ok(parsed);
        assert.equal(parsed.areas[0].bgColor, '#172554', 'explicit style:note-overview.area3 must win over position');
        assert.equal(parsed.areas[1].bgColor, '#064e3b', 'legacy alias editorial-bento resolves note-overview area2');
        assert.equal(parsed.areas[3].type, 'warning', 'extra 4th panel parses cleanly without crashing');
    });

    it('does not emit false bg:#448aff/border:#448aff diffs when a layout box omits bgColor and borderColor', () => {
        const settings = structuredClone(DEFAULT_SETTINGS);
        settings.customLayouts.push({
            name: 'plain-grid',
            cols: 2,
            rows: 1,
            gridAreas: '"area1 area2"',
            boxes: [
                { id: 'area1', type: 'note', title: 'Plain 1', content: 'A' },
                { id: 'area2', type: 'tip', title: 'Plain 2', content: 'B' }
            ]
        });
        const layout = settings.customLayouts[settings.customLayouts.length - 1];
        const shortMd = buildLayoutMarkdown(layout);
        const parsed = parseMultiCalloutMarkdown(shortMd, settings);
        assert.ok(parsed);

        const reserialized = serializeMultiCalloutMarkdown({
            areas: parsed.areas,
            cols: parsed.cols,
            rows: parsed.rows,
            layoutName: parsed.layoutName,
            settings
        });
        assert.equal(reserialized.includes('bg:#448aff'), false, 'must not emit false default bg diff');
        assert.equal(reserialized.includes('border:#448aff'), false, 'must not emit false default border diff');
        assert.ok(reserialized.includes('>> [!note] Plain 1'));
        assert.ok(reserialized.includes('>> [!tip] Plain 2'));
    });

    it('emits style:none when editing a panel changes its type, turns off a box flag, or clears an inherited color', () => {
        const overview = DEFAULT_SETTINGS.customLayouts.find(l => l.name === 'note-overview');
        assert.ok(overview);

        // 1. Change panel 1 type from info -> warning (reset to warning defaults)
        const parsedTypeChange = parseMultiCalloutMarkdown(buildLayoutMarkdown(overview), DEFAULT_SETTINGS);
        assert.ok(parsedTypeChange);
        parsedTypeChange.areas[0].type = 'warning';
        parsedTypeChange.areas[0].bgColor = '#ff9100';
        parsedTypeChange.areas[0].borderColor = '#ff9100';
        parsedTypeChange.areas[0].iconColor = '';
        parsedTypeChange.areas[0].linkColor = '';
        parsedTypeChange.areas[0].gradient = '';
        parsedTypeChange.areas[0].iconName = 'alert-triangle';
        parsedTypeChange.areas[0].fontSize = 3;
        parsedTypeChange.areas[0].borderWidth = '1px';
        parsedTypeChange.areas[0].borderRadius = '8px';
        parsedTypeChange.areas[0].compact = false;
        parsedTypeChange.areas[0].titleCenter = false;

        const mdTypeChange = serializeMultiCalloutMarkdown({
            areas: parsedTypeChange.areas,
            cols: parsedTypeChange.cols,
            rows: parsedTypeChange.rows,
            layoutName: parsedTypeChange.layoutName,
            settings: DEFAULT_SETTINGS
        });
        assert.ok(mdTypeChange.includes('>> [!warning] (style:none) Core Thesis'), `expected style:none, got:\n${mdTypeChange}`);
        // Other untouched panels stay pure short syntax!
        assert.ok(mdTypeChange.includes('>> [!tip] Key Takeaways'));
        assert.ok(mdTypeChange.includes('>> [!note] Related Links'));

        const reparsedType = parseMultiCalloutMarkdown(mdTypeChange, DEFAULT_SETTINGS);
        assert.ok(reparsedType);
        assert.equal(reparsedType.areas[0].type, 'warning');
        assert.equal(reparsedType.areas[0].compact, false);
        assert.equal(reparsedType.areas[0].titleCenter, false);
        assert.equal(reparsedType.areas[0].iconColor, '');
        assert.equal(reparsedType.areas[0].gradient, undefined);

        // 2. Switch panel 1 to a custom preset (core-insight)
        const parsedPreset = parseMultiCalloutMarkdown(buildLayoutMarkdown(overview), DEFAULT_SETTINGS);
        assert.ok(parsedPreset);
        parsedPreset.areas[0].type = 'core-insight';
        parsedPreset.areas[0].bgColor = '#1e1b4b';
        parsedPreset.areas[0].borderColor = '#818cf8';
        parsedPreset.areas[0].textColor = '#e2e8f0';
        parsedPreset.areas[0].titleColor = '#e0e7ff';
        parsedPreset.areas[0].linkColor = '#a5b4fc';
        parsedPreset.areas[0].iconColor = '#c084fc';
        parsedPreset.areas[0].iconName = 'sparkles';
        parsedPreset.areas[0].fontSize = 3;
        parsedPreset.areas[0].compact = false;
        parsedPreset.areas[0].titleCenter = true;

        const mdPreset = serializeMultiCalloutMarkdown({
            areas: parsedPreset.areas,
            cols: parsedPreset.cols,
            rows: parsedPreset.rows,
            layoutName: parsedPreset.layoutName,
            settings: DEFAULT_SETTINGS
        });
        assert.ok(mdPreset.includes('style:none'));
        const reparsedPreset = parseMultiCalloutMarkdown(mdPreset, DEFAULT_SETTINGS);
        assert.ok(reparsedPreset);
        assert.equal(reparsedPreset.areas[0].type, 'core-insight');
        assert.equal(reparsedPreset.areas[0].compact, false);
        assert.equal(reparsedPreset.areas[0].textColor, '#e2e8f0');

        // 3. Turn off compact on panel 1 while keeping type=info -> compact stays false
        const parsedFlagOff = parseMultiCalloutMarkdown(buildLayoutMarkdown(overview), DEFAULT_SETTINGS);
        assert.ok(parsedFlagOff);
        parsedFlagOff.areas[0].compact = false;
        const mdFlagOff = serializeMultiCalloutMarkdown({
            areas: parsedFlagOff.areas,
            cols: parsedFlagOff.cols,
            rows: parsedFlagOff.rows,
            layoutName: parsedFlagOff.layoutName,
            settings: DEFAULT_SETTINGS
        });
        assert.ok(mdFlagOff.includes('style:none'));
        const reparsedFlagOff = parseMultiCalloutMarkdown(mdFlagOff, DEFAULT_SETTINGS);
        assert.ok(reparsedFlagOff);
        assert.equal(reparsedFlagOff.areas[0].compact, false);
        assert.equal(reparsedFlagOff.areas[0].titleCenter, true);
        assert.equal(reparsedFlagOff.areas[0].borderColor, '#818cf8');
    });
});

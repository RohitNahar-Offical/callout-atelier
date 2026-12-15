/**
 * utils.ts — colour resolution, unit handling and the parenthesis-aware splitter.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule, PALETTE } from './helpers.mjs';

const {
    toPx,
    neonStyles,
    smartSplit,
    resolveColor,
    isValidHex,
    normalizeHex,
    createTransparentBg,
    isCssGradient,
    resolveGradientCss,
    findCalloutBlockAtCursor,
    isCursorInMultiCallout,
    MULTI_CALLOUT_HEADER_RE,
    SINGLE_CALLOUT_HEADER_RE,
    SUB_CALLOUT_HEADER_RE,
    normalizeCalloutFold,
    stripMultiCalloutContentLine
} = await loadModule('src/utils.ts');

describe('toPx', () => {
    test('appends px to a bare number', () => {
        assert.equal(toPx('4'), '4px');
        assert.equal(toPx(20), '20px');
        assert.equal(toPx('1.5'), '1.5px');
    });

    test('leaves a value that already has a unit alone — the 4pxpx bug', () => {
        assert.equal(toPx('4px'), '4px');
        assert.equal(toPx('2em'), '2em');
        assert.equal(toPx('50%'), '50%');
    });

    test('empty input stays empty', () => {
        assert.equal(toPx(''), '');
        assert.equal(toPx('   '), '');
    });
});

describe('neonStyles', () => {
    test('produces a border and a two-part outer glow', () => {
        const props = neonStyles('#00f2ff');
        assert.equal(props['--sc-neon-border'], '2px solid #00f2ff');
        assert.doesNotMatch(props['--sc-neon-shadow'], /inset/);
        assert.match(props['--sc-neon-shadow'], /0 0 6px 1px.*0 0 14px 3px/);
    });

    test('builds the glow with color-mix, not by concatenating hex alpha', () => {
        // '#f00' + '40' used to yield '#f0040', which is not a colour
        const shadow = neonStyles('#f00')['--sc-neon-shadow'];
        assert.match(shadow, /color-mix/);
        assert.doesNotMatch(shadow, /#f0040/);
    });

    test('works for a bare CSS keyword, which the old build silently dropped', () => {
        const shadow = neonStyles('rebeccapurple')['--sc-neon-shadow'];
        assert.match(shadow, /color-mix\(in srgb, rebeccapurple/);
    });
});

describe('smartSplit', () => {
    test('splits on top-level commas', () => {
        assert.deepEqual(smartSplit('bg:red, compact, col:2'), ['bg:red', 'compact', 'col:2']);
    });

    test('does not split inside parentheses — grouped values stay whole', () => {
        assert.deepEqual(smartSplit('text:(white, dark-border), bg:red'), [
            'text:(white, dark-border)',
            'bg:red',
        ]);
    });

    test('drops empty segments', () => {
        assert.deepEqual(smartSplit('bg:red,,compact'), ['bg:red', 'compact']);
    });
});

describe('resolveColor', () => {
    test('matches the standard palette regardless of case', () => {
        assert.equal(resolveColor('RED', PALETTE, []), '#e74c3c');
    });

    test('custom colours take part too', () => {
        assert.equal(resolveColor('brand', PALETTE, [{ name: 'Brand', hex: '#1a73e8' }]), '#1a73e8');
    });

    test('an unrecognised value passes through untouched', () => {
        assert.equal(resolveColor('#abcdef', PALETTE, []), '#abcdef');
        assert.equal(resolveColor('none', PALETTE, []), 'none');
    });
});

describe('hex helpers', () => {
    test('isValidHex accepts 3 and 6 digit forms with or without hash', () => {
        assert.equal(isValidHex('#fff'), true);
        assert.equal(isValidHex('#ffffff'), true);
        assert.equal(isValidHex('fff'), true);
        assert.equal(isValidHex('ffffff'), true);
        assert.equal(isValidHex('#gggggg'), false);
        assert.equal(isValidHex('gggggg'), false);
    });

    test('normalizeHex expands the short form and uppercases', () => {
        assert.equal(normalizeHex('#abc'), '#AABBCC');
        assert.equal(normalizeHex('abcdef'), '#ABCDEF');
    });
});

describe('createTransparentBg', () => {
    test('is the 15%-style tint that surprises people about bg:', () => {
        assert.equal(createTransparentBg('#ff0000', 15), 'color-mix(in srgb, #ff0000 15%, transparent)');
    });
});

describe('isCssGradient', () => {
    test('recognises the finished form a saved style stores', () => {
        assert.equal(isCssGradient('linear-gradient(90deg, #a1b2c3, #d4e5f6)'), true);
        assert.equal(isCssGradient('  radial-gradient(circle, red, blue)'), true);
        assert.equal(isCssGradient('repeating-linear-gradient(45deg, red, blue)'), true);
    });

    test('the inline c1-c2 shorthand is not one, so it still gets resolved and composed', () => {
        assert.equal(isCssGradient('blue-purple'), false);
        assert.equal(isCssGradient('#667eea-#764ba2'), false);
    });

    test('a plain colour is not one', () => {
        assert.equal(isCssGradient('#e74c3c'), false);
        assert.equal(isCssGradient('red'), false);
        assert.equal(isCssGradient(''), false);
    });
});

describe('resolveGradientCss', () => {
    test('preserves full CSS linear, radial, and conic gradients untouched', () => {
        assert.equal(resolveGradientCss('  conic-gradient(from 45deg, #ff0000, #00ff00, #0000ff) '), 'conic-gradient(from 45deg, #ff0000, #00ff00, #0000ff)');
        assert.equal(resolveGradientCss('radial-gradient(circle, red, blue)'), 'radial-gradient(circle, red, blue)');
    });

    test('composes 2 and 3+ hyphenated stops while resolving palette colors', () => {
        assert.equal(resolveGradientCss('red-blue', PALETTE), 'linear-gradient(90deg, #e74c3c, #3498db)');
        assert.equal(resolveGradientCss('red-lavender-blue', PALETTE, [{ name: 'lavender', hex: '#9b59b6' }]), 'linear-gradient(90deg, #e74c3c, #9b59b6, #3498db)');
    });

    test('returns null on empty or single-color inputs', () => {
        assert.equal(resolveGradientCss(''), null);
        assert.equal(resolveGradientCss('#448aff'), null);
    });
});

function makeMockEditor(lines, cursorLine, selection = '') {
    return {
        getSelection: () => selection,
        getCursor: () => ({ line: cursorLine, ch: 0 }),
        lineCount: () => lines.length,
        getLine: (idx) => lines[idx]
    };
}

describe('multi-callout cursor detection and sub-callout parsing helpers', () => {
    const docLines = [
        'Some intro paragraph',
        '',
        '> [!multi-callout]',
        '> > [!info] (1:2) Left Box',
        '> > Content inside left box',
        '>',
        '>> [!tip] (2:2) Right Box',
        '>> Content inside right box',
        '',
        '> [!note] Standalone single callout',
        '> Standalone body'
    ];

    test('isCursorInMultiCallout detects header, separator, spaced nested header, and body lines', () => {
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 2)), true);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 3)), true);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 4)), true);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 5)), true);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 6)), true);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 7)), true);
    });

    test('isCursorInMultiCallout returns false outside multi-callout or inside standalone callout', () => {
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 0)), false);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 1)), false);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 8)), false);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 9)), false);
        assert.equal(isCursorInMultiCallout(makeMockEditor(docLines, 10)), false);
    });

    test('findCalloutBlockAtCursor returns exact multi-callout line span from any inner line', () => {
        const block = findCalloutBlockAtCursor(makeMockEditor(docLines, 4), MULTI_CALLOUT_HEADER_RE);
        assert.ok(block);
        assert.equal(block.from.line, 2);
        assert.equal(block.to.line, 7);
        assert.equal(block.text.split('\n').length, 6);
    });

    test('SUB_CALLOUT_HEADER_RE matches both `>> [!info]` and `> > [!info]`', () => {
        const spaced = '> > [!info] (1:2) Left Box'.match(SUB_CALLOUT_HEADER_RE);
        const tight = '>> [!tip] (2:2) Right Box'.match(SUB_CALLOUT_HEADER_RE);
        const foldedClosed = '>> [!note]- (1:2) Collapsed Box'.match(SUB_CALLOUT_HEADER_RE);
        const foldedOpen = '> > [!warning]+ (2:2) Open Box'.match(SUB_CALLOUT_HEADER_RE);
        assert.equal(spaced?.[1], 'info');
        assert.equal(spaced?.[3], undefined);
        assert.equal(spaced?.[4], '(1:2) Left Box');
        assert.equal(tight?.[1], 'tip');
        assert.equal(tight?.[3], undefined);
        assert.equal(tight?.[4], '(2:2) Right Box');
        assert.equal(foldedClosed?.[1], 'note');
        assert.equal(foldedClosed?.[3], '-');
        assert.equal(foldedClosed?.[4], '(1:2) Collapsed Box');
        assert.equal(foldedOpen?.[1], 'warning');
        assert.equal(foldedOpen?.[3], '+');
        assert.equal(foldedOpen?.[4], '(2:2) Open Box');
    });

    test('SINGLE_CALLOUT_HEADER_RE and normalizeCalloutFold handle collapsible markers', () => {
        const openMatch = '> [!info]+ (bg:blue) My Title'.match(SINGLE_CALLOUT_HEADER_RE);
        assert.equal(openMatch?.[1], 'info');
        assert.equal(openMatch?.[3], '+');
        assert.equal(openMatch?.[4], '(bg:blue) My Title');

        const closedMatch = '> [!note]- Collapsed'.match(SINGLE_CALLOUT_HEADER_RE);
        assert.equal(closedMatch?.[1], 'note');
        assert.equal(closedMatch?.[3], '-');
        assert.equal(closedMatch?.[4], 'Collapsed');

        const pipeMatch = '> [!tip|compact] Plain'.match(SINGLE_CALLOUT_HEADER_RE);
        assert.equal(pipeMatch?.[1], 'tip');
        assert.equal(pipeMatch?.[2], 'compact');
        assert.equal(pipeMatch?.[3], undefined);
        assert.equal(pipeMatch?.[4], 'Plain');

        assert.equal(normalizeCalloutFold('+'), '+');
        assert.equal(normalizeCalloutFold('-'), '-');
        assert.equal(normalizeCalloutFold(''), '');
        assert.equal(normalizeCalloutFold(null), '');
        assert.equal(normalizeCalloutFold('invalid'), '');
    });

    test('stripMultiCalloutContentLine strips spaced and tight nested quotes and ignores separator `>`', () => {
        assert.equal(stripMultiCalloutContentLine('> > Hello world'), 'Hello world');
        assert.equal(stripMultiCalloutContentLine('>> Hello world'), 'Hello world');
        assert.equal(stripMultiCalloutContentLine('>'), null);
        assert.equal(stripMultiCalloutContentLine('> '), null);
    });
});

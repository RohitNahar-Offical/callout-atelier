/**
 * Behavioral tests for prose-safe metadata autocomplete (getCursorMetadataContext)
 * and editor quick workflows (editorActions.ts: fold toggle, wrap selection, 4x3 Quick Switcher matrix).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModule } from './helpers.mjs';

const here = dirname(fileURLToPath(import.meta.url));

const { getCursorMetadataContext } = await loadModule('src/parser.ts');
const { DEFAULT_SETTINGS } = await loadModule('src/constants.ts');
const {
    buildQuickCalloutItems,
    planQuickCalloutEdit,
    toggleCalloutFoldInLines,
    wrapSelectionWithCalloutText
} = await loadModule('src/services/editorActions.ts');

describe('getCursorMetadataContext prose-safe metadata autocomplete', () => {
    it('triggers on leading block metadata and detects key vs value fragments', () => {
        const ctxKey = getCursorMetadataContext('> [!note] (');
        assert.deepEqual(ctxKey, {
            source: 'block-leading',
            kind: 'key',
            query: '',
            replaceFrom: 11
        });

        const ctxVal = getCursorMetadataContext('> [!note]+ (compact, bg:re');
        assert.deepEqual(ctxVal, {
            source: 'block-leading',
            kind: 'value',
            query: 're',
            valuePrefix: 're',
            keyName: 'bg',
            replaceFrom: 24
        });

        const ctxGrouped = getCursorMetadataContext('> [!note] (text:(white, dar');
        assert.equal(ctxGrouped.source, 'block-leading');
        assert.equal(ctxGrouped.kind, 'value');
        assert.equal(ctxGrouped.keyName, 'text');
        assert.equal(ctxGrouped.query, 'dar');
    });

    it('triggers on inline pill metadata before :', () => {
        const ctxKey = getCursorMetadataContext('Status [!badge (');
        assert.equal(ctxKey.source, 'inline');
        assert.equal(ctxKey.kind, 'key');
        assert.equal(ctxKey.query, '');

        const ctxVal = getCursorMetadataContext('Status [!badge (neon:cy');
        assert.equal(ctxVal.source, 'inline');
        assert.equal(ctxVal.kind, 'value');
        assert.equal(ctxVal.keyName, 'neon');
        assert.equal(ctxVal.query, 'cy');

        // Escaped inline pill should NOT trigger
        assert.equal(getCursorMetadataContext('\\[!badge ('), null);

        // Inline backtick code spans should NOT trigger
        assert.equal(getCursorMetadataContext('See `[!pill (bg:bl'), null);
        assert.equal(getCursorMetadataContext('> [!note] See `[!pill (bg:bl'), null);
    });

    it('triggers on trailing block metadata ONLY when a metadata signal is present, never on prose parens', () => {
        const trailingKeyVal = getCursorMetadataContext('> [!note] Title (bg:');
        assert.equal(trailingKeyVal.source, 'block-trailing');
        assert.equal(trailingKeyVal.kind, 'value');
        assert.equal(trailingKeyVal.keyName, 'bg');

        const trailingCommaFlag = getCursorMetadataContext('> [!note] Title (compact, ');
        assert.equal(trailingCommaFlag.source, 'block-trailing');
        assert.equal(trailingCommaFlag.kind, 'key');

        const trailingSavedLayout = getCursorMetadataContext('> [!multi-callout] Title (note-overview, ', ['note-overview']);
        assert.equal(trailingSavedLayout.source, 'block-trailing');
        assert.equal(trailingSavedLayout.kind, 'key');

        // Normal prose parentheses MUST NOT trigger autocomplete
        assert.equal(getCursorMetadataContext('> [!note] Meeting Notes (Phase 1'), null);
        assert.equal(getCursorMetadataContext('> [!note] Meeting Notes (Phase 1)'), null);
        assert.equal(getCursorMetadataContext('> [!note] Summary (draft'), null);
        assert.equal(getCursorMetadataContext('Regular paragraph (bg:red'), null);
    });
});

describe('toggleCalloutFoldInLines', () => {
    it('cycles fold markers none -> + -> - -> none on single callouts from header or body line', () => {
        const lines0 = ['> [!note] Title', '> Body line'];
        const r1 = toggleCalloutFoldInLines(lines0, 1);
        assert.equal(r1.line, 0);
        assert.equal(r1.previousFold, '');
        assert.equal(r1.newFold, '+');
        assert.equal(r1.newLineText, '> [!note]+ Title');

        const lines1 = [r1.newLineText, '> Body line'];
        const r2 = toggleCalloutFoldInLines(lines1, 0);
        assert.equal(r2.previousFold, '+');
        assert.equal(r2.newFold, '-');
        assert.equal(r2.newLineText, '> [!note]- Title');

        const lines2 = [r2.newLineText, '> Body line'];
        const r3 = toggleCalloutFoldInLines(lines2, 1);
        assert.equal(r3.previousFold, '-');
        assert.equal(r3.newFold, '');
        assert.equal(r3.newLineText, '> [!note] Title');
    });

    it('cycles nested >> [!info] and > > [!info] dashboard panels while skipping outer [!multi-callout]', () => {
        const dashboard = [
            '> [!multi-callout] (note-overview)',
            '>',
            '>> [!info] (compact) Panel One',
            '>> Content one',
            '>',
            '> > [!tip]+ Panel Two',
            '> > Content two'
        ];

        // Cursor inside Panel One body -> toggles line 2, not line 0 multi-callout
        const p1 = toggleCalloutFoldInLines(dashboard, 3);
        assert.equal(p1.line, 2);
        assert.equal(p1.newLineText, '>> [!info]+ (compact) Panel One');

        // Cursor inside spaced > > Panel Two -> toggles line 5 from + to -
        const p2 = toggleCalloutFoldInLines(dashboard, 6);
        assert.equal(p2.line, 5);
        assert.equal(p2.newLineText, '> > [!tip]- Panel Two');

        // Cursor on outer multi-callout header before any child panel -> returns null
        assert.equal(toggleCalloutFoldInLines(dashboard, 0), null);
        // Cursor outside callout -> returns null
        assert.equal(toggleCalloutFoldInLines(['Plain text'], 0), null);
    });
});

describe('Quick Callout Switcher 4x3 planQuickCalloutEdit & wrapSelectionWithCalloutText', () => {
    const items = buildQuickCalloutItems(DEFAULT_SETTINGS);
    const stdItem = items.find(i => i.kind === 'standard' && i.id === 'warning');
    const customItem = items.find(i => i.kind === 'customStyle' && i.id === 'core-insight');
    const inlineItem = items.find(i => i.kind === 'inlinePreset' && i.id === 'status-verified');
    const layoutItem = items.find(i => i.kind === 'layout' && i.id === 'note-overview');

    assert.ok(stdItem && customItem && inlineItem && layoutItem);

    it('wrapSelectionWithCalloutText wraps multi-line and empty selections cleanly', () => {
        assert.deepEqual(wrapSelectionWithCalloutText('Alpha\nBeta', 'core-insight'), {
            text: '> [!core-insight]\n> Alpha\n> Beta',
            cursorLineOffset: 1,
            cursorCh: 2
        });
        assert.deepEqual(wrapSelectionWithCalloutText('', 'note'), {
            text: '> [!note]\n> ',
            cursorLineOffset: 1,
            cursorCh: 2
        });
    });

    it('Context A (cursor inside existing callout or nested panel): handles all 4 item kinds', () => {
        const snapshotBody = {
            lines: ['> [!note]+ (compact) Existing Title', '> Body text'],
            selection: '',
            selectionFrom: { line: 1, ch: 5 },
            selectionTo: { line: 1, ch: 5 },
            cursor: { line: 1, ch: 5 }
        };

        // standard & customStyle replace [!type] in-place preserving fold + metadata + title
        const planStd = planQuickCalloutEdit(snapshotBody, stdItem);
        assert.equal(planStd.text, '> [!warning]+ (compact) Existing Title');
        assert.equal(planStd.from.line, 0);

        const planCustom = planQuickCalloutEdit(snapshotBody, customItem);
        assert.equal(planCustom.text, '> [!core-insight]+ (compact) Existing Title');

        // inlinePreset on body line inserts pill at cursor with Label selected
        const planInlineBody = planQuickCalloutEdit(snapshotBody, inlineItem);
        assert.equal(planInlineBody.text, '[!status-verified: Label]');
        assert.deepEqual(planInlineBody.from, { line: 1, ch: 5 });

        // inlinePreset on header line appends pill after title
        const planInlineHeader = planQuickCalloutEdit({
            ...snapshotBody,
            cursor: { line: 0, ch: 10 },
            selectionFrom: { line: 0, ch: 10 },
            selectionTo: { line: 0, ch: 10 }
        }, inlineItem);
        assert.equal(planInlineHeader.text, ' [!status-verified: Label]');
        assert.equal(planInlineHeader.from.line, 0);

        // layout appends after outer callout block without clobbering existing content
        const planLayout = planQuickCalloutEdit(snapshotBody, layoutItem);
        assert.deepEqual(planLayout.from, { line: 1, ch: '> Body text'.length });
        assert.ok(planLayout.text.startsWith('\n\n> [!multi-callout] (note-overview)\n'));
    });

    it('Context B (non-empty selection): handles all 4 item kinds', () => {
        const singleLineSel = {
            lines: ['Shipped v2.0'],
            selection: 'Shipped v2.0',
            selectionFrom: { line: 0, ch: 0 },
            selectionTo: { line: 0, ch: 12 },
            cursor: { line: 0, ch: 12 }
        };

        assert.equal(planQuickCalloutEdit(singleLineSel, stdItem).text, '> [!warning]\n> Shipped v2.0');
        assert.equal(planQuickCalloutEdit(singleLineSel, customItem).text, '> [!core-insight]\n> Shipped v2.0');
        assert.equal(planQuickCalloutEdit(singleLineSel, inlineItem).text, '[!status-verified: Shipped v2.0]');
        assert.ok(planQuickCalloutEdit(singleLineSel, layoutItem).text.startsWith('> [!multi-callout] (note-overview)\n'));

        // Multi-line selection with inlinePreset falls back to wrapping as block callout
        const multiLineSel = {
            lines: ['Line A', 'Line B'],
            selection: 'Line A\nLine B',
            selectionFrom: { line: 0, ch: 0 },
            selectionTo: { line: 1, ch: 6 },
            cursor: { line: 1, ch: 6 }
        };
        assert.equal(planQuickCalloutEdit(multiLineSel, inlineItem).text, '> [!status-verified]\n> Line A\n> Line B');
    });

    it('Context C (bare cursor outside callout): handles all 4 item kinds', () => {
        const bare = {
            lines: ['Normal note line'],
            selection: '',
            selectionFrom: { line: 0, ch: 6 },
            selectionTo: { line: 0, ch: 6 },
            cursor: { line: 0, ch: 6 }
        };

        const planStd = planQuickCalloutEdit(bare, stdItem);
        assert.equal(planStd.text, '> [!warning]\n> ');
        assert.deepEqual(planStd.newCursor, { line: 1, ch: 2 });

        const planCustom = planQuickCalloutEdit(bare, customItem);
        assert.equal(planCustom.text, '> [!core-insight]\n> ');

        const planInline = planQuickCalloutEdit(bare, inlineItem);
        assert.equal(planInline.text, '[!status-verified: Label]');
        assert.deepEqual(planInline.newSelection, {
            from: { line: 0, ch: 6 + '[!status-verified: '.length },
            to: { line: 0, ch: 6 + '[!status-verified: Label'.length }
        });

        const planLayout = planQuickCalloutEdit(bare, layoutItem);
        assert.ok(planLayout.text.startsWith('> [!multi-callout] (note-overview)\n'));
    });

    it('inserts cleanly after outerEndLine when cursor is on line 0 ([!multi-callout]) or > separator line', () => {
        const multiLines = [
            '> [!multi-callout] (note-overview)',
            '>',
            '>> [!info] Panel 1',
            '>> Body 1'
        ];

        for (const cursorLine of [0, 1]) {
            const snap = {
                lines: multiLines,
                selection: '',
                selectionFrom: { line: cursorLine, ch: 1 },
                selectionTo: { line: cursorLine, ch: 1 },
                cursor: { line: cursorLine, ch: 1 }
            };

            const endPos = { line: 3, ch: multiLines[3].length };

            const pStd = planQuickCalloutEdit(snap, stdItem);
            assert.deepEqual(pStd.from, endPos);
            assert.deepEqual(pStd.to, endPos);
            assert.equal(pStd.text, '\n\n> [!warning]\n> ');
            assert.deepEqual(pStd.newCursor, { line: 6, ch: 2 });

            const pCustom = planQuickCalloutEdit(snap, customItem);
            assert.deepEqual(pCustom.from, endPos);
            assert.equal(pCustom.text, '\n\n> [!core-insight]\n> ');

            const pInline = planQuickCalloutEdit(snap, inlineItem);
            assert.deepEqual(pInline.from, endPos);
            assert.equal(pInline.text, '\n\n[!status-verified: Label]');
            assert.deepEqual(pInline.newSelection, {
                from: { line: 5, ch: '[!status-verified: '.length },
                to: { line: 5, ch: '[!status-verified: Label'.length }
            });
        }
    });
});

describe('editor-menu Callout Atelier submenu', () => {
    it('keeps Callout Atelier (Create / Edit)... label and registers Callout, Dashboard, Pill, and Edit submenu items with icons', () => {
        const mainSource = readFileSync(join(here, '..', 'main.ts'), 'utf8');
        assert.ok(mainSource.includes(".setTitle('Callout Atelier (Create / Edit)...')"));
        assert.ok(mainSource.includes('typeof submenuItem.setSubmenu === \'function\''));
        assert.ok(mainSource.includes(".setTitle('Callout')") && mainSource.includes(".setIcon('message-square')"));
        assert.ok(mainSource.includes(".setTitle('Dashboard')") && mainSource.includes(".setIcon('layout-grid')"));
        assert.ok(mainSource.includes(".setTitle('Pill')") && mainSource.includes(".setIcon('tag')"));
        assert.ok(mainSource.includes('submenu.addSeparator();'));
        assert.ok(mainSource.includes(".setTitle('Edit')") && mainSource.includes(".setIcon('pencil')"));
        assert.ok(mainSource.includes('.onClick(() => this.openStudioForEditor(editor))'));
        // Inline mode is passed specifically for Pill, block mode for Callout
        assert.ok(mainSource.includes('new InsertCalloutModal(this.app, this.settings, editor, undefined, this, false).open()'));
        assert.ok(mainSource.includes('new InsertCalloutModal(this.app, this.settings, editor, undefined, this, true).open()'));
    });
});

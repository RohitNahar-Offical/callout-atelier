import type { Editor } from 'obsidian';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import { buildLayoutMarkdown } from '../core/CalloutModel';
import type { CalloutFold, CalloutStyle, CustomLayout, SpecialCalloutsSettings } from '../types';
import {
    EditorCursorPos,
    MULTI_CALLOUT_HEADER_RE,
    SUB_CALLOUT_HEADER_RE,
    normalizeCalloutFold
} from '../utils';

export type QuickCalloutItemKind = 'standard' | 'customStyle' | 'inlinePreset' | 'layout';

export interface QuickCalloutItem {
    kind: QuickCalloutItemKind;
    id: string;
    label: string;
    subtext: string;
    icon: string;
    color: string;
    badge: string;
    style?: CalloutStyle;
    layout?: CustomLayout;
}

export interface FoldToggleResult {
    line: number;
    previousText: string;
    newLineText: string;
    previousFold: CalloutFold;
    newFold: CalloutFold;
}

export interface CalloutCursorContext {
    isInsideCallout: boolean;
    headerLine: number | null;
    outerStartLine: number;
    outerEndLine: number;
}

export interface QuickCalloutEditorSnapshot {
    lines: string[];
    selection: string;
    selectionFrom: EditorCursorPos;
    selectionTo: EditorCursorPos;
    cursor: EditorCursorPos;
}

export interface QuickCalloutEditPlan {
    from: EditorCursorPos;
    to: EditorCursorPos;
    text: string;
    newCursor?: EditorCursorPos;
    newSelection?: { from: EditorCursorPos; to: EditorCursorPos };
}

const CALLOUT_FOLD_PARTS_RE = /^((?:\s*>)+\s*\[![^\]]+\])([+-])?(.*)$/;
const CALLOUT_TYPE_REPLACE_RE = /^((?:\s*>)+\s*\[!)([a-zA-Z0-9_-]+)/;

/**
 * Pure helper: locates the enclosing callout header (supporting nested `>> [!type]` panels
 * inside `multi-callout` dashboards while skipping the outer `multi-callout` wrapper)
 * and computes the outer blockquote bounds.
 */
export function findEditableCalloutAtCursorInLines(
    lines: readonly string[],
    cursorLine: number
): CalloutCursorContext {
    if (cursorLine < 0 || cursorLine >= lines.length || !/^\s*>/.test(lines[cursorLine])) {
        return {
            isInsideCallout: false,
            headerLine: null,
            outerStartLine: cursorLine,
            outerEndLine: cursorLine
        };
    }

    let outerStartLine = cursorLine;
    let headerLine: number | null = null;

    for (let l = cursorLine; l >= 0; l--) {
        const line = lines[l];
        if (!/^\s*>/.test(line)) {
            break;
        }
        outerStartLine = l;

        if (headerLine === null) {
            const match = SUB_CALLOUT_HEADER_RE.exec(line);
            if (match && match[1].trim().toLowerCase() !== 'multi-callout') {
                headerLine = l;
            }
        }
    }

    let outerEndLine = cursorLine;
    for (let l = cursorLine + 1; l < lines.length; l++) {
        if (/^\s*>/.test(lines[l])) {
            outerEndLine = l;
        } else {
            break;
        }
    }

    const isInMultiWrapper = MULTI_CALLOUT_HEADER_RE.test(lines[outerStartLine]);
    return {
        isInsideCallout: headerLine !== null || isInMultiWrapper,
        headerLine,
        outerStartLine,
        outerEndLine
    };
}

/**
 * Pure helper: cycles the fold marker (`''` -> `'+'` -> `'-'` -> `''`) on the enclosing
 * single callout or nested `>> [!type]` dashboard panel, skipping the `multi-callout` wrapper.
 */
export function toggleCalloutFoldInLines(
    lines: readonly string[],
    cursorLine: number
): FoldToggleResult | null {
    if (cursorLine < 0 || cursorLine >= lines.length) return null;
    if (!/^\s*>/.test(lines[cursorLine])) return null;

    for (let l = cursorLine; l >= 0; l--) {
        const line = lines[l];
        if (!/^\s*>/.test(line)) {
            break;
        }

        const match = SUB_CALLOUT_HEADER_RE.exec(line);
        if (!match) continue;

        const calloutType = match[1].trim().toLowerCase();
        if (calloutType === 'multi-callout') {
            continue;
        }

        const previousFold = normalizeCalloutFold(match[3]);
        const newFold: CalloutFold =
            previousFold === '' ? '+' : previousFold === '+' ? '-' : '';

        const parts = CALLOUT_FOLD_PARTS_RE.exec(line);
        if (!parts) return null;

        const newLineText = `${parts[1]}${newFold}${parts[3]}`;
        return {
            line: l,
            previousText: line,
            newLineText,
            previousFold,
            newFold
        };
    }

    return null;
}

/**
 * Pure helper: wraps selected text or a single line into a `> [!type]\n> ...` callout block.
 */
export function wrapSelectionWithCalloutText(
    selectedOrLineText: string,
    typeName: string
): { text: string; cursorLineOffset: number; cursorCh: number } {
    const cleanType = (typeName || 'note').trim() || 'note';
    if (!selectedOrLineText) {
        return {
            text: `> [!${cleanType}]\n> `,
            cursorLineOffset: 1,
            cursorCh: 2
        };
    }

    const bodyLines = selectedOrLineText
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');

    return {
        text: `> [!${cleanType}]\n${bodyLines}`,
        cursorLineOffset: 1,
        cursorCh: 2
    };
}

/**
 * Builds the unified list of items shown in `QuickCalloutModal` from plugin settings.
 */
export function buildQuickCalloutItems(settings: SpecialCalloutsSettings): QuickCalloutItem[] {
    const items: QuickCalloutItem[] = [];

    for (const style of settings.customStyles || []) {
        if (!style?.name) continue;
        items.push({
            kind: 'customStyle',
            id: style.name,
            label: style.name,
            subtext: style.font ? `Custom style · ${style.font} font` : 'Custom callout style',
            icon: style.icon || 'sparkles',
            color: style.neon || style.border || style.bg || '#818cf8',
            badge: 'Preset',
            style
        });
    }

    for (const pill of settings.inlinePresets || []) {
        if (!pill?.name) continue;
        items.push({
            kind: 'inlinePreset',
            id: pill.name,
            label: pill.name,
            subtext: 'Inline callout pill',
            icon: pill.icon || 'tag',
            color: pill.neon || pill.border || pill.bg || '#38bdf8',
            badge: 'Inline pill',
            style: pill
        });
    }

    for (const layout of settings.customLayouts || []) {
        if (!layout?.name) continue;
        items.push({
            kind: 'layout',
            id: layout.name,
            label: layout.name,
            subtext: `${layout.cols}×${layout.rows} multi-callout layout`,
            icon: 'layout-grid',
            color: '#2ecc71',
            badge: `${layout.cols}×${layout.rows} layout`,
            layout
        });
    }

    const stdMap = { ...DEFAULT_STANDARD_STYLES, ...(settings.standardStyles || {}) };
    for (const [key, style] of Object.entries(stdMap)) {
        items.push({
            kind: 'standard',
            id: key,
            label: key,
            subtext: 'Standard Obsidian callout',
            icon: style.icon || 'pencil',
            color: style.border || style.bg || '#448aff',
            badge: 'Standard',
            style
        });
    }

    return items;
}

/**
 * Pure helper: computes the exact editor replacement & cursor/selection plan for any
 * `(item kind × editor context)` cell in the Quick Switcher 4×3 matrix.
 */
export function planQuickCalloutEdit(
    snapshot: QuickCalloutEditorSnapshot,
    item: Pick<QuickCalloutItem, 'kind' | 'id' | 'layout'>
): QuickCalloutEditPlan {
    const { lines, selection, selectionFrom, selectionTo, cursor } = snapshot;

    // Context B: Non-empty selection
    if (selection.length > 0) {
        if (item.kind === 'layout' && item.layout) {
            return {
                from: selectionFrom,
                to: selectionTo,
                text: buildLayoutMarkdown(item.layout)
            };
        }

        if (item.kind === 'inlinePreset') {
            if (!selection.includes('\n')) {
                const trimmed = selection.trim();
                const label = trimmed || 'Label';
                const prefix = `[!${item.id}: `;
                const token = `${prefix}${label}]`;
                const plan: QuickCalloutEditPlan = {
                    from: selectionFrom,
                    to: selectionTo,
                    text: token
                };
                if (!trimmed) {
                    plan.newSelection = {
                        from: { line: selectionFrom.line, ch: selectionFrom.ch + prefix.length },
                        to: { line: selectionFrom.line, ch: selectionFrom.ch + prefix.length + label.length }
                    };
                } else {
                    plan.newCursor = { line: selectionFrom.line, ch: selectionFrom.ch + token.length };
                }
                return plan;
            }

            const wrapped = wrapSelectionWithCalloutText(selection, item.id);
            return {
                from: selectionFrom,
                to: selectionTo,
                text: wrapped.text,
                newCursor: {
                    line: selectionFrom.line + wrapped.cursorLineOffset,
                    ch: wrapped.cursorCh
                }
            };
        }

        const wrapped = wrapSelectionWithCalloutText(selection, item.id);
        return {
            from: selectionFrom,
            to: selectionTo,
            text: wrapped.text,
            newCursor: {
                line: selectionFrom.line + wrapped.cursorLineOffset,
                ch: wrapped.cursorCh
            }
        };
    }

    // Check whether cursor is inside an existing callout (single or nested dashboard panel)
    const calloutCtx = findEditableCalloutAtCursorInLines(lines, cursor.line);

    // Context A: Cursor inside existing callout
    if (calloutCtx.isInsideCallout) {
        if (item.kind === 'layout' && item.layout) {
            const endLineText = lines[calloutCtx.outerEndLine] ?? '';
            const endPos: EditorCursorPos = {
                line: calloutCtx.outerEndLine,
                ch: endLineText.length
            };
            return {
                from: endPos,
                to: endPos,
                text: `\n\n${buildLayoutMarkdown(item.layout)}`
            };
        }

        if (calloutCtx.headerLine !== null) {
            if (item.kind === 'inlinePreset') {
                const label = 'Label';
                const prefix = `[!${item.id}: `;
                const token = `${prefix}${label}]`;

                if (cursor.line === calloutCtx.headerLine) {
                    const headerText = lines[calloutCtx.headerLine] ?? '';
                    const needsSpace = headerText.length > 0 && !/\s$/.test(headerText);
                    const inserted = `${needsSpace ? ' ' : ''}${token}`;
                    const tokenStartCh = headerText.length + (needsSpace ? 1 : 0);
                    const endPos: EditorCursorPos = {
                        line: calloutCtx.headerLine,
                        ch: headerText.length
                    };
                    return {
                        from: endPos,
                        to: endPos,
                        text: inserted,
                        newSelection: {
                            from: { line: calloutCtx.headerLine, ch: tokenStartCh + prefix.length },
                            to: { line: calloutCtx.headerLine, ch: tokenStartCh + prefix.length + label.length }
                        }
                    };
                }

                return {
                    from: cursor,
                    to: cursor,
                    text: token,
                    newSelection: {
                        from: { line: cursor.line, ch: cursor.ch + prefix.length },
                        to: { line: cursor.line, ch: cursor.ch + prefix.length + label.length }
                    }
                };
            }

            // standard or customStyle: update [!type] in-place preserving fold, metadata, title, and body
            const origHeader = lines[calloutCtx.headerLine] ?? '';
            const updatedHeader = origHeader.replace(CALLOUT_TYPE_REPLACE_RE, `$1${item.id}`);
            return {
                from: { line: calloutCtx.headerLine, ch: 0 },
                to: { line: calloutCtx.headerLine, ch: origHeader.length },
                text: updatedHeader,
                newCursor: cursor
            };
        }

        // headerLine === null (e.g. cursor on outer [!multi-callout] header or '>' separator line):
        // never fall through into Context C; insert cleanly after outerEndLine.
        const endLineText = lines[calloutCtx.outerEndLine] ?? '';
        const endPos: EditorCursorPos = {
            line: calloutCtx.outerEndLine,
            ch: endLineText.length
        };

        if (item.kind === 'inlinePreset') {
            const label = 'Label';
            const prefix = `[!${item.id}: `;
            const token = `${prefix}${label}]`;
            const targetLine = calloutCtx.outerEndLine + 2;
            return {
                from: endPos,
                to: endPos,
                text: `\n\n${token}`,
                newSelection: {
                    from: { line: targetLine, ch: prefix.length },
                    to: { line: targetLine, ch: prefix.length + label.length }
                }
            };
        }

        return {
            from: endPos,
            to: endPos,
            text: `\n\n> [!${item.id}]\n> `,
            newCursor: { line: calloutCtx.outerEndLine + 3, ch: 2 }
        };
    }

    // Context C: Bare cursor (no selection, outside callout)
    if (item.kind === 'layout' && item.layout) {
        return {
            from: cursor,
            to: cursor,
            text: buildLayoutMarkdown(item.layout)
        };
    }

    if (item.kind === 'inlinePreset') {
        const label = 'Label';
        const prefix = `[!${item.id}: `;
        const token = `${prefix}${label}]`;
        return {
            from: cursor,
            to: cursor,
            text: token,
            newSelection: {
                from: { line: cursor.line, ch: cursor.ch + prefix.length },
                to: { line: cursor.line, ch: cursor.ch + prefix.length + label.length }
            }
        };
    }

    return {
        from: cursor,
        to: cursor,
        text: `> [!${item.id}]\n> `,
        newCursor: { line: cursor.line + 1, ch: 2 }
    };
}

function createEditorSnapshot(editor: Editor): QuickCalloutEditorSnapshot {
    const lineCount = editor.lineCount();
    const lines: string[] = [];
    for (let i = 0; i < lineCount; i++) {
        lines.push(editor.getLine(i));
    }
    return {
        lines,
        selection: editor.getSelection(),
        selectionFrom: editor.getCursor('from'),
        selectionTo: editor.getCursor('to'),
        cursor: editor.getCursor()
    };
}

function applyEditPlan(editor: Editor, plan: QuickCalloutEditPlan): void {
    editor.replaceRange(plan.text, plan.from, plan.to);
    if (plan.newSelection) {
        editor.setSelection(plan.newSelection.from, plan.newSelection.to);
    } else if (plan.newCursor) {
        editor.setCursor(plan.newCursor);
    }
}

/**
 * Toggles the fold state (`none` -> `+` -> `-` -> `none`) on the callout or nested
 * dashboard panel at the current cursor position.
 */
export function toggleCalloutFoldAtCursor(editor: Editor): boolean {
    const cursor = editor.getCursor();
    const lines: string[] = [];
    for (let i = 0; i <= cursor.line; i++) {
        lines.push(editor.getLine(i));
    }
    const result = toggleCalloutFoldInLines(lines, cursor.line);
    if (!result) return false;

    editor.replaceRange(
        result.newLineText,
        { line: result.line, ch: 0 },
        { line: result.line, ch: result.previousText.length }
    );
    return true;
}

/**
 * Wraps the active selection (or current line if empty) in a callout using `defaultPreset`.
 */
export function wrapSelectionInCallout(editor: Editor, defaultPreset = 'note'): void {
    const type = (defaultPreset || 'note').trim() || 'note';
    const selection = editor.getSelection();
    if (selection) {
        const from = editor.getCursor('from');
        const wrapped = wrapSelectionWithCalloutText(selection, type);
        editor.replaceSelection(wrapped.text);
        editor.setCursor({ line: from.line + wrapped.cursorLineOffset, ch: wrapped.cursorCh });
        return;
    }

    const cursor = editor.getCursor();
    const lineText = editor.getLine(cursor.line);
    const wrapped = wrapSelectionWithCalloutText(lineText, type);
    editor.replaceRange(
        wrapped.text,
        { line: cursor.line, ch: 0 },
        { line: cursor.line, ch: lineText.length }
    );
    editor.setCursor({ line: cursor.line + wrapped.cursorLineOffset, ch: wrapped.cursorCh });
}

/**
 * Applies a callout type or custom style at the cursor (updating header in-place inside
 * a callout, wrapping a selection, or inserting a new callout block).
 */
export function applyCalloutStyleAtCursor(editor: Editor, typeName: string): void {
    const snapshot = createEditorSnapshot(editor);
    const plan = planQuickCalloutEdit(snapshot, {
        kind: 'customStyle',
        id: (typeName || 'note').trim() || 'note'
    });
    applyEditPlan(editor, plan);
}

/**
 * Applies a selected `QuickCalloutItem` to the active Obsidian `Editor` across all 4×3 contexts.
 */
export function applyQuickCalloutSelection(editor: Editor, item: QuickCalloutItem): void {
    const snapshot = createEditorSnapshot(editor);
    const plan = planQuickCalloutEdit(snapshot, item);
    applyEditPlan(editor, plan);
}

import { App, Editor, EditorPosition, EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo, TFile } from 'obsidian';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import { serializeMetadata } from '../parser';
import { CustomLayout, CustomLayoutBoxPreset, SpecialCalloutsSettings } from '../types';
import { renderNormalizedIcon } from './iconUtils';

export interface CalloutSuggestionItem {
    kind: 'preset' | 'layout' | 'standard';
    id: string;
    icon: string;
    color: string;
    badge: string;
    layout?: CustomLayout;
}

/**
 * Builds full multi-callout markdown for a saved CustomLayout preset.
 */
export function buildLayoutMarkdown(layout: CustomLayout): string {
    let template = `> [!multi-callout] (${layout.name})\n>\n`;
    if (layout.boxes && layout.boxes.length > 0) {
        layout.boxes.forEach((box: CustomLayoutBoxPreset, idx: number) => {
            const meta = serializeMetadata({
                bg: box.bgColor,
                border: box.borderColor,
                text: box.textColor,
                link: box.linkColor,
                titleColor: box.titleColor,
                iconColor: box.iconColor,
                icon: box.iconName,
                font: box.font,
                fontSize: box.fontSize !== undefined && box.fontSize !== 3 ? box.fontSize : null,
                borderWidth: box.borderWidth && box.borderWidth !== '1px' ? box.borderWidth : '',
                borderStyle: box.borderStyle && box.borderStyle !== 'solid' ? box.borderStyle : '',
                radius: box.borderRadius && box.borderRadius !== '8px' ? box.borderRadius : '',
                neon: box.neon,
                gradient: box.gradient,
                col: box.col ?? null,
                compact: Boolean(box.compact),
                center: Boolean(box.center),
                titleCenter: Boolean(box.titleCenter),
                noIcon: Boolean(box.noIcon)
            });
            const metaPart = meta ? ` (${meta})` : '';
            const boxType = box.type || 'note';
            const boxTitle = box.title || `Panel ${idx + 1}`;
            const boxLines = (box.content || 'Content')
                .split('\n')
                .map((line) => `>> ${line}`)
                .join('\n');
            template += `>> [!${boxType}]${metaPart} ${boxTitle}\n${boxLines}\n>\n`;
        });
    } else {
        for (let i = 1; i <= layout.cols; i++) {
            template += `>> [!note] Panel ${i}\n>> Content\n>\n`;
        }
    }
    return template;
}

/**
 * Autocomplete popup triggered when typing `>[!` or `> [!` in the Markdown editor.
 */
export class CalloutEditorSuggest extends EditorSuggest<CalloutSuggestionItem> {
    private getSettings: () => SpecialCalloutsSettings;
    private isInlineTrigger = false;

    constructor(app: App, getSettings: () => SpecialCalloutsSettings) {
        super(app);
        this.getSettings = getSettings;
    }

    onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
        const line = editor.getLine(cursor.line);
        const beforeCursor = line.slice(0, cursor.ch);
        const blockMatch = /^(\s*(?:>\s*)+)\[!([^\s\]|()]*)$/.exec(beforeCursor);
        if (blockMatch) {
            this.isInlineTrigger = false;
            return {
                start: { line: cursor.line, ch: blockMatch[1].length },
                end: cursor,
                query: blockMatch[2] || ''
            };
        }

        if (this.getSettings().enableInlineCallouts !== false) {
            const inlineMatch = /\[!([^\s\]|():]*)$/.exec(beforeCursor);
            if (inlineMatch) {
                const startCh = beforeCursor.length - inlineMatch[0].length;
                if (startCh > 0 && beforeCursor[startCh - 1] === '\\') return null;
                this.isInlineTrigger = true;
                return {
                    start: { line: cursor.line, ch: startCh },
                    end: cursor,
                    query: inlineMatch[1] || ''
                };
            }
        }

        return null;
    }

    getSuggestions(context: EditorSuggestContext): CalloutSuggestionItem[] {
        const settings = this.getSettings();
        const q = context.query.trim().toLowerCase();
        const items: CalloutSuggestionItem[] = [];

        if (this.isInlineTrigger) {
            for (const pill of settings.inlinePresets || []) {
                if (!pill?.name) continue;
                items.push({
                    kind: 'preset',
                    id: pill.name,
                    icon: pill.icon || 'tag',
                    color: pill.neon || pill.border || pill.bg || '#818cf8',
                    badge: 'Inline Pill'
                });
            }
        }

        for (const style of settings.customStyles || []) {
            if (!style?.name) continue;
            items.push({
                kind: 'preset',
                id: style.name,
                icon: style.icon || 'sparkles',
                color: style.border || style.bg || '#818cf8',
                badge: 'Preset'
            });
        }

        if (!this.isInlineTrigger) {
            for (const layout of settings.customLayouts || []) {
                if (!layout?.name) continue;
                items.push({
                    kind: 'layout',
                    id: layout.name,
                    icon: 'layout-grid',
                    color: '#818cf8',
                    badge: `${layout.cols}×${layout.rows} Layout`,
                    layout
                });
            }
        }

        const stdMap = { ...DEFAULT_STANDARD_STYLES, ...(settings.standardStyles || {}) };
        for (const [key, style] of Object.entries(stdMap)) {
            items.push({
                kind: 'standard',
                id: key,
                icon: style.icon || 'pencil',
                color: style.border || style.bg || '#448aff',
                badge: 'Standard'
            });
        }

        if (!q) return items;

        const starts: CalloutSuggestionItem[] = [];
        const contains: CalloutSuggestionItem[] = [];
        for (const item of items) {
            const lower = item.id.toLowerCase();
            if (lower.startsWith(q)) {
                starts.push(item);
            } else if (lower.includes(q)) {
                contains.push(item);
            }
        }
        return [...starts, ...contains];
    }

    renderSuggestion(item: CalloutSuggestionItem, el: HTMLElement): void {
        el.addClass('sc-suggest-row');

        const iconWrap = el.createSpan({ cls: 'sc-suggest-icon' });
        iconWrap.setCssProps({ '--sc-suggest-color': item.color });
        renderNormalizedIcon(iconWrap, item.icon);

        el.createSpan({ cls: 'sc-suggest-name', text: item.id });
        el.createSpan({ cls: `sc-suggest-badge is-${item.kind}`, text: item.badge });
    }

    selectSuggestion(item: CalloutSuggestionItem, _evt: MouseEvent | KeyboardEvent): void {
        if (!this.context) return;
        const { editor, start, end } = this.context;
        const lineText = editor.getLine(end.line);
        const hasClosingBracket = lineText.charAt(end.ch) === ']';
        const replaceEnd = hasClosingBracket ? { line: end.line, ch: end.ch + 1 } : end;

        if (item.kind === 'layout' && item.layout) {
            const markdown = buildLayoutMarkdown(item.layout);
            const lineStart = { line: start.line, ch: 0 };
            editor.replaceRange(markdown, lineStart, replaceEnd);
            return;
        }

        if (this.isInlineTrigger) {
            const defaultLabel = item.id
                .split(/[-_\s]+/)
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ') || 'Label';
            const prefix = `[!${item.id}: `;
            const inserted = `${prefix}${defaultLabel}]`;
            editor.replaceRange(inserted, start, replaceEnd);
            editor.setSelection(
                { line: start.line, ch: start.ch + prefix.length },
                { line: start.line, ch: start.ch + prefix.length + defaultLabel.length }
            );
            return;
        }

        const afterBracket = lineText.slice(replaceEnd.ch);
        const needsSpace = !afterBracket.startsWith(' ');
        const inserted = `[!${item.id}]${needsSpace ? ' ' : ''}`;
        editor.replaceRange(inserted, start, replaceEnd);
        editor.setCursor({ line: start.line, ch: start.ch + inserted.length });
    }
}

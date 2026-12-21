import {
    App,
    Editor,
    EditorPosition,
    EditorSuggest,
    EditorSuggestContext,
    EditorSuggestTriggerInfo,
    TFile,
    getIconIds
} from 'obsidian';
import { DEFAULT_STANDARD_COLORS, DEFAULT_STANDARD_STYLES } from '../constants';
import { buildLayoutMarkdown } from '../core/CalloutModel';
import { CursorMetadataContext, getCursorMetadataContext } from '../parser';
import { CustomLayout, SpecialCalloutsSettings } from '../types';
import { renderNormalizedIcon } from './iconUtils';
import { getExternalCalloutTypes } from '../services/externalCallouts';

export { buildLayoutMarkdown };

export interface CalloutSuggestionItem {
    kind: 'preset' | 'layout' | 'standard' | 'meta-key' | 'meta-value';
    id: string;
    icon: string;
    color: string;
    badge: string;
    layout?: CustomLayout;
    insertText?: string;
    swatchColor?: string;
    badgeClass?: string;
}

interface MetadataKeyDef {
    key: string;
    description: string;
    icon: string;
}

const METADATA_KEY_DEFS: ReadonlyArray<MetadataKeyDef> = [
    { key: 'bg:', description: 'Background tint', icon: 'palette' },
    { key: 'border:', description: 'Border color or none', icon: 'square' },
    { key: 'text:', description: 'Body text color or stroke', icon: 'type' },
    { key: 'title:', description: 'Title color, stroke, or center', icon: 'heading' },
    { key: 'icon-color:', description: 'Icon color', icon: 'sparkles' },
    { key: 'link:', description: 'Link color or stroke', icon: 'link' },
    { key: 'gradient:', description: 'Gradient stops or CSS gradient', icon: 'sparkles' },
    { key: 'neon:', description: 'Neon glow border color', icon: 'zap' },
    { key: 'font:', description: 'Font family', icon: 'type' },
    { key: 'font-size:', description: 'Font scale 1–5', icon: 'type' },
    { key: 'bw:', description: 'Border width', icon: 'minus' },
    { key: 'bs:', description: 'Border style', icon: 'more-horizontal' },
    { key: 'radius:', description: 'Corner radius', icon: 'square' },
    { key: 'col:', description: 'List columns 2–6', icon: 'columns' },
    { key: 'span:', description: 'Grid column span', icon: 'columns' },
    { key: 'style:', description: 'Saved custom style preset', icon: 'wand-2' },
    { key: 'icon:', description: 'Lucide or animated icon', icon: 'smile' },
    { key: 'compact', description: 'Flag: compact padding', icon: 'minimize-2' },
    { key: 'dense', description: 'Flag: ultra-compact padding', icon: 'minimize-2' },
    { key: 'center', description: 'Flag: center callout', icon: 'align-center' },
    { key: 'title:center', description: 'Flag: center title only', icon: 'align-center' },
    { key: 'no-icon', description: 'Flag: hide icon', icon: 'eye-off' },
    { key: 'background:', description: 'Alias for bg:', icon: 'palette' },
    { key: 'border-width:', description: 'Alias for bw:', icon: 'minus' },
    { key: 'border-style:', description: 'Alias for bs:', icon: 'more-horizontal' },
    { key: 'column:', description: 'Alias for col:', icon: 'columns' }
];

const COLOR_METADATA_KEYS = new Set([
    'bg', 'background', 'border', 'text', 'title', 'icon-color', 'iconcolor', 'link', 'neon'
]);

const STROKE_METADATA_KEYS = new Set(['text', 'title', 'link']);

const FONT_CHOICES: ReadonlyArray<{ id: string; label: string }> = [
    { id: 'mono', label: 'Monospace' },
    { id: 'serif', label: 'Serif' },
    { id: 'sans', label: 'Sans-serif' },
    { id: 'hand', label: 'Handwriting' },
    { id: 'marker', label: 'Marker' }
];

const FONT_SIZE_CHOICES: ReadonlyArray<{ id: string; label: string }> = [
    { id: '1', label: '0.85em' },
    { id: '2', label: '0.92em' },
    { id: '3', label: '1em · Default' },
    { id: '4', label: '1.2em' },
    { id: '5', label: '1.5em' }
];

const BORDER_STYLE_CHOICES: ReadonlyArray<string> = [
    'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset'
];

const COLUMN_CHOICES: ReadonlyArray<string> = ['2', '3', '4', '5', '6'];
const SPAN_CHOICES: ReadonlyArray<string> = ['1', '2', '3', '4', '5', '6'];
const MAX_ICON_SUGGESTIONS = 40;

function rankByQuery(items: CalloutSuggestionItem[], query: string): CalloutSuggestionItem[] {
    const q = query.trim().toLowerCase();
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

/**
 * Autocomplete popup triggered when typing `>[!`, `[!`, or prose-safe `(...)` metadata
 * parameters and values in the Markdown editor.
 */
export class CalloutEditorSuggest extends EditorSuggest<CalloutSuggestionItem> {
    private getSettings: () => SpecialCalloutsSettings;
    private triggerMode: 'block' | 'inline' | 'metadata' = 'block';
    private activeMetaContext: CursorMetadataContext | null = null;

    constructor(app: App, getSettings: () => SpecialCalloutsSettings) {
        super(app);
        this.getSettings = getSettings;
    }

    onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
        const line = editor.getLine(cursor.line);
        const beforeCursor = line.slice(0, cursor.ch);
        const blockMatch = /^(\s*(?:>\s*)+)\[!([^\s\]|()]*)$/.exec(beforeCursor);
        if (blockMatch) {
            this.triggerMode = 'block';
            this.activeMetaContext = null;
            return {
                start: { line: cursor.line, ch: blockMatch[1].length },
                end: cursor,
                query: blockMatch[2] || ''
            };
        }

        const settings = this.getSettings();
        const layoutNames = (settings.customLayouts || []).map(l => l.name).filter(Boolean);
        const metaCtx = getCursorMetadataContext(beforeCursor, layoutNames);
        if (metaCtx && (metaCtx.source !== 'inline' || settings.enableInlineCallouts !== false)) {
            this.triggerMode = 'metadata';
            this.activeMetaContext = metaCtx;
            return {
                start: { line: cursor.line, ch: metaCtx.replaceFrom },
                end: cursor,
                query: metaCtx.query
            };
        }

        if (settings.enableInlineCallouts !== false) {
            const inlineMatch = /\[!([^\s\]|():]*)$/.exec(beforeCursor);
            if (inlineMatch) {
                const startCh = beforeCursor.length - inlineMatch[0].length;
                if (startCh > 0 && beforeCursor[startCh - 1] === '\\') return null;
                this.triggerMode = 'inline';
                this.activeMetaContext = null;
                return {
                    start: { line: cursor.line, ch: startCh },
                    end: cursor,
                    query: inlineMatch[1] || ''
                };
            }
        }

        this.triggerMode = 'block';
        this.activeMetaContext = null;
        return null;
    }

    getSuggestions(context: EditorSuggestContext): CalloutSuggestionItem[] {
        const settings = this.getSettings();

        if (this.triggerMode === 'metadata') {
            const layoutNames = (settings.customLayouts || []).map(l => l.name).filter(Boolean);
            const beforeCursor = context.editor.getLine(context.end.line).slice(0, context.end.ch);
            const metaCtx = getCursorMetadataContext(beforeCursor, layoutNames) || this.activeMetaContext;
            if (!metaCtx) return [];

            if (metaCtx.kind === 'key') {
                return this.getMetadataKeySuggestions(metaCtx.query);
            }
            return this.getMetadataValueSuggestions(metaCtx.keyName || '', metaCtx.query, settings);
        }

        const isInline = this.triggerMode === 'inline';
        const items: CalloutSuggestionItem[] = [];

        if (isInline) {
            for (const pill of settings.inlinePresets || []) {
                if (!pill?.name) continue;
                items.push({
                    kind: 'preset',
                    id: pill.name,
                    icon: pill.icon || 'tag',
                    color: pill.neon || pill.border || pill.bg || '#818cf8',
                    badge: 'Inline pill'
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

        if (!isInline) {
            for (const layout of settings.customLayouts || []) {
                if (!layout?.name) continue;
                items.push({
                    kind: 'layout',
                    id: layout.name,
                    icon: 'layout-grid',
                    color: '#818cf8',
                    badge: `${layout.cols}×${layout.rows} layout`,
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

        const seenIds = new Set(items.map(i => i.id.toLowerCase()));
        for (const ext of getExternalCalloutTypes(this.app)) {
            if (seenIds.has(ext.id)) continue;
            seenIds.add(ext.id);
            items.push({
                kind: 'standard',
                id: ext.id,
                icon: ext.icon,
                color: ext.color,
                badge: ext.source
            });
        }

        return rankByQuery(items, context.query);
    }

    private getMetadataKeySuggestions(query: string): CalloutSuggestionItem[] {
        const items: CalloutSuggestionItem[] = METADATA_KEY_DEFS.map((def) => ({
            kind: 'meta-key',
            id: def.key,
            insertText: def.key,
            icon: def.icon,
            color: 'var(--interactive-accent)',
            badge: def.description,
            badgeClass: 'is-meta'
        }));
        return rankByQuery(items, query);
    }

    private getMetadataValueSuggestions(
        keyName: string,
        query: string,
        settings: SpecialCalloutsSettings
    ): CalloutSuggestionItem[] {
        const key = keyName.toLowerCase();
        const items: CalloutSuggestionItem[] = [];

        if (COLOR_METADATA_KEYS.has(key)) {
            if (key === 'border') {
                items.push({
                    kind: 'meta-value',
                    id: 'none',
                    insertText: 'none',
                    icon: 'ban',
                    color: 'var(--text-muted)',
                    badge: 'Remove border',
                    badgeClass: 'is-meta'
                });
            }
            if (key === 'title') {
                items.push({
                    kind: 'meta-value',
                    id: 'center',
                    insertText: 'center',
                    icon: 'align-center',
                    color: 'var(--interactive-accent)',
                    badge: 'Center title',
                    badgeClass: 'is-meta'
                });
            }
            if (STROKE_METADATA_KEYS.has(key)) {
                items.push(
                    {
                        kind: 'meta-value',
                        id: 'dark-border',
                        insertText: 'dark-border',
                        icon: 'type',
                        color: 'var(--text-normal)',
                        badge: 'Dark stroke',
                        badgeClass: 'is-meta'
                    },
                    {
                        kind: 'meta-value',
                        id: 'light-border',
                        insertText: 'light-border',
                        icon: 'type',
                        color: 'var(--text-muted)',
                        badge: 'Light stroke',
                        badgeClass: 'is-meta'
                    }
                );
            }

            for (const custom of settings.customColors || []) {
                if (!custom?.name || !custom?.hex) continue;
                items.push({
                    kind: 'meta-value',
                    id: custom.name,
                    insertText: custom.name,
                    icon: 'palette',
                    color: custom.hex,
                    swatchColor: custom.hex,
                    badge: custom.hex,
                    badgeClass: 'is-color'
                });
            }

            const stdColors = { ...DEFAULT_STANDARD_COLORS, ...(settings.standardColors || {}) };
            for (const [name, hex] of Object.entries(stdColors)) {
                items.push({
                    kind: 'meta-value',
                    id: name,
                    insertText: name,
                    icon: 'palette',
                    color: hex,
                    swatchColor: hex,
                    badge: hex,
                    badgeClass: 'is-color'
                });
            }

            return rankByQuery(items, query);
        }

        if (key === 'font') {
            for (const choice of FONT_CHOICES) {
                items.push({
                    kind: 'meta-value',
                    id: choice.id,
                    insertText: choice.id,
                    icon: 'type',
                    color: 'var(--interactive-accent)',
                    badge: choice.label,
                    badgeClass: 'is-meta'
                });
            }
            return rankByQuery(items, query);
        }

        if (key === 'font-size') {
            for (const choice of FONT_SIZE_CHOICES) {
                items.push({
                    kind: 'meta-value',
                    id: choice.id,
                    insertText: choice.id,
                    icon: 'type',
                    color: 'var(--interactive-accent)',
                    badge: choice.label,
                    badgeClass: 'is-meta'
                });
            }
            return rankByQuery(items, query);
        }

        if (key === 'bs' || key === 'border-style') {
            for (const style of BORDER_STYLE_CHOICES) {
                items.push({
                    kind: 'meta-value',
                    id: style,
                    insertText: style,
                    icon: 'more-horizontal',
                    color: 'var(--interactive-accent)',
                    badge: 'Border style',
                    badgeClass: 'is-meta'
                });
            }
            return rankByQuery(items, query);
        }

        if (key === 'col' || key === 'column') {
            for (const col of COLUMN_CHOICES) {
                items.push({
                    kind: 'meta-value',
                    id: col,
                    insertText: col,
                    icon: 'columns',
                    color: 'var(--interactive-accent)',
                    badge: `${col} columns`,
                    badgeClass: 'is-meta'
                });
            }
            return rankByQuery(items, query);
        }

        if (key === 'span') {
            for (const span of SPAN_CHOICES) {
                items.push({
                    kind: 'meta-value',
                    id: span,
                    insertText: span,
                    icon: 'columns',
                    color: 'var(--interactive-accent)',
                    badge: span === '1' ? 'Span 1 column' : `Span ${span} columns`,
                    badgeClass: 'is-meta'
                });
            }
            return rankByQuery(items, query);
        }

        if (key === 'style') {
            for (const style of settings.customStyles || []) {
                if (!style?.name) continue;
                items.push({
                    kind: 'meta-value',
                    id: style.name,
                    insertText: style.name,
                    icon: style.icon || 'sparkles',
                    color: style.border || style.bg || '#818cf8',
                    badge: 'Preset',
                    badgeClass: 'is-preset'
                });
            }
            return rankByQuery(items, query);
        }

        if (key === 'icon') {
            const allIcons = typeof getIconIds === 'function' ? getIconIds() : [];
            const q = query.trim().toLowerCase();
            const starts: string[] = [];
            const contains: string[] = [];

            for (const iconId of allIcons) {
                if (!q) {
                    starts.push(iconId);
                    if (starts.length >= MAX_ICON_SUGGESTIONS) break;
                } else {
                    const lower = iconId.toLowerCase();
                    if (lower.startsWith(q)) {
                        starts.push(iconId);
                    } else if (lower.includes(q)) {
                        contains.push(iconId);
                    }
                }
            }

            const matched = [...starts, ...contains].slice(0, MAX_ICON_SUGGESTIONS);
            for (const iconId of matched) {
                items.push({
                    kind: 'meta-value',
                    id: iconId,
                    insertText: iconId,
                    icon: iconId,
                    color: 'var(--text-accent)',
                    badge: 'Icon',
                    badgeClass: 'is-meta'
                });
            }
            return items;
        }

        return items;
    }

    renderSuggestion(item: CalloutSuggestionItem, el: HTMLElement): void {
        el.addClass('sc-suggest-row');

        if (item.swatchColor) {
            const swatch = el.createSpan({ cls: 'sc-suggest-swatch' });
            swatch.setCssProps({ '--sc-suggest-color': item.swatchColor });
        } else {
            const iconWrap = el.createSpan({ cls: 'sc-suggest-icon' });
            iconWrap.setCssProps({ '--sc-suggest-color': item.color });
            renderNormalizedIcon(iconWrap, item.icon);
        }

        el.createSpan({ cls: 'sc-suggest-name', text: item.id });
        const badgeCls = item.badgeClass || `is-${item.kind}`;
        el.createSpan({ cls: `sc-suggest-badge ${badgeCls}`, text: item.badge });
    }

    selectSuggestion(item: CalloutSuggestionItem, _evt: MouseEvent | KeyboardEvent): void {
        if (!this.context) return;
        const { editor, start, end } = this.context;

        if (item.kind === 'meta-key' || item.kind === 'meta-value') {
            const inserted = item.insertText ?? item.id;
            editor.replaceRange(inserted, start, end);
            editor.setCursor({ line: start.line, ch: start.ch + inserted.length });
            return;
        }

        const lineText = editor.getLine(end.line);
        const hasClosingBracket = lineText.charAt(end.ch) === ']';
        const replaceEnd = hasClosingBracket ? { line: end.line, ch: end.ch + 1 } : end;

        if (item.kind === 'layout' && item.layout) {
            const markdown = buildLayoutMarkdown(item.layout);
            const lineStart = { line: start.line, ch: 0 };
            editor.replaceRange(markdown, lineStart, replaceEnd);
            return;
        }

        if (this.triggerMode === 'inline') {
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

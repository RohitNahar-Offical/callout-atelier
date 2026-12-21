/**
 * Special Callouts - Reusable UI Component Primitives
 * Adheres to DRY principles and Obsidian UI guidelines (no static style assignments)
 */

import { setIcon, App, Component, MarkdownRenderer } from 'obsidian';
import { CalloutConfig, CalloutStyle } from '../types';
import { DEFAULT_CALLOUT_CONFIG } from '../constants';
import { neonStyles, isCssGradient, CalloutFold } from '../utils';
import { getDefaultIconForType } from '../core/CalloutModel';
import { applyListColumns, applyResolvedCalloutStyle } from '../rendering/calloutDomApplier';

export const BORDER_STYLES = [
    { value: 'solid', label: 'Solid' },
    { value: 'dashed', label: 'Dashed' },
    { value: 'dotted', label: 'Dotted' },
    { value: 'double', label: 'Double' },
    { value: 'groove', label: 'Groove' },
    { value: 'ridge', label: 'Ridge' },
    { value: 'inset', label: 'Inset' },
    { value: 'outset', label: 'Outset' }
];

export const FONT_OPTIONS = [
    { value: '', label: 'Default' },
    { value: 'mono', label: 'Monospace' },
    { value: 'serif', label: 'Serif' },
    { value: 'sans', label: 'Sans-Serif' },
    { value: 'hand', label: 'Handwritten' },
    { value: 'marker', label: 'Marker' }
];

export interface MarkdownEditorOptions {
    container: HTMLElement;
    app: App;
    initialValue: string;
    placeholder?: string;
    rows?: number;
    onChange: (val: string) => void;
}

export function createMarkdownEditorWithToolbar(options: MarkdownEditorOptions): {
    wrapper: HTMLElement;
    textArea: HTMLTextAreaElement;
    getValue: () => string;
    setValue: (val: string) => void;
    closeSuggester: () => void;
} {
    const { container, app, initialValue, placeholder, rows = 4, onChange } = options;
    const wrapper = container.createDiv({ cls: 'sc-markdown-editor-wrap' });

    // Toolbar
    const toolbar = wrapper.createDiv({ cls: 'sc-editor-toolbar' });

    const textArea = wrapper.createEl('textarea', { cls: 'sc-markdown-textarea' });
    textArea.value = initialValue || '';
    textArea.placeholder = placeholder || 'Write callout content (supports markdown, [[links]], #tags)...';
    textArea.rows = rows;

    let suggestEl: HTMLElement | null = null;
    let suggestItems: string[] = [];
    let selectedIndex = 0;
    let suggestType: 'link' | 'tag' | null = null;
    let suggestStart = -1;
    let cachedLinkCandidates: string[] | null = null;
    let cachedTagCandidates: string[] | null = null;

    const closeSuggester = () => {
        if (suggestEl) {
            suggestEl.remove();
            suggestEl = null;
        }
        suggestType = null;
        suggestStart = -1;
        cachedLinkCandidates = null;
        cachedTagCandidates = null;
    };

    const wrapText = (prefix: string, suffix: string, cursorOffset = 0) => {
        const start = textArea.selectionStart;
        const end = textArea.selectionEnd;
        const selected = textArea.value.substring(start, end);
        const before = textArea.value.substring(0, start);
        const after = textArea.value.substring(end);

        textArea.value = before + prefix + selected + suffix + after;

        if (cursorOffset > 0) {
            const newPos = start + cursorOffset;
            textArea.setSelectionRange(newPos, newPos);
        } else {
            textArea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
        }

        onChange(textArea.value);
        textArea.focus();
    };

    const addBtn = (iconName: string, tooltipText: string, action: () => void) => {
        const btn = toolbar.createEl('button', { cls: 'sc-toolbar-btn', title: tooltipText });
        setIcon(btn, iconName);
        btn.onclick = (e) => {
            e.preventDefault();
            action();
        };
    };

    addBtn('bold', 'Bold (Ctrl+B)', () => wrapText('**', '**'));
    addBtn('italic', 'Italic (Ctrl+I)', () => wrapText('*', '*'));
    addBtn('strikethrough', 'Strikethrough', () => wrapText('~~', '~~'));
    addBtn('highlighter', 'Highlight', () => wrapText('==', '=='));
    addBtn('code', 'Inline Code', () => wrapText('`', '`'));
    addBtn('file-code-2', 'Code Block', () => wrapText('\n```\n', '\n```\n'));
    addBtn('link', 'Markdown Link (Ctrl+K)', () => wrapText('[', ']()', 1 + (textArea.selectionEnd - textArea.selectionStart) + 2));
    addBtn('link-2', 'Internal Wikilink [[', () => wrapText('[[', ']]'));
    addBtn('list', 'Bullet List', () => wrapText('\n- ', ''));
    addBtn('check-square', 'Task List', () => wrapText('\n- [ ] ', ''));

    // Clipboard unblocking
    const stopNative = (e: Event) => e.stopPropagation();
    textArea.addEventListener('copy', stopNative);
    textArea.addEventListener('cut', stopNative);
    textArea.addEventListener('paste', stopNative);

    const renderSuggest = () => {
        if (!suggestEl) {
            suggestEl = activeDocument.body.createDiv({ cls: 'sc-suggestion-container' });
            const sub = suggestEl.createDiv({ cls: 'sc-suggestion' });
            suggestItems.forEach((item, idx) => {
                const el = sub.createDiv({ cls: `sc-suggestion-item ${idx === selectedIndex ? 'is-selected' : ''}` });
                const icon = el.createSpan();
                setIcon(icon, suggestType === 'link' ? 'file-text' : 'tag');
                el.createSpan({ cls: 'sc-suggestion-content', text: item });
                el.onclick = () => selectItem(idx);
            });

            const rect = textArea.getBoundingClientRect();
            suggestEl.addClass('sc-var-left', 'sc-var-top');
            suggestEl.setCssProps({
                '--sc-dyn-left': `${Math.max(10, rect.left + 10)}px`,
                '--sc-dyn-top': `${Math.min(window.innerHeight - 230, rect.top + 30)}px`
            });
        } else {
            const sub = suggestEl.querySelector('.sc-suggestion');
            if (sub) {
                sub.empty();
                suggestItems.forEach((item, idx) => {
                    const el = sub.createDiv({ cls: `sc-suggestion-item ${idx === selectedIndex ? 'is-selected' : ''}` });
                    const icon = el.createSpan();
                    setIcon(icon, suggestType === 'link' ? 'file-text' : 'tag');
                    el.createSpan({ cls: 'sc-suggestion-content', text: item });
                    el.onclick = () => selectItem(idx);
                });
            }
        }
    };

    const selectItem = (idx: number) => {
        const item = suggestItems[idx];
        const before = textArea.value.substring(0, suggestStart);
        const after = textArea.value.substring(textArea.selectionStart);

        const inserted = suggestType === 'link' ? `${item}]]` : `${item} `;
        textArea.value = before + inserted + after;
        textArea.focus();
        const newPos = before.length + inserted.length;
        textArea.setSelectionRange(newPos, newPos);

        onChange(textArea.value);
        closeSuggester();
    };

    textArea.onkeydown = (e) => {
        e.stopPropagation();

        if (suggestType && suggestItems.length > 0) {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                selectedIndex = (selectedIndex + 1) % suggestItems.length;
                renderSuggest();
                return;
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                selectedIndex = (selectedIndex - 1 + suggestItems.length) % suggestItems.length;
                renderSuggest();
                return;
            } else if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                selectItem(selectedIndex);
                return;
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeSuggester();
                return;
            }
        }

        if (e.ctrlKey || e.metaKey) {
            const key = e.key.toLowerCase();
            if (key === 'b') {
                e.preventDefault();
                wrapText('**', '**');
            } else if (key === 'i') {
                e.preventDefault();
                wrapText('*', '*');
            } else if (key === 'k') {
                e.preventDefault();
                wrapText('[', ']()', 1 + (textArea.selectionEnd - textArea.selectionStart) + 2);
            }
        }
    };

    textArea.oninput = () => {
        const val = textArea.value;
        const pos = textArea.selectionStart;
        onChange(val);

        if (suggestType) {
            const triggerIntact = suggestType === 'link'
                ? (suggestStart >= 2 && val.substring(suggestStart - 2, suggestStart) === '[[')
                : (suggestStart >= 1 && val.substring(suggestStart - 1, suggestStart) === '#');

            if (pos < suggestStart || !triggerIntact) {
                closeSuggester();
            }
        }

        const lastTwo = val.substring(pos - 2, pos);
        const lastOne = val.substring(pos - 1, pos);

        if (lastTwo === '[[') {
            suggestType = 'link';
            suggestStart = pos;
            selectedIndex = 0;
        } else if (lastOne === '#' && !suggestType) {
            suggestType = 'tag';
            suggestStart = pos;
            selectedIndex = 0;
        }

        if (suggestType) {
            const query = val.substring(suggestStart, pos).toLowerCase();
            if (query.includes(' ') || query.includes('\n')) {
                closeSuggester();
            } else {
                let all: string[];
                if (suggestType === 'link') {
                    if (!cachedLinkCandidates) {
                        cachedLinkCandidates = app.vault.getMarkdownFiles().map(f => f.basename);
                    }
                    all = cachedLinkCandidates;
                } else {
                    if (!cachedTagCandidates) {
                        const metadataCache = app.metadataCache as unknown as { getTags?: () => Record<string, number> };
                        const tagsCache = metadataCache.getTags?.() || {};
                        cachedTagCandidates = Object.keys(tagsCache).map(t => t.startsWith('#') ? t.substring(1) : t);
                    }
                    all = cachedTagCandidates;
                }

                suggestItems = all.filter(item => item.toLowerCase().includes(query)).slice(0, 10);
                if (suggestItems.length === 0) {
                    closeSuggester();
                } else {
                    renderSuggest();
                }
            }
        }
    };

    textArea.onblur = () => {
        window.setTimeout(() => closeSuggester(), 200);
    };

    return {
        wrapper,
        textArea,
        getValue: () => textArea.value,
        setValue: (val: string) => {
            textArea.value = val;
            onChange(val);
        },
        closeSuggester
    };
}

function styleToCalloutConfig(style: Partial<CalloutStyle>, col?: number | null): CalloutConfig {
    const bgIsGradient = Boolean(style.bg && isCssGradient(style.bg));
    return {
        ...DEFAULT_CALLOUT_CONFIG,
        bg: bgIsGradient ? '' : (style.bg || ''),
        gradient: style.gradient || (bgIsGradient ? (style.bg || '') : ''),
        text: style.text || '',
        link: style.link || '',
        titleColor: style.titleColor || '',
        iconColor: style.iconColor || '',
        border: style.border || '',
        borderWidth: style.borderWidth || (style.boldBorder ? '4px' : ''),
        borderStyle: style.borderStyle || '',
        radius: style.borderRadius || '',
        neon: style.neon || '',
        font: style.font || '',
        fontSize: style.fontSize ?? null,
        col: col && col > 1 ? col : null,
        icon: style.icon || null,
        noIcon: Boolean(style.noIcon),
        compact: Boolean(style.compact),
        center: Boolean(style.center),
        titleCenter: Boolean(style.center ? false : style.titleCenter)
    };
}

export interface UnifiedCalloutPreviewOptions {
    app: App;
    component: Component;
    container: HTMLElement;
    style: Partial<CalloutStyle>;
    type?: string;
    title?: string;
    content?: string;
    col?: number | null;
    fold?: CalloutFold;
    isSelected?: boolean;
    areaId?: string;
    gridPlacement?: { minRow: number; maxRow: number; minCol: number; maxCol: number };
    onClick?: () => void;
}

/**
 * Unified interactive callout card renderer for live preview in Single and Multi-Column Studio.
 */
export function renderUnifiedCalloutNode(options: UnifiedCalloutPreviewOptions): {
    calloutEl: HTMLElement;
    titleInnerEl: HTMLElement;
    bodyEl: HTMLElement;
} {
    const {
        app,
        component,
        container,
        style,
        type = 'note',
        title = 'Callout',
        content = '',
        col,
        fold = '',
        isSelected = false,
        areaId,
        gridPlacement,
        onClick
    } = options;

    const calloutEl = container.createDiv({ cls: 'callout sc-live-callout' });
    calloutEl.setAttribute('data-callout', type);

    if (areaId) {
        calloutEl.dataset.areaId = areaId;
    }

    const layoutCssProps: Record<string, string> = {};

    if (gridPlacement) {
        layoutCssProps['grid-row'] = `${gridPlacement.minRow + 1} / ${gridPlacement.maxRow + 2}`;
        layoutCssProps['grid-column'] = `${gridPlacement.minCol + 1} / ${gridPlacement.maxCol + 2}`;
    }

    const titleEl = calloutEl.createDiv({ cls: 'callout-title' });
    titleEl.createDiv({ cls: 'callout-icon' });
    const titleInnerEl = titleEl.createSpan({ cls: 'callout-title-inner', text: title || 'Callout' });
    if (fold === '+' || fold === '-') {
        calloutEl.addClass('is-collapsible');
        const foldEl = titleEl.createDiv({ cls: 'callout-fold' });
        setIcon(foldEl, 'chevron-down');
        if (fold === '-') {
            calloutEl.addClass('is-collapsed');
            foldEl.addClass('is-collapsed');
        }
    }

    const bodyEl = calloutEl.createDiv({ cls: 'callout-content' });

    const defaultListContent = '- Item 1\n- Item 2\n- Item 3\n- Item 4\n- Item 5\n- Item 6';
    const rawContent = content
        ? content
        : (col && col > 1 ? defaultListContent : 'Type callout content...');

    void MarkdownRenderer.render(app, rawContent, bodyEl, '', component).then(() => {
        if (col && col > 1 && bodyEl) {
            applyListColumns(bodyEl, col);
        }
    });

    applyResolvedCalloutStyle(calloutEl, styleToCalloutConfig(style, col), {
        defaultIcon: style.icon || getDefaultIconForType(type),
        skipColumnReset: true
    });

    if (isSelected) {
        calloutEl.addClass('is-selected');
        if (style.neon) {
            const neon = neonStyles(style.neon);
            layoutCssProps['box-shadow'] = `0 0 0 2.5px var(--background-primary), 0 0 0 4.5px var(--interactive-accent), ${neon['--sc-neon-shadow']}`;
        } else {
            layoutCssProps['box-shadow'] = '0 0 0 2.5px var(--background-primary), 0 0 0 4.5px var(--interactive-accent)';
        }
    }

    if (Object.keys(layoutCssProps).length > 0) {
        calloutEl.setCssProps(layoutCssProps);
    }

    if (onClick) {
        calloutEl.addClass('sc-interactive-card');
        calloutEl.onclick = onClick;
    }

    return { calloutEl, titleInnerEl, bodyEl };
}

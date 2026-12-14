/**
 * Special Callouts - Reusable UI Component Primitives
 * Adheres to DRY principles and Obsidian UI guidelines (no static style assignments)
 */

import { setIcon, App, Component, MarkdownRenderer } from 'obsidian';
import { CalloutStyle } from '../types';
import { FONT_FAMILIES, FONT_SIZES } from '../constants';
import { toPx, neonStyles, resolveGradientCss, isCssGradient, CalloutFold } from '../utils';
import { renderNormalizedIcon } from './iconUtils';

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

/**
 * Renders a sticky Live Callout Preview card into a container
 */
/**
 * Updates a Live Callout Preview DOM element with style properties safely
 */
export function applyStyleToLivePreview(
    previewCard: HTMLElement,
    iconEl: HTMLElement,
    style: Partial<CalloutStyle>
): void {
    const cssProps: Record<string, string> = {};

    // Reset attributes
    previewCard.removeAttribute('data-sc-bg');
    previewCard.removeAttribute('data-sc-border');
    previewCard.removeAttribute('data-sc-bw');
    previewCard.removeAttribute('data-sc-bs');
    previewCard.removeAttribute('data-sc-radius');
    previewCard.removeAttribute('data-sc-neon');
    previewCard.removeAttribute('data-sc-gradient');
    previewCard.removeAttribute('data-sc-no-border');
    previewCard.removeAttribute('data-sc-font');
    previewCard.removeAttribute('data-sc-fontsize');
    previewCard.removeAttribute('data-compact');
    previewCard.removeAttribute('data-center');
    previewCard.removeAttribute('data-title-center');
    previewCard.removeAttribute('data-sc-title-color');
    previewCard.removeAttribute('data-sc-icon-color');
    previewCard.removeAttribute('data-sc-text');
    previewCard.removeAttribute('data-link-color');

    const bgIsGradient = !!style.bg && isCssGradient(style.bg);
    const effectiveGradient = style.gradient || (bgIsGradient ? style.bg : '');

    if (effectiveGradient) {
        const grad = resolveGradientCss(effectiveGradient);
        if (grad) {
            cssProps['--sc-gradient'] = grad;
            previewCard.setAttribute('data-sc-gradient', 'true');
        }
    } else if (style.bg) {
        cssProps['--sc-bg-color'] = createTransparentBg(style.bg, 15);
        previewCard.setAttribute('data-sc-bg', '');
    }

    if (style.text) {
        cssProps['--sc-text-color'] = style.text;
        previewCard.setAttribute('data-sc-text', '');
    }

    if (style.link) {
        cssProps['--link-color'] = style.link;
        cssProps['--link-color-hover'] = style.link;
        cssProps['--link-internal-color'] = style.link;
        cssProps['--link-external-color'] = style.link;
        cssProps['--sc-link-color'] = style.link;
        previewCard.setAttribute('data-link-color', style.link);
    }

    if (style.titleColor) {
        cssProps['--sc-title-color'] = style.titleColor;
        previewCard.setAttribute('data-sc-title-color', '');
    }

    if (style.iconColor) {
        cssProps['--sc-icon-color'] = style.iconColor;
        previewCard.setAttribute('data-sc-icon-color', '');
    }

    if (style.border && style.border !== 'none') {
        const width = style.borderWidth ? toPx(style.borderWidth) : '1px';
        const borderPattern = style.borderStyle || 'solid';
        cssProps['--sc-border'] = `${width} ${borderPattern} ${style.border}`;
        previewCard.setAttribute('data-sc-border', '');
        previewCard.removeAttribute('data-sc-no-border');
    } else if (style.border === 'none') {
        previewCard.setAttribute('data-sc-no-border', 'true');
        previewCard.removeAttribute('data-sc-border');
    }

    if (style.borderWidth) {
        cssProps['--sc-border-width'] = toPx(style.borderWidth);
        previewCard.setAttribute('data-sc-bw', '');
    }

    if (style.borderStyle) {
        cssProps['--sc-border-style'] = style.borderStyle;
        previewCard.setAttribute('data-sc-bs', '');
    }

    if (style.borderRadius) {
        cssProps['--sc-radius'] = toPx(style.borderRadius);
        previewCard.setAttribute('data-sc-radius', '');
    }

    if (style.neon) {
        Object.assign(cssProps, neonStyles(style.neon));
        previewCard.setAttribute('data-sc-neon', '');
    }

    if (style.font && FONT_FAMILIES[style.font]) {
        const fontVal = FONT_FAMILIES[style.font];
        cssProps['--font-interface'] = fontVal;
        cssProps['--sc-font-family'] = fontVal;
        previewCard.setAttribute('data-sc-font', '');
    }

    if (style.fontSize && FONT_SIZES[style.fontSize]) {
        cssProps['--sc-font-size'] = FONT_SIZES[style.fontSize];
        previewCard.setAttribute('data-sc-fontsize', '');
    }

    if (style.compact) {
        previewCard.setAttribute('data-compact', 'true');
    }

    if (style.center) {
        previewCard.setAttribute('data-center', 'true');
        previewCard.removeAttribute('data-title-center');
    } else if (style.titleCenter) {
        previewCard.setAttribute('data-title-center', 'true');
        previewCard.removeAttribute('data-center');
    } else {
        previewCard.removeAttribute('data-center');
        previewCard.removeAttribute('data-title-center');
    }

    if (style.noIcon) {
        iconEl.addClass('sc-hidden');
        iconEl.removeClass('sc-has-animated-icon');
    } else {
        iconEl.removeClass('sc-hidden');
        renderNormalizedIcon(iconEl, style.icon || 'pencil', { standardSizeClass: true });
    }

    previewCard.setCssProps(cssProps);
}

function createTransparentBg(color: string, opacity: number): string {
    return `color-mix(in srgb, ${color} ${opacity}%, transparent)`;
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
    const iconEl = titleEl.createDiv({ cls: 'callout-icon' });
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

    if (col && col > 1) {
        calloutEl.setAttribute('data-col', col.toString());
        calloutEl.setCssProps({ '--smart-list-cols': col.toString() });
    } else {
        calloutEl.removeAttribute('data-col');
        calloutEl.setCssProps({ '--smart-list-cols': '' });
    }

    const defaultListContent = '- Item 1\n- Item 2\n- Item 3\n- Item 4\n- Item 5\n- Item 6';
    const rawContent = content
        ? content
        : (col && col > 1 ? defaultListContent : 'Type callout content...');

    void MarkdownRenderer.render(app, rawContent, bodyEl, '', component).then(() => {
        if (col && col > 1 && bodyEl) {
            formatListColumns(bodyEl, col);
        }
    });

    applyStyleToLivePreview(calloutEl, iconEl, style);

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

/**
 * Applies multi-column list formatting (CSS Grid) to list elements inside a container
 */
export function formatListColumns(container: HTMLElement, colCount?: number | null): void {
    if (!container) return;
    const lists = container.querySelectorAll('ul, ol, .dataview.list-view-ul');
    if (!colCount || colCount <= 1) {
        lists.forEach(list => {
            const listEl = list as HTMLElement;
            listEl.removeClass('sc-multi-col-list');
            listEl.setCssProps({ '--sc-list-cols': '', '--sc-list-rows': '' });
            for (let j = 0; j < listEl.children.length; j++) {
                const child = listEl.children[j] as HTMLElement;
                child.removeClass('sc-multi-col-item');
                child.setCssProps({ '--sc-col': '', '--sc-row': '' });
            }
        });
        return;
    }

    for (let i = 0; i < lists.length; i++) {
        const listEl = lists[i] as HTMLElement;
        const items: HTMLElement[] = [];
        for (let j = 0; j < listEl.children.length; j++) {
            const child = listEl.children[j] as HTMLElement;
            if (child.tagName === 'LI' || child.classList.contains('list-item')) {
                items.push(child);
            }
        }

        const itemCount = items.length;
        if (itemCount === 0) continue;

        const rowCount = Math.ceil(itemCount / colCount);

        listEl.setCssProps({
            '--sc-list-cols': colCount.toString(),
            '--sc-list-rows': rowCount.toString()
        });
        listEl.addClass('sc-multi-col-list');

        for (let k = 0; k < items.length; k++) {
            const liEl = items[k];
            const col = Math.floor(k / rowCount) + 1;
            const row = (k % rowCount) + 1;

            liEl.setCssProps({ '--sc-col': col.toString(), '--sc-row': row.toString() });
            liEl.addClass('sc-multi-col-item');
        }
    }
}

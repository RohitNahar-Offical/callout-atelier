import {
    BG_TINT_OPACITY,
    DEFAULT_STANDARD_STYLES,
    FONT_FAMILIES,
    FONT_SIZES,
    resolveCalloutType
} from '../constants';
import { CalloutConfig } from '../types';
import { renderNormalizedIcon } from '../ui/iconUtils';
import {
    applyTextBorder,
    createTransparentBg,
    isCssGradient,
    neonStyles,
    resolveGradientCss,
    toPx
} from '../utils';

const LIST_SELECTOR = 'ul, ol, .dataview.list-view-ul, .dataview-result-list-ul';

const MANAGED_CALLOUT_ATTRS: ReadonlyArray<string> = [
    'data-sc-bg',
    'data-sc-text',
    'data-sc-title-color',
    'data-sc-icon-color',
    'data-sc-border',
    'data-sc-no-border',
    'data-sc-bw',
    'data-sc-bs',
    'data-sc-radius',
    'data-sc-neon',
    'data-sc-gradient',
    'data-sc-font',
    'data-sc-fontsize',
    'data-sc-no-icon',
    'data-sc-custom-layout',
    'data-sc-styled',
    'data-compact',
    'data-dense',
    'data-center',
    'data-title-center',
    'data-link-color',
    'data-link-border',
    'data-col',
    'data-grid-pos',
    'data-grid-cols',
    'data-grid-row',
    'data-grid-span'
];

const MANAGED_CSS_VARS: ReadonlyArray<string> = [
    '--sc-bg-color',
    '--sc-gradient',
    '--sc-text-color',
    '--sc-title-color',
    '--sc-icon-color',
    '--sc-border',
    '--sc-border-width',
    '--sc-border-style',
    '--sc-radius',
    '--sc-neon-border',
    '--sc-neon-shadow',
    '--sc-font-family',
    '--sc-font-size',
    '--sc-link-color',
    '--link-color',
    '--link-color-hover',
    '--link-internal-color',
    '--link-external-color',
    '--font-interface',
    '--callout-icon',
    '--smart-list-cols',
    '--sc-grid-cols',
    '--sc-grid-areas'
];

export interface ApplyCalloutStyleOptions {
    standardColors?: Record<string, string>;
    customColors?: Array<{ name: string; hex: string }>;
    applyIcon?: (iconEl: HTMLElement, iconName: string) => void;
    defaultIcon?: string;
    clearMetaAttr?: boolean;
    skipColumnReset?: boolean;
}

function clearListFormatting(listEl: HTMLElement): void {
    listEl.removeAttribute('data-sc-col-key');
    listEl.removeClass('sc-multi-col-list');
    listEl.setCssProps({ '--sc-list-cols': '', '--sc-list-rows': '' });
    for (let j = 0; j < listEl.children.length; j++) {
        const child = listEl.children[j] as HTMLElement;
        child.removeClass('sc-multi-col-item');
        child.setCssProps({ '--sc-col': '', '--sc-row': '' });
    }
}

/**
 * Applies or resets CSS Grid multi-column list formatting inside a callout or `.callout-content` container.
 * Shared by `CalloutProcessor` and Studio live previews (`renderUnifiedCalloutNode`).
 */
export function applyListColumns(container: HTMLElement, colCount?: number | null): void {
    if (!container) return;

    const contentEl = container.classList.contains('callout')
        ? (container.querySelector<HTMLElement>(':scope > .callout-content') || container.querySelector<HTMLElement>('.callout-content'))
        : container;
    if (!contentEl) return;

    const lists = contentEl.querySelectorAll<HTMLElement>(LIST_SELECTOR);
    if (lists.length === 0) return;

    if (!colCount || colCount <= 1) {
        for (let i = 0; i < lists.length; i++) {
            clearListFormatting(lists[i]);
        }
        return;
    }

    for (let i = 0; i < lists.length; i++) {
        const listEl = lists[i];
        const children = listEl.children;
        const items: HTMLElement[] = [];
        for (let j = 0; j < children.length; j++) {
            const child = children[j] as HTMLElement;
            if (child.tagName === 'LI' || child.classList.contains('list-item')) {
                items.push(child);
            }
        }

        const itemCount = items.length;
        if (itemCount === 0) {
            if (listEl.classList.contains('sc-multi-col-list')) {
                clearListFormatting(listEl);
            }
            continue;
        }

        const colKey = `${colCount}:${itemCount}`;
        if (listEl.getAttribute('data-sc-col-key') === colKey && listEl.classList.contains('sc-multi-col-list')) {
            continue;
        }
        listEl.setAttribute('data-sc-col-key', colKey);

        const rowCount = Math.ceil(itemCount / colCount);
        listEl.setCssProps({
            '--sc-list-cols': colCount.toString(),
            '--sc-list-rows': rowCount.toString()
        });
        listEl.addClass('sc-multi-col-list');

        for (let k = 0; k < itemCount; k++) {
            const liEl = items[k];
            const col = Math.floor(k / rowCount) + 1;
            const row = (k % rowCount) + 1;

            liEl.setCssProps({ '--sc-col': col.toString(), '--sc-row': row.toString() });
            liEl.addClass('sc-multi-col-item');
        }
    }
}

/**
 * Resets all stale Callout Atelier attributes/CSS custom properties and applies a resolved
 * `CalloutConfig` onto `calloutEl` in a single batched `setCssProps()` call.
 */
export function applyResolvedCalloutStyle(
    calloutEl: HTMLElement,
    config: CalloutConfig,
    opts?: ApplyCalloutStyleOptions
): void {
    for (let i = 0; i < MANAGED_CALLOUT_ATTRS.length; i++) {
        calloutEl.removeAttribute(MANAGED_CALLOUT_ATTRS[i]);
    }
    if (opts?.clearMetaAttr) {
        calloutEl.removeAttribute('data-sc-meta');
    }

    const cssProps: Record<string, string> = {};
    for (let i = 0; i < MANAGED_CSS_VARS.length; i++) {
        cssProps[MANAGED_CSS_VARS[i]] = '';
    }

    const titleEl = calloutEl.querySelector<HTMLElement>(':scope > .callout-title')
        || calloutEl.querySelector<HTMLElement>('.callout-title');
    const contentEl = calloutEl.querySelector<HTMLElement>(':scope > .callout-content')
        || calloutEl.querySelector<HTMLElement>('.callout-content');

    if (contentEl && !config.textBorder) {
        contentEl.removeAttribute('data-sc-text-border');
        contentEl.setCssProps({ '--sc-text-border-color': '' });
    }
    if (titleEl && !config.titleBorder) {
        titleEl.removeAttribute('data-sc-text-border');
        titleEl.setCssProps({ '--sc-text-border-color': '' });
    }

    let hasStyled = false;

    if (config.bg) {
        if (isCssGradient(config.bg)) {
            cssProps['--sc-gradient'] = config.bg;
            calloutEl.setAttribute('data-sc-gradient', '');
        } else {
            cssProps['--sc-bg-color'] = createTransparentBg(config.bg, BG_TINT_OPACITY);
            calloutEl.setAttribute('data-sc-bg', '');
        }
        hasStyled = true;
    }

    if (config.gradient) {
        const grad = resolveGradientCss(config.gradient, opts?.standardColors, opts?.customColors);
        if (grad) {
            cssProps['--sc-gradient'] = grad;
            calloutEl.setAttribute('data-sc-gradient', '');
            hasStyled = true;
        }
    }

    if (config.text) {
        cssProps['--sc-text-color'] = config.text;
        calloutEl.setAttribute('data-sc-text', '');
        hasStyled = true;
    }

    if (config.textBorder && contentEl) {
        applyTextBorder(contentEl, config.textBorder);
        hasStyled = true;
    }

    if (config.link) {
        cssProps['--link-color'] = config.link;
        cssProps['--link-color-hover'] = config.link;
        cssProps['--link-internal-color'] = config.link;
        cssProps['--link-external-color'] = config.link;
        cssProps['--sc-link-color'] = config.link;
        calloutEl.setAttribute('data-link-color', config.link);
        hasStyled = true;
    }

    if (config.linkBorder) {
        calloutEl.setAttribute('data-link-border', config.linkBorder);
        hasStyled = true;
    }

    if (config.titleColor) {
        cssProps['--sc-title-color'] = config.titleColor;
        calloutEl.setAttribute('data-sc-title-color', '');
        hasStyled = true;
    }

    if (config.iconColor) {
        cssProps['--sc-icon-color'] = config.iconColor;
        calloutEl.setAttribute('data-sc-icon-color', '');
        hasStyled = true;
    }

    if (config.titleBorder && titleEl) {
        applyTextBorder(titleEl, config.titleBorder);
        hasStyled = true;
    }

    let iconEl = titleEl
        ? titleEl.querySelector<HTMLElement>('.callout-icon')
        : calloutEl.querySelector<HTMLElement>('.callout-icon');

    if (config.noIcon) {
        if (iconEl) {
            iconEl.addClass('sc-hidden');
            iconEl.removeClass('sc-has-animated-icon');
        }
        calloutEl.setAttribute('data-sc-no-icon', 'true');
        hasStyled = true;
    } else {
        if (iconEl) {
            iconEl.removeClass('sc-hidden');
        }
        const effectiveIcon = config.icon || opts?.defaultIcon || null;
        if (config.icon) {
            cssProps['--callout-icon'] = config.icon;
            hasStyled = true;
        }

        if (effectiveIcon) {
            if (!iconEl && titleEl) {
                iconEl = titleEl.createDiv({ cls: 'callout-icon' });
                titleEl.prepend(iconEl);
            }
            if (iconEl) {
                if (opts?.applyIcon) {
                    opts.applyIcon(iconEl, effectiveIcon);
                } else {
                    renderNormalizedIcon(iconEl, effectiveIcon, { standardSizeClass: true });
                }
            }
        } else if (iconEl && iconEl.querySelector('svg[data-sc-applied]')) {
            // Restore native icon when a previously forced icon override is removed
            const rawType = calloutEl.getAttribute('data-callout') || 'note';
            const fallbackIcon = DEFAULT_STANDARD_STYLES[resolveCalloutType(rawType)]?.icon || 'pencil';
            renderNormalizedIcon(iconEl, fallbackIcon, { standardSizeClass: true });
        }
    }

    if (config.border) {
        if (config.border === 'none') {
            calloutEl.setAttribute('data-sc-no-border', '');
        } else {
            const style = config.borderStyle || 'solid';
            const width = config.borderWidth ? toPx(config.borderWidth) : '1px';
            cssProps['--sc-border'] = `${width} ${style} ${config.border}`;
            calloutEl.setAttribute('data-sc-border', '');
        }
        hasStyled = true;
    }

    if (config.borderWidth) {
        cssProps['--sc-border-width'] = toPx(config.borderWidth);
        calloutEl.setAttribute('data-sc-bw', '');
        hasStyled = true;
    }

    if (config.borderStyle) {
        cssProps['--sc-border-style'] = config.borderStyle;
        calloutEl.setAttribute('data-sc-bs', '');
        hasStyled = true;
    }

    if (config.radius) {
        cssProps['--sc-radius'] = toPx(config.radius);
        calloutEl.setAttribute('data-sc-radius', '');
        hasStyled = true;
    }

    if (config.neon) {
        Object.assign(cssProps, neonStyles(config.neon));
        calloutEl.setAttribute('data-sc-neon', '');
        calloutEl.closest('.cm-callout, .cm-embed-block')?.setAttribute('data-sc-neon-host', '');
        hasStyled = true;
    } else {
        calloutEl.closest('.cm-callout, .cm-embed-block')?.removeAttribute('data-sc-neon-host');
    }

    if (config.font && FONT_FAMILIES[config.font]) {
        const fontVal = FONT_FAMILIES[config.font];
        cssProps['--font-interface'] = fontVal;
        cssProps['--sc-font-family'] = fontVal;
        calloutEl.setAttribute('data-sc-font', '');
        hasStyled = true;
    }

    if (config.fontSize && FONT_SIZES[config.fontSize]) {
        cssProps['--sc-font-size'] = FONT_SIZES[config.fontSize];
        calloutEl.setAttribute('data-sc-fontsize', '');
        hasStyled = true;
    }

    if (config.compact) {
        calloutEl.setAttribute('data-compact', 'true');
        hasStyled = true;
    }

    if (config.dense) {
        calloutEl.setAttribute('data-dense', 'true');
        hasStyled = true;
    }

    if (config.center) {
        calloutEl.setAttribute('data-center', 'true');
        hasStyled = true;
    } else if (config.titleCenter) {
        calloutEl.setAttribute('data-title-center', 'true');
        hasStyled = true;
    }

    if (config.col !== null && config.col > 1) {
        calloutEl.setAttribute('data-col', config.col.toString());
        cssProps['--smart-list-cols'] = config.col.toString();
        hasStyled = true;
    } else if (config.col === null && !opts?.skipColumnReset) {
        applyListColumns(calloutEl, null);
    }

    if (config.customLayout || config.span !== null) {
        hasStyled = true;
    }

    calloutEl.setCssProps(cssProps);

    if (hasStyled) {
        calloutEl.setAttribute('data-sc-styled', 'true');
    }
}

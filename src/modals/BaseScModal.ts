import { App, Component, Modal, setIcon } from 'obsidian';
import { CalloutConfig, CalloutStyle, SpecialCalloutsSettings } from '../types';
import { DEFAULT_STANDARD_STYLES, resolveCalloutType } from '../constants';
import { BORDER_STYLES, FONT_OPTIONS, createMarkdownEditorWithToolbar } from '../ui/UIComponents';
import { renderUiIcon } from '../ui/iconUtils';
import { hexToHsv, hsvToHex } from '../utils/colorMath';
import { smartSplit, isCssGradient, CalloutFold, normalizeCalloutFold } from '../utils';
import { IconPickerModal } from './IconPickerModal';

const ALIAS_ICON_MAP: Record<string, string> = {
    attention: 'alert-triangle',
    error: 'zap',
    check: 'check',
    done: 'check',
    help: 'help-circle',
    faq: 'help-circle',
    cite: 'quote',
    abstract: 'clipboard-list',
    tldr: 'clipboard-list'
};

type ColorFieldKey = 'bgColor' | 'borderColor' | 'titleColor' | 'iconColor' | 'textColor' | 'linkColor' | 'neon';

const BENTO_COLOR_SPECS: ReadonlyArray<{
    key: ColorFieldKey;
    label: string;
    defaultColor: string;
    fallback?: string;
    placeholder?: string;
}> = [
    { key: 'bgColor', label: 'Background Tint', defaultColor: '#448aff', fallback: '#448aff' },
    { key: 'borderColor', label: 'Border Color', defaultColor: '#448aff', fallback: '#448aff' },
    { key: 'titleColor', label: 'Title Color', defaultColor: '#ffffff' },
    { key: 'iconColor', label: 'Icon Color', defaultColor: '#ffffff' },
    { key: 'textColor', label: 'Body Text', defaultColor: '#ffffff' },
    { key: 'linkColor', label: 'Link Color', defaultColor: '#3498db' },
    { key: 'neon', label: 'Neon Glow', defaultColor: '#00f2ff', placeholder: 'Off' }
];

type GradientMode = 'linear' | 'radial' | 'conic';

interface GradientState {
    mode: GradientMode;
    angle: number;
    stops: string[];
}

const GRADIENT_MIX_PRESETS: Array<{ name: string; mode: GradientMode; angle: number; stops: string[] }> = [
    { name: 'Dusk Iris', mode: 'linear', angle: 135, stops: ['#4f46e5', '#9333ea'] },
    { name: 'Midnight Teal', mode: 'linear', angle: 135, stops: ['#0f172a', '#0d9488'] },
    { name: 'Solaris', mode: 'linear', angle: 135, stops: ['#f59e0b', '#e11d48'] },
    { name: 'Nordic Mist', mode: 'linear', angle: 90, stops: ['#334155', '#475569', '#0ea5e9'] },
    { name: 'Aurora', mode: 'linear', angle: 120, stops: ['#059669', '#06b6d4', '#6366f1'] },
    { name: 'Sakura Veil', mode: 'radial', angle: 0, stops: ['#f472b6', '#c084fc', '#818cf8'] },
    { name: 'Espresso Gold', mode: 'linear', angle: 135, stops: ['#292524', '#d97706'] },
    { name: 'Prismatic', mode: 'linear', angle: 90, stops: ['#ec4899', '#8b5cf6', '#06b6d4', '#10b981'] }
];

const EXTRA_STOP_CYCLE = ['#ff6b6b', '#f59e0b', '#10b981', '#06b6d4', '#a855f7', '#ec4899'];

function lookupPaletteColor(raw: string, palette?: { name: string; color?: string; hex?: string }[]): string {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    const match = palette?.find(p => p.name.toLowerCase() === trimmed.toLowerCase());
    return match?.color || match?.hex || trimmed;
}

function parseGradientIntoState(raw: string): GradientState {
    const trimmed = (raw || '').trim();
    if (!trimmed) {
        return { mode: 'linear', angle: 90, stops: ['#667eea', '#764ba2'] };
    }

    if (isCssGradient(trimmed)) {
        const openIdx = trimmed.indexOf('(');
        const closeIdx = trimmed.lastIndexOf(')');
        const fnName = trimmed.slice(0, openIdx).toLowerCase();
        const inner = closeIdx > openIdx ? trimmed.slice(openIdx + 1, closeIdx) : '';
        const args = smartSplit(inner).map(s => s.trim()).filter(Boolean);

        let mode: GradientMode = 'linear';
        let angle = 90;
        let stopStartIdx = 0;

        if (fnName.includes('radial')) {
            mode = 'radial';
            angle = 0;
            if (args[0] && /\b(circle|ellipse|closest|farthest|at)\b/i.test(args[0])) {
                stopStartIdx = 1;
            }
        } else if (fnName.includes('conic')) {
            mode = 'conic';
            angle = 0;
            if (args[0]) {
                const degMatch = args[0].match(/(-?\d+(?:\.\d+)?)deg/i);
                if (degMatch) {
                    angle = Math.round(parseFloat(degMatch[1])) % 360;
                    if (angle < 0) angle += 360;
                    stopStartIdx = 1;
                } else if (/^(from|at)\b/i.test(args[0])) {
                    stopStartIdx = 1;
                }
            }
        } else if (args[0]) {
            const first = args[0].toLowerCase();
            const degMatch = first.match(/^(-?\d+(?:\.\d+)?)deg$/);
            if (degMatch) {
                angle = Math.round(parseFloat(degMatch[1])) % 360;
                if (angle < 0) angle += 360;
                stopStartIdx = 1;
            } else if (first === 'to right') { angle = 90; stopStartIdx = 1; }
            else if (first === 'to bottom') { angle = 180; stopStartIdx = 1; }
            else if (first === 'to bottom right') { angle = 135; stopStartIdx = 1; }
            else if (first === 'to top right') { angle = 45; stopStartIdx = 1; }
            else if (first.startsWith('to ')) { stopStartIdx = 1; }
        }

        const stops = args.slice(stopStartIdx).map(s => s.replace(/\s+\d+%$/, '').trim()).filter(Boolean);
        if (stops.length >= 2) {
            return { mode, angle, stops };
        }
        return { mode, angle, stops: ['#667eea', '#764ba2'] };
    }

    const parts = trimmed.split('-').map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
        return { mode: 'linear', angle: 90, stops: parts };
    }
    return { mode: 'linear', angle: 90, stops: [trimmed || '#667eea', '#764ba2'] };
}

function composeCssGradient(state: GradientState, palette?: { name: string; color?: string; hex?: string }[]): string {
    const resolvedStops = state.stops.map(s => lookupPaletteColor(s, palette) || '#667eea');
    if (state.mode === 'radial') {
        return `radial-gradient(circle, ${resolvedStops.join(', ')})`;
    }
    if (state.mode === 'conic') {
        return `conic-gradient(from ${state.angle}deg, ${resolvedStops.join(', ')})`;
    }
    return `linear-gradient(${state.angle}deg, ${resolvedStops.join(', ')})`;
}

function serializeGradientValue(state: GradientState, palette?: { name: string; color?: string; hex?: string }[]): string {
    const canShorthand =
        state.mode === 'linear' &&
        state.angle === 90 &&
        state.stops.length === 2 &&
        state.stops.every(s => s.trim() && !/[-,\s()]/.test(s.trim()));
    if (canShorthand) {
        return `${state.stops[0].trim()}-${state.stops[1].trim()}`;
    }
    return composeCssGradient(state, palette);
}

export interface SegmentedOption<T extends string> {
    value: T;
    label?: string;
    icon?: string;
    title?: string;
}

export interface UniversalCalloutDraft {
    type: string;
    title: string;
    content: string;
    bgColor: string;
    borderColor: string;
    titleColor: string;
    iconColor: string;
    textColor: string;
    linkColor: string;
    neon: string;
    gradient: string;
    iconName: string;
    font: string;
    fontSize: number;
    borderWidth: string;
    borderStyle: string;
    borderRadius: string;
    colCount?: number | null;
    compact: boolean;
    center: boolean;
    titleCenter: boolean;
    noIcon: boolean;
    fold?: CalloutFold;
}

/**
 * Shared OOP base modal for Special Callouts Studio dialogs.
 * Provides consistent header, bento cards, segmented controls, compact sliders, toggles,
 * expandable visual color board rows, universal 2-column callout bento editor, and footer primitives.
 */
export abstract class BaseScModal extends Modal {
    private _activeColorBoardHost: HTMLElement | null = null;
    private _activeColorSwatchBtn: HTMLElement | null = null;
    private _previewComponent: Component | null = null;
    private _suggesterClosers: Array<() => void> = [];

    constructor(app: App) {
        super(app);
    }

    /** Lazily creates and loads an Obsidian Component for markdown preview rendering. */
    protected getPreviewComponent(): Component {
        if (!this._previewComponent) {
            this._previewComponent = new Component();
            this._previewComponent.load();
        }
        return this._previewComponent;
    }

    /** Unloads prior preview Component children and returns a clean loaded Component. */
    protected resetPreviewComponent(): Component {
        if (this._previewComponent) {
            this._previewComponent.unload();
            this._previewComponent = null;
        }
        return this.getPreviewComponent();
    }

    /** Registers a suggester cleanup hook triggered on re-render or modal close. */
    protected registerSuggesterCloser(closeFn: () => void): void {
        this._suggesterClosers.push(closeFn);
    }

    /** Closes any active autocomplete suggesters registered on this modal. */
    protected closeSuggesters(): void {
        while (this._suggesterClosers.length > 0) {
            this._suggesterClosers.pop()?.();
        }
    }

    onClose(): void {
        this.closeCurrentColorBoard();
        this.closeSuggesters();
        if (this._previewComponent) {
            this._previewComponent.unload();
            this._previewComponent = null;
        }
        this.contentEl.empty();
    }

    /** O(1) Lucide icon lookup for canonical and aliased Obsidian callout types. */
    protected getDefaultIconForType(type: string): string {
        const key = (type || '').toLowerCase();
        return DEFAULT_STANDARD_STYLES[key]?.icon || ALIAS_ICON_MAP[key] || 'pencil';
    }

    /** Collects standard and custom palette swatches once per settings object. */
    protected buildPaletteEntries(settings: SpecialCalloutsSettings): { name: string; color: string }[] {
        const entries: { name: string; color: string }[] = [];
        for (const [k, v] of Object.entries(settings.standardColors || {})) {
            entries.push({ name: k, color: v });
        }
        for (const c of settings.customColors || []) {
            if (c.name && c.hex) entries.push({ name: c.name, color: c.hex });
        }
        return entries;
    }

    /** Maps a UniversalCalloutDraft into a partial CalloutStyle for live preview rendering. */
    protected draftToCalloutStyle(draft: UniversalCalloutDraft): Partial<CalloutStyle> {
        return {
            bg: draft.bgColor,
            border: draft.borderColor,
            text: draft.textColor,
            link: draft.linkColor,
            titleColor: draft.titleColor,
            iconColor: draft.iconColor,
            icon: draft.iconName || this.getDefaultIconForType(draft.type),
            font: draft.font,
            fontSize: draft.fontSize,
            borderWidth: draft.borderWidth,
            borderStyle: draft.borderStyle,
            borderRadius: draft.borderRadius,
            neon: draft.neon,
            gradient: draft.gradient,
            compact: draft.compact,
            center: draft.center,
            titleCenter: draft.titleCenter,
            noIcon: draft.noIcon
        };
    }

    /**
     * Maps a UniversalCalloutDraft into a minimal CalloutConfig using Smart Diff against
     * the matching custom preset or standard callout defaults (emitting only overrides).
     */
    protected draftToCalloutConfig(draft: UniversalCalloutDraft, settings?: SpecialCalloutsSettings): Partial<CalloutConfig> {
        const typeLower = (draft.type || '').trim().toLowerCase();
        const customBase =
            settings?.customStyles?.find(s => s.name.toLowerCase() === typeLower) ||
            settings?.inlinePresets?.find(s => s.name.toLowerCase() === typeLower);
        const stdKey = resolveCalloutType(typeLower);
        const stdBase = !customBase ? (settings?.standardStyles?.[stdKey] || DEFAULT_STANDARD_STYLES[stdKey]) : undefined;

        const norm = (val?: string | null) => (val || '').trim().toLowerCase();
        const normPx = (val?: string | null) => {
            const s = (val || '').trim().toLowerCase();
            return /^\d+$/.test(s) ? `${s}px` : s;
        };

        if (customBase) {
            const baseWidth = normPx(customBase.borderWidth || '1px');
            const baseStyle = norm(customBase.borderStyle || 'solid');
            const baseRadius = normPx(customBase.borderRadius || '8px');
            const baseFontSize = customBase.fontSize ?? 3;

            return {
                bg: norm(draft.bgColor) !== norm(customBase.bg) ? draft.bgColor : '',
                border: norm(draft.borderColor) !== norm(customBase.border) ? draft.borderColor : '',
                text: norm(draft.textColor) !== norm(customBase.text) ? draft.textColor : '',
                link: norm(draft.linkColor) !== norm(customBase.link) ? draft.linkColor : '',
                titleColor: norm(draft.titleColor) !== norm(customBase.titleColor) ? draft.titleColor : '',
                iconColor: norm(draft.iconColor) !== norm(customBase.iconColor) ? draft.iconColor : '',
                icon: norm(draft.iconName) !== norm(customBase.icon) ? draft.iconName : '',
                font: norm(draft.font) !== norm(customBase.font) ? draft.font : '',
                fontSize: (draft.fontSize ?? 3) !== baseFontSize ? draft.fontSize : null,
                borderWidth: normPx(draft.borderWidth || '1px') !== baseWidth ? draft.borderWidth : '',
                borderStyle: norm(draft.borderStyle || 'solid') !== baseStyle ? draft.borderStyle : '',
                radius: normPx(draft.borderRadius || '8px') !== baseRadius ? draft.borderRadius : '',
                neon: norm(draft.neon) !== norm(customBase.neon) ? draft.neon : '',
                gradient: (draft.gradient || '').trim() !== (customBase.gradient || '').trim() ? draft.gradient : '',
                col: draft.colCount ?? null,
                compact: Boolean(draft.compact) && !customBase.compact,
                center: Boolean(draft.center) && !customBase.center,
                titleCenter: Boolean(draft.titleCenter) && !customBase.titleCenter,
                noIcon: Boolean(draft.noIcon) && !customBase.noIcon
            };
        }

        if (stdBase) {
            return {
                bg: norm(draft.bgColor) !== norm(stdBase.bg) ? draft.bgColor : '',
                border: norm(draft.borderColor) !== norm(stdBase.border || stdBase.bg) ? draft.borderColor : '',
                text: norm(draft.textColor) !== norm(stdBase.text) ? draft.textColor : '',
                link: norm(draft.linkColor) !== norm(stdBase.link) ? draft.linkColor : '',
                titleColor: norm(draft.titleColor) !== norm(stdBase.titleColor) ? draft.titleColor : '',
                iconColor: draft.iconColor,
                icon: norm(draft.iconName) !== norm(stdBase.icon) ? draft.iconName : '',
                font: draft.font,
                fontSize: draft.fontSize !== 3 ? draft.fontSize : null,
                borderWidth: draft.borderWidth !== '1px' ? draft.borderWidth : '',
                borderStyle: draft.borderStyle !== 'solid' ? draft.borderStyle : '',
                radius: draft.borderRadius !== '8px' ? draft.borderRadius : '',
                neon: draft.neon,
                gradient: draft.gradient,
                col: draft.colCount ?? null,
                compact: draft.compact,
                center: draft.center,
                titleCenter: draft.titleCenter,
                noIcon: draft.noIcon
            };
        }

        return {
            bg: draft.bgColor,
            border: draft.borderColor,
            text: draft.textColor,
            link: draft.linkColor,
            titleColor: draft.titleColor,
            iconColor: draft.iconColor,
            icon: draft.iconName,
            font: draft.font,
            fontSize: draft.fontSize !== 3 ? draft.fontSize : null,
            borderWidth: draft.borderWidth !== '1px' ? draft.borderWidth : '',
            borderStyle: draft.borderStyle !== 'solid' ? draft.borderStyle : '',
            radius: draft.borderRadius !== '8px' ? draft.borderRadius : '',
            neon: draft.neon,
            gradient: draft.gradient,
            col: draft.colCount ?? null,
            compact: draft.compact,
            center: draft.center,
            titleCenter: draft.titleCenter,
            noIcon: draft.noIcon
        };
    }

    /**
     * Applies a custom style preset or standard callout defaults onto a draft cleanly.
     * Supports both `custom:<name>` and plain names identically across Single and Dashboard modes.
     */
    protected applyPresetToDraft(
        draft: UniversalCalloutDraft,
        typeOrCustom: string,
        settings: SpecialCalloutsSettings,
        opts?: { updateTitle?: boolean }
    ): void {
        const isExplicitCustom = typeOrCustom.startsWith('custom:');
        const rawName = isExplicitCustom ? typeOrCustom.slice(7) : typeOrCustom;
        const lowerName = rawName.toLowerCase();
        const prevType = draft.type;

        const custom = isExplicitCustom
            ? (settings.customStyles?.find(s => s.name === rawName) || settings.inlinePresets?.find(s => s.name === rawName))
            : (settings.customStyles?.find(s => s.name.toLowerCase() === lowerName) || settings.inlinePresets?.find(s => s.name.toLowerCase() === lowerName));

        if (custom) {
            draft.type = custom.name;
            if (opts?.updateTitle && (!draft.title || draft.title.toLowerCase() === 'note' || draft.title.toLowerCase() === prevType.toLowerCase())) {
                draft.title = custom.name;
            }
            draft.bgColor = custom.bg || '#448aff';
            draft.borderColor = custom.border || custom.bg || '#448aff';
            draft.textColor = custom.text || '';
            draft.linkColor = custom.link || '';
            draft.titleColor = custom.titleColor || '';
            draft.iconColor = custom.iconColor || '';
            draft.iconName = custom.icon || 'pencil';
            draft.font = custom.font || '';
            draft.fontSize = custom.fontSize ?? 3;
            draft.borderWidth = custom.borderWidth || '1px';
            draft.borderStyle = custom.borderStyle || 'solid';
            draft.borderRadius = custom.borderRadius || '8px';
            draft.neon = custom.neon || '';
            draft.gradient = custom.gradient || '';
            draft.compact = !!custom.compact;
            draft.center = !!custom.center;
            draft.titleCenter = !!custom.titleCenter;
            draft.noIcon = !!custom.noIcon;
            return;
        }

        draft.type = rawName;
        draft.gradient = '';
        if (opts?.updateTitle && (!draft.title || draft.title.toLowerCase() === prevType.toLowerCase())) {
            draft.title = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        }

        const std = settings.standardStyles?.[lowerName] || DEFAULT_STANDARD_STYLES[lowerName];
        if (std) {
            draft.bgColor = std.bg || '#448aff';
            draft.borderColor = std.border || std.bg || '#448aff';
            draft.iconName = std.icon || this.getDefaultIconForType(rawName);
            if (!isExplicitCustom && !opts?.updateTitle) {
                draft.titleColor = std.titleColor || '';
                draft.textColor = std.text || '';
                draft.linkColor = std.link || '';
                draft.iconColor = std.iconColor || '';
                draft.neon = '';
                draft.compact = false;
                draft.center = false;
                draft.titleCenter = false;
                draft.noIcon = false;
            }
        } else {
            draft.iconName = this.getDefaultIconForType(rawName);
        }
    }

    /** Creates an aligned label + select dropdown row. */
    protected createLabeledSelectRow(
        parent: HTMLElement,
        label: string,
        options: ReadonlyArray<{ value: string; label: string }>,
        currentValue: string,
        onChange: (nextVal: string) => void
    ): HTMLSelectElement {
        const row = parent.createDiv({ cls: 'sc-bento-field-row' });
        row.createDiv({ text: label, cls: 'sc-bento-label' });
        const selectEl = row.createEl('select', { cls: 'sc-bento-select' });
        for (const opt of options) {
            const el = selectEl.createEl('option', { value: opt.value, text: opt.label });
            if (currentValue === opt.value) el.selected = true;
        }
        selectEl.onchange = () => onChange(selectEl.value);
        return selectEl;
    }

    /**
     * Renders a unified Studio header with icon badge, title, optional badge/subtitle, and mode switcher.
     */
    protected renderStudioHeader(
        contentEl: HTMLElement,
        opts: {
            icon: string;
            title: string;
            subtitle?: string;
            badge?: string;
            activeMode?: 'single' | 'multi' | 'inline';
            onSwitchMode?: (mode: 'single' | 'multi' | 'inline') => void;
        }
    ): HTMLElement {
        const header = contentEl.createDiv({ cls: 'sc-bento-header' });
        const topRow = header.createDiv({ cls: 'sc-bento-header-top' });

        const titleCluster = topRow.createDiv({ cls: 'sc-bento-title-cluster' });
        const iconBox = titleCluster.createDiv({ cls: 'sc-bento-header-icon' });
        renderUiIcon(iconBox, opts.icon);

        const titles = titleCluster.createDiv({ cls: 'sc-bento-header-titles' });
        const headingRow = titles.createDiv({ cls: 'sc-bento-heading-row' });
        headingRow.createEl('h3', { text: opts.title, cls: 'sc-bento-title' });
        if (opts.badge) {
            headingRow.createSpan({ text: opts.badge, cls: 'sc-studio-badge' });
        }
        if (opts.subtitle) {
            titles.createDiv({ text: opts.subtitle, cls: 'sc-bento-subtitle' });
        }

        if (opts.activeMode && opts.onSwitchMode) {
            const switcher = topRow.createDiv({ cls: 'sc-bento-mode-pill' });
            const modes: Array<{ id: 'single' | 'multi' | 'inline'; label: string; icon: string }> = [
                { id: 'single', label: 'Single', icon: 'file-text' },
                { id: 'multi', label: 'Dashboard', icon: 'generative-dashboard' },
                { id: 'inline', label: 'Inline Pill', icon: 'tag' }
            ];
            for (const m of modes) {
                const btn = switcher.createEl('button', {
                    type: 'button',
                    cls: `sc-bento-mode-btn${opts.activeMode === m.id ? ' is-active' : ''}`
                });
                const ic = btn.createSpan({ cls: 'sc-bento-mode-ic' });
                renderUiIcon(ic, m.icon);
                btn.createSpan({ text: m.label });
                if (opts.activeMode !== m.id) {
                    btn.onclick = () => opts.onSwitchMode?.(m.id);
                }
            }
        }

        return header;
    }

    /**
     * Creates a bento card with an uppercase title and optional Lucide icon.
     */
    protected createBentoCard(parent: HTMLElement, title: string, icon?: string): HTMLElement {
        const card = parent.createDiv({ cls: 'sc-bento-card' });
        const head = card.createDiv({ cls: 'sc-bento-card-head' });
        if (icon) {
            const ic = head.createSpan({ cls: 'sc-bento-card-ic' });
            renderUiIcon(ic, icon);
        }
        head.createEl('h4', { text: title, cls: 'sc-bento-card-title' });
        return card;
    }

    /**
     * Creates a segmented button group for discrete choices (font size, list columns, alignments).
     */
    protected createSegmentedControl<T extends string>(
        parent: HTMLElement,
        options: SegmentedOption<T>[],
        currentValue: T,
        onChange: (val: T) => void
    ): HTMLElement {
        const group = parent.createDiv({ cls: 'sc-seg-group' });
        const buttons: HTMLButtonElement[] = [];

        options.forEach((opt, idx) => {
            const btn = group.createEl('button', {
                type: 'button',
                cls: `sc-seg-btn${opt.value === currentValue ? ' is-active' : ''}`
            });
            if (opt.title || opt.label) btn.setAttribute('title', opt.title || opt.label || '');
            if (opt.icon) {
                const ic = btn.createSpan({ cls: 'sc-seg-ic' });
                setIcon(ic, opt.icon);
            }
            if (opt.label) {
                btn.createSpan({ text: opt.label, cls: 'sc-seg-lbl' });
            }
            btn.onclick = () => {
                buttons.forEach((b, bIdx) => b.classList.toggle('is-active', bIdx === idx));
                onChange(opt.value);
            };
            buttons.push(btn);
        });

        return group;
    }

    /**
     * Creates a CSS-Grid-aligned compact slider without wrapper divs or display:contents.
     */
    protected createCompactSlider(
        parent: HTMLElement,
        opts: {
            label: string;
            icon?: string;
            min: number;
            max: number;
            step?: number;
            value: number;
            unit?: string;
            onChange: (val: number) => void;
        }
    ): { input: HTMLInputElement; valueEl: HTMLSpanElement } {
        const unit = opts.unit ?? '';
        const wrap = parent.createDiv({ cls: 'sc-slider-item' });
        wrap.setAttribute('title', opts.label);

        const left = wrap.createSpan({ cls: 'sc-slider-icon' });
        if (opts.icon) {
            setIcon(left.createSpan({ cls: 'sc-slider-svg' }), opts.icon);
        }
        left.createSpan({ text: opts.label, cls: 'sc-slider-name' });

        const valueEl = wrap.createSpan({ text: `${opts.value}${unit}`, cls: 'sc-slider-val' });
        const input = wrap.createEl('input', { type: 'range', cls: 'sc-slider-range' });
        input.min = String(opts.min);
        input.max = String(opts.max);
        if (opts.step !== undefined) input.step = String(opts.step);
        input.value = String(opts.value);
        input.setAttribute('aria-label', opts.label);

        input.addEventListener('input', () => {
            const val = opts.step !== undefined && opts.step % 1 !== 0
                ? parseFloat(input.value)
                : parseInt(input.value, 10);
            valueEl.setText(`${val}${unit}`);
            opts.onChange(val);
        });

        return { input, valueEl };
    }

    /**
     * Creates a compact toggle row using Obsidian's checkbox-container switch styling.
     */
    protected createToggleRow(
        parent: HTMLElement,
        opts: {
            label: string;
            desc?: string;
            value: boolean;
            onChange: (next: boolean) => void;
        }
    ): HTMLElement {
        const row = parent.createDiv({ cls: 'sc-toggle-row' });
        const info = row.createDiv({ cls: 'sc-toggle-info' });
        info.createDiv({ text: opts.label, cls: 'sc-toggle-label' });
        if (opts.desc) {
            info.createDiv({ text: opts.desc, cls: 'sc-toggle-desc' });
        }

        const toggleWrap = row.createDiv({ cls: `checkbox-container${opts.value ? ' is-enabled' : ''}` });
        const input = toggleWrap.createEl('input', { type: 'checkbox' });
        input.checked = opts.value;

        toggleWrap.onclick = () => {
            const next = !input.checked;
            input.checked = next;
            toggleWrap.classList.toggle('is-enabled', next);
            opts.onChange(next);
        };

        return row;
    }

    private scrollBoardIntoView(boardEl: HTMLElement): void {
        window.requestAnimationFrame(() => {
            if (!boardEl.isConnected) return;
            boardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
    }

    private closeCurrentColorBoard(): void {
        if (this._activeColorBoardHost) {
            this._activeColorBoardHost.empty();
            this._activeColorBoardHost.removeClass('is-open');
            this._activeColorBoardHost = null;
        }
        if (this._activeColorSwatchBtn) {
            this._activeColorSwatchBtn.removeClass('is-open');
            this._activeColorSwatchBtn = null;
        }
    }

    /**
     * Renders the HSV Saturation/Brightness gradient board + Hue slider + palette dots into any host element.
     */
    private renderVisualColorBoard(
        boardHost: HTMLElement,
        opts: {
            value: string;
            defaultColor: string;
            palette?: { name: string; color?: string; hex?: string }[];
            heading?: string;
            onClose?: () => void;
            onPick: (val: string) => void;
        }
    ): void {
        if (opts.heading) {
            const bar = boardHost.createDiv({ cls: 'sc-vcp-head' });
            bar.createSpan({ text: opts.heading, cls: 'sc-vcp-head-title' });
            if (opts.onClose) {
                const closeX = bar.createEl('button', { type: 'button', cls: 'sc-vcp-close', title: 'Close picker' });
                setIcon(closeX, 'x');
                closeX.onclick = opts.onClose;
            }
        }

        const resolvedInit = lookupPaletteColor(opts.value, opts.palette);
        const currentHex = /^#[0-9a-fA-F]{6}$/.test(resolvedInit) ? resolvedInit : opts.defaultColor;
        const hsv = hexToHsv(currentHex);

        const boardWrap = boardHost.createDiv({ cls: 'sc-vcp' });
        const svBoard = boardWrap.createDiv({ cls: 'sc-vcp-board' });
        const svThumb = svBoard.createDiv({ cls: 'sc-vcp-thumb' });

        const rightCol = boardWrap.createDiv({ cls: 'sc-vcp-side' });
        const hueSlider = rightCol.createEl('input', { type: 'range', cls: 'sc-vcp-hue' });
        hueSlider.min = '0';
        hueSlider.max = '360';
        hueSlider.value = String(hsv.h);

        const syncBoardVisuals = () => {
            const hueColor = hsvToHex(hsv.h, 100, 100);
            const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
            svBoard.setCssProps({ '--sc-vcp-hue': hueColor });
            svThumb.setCssProps({
                '--sc-vcp-x': `${hsv.s}%`,
                '--sc-vcp-y': `${100 - hsv.v}%`,
                '--sc-vcp-active': hex
            });
        };
        syncBoardVisuals();

        const updateSvFromPointer = (e: PointerEvent) => {
            const rect = svBoard.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            hsv.s = Math.round(nx * 100);
            hsv.v = Math.round((1 - ny) * 100);
            const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
            syncBoardVisuals();
            opts.onPick(hex);
        };

        svBoard.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            svBoard.setPointerCapture(e.pointerId);
            updateSvFromPointer(e);
        });
        svBoard.addEventListener('pointermove', (e) => {
            if (e.buttons === 1) updateSvFromPointer(e);
        });

        hueSlider.addEventListener('input', () => {
            hsv.h = parseInt(hueSlider.value, 10);
            const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
            syncBoardVisuals();
            opts.onPick(hex);
        });

        if (opts.palette && opts.palette.length > 0) {
            const palRow = rightCol.createDiv({ cls: 'sc-vcp-pal' });
            opts.palette.slice(0, 12).forEach(p => {
                const dotColor = p.color || p.hex || '';
                if (!dotColor) return;
                const chip = palRow.createEl('button', {
                    type: 'button',
                    cls: 'sc-vcp-pal-dot',
                    title: p.name
                });
                chip.setCssProps({ '--sc-dot-color': dotColor });
                chip.onclick = () => {
                    const nextHsv = hexToHsv(dotColor);
                    hsv.h = nextHsv.h;
                    hsv.s = nextHsv.s;
                    hsv.v = nextHsv.v;
                    hueSlider.value = String(hsv.h);
                    syncBoardVisuals();
                    opts.onPick(p.name);
                };
            });
        }
    }

    /**
     * Creates a color row (inline or stacked tile) with a clickable swatch that expands an HSV Saturation/Hue board.
     */
    protected createCompactColorRow(
        parent: HTMLElement,
        opts: {
            label: string;
            value: string;
            defaultColor: string;
            placeholder?: string;
            palette?: { name: string; color?: string; hex?: string }[];
            stacked?: boolean;
            boardHost?: HTMLElement;
            onChange: (val: string) => void;
        }
    ): { textInput: HTMLInputElement } {
        const container = parent.createDiv({ cls: `sc-color-block${opts.stacked ? ' is-tile' : ''}` });
        const row = container.createDiv({ cls: opts.stacked ? 'sc-color-tile-inner' : 'sc-color-row' });
        row.createDiv({ text: opts.label, cls: 'sc-color-label' });

        const controls = row.createDiv({ cls: 'sc-color-controls' });

        const swatchBtn = controls.createEl('button', {
            type: 'button',
            cls: 'sc-color-swatch-btn',
            title: `Pick ${opts.label}`
        });
        const setSwatch = (val: string) => {
            const trimmed = (val || '').trim();
            if (!trimmed) {
                swatchBtn.addClass('is-empty');
                swatchBtn.setCssProps({ '--sc-swatch-color': 'transparent' });
                return;
            }
            const resolved = lookupPaletteColor(trimmed, opts.palette);
            swatchBtn.removeClass('is-empty');
            swatchBtn.setCssProps({ '--sc-swatch-color': resolved });
        };
        setSwatch(opts.value);

        const textInput = controls.createEl('input', { type: 'text', cls: 'sc-color-text' });
        textInput.value = opts.value || '';
        textInput.placeholder = opts.placeholder || 'Default';

        const clearBtn = controls.createEl('button', { type: 'button', cls: 'sc-color-clear', title: 'Reset color' });
        setIcon(clearBtn, 'x');

        const boardHost = opts.boardHost ?? container.createDiv({ cls: 'sc-color-board-host' });

        swatchBtn.onclick = () => {
            const wasThisOpen = this._activeColorSwatchBtn === swatchBtn;
            this.closeCurrentColorBoard();
            if (wasThisOpen) return;

            boardHost.empty();
            boardHost.addClass('is-open');
            swatchBtn.addClass('is-open');
            this._activeColorBoardHost = boardHost;
            this._activeColorSwatchBtn = swatchBtn;

            this.renderVisualColorBoard(boardHost, {
                value: textInput.value,
                defaultColor: opts.defaultColor,
                palette: opts.palette,
                heading: opts.boardHost ? `Color Picker: ${opts.label}` : undefined,
                onClose: () => this.closeCurrentColorBoard(),
                onPick: (picked) => {
                    textInput.value = picked;
                    setSwatch(picked);
                    opts.onChange(picked);
                }
            });
            this.scrollBoardIntoView(boardHost);
        };

        textInput.addEventListener('input', () => {
            const v = textInput.value.trim();
            setSwatch(v);
            opts.onChange(v);
        });

        clearBtn.onclick = () => {
            textInput.value = '';
            setSwatch('');
            opts.onChange('');
        };

        return { textInput };
    }

    /**
     * Creates a Gradient Fill tile matching the 4×2 color grid that expands a full Multi-Stop Gradient Studio
     * supporting 2..N color stops (hex + visual HSV picker), direction/type (Horizontal, Vertical, Diagonal,
     * Radial, Conic/Mix, Rainbow), custom angle, and quick curated presets.
     */
    protected createGradientTile(
        parent: HTMLElement,
        opts: {
            value: string;
            palette: { name: string; color?: string; hex?: string }[];
            boardHost: HTMLElement;
            onChange: (val: string) => void;
        }
    ): void {
        const tile = parent.createDiv({ cls: 'sc-color-block is-tile sc-grad-tile' });
        const inner = tile.createDiv({ cls: 'sc-color-tile-inner' });
        inner.createDiv({ text: 'Gradient Fill', cls: 'sc-color-label' });

        const controls = inner.createDiv({ cls: 'sc-color-controls' });

        const swatchBtn = controls.createEl('button', {
            type: 'button',
            cls: 'sc-color-swatch-btn sc-grad-swatch-btn',
            title: 'Open Gradient Studio Mixer'
        });

        const textInput = controls.createEl('input', { type: 'text', cls: 'sc-color-text' });
        textInput.value = opts.value || '';
        textInput.placeholder = 'Off (click box)';

        const clearBtn = controls.createEl('button', { type: 'button', cls: 'sc-color-clear', title: 'Clear gradient' });
        setIcon(clearBtn, 'x');

        const syncTileSwatch = (rawVal: string) => {
            const trimmed = (rawVal || '').trim();
            if (!trimmed) {
                swatchBtn.addClass('is-empty');
                swatchBtn.setCssProps({ '--sc-swatch-color': 'transparent', '--sc-grad-preview': 'none' });
                return;
            }
            const parsed = parseGradientIntoState(trimmed);
            const cssGrad = composeCssGradient(parsed, opts.palette);
            swatchBtn.removeClass('is-empty');
            swatchBtn.setCssProps({ '--sc-grad-preview': cssGrad });
        };
        syncTileSwatch(opts.value);

        const openGradientStudio = () => {
            opts.boardHost.empty();
            opts.boardHost.addClass('is-open');
            swatchBtn.addClass('is-open');
            this._activeColorBoardHost = opts.boardHost;
            this._activeColorSwatchBtn = swatchBtn;

            const state = parseGradientIntoState(textInput.value);
            let activeStopIdx: number | null = null;

            const studio = opts.boardHost.createDiv({ cls: 'sc-grad-studio' });
            this.scrollBoardIntoView(opts.boardHost);

            // Top bar: title + live gradient preview bar + close
            const head = studio.createDiv({ cls: 'sc-vcp-head' });
            head.createSpan({ text: 'Gradient Studio · Multi-Stop Mixer', cls: 'sc-vcp-head-title' });
            const liveBar = head.createDiv({ cls: 'sc-grad-live-bar' });
            const closeBtn = head.createEl('button', { type: 'button', cls: 'sc-vcp-close', title: 'Close Gradient Studio' });
            setIcon(closeBtn, 'x');
            closeBtn.onclick = () => this.closeCurrentColorBoard();

            const syncAll = (emit = true) => {
                const cssPreview = composeCssGradient(state, opts.palette);
                liveBar.setCssProps({ '--sc-grad-preview': cssPreview });
                if (emit) {
                    const out = serializeGradientValue(state, opts.palette);
                    textInput.value = out;
                    syncTileSwatch(out);
                    opts.onChange(out);
                }
            };
            syncAll(false);

            // Direction & Mix Style Row
            const dirRow = studio.createDiv({ cls: 'sc-grad-dir-row' });
            const dirModes: Array<{
                id: string;
                label: string;
                mode: GradientMode;
                angle: number;
                rainbow?: boolean;
            }> = [
                { id: 'horiz', label: 'Horiz →', mode: 'linear', angle: 90 },
                { id: 'vert', label: 'Vert ↓', mode: 'linear', angle: 180 },
                { id: 'diag1', label: 'Diag ↘', mode: 'linear', angle: 135 },
                { id: 'diag2', label: 'Diag ↗', mode: 'linear', angle: 45 },
                { id: 'radial', label: 'Radial ◉', mode: 'radial', angle: 0 },
                { id: 'conic', label: 'Side Mix ◐', mode: 'conic', angle: 0 },
                { id: 'rainbow', label: 'Rainbow ✦', mode: 'linear', angle: 90, rainbow: true }
            ];

            const dirButtons: Array<{ def: typeof dirModes[number]; el: HTMLButtonElement }> = [];
            const syncDirActive = () => {
                const isRainbowStops = state.stops.length >= 6 && state.stops[0].toLowerCase() === '#ff4d4d';
                dirButtons.forEach(({ def, el }) => {
                    const active = def.rainbow
                        ? isRainbowStops
                        : !isRainbowStops && def.mode === state.mode && (def.mode === 'radial' || def.angle === state.angle);
                    el.classList.toggle('is-active', active);
                });
            };

            const stopsSection = studio.createDiv({ cls: 'sc-grad-stops-section' });
            const stopsGrid = stopsSection.createDiv({ cls: 'sc-grad-stops' });
            const stopPickerHost = stopsSection.createDiv({ cls: 'sc-grad-stop-picker-host' });

            const angleWrap = studio.createDiv({ cls: 'sc-grad-angle-row' });
            angleWrap.createSpan({ text: 'Angle', cls: 'sc-grad-mini-lbl' });
            const angleRange = angleWrap.createEl('input', { type: 'range', cls: 'sc-slider-range' });
            angleRange.min = '0';
            angleRange.max = '360';
            angleRange.step = '15';
            angleRange.value = String(state.angle);
            const angleVal = angleWrap.createSpan({ text: `${state.angle}°`, cls: 'sc-slider-val' });

            const syncAngleVisibility = () => {
                angleWrap.classList.toggle('is-disabled', state.mode === 'radial');
                angleRange.disabled = state.mode === 'radial';
                angleRange.value = String(state.angle);
                angleVal.setText(state.mode === 'radial' ? 'Radial' : `${state.angle}°`);
            };

            angleRange.addEventListener('input', () => {
                state.angle = parseInt(angleRange.value, 10) || 0;
                angleVal.setText(`${state.angle}°`);
                syncDirActive();
                syncAll(true);
            });

            const renderStops = () => {
                stopsGrid.empty();
                stopPickerHost.empty();
                stopPickerHost.removeClass('is-open');

                state.stops.forEach((stopVal, idx) => {
                    const chip = stopsGrid.createDiv({ cls: `sc-grad-stop-chip${activeStopIdx === idx ? ' is-editing' : ''}` });

                    const stopSwatch = chip.createEl('button', {
                        type: 'button',
                        cls: 'sc-color-swatch-btn sc-grad-stop-swatch',
                        title: `Color ${idx + 1}`
                    });
                    const setStopSwatch = (v: string) => {
                        stopSwatch.setCssProps({ '--sc-swatch-color': lookupPaletteColor(v, opts.palette) || '#667eea' });
                    };
                    setStopSwatch(stopVal);

                    const stopInput = chip.createEl('input', {
                        type: 'text',
                        value: stopVal,
                        placeholder: '#hex',
                        cls: 'sc-grad-stop-input'
                    });

                    stopInput.addEventListener('input', () => {
                        state.stops[idx] = stopInput.value.trim() || '#667eea';
                        setStopSwatch(state.stops[idx]);
                        syncAll(true);
                    });

                    stopSwatch.onclick = () => {
                        if (activeStopIdx === idx && stopPickerHost.hasClass('is-open')) {
                            activeStopIdx = null;
                            chip.removeClass('is-editing');
                            stopPickerHost.empty();
                            stopPickerHost.removeClass('is-open');
                            return;
                        }
                        stopsGrid.querySelectorAll('.sc-grad-stop-chip').forEach(el => el.removeClass('is-editing'));
                        activeStopIdx = idx;
                        chip.addClass('is-editing');
                        stopPickerHost.empty();
                        stopPickerHost.addClass('is-open');
                        this.renderVisualColorBoard(stopPickerHost, {
                            value: state.stops[idx],
                            defaultColor: '#667eea',
                            palette: opts.palette,
                            heading: `Color Stop #${idx + 1}`,
                            onClose: () => {
                                activeStopIdx = null;
                                chip.removeClass('is-editing');
                                stopPickerHost.empty();
                                stopPickerHost.removeClass('is-open');
                            },
                            onPick: (picked) => {
                                state.stops[idx] = picked;
                                stopInput.value = picked;
                                setStopSwatch(picked);
                                syncAll(true);
                            }
                        });
                    };

                    if (state.stops.length > 2) {
                        const rmBtn = chip.createEl('button', {
                            type: 'button',
                            cls: 'sc-grad-stop-rm',
                            title: 'Remove color stop'
                        });
                        setIcon(rmBtn, 'x');
                        rmBtn.onclick = () => {
                            state.stops.splice(idx, 1);
                            if (activeStopIdx === idx) activeStopIdx = null;
                            else if (activeStopIdx !== null && activeStopIdx > idx) activeStopIdx--;
                            renderStops();
                            syncDirActive();
                            syncAll(true);
                        };
                    }
                });

                const addBtn = stopsGrid.createEl('button', {
                    type: 'button',
                    cls: 'sc-grad-add-stop',
                    title: 'Add another color to mix'
                });
                const addIc = addBtn.createSpan({ cls: 'sc-btn-ic' });
                setIcon(addIc, 'plus');
                addBtn.createSpan({ text: 'Add Color' });
                addBtn.onclick = () => {
                    const nextColor = EXTRA_STOP_CYCLE[state.stops.length % EXTRA_STOP_CYCLE.length];
                    state.stops.push(nextColor);
                    activeStopIdx = state.stops.length - 1;
                    renderStops();
                    syncDirActive();
                    syncAll(true);
                };
            };

            dirModes.forEach(def => {
                const btn = dirRow.createEl('button', {
                    type: 'button',
                    text: def.label,
                    cls: 'sc-seg-btn sc-grad-dir-btn'
                });
                dirButtons.push({ def, el: btn });
                btn.onclick = () => {
                    if (def.rainbow) {
                        state.stops = ['#ff4d4d', '#ffa64d', '#ffd24d', '#4dff88', '#4da6ff', '#b84dff'];
                        state.mode = 'linear';
                        state.angle = 90;
                    } else {
                        state.mode = def.mode;
                        state.angle = def.angle;
                    }
                    syncAngleVisibility();
                    syncDirActive();
                    renderStops();
                    syncAll(true);
                };
            });

            syncAngleVisibility();
            syncDirActive();
            renderStops();

            // Quick Presets Row
            const presetsRow = studio.createDiv({ cls: 'sc-grad-presets' });
            presetsRow.createSpan({ text: 'Presets:', cls: 'sc-grad-mini-lbl' });
            GRADIENT_MIX_PRESETS.forEach(p => {
                const pBtn = presetsRow.createEl('button', {
                    type: 'button',
                    cls: 'sc-grad-preset-pill',
                    title: p.name
                });
                const dot = pBtn.createSpan({ cls: 'sc-grad-preset-dot' });
                dot.setCssProps({ '--sc-grad-preview': composeCssGradient({ mode: p.mode, angle: p.angle, stops: p.stops }, opts.palette) });
                pBtn.createSpan({ text: p.name });
                pBtn.onclick = () => {
                    state.mode = p.mode;
                    state.angle = p.angle;
                    state.stops = [...p.stops];
                    activeStopIdx = null;
                    syncAngleVisibility();
                    syncDirActive();
                    renderStops();
                    syncAll(true);
                };
            });
        };

        swatchBtn.onclick = () => {
            const wasOpen = this._activeColorSwatchBtn === swatchBtn;
            this.closeCurrentColorBoard();
            if (!wasOpen) openGradientStudio();
        };

        textInput.addEventListener('input', () => {
            const v = textInput.value.trim();
            syncTileSwatch(v);
            opts.onChange(v);
        });

        clearBtn.onclick = () => {
            textInput.value = '';
            syncTileSwatch('');
            if (this._activeColorSwatchBtn === swatchBtn) {
                this.closeCurrentColorBoard();
            }
            opts.onChange('');
        };
    }

    /**
     * Renders the universal 2-column Bento Callout Editor shared by Single Callout Studio,
     * Multi-Column Dashboard Box Editor, and Settings Custom Style Editor.
     */
    protected renderUniversalCalloutBento(
        parentGrid: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: {
            settings: SpecialCalloutsSettings;
            onChange: () => void;
            onTypeChange?: (nextType: string, draft: UniversalCalloutDraft) => void;
            onTitleInput?: (nextTitle: string) => void;
            showContentEditor?: boolean;
            contentPlaceholder?: string;
            editorRows?: number;
            onSuggesterCreated?: (closeFn: () => void) => void;
            showColCount?: boolean;
            isInlineMode?: boolean;
            customIdentityCard?: (leftCol: HTMLElement) => void;
            contentHeaderAction?: { label: string; icon: string; onClick: () => void };
        }
    ): void {
        this._activeColorBoardHost = null;
        this._activeColorSwatchBtn = null;

        const topSlot = parentGrid.createDiv({ cls: 'sc-bento-top' });
        const leftCol = parentGrid.createDiv({ cls: 'sc-bento-col' });
        const rightCol = parentGrid.createDiv({ cls: 'sc-bento-col' });
        const bottomSlot = parentGrid.createDiv({ cls: 'sc-bento-bottom' });

        if (opts.customIdentityCard) {
            opts.customIdentityCard(topSlot);
        } else {
            this.renderBentoIdentityCard(topSlot, draft, opts);
        }
        this.renderBentoTypographyCard(leftCol, draft, opts);
        this.renderBentoBordersCard(rightCol, draft, opts);
        this.renderBentoColorsCard(bottomSlot, draft, opts);
    }

    private renderBentoIdentityCard(
        topSlot: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: {
            settings: SpecialCalloutsSettings;
            onChange: () => void;
            onTypeChange?: (nextType: string, draft: UniversalCalloutDraft) => void;
            onTitleInput?: (nextTitle: string) => void;
            showContentEditor?: boolean;
            contentPlaceholder?: string;
            editorRows?: number;
            onSuggesterCreated?: (closeFn: () => void) => void;
            isInlineMode?: boolean;
            contentHeaderAction?: { label: string; icon: string; onClick: () => void };
        }
    ): void {
        const contentCard = this.createBentoCard(topSlot, 'Content & Identity', 'line-md-document-code');
        if (opts.contentHeaderAction) {
            const head = contentCard.querySelector('.sc-bento-card-head');
            if (head) {
                const actBtn = head.createEl('button', { type: 'button', cls: 'sc-bento-head-action' });
                const ic = actBtn.createSpan({ cls: 'sc-btn-ic' });
                setIcon(ic, opts.contentHeaderAction.icon);
                actBtn.createSpan({ text: opts.contentHeaderAction.label });
                actBtn.onclick = opts.contentHeaderAction.onClick;
            }
        }

        const topCtrl = contentCard.createDiv({ cls: 'sc-bento-type-row' });
        const typeField = topCtrl.createDiv({ cls: 'sc-bento-field' });
        typeField.createDiv({ text: 'Callout Type', cls: 'sc-bento-sublabel' });

        const titleField = topCtrl.createDiv({ cls: 'sc-bento-field' });
        titleField.createDiv({ text: opts.isInlineMode ? 'Pill Label' : 'Header Title', cls: 'sc-bento-sublabel' });
        const titleInput = titleField.createEl('input', {
            type: 'text',
            value: draft.title,
            placeholder: opts.isInlineMode ? 'Pill Label' : 'Callout Title',
            cls: 'sc-bento-input'
        });

        this.renderSearchableTypeCombobox(typeField, draft, opts, () => {
            titleInput.value = draft.title;
        });

        titleInput.oninput = () => {
            draft.title = titleInput.value;
            opts.onTitleInput?.(draft.title);
            opts.onChange();
        };

        if (!opts.isInlineMode && opts.showContentEditor !== false) {
            const editorComp = createMarkdownEditorWithToolbar({
                container: contentCard,
                app: this.app,
                initialValue: draft.content,
                placeholder: opts.contentPlaceholder || 'Type callout content, [[links]], #tags, or lists...',
                rows: opts.editorRows ?? 3,
                onChange: (val) => {
                    draft.content = val;
                    opts.onChange();
                }
            });
            this.registerSuggesterCloser(editorComp.closeSuggester);
            opts.onSuggesterCreated?.(editorComp.closeSuggester);
        }
    }

    private renderSearchableTypeCombobox(
        container: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: {
            settings: SpecialCalloutsSettings;
            isInlineMode?: boolean;
            onChange: () => void;
            onTypeChange?: (nextType: string, draft: UniversalCalloutDraft) => void;
        },
        syncTitleInput: () => void
    ): void {
        interface TypeOption {
            value: string;
            label: string;
            icon: string;
            badge: string;
        }

        const allOptions: TypeOption[] = [];
        if (opts.isInlineMode && opts.settings.inlinePresets) {
            for (const s of opts.settings.inlinePresets) {
                allOptions.push({
                    value: `custom:${s.name}`,
                    label: s.name,
                    icon: s.icon || 'tag',
                    badge: 'Inline Pill'
                });
            }
        }
        for (const s of opts.settings.customStyles || []) {
            allOptions.push({
                value: `custom:${s.name}`,
                label: s.name,
                icon: s.icon || 'sparkles',
                badge: 'Preset'
            });
        }
        for (const [key, style] of Object.entries(DEFAULT_STANDARD_STYLES)) {
            allOptions.push({
                value: key,
                label: key,
                icon: style.icon || 'pencil',
                badge: 'Standard'
            });
        }

        const combo = container.createDiv({ cls: 'sc-type-combo' });
        const inputWrap = combo.createDiv({ cls: 'sc-type-combo-input-wrap' });
        const input = inputWrap.createEl('input', {
            type: 'text',
            value: draft.type,
            placeholder: 'Search or type callout...',
            cls: 'sc-bento-input sc-type-combo-input'
        });
        const chevronBtn = inputWrap.createEl('button', {
            type: 'button',
            cls: 'sc-type-combo-toggle',
            title: 'Show callout types'
        });
        setIcon(chevronBtn, 'chevron-down');

        const menu = combo.createDiv({ cls: 'sc-type-combo-menu sc-hidden' });
        let isOpen = false;
        let activeIdx = 0;
        let currentItems: TypeOption[] = [];

        const closeMenu = () => {
            if (!isOpen) return;
            isOpen = false;
            menu.addClass('sc-hidden');
        };
        this.registerSuggesterCloser(closeMenu);

        const selectValue = (val: string, displayLabel: string) => {
            input.value = displayLabel;
            closeMenu();
            if (opts.onTypeChange) {
                opts.onTypeChange(val, draft);
                syncTitleInput();
            } else {
                draft.type = displayLabel;
            }
            opts.onChange();
        };

        const renderMenu = (query: string) => {
            menu.empty();
            const q = query.trim().toLowerCase();
            if (!q) {
                currentItems = allOptions.slice();
            } else {
                const starts: TypeOption[] = [];
                const contains: TypeOption[] = [];
                for (const item of allOptions) {
                    const lower = item.label.toLowerCase();
                    if (lower.startsWith(q)) starts.push(item);
                    else if (lower.includes(q)) contains.push(item);
                }
                currentItems = [...starts, ...contains];
            }

            const hasExact = q.length > 0 && allOptions.some(o => o.label.toLowerCase() === q);
            if (q && !hasExact) {
                currentItems.push({
                    value: q,
                    label: q,
                    icon: 'plus',
                    badge: 'Custom'
                });
            }

            if (activeIdx >= currentItems.length) activeIdx = 0;

            currentItems.forEach((item, idx) => {
                const row = menu.createDiv({
                    cls: `sc-type-combo-item${idx === activeIdx ? ' is-active' : ''}`
                });
                const ic = row.createSpan({ cls: 'sc-type-combo-ic' });
                setIcon(ic, item.icon);
                row.createSpan({ cls: 'sc-type-combo-label', text: item.label });
                row.createSpan({ cls: 'sc-type-combo-badge', text: item.badge });
                row.onmousedown = (evt) => {
                    evt.preventDefault();
                    selectValue(item.value, item.label);
                };
            });
        };

        const openMenu = (showAll = false) => {
            isOpen = true;
            activeIdx = 0;
            renderMenu(showAll ? '' : input.value);
            menu.removeClass('sc-hidden');
        };

        input.addEventListener('focus', () => {
            input.select();
            openMenu(true);
        });
        input.addEventListener('input', () => {
            activeIdx = 0;
            openMenu(false);
        });
        input.addEventListener('keydown', (evt) => {
            if (!isOpen && (evt.key === 'ArrowDown' || evt.key === 'ArrowUp')) {
                evt.preventDefault();
                openMenu(true);
                return;
            }
            if (!isOpen) return;

            if (evt.key === 'ArrowDown') {
                evt.preventDefault();
                if (currentItems.length > 0) {
                    activeIdx = (activeIdx + 1) % currentItems.length;
                    renderMenu(input.value);
                    menu.querySelector('.sc-type-combo-item.is-active')?.scrollIntoView({ block: 'nearest' });
                }
            } else if (evt.key === 'ArrowUp') {
                evt.preventDefault();
                if (currentItems.length > 0) {
                    activeIdx = (activeIdx - 1 + currentItems.length) % currentItems.length;
                    renderMenu(input.value);
                    menu.querySelector('.sc-type-combo-item.is-active')?.scrollIntoView({ block: 'nearest' });
                }
            } else if (evt.key === 'Enter') {
                evt.preventDefault();
                const chosen = currentItems[activeIdx];
                if (chosen) {
                    selectValue(chosen.value, chosen.label);
                } else if (input.value.trim()) {
                    const clean = input.value.trim().toLowerCase().replace(/\s+/g, '-');
                    selectValue(clean, clean);
                }
            } else if (evt.key === 'Escape') {
                evt.preventDefault();
                closeMenu();
            }
        });

        chevronBtn.onmousedown = (evt) => {
            evt.preventDefault();
            if (isOpen) {
                closeMenu();
            } else {
                input.focus();
                openMenu(true);
            }
        };

        const doc = container.ownerDocument;
        const onDocClick = (evt: MouseEvent) => {
            if (!combo.isConnected) {
                doc.removeEventListener('mousedown', onDocClick);
                return;
            }
            if (!combo.contains(evt.target as Node)) {
                closeMenu();
            }
        };
        doc.addEventListener('mousedown', onDocClick);
        this.registerSuggesterCloser(() => doc.removeEventListener('mousedown', onDocClick));
    }

    private renderBentoTypographyCard(
        leftCol: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: { onChange: () => void; isInlineMode?: boolean }
    ): void {
        const typoCard = this.createBentoCard(leftCol, 'Icon & Typography', 'line-md-pencil-twotone');

        const iconField = typoCard.createDiv({ cls: 'sc-bento-field-row' });
        iconField.createDiv({ text: opts.isInlineMode ? 'Pill Icon' : 'Header Icon', cls: 'sc-bento-label' });
        const iconCtrls = iconField.createDiv({ cls: 'sc-bento-icon-ctrls' });

        const pickBtn = iconCtrls.createEl('button', { type: 'button', cls: 'sc-bento-icon-btn' });
        const renderPickBtn = () => {
            pickBtn.empty();
            const ic = pickBtn.createSpan({ cls: 'sc-btn-ic' });
            setIcon(ic, draft.iconName || 'pencil');
            pickBtn.createSpan({ text: draft.iconName || 'Choose icon' });
        };
        renderPickBtn();
        pickBtn.onclick = () => {
            new IconPickerModal(
                this.app,
                (selected: string) => {
                    draft.iconName = selected;
                    renderPickBtn();
                    opts.onChange();
                },
                draft.iconName
            ).open();
        };

        const hideBtn = iconCtrls.createEl('button', {
            type: 'button',
            cls: `sc-bento-icon-toggle${draft.noIcon ? ' is-active' : ''}`,
            title: 'Hide icon (no-icon)'
        });
        setIcon(hideBtn, draft.noIcon ? 'eye-off' : 'eye');
        hideBtn.onclick = () => {
            draft.noIcon = !draft.noIcon;
            hideBtn.classList.toggle('is-active', draft.noIcon);
            hideBtn.empty();
            setIcon(hideBtn, draft.noIcon ? 'eye-off' : 'eye');
            opts.onChange();
        };

        this.createLabeledSelectRow(typoCard, 'Font Family', FONT_OPTIONS, draft.font || '', (val) => {
            draft.font = val;
            opts.onChange();
        });

        const sizeRow = typoCard.createDiv({ cls: 'sc-bento-field-row' });
        sizeRow.createDiv({ text: 'Font Size', cls: 'sc-bento-label' });
        this.createSegmentedControl(
            sizeRow,
            [
                { value: '1', label: 'XS' },
                { value: '2', label: 'S' },
                { value: '3', label: 'M' },
                { value: '4', label: 'L' },
                { value: '5', label: 'XL' }
            ],
            String(draft.fontSize || 3),
            (val) => {
                draft.fontSize = parseInt(val, 10);
                opts.onChange();
            }
        );

        if (!opts.isInlineMode) {
            const alignRow = typoCard.createDiv({ cls: 'sc-bento-field-row' });
            alignRow.createDiv({ text: 'Alignment', cls: 'sc-bento-label' });
            const currentAlign: 'left' | 'title' | 'all' = draft.center ? 'all' : (draft.titleCenter ? 'title' : 'left');
            this.createSegmentedControl(
                alignRow,
                [
                    { value: 'left', label: 'Left' },
                    { value: 'title', label: 'Title' },
                    { value: 'all', label: 'All' }
                ],
                currentAlign,
                (val) => {
                    draft.titleCenter = val === 'title';
                    draft.center = val === 'all';
                    opts.onChange();
                }
            );
        }
    }

    private renderBentoBordersCard(
        rightCol: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: { showColCount?: boolean; onChange: () => void; isInlineMode?: boolean }
    ): void {
        const borderCard = this.createBentoCard(rightCol, 'Borders & Layout', 'line-md-grid-3-twotone');

        this.createLabeledSelectRow(
            borderCard,
            'Border Style',
            [...BORDER_STYLES, { value: 'none', label: 'None' }],
            draft.borderStyle || 'solid',
            (val) => {
                draft.borderStyle = val;
                opts.onChange();
            }
        );

        const sliderPair = borderCard.createDiv({ cls: 'sc-bento-pair-row' });
        this.createCompactSlider(sliderPair, {
            label: 'Border width',
            icon: 'minus',
            min: 0,
            max: 8,
            step: 1,
            value: parseInt(draft.borderWidth || '1', 10) || 1,
            unit: 'px',
            onChange: (val) => {
                draft.borderWidth = `${val}px`;
                opts.onChange();
            }
        });

        this.createCompactSlider(sliderPair, {
            label: 'Corner radius',
            icon: 'square',
            min: 0,
            max: 30,
            step: 1,
            value: parseInt(draft.borderRadius || '8', 10) || 8,
            unit: 'px',
            onChange: (val) => {
                draft.borderRadius = `${val}px`;
                opts.onChange();
            }
        });

        if (!opts.isInlineMode && opts.showColCount !== false) {
            const colRow = borderCard.createDiv({ cls: 'sc-bento-field-row' });
            colRow.createDiv({ text: 'List Columns', cls: 'sc-bento-label' });
            this.createSegmentedControl(
                colRow,
                [
                    { value: '', label: '1' },
                    { value: '2', label: '2' },
                    { value: '3', label: '3' },
                    { value: '4', label: '4' }
                ],
                draft.colCount ? String(draft.colCount) : '',
                (val) => {
                    draft.colCount = val ? parseInt(val, 10) : null;
                    opts.onChange();
                }
            );
        }

        this.createToggleRow(borderCard, {
            label: 'Compact Mode',
            desc: 'Tighter padding for dense notes',
            value: draft.compact,
            onChange: (val) => {
                draft.compact = val;
                opts.onChange();
            }
        });

        if (!opts.isInlineMode) {
            const foldRow = borderCard.createDiv({ cls: 'sc-bento-field-row' });
            foldRow.createDiv({ text: 'Collapsible', cls: 'sc-bento-label' });
            this.createSegmentedControl(
                foldRow,
                [
                    { value: '', label: 'None' },
                    { value: '+', label: 'Open (+)' },
                    { value: '-', label: 'Closed (-)' }
                ],
                draft.fold || '',
                (val) => {
                    draft.fold = normalizeCalloutFold(val);
                    opts.onChange();
                }
            );
        }
    }

    private renderBentoColorsCard(
        bottomSlot: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: { settings: SpecialCalloutsSettings; onChange: () => void }
    ): void {
        const paletteEntries = this.buildPaletteEntries(opts.settings);
        const colorsCard = this.createBentoCard(bottomSlot, 'Colors & Glow', 'line-md-paint-drop-half-filled');
        const colorsGrid = colorsCard.createDiv({ cls: 'sc-color-grid-4' });
        const sharedBoardHost = colorsCard.createDiv({ cls: 'sc-color-board-host sc-color-board-drawer' });

        this.createGradientTile(colorsGrid, {
            value: draft.gradient || '',
            palette: paletteEntries,
            boardHost: sharedBoardHost,
            onChange: (val) => {
                draft.gradient = val;
                opts.onChange();
            }
        });

        for (const spec of BENTO_COLOR_SPECS) {
            this.createCompactColorRow(colorsGrid, {
                label: spec.label,
                value: draft[spec.key],
                defaultColor: spec.defaultColor,
                placeholder: spec.placeholder,
                palette: paletteEntries,
                stacked: true,
                boardHost: sharedBoardHost,
                onChange: (val) => {
                    draft[spec.key] = val || spec.fallback || '';
                    opts.onChange();
                }
            });
        }
    }

    /**
     * Renders a unified Studio footer with left secondary action and right Cancel + CTA buttons.
     */
    protected renderStudioFooter(
        contentEl: HTMLElement,
        opts: {
            leftBtn?: { label: string; icon?: string; onClick: () => void };
            cancelLabel?: string;
            primaryLabel: string;
            primaryIcon?: string;
            onCancel: () => void;
            onPrimary: () => void;
        }
    ): HTMLElement {
        const footer = contentEl.createDiv({ cls: 'sc-bento-footer' });

        const leftGroup = footer.createDiv({ cls: 'sc-bento-footer-left' });
        if (opts.leftBtn) {
            const btn = leftGroup.createEl('button', { type: 'button', cls: 'sc-bento-ghost-btn' });
            if (opts.leftBtn.icon) {
                const ic = btn.createSpan({ cls: 'sc-btn-ic' });
                setIcon(ic, opts.leftBtn.icon);
            }
            btn.createSpan({ text: opts.leftBtn.label });
            btn.onclick = opts.leftBtn.onClick;
        }

        const rightGroup = footer.createDiv({ cls: 'sc-bento-footer-right' });
        const cancelBtn = rightGroup.createEl('button', {
            type: 'button',
            text: opts.cancelLabel || 'Cancel',
            cls: 'sc-bento-cancel-btn'
        });
        cancelBtn.onclick = opts.onCancel;

        const primaryBtn = rightGroup.createEl('button', {
            type: 'button',
            cls: 'mod-cta sc-bento-primary-btn'
        });
        if (opts.primaryIcon) {
            const ic = primaryBtn.createSpan({ cls: 'sc-btn-ic' });
            renderUiIcon(ic, opts.primaryIcon);
        }
        primaryBtn.createSpan({ text: opts.primaryLabel });
        primaryBtn.onclick = opts.onPrimary;

        return footer;
    }
}

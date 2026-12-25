import { App, Component, Modal, Notice, setIcon } from 'obsidian';
import { CalloutConfig, CalloutDraft, CalloutStyle, SpecialCalloutsSettings } from '../types';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import {
    applyPresetToDraft as applyModelPresetToDraft,
    draftToCalloutConfig as modelDraftToCalloutConfig,
    draftToCalloutStyle as modelDraftToCalloutStyle,
    getDefaultIconForType as modelGetDefaultIconForType
} from '../core/CalloutModel';
import { BORDER_STYLES, FONT_OPTIONS, createMarkdownEditorWithToolbar } from '../ui/UIComponents';
import { renderUiIcon } from '../ui/iconUtils';
import {
    ColorControls,
    CompactColorRowHandle,
    CompactColorRowOptions,
    buildPaletteEntries as buildPaletteEntriesList
} from '../ui/ColorControls';
import { normalizeCalloutFold } from '../utils';
import { IconPickerModal } from './IconPickerModal';

export type UniversalCalloutDraft = CalloutDraft;

export interface SegmentedOption<T extends string> {
    value: T;
    label?: string;
    icon?: string;
    title?: string;
}

export interface StudioFooterAction {
    label: string;
    icon?: string;
    onClick: () => void;
}

export interface BentoEditorOptions {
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

/**
 * Shared OOP base modal for Callout Atelier Studio dialogs.
 * Delegates color/gradient/contrast UI to `ColorControls` and draft/preset logic to `CalloutModel`.
 */
export abstract class BaseScModal extends Modal {
    private readonly colorControls = new ColorControls();
    private previewComponent: Component | null = null;
    private suggesterClosers: Array<() => void> = [];

    constructor(app: App) {
        super(app);
    }

    protected getPreviewComponent(): Component {
        if (!this.previewComponent) {
            this.previewComponent = new Component();
            this.previewComponent.load();
        }
        return this.previewComponent;
    }

    protected resetPreviewComponent(): Component {
        if (this.previewComponent) {
            this.previewComponent.unload();
            this.previewComponent = null;
        }
        return this.getPreviewComponent();
    }

    protected registerSuggesterCloser(closeFn: () => void): void {
        this.suggesterClosers.push(closeFn);
    }

    protected closeSuggesters(): void {
        while (this.suggesterClosers.length > 0) {
            this.suggesterClosers.pop()?.();
        }
    }

    onClose(): void {
        this.colorControls.closeCurrentBoard();
        this.closeSuggesters();
        if (this.previewComponent) {
            this.previewComponent.unload();
            this.previewComponent = null;
        }
        this.contentEl.empty();
    }

    protected async copyMarkdownToClipboard(
        markdown: string,
        noticeMessage = 'Copied Markdown to clipboard.'
    ): Promise<void> {
        try {
            await navigator.clipboard.writeText(markdown);
            new Notice(noticeMessage);
        } catch {
            new Notice('Failed to copy Markdown to clipboard.');
        }
    }

    protected getDefaultIconForType(type: string): string {
        return modelGetDefaultIconForType(type);
    }

    protected buildPaletteEntries(settings: SpecialCalloutsSettings): Array<{ name: string; color: string }> {
        return buildPaletteEntriesList(settings);
    }

    protected draftToCalloutStyle(draft: UniversalCalloutDraft): Partial<CalloutStyle> {
        return modelDraftToCalloutStyle(draft);
    }

    protected draftToCalloutConfig(
        draft: UniversalCalloutDraft,
        settings?: SpecialCalloutsSettings
    ): Partial<CalloutConfig> {
        return modelDraftToCalloutConfig(draft, settings);
    }

    protected applyPresetToDraft(
        draft: UniversalCalloutDraft,
        typeOrCustom: string,
        settings: SpecialCalloutsSettings,
        opts?: { updateTitle?: boolean }
    ): void {
        applyModelPresetToDraft(draft, typeOrCustom, settings, opts);
    }

    protected createCompactColorRow(parent: HTMLElement, opts: CompactColorRowOptions): CompactColorRowHandle {
        return this.colorControls.createCompactColorRow(parent, opts);
    }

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
                { id: 'inline', label: 'Inline pill', icon: 'tag' }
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

    protected renderUniversalCalloutBento(
        parentGrid: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: BentoEditorOptions
    ): void {
        this.colorControls.resetActiveBoardRefs();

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

        const colorsCard = this.createBentoCard(bottomSlot, 'Colors & glow', 'line-md-paint-drop-half-filled');
        this.colorControls.renderColorsSection(colorsCard, draft, opts.settings, opts.onChange);
    }

    private renderBentoIdentityCard(
        topSlot: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: BentoEditorOptions
    ): void {
        const contentCard = this.createBentoCard(topSlot, 'Content & identity', 'line-md-document-code');
        if (opts.contentHeaderAction) {
            const head = contentCard.querySelector('.sc-bento-card-head');
            if (head) {
                const actBtn = head.createEl('button', { type: 'button', cls: 'sc-bento-head-action' });
                setIcon(actBtn.createSpan({ cls: 'sc-btn-ic' }), opts.contentHeaderAction.icon);
                actBtn.createSpan({ text: opts.contentHeaderAction.label });
                actBtn.onclick = opts.contentHeaderAction.onClick;
            }
        }

        const topCtrl = contentCard.createDiv({ cls: 'sc-bento-type-row' });
        const typeField = topCtrl.createDiv({ cls: 'sc-bento-field' });
        typeField.createDiv({ text: 'Callout type', cls: 'sc-bento-sublabel' });

        const titleField = topCtrl.createDiv({ cls: 'sc-bento-field' });
        titleField.createDiv({ text: opts.isInlineMode ? 'Pill label' : 'Header title', cls: 'sc-bento-sublabel' });
        const titleInput = titleField.createEl('input', {
            type: 'text',
            value: draft.title,
            placeholder: opts.isInlineMode ? 'Pill label' : 'Callout title',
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
        opts: Pick<BentoEditorOptions, 'settings' | 'isInlineMode' | 'onChange' | 'onTypeChange'>,
        syncTitleInput: () => void
    ): void {
        interface TypeOption { value: string; label: string; icon: string; badge: string }
        const allOptions: TypeOption[] = [];
        if (opts.isInlineMode && opts.settings.inlinePresets) {
            for (const s of opts.settings.inlinePresets) {
                allOptions.push({ value: `custom:${s.name}`, label: s.name, icon: s.icon || 'tag', badge: 'Inline pill' });
            }
        }
        for (const s of opts.settings.customStyles || []) {
            allOptions.push({ value: `custom:${s.name}`, label: s.name, icon: s.icon || 'sparkles', badge: 'Preset' });
        }
        for (const [key, style] of Object.entries(DEFAULT_STANDARD_STYLES)) {
            allOptions.push({ value: key, label: key, icon: style.icon || 'pencil', badge: 'Standard' });
        }

        const combo = container.createDiv({ cls: 'sc-type-combo' });
        const inputWrap = combo.createDiv({ cls: 'sc-type-combo-input-wrap' });
        const input = inputWrap.createEl('input', {
            type: 'text',
            value: draft.type,
            placeholder: 'Search or type callout...',
            cls: 'sc-bento-input sc-type-combo-input'
        });
        const chevronBtn = inputWrap.createEl('button', { type: 'button', cls: 'sc-type-combo-toggle', title: 'Show callout types' });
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

            if (q && !allOptions.some(o => o.label.toLowerCase() === q)) {
                currentItems.push({ value: q, label: q, icon: 'plus', badge: 'Custom' });
            }
            if (activeIdx >= currentItems.length) activeIdx = 0;

            currentItems.forEach((item, idx) => {
                const row = menu.createDiv({ cls: `sc-type-combo-item${idx === activeIdx ? ' is-active' : ''}` });
                setIcon(row.createSpan({ cls: 'sc-type-combo-ic' }), item.icon);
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

        input.addEventListener('focus', () => { input.select(); openMenu(true); });
        input.addEventListener('input', () => { activeIdx = 0; openMenu(false); });
        input.addEventListener('keydown', (evt) => {
            if (!isOpen && (evt.key === 'ArrowDown' || evt.key === 'ArrowUp')) {
                evt.preventDefault();
                openMenu(true);
                return;
            }
            if (!isOpen) return;

            if (evt.key === 'ArrowDown' || evt.key === 'ArrowUp') {
                evt.preventDefault();
                if (currentItems.length > 0) {
                    const delta = evt.key === 'ArrowDown' ? 1 : -1;
                    activeIdx = (activeIdx + delta + currentItems.length) % currentItems.length;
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
            if (isOpen) closeMenu();
            else { input.focus(); openMenu(true); }
        };

        const doc = container.ownerDocument;
        const onDocClick = (evt: MouseEvent) => {
            if (!combo.isConnected) {
                doc.removeEventListener('mousedown', onDocClick);
                return;
            }
            if (!combo.contains(evt.target as Node)) closeMenu();
        };
        doc.addEventListener('mousedown', onDocClick);
        this.registerSuggesterCloser(() => doc.removeEventListener('mousedown', onDocClick));
    }

    private renderBentoTypographyCard(
        leftCol: HTMLElement,
        draft: UniversalCalloutDraft,
        opts: { onChange: () => void; isInlineMode?: boolean }
    ): void {
        const typoCard = this.createBentoCard(leftCol, 'Icon & typography', 'line-md-pencil-twotone');

        const iconField = typoCard.createDiv({ cls: 'sc-bento-field-row' });
        iconField.createDiv({ text: opts.isInlineMode ? 'Pill icon' : 'Header icon', cls: 'sc-bento-label' });
        const iconCtrls = iconField.createDiv({ cls: 'sc-bento-icon-ctrls' });

        const pickBtn = iconCtrls.createEl('button', { type: 'button', cls: 'sc-bento-icon-btn' });
        const renderPickBtn = () => {
            pickBtn.empty();
            setIcon(pickBtn.createSpan({ cls: 'sc-btn-ic' }), draft.iconName || 'pencil');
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

        this.createLabeledSelectRow(typoCard, 'Font family', FONT_OPTIONS, draft.font || '', (val) => {
            draft.font = val;
            opts.onChange();
        });

        const sizeRow = typoCard.createDiv({ cls: 'sc-bento-field-row' });
        sizeRow.createDiv({ text: 'Font size', cls: 'sc-bento-label' });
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
        const borderCard = this.createBentoCard(rightCol, 'Borders & layout', 'line-md-grid-3-twotone');

        this.createLabeledSelectRow(
            borderCard,
            'Border style',
            [...BORDER_STYLES, { value: 'none', label: 'None' }],
            draft.borderStyle || 'solid',
            (val) => {
                draft.borderStyle = val;
                opts.onChange();
            }
        );

        const sliderPair = borderCard.createDiv({ cls: 'sc-bento-pair-row' });
        const parsedBorderWidth = parseInt(draft.borderWidth || '1', 10);
        this.createCompactSlider(sliderPair, {
            label: 'Border width',
            icon: 'minus',
            min: 0,
            max: 8,
            step: 1,
            value: Number.isNaN(parsedBorderWidth) ? 1 : parsedBorderWidth,
            unit: 'px',
            onChange: (val) => {
                draft.borderWidth = `${val}px`;
                opts.onChange();
            }
        });

        const parsedBorderRadius = parseInt(draft.borderRadius || '8', 10);
        const clampedBorderRadius = Number.isNaN(parsedBorderRadius)
            ? 8
            : Math.min(30, Math.max(0, parsedBorderRadius));
        this.createCompactSlider(sliderPair, {
            label: 'Corner radius',
            icon: 'square',
            min: 0,
            max: 30,
            step: 1,
            value: clampedBorderRadius,
            unit: 'px',
            onChange: (val) => {
                draft.borderRadius = `${val}px`;
                opts.onChange();
            }
        });

        if (!opts.isInlineMode && opts.showColCount !== false) {
            const colRow = borderCard.createDiv({ cls: 'sc-bento-field-row' });
            colRow.createDiv({ text: 'List columns', cls: 'sc-bento-label' });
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
            label: 'Compact mode',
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

    protected renderStudioFooter(
        contentEl: HTMLElement,
        opts: {
            leftBtn?: StudioFooterAction;
            leftButtons?: StudioFooterAction[];
            cancelLabel?: string;
            primaryLabel: string;
            primaryIcon?: string;
            onCancel: () => void;
            onPrimary: () => void;
        }
    ): HTMLElement {
        const footer = contentEl.createDiv({ cls: 'sc-bento-footer' });

        const leftGroup = footer.createDiv({ cls: 'sc-bento-footer-left' });
        const leftActions = opts.leftButtons ?? (opts.leftBtn ? [opts.leftBtn] : []);
        for (const action of leftActions) {
            const btn = leftGroup.createEl('button', { type: 'button', cls: 'sc-bento-ghost-btn' });
            if (action.icon) {
                renderUiIcon(btn.createSpan({ cls: 'sc-btn-ic' }), action.icon, {
                    playOnMount: action.icon === 'generative-copy-text' ? false : undefined
                });
            }
            btn.createSpan({ text: action.label });
            btn.onclick = action.onClick;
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
            renderUiIcon(primaryBtn.createSpan({ cls: 'sc-btn-ic' }), opts.primaryIcon);
        }
        primaryBtn.createSpan({ text: opts.primaryLabel });
        primaryBtn.onclick = opts.onPrimary;

        return footer;
    }
}

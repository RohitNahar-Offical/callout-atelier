import {
    App,
    Component,
    PluginSettingTab,
    Plugin,
    Setting,
    SettingDefinitionItem,
    setIcon,
    Notice,
    ButtonComponent,
    ToggleComponent
} from 'obsidian';
import { SpecialCalloutsSettings, CalloutStyle } from '../types';
import {
    DEFAULT_STANDARD_STYLES,
    DEFAULT_STANDARD_COLORS,
    buildStarterCalloutStyles,
    buildStarterCustomLayouts,
    buildStarterInlinePresets
} from '../constants';
import { isValidHex, normalizeHex, resolveGradientCss } from '../utils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
import { renderNormalizedIcon, renderUiIcon, setUiIconPlayOnMount } from '../ui/iconUtils';
import { IconPickerModal } from '../modals/IconPickerModal';
import { MultiColumnBuilderModal } from '../modals/MultiColumnBuilderModal';
import { BaseScModal, UniversalCalloutDraft } from '../modals/BaseScModal';

interface PluginWithSettings {
    settings: SpecialCalloutsSettings;
    saveSettings(): Promise<void>;
}

type SettingsTabId = 'presets' | 'standard' | 'general' | 'guide';
type PresetsSubTabId = 'single' | 'multi' | 'inline' | 'colors';

const STANDARD_CALLOUT_TYPES: ReadonlyArray<string> = [
    'note', 'tip', 'info', 'warning', 'danger',
    'success', 'question', 'quote', 'bug', 'example',
    'todo', 'abstract', 'failure'
];

export class SpecialCalloutsSettingTab extends PluginSettingTab {
    plugin: PluginWithSettings;
    activeTab: SettingsTabId = 'presets';
    presetsSubTab: PresetsSubTabId = 'single';
    searchQuery: string = '';
    private previewComponent: Component | null = null;
    private hasPlayedIntro = false;

    constructor(app: App, plugin: PluginWithSettings) {
        super(app, plugin as unknown as Plugin);
        this.plugin = plugin;
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        return [];
    }

    display(): void {
        this.hasPlayedIntro = false;
        this.renderSettings();
    }

    hide(): void {
        if (this.previewComponent) {
            this.previewComponent.unload();
            this.previewComponent = null;
        }
    }

    renderSettings(): void {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.addClass('special-callouts-ui');

        setUiIconPlayOnMount(!this.hasPlayedIntro);
        try {
            this.createPillNav<SettingsTabId>(
                containerEl,
                'sc-nav-tabs',
                'sc-nav-tab',
                [
                    { id: 'presets', label: 'Presets & Palettes', icon: 'line-md-paint-drop-half-filled' },
                    { id: 'standard', label: 'Standard Callouts', icon: 'line-md-star-alt' },
                    { id: 'general', label: 'Defaults & Commands', icon: 'line-md-cog-loop' },
                    { id: 'guide', label: 'Syntax Guide', icon: 'line-md-text-box-multiple' }
                ],
                this.activeTab,
                (nextTab) => {
                    this.activeTab = nextTab;
                    this.renderSettings();
                }
            );

            const tabContent = containerEl.createDiv({ cls: 'sc-tab-content' });
            switch (this.activeTab) {
                case 'presets':
                    this.renderPresetsTab(tabContent);
                    break;
                case 'standard':
                    this.renderStandardStylesTab(tabContent);
                    break;
                case 'general':
                    this.renderGeneralTab(tabContent);
                    break;
                case 'guide':
                    this.renderGuideTab(tabContent);
                    break;
            }
        } finally {
            this.hasPlayedIntro = true;
            setUiIconPlayOnMount(true);
        }
    }

    // =========================================================================
    // SHARED DRY PRIMITIVES
    // =========================================================================
    private createPillNav<T extends string>(
        parent: HTMLElement,
        wrapCls: string,
        itemCls: string,
        items: ReadonlyArray<{ id: T; label: string; icon: string }>,
        activeId: T,
        onSelect: (id: T) => void
    ): void {
        const nav = parent.createDiv({ cls: wrapCls });
        for (const item of items) {
            const btn = nav.createEl('button', {
                type: 'button',
                cls: `${itemCls}${activeId === item.id ? ' is-active' : ''}`
            });
            const iconSpan = btn.createSpan();
            renderUiIcon(iconSpan, item.icon);
            btn.createSpan({ text: item.label });
            btn.onclick = () => onSelect(item.id);
        }
    }

    private createBentoSection(
        parent: HTMLElement,
        opts: { title: string; icon: string; desc?: string; rightSlot?: (head: HTMLElement) => void }
    ): HTMLElement {
        const card = parent.createDiv({ cls: 'sc-settings-bento-card' });
        const head = card.createDiv({ cls: 'sc-settings-bento-head' });
        const left = head.createDiv();
        const titleRow = left.createDiv({ cls: 'sc-settings-bento-title-wrap' });
        const ic = titleRow.createSpan({ cls: 'sc-settings-bento-title-ic' });
        renderUiIcon(ic, opts.icon);
        titleRow.createSpan({ text: opts.title });
        if (opts.desc) {
            left.createEl('p', { text: opts.desc, cls: 'sc-settings-bento-desc' });
        }
        opts.rightSlot?.(head);
        return card;
    }

    private openLayoutPresetModal(layoutToEdit?: SpecialCalloutsSettings['customLayouts'][number]): void {
        new MultiColumnBuilderModal(this.app, this.plugin.settings, null, {
            isPresetMode: true,
            layoutToEdit,
            plugin: this.plugin,
            onSavePreset: async () => {
                await this.plugin.saveSettings();
                this.renderSettings();
            }
        }).open();
    }

    // =========================================================================
    // TAB 1: PRESETS & PALETTES (SINGLE / MULTI-CALLOUT / COLORS)
    // =========================================================================
    private renderPresetsTab(container: HTMLElement): void {
        this.createPillNav<PresetsSubTabId>(
            container,
            'sc-sub-tabs',
            'sc-sub-tab',
            [
                { id: 'single', label: 'Single Styles', icon: 'line-md-paint-drop' },
                { id: 'multi', label: 'Multi-Callout Layouts', icon: 'line-md-grid-3' },
                { id: 'inline', label: 'Inline Pills', icon: 'tag' },
                { id: 'colors', label: 'Color Palette', icon: 'line-md-paint-drop-filled' }
            ],
            this.presetsSubTab,
            (nextSub) => {
                this.presetsSubTab = nextSub;
                this.renderSettings();
            }
        );

        const studioTip = container.createDiv({ cls: 'sc-settings-alert' });
        const studioTipIc = studioTip.createSpan({ cls: 'sc-settings-alert-ic' });
        renderUiIcon(studioTipIc, 'line-md-compass-loop');
        const studioTipText = studioTip.createDiv({ cls: 'sc-settings-alert-text' });
        studioTipText.createEl('strong', { text: 'Quick Open: ' });
        studioTipText.createEl('strong', { text: 'Right-click' });
        studioTipText.appendText(' anywhere in a note or press ');
        studioTipText.createEl('code', { text: 'Ctrl/Cmd + P' });
        studioTipText.appendText(' → ');
        studioTipText.createEl('code', { text: 'Callout Studio' });
        studioTipText.appendText(' to create/edit visually, or type ');
        studioTipText.createEl('code', { text: '>[!' });
        studioTipText.appendText(' for callouts or ');
        studioTipText.createEl('code', { text: '[!' });
        studioTipText.appendText(' mid-line for inline pill autocomplete.');

        const subContent = container.createDiv({ cls: 'sc-subtab-content' });
        switch (this.presetsSubTab) {
            case 'single':
                this.renderCustomStylesTab(subContent);
                break;
            case 'multi':
                this.renderLayoutPresetsTab(subContent);
                break;
            case 'inline':
                this.renderInlinePresetsTab(subContent);
                break;
            case 'colors':
                this.renderColorsSection(subContent);
                break;
        }
    }

    private renderCustomStylesTab(container: HTMLElement): void {
        const topBar = container.createDiv({ cls: 'sc-settings-topbar' });

        const searchInput = topBar.createEl('input', {
            type: 'search',
            placeholder: 'Search styles...',
            value: this.searchQuery,
            cls: 'sc-settings-search'
        });

        const rightBtns = topBar.createDiv({ cls: 'sc-settings-actions' });
        const newBtn = new ButtonComponent(rightBtns)
            .setButtonText('+ New Style')
            .setCta()
            .onClick(() => this.openStyleEditorModal());
        newBtn.buttonEl.addClass('sc-settings-cta-btn');

        const cardsGrid = container.createDiv({ cls: 'sc-cards-grid' });
        searchInput.oninput = (e) => {
            this.searchQuery = (e.target as HTMLInputElement).value.toLowerCase();
            this.renderCustomStylesCards(cardsGrid);
        };

        new ButtonComponent(rightBtns)
            .setButtonText('Starter Presets')
            .onClick(() => {
                void (async () => {
                    let addedCount = 0;
                    for (const style of buildStarterCalloutStyles()) {
                        const exists = this.plugin.settings.customStyles.some(
                            s => s.name.toLowerCase() === style.name.toLowerCase()
                        );
                        if (!exists) {
                            this.plugin.settings.customStyles.push(style);
                            addedCount++;
                        }
                    }
                    if (addedCount > 0) {
                        await this.plugin.saveSettings();
                        new Notice(`Added ${addedCount} starter preset(s)!`);
                        this.renderCustomStylesCards(cardsGrid);
                    } else {
                        new Notice('All starter presets already exist.');
                    }
                })();
            });

        this.renderCustomStylesCards(cardsGrid);
    }

    private renderCustomStylesCards(container: HTMLElement): void {
        container.empty();

        const filtered = this.plugin.settings.customStyles.filter(s =>
            s.name.toLowerCase().includes(this.searchQuery)
        );

        if (filtered.length === 0) {
            const emptyEl = container.createDiv({ cls: 'sc-settings-empty' });
            emptyEl.createDiv({
                text: this.searchQuery
                    ? `No custom styles matching "${this.searchQuery}".`
                    : 'No custom styles yet. Create one or load Starter Presets.'
            });
            new ButtonComponent(emptyEl)
                .setButtonText('+ Create First Style')
                .setCta()
                .onClick(() => this.openStyleEditorModal());
            return;
        }

        filtered.forEach((style) => {
            const actualIndex = this.plugin.settings.customStyles.indexOf(style);
            const card = container.createDiv({ cls: 'sc-card-item' });

            const top = card.createDiv({ cls: 'sc-card-top' });
            const titleEl = top.createDiv({ cls: 'sc-card-title' });
            if (style.icon) {
                const iconSpan = titleEl.createSpan({ cls: 'sc-card-preview-icon' });
                renderUiIcon(iconSpan, style.icon);
                if (style.iconColor) {
                    iconSpan.setCssProps({ '--sc-preview-icon-color': style.iconColor });
                }
            }
            titleEl.createSpan({ text: style.name });

            const preview = card.createDiv({ cls: 'callout sc-card-preview' });
            preview.setAttribute('data-callout', style.name);

            const gradBg = style.gradient
                ? resolveGradientCss(style.gradient, this.plugin.settings.standardColors, this.plugin.settings.customColors)
                : null;
            const bgValue = gradBg
                || (style.bg ? `color-mix(in srgb, ${style.bg} 15%, transparent)` : 'var(--background-secondary)');
            const borderValue = gradBg
                ? (style.border || 'transparent')
                : (style.border || 'var(--text-accent)');

            preview.setCssProps({
                '--sc-preview-pad': style.compact ? '6px 10px' : '10px 14px',
                '--sc-preview-radius': style.borderRadius || '8px',
                '--sc-preview-bw': style.borderWidth || '1px',
                '--sc-preview-bs': style.borderStyle || 'solid',
                '--sc-preview-bg': bgValue,
                '--sc-preview-border': borderValue
            });

            const previewTitle = preview.createDiv({ cls: 'callout-title' });
            if (!style.noIcon && style.icon) {
                const pIcon = previewTitle.createDiv({ cls: 'callout-icon sc-card-preview-icon' });
                renderNormalizedIcon(pIcon, style.icon);
                if (style.iconColor) {
                    pIcon.setCssProps({ '--sc-preview-icon-color': style.iconColor });
                }
            }
            const pText = previewTitle.createDiv({ cls: 'callout-title-inner sc-card-preview-title', text: style.name });
            if (style.titleColor) {
                pText.setCssProps({ '--sc-preview-title-color': style.titleColor });
            }

            const actions = card.createDiv({ cls: 'sc-card-actions' });

            const editBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Edit Style' });
            renderUiIcon(editBtn, 'line-md-edit');
            editBtn.onclick = () => this.openStyleEditorModal(style, actualIndex);

            const cloneBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Duplicate Style' });
            setIcon(cloneBtn, 'copy');
            cloneBtn.onclick = () => {
                void (async () => {
                    this.plugin.settings.customStyles.push({ ...style, name: `${style.name}-copy` });
                    await this.plugin.saveSettings();
                    new Notice(`Duplicated style "${style.name}"`);
                    this.renderSettings();
                })();
            };

            const delBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn is-danger', title: 'Delete Style' });
            renderUiIcon(delBtn, 'line-md-trash');
            delBtn.onclick = () => {
                void (async () => {
                    this.plugin.settings.customStyles.splice(actualIndex, 1);
                    await this.plugin.saveSettings();
                    new Notice(`Deleted style "${style.name}"`);
                    this.renderSettings();
                })();
            };
        });
    }

    private renderInlinePresetsTab(container: HTMLElement): void {
        const topBar = container.createDiv({ cls: 'sc-settings-topbar' });
        const searchInput = topBar.createEl('input', {
            type: 'search',
            placeholder: 'Search inline pills...',
            value: this.searchQuery,
            cls: 'sc-settings-search'
        });

        const rightBtns = topBar.createDiv({ cls: 'sc-settings-actions' });
        const newBtn = new ButtonComponent(rightBtns)
            .setButtonText('+ New Inline Pill')
            .setCta()
            .onClick(() => this.openStyleEditorModal(undefined, undefined, true));
        newBtn.buttonEl.addClass('sc-settings-cta-btn');

        const cardsGrid = container.createDiv({ cls: 'sc-cards-grid' });
        searchInput.oninput = (e) => {
            this.searchQuery = (e.target as HTMLInputElement).value.toLowerCase();
            this.renderInlinePresetCards(cardsGrid);
        };

        new ButtonComponent(rightBtns)
            .setButtonText('Starter Pills')
            .onClick(() => {
                void (async () => {
                    if (!this.plugin.settings.inlinePresets) {
                        this.plugin.settings.inlinePresets = [];
                    }
                    let addedCount = 0;
                    for (const preset of buildStarterInlinePresets()) {
                        const exists = this.plugin.settings.inlinePresets.some(
                            s => s.name.toLowerCase() === preset.name.toLowerCase()
                        );
                        if (!exists) {
                            this.plugin.settings.inlinePresets.push(preset);
                            addedCount++;
                        }
                    }
                    if (addedCount > 0) {
                        await this.plugin.saveSettings();
                        new Notice(`Added ${addedCount} starter inline pill presets!`);
                        this.renderSettings();
                    } else {
                        new Notice('All starter inline pill presets are already in your list.');
                    }
                })();
            });

        this.renderInlinePresetCards(cardsGrid);
    }

    private renderInlinePresetCards(container: HTMLElement): void {
        container.empty();
        const presets = this.plugin.settings.inlinePresets || [];
        const filtered = presets.filter(
            p => !this.searchQuery || p.name.toLowerCase().includes(this.searchQuery)
        );

        if (filtered.length === 0) {
            const emptyCard = container.createDiv({ cls: 'sc-settings-empty' });
            const emptyIcon = emptyCard.createDiv({ cls: 'sc-settings-empty-icon' });
            setIcon(emptyIcon, 'tag');
            emptyCard.createDiv({
                text: presets.length === 0 ? 'No Inline Pill Presets' : 'No Matching Inline Pills',
                cls: 'sc-settings-empty-title'
            });
            emptyCard.createEl('p', {
                text: 'Create reusable inline pill styles with neon glows, gradients, custom fonts, and borders.',
                cls: 'sc-section-desc'
            });
            new ButtonComponent(emptyCard)
                .setButtonText('Create Inline Pill')
                .setCta()
                .onClick(() => this.openStyleEditorModal(undefined, undefined, true));
            return;
        }

        const starterByName = new Map(
            buildStarterInlinePresets().map(s => [s.name.toLowerCase(), s])
        );
        const tokenEngine = new StyleTokenEngine(this.plugin.settings);
        const continuousAnim = Boolean(this.plugin.settings.continuousIconAnimation);

        filtered.forEach((pill) => {
            const actualIndex = presets.indexOf(pill);
            const card = container.createDiv({ cls: 'sc-card-item' });

            const top = card.createDiv({ cls: 'sc-card-top' });
            const titleEl = top.createDiv({ cls: 'sc-card-title' });
            titleEl.createSpan({ text: pill.name });

            const previewWrap = card.createDiv({ cls: 'sc-inline-preview-row' });
            const labelPreview = pill.name
                .split(/[-_\s]+/)
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');
            previewWrap.appendChild(
                buildInlineCalloutPill(
                    { from: 0, to: 0, type: pill.name, metadata: '', label: labelPreview || 'Label' },
                    tokenEngine,
                    continuousAnim
                )
            );

            const footer = card.createDiv({ cls: 'sc-card-footer' });
            footer.createEl('code', { cls: 'sc-card-syntax', text: `[!${pill.name}: ${labelPreview}]` });

            const actions = footer.createDiv({ cls: 'sc-card-actions' });

            const editBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Edit Inline Pill' });
            renderUiIcon(editBtn, 'line-md-edit');
            editBtn.onclick = () => this.openStyleEditorModal(pill, actualIndex, true);

            const cloneBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Duplicate Inline Pill' });
            setIcon(cloneBtn, 'copy');
            cloneBtn.onclick = () => {
                void (async () => {
                    if (!this.plugin.settings.inlinePresets) this.plugin.settings.inlinePresets = [];
                    this.plugin.settings.inlinePresets.push({ ...pill, name: `${pill.name}-copy` });
                    await this.plugin.saveSettings();
                    new Notice(`Duplicated inline pill "${pill.name}"`);
                    this.renderSettings();
                })();
            };

            const starterDefault = starterByName.get(pill.name.toLowerCase());
            if (starterDefault) {
                const resetBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Reset to Default' });
                renderUiIcon(resetBtn, 'generative-reset-preferences');
                resetBtn.onclick = () => {
                    void (async () => {
                        if (!this.plugin.settings.inlinePresets) this.plugin.settings.inlinePresets = [];
                        this.plugin.settings.inlinePresets[actualIndex] = { ...starterDefault };
                        await this.plugin.saveSettings();
                        new Notice(`Reset "${pill.name}" to default`);
                        this.renderSettings();
                    })();
                };
            } else {
                const delBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn is-danger', title: 'Delete Inline Pill' });
                renderUiIcon(delBtn, 'line-md-trash');
                delBtn.onclick = () => {
                    void (async () => {
                        this.plugin.settings.inlinePresets?.splice(actualIndex, 1);
                        await this.plugin.saveSettings();
                        new Notice(`Deleted inline pill "${pill.name}"`);
                        this.renderSettings();
                    })();
                };
            }
        });
    }

    private renderLayoutPresetsTab(container: HTMLElement): void {
        const topBar = container.createDiv({ cls: 'sc-settings-topbar' });
        topBar.createSpan({
            text: 'Saved dashboard grid templates with per-box colors and styles.',
            cls: 'sc-section-desc'
        });
        const rightBtns = topBar.createDiv({ cls: 'sc-settings-actions' });
        const newBtn = new ButtonComponent(rightBtns)
            .setButtonText('+ New Layout Preset')
            .setCta()
            .onClick(() => this.openLayoutPresetModal());
        newBtn.buttonEl.addClass('sc-settings-cta-btn');

        const customLayouts = this.plugin.settings.customLayouts || [];
        if (customLayouts.length === 0) {
            const emptyCard = container.createDiv({ cls: 'sc-settings-empty' });
            const emptyIcon = emptyCard.createDiv({ cls: 'sc-settings-empty-icon' });
            setIcon(emptyIcon, 'layout-grid');
            emptyCard.createDiv({ text: 'No Multi-Callout Presets Saved', cls: 'sc-settings-empty-title' });
            emptyCard.createEl('p', {
                text: 'Design reusable dashboard grids with custom box colors, icons, and layouts.',
                cls: 'sc-section-desc'
            });
            new ButtonComponent(emptyCard)
                .setButtonText('Create Layout Preset')
                .setCta()
                .onClick(() => this.openLayoutPresetModal());
            return;
        }

        const starterLayoutsByName = new Map(
            buildStarterCustomLayouts().map(s => [s.name.toLowerCase(), s])
        );
        const savedGrid = container.createDiv({ cls: 'sc-cards-grid' });
        customLayouts.forEach((l, idx) => {
            const card = savedGrid.createDiv({ cls: 'sc-card-item' });
            const top = card.createDiv({ cls: 'sc-card-top' });
            top.createDiv({ cls: 'sc-card-title', text: l.name });
            top.createSpan({ cls: 'sc-studio-badge', text: `${l.cols}×${l.rows}` });

            // Mini visual grid preview using saved box colors & gridAreas
            const miniGrid = card.createDiv({ cls: 'sc-layout-mini-grid' });
            miniGrid.setCssProps({
                '--sc-mini-cols': String(l.cols),
                '--sc-mini-rows': String(l.rows),
                '--sc-mini-areas': l.gridAreas
            });

            const uniqueIds = Array.from(new Set(
                (l.gridAreas.match(/"([^"]+)"/g) || [])
                    .flatMap(row => row.replace(/"/g, '').trim().split(/\s+/))
                    .filter(Boolean)
            ));
            const boxesById = new Map((l.boxes || []).map(b => [b.id, b]));
            uniqueIds.forEach((areaId, boxIdx) => {
                const box = boxesById.get(areaId) ?? l.boxes?.[boxIdx];
                const miniBox = miniGrid.createDiv({
                    cls: 'sc-layout-mini-box',
                    text: box?.title || box?.type || areaId
                });
                const grad = box?.gradient
                    ? resolveGradientCss(box.gradient, this.plugin.settings.standardColors, this.plugin.settings.customColors)
                    : null;
                const bg = grad || (box?.bgColor ? `color-mix(in srgb, ${box.bgColor} 18%, transparent)` : 'var(--background-secondary)');
                const border = box?.borderColor || box?.bgColor || 'var(--background-modifier-border)';
                miniBox.setCssProps({
                    '--sc-mini-area': areaId,
                    '--sc-mini-bg': bg,
                    '--sc-mini-border': border,
                    '--sc-mini-title': box?.titleColor || 'var(--text-normal)'
                });
            });

            card.createEl('code', {
                text: `> [!multi-callout] (${l.name})`,
                cls: 'sc-settings-code-snippet'
            });

            const actions = card.createDiv({ cls: 'sc-card-actions' });
            const editBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Edit Layout' });
            renderUiIcon(editBtn, 'line-md-edit');
            editBtn.onclick = () => this.openLayoutPresetModal(l);

            const starterDefault = starterLayoutsByName.get(l.name.toLowerCase());
            if (starterDefault) {
                const resetBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Reset to Default' });
                renderUiIcon(resetBtn, 'generative-reset-preferences');
                resetBtn.onclick = () => {
                    void (async () => {
                        customLayouts[idx] = {
                            ...starterDefault,
                            boxes: starterDefault.boxes ? starterDefault.boxes.map(b => ({ ...b })) : undefined
                        };
                        await this.plugin.saveSettings();
                        new Notice(`Reset layout preset "${l.name}" to default`);
                        this.renderSettings();
                    })();
                };
            } else {
                const delBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn is-danger', title: 'Delete Layout' });
                renderUiIcon(delBtn, 'line-md-trash');
                delBtn.onclick = () => {
                    void (async () => {
                        customLayouts.splice(idx, 1);
                        await this.plugin.saveSettings();
                        new Notice(`Deleted layout preset "${l.name}"`);
                        this.renderSettings();
                    })();
                };
            }
        });
    }

    private renderColorsSection(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-settings-stack' });

        const stdCard = this.createBentoSection(stack, {
            title: 'Built-in Color Keywords',
            icon: 'palette',
            desc: 'Hex values used when writing color names like bg:red or border:blue in callouts.'
        });
        const stdGrid = stdCard.createDiv({ cls: 'sc-settings-color-grid' });
        const standardColors = this.plugin.settings.standardColors || DEFAULT_STANDARD_COLORS;
        Object.entries(standardColors).forEach(([name, hex]) => {
            const item = stdGrid.createDiv({ cls: 'sc-settings-color-chip' });
            item.createDiv({ text: name, cls: 'sc-settings-color-name' });

            const colorInput = item.createEl('input', {
                type: 'color',
                value: normalizeHex(hex),
                cls: 'sc-settings-native-color'
            });
            colorInput.onchange = (e) => {
                void (async () => {
                    this.plugin.settings.standardColors[name] = (e.target as HTMLInputElement).value;
                    await this.plugin.saveSettings();
                    new Notice(`Updated "${name}" color`);
                })();
            };
        });

        const customCard = this.createBentoSection(stack, {
            title: 'Custom Named Colors',
            icon: 'tag',
            desc: 'Register your own reusable color keywords (e.g. bg:brand).'
        });

        const addRow = customCard.createDiv({ cls: 'sc-settings-add-row' });
        const newNameInput = addRow.createEl('input', {
            type: 'text',
            placeholder: 'Name (e.g. brand)',
            cls: 'sc-settings-add-input'
        });
        const colorPicker = addRow.createEl('input', {
            type: 'color',
            value: '#6366f1',
            cls: 'sc-settings-native-color'
        });
        const newHexInput = addRow.createEl('input', {
            type: 'text',
            placeholder: '#6366f1',
            value: '#6366f1',
            cls: 'sc-settings-add-input'
        });

        colorPicker.oninput = () => {
            newHexInput.value = colorPicker.value;
        };
        newHexInput.oninput = () => {
            const val = newHexInput.value.trim();
            if (isValidHex(val)) {
                colorPicker.value = normalizeHex(val);
            }
        };

        new ButtonComponent(addRow)
            .setButtonText('+ Add Color')
            .setCta()
            .onClick(() => {
                void (async () => {
                    const name = newNameInput.value.trim().toLowerCase().replace(/\s+/g, '-');
                    const hex = newHexInput.value.trim() || colorPicker.value;
                    if (!name || !isValidHex(hex)) {
                        new Notice('Please enter a valid color name and hex code (e.g. #6366f1).');
                        return;
                    }
                    this.plugin.settings.customColors.push({ name, hex });
                    await this.plugin.saveSettings();
                    newNameInput.value = '';
                    newHexInput.value = '#6366f1';
                    colorPicker.value = '#6366f1';
                    new Notice(`Added custom color "${name}"!`);
                    this.renderSettings();
                })();
            });

        const customColors = this.plugin.settings.customColors || [];
        if (customColors.length === 0) {
            customCard.createDiv({
                text: 'No custom named colors added yet.',
                cls: 'sc-settings-inline-note'
            });
            return;
        }

        const customGrid = customCard.createDiv({ cls: 'sc-settings-color-grid' });
        customColors.forEach((c, idx) => {
            const item = customGrid.createDiv({ cls: 'sc-settings-color-chip' });
            const left = item.createDiv({ cls: 'sc-standard-left' });

            const dot = left.createSpan({ cls: 'sc-settings-color-dot' });
            dot.setCssProps({ '--sc-dot-color': c.hex });
            left.createSpan({ text: c.name, cls: 'sc-settings-color-name' });

            const delBtn = item.createEl('button', { type: 'button', cls: 'sc-action-btn is-danger', title: 'Delete' });
            renderUiIcon(delBtn, 'line-md-trash');
            delBtn.onclick = () => {
                void (async () => {
                    this.plugin.settings.customColors.splice(idx, 1);
                    await this.plugin.saveSettings();
                    new Notice(`Deleted color "${c.name}"`);
                    this.renderSettings();
                })();
            };
        });
    }

    // =========================================================================
    // TAB 2: STANDARD OBSIDIAN CALLOUTS
    // =========================================================================
    private renderStandardStylesTab(container: HTMLElement): void {
        const grid = container.createDiv({ cls: 'sc-standard-grid' });
        STANDARD_CALLOUT_TYPES.forEach(typeName => {
            const currentStyle = this.plugin.settings.standardStyles[typeName] || DEFAULT_STANDARD_STYLES[typeName];
            const card = grid.createDiv({ cls: 'sc-standard-card' });

            const preview = card.createDiv({ cls: 'sc-standard-card-preview' });
            const color = currentStyle?.border || 'var(--text-accent)';
            preview.setCssProps({ '--sc-std-color': color });

            const iconSpan = preview.createSpan({ cls: 'sc-standard-icon' });
            renderUiIcon(iconSpan, currentStyle?.icon || 'pencil');
            preview.createSpan({ text: typeName.charAt(0).toUpperCase() + typeName.slice(1) });

            const foot = card.createDiv({ cls: 'sc-standard-card-foot' });
            foot.createSpan({ cls: 'sc-studio-badge sc-standard-badge', text: `[!${typeName}]` });

            const actions = foot.createDiv({ cls: 'sc-settings-actions' });
            new ButtonComponent(actions)
                .setButtonText('Customize')
                .onClick(() => this.openStandardStyleEditorModal(typeName));

            const resetBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Reset to default' });
            renderUiIcon(resetBtn, 'generative-reset-preferences');
            resetBtn.onclick = () => {
                void (async () => {
                    const defaultDef = DEFAULT_STANDARD_STYLES[typeName];
                    if (defaultDef) {
                        this.plugin.settings.standardStyles[typeName] = { ...defaultDef };
                        await this.plugin.saveSettings();
                        new Notice(`Reset "${typeName}" to default.`);
                        this.renderSettings();
                    }
                })();
            };
        });
    }

    // =========================================================================
    // TAB 3: DEFAULTS, COMMANDS & BACKUP
    // =========================================================================
    private renderGeneralTab(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-settings-stack' });
        const currentDefaultPreset = this.plugin.settings.defaultPreset ?? 'obsidian-glass';

        const defaultsCard = this.createBentoSection(stack, {
            title: 'New Callout Defaults',
            icon: 'sparkles',
            desc: 'Choose the default preset loaded when creating new callouts in Callout Studio.',
            rightSlot: (head) => {
                new ButtonComponent(head)
                    .setButtonText('Reset')
                    .onClick(() => {
                        void (async () => {
                            this.plugin.settings.defaultPreset = 'obsidian-glass';
                            await this.plugin.saveSettings();
                            new Notice('Default preset reset to Obsidian Glass.');
                            this.renderSettings();
                        })();
                    });
            }
        });

        const previewSection = defaultsCard.createDiv({ cls: 'sc-settings-preview-section' });
        const livePreviewWrapper = previewSection.createDiv({ cls: 'sc-settings-preview-box' });

        const updateLivePreview = (presetName: string) => {
            livePreviewWrapper.empty();
            if (this.previewComponent) {
                this.previewComponent.unload();
            }
            this.previewComponent = new Component();
            this.previewComponent.load();

            const key = presetName.trim().toLowerCase();
            const custom = key ? (this.plugin.settings.customStyles || []).find(s => s.name.toLowerCase() === key) : undefined;
            const std = !custom && key ? (this.plugin.settings.standardStyles?.[key] || DEFAULT_STANDARD_STYLES[key]) : undefined;
            const preset = custom || std || DEFAULT_STANDARD_STYLES.note;
            const rawName = custom ? custom.name : (std ? key : 'note');
            const displayTitle = rawName
                .split(/[-_\s]+/)
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');

            renderUnifiedCalloutNode({
                app: this.app,
                component: this.previewComponent,
                container: livePreviewWrapper,
                style: preset,
                type: rawName,
                title: displayTitle,
                content: 'Preview of your default Studio preset...'
            });
        };

        updateLivePreview(currentDefaultPreset);

        new Setting(defaultsCard)
            .setName('Default Studio Preset')
            .setDesc('Preset pre-loaded when opening Callout Studio on a new callout')
            .addDropdown(drop => {
                const customStyles = this.plugin.settings.customStyles || [];
                if (customStyles.length > 0) {
                    const customOptGroup = drop.selectEl.createEl('optgroup', { attr: { label: 'Saved Styles & Presets' } });
                    customStyles.forEach(s => {
                        const label = s.name
                            .split(/[-_\s]+/)
                            .filter(Boolean)
                            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                            .join(' ');
                        customOptGroup.createEl('option', { value: s.name, text: label });
                    });
                }

                const stdOptGroup = drop.selectEl.createEl('optgroup', { attr: { label: 'Standard Callouts' } });
                Object.keys(DEFAULT_STANDARD_STYLES).forEach(t => {
                    stdOptGroup.createEl('option', {
                        value: t,
                        text: t.charAt(0).toUpperCase() + t.slice(1)
                    });
                });

                drop.addOption('', 'None (Classic Note)');
                drop.setValue(currentDefaultPreset);
                drop.onChange((val) => {
                    void (async () => {
                        this.plugin.settings.defaultPreset = val;
                        await this.plugin.saveSettings();
                        updateLivePreview(val);
                    })();
                });
            });

        new Setting(defaultsCard)
            .setName('Continuous Icon Animation')
            .setDesc('Loop single-shot animated icons (such as line-md) continuously in both Editing and Reading views.')
            .addToggle(t => t
                .setValue(Boolean(this.plugin.settings.continuousIconAnimation))
                .onChange((val) => {
                    void (async () => {
                        this.plugin.settings.continuousIconAnimation = val;
                        await this.plugin.saveSettings();
                    })();
                }));

        new Setting(defaultsCard)
            .setName('Inline Callout Pills')
            .setDesc('Render mid-sentence [!type: label] tokens as styled inline pills in Reading View and Live Preview.')
            .addToggle(t => t
                .setValue(this.plugin.settings.enableInlineCallouts !== false)
                .onChange((val) => {
                    void (async () => {
                        this.plugin.settings.enableInlineCallouts = val;
                        await this.plugin.saveSettings();
                    })();
                }));

        const cmdCard = this.createBentoSection(stack, {
            title: 'Command Palette & Hotkeys',
            icon: 'terminal',
            desc: 'Choose which custom presets appear in Obsidian Command Palette.'
        });

        const customStyles = this.plugin.settings.customStyles || [];
        if (customStyles.length > 0) {
            this.createCommandToggleGroup(cmdCard, {
                heading: `Custom Styles (${customStyles.length})`,
                desc: 'Register "Insert <style> Callout" commands',
                items: customStyles,
                getTitle: s => `Insert "${s.name}" Callout`,
                getSub: s => `>[!${s.name}]`,
                getIcon: s => s.icon ? { name: s.icon, color: s.iconColor || s.border || 'var(--text-accent)' } : undefined,
                noticeKind: 'style'
            });
        }

        const customLayouts = this.plugin.settings.customLayouts || [];
        if (customLayouts.length > 0) {
            this.createCommandToggleGroup(cmdCard, {
                heading: `Multi-Callout Layouts (${customLayouts.length})`,
                desc: 'Register "Insert <layout> Layout" commands',
                items: customLayouts,
                getTitle: l => `Insert "${l.name}" Layout`,
                getSub: l => `${l.cols}×${l.rows} Grid`,
                noticeKind: 'layout'
            });
        }

        cmdCard.createDiv({
            text: 'Tip: Right-click anywhere in a note or press Ctrl/Cmd+P → "Callout Studio" to create or edit callouts. Bind hotkeys under Settings → Hotkeys → Callout Atelier.',
            cls: 'sc-settings-inline-note'
        });

        const backupCard = this.createBentoSection(stack, {
            title: 'Backup & Data',
            icon: 'database',
            desc: 'Export or restore your styles, palettes, and layouts as JSON.'
        });

        const backupRow = backupCard.createDiv({ cls: 'sc-settings-actions' });
        new ButtonComponent(backupRow)
            .setButtonText('Export JSON')
            .onClick(() => {
                void (async () => {
                    const json = JSON.stringify(this.plugin.settings, null, 2);
                    await navigator.clipboard.writeText(json);
                    new Notice('Copied full settings JSON to clipboard!');
                })();
            });

        new ButtonComponent(backupRow)
            .setButtonText('Import JSON...')
            .onClick(() => {
                new ImportSettingsModal(this.app, this.plugin, () => this.renderSettings()).open();
            });

        new ButtonComponent(backupRow)
            .setButtonText('Reset All Settings')
            .onClick(() => {
                new ConfirmResetModal(this.app, async () => {
                    this.plugin.settings.customStyles = [];
                    this.plugin.settings.customColors = [];
                    this.plugin.settings.customLayouts = [];
                    this.plugin.settings.standardColors = { ...DEFAULT_STANDARD_COLORS };
                    this.plugin.settings.standardStyles = { ...DEFAULT_STANDARD_STYLES };
                    this.plugin.settings.defaultPreset = 'obsidian-glass';
                    await this.plugin.saveSettings();
                    new Notice('Settings reset to defaults.');
                    this.renderSettings();
                }).open();
            });

        const sponsorCard = stack.createDiv({ cls: 'sc-sponsor-card' });
        const sponsorText = sponsorCard.createDiv();
        sponsorText.createDiv({ text: 'Support Special Callouts', cls: 'sc-card-title' });
        sponsorText.createDiv({
            text: 'Help fund ongoing development and updates.',
            cls: 'sc-section-desc'
        });
        sponsorCard.createEl('a', {
            text: 'Sponsor on GitHub',
            cls: 'mod-cta sc-sponsor-btn',
            attr: {
                href: 'https://github.com/sponsors/RohitNahar-Offical',
                target: '_blank',
                rel: 'noopener'
            }
        });
    }

    private createCommandToggleGroup<T extends { name: string; showInCommandPalette?: boolean }>(
        container: HTMLElement,
        opts: {
            heading: string;
            desc: string;
            items: T[];
            getTitle: (item: T) => string;
            getSub: (item: T) => string;
            getIcon?: (item: T) => { name: string; color: string } | undefined;
            noticeKind: string;
        }
    ): void {
        const header = new Setting(container)
            .setName(opts.heading)
            .setDesc(opts.desc);

        header
            .addButton(btn => btn
                .setButtonText('Enable All')
                .onClick(() => {
                    void (async () => {
                        opts.items.forEach(item => { item.showInCommandPalette = true; });
                        await this.plugin.saveSettings();
                        new Notice(`Enabled all ${opts.noticeKind} commands. Reload Obsidian to register new commands.`);
                        this.renderSettings();
                    })();
                }))
            .addButton(btn => btn
                .setButtonText('Disable All')
                .onClick(() => {
                    void (async () => {
                        opts.items.forEach(item => { item.showInCommandPalette = false; });
                        await this.plugin.saveSettings();
                        new Notice(`Disabled all ${opts.noticeKind} commands.`);
                        this.renderSettings();
                    })();
                }));

        const listCard = container.createDiv({ cls: 'sc-settings-list-card' });
        for (const item of opts.items) {
            const row = listCard.createDiv({ cls: 'sc-settings-list-row' });
            const left = row.createDiv({ cls: 'sc-standard-left' });

            const ic = opts.getIcon?.(item);
            if (ic) {
                const iconSpan = left.createSpan({ cls: 'sc-standard-icon' });
                renderUiIcon(iconSpan, ic.name);
                iconSpan.setCssProps({ '--sc-std-color': ic.color });
            }

            const info = left.createDiv();
            info.createDiv({ text: opts.getTitle(item), cls: 'sc-settings-row-title' });
            info.createDiv({ text: opts.getSub(item), cls: 'sc-settings-row-sub' });

            const right = row.createDiv();
            new ToggleComponent(right)
                .setValue(item.showInCommandPalette === true)
                .onChange((val) => {
                    void (async () => {
                        item.showInCommandPalette = val;
                        await this.plugin.saveSettings();
                        new Notice(`"${item.name}" ${opts.noticeKind} command ${val ? 'enabled' : 'disabled'}. Reload Obsidian to update palette.`);
                    })();
                });
        }
    }

    // =========================================================================
    // TAB 4: SYNTAX GUIDE (COLLAPSIBLE SECTIONS)
    // =========================================================================
    private renderGuideTab(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-settings-stack' });

        this.createGuideCodeCard(
            stack,
            'Core Syntax & >[! Autocomplete',
            '> [!type] (param:value, flag) Title Text\n> [!type]+ Expanded collapsible  |  > [!type]- Collapsed\n> Content lines...',
            'Type >[! in any note for instant autocomplete of built-in types, custom presets, and dashboard layouts. Metadata (...) can appear right after "]" or at the end of the title.'
        );

        this.createCollapsibleGuideSection(stack, 'Colors & Gradients', true, (body) => {
            this.createGuideTable(body, '', [
                ['bg:red or bg:#ff0000', 'Background color tint (15% opacity)'],
                ['border:red or border:none', 'Border color, or remove border'],
                ['title:cyan or title:#00e5ff', 'Title text and default icon color'],
                ['text:white or text:#ffffff', 'Content body text color'],
                ['icon-color:gold', 'Override icon color independently'],
                ['link:orange or link:#ff9800', 'Internal and external link color'],
                ['gradient:#667eea-#764ba2', 'Multi-stop or CSS gradient fill'],
                ['neon:#00f2ff', 'Neon border glow and drop-shadow']
            ]);
        });

        this.createCollapsibleGuideSection(stack, 'Typography & Readability', false, (body) => {
            this.createGuideTable(body, '', [
                ['font:mono / serif / sans / hand / marker', 'Change font family'],
                ['font-size:1 to 5', 'Relative font size (3 = default)'],
                ['text:dark-border / light-border', 'Readability outline stroke'],
                ['text:(white, dark-border)', 'Grouped text color + stroke'],
                ['title:(cyan, dark-border)', 'Grouped title color + stroke']
            ]);
        });

        this.createCollapsibleGuideSection(stack, 'Borders & Icons', false, (body) => {
            this.createGuideTable(body, '', [
                ['bw:2 or border-width:4px', 'Custom border thickness'],
                ['bs:dashed / dotted / double / solid', 'Border line style'],
                ['radius:12px or radius:8', 'Corner radius (0 to 30px)'],
                ['no-icon', 'Hide callout icon'],
                ['icon:sparkles', 'Custom Lucide icon']
            ]);
        });

        this.createCollapsibleGuideSection(stack, 'Layouts, Lists & Multi-Callout Grids', false, (body) => {
            this.createGuideTable(body, '', [
                ['compact / dense', 'Tighter padding and line-height'],
                ['center / title:center', 'Center all text or title only'],
                ['col:2 to col:6', 'Reflow bullet/numbered lists into columns'],
                ['style:your-style-name', 'Apply a saved custom style preset']
            ]);
            this.createGuideCodeCard(
                body,
                'Multi-Column List (col:3)',
                '> [!todo] (col:3, compact) Sprint Backlog\n> - Task 1\n> - Task 2\n> - Task 3\n> - Task 4',
                'Reflows lists into vertical columns inside one callout.'
            );
            this.createGuideCodeCard(
                body,
                'Multi-Callout Dashboard',
                '> [!multi-callout]\n> > [!info] (1:3, compact) Metric A\n> > **1,280**\n>\n> > [!success] (2:3, compact) Metric B\n> > **$42,500**',
                'Side-by-side grid tiles separated by an empty ">" line.'
            );
        });
    }

    private createCollapsibleGuideSection(
        container: HTMLElement,
        title: string,
        open: boolean,
        renderBody: (body: HTMLElement) => void
    ): void {
        const details = container.createEl('details', { cls: 'sc-guide-details' });
        if (open) details.setAttribute('open', '');
        details.createEl('summary', { text: title });
        const body = details.createDiv({ cls: 'sc-settings-stack' });
        renderBody(body);
    }

    private createGuideTable(container: HTMLElement, title: string, rows: [string, string][]): void {
        const section = container.createDiv({ cls: 'sc-guide-card' });
        if (title) {
            section.createDiv({ text: title, cls: 'sc-guide-heading' });
        }
        const table = section.createEl('table', { cls: 'sc-guide-table' });

        rows.forEach(([param, desc]) => {
            const tr = table.createEl('tr');
            const td1 = tr.createEl('td', { cls: 'sc-guide-td-param' });
            td1.createEl('code', { text: param, cls: 'sc-guide-code' });
            tr.createEl('td', { text: desc, cls: 'sc-guide-td-desc' });
        });
    }

    private createGuideCodeCard(container: HTMLElement, title: string, syntax: string, desc: string): void {
        const card = container.createDiv({ cls: 'sc-guide-card' });
        card.createDiv({ text: title, cls: 'sc-guide-heading' });
        const pre = card.createEl('pre', { cls: 'sc-guide-pre' });
        pre.createEl('code', { text: syntax });
        card.createEl('p', { text: desc, cls: 'sc-guide-desc' });
    }

    // =========================================================================
    // MODAL OPENERS
    // =========================================================================
    private openStyleEditorModal(existingStyle?: CalloutStyle, editIndex?: number, isInlinePreset = false): void {
        new StyleEditorModal(this.app, this.plugin, existingStyle, editIndex, () => {
            this.renderSettings();
        }, isInlinePreset).open();
    }

    private openStandardStyleEditorModal(styleName: string): void {
        const current = this.plugin.settings.standardStyles[styleName] || DEFAULT_STANDARD_STYLES[styleName];
        new StandardStyleEditorModal(this.app, this.plugin, styleName, current, () => {
            this.renderSettings();
        }).open();
    }
}

/**
 * Interactive Modal for editing / creating Custom Callout Styles using unified Bento Studio UI
 */
export class StyleEditorModal extends BaseScModal {
    plugin: PluginWithSettings;
    existingStyle?: CalloutStyle;
    editIndex?: number;
    onSave: () => void;
    isInlinePreset: boolean;

    style: CalloutStyle;
    private previewHost: HTMLElement | null = null;
    private tokenEngine: StyleTokenEngine;

    constructor(
        app: App,
        plugin: PluginWithSettings,
        existingStyle?: CalloutStyle,
        editIndex?: number,
        onSave: () => void = () => {},
        isInlinePreset = false
    ) {
        super(app);
        this.plugin = plugin;
        this.existingStyle = existingStyle;
        this.editIndex = editIndex;
        this.onSave = onSave;
        this.isInlinePreset = isInlinePreset;
        this.tokenEngine = new StyleTokenEngine(plugin.settings);

        this.style = existingStyle ? { ...existingStyle } : {
            name: '',
            bg: '#448aff',
            border: '#448aff',
            text: '',
            link: '',
            icon: 'pencil',
            iconColor: '',
            titleColor: '',
            boldBorder: false,
            font: '',
            fontSize: 3,
            borderWidth: '1px',
            borderStyle: 'solid',
            borderRadius: '8px',
            neon: '',
            gradient: '',
            noIcon: false,
            compact: false,
            center: false,
            titleCenter: false,
            showInCommandPalette: false
        };
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        this.modalEl.addClass('sc-bento-modal');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        const header = this.renderStudioHeader(contentEl, {
            icon: this.isInlinePreset ? 'tag' : 'palette',
            title: this.editIndex !== undefined
                ? `Edit ${this.isInlinePreset ? 'Inline Pill' : 'Style'}: ${this.style.name || 'Custom'}`
                : (this.isInlinePreset ? 'New Inline Pill Preset' : 'New Callout Style'),
            subtitle: this.isInlinePreset ? 'Reusable [!pill-name: Label] preset' : 'Reusable > [!style-name] preset'
        });

        this.previewHost = header.createDiv({ cls: 'sc-bento-preview-strip' });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const grid = body.createDiv({ cls: 'sc-bento-grid' });

        const draft = this.toDraft();
        this.renderUniversalCalloutBento(grid, draft, {
            settings: this.plugin.settings,
            isInlineMode: this.isInlinePreset,
            onChange: () => {
                this.syncFromDraft(draft);
                this.updateLivePreview();
            },
            showContentEditor: false,
            showColCount: false,
            customIdentityCard: (topSlot) => {
                const idCard = this.createBentoCard(topSlot, this.isInlinePreset ? 'Inline Pill Identity' : 'Style Identity', 'tag');
                const row = idCard.createDiv({ cls: 'sc-bento-identity-row' });
                const nameField = row.createDiv({ cls: 'sc-bento-field' });
                nameField.createSpan({
                    cls: 'sc-bento-sublabel',
                    text: this.isInlinePreset ? 'Identifier (used in [!name: Label])' : 'Identifier (used in > [!name])'
                });
                const nameInput = nameField.createEl('input', {
                    cls: 'sc-bento-input',
                    type: 'text',
                    value: this.style.name,
                    attr: { placeholder: this.isInlinePreset ? 'e.g. verified-badge' : 'e.g. cyber-note' }
                });
                nameInput.oninput = () => {
                    this.style.name = nameInput.value.toLowerCase().replace(/\s+/g, '-');
                    draft.type = this.style.name || 'custom';
                    draft.title = this.style.name || 'Sample Title';
                    this.updateLivePreview();
                };

                this.createToggleRow(row, {
                    label: 'Command Palette',
                    desc: 'Register an "Insert ..." command for this style',
                    value: this.style.showInCommandPalette === true,
                    onChange: (val) => {
                        this.style.showInCommandPalette = val;
                    }
                });
            }
        });

        this.renderStudioFooter(contentEl, {
            cancelLabel: 'Cancel',
            primaryLabel: 'Save Style',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    if (!this.style.name) {
                        new Notice('Please enter a valid style name.');
                        return;
                    }
                    if (this.isInlinePreset) {
                        if (!this.plugin.settings.inlinePresets) this.plugin.settings.inlinePresets = [];
                        if (this.editIndex !== undefined) {
                            this.plugin.settings.inlinePresets[this.editIndex] = this.style;
                        } else {
                            this.plugin.settings.inlinePresets.push(this.style);
                        }
                    } else if (this.editIndex !== undefined) {
                        this.plugin.settings.customStyles[this.editIndex] = this.style;
                    } else {
                        this.plugin.settings.customStyles.push(this.style);
                    }
                    await this.plugin.saveSettings();
                    new Notice(`Saved style "${this.style.name}"!`);
                    this.onSave();
                    this.close();
                })();
            }
        });

        this.updateLivePreview();
    }

    onClose(): void {
        this.previewHost = null;
        super.onClose();
    }

    private toDraft(): UniversalCalloutDraft {
        return {
            type: this.style.name || 'custom',
            title: this.style.name || 'Sample Title',
            content: 'Live preview demonstrating background, typography, colors, and border styles.',
            bgColor: this.style.bg || '',
            borderColor: this.style.border || '',
            titleColor: this.style.titleColor || '',
            iconColor: this.style.iconColor || '',
            textColor: this.style.text || '',
            linkColor: this.style.link || '',
            neon: this.style.neon || '',
            gradient: this.style.gradient || '',
            iconName: this.style.icon || '',
            font: this.style.font || '',
            fontSize: this.style.fontSize ?? 3,
            borderWidth: this.style.borderWidth || '1px',
            borderStyle: this.style.borderStyle || 'solid',
            borderRadius: this.style.borderRadius || '8px',
            colCount: null,
            compact: !!this.style.compact,
            center: !!this.style.center,
            titleCenter: !!this.style.titleCenter,
            noIcon: !!this.style.noIcon
        };
    }

    private syncFromDraft(draft: UniversalCalloutDraft): void {
        this.style.bg = draft.bgColor;
        this.style.border = draft.borderColor;
        this.style.titleColor = draft.titleColor;
        this.style.iconColor = draft.iconColor;
        this.style.text = draft.textColor;
        this.style.link = draft.linkColor;
        this.style.neon = draft.neon;
        this.style.gradient = draft.gradient;
        this.style.icon = draft.iconName;
        this.style.font = draft.font;
        this.style.fontSize = draft.fontSize;
        this.style.borderWidth = draft.borderWidth;
        this.style.borderStyle = draft.borderStyle;
        this.style.borderRadius = draft.borderRadius;
        this.style.compact = draft.compact;
        this.style.center = draft.center;
        this.style.titleCenter = draft.titleCenter;
        this.style.noIcon = draft.noIcon;
    }

    private updateLivePreview(): void {
        if (!this.previewHost) return;
        this.previewHost.empty();
        if (this.isInlinePreset) {
            const row = this.previewHost.createDiv({ cls: 'sc-inline-preview-row' });
            row.createSpan({ text: 'Preview: ' });
            const tempSettings: SpecialCalloutsSettings = {
                ...this.plugin.settings,
                inlinePresets: [
                    ...(this.plugin.settings.inlinePresets || []).filter(
                        p => p.name.toLowerCase() !== (this.style.name || 'custom').toLowerCase()
                    ),
                    { ...this.style, name: this.style.name || 'custom' }
                ]
            };
            this.tokenEngine.updateSettings(tempSettings);
            row.appendChild(
                buildInlineCalloutPill(
                    {
                        from: 0,
                        to: 0,
                        type: this.style.name || 'custom',
                        metadata: '',
                        label: this.style.name || 'Sample Pill'
                    },
                    this.tokenEngine,
                    Boolean(this.plugin.settings.continuousIconAnimation)
                )
            );
            return;
        }
        renderUnifiedCalloutNode({
            app: this.app,
            component: this.resetPreviewComponent(),
            container: this.previewHost,
            style: this.style,
            type: this.style.name || 'custom',
            title: this.style.name || 'Sample Title',
            content: 'This is a live preview demonstrating background, typography, colors, and border styles.'
        });
    }
}

/**
 * Standard Style Editor Modal (Unified Bento UI)
 */
export class StandardStyleEditorModal extends BaseScModal {
    plugin: PluginWithSettings;
    styleName: string;
    style: CalloutStyle;
    onSave: () => void;
    private previewHost: HTMLElement | null = null;

    constructor(app: App, plugin: PluginWithSettings, styleName: string, style: CalloutStyle, onSave: () => void = () => {}) {
        super(app);
        this.plugin = plugin;
        this.styleName = styleName;
        this.style = { ...style };
        this.onSave = onSave;
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        this.modalEl.addClass('sc-bento-modal');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        const header = this.renderStudioHeader(contentEl, {
            icon: 'sparkles',
            title: `Customize "${this.styleName}"`,
            subtitle: 'Built-in standard callout override'
        });

        this.previewHost = header.createDiv({ cls: 'sc-bento-preview-strip' });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const grid = body.createDiv({ cls: 'sc-bento-grid' });
        const leftCol = grid.createDiv({ cls: 'sc-bento-col' });
        const rightCol = grid.createDiv({ cls: 'sc-bento-col' });

        const palette = this.buildPaletteEntries(this.plugin.settings);
        const colorsCard = this.createBentoCard(leftCol, 'Colors', 'palette');
        this.createCompactColorRow(colorsCard, {
            label: 'Background Tint',
            value: this.style.bg || '',
            defaultColor: '#448aff',
            placeholder: '#448aff',
            palette,
            onChange: (val) => {
                this.style.bg = val;
                this.updateLivePreview();
            }
        });
        this.createCompactColorRow(colorsCard, {
            label: 'Border / Accent',
            value: this.style.border || '',
            defaultColor: '#448aff',
            placeholder: '#448aff',
            palette,
            onChange: (val) => {
                this.style.border = val;
                this.updateLivePreview();
            }
        });

        const iconCard = this.createBentoCard(rightCol, 'Icon', 'image');
        const iconField = iconCard.createDiv({ cls: 'sc-bento-field' });
        iconField.createSpan({ cls: 'sc-bento-label', text: 'Callout Icon' });
        const iconCtrls = iconField.createDiv({ cls: 'sc-bento-icon-ctrls' });
        const pickBtn = iconCtrls.createEl('button', { type: 'button', cls: 'sc-bento-icon-btn' });
        const pickIc = pickBtn.createSpan({ cls: 'sc-btn-ic' });
        setIcon(pickIc, this.style.icon || 'pencil');
        const pickLabel = pickBtn.createSpan({ text: this.style.icon || 'Browse Icon...' });
        pickBtn.onclick = () => {
            new IconPickerModal(
                this.app,
                (icon) => {
                    this.style.icon = icon;
                    pickLabel.textContent = icon || 'Browse Icon...';
                    pickIc.empty();
                    setIcon(pickIc, icon || 'pencil');
                    this.updateLivePreview();
                },
                this.style.icon
            ).open();
        };

        this.renderStudioFooter(contentEl, {
            cancelLabel: 'Cancel',
            primaryLabel: 'Save Changes',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    this.plugin.settings.standardStyles[this.styleName] = this.style;
                    await this.plugin.saveSettings();
                    new Notice(`Updated "${this.styleName}" standard style!`);
                    this.onSave();
                    this.close();
                })();
            }
        });

        this.updateLivePreview();
    }

    onClose(): void {
        this.previewHost = null;
        super.onClose();
    }

    private updateLivePreview(): void {
        if (!this.previewHost) return;
        this.previewHost.empty();
        renderUnifiedCalloutNode({
            app: this.app,
            component: this.resetPreviewComponent(),
            container: this.previewHost,
            style: this.style,
            type: this.styleName || 'note',
            title: this.styleName.charAt(0).toUpperCase() + this.styleName.slice(1),
            content: 'Preview of your customized built-in callout appearance.'
        });
    }
}

/**
 * Import Settings JSON Modal (Unified Bento UI)
 */
export class ImportSettingsModal extends BaseScModal {
    plugin: PluginWithSettings;
    onImport: () => void;

    constructor(app: App, plugin: PluginWithSettings, onImport: () => void = () => {}) {
        super(app);
        this.plugin = plugin;
        this.onImport = onImport;
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-bento-modal', 'sc-bento-dialog');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.renderStudioHeader(contentEl, {
            icon: 'upload',
            title: 'Import Settings JSON',
            subtitle: 'Paste exported configuration to restore styles and layouts'
        });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const card = this.createBentoCard(body, 'Configuration JSON', 'file-code');
        const textarea = card.createEl('textarea', {
            cls: 'sc-import-textarea',
            attr: { placeholder: '{\n  "customStyles": [...]\n}' }
        });

        this.renderStudioFooter(contentEl, {
            cancelLabel: 'Cancel',
            primaryLabel: 'Import & Apply',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    const raw = textarea.value.trim();
                    if (!raw) {
                        new Notice('Please paste valid JSON.');
                        return;
                    }
                    try {
                        const parsed = JSON.parse(raw) as Partial<SpecialCalloutsSettings>;
                        if (parsed.customStyles && Array.isArray(parsed.customStyles)) {
                            this.plugin.settings.customStyles = parsed.customStyles;
                        }
                        if (parsed.customColors && Array.isArray(parsed.customColors)) {
                            this.plugin.settings.customColors = parsed.customColors;
                        }
                        if (parsed.customLayouts && Array.isArray(parsed.customLayouts)) {
                            this.plugin.settings.customLayouts = parsed.customLayouts;
                        }
                        if (parsed.standardColors && typeof parsed.standardColors === 'object') {
                            this.plugin.settings.standardColors = parsed.standardColors;
                        }
                        if (parsed.standardStyles && typeof parsed.standardStyles === 'object') {
                            this.plugin.settings.standardStyles = parsed.standardStyles;
                        }
                        await this.plugin.saveSettings();
                        new Notice('Settings successfully imported!');
                        this.onImport();
                        this.close();
                    } catch (e) {
                        new Notice('Invalid JSON format: ' + (e as Error).message);
                    }
                })();
            }
        });
    }
}

class ConfirmResetModal extends BaseScModal {
    private onConfirm: () => Promise<void>;

    constructor(app: App, onConfirm: () => Promise<void>) {
        super(app);
        this.onConfirm = onConfirm;
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-bento-modal', 'sc-bento-dialog');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.renderStudioHeader(contentEl, {
            icon: 'line-md-alert-loop',
            title: 'Reset All Settings',
            subtitle: 'Restore default colors, styles, and layouts'
        });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const card = this.createBentoCard(body, 'Confirmation', 'rotate-ccw');
        card.createEl('p', {
            text: 'Are you sure you want to reset all custom styles, colors, and layouts to factory defaults? This cannot be undone.',
            cls: 'sc-section-desc'
        });

        this.renderStudioFooter(contentEl, {
            cancelLabel: 'Cancel',
            primaryLabel: 'Reset Defaults',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    await this.onConfirm();
                    this.close();
                })();
            }
        });
    }
}

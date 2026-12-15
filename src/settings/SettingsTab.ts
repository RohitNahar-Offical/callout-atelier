import {
    App,
    Notice,
    Plugin,
    PluginSettingTab,
    SettingDefinitionItem,
    setIcon
} from 'obsidian';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { BaseScModal, UniversalCalloutDraft } from '../modals/BaseScModal';
import { IconPickerModal } from '../modals/IconPickerModal';
import { MultiColumnBuilderModal } from '../modals/MultiColumnBuilderModal';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
import { CalloutStyle, SpecialCalloutsSettings } from '../types';
import { renderUiIcon, setUiIconPlayOnMount } from '../ui/iconUtils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { PresetsTabView } from './PresetSectionController';
import {
    PluginWithSettings,
    SettingsHostCallbacks,
    SettingsTabId
} from './SettingsContext';
import { DefaultsBentoView, StandardCalloutsView } from './StandardAndDefaultsView';
import { SyntaxGuideView } from './SyntaxGuideView';

/**
 * Slim OOP orchestrator for Callout Atelier Settings.
 * Delegates each tab to a dedicated BaseSettingsSection controller.
 */
export class SpecialCalloutsSettingTab extends PluginSettingTab {
    plugin: PluginWithSettings;
    activeTab: SettingsTabId = 'presets';
    private hasPlayedIntro = false;

    private readonly presetsView: PresetsTabView;
    private readonly standardView: StandardCalloutsView;
    private readonly defaultsView: DefaultsBentoView;
    private readonly guideView: SyntaxGuideView;

    constructor(app: App, plugin: PluginWithSettings) {
        super(app, plugin as unknown as Plugin);
        this.plugin = plugin;

        const host: SettingsHostCallbacks = {
            refresh: () => this.renderSettings(),
            openStyleEditor: (style, idx, isInline) => this.openStyleEditorModal(style, idx, isInline),
            openStandardStyleEditor: (name) => this.openStandardStyleEditorModal(name),
            openLayoutPresetModal: (layout) => this.openLayoutPresetModal(layout)
        };

        this.presetsView = new PresetsTabView(app, plugin, host);
        this.standardView = new StandardCalloutsView(app, plugin, host);
        this.defaultsView = new DefaultsBentoView(app, plugin, host, {
            onOpenImport: () => new ImportSettingsModal(this.app, this.plugin, () => this.renderSettings()).open(),
            onOpenResetConfirm: () => {
                new ConfirmResetModal(this.app, async () => {
                    DefaultsBentoView.resetSettingsToDefaults(this.plugin.settings);
                    await this.plugin.saveSettings();
                    new Notice('Settings reset to defaults.');
                    this.renderSettings();
                }).open();
            }
        });
        this.guideView = new SyntaxGuideView(app, plugin, host);
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        return [];
    }

    display(): void {
        this.hasPlayedIntro = false;
        this.renderSettings();
    }

    hide(): void {
        this.presetsView.cleanup();
        this.defaultsView.cleanup();
    }

    renderSettings(): void {
        const { containerEl } = this;
        const prevScrollTop = containerEl.scrollTop;
        containerEl.empty();
        containerEl.addClass('special-callouts-ui');

        setUiIconPlayOnMount(!this.hasPlayedIntro);
        try {
            this.renderHeroStatsBar(containerEl);
            this.renderTopNav(containerEl);

            const tabContent = containerEl.createDiv({ cls: 'sc-tab-content' });
            switch (this.activeTab) {
                case 'presets':
                    this.presetsView.render(tabContent);
                    break;
                case 'standard':
                    this.standardView.render(tabContent);
                    break;
                case 'general':
                    this.defaultsView.render(tabContent);
                    break;
                case 'guide':
                    this.guideView.render(tabContent);
                    break;
            }
        } finally {
            this.hasPlayedIntro = true;
            setUiIconPlayOnMount(true);
            containerEl.scrollTop = prevScrollTop;
        }
    }

    private renderHeroStatsBar(container: HTMLElement): void {
        const hero = container.createDiv({ cls: 'sc-settings-hero-bento' });
        const stats: Array<{ label: string; count: number; tab: SettingsTabId; sub?: 'single' | 'multi' | 'inline' | 'colors' }> = [
            { label: 'Single Styles', count: (this.plugin.settings.customStyles || []).length, tab: 'presets', sub: 'single' },
            { label: 'Dashboards', count: (this.plugin.settings.customLayouts || []).length, tab: 'presets', sub: 'multi' },
            { label: 'Inline Pills', count: (this.plugin.settings.inlinePresets || []).length, tab: 'presets', sub: 'inline' },
            { label: 'Custom Colors', count: (this.plugin.settings.customColors || []).length, tab: 'presets', sub: 'colors' }
        ];

        for (const stat of stats) {
            const tile = hero.createEl('button', { type: 'button', cls: 'sc-settings-hero-tile' });
            tile.createSpan({ cls: 'sc-settings-hero-count', text: String(stat.count) });
            tile.createSpan({ cls: 'sc-settings-hero-label', text: stat.label });
            tile.onclick = () => {
                this.activeTab = stat.tab;
                if (stat.sub) this.presetsView.setSubTab(stat.sub);
                this.renderSettings();
            };
        }
    }

    private renderTopNav(container: HTMLElement): void {
        const nav = container.createDiv({ cls: 'sc-nav-tabs' });
        const tabs: ReadonlyArray<{ id: SettingsTabId; label: string; icon: string }> = [
            { id: 'presets', label: 'Presets & Palettes', icon: 'line-md-paint-drop-half-filled' },
            { id: 'standard', label: 'Standard Callouts', icon: 'line-md-star-alt' },
            { id: 'general', label: 'Defaults & Commands', icon: 'line-md-cog-loop' },
            { id: 'guide', label: 'Syntax Guide', icon: 'line-md-text-box-multiple' }
        ];
        for (const item of tabs) {
            const btn = nav.createEl('button', {
                type: 'button',
                cls: `sc-nav-tab${this.activeTab === item.id ? ' is-active' : ''}`
            });
            const ic = btn.createSpan({ cls: 'sc-nav-ic' });
            renderUiIcon(ic, item.icon);
            btn.createSpan({ text: item.label });
            btn.onclick = () => {
                this.activeTab = item.id;
                this.renderSettings();
            };
        }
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
 * Custom Style & Inline Pill Editor Modal (Unified Bento UI)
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
            borderRadius: isInlinePreset ? '999px' : '8px',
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
                    desc: 'Register an insert command for this style',
                    value: Boolean(this.style.showInCommandPalette),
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
                        if (parsed.inlinePresets && Array.isArray(parsed.inlinePresets)) {
                            this.plugin.settings.inlinePresets = parsed.inlinePresets;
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
            text: 'Are you sure you want to reset all custom styles, inline pills, colors, and layouts to starter defaults? This cannot be undone.',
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

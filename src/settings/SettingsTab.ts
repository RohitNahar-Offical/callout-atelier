import {
    App,
    Notice,
    Plugin,
    PluginSettingTab,
    SettingDefinitionItem
} from 'obsidian';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import { MultiColumnBuilderModal } from '../modals/MultiColumnBuilderModal';
import {
    ConfirmResetModal,
    ImportSettingsModal,
    StandardStyleEditorModal,
    StyleEditorModal
} from '../modals/SettingsModals';
import { CalloutStyle, SpecialCalloutsSettings } from '../types';
import { renderUiIcon, setUiIconPlayOnMount } from '../ui/iconUtils';
import { PresetsTabView } from './PresetSectionController';
import {
    PluginWithSettings,
    SettingsHostCallbacks,
    SettingsTabId
} from './SettingsContext';
import { DefaultsBentoView } from './StandardAndDefaultsView';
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
        this.defaultsView = new DefaultsBentoView(app, plugin, host, {
            onOpenImport: () => new ImportSettingsModal(this.app, this.plugin, () => this.renderSettings()).open(),
            onOpenResetConfirm: () => {
                new ConfirmResetModal(this.app, async () => {
                    DefaultsBentoView.resetSettingsToDefaults(this.plugin.settings);
                    await this.plugin.saveSettings();
                    this.plugin.refreshStyleCommands?.();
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
                this.plugin.refreshStyleCommands?.();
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

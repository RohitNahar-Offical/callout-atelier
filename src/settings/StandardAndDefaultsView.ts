import { App, ButtonComponent, Component, Notice, Setting, ToggleComponent } from 'obsidian';
import {
    DEFAULT_STANDARD_COLORS,
    DEFAULT_STANDARD_STYLES,
    buildStarterCalloutStyles,
    buildStarterCustomLayouts,
    buildStarterInlinePresets
} from '../constants';
import { renderUiIcon } from '../ui/iconUtils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { BaseSettingsSection, PluginWithSettings, SettingsHostCallbacks } from './SettingsContext';

const STANDARD_CALLOUT_TYPES: ReadonlyArray<string> = [
    'note', 'abstract', 'info', 'todo', 'tip', 'success', 'question',
    'warning', 'failure', 'danger', 'bug', 'example', 'quote'
];

/**
 * Renders Tab 2: Built-in Standard Obsidian Callouts grid.
 */
export class StandardCalloutsView extends BaseSettingsSection {
    constructor(app: App, plugin: PluginWithSettings, host: SettingsHostCallbacks) {
        super(app, plugin, host);
    }

    render(container: HTMLElement): void {
        const grid = container.createDiv({ cls: 'sc-standard-grid' });
        STANDARD_CALLOUT_TYPES.forEach((typeName) => {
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
                .onClick(() => this.host.openStandardStyleEditor(typeName));

            const resetBtn = actions.createEl('button', { type: 'button', cls: 'sc-action-btn', title: 'Reset to default' });
            renderUiIcon(resetBtn, 'generative-reset-preferences');
            resetBtn.onclick = () => {
                void (async () => {
                    const defaultDef = DEFAULT_STANDARD_STYLES[typeName];
                    if (defaultDef) {
                        this.plugin.settings.standardStyles[typeName] = { ...defaultDef };
                        await this.plugin.saveSettings();
                        new Notice(`Reset "${typeName}" to default.`);
                        this.host.refresh();
                    }
                })();
            };
        });
    }
}

/**
 * Renders Tab 3: Defaults, Behavior, Command Palette & Backup in a 2-column Bento layout.
 */
export class DefaultsBentoView extends BaseSettingsSection {
    private previewComponent: Component | null = null;
    private activeCmdGroup: 'styles' | 'layouts' | 'inline' = 'styles';
    private readonly onOpenImport: () => void;
    private readonly onOpenResetConfirm: () => void;

    constructor(
        app: App,
        plugin: PluginWithSettings,
        host: SettingsHostCallbacks,
        modalCallbacks: { onOpenImport: () => void; onOpenResetConfirm: () => void }
    ) {
        super(app, plugin, host);
        this.onOpenImport = modalCallbacks.onOpenImport;
        this.onOpenResetConfirm = modalCallbacks.onOpenResetConfirm;
    }

    cleanup(): void {
        if (this.previewComponent) {
            this.previewComponent.unload();
            this.previewComponent = null;
        }
    }

    render(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-settings-stack' });
        this.renderDefaultsCard(stack);
        this.renderCommandsCard(stack);

        const bottomGrid = this.createBentoGrid(stack, 2);
        this.renderBackupCard(bottomGrid);
        this.renderSponsorCard(bottomGrid);
    }

    private renderDefaultsCard(parent: HTMLElement): void {
        const currentDefaultPreset = this.plugin.settings.defaultPreset ?? 'obsidian-glass';
        const defaultsCard = this.createBentoSection(parent, {
            title: 'Studio & Behavior Defaults',
            icon: 'sparkles',
            desc: 'Default preset and rendering options across Reading View and Live Preview.',
            rightSlot: (head) => {
                new ButtonComponent(head)
                    .setButtonText('Reset')
                    .onClick(() => {
                        void (async () => {
                            this.plugin.settings.defaultPreset = 'obsidian-glass';
                            await this.plugin.saveSettings();
                            new Notice('Default preset reset to Obsidian Glass.');
                            this.host.refresh();
                        })();
                    });
            }
        });

        const previewSection = defaultsCard.createDiv({ cls: 'sc-settings-preview-section' });
        const livePreviewWrapper = previewSection.createDiv({ cls: 'sc-settings-preview-box' });

        const updateLivePreview = (presetName: string) => {
            livePreviewWrapper.empty();
            if (this.previewComponent) this.previewComponent.unload();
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
            .setDesc('Preset pre-loaded when opening Callout Atelier on a new callout')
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
            .setDesc('Loop single-shot animated icons (such as line-md) continuously in both Editing and Reading views. Supports animated icons from any Obsidian icon pack (including Iconize, Colorful Folders, or any plugin-registered icons).')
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
    }

    private renderCommandsCard(parent: HTMLElement): void {
        const cmdCard = this.createBentoSection(parent, {
            title: 'Command Palette & Hotkeys',
            icon: 'terminal',
            desc: 'Choose which custom styles, layouts, and inline pills appear in Obsidian Command Palette.'
        });

        type CmdGroupSpec = {
            id: 'styles' | 'layouts' | 'inline';
            label: string;
            render: (target: HTMLElement) => void;
        };

        const customStyles = this.plugin.settings.customStyles || [];
        const customLayouts = this.plugin.settings.customLayouts || [];
        const inlinePresets = this.plugin.settings.inlinePresets || [];

        const groups: CmdGroupSpec[] = [];
        if (customStyles.length > 0) {
            groups.push({
                id: 'styles',
                label: `Styles (${customStyles.length})`,
                render: (target) => this.createCommandToggleGroup(target, {
                    desc: 'Register "Insert <style> Callout" commands',
                    items: customStyles,
                    getTitle: s => `Insert "${s.name}" Callout`,
                    getSub: s => `>[!${s.name}]`,
                    getIcon: s => s.icon ? { name: s.icon, color: s.iconColor || s.border || 'var(--text-accent)' } : undefined,
                    noticeKind: 'style'
                })
            });
        }
        if (customLayouts.length > 0) {
            groups.push({
                id: 'layouts',
                label: `Layouts (${customLayouts.length})`,
                render: (target) => this.createCommandToggleGroup(target, {
                    desc: 'Register "Insert <layout> Layout" commands',
                    items: customLayouts,
                    getTitle: l => `Insert "${l.name}" Layout`,
                    getSub: l => `${l.cols}×${l.rows} Grid`,
                    noticeKind: 'layout'
                })
            });
        }
        if (inlinePresets.length > 0) {
            groups.push({
                id: 'inline',
                label: `Inline Pills (${inlinePresets.length})`,
                render: (target) => this.createCommandToggleGroup(target, {
                    desc: 'Register "Insert <pill> Inline Pill" commands',
                    items: inlinePresets,
                    getTitle: p => `Insert "${p.name}" Inline Pill`,
                    getSub: p => `[!${p.name}: Label]`,
                    getIcon: p => p.icon ? { name: p.icon, color: p.neon || p.iconColor || p.border || 'var(--text-accent)' } : undefined,
                    noticeKind: 'inline pill'
                })
            });
        }

        if (groups.length > 0) {
            if (!groups.some(g => g.id === this.activeCmdGroup)) {
                this.activeCmdGroup = groups[0].id;
            }

            const tabBar = cmdCard.createDiv({ cls: 'sc-cmd-tabs' });
            const body = cmdCard.createDiv({ cls: 'sc-cmd-body' });

            const renderActiveGroup = () => {
                body.empty();
                tabBar.querySelectorAll('.sc-cmd-tab').forEach((el, idx) => {
                    el.toggleClass('is-active', groups[idx]?.id === this.activeCmdGroup);
                });
                const current = groups.find(g => g.id === this.activeCmdGroup) || groups[0];
                current.render(body);
            };

            groups.forEach(g => {
                const btn = tabBar.createEl('button', {
                    cls: `sc-cmd-tab${g.id === this.activeCmdGroup ? ' is-active' : ''}`,
                    text: g.label,
                    attr: { type: 'button' }
                });
                btn.onclick = () => {
                    this.activeCmdGroup = g.id;
                    renderActiveGroup();
                };
            });

            renderActiveGroup();
        }

        cmdCard.createDiv({
            text: 'Tip: Right-click anywhere in a note or press Ctrl/Cmd+P → "Callout Atelier" to create or edit callouts. Bind hotkeys under Settings → Hotkeys → Callout Atelier.',
            cls: 'sc-settings-inline-note'
        });
    }

    private renderBackupCard(parent: HTMLElement): void {
        const backupCard = this.createBentoSection(parent, {
            title: 'Backup & Data',
            icon: 'database',
            desc: 'Export or restore your styles, inline pills, palettes, and layouts as JSON.'
        });

        const backupRow = backupCard.createDiv({ cls: 'sc-settings-actions' });
        new ButtonComponent(backupRow)
            .setButtonText('Export JSON')
            .onClick(() => {
                void (async () => {
                    try {
                        const json = JSON.stringify(this.plugin.settings, null, 2);
                        await navigator.clipboard.writeText(json);
                        new Notice('Copied full settings JSON to clipboard!');
                    } catch {
                        new Notice('Could not copy to clipboard. Check browser/Obsidian clipboard permissions.');
                    }
                })();
            });

        new ButtonComponent(backupRow)
            .setButtonText('Import JSON...')
            .onClick(() => this.onOpenImport());

        new ButtonComponent(backupRow)
            .setButtonText('Reset All Settings')
            .onClick(() => this.onOpenResetConfirm());
    }

    private renderSponsorCard(parent: HTMLElement): void {
        const sponsorCard = parent.createDiv({ cls: 'sc-sponsor-card' });
        const sponsorText = sponsorCard.createDiv();
        sponsorText.createDiv({ text: 'Support Callout Atelier', cls: 'sc-card-title' });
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
            desc: string;
            items: T[];
            getTitle: (item: T) => string;
            getSub: (item: T) => string;
            getIcon?: (item: T) => { name: string; color: string } | undefined;
            noticeKind: string;
        }
    ): void {
        const header = container.createDiv({ cls: 'sc-cmd-group-head' });
        header.createSpan({ text: opts.desc, cls: 'sc-cmd-group-desc' });

        const bulkActions = header.createDiv({ cls: 'sc-cmd-bulk-actions' });
        new ButtonComponent(bulkActions)
            .setButtonText('Enable All')
            .onClick(() => {
                void (async () => {
                    opts.items.forEach(item => { item.showInCommandPalette = true; });
                    await this.plugin.saveSettings();
                    this.plugin.refreshStyleCommands?.();
                    new Notice(`Enabled all ${opts.noticeKind} commands in the command palette.`);
                    this.host.refresh();
                })();
            });
        new ButtonComponent(bulkActions)
            .setButtonText('Disable All')
            .onClick(() => {
                void (async () => {
                    opts.items.forEach(item => { item.showInCommandPalette = false; });
                    await this.plugin.saveSettings();
                    this.plugin.refreshStyleCommands?.();
                    new Notice(`Disabled all ${opts.noticeKind} commands from the command palette.`);
                    this.host.refresh();
                })();
            });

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
                        this.plugin.refreshStyleCommands?.();
                        new Notice(`"${item.name}" ${opts.noticeKind} command ${val ? 'enabled' : 'disabled'} in the command palette.`);
                    })();
                });
        }
    }

    static resetSettingsToDefaults(settings: PluginWithSettings['settings']): void {
        settings.customStyles = buildStarterCalloutStyles();
        settings.inlinePresets = buildStarterInlinePresets();
        settings.customColors = [];
        settings.customLayouts = buildStarterCustomLayouts();
        settings.standardColors = { ...DEFAULT_STANDARD_COLORS };
        settings.standardStyles = Object.fromEntries(
            Object.entries(DEFAULT_STANDARD_STYLES).map(([k, v]) => [k, { ...v }])
        );
        settings.defaultPreset = 'obsidian-glass';
        settings.continuousIconAnimation = false;
        settings.enableInlineCallouts = true;
    }
}

import { App, ButtonComponent, Component, Notice, Setting, ToggleComponent } from 'obsidian';
import {
    DEFAULT_STANDARD_COLORS,
    DEFAULT_STANDARD_STYLES,
    buildStarterCalloutStyles,
    buildStarterCustomLayouts,
    buildStarterInlinePresets
} from '../constants';
import { findCustomLayout } from '../core/layoutLookup';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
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
    private activeDefaultPreviewTab: 'callout' | 'dashboard' | 'pill' = 'callout';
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
        const currentDefaultPreset = this.plugin.settings.defaultPreset ?? 'core-insight';
        const currentDefaultLayout = this.plugin.settings.defaultLayoutPreset ?? 'note-overview';
        const currentDefaultInline = this.plugin.settings.defaultInlinePreset ?? 'status-verified';
        const formatLabel = (name: string) => name
            .split(/[-_\s]+/)
            .filter(Boolean)
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');

        const defaultsCard = this.createBentoSection(parent, {
            title: 'Studio & Behavior Defaults',
            icon: 'sparkles',
            desc: 'Default presets pre-loaded for new Callouts, Dashboards, and Pills.',
            rightSlot: (head) => {
                new ButtonComponent(head)
                    .setButtonText('Reset')
                    .onClick(() => {
                        void (async () => {
                            this.plugin.settings.defaultPreset = 'core-insight';
                            this.plugin.settings.defaultLayoutPreset = 'note-overview';
                            this.plugin.settings.defaultInlinePreset = 'status-verified';
                            await this.plugin.saveSettings();
                            new Notice('Default presets reset.');
                            this.host.refresh();
                        })();
                    });
            }
        });

        const previewSection = defaultsCard.createDiv({ cls: 'sc-settings-preview-section' });
        const tabBar = previewSection.createDiv({ cls: 'sc-defaults-preview-tabs' });
        const tabButtons = new Map<'callout' | 'dashboard' | 'pill', HTMLButtonElement>();
        const livePreviewWrapper = previewSection.createDiv({ cls: 'sc-settings-preview-box' });

        const updateLivePreview = (mode?: 'callout' | 'dashboard' | 'pill') => {
            if (mode) this.activeDefaultPreviewTab = mode;
            const active = this.activeDefaultPreviewTab;
            tabButtons.forEach((btn, key) => {
                btn.classList.toggle('is-active', key === active);
            });

            livePreviewWrapper.empty();
            if (this.previewComponent) this.previewComponent.unload();
            this.previewComponent = new Component();
            this.previewComponent.load();

            if (active === 'callout') {
                const presetName = this.plugin.settings.defaultPreset ?? 'core-insight';
                const key = presetName.trim().toLowerCase();
                const custom = key ? (this.plugin.settings.customStyles || []).find(s => s.name.toLowerCase() === key) : undefined;
                const std = !custom && key ? (this.plugin.settings.standardStyles?.[key] || DEFAULT_STANDARD_STYLES[key]) : undefined;
                const preset = custom || std || DEFAULT_STANDARD_STYLES.note;
                const rawName = custom ? custom.name : (std ? key : 'note');

                renderUnifiedCalloutNode({
                    app: this.app,
                    component: this.previewComponent,
                    container: livePreviewWrapper,
                    style: preset,
                    type: rawName,
                    title: formatLabel(rawName),
                    content: 'Preview of your default Callout preset...'
                });
                return;
            }

            if (active === 'dashboard') {
                const layoutName = this.plugin.settings.defaultLayoutPreset ?? 'note-overview';
                const layout = findCustomLayout(layoutName, this.plugin.settings);
                if (!layout) {
                    livePreviewWrapper.createDiv({ cls: 'sc-defaults-empty', text: 'Select a dashboard layout to preview.' });
                    return;
                }
                const miniGrid = livePreviewWrapper.createDiv({ cls: 'sc-defaults-mini-grid' });
                miniGrid.setCssProps({
                    '--sc-grid-cols': `repeat(${layout.cols}, 1fr)`,
                    '--sc-grid-areas': layout.gridAreas
                });
                const boxes = layout.boxes && layout.boxes.length > 0
                    ? layout.boxes
                    : Array.from({ length: layout.cols }, (_, i) => ({
                        id: `area${i + 1}`,
                        label: `Panel ${i + 1}`,
                        title: `Panel ${i + 1}`,
                        bgColor: '#448aff',
                        borderColor: '#448aff'
                    }));
                boxes.forEach((box, idx) => {
                    const cell = miniGrid.createDiv({
                        cls: 'sc-defaults-mini-box',
                        text: box.title || box.label || `Panel ${idx + 1}`
                    });
                    cell.setCssProps({
                        '--sc-grid-area': box.id || `area${idx + 1}`,
                        '--sc-mini-bg': box.bgColor || 'var(--background-primary)',
                        '--sc-mini-border': box.borderColor || 'var(--background-modifier-border)'
                    });
                });
                return;
            }

            const pillType = (this.plugin.settings.defaultInlinePreset ?? 'status-verified').trim() || 'status-verified';
            const engine = new StyleTokenEngine(this.plugin.settings);
            const pillRow = livePreviewWrapper.createDiv({ cls: 'sc-defaults-pill-preview' });
            pillRow.createSpan({ text: 'Inline status: ' });
            const pill = buildInlineCalloutPill(
                { from: 0, to: 0, type: pillType, metadata: '', label: formatLabel(pillType) },
                engine,
                Boolean(this.plugin.settings.continuousIconAnimation)
            );
            pillRow.appendChild(pill);
            pillRow.createSpan({ text: ' inside a sentence.' });
        };

        (['callout', 'dashboard', 'pill'] as const).forEach((tab) => {
            const labels: Record<typeof tab, string> = {
                callout: 'Callout',
                dashboard: 'Dashboard',
                pill: 'Pill'
            };
            const btn = tabBar.createEl('button', {
                type: 'button',
                text: labels[tab],
                cls: `sc-defaults-preview-tab${tab === this.activeDefaultPreviewTab ? ' is-active' : ''}`
            });
            btn.addEventListener('click', () => updateLivePreview(tab));
            tabButtons.set(tab, btn);
        });

        updateLivePreview();

        const defaultsRow = defaultsCard.createDiv({ cls: 'sc-defaults-row' });

        const createCompactSelectField = (
            labelText: string,
            populate: (select: HTMLSelectElement) => void,
            value: string,
            onPick: (val: string) => void,
            previewMode: 'callout' | 'dashboard' | 'pill'
        ) => {
            const field = defaultsRow.createDiv({ cls: 'sc-default-field' });
            field.createDiv({ cls: 'sc-default-field-label', text: labelText });
            const select = field.createEl('select', { cls: 'dropdown sc-default-field-select' });
            populate(select);
            select.value = value;
            select.addEventListener('focus', () => updateLivePreview(previewMode));
            select.addEventListener('change', () => onPick(select.value));
        };

        // 1. Default Single Callout
        createCompactSelectField(
            'Default Callout',
            (select) => {
                const customStyles = this.plugin.settings.customStyles || [];
                if (customStyles.length > 0) {
                    const customOptGroup = select.createEl('optgroup', { attr: { label: 'Saved Presets' } });
                    customStyles.forEach(s => {
                        customOptGroup.createEl('option', { value: s.name, text: formatLabel(s.name) });
                    });
                }
                const stdOptGroup = select.createEl('optgroup', { attr: { label: 'Standard Callouts' } });
                Object.keys(DEFAULT_STANDARD_STYLES).forEach(t => {
                    stdOptGroup.createEl('option', { value: t, text: formatLabel(t) });
                });
                select.createEl('option', { value: '', text: 'Classic Note' });
            },
            currentDefaultPreset,
            (val) => {
                void (async () => {
                    this.plugin.settings.defaultPreset = val;
                    await this.plugin.saveSettings();
                    updateLivePreview('callout');
                })();
            },
            'callout'
        );

        // 2. Default Multi-Callout Dashboard
        createCompactSelectField(
            'Default Dashboard',
            (select) => {
                const layouts = this.plugin.settings.customLayouts || [];
                layouts.forEach(l => {
                    select.createEl('option', { value: l.name, text: formatLabel(l.name) });
                });
            },
            currentDefaultLayout,
            (val) => {
                void (async () => {
                    this.plugin.settings.defaultLayoutPreset = val;
                    await this.plugin.saveSettings();
                    updateLivePreview('dashboard');
                })();
            },
            'dashboard'
        );

        // 3. Default Inline Pill
        createCompactSelectField(
            'Default Pill',
            (select) => {
                const pills = this.plugin.settings.inlinePresets || [];
                if (pills.length > 0) {
                    const pillGroup = select.createEl('optgroup', { attr: { label: 'Inline Pills' } });
                    pills.forEach(p => {
                        pillGroup.createEl('option', { value: p.name, text: formatLabel(p.name) });
                    });
                }
                const stdGroup = select.createEl('optgroup', { attr: { label: 'Standard Types' } });
                Object.keys(DEFAULT_STANDARD_STYLES).forEach(t => {
                    stdGroup.createEl('option', { value: t, text: formatLabel(t) });
                });
            },
            currentDefaultInline,
            (val) => {
                void (async () => {
                    this.plugin.settings.defaultInlinePreset = val;
                    await this.plugin.saveSettings();
                    updateLivePreview('pill');
                })();
            },
            'pill'
        );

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
        settings.defaultPreset = 'core-insight';
        settings.defaultLayoutPreset = 'note-overview';
        settings.defaultInlinePreset = 'status-verified';
        settings.continuousIconAnimation = false;
        settings.enableInlineCallouts = true;
    }
}

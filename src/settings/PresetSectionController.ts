import { App, ButtonComponent, Component, Notice } from 'obsidian';
import {
    DEFAULT_STANDARD_COLORS,
    buildStarterCalloutStyles,
    buildStarterCustomLayouts,
    buildStarterInlinePresets
} from '../constants';
import { buildLayoutMarkdown, draftFromStyle, serializeSingleCalloutMarkdown } from '../core/CalloutModel';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
import { CalloutStyle, CustomLayout } from '../types';
import { renderNormalizedIcon, renderUiIcon } from '../ui/iconUtils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { isValidHex, normalizeHex, resolveGradientCss } from '../utils';
import { BaseSettingsSection, BentoActionButtonSpec, PluginWithSettings, PresetsSubTabId, SettingsHostCallbacks } from './SettingsContext';
import { StandardCalloutsView } from './StandardAndDefaultsView';

/**
 * Renders Tab 1 (Presets & Palettes): Single Styles, Multi-Callout Layouts,
 * Inline Pills, and the 2-column Bento Color Palette.
 */
export class PresetsTabView extends BaseSettingsSection {
    private subTab: PresetsSubTabId = 'single';
    private searchQuery = '';
    private previewComponent: Component | null = null;
    private readonly standardView: StandardCalloutsView;
    private readonly tokenEngine: StyleTokenEngine;

    constructor(app: App, plugin: PluginWithSettings, host: SettingsHostCallbacks) {
        super(app, plugin, host);
        this.standardView = new StandardCalloutsView(app, plugin, host);
        this.tokenEngine = new StyleTokenEngine(plugin.settings);
    }

    setSubTab(subTab: PresetsSubTabId): void {
        if (this.subTab !== subTab) {
            this.searchQuery = '';
        }
        this.subTab = subTab;
    }

    getSubTab(): PresetsSubTabId {
        return this.subTab;
    }

    cleanup(): void {
        if (this.previewComponent) {
            this.previewComponent.unload();
            this.previewComponent = null;
        }
        this.tokenEngine.cleanup();
    }

    private copyToClipboard(text: string, label: string): void {
        void (async () => {
            try {
                await navigator.clipboard.writeText(text);
                new Notice(`Copied ${label} to clipboard.`);
            } catch {
                new Notice('Could not copy to clipboard.');
            }
        })();
    }

    render(container: HTMLElement): void {
        this.tokenEngine.updateSettings(this.plugin.settings);
        this.createPillNav<PresetsSubTabId>(
            container,
            'sc-sub-tabs',
            'sc-sub-tab',
            [
                { id: 'single', label: 'Single Styles', icon: 'line-md-single-callout' },
                { id: 'multi', label: 'Multi-Callout Layouts', icon: 'line-md-grid-3' },
                { id: 'inline', label: 'Inline Pills', icon: 'generative-pill' },
                { id: 'standard', label: 'Standard Callouts', icon: 'line-md-star-alt' },
                { id: 'colors', label: 'Color Palette', icon: 'line-md-paint-drop-filled' }
            ],
            this.subTab,
            (nextSub) => {
                if (this.subTab !== nextSub) {
                    this.searchQuery = '';
                }
                this.subTab = nextSub;
                this.host.refresh();
            }
        );

        const studioTip = container.createDiv({ cls: 'sc-settings-alert' });
        const studioTipIc = studioTip.createSpan({ cls: 'sc-settings-alert-ic' });
        renderUiIcon(studioTipIc, 'line-md-compass-loop');
        const studioTipText = studioTip.createDiv({ cls: 'sc-settings-alert-text' });
        studioTipText.createEl('strong', { text: 'Quick Open: Right-click' });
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
        switch (this.subTab) {
            case 'single':
                this.renderStyleCollection(subContent, {
                    isInline: false,
                    searchPlaceholder: 'Search styles...',
                    ctaLabel: '+ New Style',
                    starterLabel: 'Starter Presets',
                    emptyTitle: 'No Custom Styles Found',
                    emptyDesc: 'Create reusable callout themes or load the curated starter presets.',
                    emptyIcon: 'sparkles',
                    getItems: () => this.plugin.settings.customStyles,
                    ensureItems: () => {
                        if (!this.plugin.settings.customStyles) this.plugin.settings.customStyles = [];
                        return this.plugin.settings.customStyles;
                    },
                    getStarters: buildStarterCalloutStyles
                });
                break;
            case 'multi':
                this.renderLayoutPresets(subContent);
                break;
            case 'inline':
                this.renderStyleCollection(subContent, {
                    isInline: true,
                    searchPlaceholder: 'Search inline pills...',
                    ctaLabel: '+ New Inline Pill',
                    starterLabel: 'Starter Pills',
                    emptyTitle: 'No Inline Pill Presets',
                    emptyDesc: 'Create reusable inline pill styles with neon glows, gradients, custom fonts, and borders.',
                    emptyIcon: 'tag',
                    getItems: () => this.plugin.settings.inlinePresets || [],
                    ensureItems: () => {
                        if (!this.plugin.settings.inlinePresets) this.plugin.settings.inlinePresets = [];
                        return this.plugin.settings.inlinePresets;
                    },
                    getStarters: buildStarterInlinePresets
                });
                break;
            case 'colors':
                this.renderColorsBento(subContent);
                break;
            case 'standard':
                this.standardView.render(subContent);
                break;
        }
    }

    private renderStyleCollection(
        container: HTMLElement,
        opts: {
            isInline: boolean;
            searchPlaceholder: string;
            ctaLabel: string;
            starterLabel: string;
            emptyTitle: string;
            emptyDesc: string;
            emptyIcon: string;
            getItems: () => CalloutStyle[];
            ensureItems: () => CalloutStyle[];
            getStarters: () => CalloutStyle[];
        }
    ): void {
        const cardsGrid = container.createDiv({ cls: 'sc-cards-grid' });
        const renderCards = () => this.renderStyleCards(cardsGrid, opts);

        // Move search topbar above the grid cleanly
        container.prepend(
            (() => {
                const holder = createDiv();
                this.createSearchTopBar(holder, {
                    placeholder: opts.searchPlaceholder,
                    initialQuery: this.searchQuery,
                    ctaLabel: opts.ctaLabel,
                    secondaryLabel: opts.starterLabel,
                    onSearch: (q) => {
                        this.searchQuery = q;
                        renderCards();
                    },
                    onCta: () => this.host.openStyleEditor(undefined, undefined, opts.isInline),
                    onSecondary: () => {
                        void (async () => {
                            const list = opts.ensureItems();
                            let addedCount = 0;
                            for (const starter of opts.getStarters()) {
                                const exists = list.some(s => s.name.toLowerCase() === starter.name.toLowerCase());
                                if (!exists) {
                                    list.push(starter);
                                    addedCount++;
                                }
                            }
                            if (addedCount > 0) {
                                await this.plugin.saveSettings();
                                new Notice(`Added ${addedCount} starter ${opts.isInline ? 'inline pill' : 'callout'} presets!`);
                                this.host.refresh();
                            } else {
                                new Notice(`All starter ${opts.isInline ? 'inline pill' : ''} presets are already in your list.`);
                            }
                        })();
                    }
                });
                return holder;
            })()
        );

        renderCards();
    }

    private renderStyleCards(
        container: HTMLElement,
        opts: {
            isInline: boolean;
            emptyTitle: string;
            emptyDesc: string;
            emptyIcon: string;
            ctaLabel: string;
            getItems: () => CalloutStyle[];
            ensureItems: () => CalloutStyle[];
            getStarters: () => CalloutStyle[];
        }
    ): void {
        container.empty();
        if (!opts.isInline) {
            if (this.previewComponent) this.previewComponent.unload();
            this.previewComponent = new Component();
            this.previewComponent.load();
        }

        const items = opts.getItems();
        const filtered = items.filter(s => !this.searchQuery || s.name.toLowerCase().includes(this.searchQuery));

        if (filtered.length === 0) {
            this.createEmptyStateCard(container, {
                icon: opts.emptyIcon,
                title: opts.emptyTitle,
                desc: opts.emptyDesc,
                ctaLabel: opts.ctaLabel.replace(/^\+\s*/, ''),
                onCta: () => this.host.openStyleEditor(undefined, undefined, opts.isInline)
            });
            return;
        }

        const starterByName = new Map(opts.getStarters().map(s => [s.name.toLowerCase(), s]));
        this.tokenEngine.updateSettings(this.plugin.settings);
        const continuousAnim = Boolean(this.plugin.settings.continuousIconAnimation);

        filtered.forEach((style) => {
            const actualIndex = items.indexOf(style);
            const card = container.createDiv({ cls: 'sc-card-item sc-card-preview-first' });

            const displayTitle = style.name
                .split(/[-_\s]+/)
                .filter(Boolean)
                .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');

            const stage = card.createDiv({ cls: `sc-card-stage${opts.isInline ? ' is-inline' : ''}` });
            if (opts.isInline) {
                stage.appendChild(
                    buildInlineCalloutPill(
                        { from: 0, to: 0, type: style.name, metadata: '', label: displayTitle || 'Label' },
                        this.tokenEngine,
                        continuousAnim
                    )
                );
            } else if (this.previewComponent) {
                renderUnifiedCalloutNode({
                    app: this.app,
                    component: this.previewComponent,
                    container: stage,
                    style,
                    type: style.name,
                    title: displayTitle || style.name,
                    content: 'Preview content for this style.'
                });
            }

            const metaBar = card.createDiv({ cls: 'sc-card-meta-bar' });
            const info = metaBar.createDiv({ cls: 'sc-card-meta-info' });
            const nameRow = info.createDiv({ cls: 'sc-card-name-row' });
            if (style.icon) {
                const iconSpan = nameRow.createSpan({ cls: 'sc-card-icon-sm' });
                renderNormalizedIcon(iconSpan, style.icon);
                iconSpan.setCssProps({ '--sc-card-icon-color': style.neon || style.iconColor || style.border || 'var(--text-accent)' });
            }
            nameRow.createSpan({ cls: 'sc-card-name-sm', text: style.name });
            info.createEl('code', {
                cls: 'sc-card-syntax-sm',
                text: opts.isInline ? `[!${style.name}: ${displayTitle || 'Label'}]` : `> [!${style.name}]`
            });

            const starterDefault = starterByName.get(style.name.toLowerCase());
            const actions: BentoActionButtonSpec[] = [
                {
                    icon: 'line-md-edit',
                    title: opts.isInline ? 'Edit inline pill' : 'Edit style',
                    animated: true,
                    onClick: () => this.host.openStyleEditor(style, actualIndex, opts.isInline)
                },
                {
                    icon: 'copy',
                    title: opts.isInline ? 'Duplicate inline pill' : 'Duplicate style',
                    onClick: () => {
                        void (async () => {
                            opts.ensureItems().push({ ...style, name: `${style.name}-copy` });
                            await this.plugin.saveSettings();
                            this.plugin.refreshStyleCommands?.();
                            new Notice(`Duplicated "${style.name}".`);
                            this.host.refresh();
                        })();
                    }
                },
                {
                    icon: 'file-text',
                    title: opts.isInline ? 'Copy inline pill Markdown' : 'Copy callout Markdown',
                    onClick: () => {
                        const md = serializeSingleCalloutMarkdown(
                            draftFromStyle(style, {
                                type: style.name,
                                title: displayTitle || (opts.isInline ? 'Label' : style.name),
                                content: 'Callout content goes here...'
                            }),
                            this.plugin.settings,
                            { inline: opts.isInline }
                        );
                        this.copyToClipboard(md, `"${style.name}" Markdown`);
                    }
                },
                {
                    icon: 'braces',
                    title: 'Copy JSON',
                    onClick: () => this.copyToClipboard(JSON.stringify(style, null, 2), `"${style.name}" JSON`)
                }
            ];

            if (starterDefault) {
                actions.push({
                    icon: 'generative-reset-preferences',
                    title: 'Reset to default',
                    animated: true,
                    onClick: () => {
                        void (async () => {
                            opts.ensureItems()[actualIndex] = { ...starterDefault };
                            await this.plugin.saveSettings();
                            this.plugin.refreshStyleCommands?.();
                            new Notice(`Reset "${style.name}" to default.`);
                            this.host.refresh();
                        })();
                    }
                });
            }

            actions.push({
                icon: 'line-md-trash',
                title: opts.isInline ? 'Delete inline pill' : 'Delete style',
                animated: true,
                danger: true,
                onClick: () => {
                    void (async () => {
                        opts.ensureItems().splice(actualIndex, 1);
                        await this.plugin.saveSettings();
                        this.plugin.refreshStyleCommands?.();
                        new Notice(`Deleted "${style.name}".`);
                        this.host.refresh();
                    })();
                }
            });

            this.createCardActionBar(metaBar, actions);
        });
    }

    private renderLayoutPresets(container: HTMLElement): void {
        const topBar = container.createDiv({ cls: 'sc-settings-topbar' });
        topBar.createSpan({
            text: 'Saved dashboard grid templates with per-box colors and styles.',
            cls: 'sc-section-desc'
        });
        const rightBtns = topBar.createDiv({ cls: 'sc-settings-actions' });
        const newBtn = new ButtonComponent(rightBtns)
            .setButtonText('+ New Layout Preset')
            .setCta()
            .onClick(() => this.host.openLayoutPresetModal());
        newBtn.buttonEl.addClass('sc-settings-cta-btn');

        const customLayouts = this.plugin.settings.customLayouts || [];
        if (customLayouts.length === 0) {
            this.createEmptyStateCard(container, {
                icon: 'layout-grid',
                title: 'No Multi-Callout Presets Saved',
                desc: 'Design reusable dashboard grids with custom box colors, icons, and layouts.',
                ctaLabel: 'Create Layout Preset',
                onCta: () => this.host.openLayoutPresetModal()
            });
            return;
        }

        const starterLayoutsByName = new Map(buildStarterCustomLayouts().map(s => [s.name.toLowerCase(), s]));
        const savedGrid = container.createDiv({ cls: 'sc-cards-grid' });

        customLayouts.forEach((layout: CustomLayout, idx: number) => {
            const card = savedGrid.createDiv({ cls: 'sc-card-item sc-card-preview-first' });
            const stage = card.createDiv({ cls: 'sc-card-stage is-layout' });

            const miniGrid = stage.createDiv({ cls: 'sc-layout-mini-grid' });
            miniGrid.setCssProps({
                '--sc-mini-cols': String(layout.cols),
                '--sc-mini-rows': String(layout.rows),
                '--sc-mini-areas': layout.gridAreas
            });

            const uniqueIds = Array.from(new Set(
                (layout.gridAreas.match(/"([^"]+)"/g) || [])
                    .flatMap(row => row.replace(/"/g, '').trim().split(/\s+/))
                    .filter(Boolean)
            ));
            const boxesById = new Map((layout.boxes || []).map(b => [b.id, b]));
            uniqueIds.forEach((areaId, boxIdx) => {
                const box = boxesById.get(areaId) ?? layout.boxes?.[boxIdx];
                const miniBox = miniGrid.createDiv({
                    cls: 'sc-layout-mini-box',
                    text: box?.title || box?.type || areaId
                });
                const grad = box?.gradient
                    ? resolveGradientCss(box.gradient, this.plugin.settings.standardColors, this.plugin.settings.customColors)
                    : null;
                miniBox.setCssProps({
                    '--sc-mini-area': areaId,
                    '--sc-mini-bg': grad || (box?.bgColor ? `color-mix(in srgb, ${box.bgColor} 18%, transparent)` : 'var(--background-secondary)'),
                    '--sc-mini-border': box?.neon || box?.borderColor || 'var(--background-modifier-border)',
                    '--sc-mini-title': box?.titleColor || 'var(--text-normal)'
                });
            });

            const metaBar = card.createDiv({ cls: 'sc-card-meta-bar' });
            const info = metaBar.createDiv({ cls: 'sc-card-meta-info' });
            const nameRow = info.createDiv({ cls: 'sc-card-name-row' });
            nameRow.createSpan({ cls: 'sc-card-name-sm', text: layout.name });
            nameRow.createSpan({ cls: 'sc-card-badge-sm', text: `${layout.cols}×${layout.rows}` });
            info.createEl('code', { cls: 'sc-card-syntax-sm', text: `> [!multi-callout] (${layout.name})` });

            const starterDefault = starterLayoutsByName.get(layout.name.toLowerCase());
            const layoutActions: BentoActionButtonSpec[] = [
                {
                    icon: 'line-md-edit',
                    title: 'Edit layout',
                    animated: true,
                    onClick: () => this.host.openLayoutPresetModal(layout)
                },
                {
                    icon: 'file-text',
                    title: 'Copy layout Markdown',
                    onClick: () => this.copyToClipboard(buildLayoutMarkdown(layout), `"${layout.name}" Markdown`)
                },
                {
                    icon: 'braces',
                    title: 'Copy JSON',
                    onClick: () => this.copyToClipboard(JSON.stringify(layout, null, 2), `"${layout.name}" JSON`)
                }
            ];
            if (starterDefault) {
                layoutActions.push({
                    icon: 'generative-reset-preferences',
                    title: 'Reset to default',
                    animated: true,
                    onClick: () => {
                        void (async () => {
                            this.plugin.settings.customLayouts[idx] = {
                                ...starterDefault,
                                boxes: starterDefault.boxes ? starterDefault.boxes.map(b => ({ ...b })) : undefined
                            };
                            await this.plugin.saveSettings();
                            this.plugin.refreshStyleCommands?.();
                            new Notice(`Reset layout "${layout.name}" to default.`);
                            this.host.refresh();
                        })();
                    }
                });
            }
            layoutActions.push({
                icon: 'line-md-trash',
                title: 'Delete layout',
                animated: true,
                danger: true,
                onClick: () => {
                    void (async () => {
                        this.plugin.settings.customLayouts.splice(idx, 1);
                        await this.plugin.saveSettings();
                        this.plugin.refreshStyleCommands?.();
                        new Notice(`Deleted layout "${layout.name}".`);
                        this.host.refresh();
                    })();
                }
            });
            this.createCardActionBar(metaBar, layoutActions);
        });
    }

    private renderColorsBento(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-settings-stack' });

        const stdCard = this.createBentoSection(stack, {
            title: 'Built-in Color Keywords',
            icon: 'palette',
            desc: 'Hex values used when writing color names like bg:red or border:blue.'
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

        colorPicker.oninput = () => { newHexInput.value = colorPicker.value; };
        newHexInput.oninput = () => {
            const val = newHexInput.value.trim();
            if (isValidHex(val)) colorPicker.value = normalizeHex(val);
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
                    const existing = this.plugin.settings.customColors.find(
                        c => c.name.toLowerCase() === name
                    );
                    if (existing) {
                        existing.hex = hex;
                        new Notice(`Updated custom color "${name}"!`);
                    } else {
                        this.plugin.settings.customColors.push({ name, hex });
                        new Notice(`Added custom color "${name}"!`);
                    }
                    await this.plugin.saveSettings();
                    newNameInput.value = '';
                    newHexInput.value = '#6366f1';
                    colorPicker.value = '#6366f1';
                    this.host.refresh();
                })();
            });

        const customColors = this.plugin.settings.customColors || [];
        if (customColors.length === 0) {
            customCard.createDiv({ text: 'No custom named colors added yet.', cls: 'sc-settings-inline-note' });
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
                    this.host.refresh();
                })();
            };
        });
    }
}

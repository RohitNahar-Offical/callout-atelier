import { App, ButtonComponent, setIcon } from 'obsidian';
import { SpecialCalloutsSettings } from '../types';
import { renderUiIcon } from '../ui/iconUtils';

export interface PluginWithSettings {
    settings: SpecialCalloutsSettings;
    saveSettings(): Promise<void>;
    refreshStyleCommands?: () => void;
}

export type SettingsTabId = 'presets' | 'general' | 'guide';
export type PresetsSubTabId = 'single' | 'multi' | 'inline' | 'colors' | 'standard';

export interface SettingsHostCallbacks {
    refresh(): void;
    openStyleEditor(existingStyle?: SpecialCalloutsSettings['customStyles'][number], editIndex?: number, isInlinePreset?: boolean): void;
    openStandardStyleEditor(styleName: string): void;
    openLayoutPresetModal(layoutToEdit?: SpecialCalloutsSettings['customLayouts'][number]): void;
}

export interface BentoActionButtonSpec {
    icon: string;
    title: string;
    animated?: boolean;
    danger?: boolean;
    onClick: () => void;
}

/**
 * Abstract base class providing shared OOP & DRY Bento UI primitives
 * for all SettingsTab section controllers.
 */
export abstract class BaseSettingsSection {
    protected readonly app: App;
    protected readonly plugin: PluginWithSettings;
    protected readonly host: SettingsHostCallbacks;

    constructor(app: App, plugin: PluginWithSettings, host: SettingsHostCallbacks) {
        this.app = app;
        this.plugin = plugin;
        this.host = host;
    }

    abstract render(container: HTMLElement): void;

    protected createPillNav<T extends string>(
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
            const ic = btn.createSpan({ cls: 'sc-nav-ic' });
            renderUiIcon(ic, item.icon);
            btn.createSpan({ text: item.label });
            btn.onclick = () => onSelect(item.id);
        }
    }

    protected createBentoSection(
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

    protected createBentoGrid(parent: HTMLElement, columns: 2 | 3 = 2): HTMLElement {
        return parent.createDiv({
            cls: columns === 3 ? 'sc-settings-bento-grid is-cols-3' : 'sc-settings-bento-grid'
        });
    }

    protected createSearchTopBar(
        parent: HTMLElement,
        opts: {
            placeholder: string;
            initialQuery: string;
            ctaLabel: string;
            secondaryLabel?: string;
            onSearch: (query: string) => void;
            onCta: () => void;
            onSecondary?: () => void;
        }
    ): void {
        const topBar = parent.createDiv({ cls: 'sc-settings-topbar' });
        const searchInput = topBar.createEl('input', {
            type: 'search',
            placeholder: opts.placeholder,
            value: opts.initialQuery,
            cls: 'sc-settings-search'
        });
        searchInput.oninput = (e) => opts.onSearch((e.target as HTMLInputElement).value.toLowerCase());

        const rightBtns = topBar.createDiv({ cls: 'sc-settings-actions' });
        const ctaBtn = new ButtonComponent(rightBtns)
            .setButtonText(opts.ctaLabel)
            .setCta()
            .onClick(opts.onCta);
        ctaBtn.buttonEl.addClass('sc-settings-cta-btn');

        if (opts.secondaryLabel && opts.onSecondary) {
            new ButtonComponent(rightBtns)
                .setButtonText(opts.secondaryLabel)
                .onClick(opts.onSecondary);
        }
    }

    protected createEmptyStateCard(
        parent: HTMLElement,
        opts: { icon: string; title: string; desc: string; ctaLabel: string; onCta: () => void }
    ): void {
        const emptyCard = parent.createDiv({ cls: 'sc-settings-empty' });
        const emptyIcon = emptyCard.createDiv({ cls: 'sc-settings-empty-icon' });
        setIcon(emptyIcon, opts.icon);
        emptyCard.createDiv({ text: opts.title, cls: 'sc-settings-empty-title' });
        emptyCard.createEl('p', { text: opts.desc, cls: 'sc-section-desc' });
        new ButtonComponent(emptyCard)
            .setButtonText(opts.ctaLabel)
            .setCta()
            .onClick(opts.onCta);
    }

    protected createCardActionBar(parent: HTMLElement, actions: ReadonlyArray<BentoActionButtonSpec>): void {
        const bar = parent.createDiv({ cls: 'sc-card-actions' });
        for (const action of actions) {
            const btn = bar.createEl('button', {
                type: 'button',
                cls: `sc-action-btn${action.danger ? ' is-danger' : ''}`,
                title: action.title
            });
            if (action.animated) {
                renderUiIcon(btn, action.icon);
            } else {
                setIcon(btn, action.icon);
            }
            btn.onclick = action.onClick;
        }
    }
}

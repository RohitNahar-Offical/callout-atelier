import { App, Editor, FuzzyMatch, FuzzySuggestModal } from 'obsidian';
import {
    QuickCalloutItem,
    applyQuickCalloutSelection,
    buildQuickCalloutItems
} from '../services/editorActions';
import type { SpecialCalloutsSettings } from '../types';
import { renderNormalizedIcon } from '../ui/iconUtils';

/**
 * Fuzzy Quick Switcher modal for inserting or applying standard callouts,
 * custom presets, inline pills, and multi-callout layouts across all editor contexts.
 */
export class QuickCalloutModal extends FuzzySuggestModal<QuickCalloutItem> {
    private editor: Editor;
    private items: QuickCalloutItem[];

    constructor(app: App, settings: SpecialCalloutsSettings, editor: Editor) {
        super(app);
        this.editor = editor;
        this.items = buildQuickCalloutItems(settings);
        this.setPlaceholder('Type to search callouts, presets, inline pills, or layouts...');
    }

    getItems(): QuickCalloutItem[] {
        return this.items;
    }

    getItemText(item: QuickCalloutItem): string {
        return item.label;
    }

    renderSuggestion(match: FuzzyMatch<QuickCalloutItem>, el: HTMLElement): void {
        const { item } = match;
        el.addClass('sc-quick-switcher-row');

        const iconWrap = el.createSpan({ cls: 'sc-quick-switcher-icon' });
        iconWrap.setCssProps({ '--sc-quick-color': item.color });
        renderNormalizedIcon(iconWrap, item.icon);

        const infoEl = el.createDiv({ cls: 'sc-quick-switcher-info' });
        infoEl.createDiv({ cls: 'sc-quick-switcher-name', text: item.label });
        infoEl.createDiv({ cls: 'sc-quick-switcher-sub', text: item.subtext });

        const badgeKindClass =
            item.kind === 'standard'
                ? 'is-standard'
                : item.kind === 'customStyle'
                    ? 'is-preset'
                    : item.kind === 'inlinePreset'
                        ? 'is-inline'
                        : 'is-layout';

        el.createSpan({
            cls: `sc-quick-switcher-badge ${badgeKindClass}`,
            text: item.badge
        });
    }

    onChooseItem(item: QuickCalloutItem, _evt: MouseEvent | KeyboardEvent): void {
        applyQuickCalloutSelection(this.editor, item);
    }
}

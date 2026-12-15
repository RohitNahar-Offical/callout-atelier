/**
 * Special Callouts - Icon Picker Modal
 * Windowed grid picker modal for selecting Lucide icons
 */

import { App, Modal, getIconIds } from 'obsidian';
import { VirtualizedIconGrid } from '../ui/VirtualizedIconGrid';
import { renderNormalizedIcon } from '../ui/iconUtils';

let cachedIconIds: string[] | null = null;
let cachedRawIconCount = -1;

export function clearIconPickerCache(): void {
    cachedIconIds = null;
    cachedRawIconCount = -1;
}

function getNormalizedLucideIcons(): string[] {
    const raw = typeof getIconIds === 'function' ? getIconIds() : [];
    if (!cachedIconIds || raw.length !== cachedRawIconCount) {
        cachedRawIconCount = raw.length;
        cachedIconIds = Array.from(
            new Set(raw.map((id) => (id.startsWith('lucide-') ? id.slice(7) : id)).filter((id) => id.length > 0))
        );
    }
    return cachedIconIds;
}

export class IconPickerModal extends Modal {
    onChoose: (icon: string) => void;
    currentIconId: string;
    private searchTimeout: number | null = null;
    private virtualGrid: VirtualizedIconGrid<string> | null = null;

    constructor(app: App, onChoose: (icon: string) => void, currentIconId = '') {
        super(app);
        this.onChoose = onChoose;
        this.currentIconId = currentIconId.replace(/^lucide-/, '');
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-icon-picker-modal-container');
        contentEl.addClass('sc-icon-picker-modal');

        // Header
        const header = contentEl.createDiv({ cls: 'sc-icon-picker-header' });
        header.createDiv({ cls: 'sc-icon-picker-title', text: 'Choose an icon' });
        const countBadge = header.createSpan({ cls: 'sc-icon-picker-count' });

        const body = contentEl.createDiv({ cls: 'sc-icon-picker-body' });

        // Search Row
        const searchWrap = body.createDiv({ cls: 'sc-icon-picker-search-wrap' });
        const searchIconEl = searchWrap.createDiv({ cls: 'sc-icon-picker-search-icon' });
        renderNormalizedIcon(searchIconEl, 'search');

        const searchInput = searchWrap.createEl('input', {
            type: 'text',
            cls: 'sc-icon-picker-search-input',
            attr: {
                placeholder: 'Search icons... (e.g. star, pencil, flame)'
            }
        });

        // Grid Container
        const gridEl = body.createDiv({ cls: 'sc-icon-picker-grid' });

        // Footer preview bar
        const footer = body.createDiv({ cls: 'sc-icon-picker-footer' });
        const previewText = footer.createSpan({
            cls: 'sc-icon-picker-preview-name',
            text: this.currentIconId ? `Selected: ${this.currentIconId}` : 'Hover or click any icon to select'
        });

        const allIcons = getNormalizedLucideIcons();
        const lowerNames = new Map(allIcons.map((id) => [id, id.toLowerCase()]));

        const virtualGrid = new VirtualizedIconGrid<string>({
            container: gridEl,
            itemSize: 48,
            gap: 6,
            renderItem: (id, cell) => {
                const isSelected = this.currentIconId === id;
                cell.addClass('sc-icon-grid-cell');
                if (isSelected) {
                    cell.addClass('is-selected');
                }
                renderNormalizedIcon(cell, id);
                cell.title = id;
                cell.onclick = () => {
                    this.onChoose(id);
                    this.close();
                };
                cell.onmouseenter = () => {
                    previewText.setText(id);
                };
                cell.onmouseleave = () => {
                    previewText.setText(
                        this.currentIconId ? `Selected: ${this.currentIconId}` : 'Hover or click any icon to select'
                    );
                };
            }
        });
        this.virtualGrid = virtualGrid;

        let currentFiltered = allIcons;
        const renderIcons = (query: string) => {
            const q = query.trim().toLowerCase();
            currentFiltered = q ? allIcons.filter((id) => lowerNames.get(id)?.includes(q)) : allIcons;
            countBadge.setText(`${currentFiltered.length} icons`);
            virtualGrid.setItems(currentFiltered, 'No matching icons found');
        };

        renderIcons('');

        searchInput.oninput = () => {
            if (this.searchTimeout !== null) {
                window.clearTimeout(this.searchTimeout);
            }
            this.searchTimeout = window.setTimeout(() => {
                renderIcons(searchInput.value);
            }, 120);
        };

        searchInput.onkeydown = (e: KeyboardEvent) => {
            if (e.key === 'Enter' && currentFiltered.length > 0) {
                e.preventDefault();
                this.onChoose(currentFiltered[0]);
                this.close();
            }
        };

        const focusTimer = window.setTimeout(() => searchInput.focus(), 50);
        this.searchTimeout = focusTimer;
    }

    onClose(): void {
        if (this.searchTimeout !== null) {
            window.clearTimeout(this.searchTimeout);
            this.searchTimeout = null;
        }
        this.virtualGrid?.destroy();
        this.virtualGrid = null;
        this.contentEl.empty();
    }
}

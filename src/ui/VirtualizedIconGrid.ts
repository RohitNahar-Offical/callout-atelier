export interface VirtualGridWindow {
    columns: number;
    startIndex: number;
    endIndex: number;
    totalHeight: number;
}

export function calculateVirtualGridWindow(
    itemCount: number,
    scrollTop: number,
    viewportHeight: number,
    contentWidth: number,
    itemSize: number,
    gap: number,
    overscanRows: number
): VirtualGridWindow {
    const count = Math.max(0, itemCount);
    const size = Math.max(1, itemSize);
    const safeGap = Math.max(0, gap);
    const stride = size + safeGap;
    const columns = Math.max(1, Math.floor((Math.max(0, contentWidth) + safeGap) / stride));
    const rowCount = Math.ceil(count / columns);
    const totalHeight = rowCount > 0 ? rowCount * size + (rowCount - 1) * safeGap : 0;

    if (count === 0) {
        return { columns, startIndex: 0, endIndex: 0, totalHeight: 0 };
    }

    const safeScrollTop = Math.max(0, scrollTop);
    const safeViewportHeight = Math.max(size, viewportHeight);
    const safeOverscan = Math.max(0, overscanRows);
    const startRow = Math.max(0, Math.floor(safeScrollTop / stride) - safeOverscan);
    const endRow = Math.min(
        rowCount,
        Math.ceil((safeScrollTop + safeViewportHeight) / stride) + safeOverscan
    );

    return {
        columns,
        startIndex: Math.min(count, startRow * columns),
        endIndex: Math.min(count, endRow * columns),
        totalHeight
    };
}

export interface VirtualizedIconGridOptions<T> {
    container: HTMLElement;
    itemSize: number;
    gap: number;
    overscanRows?: number;
    renderItem: (item: T, cell: HTMLElement) => void;
}

/**
 * Windowed icon grid that only attaches visible rows (+ overscan) to the DOM.
 */
export class VirtualizedIconGrid<T> {
    private readonly container: HTMLElement;
    private readonly itemSize: number;
    private readonly gap: number;
    private readonly overscanRows: number;
    private readonly renderItem: (item: T, cell: HTMLElement) => void;
    private readonly viewportEl: HTMLElement;
    private readonly renderedCells = new Map<number, HTMLElement>();

    private items: T[] = [];
    private columns = 1;
    private frame: number | null = null;
    private emptyEl: HTMLElement | null = null;
    private destroyed = false;
    private resizeObserver: ResizeObserver | null = null;
    private cachedContentWidth: number | null = null;
    private cachedClientHeight: number | null = null;

    constructor(options: VirtualizedIconGridOptions<T>) {
        this.container = options.container;
        this.itemSize = Math.max(1, options.itemSize);
        this.gap = Math.max(0, options.gap);
        this.overscanRows = Math.max(0, options.overscanRows ?? 2);
        this.renderItem = options.renderItem;

        this.container.empty();
        this.container.addClass('sc-vgrid-container');
        this.viewportEl = this.container.createDiv({ cls: 'sc-vgrid-viewport' });

        this.container.addEventListener('scroll', this.handleScroll, { passive: true });

        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => {
                this.cachedContentWidth = null;
                this.cachedClientHeight = null;
                this.scheduleRender();
            });
            this.resizeObserver.observe(this.container);
        }
    }

    public setItems(items: T[], emptyMessage = '', resetScroll = true): void {
        if (this.destroyed) return;
        this.items = items;
        this.clearRenderedCells();

        if (resetScroll) {
            this.container.scrollTop = 0;
        }

        if (items.length === 0) {
            this.viewportEl.setCssProps({ '--sc-vgrid-height': '0px' });
            this.showEmpty(emptyMessage);
            return;
        }

        this.hideEmpty();
        this.renderNow();
    }

    public destroy(): void {
        if (this.destroyed) return;
        this.destroyed = true;
        if (this.frame !== null) {
            window.cancelAnimationFrame(this.frame);
            this.frame = null;
        }
        this.container.removeEventListener('scroll', this.handleScroll);
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.clearRenderedCells();
        this.hideEmpty();
    }

    private readonly handleScroll = (): void => {
        this.scheduleRender();
    };

    private scheduleRender(): void {
        if (this.destroyed || this.frame !== null) return;
        this.frame = window.requestAnimationFrame(() => {
            this.frame = null;
            this.renderNow();
        });
    }

    private renderNow(): void {
        if (this.destroyed || this.items.length === 0) return;

        if (this.cachedContentWidth === null) {
            const style = getComputedStyle(this.container);
            const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
            this.cachedContentWidth = Math.max(this.itemSize, this.container.clientWidth - padX);
        }
        if (this.cachedClientHeight === null) {
            this.cachedClientHeight = Math.max(this.itemSize, this.container.clientHeight || 340);
        }

        const win = calculateVirtualGridWindow(
            this.items.length,
            this.container.scrollTop,
            this.cachedClientHeight,
            this.cachedContentWidth,
            this.itemSize,
            this.gap,
            this.overscanRows
        );

        this.columns = win.columns;
        this.viewportEl.setCssProps({ '--sc-vgrid-height': `${win.totalHeight}px` });

        // Remove cells outside current window
        for (const [idx, cell] of this.renderedCells.entries()) {
            if (idx < win.startIndex || idx >= win.endIndex) {
                cell.remove();
                this.renderedCells.delete(idx);
            }
        }

        // Center grid horizontally inside available width
        const totalGridWidth = this.columns * this.itemSize + (this.columns - 1) * this.gap;
        const offsetX = Math.max(0, Math.floor((this.cachedContentWidth - totalGridWidth) / 2));
        const stride = this.itemSize + this.gap;

        for (let i = win.startIndex; i < win.endIndex; i++) {
            const col = i % this.columns;
            const row = Math.floor(i / this.columns);
            const x = offsetX + col * stride;
            const y = row * stride;

            let cell = this.renderedCells.get(i);
            if (!cell) {
                cell = this.viewportEl.createDiv({ cls: 'sc-vgrid-cell' });
                this.renderItem(this.items[i], cell);
                this.renderedCells.set(i, cell);
            }
            cell.setCssProps({
                '--sc-cell-size': `${this.itemSize}px`,
                '--sc-cell-x': `${x}px`,
                '--sc-cell-y': `${y}px`
            });
        }
    }

    private clearRenderedCells(): void {
        for (const cell of this.renderedCells.values()) {
            cell.remove();
        }
        this.renderedCells.clear();
    }

    private showEmpty(message: string): void {
        if (!this.emptyEl) {
            this.emptyEl = this.container.createDiv({ cls: 'sc-vgrid-empty' });
        }
        this.emptyEl.setText(message || 'No icons found');
    }

    private hideEmpty(): void {
        if (this.emptyEl) {
            this.emptyEl.remove();
            this.emptyEl = null;
        }
    }
}

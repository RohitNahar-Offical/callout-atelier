/**
 * Special Callouts - Callout Processor
 * High-performance batched DOM styling and observer lifecycle engine
 */

import { CalloutConfig, CustomLayout, GridConfig, SpecialCalloutsSettings } from './types';
import { ThemeSurface } from './core/ColorEngine';
import { findCustomLayout, getAllCustomLayoutNames } from './core/layoutLookup';
import { StyleTokenEngine } from './core/StyleTokenEngine';
import { extractMetadata, parseGridLayout } from './parser';
import { applyListColumns, applyResolvedCalloutStyle } from './rendering/calloutDomApplier';
import { AnimatedIconController } from './services/AnimatedIconController';
import { debounce } from './utils';

const LIST_SELECTOR = 'ul, ol, .dataview.list-view-ul, .dataview-result-list-ul';
const MUTATION_TARGET_SELECTOR = 'ul,ol,.dataview,.cm-embed-block,.markdown-rendered';

function hasConfigStyling(config: CalloutConfig): boolean {
    return Boolean(
        config.bg ||
        config.gradient ||
        config.text ||
        config.textBorder ||
        config.link ||
        config.linkBorder ||
        config.titleColor ||
        config.iconColor ||
        config.titleBorder ||
        config.border ||
        config.borderWidth ||
        config.borderStyle ||
        config.neon ||
        config.radius ||
        config.font ||
        config.fontSize !== null ||
        (config.col !== null && config.col > 1) ||
        config.customLayout ||
        config.compact ||
        config.dense ||
        config.noIcon ||
        config.center ||
        config.titleCenter ||
        config.icon ||
        config.span !== null
    );
}

/**
 * CalloutProcessor handles all block callout styling, grid layouts, and list column reflow.
 */
export class CalloutProcessor {
    private settings: SpecialCalloutsSettings;
    private readonly tokenEngine: StyleTokenEngine;
    private observers: WeakMap<HTMLElement, MutationObserver> = new WeakMap();
    private activeObservers: Set<MutationObserver> = new Set();
    private activeTimeouts: WeakMap<HTMLElement, number[]> = new WeakMap();
    private processedElements: WeakMap<HTMLElement, string> = new WeakMap();
    private debouncedColumnApply: (container: HTMLElement, colCount: number) => void;

    private customLayoutNames: string[] = [];
    private themeSurface?: ThemeSurface;
    private allPendingTimeouts: Set<number> = new Set();
    private readonly iconController: AnimatedIconController;

    constructor(settings: SpecialCalloutsSettings) {
        this.settings = settings;
        this.tokenEngine = new StyleTokenEngine(settings);
        this.recomputeIndices();
        this.iconController = new AnimatedIconController(
            settings,
            this.activeObservers,
            this.allPendingTimeouts,
            (iconEl) => {
                const callout = iconEl.closest<HTMLElement>('.callout');
                if (callout) this.processedElements.delete(callout);
            }
        );
        this.debouncedColumnApply = debounce((container: HTMLElement, colCount: number) => {
            this.applyColumnsToContainer(container, colCount);
        }, 50);
    }

    private recomputeIndices(): void {
        this.customLayoutNames = getAllCustomLayoutNames(this.settings);
    }

    /**
     * Updates the settings reference and clears element cache
     */
    updateSettings(settings: SpecialCalloutsSettings): void {
        this.settings = settings;
        this.tokenEngine.updateSettings(settings);
        this.iconController.updateSettings(settings);
        this.recomputeIndices();
        this.processedElements = new WeakMap();
    }

    setThemeSurface(surface: ThemeSurface): void {
        this.themeSurface = surface;
        this.processedElements = new WeakMap();
    }

    /**
     * Processes all existing callout elements inside a container (used on startup/layout ready).
     */
    reprocessContainer(root: HTMLElement | null | undefined): void {
        if (!root) return;
        const callouts = root.querySelectorAll<HTMLElement>('.callout');
        for (let i = 0; i < callouts.length; i++) {
            const el = callouts[i];
            if (el.isConnected) {
                this.processCallout(el);
            }
        }
    }

    /**
     * Main entry point for processing a callout element with fast paths and full stale-state reset.
     */
    processCallout(calloutEl: HTMLElement): void {
        try {
            const calloutType = calloutEl.getAttribute('data-callout');

            if (calloutType === 'multi-callout') {
                const multiTitleEl = calloutEl.querySelector<HTMLElement>(':scope > .callout-title');
                if (multiTitleEl) multiTitleEl.addClass('sc-hidden');
            }

            const titleEl = calloutEl.querySelector<HTMLElement>(':scope > .callout-title')
                || calloutEl.querySelector<HTMLElement>('.callout-title');
            if (!titleEl) return;

            let innerTitleEl = titleEl.querySelector<HTMLElement>(':scope > .callout-title-inner')
                || titleEl.querySelector<HTMLElement>('.callout-title-inner');
            if (!innerTitleEl) {
                const createdTitleEl = titleEl.createSpan({ cls: 'callout-title-inner' });
                innerTitleEl = createdTitleEl;
                const nodesToMove: Node[] = [];
                for (let i = 0; i < titleEl.childNodes.length; i++) {
                    const child = titleEl.childNodes[i];
                    if (
                        child !== createdTitleEl &&
                        !(
                            child.nodeType === Node.ELEMENT_NODE &&
                            ((child as Element).classList.contains('callout-icon') ||
                                (child as Element).classList.contains('callout-fold'))
                        )
                    ) {
                        nodesToMove.push(child);
                    }
                }
                nodesToMove.forEach(node => createdTitleEl.appendChild(node));
            }

            const fullText = innerTitleEl.textContent || '';
            const pipeMetadata = calloutEl.getAttribute('data-callout-metadata') || '';
            const storedMeta = calloutEl.getAttribute('data-sc-meta') || '';
            const layoutBoxRef = calloutEl.getAttribute('data-sc-layout-box') || '';
            const cacheKey = `${calloutType}_${pipeMetadata}_${fullText}_${storedMeta}_${layoutBoxRef}`;

            // Skip if already processed with identical content
            if (this.processedElements.get(calloutEl) === cacheKey) return;
            this.processedElements.set(calloutEl, cacheKey);

            // Extract parenthesized metadata from title text (if present)
            let currentExtractedMeta = '';
            if (fullText.includes('(')) {
                const extracted = extractMetadata(fullText, this.customLayoutNames);
                currentExtractedMeta = extracted?.content?.trim() || '';

                if (extracted && innerTitleEl.textContent !== extracted.title) {
                    const stripTarget = `(${extracted.content})`;
                    const stripTextFromNode = (root: Node): boolean => {
                        if (root.nodeType === Node.TEXT_NODE && root.nodeValue) {
                            if (root.nodeValue.includes(stripTarget)) {
                                root.nodeValue = root.nodeValue.replace(stripTarget, '').trim();
                                return true;
                            }
                        }
                        for (let i = 0; i < root.childNodes.length; i++) {
                            if (stripTextFromNode(root.childNodes[i])) return true;
                        }
                        return false;
                    };

                    const updated = stripTextFromNode(innerTitleEl);
                    if (!updated && innerTitleEl.textContent) {
                        innerTitleEl.textContent = extracted.title;
                    }
                }
            }

            if (currentExtractedMeta) {
                calloutEl.setAttribute('data-sc-meta', currentExtractedMeta);
            } else if (storedMeta) {
                currentExtractedMeta = storedMeta;
            }

            let combinedMetadata = '';
            if (pipeMetadata.trim() && currentExtractedMeta) {
                combinedMetadata = `${pipeMetadata.trim()}, ${currentExtractedMeta}`;
            } else if (pipeMetadata.trim()) {
                combinedMetadata = pipeMetadata.trim();
            } else if (currentExtractedMeta) {
                combinedMetadata = currentExtractedMeta;
            }

            const { config, layoutParam } = this.tokenEngine.resolveCalloutConfig(
                calloutType,
                combinedMetadata,
                { pipeMetadata, layoutBoxRef }
            );

            // Never early-return before resetting if calloutEl previously carried Callout Atelier styling
            const parentEmbed = calloutEl.parentElement;
            if (parentEmbed && parentEmbed.classList?.contains('cm-callout')) {
                if (calloutType === 'multi-callout') {
                    parentEmbed.classList.add('sc-multi-callout-embed');
                } else {
                    parentEmbed.classList.remove('sc-multi-callout-embed');
                }
            }

            if (!combinedMetadata && !layoutParam && !calloutEl.hasAttribute('data-sc-styled') && !hasConfigStyling(config)) {
                return;
            }

            if (!layoutParam) {
                this.clearGridWrapper(calloutEl);
            }

            if (config.col === null || config.col <= 1) {
                this.clearPendingTimers(calloutEl);
                if (!config.customLayout) {
                    this.disconnectObserver(calloutEl);
                }
            }

            applyResolvedCalloutStyle(calloutEl, config, {
                standardColors: this.settings.standardColors,
                customColors: this.settings.customColors,
                applyIcon: (iconEl, iconName) => this.forceApplyIcon(iconEl, iconName),
                releaseIcon: (iconEl) => this.iconController.releaseIconObserver(iconEl),
                clearMetaAttr: !currentExtractedMeta,
                autoAdaptPolarity: this.settings.autoAdaptPolarity,
                contrastTarget: this.settings.contrastTarget,
                themeSurface: this.themeSurface
            });

            if (layoutParam) {
                const gridConfig = parseGridLayout(layoutParam);
                if (gridConfig && gridConfig.columns > 0) {
                    this.applyGridLayout(calloutEl, gridConfig, config);
                    calloutEl.setAttribute('data-sc-styled', 'true');
                }
            }

            if (config.col !== null && config.col > 1) {
                this.applyColumnsToContainer(calloutEl, config.col);
                this.setupObserver(calloutEl, config.col);
                this.scheduleColumnRetry(calloutEl, config.col);
            }

            if (config.customLayout) {
                const layout = findCustomLayout(config.customLayout, this.settings);
                if (layout) {
                    this.applyCustomLayoutAreas(calloutEl, layout);
                    calloutEl.setAttribute('data-sc-styled', 'true');
                }
            } else if (calloutType === 'multi-callout') {
                this.clearCustomLayoutAreas(calloutEl);
            }
        } catch (error) {
            console.error('Special Callouts: Error processing callout', error);
        }
    }

    private clearGridWrapper(calloutEl: HTMLElement): void {
        const wrapper = this.getDirectWrapper(calloutEl);
        if (wrapper.classList.contains('sc-grid-item-wrapper')) {
            wrapper.removeClass('sc-grid-item-wrapper');
            wrapper.setCssProps({
                '--sc-grid-col-start': '',
                '--sc-grid-col-span': '',
                '--sc-grid-row-start': '',
                '--sc-grid-row-span': ''
            });
            if (wrapper !== calloutEl) {
                calloutEl.setCssProps({ '--sc-callout-width': '' });
            }
            calloutEl.removeClass('sc-area-inner');
        }
    }

    private clearPendingTimers(calloutEl: HTMLElement): void {
        const existingTimers = this.activeTimeouts.get(calloutEl);
        if (existingTimers) {
            existingTimers.forEach(id => {
                window.clearTimeout(id);
                this.allPendingTimeouts.delete(id);
            });
            this.activeTimeouts.delete(calloutEl);
        }
    }

    private disconnectObserver(calloutEl: HTMLElement): void {
        const prev = this.observers.get(calloutEl);
        if (prev) {
            prev.disconnect();
            this.activeObservers.delete(prev);
            this.observers.delete(calloutEl);
        }
    }

    /**
     * Gets the direct wrapper of the callout under .callout-content
     */
    private getDirectWrapper(calloutEl: HTMLElement): HTMLElement {
        const parentContent = calloutEl.closest<HTMLElement>('.callout-content');
        if (!parentContent || !parentContent.contains(calloutEl) || parentContent === calloutEl) {
            return calloutEl;
        }

        let current: HTMLElement = calloutEl;
        while (current.parentElement && current.parentElement !== parentContent) {
            current = current.parentElement;
        }

        return current;
    }

    /**
     * Neutralizes blockquote wrapper styles
     */
    private neutralizeWrapper(wrapper: HTMLElement): void {
        if (wrapper.tagName === 'BLOCKQUOTE') {
            wrapper.addClass('sc-wrapper-bq');
        } else if (wrapper.tagName === 'P') {
            wrapper.addClass('sc-wrapper-p');
        }
    }

    /**
     * Applies grid layout to callout
     */
    private applyGridLayout(calloutEl: HTMLElement, gridConfig: GridConfig, config: CalloutConfig): void {
        const wrapper = this.getDirectWrapper(calloutEl);
        this.neutralizeWrapper(wrapper);

        const span = Math.min(config.span ?? gridConfig.colSpan ?? 1, gridConfig.columns);
        const colSpan = span > 0 ? span : (gridConfig.colSpan || 1);
        const rowSpan = gridConfig.rowSpan || 1;

        wrapper.setCssProps({
            '--sc-grid-col-start': gridConfig.position.toString(),
            '--sc-grid-col-span': colSpan.toString(),
            '--sc-grid-row-start': gridConfig.row.toString(),
            '--sc-grid-row-span': rowSpan.toString()
        });
        wrapper.addClass('sc-grid-item-wrapper');

        if (wrapper !== calloutEl) {
            calloutEl.setCssProps({ '--sc-callout-width': '100%' });
            calloutEl.addClass('sc-area-inner');
        }

        calloutEl.setAttribute('data-grid-pos', gridConfig.position.toString());
        calloutEl.setAttribute('data-grid-cols', gridConfig.columns.toString());
        calloutEl.setAttribute('data-grid-row', gridConfig.row.toString());
        if (colSpan > 1) {
            calloutEl.setAttribute('data-grid-span', colSpan.toString());
        }

        // Update outer container grid column count
        const outerMulti = wrapper.closest<HTMLElement>('.callout[data-callout="multi-callout"]');
        if (outerMulti) {
            const content = outerMulti.querySelector<HTMLElement>('.callout-content');
            if (content) {
                content.setCssProps({ '--sc-multi-cols': gridConfig.columns.toString() });
            }
        }
    }

    /**
     * Applies visually built custom layouts from settings using grid-template-areas
     */
    private applyCustomLayoutAreas(calloutEl: HTMLElement, layout: CustomLayout): void {
        const content = calloutEl.querySelector<HTMLElement>('.callout-content');
        if (!content) return;

        calloutEl.setCssProps({
            '--sc-grid-cols': `repeat(${layout.cols}, 1fr)`,
            '--sc-grid-areas': layout.gridAreas
        });
        calloutEl.setAttribute('data-sc-custom-layout', '');

        this.setupCustomLayoutObserver(calloutEl, layout);
        this.applyAreasToChildren(content, layout);
    }

    private setupCustomLayoutObserver(calloutEl: HTMLElement, layout: CustomLayout): void {
        if (typeof MutationObserver === 'undefined') return;
        const contentEl = calloutEl.querySelector('.callout-content');
        if (!contentEl) return;

        this.disconnectObserver(calloutEl);

        const calloutRef = new WeakRef(calloutEl);
        const observer = new MutationObserver(() => {
            const el = calloutRef.deref();
            if (!el || !el.isConnected) {
                observer.disconnect();
                this.activeObservers.delete(observer);
                return;
            }
            const content = el.querySelector<HTMLElement>('.callout-content');
            if (content) {
                this.applyAreasToChildren(content, layout);
            }
        });

        observer.observe(contentEl, { childList: true });
        this.observers.set(calloutEl, observer);
        this.activeObservers.add(observer);
    }

    private clearCustomLayoutAreas(calloutEl: HTMLElement): void {
        const content = calloutEl.querySelector<HTMLElement>('.callout-content');
        if (!content) return;
        const children = content.children;
        for (let i = 0; i < children.length; i++) {
            const el = children[i] as HTMLElement;
            if (el.classList.contains('sc-area-child')) {
                el.removeClass('sc-area-child');
                el.setCssProps({ '--sc-grid-area': '' });
                const innerCallout = el.classList.contains('callout') ? el : el.querySelector<HTMLElement>('.callout');
                if (innerCallout) {
                    if (!el.classList.contains('sc-grid-item-wrapper')) {
                        innerCallout.removeClass('sc-area-inner');
                    }
                    if (innerCallout.hasAttribute('data-sc-layout-box')) {
                        innerCallout.removeAttribute('data-sc-layout-box');
                        this.processedElements.delete(innerCallout);
                        this.processCallout(innerCallout);
                    }
                }
            }
        }
    }

    private applyAreasToChildren(contentEl: HTMLElement, layout?: CustomLayout): void {
        const children = contentEl.children;
        const len = children.length;

        let areaIndex = 1;
        for (let i = 0; i < len; i++) {
            const el = children[i] as HTMLElement;

            if (el.tagName === 'BR' || el.tagName === 'HR') {
                el.addClass('sc-hidden');
                continue;
            }
            if (el.tagName === 'P') {
                const text = el.textContent?.trim() || '';
                if (text === '') {
                    el.addClass('sc-hidden');
                    continue;
                }
            }

            const areaId = `area${areaIndex}`;
            this.neutralizeWrapper(el);
            el.setCssProps({ '--sc-grid-area': areaId });
            el.addClass('sc-area-child');

            const innerCallout = el.classList.contains('callout') ? el : el.querySelector<HTMLElement>('.callout');
            if (innerCallout) {
                innerCallout.addClass('sc-area-inner');
                const nextRef = layout ? `${layout.name}:${areaId}` : '';
                const prevRef = innerCallout.getAttribute('data-sc-layout-box') || '';
                if (nextRef !== prevRef) {
                    if (nextRef) {
                        innerCallout.setAttribute('data-sc-layout-box', nextRef);
                    } else {
                        innerCallout.removeAttribute('data-sc-layout-box');
                    }
                    this.processedElements.delete(innerCallout);
                    this.processCallout(innerCallout);
                }
            }

            areaIndex++;
        }
    }

    /**
     * Applies column layout to list containers using CSS Grid on the next animation frame.
     */
    applyColumnsToContainer(container: HTMLElement, colCount: number | null): void {
        window.requestAnimationFrame(() => {
            if (!container.isConnected) return;
            applyListColumns(container, colCount);
        });
    }

    /**
     * Schedules retry attempts for column layout with timeout lifecycle management
     */
    private scheduleColumnRetry(calloutEl: HTMLElement, colCount: number): void {
        const contentEl = calloutEl.querySelector('.callout-content');
        if (contentEl && contentEl.querySelector(LIST_SELECTOR)) {
            return;
        }

        this.clearPendingTimers(calloutEl);

        const id = window.setTimeout(() => {
            this.allPendingTimeouts.delete(id);
            this.activeTimeouts.delete(calloutEl);
            if (!calloutEl.isConnected) return;

            const cEl = calloutEl.querySelector('.callout-content');
            if (cEl && cEl.querySelector(LIST_SELECTOR)) {
                this.applyColumnsToContainer(calloutEl, colCount);
            }
        }, 120);

        this.allPendingTimeouts.add(id);
        this.activeTimeouts.set(calloutEl, [id]);
    }

    /**
     * Sets up mutation observer for dynamic content with lifecycle cleanup
     */
    setupObserver(calloutEl: HTMLElement, colCount: number): void {
        this.disconnectObserver(calloutEl);

        const contentEl = calloutEl.querySelector('.callout-content');
        if (!contentEl) return;

        const calloutRef = new WeakRef(calloutEl);
        const observer = new MutationObserver((mutations) => {
            const el = calloutRef.deref();
            if (!el || !el.isConnected) {
                observer.disconnect();
                this.activeObservers.delete(observer);
                return;
            }
            let update = false;
            for (let i = 0; i < mutations.length; i++) {
                const m = mutations[i];
                if (m.addedNodes.length > 0) {
                    for (let j = 0; j < m.addedNodes.length; j++) {
                        const n = m.addedNodes[j];
                        if (n.nodeType === Node.ELEMENT_NODE) {
                            const nodeEl = n as Element;
                            if (nodeEl.matches(MUTATION_TARGET_SELECTOR) || nodeEl.querySelector(MUTATION_TARGET_SELECTOR)) {
                                update = true;
                                break;
                            }
                        }
                    }
                }
                if (m.type === 'characterData') {
                    update = true;
                }
                if (update) break;
            }
            if (update) this.debouncedColumnApply(el, colCount);
        });

        observer.observe(contentEl, { childList: true, subtree: true, characterData: true });
        this.observers.set(calloutEl, observer);
        this.activeObservers.add(observer);
    }

    /**
     * Replays tracked animated SVGs inside a container (e.g. when switching to Reading View).
     */
    restartAnimatedIcons(root: HTMLElement | null | undefined): void {
        this.iconController.restartAnimatedIcons(root);
    }

    /**
     * Safely applies an icon bypassing Obsidian's native override
     */
    private forceApplyIcon(iconEl: HTMLElement, iconName: string): void {
        this.iconController.forceApplyIcon(iconEl, iconName);
    }

    /**
     * Cleans up all observers and active timeouts
     */
    cleanup(): void {
        this.activeObservers.forEach(o => o.disconnect());
        this.activeObservers.clear();
        this.allPendingTimeouts.forEach(id => window.clearTimeout(id));
        this.allPendingTimeouts.clear();
        this.iconController.cleanup();
        this.tokenEngine.cleanup();
        this.customLayoutNames = [];
    }
}

/**
 * Special Callouts - MultiColumnBuilderModal
 * Interactive visual drag-and-drop dashboard matrix builder.
 */

import { App, Editor, Notice, setIcon } from 'obsidian';
import { STARTER_CUSTOM_LAYOUTS } from '../constants';
import {
    draftToCalloutStyle,
    parseMultiCalloutMarkdown,
    serializeMultiCalloutMarkdown
} from '../core/CalloutModel';
import {
    GridAreaBlock,
    GridState,
    applyDraftToArea,
    areaToDraft,
    gridStateToLayout,
    initGridMatrix,
    layoutToGridState,
    mergeGridCells,
    resizeGridMatrix,
    splitGridArea
} from '../core/GridMatrix';
import { CalloutDraft, CustomLayout, SpecialCalloutsSettings } from '../types';
import { MULTI_CALLOUT_HEADER_RE, findCalloutBlockAtCursor } from '../utils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { ContentOriginTracker, PresetContentMigrator } from '../core/PresetContentMigrator';
import { BaseScModal, StudioFooterAction } from './BaseScModal';
import { InsertCalloutModal } from './InsertCalloutModal';
import { SavePresetDialogModal } from './SavePresetDialogModal';

export type { GridAreaBlock };

const SAVED_LAYOUT_DISPLAY_META: Record<string, { name: string; desc: string; icon: string }> = {
    'note-overview': { name: 'Note Overview', desc: 'Core thesis, takeaways & links', icon: 'sparkles' },
    'research-canvas': { name: 'Research Canvas', desc: 'Question, sources & synthesis', icon: 'layout-dashboard' },
    'sprint-snapshot': { name: 'Sprint Snapshot', desc: 'Priority, completed & blockers', icon: 'columns' },
    'weekly-review': { name: 'Weekly Review', desc: 'Wins, lessons, friction & focus', icon: 'grid' }
};

export interface PluginSettingsSaver {
    saveSettings?: () => Promise<void>;
}

export interface MultiColumnBuilderOptions {
    isPresetMode?: boolean;
    layoutToEdit?: CustomLayout;
    onSavePreset?: (layout: CustomLayout) => Promise<void> | void;
    plugin?: PluginSettingsSaver;
    initialDraft?: CalloutDraft;
    existingRange?: { from: { line: number; ch: number }; to: { line: number; ch: number } } | null;
    targetLine?: number;
}

export class MultiColumnBuilderModal extends BaseScModal {
    private settings: SpecialCalloutsSettings;
    private editor: Editor | null;
    private selectedText: string;
    private liveDashboardEl: HTMLElement | null = null;

    public isPresetMode = false;
    public presetLayoutName = '';
    private onSavePreset?: (layout: CustomLayout) => Promise<void> | void;
    private pluginInstance?: PluginSettingsSaver;

    private existingRange: { from: { line: number; ch: number }; to: { line: number; ch: number } } | null = null;
    private isEditingExisting = false;
    private targetLine?: number;

    private gridState: GridState;
    private sourceLayoutName: string | null = null;
    private isViewingLayoutPicker = false;
    private activeLayoutKey = '';
    private contentTracker = new ContentOriginTracker();

    private isDragging = false;
    private dragStart: { r: number; c: number } | null = null;
    private dragEnd: { r: number; c: number } | null = null;

    constructor(
        app: App,
        settings: SpecialCalloutsSettings,
        editor?: Editor | null,
        options?: MultiColumnBuilderOptions
    ) {
        super(app);
        this.settings = settings;
        this.editor = editor || null;
        this.isPresetMode = options?.isPresetMode || false;
        this.onSavePreset = options?.onSavePreset;
        this.pluginInstance = options?.plugin;
        this.targetLine = options?.targetLine;
        this.presetLayoutName = options?.layoutToEdit?.name || '';

        const rawSelection = editor ? editor.getSelection().trim() : '';
        this.selectedText = rawSelection && !/^\s*>+\s*\[!/m.test(rawSelection) ? rawSelection : '';

        if (options?.layoutToEdit) {
            this.gridState = layoutToGridState(options.layoutToEdit, this.selectedText);
            this.presetLayoutName = options.layoutToEdit.name;
            this.sourceLayoutName = options.layoutToEdit.name;
            this.activeLayoutKey = `custom-layout:${options.layoutToEdit.name}`;
            this.contentTracker.reset();
            return;
        }

        if (options?.initialDraft) {
            this.gridState = this.createDefaultDashboardState();
            this.contentTracker.captureAll(this.gridState.areas);
            const firstArea = this.getSelectedArea() || this.gridState.areas[0];
            if (firstArea) {
                applyDraftToArea(firstArea, options.initialDraft);
                firstArea.label = options.initialDraft.title || firstArea.label;
                this.gridState.selectedAreaId = firstArea.id;
            }
            if (options.existingRange) {
                this.existingRange = options.existingRange;
                this.isEditingExisting = true;
            }
            return;
        }

        if (this.editor) {
            const detected = this.findMultiCalloutAtCursor();
            const parsed = detected ? parseMultiCalloutMarkdown(detected.text, this.settings) : null;
            if (detected && parsed) {
                this.gridState = {
                    rows: parsed.rows,
                    cols: parsed.cols,
                    matrix: parsed.matrix,
                    areas: parsed.areas,
                    selectedAreaId: parsed.selectedAreaId
                };
                this.sourceLayoutName = parsed.layoutName;
                if (parsed.layoutName) {
                    this.activeLayoutKey = `custom-layout:${parsed.layoutName}`;
                }
                this.existingRange = { from: detected.from, to: detected.to };
                this.isEditingExisting = true;
                this.contentTracker.reset();
                return;
            }
        }

        this.gridState = this.createDefaultDashboardState();
        if (!this.selectedText) {
            this.contentTracker.captureAll(this.gridState.areas);
        }
    }

    private getSelectedArea(): GridAreaBlock | undefined {
        return this.gridState.areas.find(a => a.id === this.gridState.selectedAreaId);
    }

    private getAvailableLayouts(): ReadonlyArray<CustomLayout> {
        return this.settings.customLayouts && this.settings.customLayouts.length > 0
            ? this.settings.customLayouts
            : STARTER_CUSTOM_LAYOUTS;
    }

    private createDefaultDashboardState(): GridState {
        const available = this.getAvailableLayouts();
        const preferred = (this.settings.defaultLayoutPreset ?? 'note-overview').trim().toLowerCase();
        const defaultLayout =
            (preferred ? available.find(l => l.name.toLowerCase() === preferred) : undefined) ||
            available.find(l => l.name.toLowerCase() === 'note-overview') ||
            available[0];
        if (defaultLayout) {
            this.activeLayoutKey = `custom-layout:${defaultLayout.name}`;
            this.sourceLayoutName = defaultLayout.name;
            return layoutToGridState(defaultLayout, this.selectedText);
        }
        return initGridMatrix(2, 3, this.selectedText);
    }

    private applyPresetLayout(presetKey: string): void {
        const previousAreas = this.gridState.areas.slice();
        const layoutName = presetKey.startsWith('custom-layout:')
            ? presetKey.slice('custom-layout:'.length)
            : presetKey;

        const layout =
            this.getAvailableLayouts().find(l => l.name.toLowerCase() === layoutName.toLowerCase()) ||
            STARTER_CUSTOM_LAYOUTS.find(l => l.name.toLowerCase() === layoutName.toLowerCase());

        if (layout) {
            this.gridState = layoutToGridState(layout, this.selectedText);
            this.activeLayoutKey = `custom-layout:${layout.name}`;
            this.sourceLayoutName = layout.name;
        } else {
            this.gridState = initGridMatrix(2, 3, this.selectedText);
            this.activeLayoutKey = '';
            this.sourceLayoutName = null;
        }

        PresetContentMigrator.migrateDashboardAreas(
            previousAreas,
            this.gridState.areas,
            this.contentTracker
        );
    }

    public async saveCurrentAsPreset(customName?: string, showInCommandPalette?: boolean): Promise<boolean> {
        const raw = customName?.trim() || this.presetLayoutName?.trim();
        if (!raw) {
            new Notice('Please enter a name for the layout preset.');
            return false;
        }

        const name = raw.toLowerCase().replace(/\s+/g, '-');
        if (!name) {
            new Notice('Please provide a valid layout name.');
            return false;
        }

        if (!this.settings.customLayouts) {
            this.settings.customLayouts = [];
        }

        const existingIdx = this.settings.customLayouts.findIndex(l => l.name === name);
        const showCmd = showInCommandPalette !== undefined
            ? showInCommandPalette
            : (existingIdx >= 0 ? Boolean(this.settings.customLayouts[existingIdx].showInCommandPalette) : false);

        const newLayout = gridStateToLayout(this.gridState, name, showCmd);
        if (existingIdx >= 0) {
            this.settings.customLayouts[existingIdx] = newLayout;
        } else {
            this.settings.customLayouts.push(newLayout);
        }

        this.sourceLayoutName = name;
        this.activeLayoutKey = `custom-layout:${name}`;

        if (this.onSavePreset) {
            await this.onSavePreset(newLayout);
        } else if (this.pluginInstance?.saveSettings) {
            await this.pluginInstance.saveSettings();
        }

        new Notice(`Saved layout preset "${name}"!`);
        return true;
    }

    private findMultiCalloutAtCursor(): { text: string; from: { line: number; ch: number }; to: { line: number; ch: number } } | null {
        if (!this.editor) return null;
        const selection = this.editor.getSelection();
        if (selection && /\[!multi-callout/i.test(selection) && /(?:^|\n)(?:\s*>){2,}\s*\[!/m.test(selection)) {
            return {
                text: selection,
                from: this.editor.getCursor('from'),
                to: this.editor.getCursor('to')
            };
        }

        const startLine = this.targetLine ?? (selection ? this.editor.getCursor('from').line : this.editor.getCursor().line);
        const expanded = findCalloutBlockAtCursor(this.editor, MULTI_CALLOUT_HEADER_RE, startLine);
        if (expanded) return expanded;

        if (selection && /\[!multi-callout/i.test(selection)) {
            return {
                text: selection,
                from: this.editor.getCursor('from'),
                to: this.editor.getCursor('to')
            };
        }
        return null;
    }

    onOpen(): void {
        this.modalEl.addClass('sc-inserter-modal', 'sc-bento-modal');
        this.renderModal();
    }

    private renderModal(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');
        this.closeSuggesters();

        const titleText = this.isEditingExisting ? 'Edit dashboard' : 'Callout Atelier';
        const badgeText = this.isEditingExisting
            ? 'Editing existing'
            : (this.presetLayoutName ? `Preset: ${this.presetLayoutName}` : undefined);

        const editorRef = this.editor;
        const header = this.renderStudioHeader(contentEl, {
            icon: 'generative-dashboard',
            title: titleText,
            subtitle: `${this.gridState.rows}×${this.gridState.cols} Grid · ${this.gridState.areas.length} Boxes`,
            badge: badgeText,
            activeMode: editorRef ? 'multi' : undefined,
            onSwitchMode: editorRef
                ? (mode) => {
                    if (mode === 'single' || mode === 'inline') {
                        this.closeSuggesters();
                        this.close();
                        new InsertCalloutModal(
                            this.app,
                            this.settings,
                            editorRef,
                            undefined,
                            this.pluginInstance,
                            mode === 'inline'
                        ).open();
                    }
                }
                : undefined
        });

        const previewStrip = header.createDiv({ cls: 'sc-bento-preview-strip sc-bento-dashboard-preview' });
        this.liveDashboardEl = previewStrip.createDiv({ cls: 'callout sc-live-callout' });
        this.updateLivePreview();

        const barRow = header.createDiv({ cls: 'sc-bento-boxbar' });
        const boxPills = barRow.createDiv({ cls: 'sc-bento-box-pills' });
        this.gridState.areas.forEach((area, idx) => {
            const isActive = !this.isViewingLayoutPicker && area.id === this.gridState.selectedAreaId;
            const pill = boxPills.createEl('button', {
                type: 'button',
                text: area.title || `Box ${idx + 1}`,
                cls: `sc-box-pill${isActive ? ' is-active' : ''}`
            });
            pill.onclick = () => {
                this.gridState.selectedAreaId = area.id;
                this.isViewingLayoutPicker = false;
                this.renderModal();
            };
        });

        const layoutBtn = barRow.createEl('button', {
            type: 'button',
            cls: `sc-bento-layout-toggle${this.isViewingLayoutPicker ? ' is-active' : ''}`
        });
        setIcon(layoutBtn.createSpan({ cls: 'sc-btn-ic' }), this.isViewingLayoutPicker ? 'sliders-horizontal' : 'layout-grid');
        layoutBtn.createSpan({ text: this.isViewingLayoutPicker ? 'Edit box' : 'Layout / preset' });
        layoutBtn.onclick = () => {
            this.isViewingLayoutPicker = !this.isViewingLayoutPicker;
            this.renderModal();
        };

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const activeArea = this.getSelectedArea();
        if (this.isViewingLayoutPicker || !activeArea) {
            this.renderLayoutPresetsAndCanvas(body);
        } else {
            const grid = body.createDiv({ cls: 'sc-bento-grid' });
            const draft = areaToDraft(activeArea);
            this.renderUniversalCalloutBento(grid, draft, {
                settings: this.settings,
                editorRows: 4,
                contentPlaceholder: 'Type box content, [[links]], #tags, or lists...',
                onTitleInput: (nextTitle) => {
                    activeArea.title = nextTitle;
                    const activePill = barRow.querySelector('.sc-box-pill.is-active');
                    if (activePill) activePill.textContent = nextTitle || 'Box';
                },
                onChange: () => {
                    applyDraftToArea(activeArea, draft);
                    this.updateLivePreview();
                },
                onTypeChange: (val) => {
                    const nextDraft = areaToDraft(activeArea);
                    this.applyPresetToDraft(nextDraft, val, this.settings);
                    applyDraftToArea(activeArea, nextDraft);
                    this.renderModal();
                }
            });
        }

        const copyAction: StudioFooterAction = {
            label: 'Copy Markdown',
            icon: 'generative-copy-text',
            onClick: () => {
                void this.copyMarkdownToClipboard(
                    this.buildSerializedMarkdown(),
                    'Copied dashboard Markdown!'
                );
            }
        };

        if (this.isPresetMode || !this.editor) {
            const leftButtons: StudioFooterAction[] = [copyAction];
            if (this.presetLayoutName.trim()) {
                leftButtons.push({
                    label: 'Save as new',
                    icon: 'bookmark-plus',
                    onClick: () => {
                        new SavePresetDialogModal(this.app, '', async (name, showInCmd) => {
                            this.presetLayoutName = name;
                            const saved = await this.saveCurrentAsPreset(name, showInCmd);
                            if (saved) this.close();
                        }).open();
                    }
                });
            }

            this.renderStudioFooter(contentEl, {
                leftButtons,
                primaryLabel: 'Save layout preset',
                onCancel: () => this.close(),
                onPrimary: () => {
                    void (async () => {
                        if (!this.presetLayoutName.trim()) {
                            new SavePresetDialogModal(this.app, this.presetLayoutName, async (name, showInCmd) => {
                                this.presetLayoutName = name;
                                const saved = await this.saveCurrentAsPreset(name, showInCmd);
                                if (saved) this.close();
                            }).open();
                            return;
                        }
                        const saved = await this.saveCurrentAsPreset(this.presetLayoutName);
                        if (saved) this.close();
                    })();
                }
            });
        } else {
            this.renderStudioFooter(contentEl, {
                leftButtons: [
                    copyAction,
                    {
                        label: 'Save as preset',
                        icon: 'bookmark-plus',
                        onClick: () => {
                            const lookupName = (this.presetLayoutName || this.sourceLayoutName || '').trim();
                            const existingLayout = this.settings.customLayouts?.find(
                                l => l.name.toLowerCase() === lookupName.toLowerCase()
                            );
                            new SavePresetDialogModal(
                                this.app,
                                lookupName,
                                async (name, showInCmd) => {
                                    this.presetLayoutName = name;
                                    await this.saveCurrentAsPreset(name, showInCmd);
                                    this.renderModal();
                                },
                                { showInCommandPalette: existingLayout?.showInCommandPalette }
                            ).open();
                        }
                    }
                ],
                primaryLabel: this.isEditingExisting ? 'Update dashboard callout' : 'Insert dashboard callout',
                primaryIcon: 'line-md-document-add-twotone',
                onCancel: () => this.close(),
                onPrimary: () => {
                    this.insertCalloutIntoEditor();
                    this.close();
                }
            });
        }
    }

    private renderLayoutPresetsAndCanvas(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-layout-view' });
        const presetsCard = this.createBentoCard(stack, 'Layout presets', 'line-md-compass-loop');

        if (this.gridState.areas.length > 0) {
            const head = presetsCard.querySelector('.sc-bento-card-head');
            if (head) {
                const doneBtn = head.createEl('button', { type: 'button', cls: 'sc-bento-head-action' });
                setIcon(doneBtn.createSpan({ cls: 'sc-btn-ic' }), 'sliders-horizontal');
                doneBtn.createSpan({ text: 'Edit box content' });
                doneBtn.onclick = () => {
                    this.isViewingLayoutPicker = false;
                    this.renderModal();
                };
            }
        }

        const galleryGrid = presetsCard.createDiv({ cls: 'sc-layout-preset-grid' });
        const layouts = this.getAvailableLayouts();
        layouts.forEach(layout => {
            const meta = SAVED_LAYOUT_DISPLAY_META[layout.name.toLowerCase()];
            const key = `custom-layout:${layout.name}`;
            const card = galleryGrid.createEl('button', {
                type: 'button',
                cls: `sc-layout-preset-card${key === this.activeLayoutKey ? ' is-active' : ''}`
            });
            const headRow = card.createDiv({ cls: 'sc-layout-preset-top' });
            setIcon(headRow.createSpan({ cls: 'sc-btn-ic sc-layout-preset-ic' }), meta?.icon || 'bookmark');
            headRow.createSpan({ text: meta?.name || layout.name, cls: 'sc-layout-preset-name' });
            card.createDiv({ text: meta?.desc || `Saved ${layout.cols}×${layout.rows} grid`, cls: 'sc-layout-preset-desc' });
            card.onclick = () => {
                this.applyPresetLayout(key);
                this.updateLivePreview();
                this.renderModal();
            };
        });

        const matrixCard = this.createBentoCard(stack, 'Grid matrix · drag across cells to merge', 'line-md-grid-3');
        const ctrlRow = matrixCard.createDiv({ cls: 'sc-matrix-toolbar' });
        const dimRow = ctrlRow.createDiv({ cls: 'sc-matrix-dim-row' });

        const addDimSelect = (label: string, currentVal: number, onPick: (nextVal: number) => void) => {
            const wrap = dimRow.createDiv({ cls: 'sc-matrix-select-wrap' });
            wrap.createSpan({ text: label, cls: 'sc-bento-sublabel' });
            const select = wrap.createEl('select', { cls: 'sc-bento-select sc-matrix-select' });
            [1, 2, 3, 4, 5, 6].forEach(n => {
                const opt = select.createEl('option', { value: String(n), text: String(n) });
                if (n === currentVal) opt.selected = true;
            });
            select.onchange = () => onPick(Number(select.value));
        };

        addDimSelect('Cols', this.gridState.cols, (nextCols) => {
            this.gridState = resizeGridMatrix(this.gridState, this.gridState.rows, nextCols);
            this.clearDragState();
            this.renderModal();
        });
        addDimSelect('Rows', this.gridState.rows, (nextRows) => {
            this.gridState = resizeGridMatrix(this.gridState, nextRows, this.gridState.cols);
            this.clearDragState();
            this.renderModal();
        });

        const presetWrap = dimRow.createDiv({ cls: 'sc-matrix-select-wrap' });
        presetWrap.createSpan({ text: 'Template', cls: 'sc-bento-sublabel' });
        const presetSelect = presetWrap.createEl('select', { cls: 'sc-bento-select sc-matrix-template-select' });
        presetSelect.createEl('option', { value: '', text: 'Quick load...' });
        const group = presetSelect.createEl('optgroup', { attr: { label: 'Layout presets' } });
        layouts.forEach(l => {
            const displayName = SAVED_LAYOUT_DISPLAY_META[l.name.toLowerCase()]?.name || l.name;
            const key = `custom-layout:${l.name}`;
            const opt = group.createEl('option', { value: key, text: `${displayName} (${l.cols}×${l.rows})` });
            if (this.activeLayoutKey === key) opt.selected = true;
        });
        presetSelect.onchange = () => {
            if (presetSelect.value) {
                this.applyPresetLayout(presetSelect.value);
                this.updateLivePreview();
                this.renderModal();
            }
        };

        const dimBtns = ctrlRow.createDiv({ cls: 'sc-matrix-btns-row' });
        const addMatrixBtn = (label: string, icon: string, isPrimary: boolean, onClick: () => void) => {
            const btn = dimBtns.createEl('button', {
                type: 'button',
                cls: `sc-matrix-action-btn${isPrimary ? ' mod-cta is-primary' : ''}`
            });
            setIcon(btn.createSpan({ cls: 'sc-btn-ic' }), icon);
            btn.createSpan({ text: label });
            btn.onclick = onClick;
        };

        addMatrixBtn('Merge', 'combine', true, () => {
            if (this.dragStart && this.dragEnd) {
                this.gridState = mergeGridCells(this.gridState, this.dragStart, this.dragEnd, this.gridState.selectedAreaId);
                this.clearDragState();
                this.updateLivePreview();
                this.renderModal();
            }
        });
        addMatrixBtn('Split', 'scissors', false, () => {
            this.gridState = splitGridArea(this.gridState, this.gridState.selectedAreaId);
            this.clearDragState();
            this.updateLivePreview();
            this.renderModal();
        });
        addMatrixBtn('Reset', 'rotate-ccw', false, () => {
            this.gridState = initGridMatrix(this.gridState.rows, this.gridState.cols, this.selectedText);
            this.sourceLayoutName = null;
            this.activeLayoutKey = '';
            this.clearDragState();
            this.updateLivePreview();
            this.renderModal();
        });

        const gridCanvas = matrixCard.createDiv({ cls: 'sc-builder-grid' });
        gridCanvas.setCssProps({
            '--sc-grid-cols': String(this.gridState.cols),
            '--sc-grid-rows': String(this.gridState.rows)
        });

        let anchorArea: GridAreaBlock | null = null;
        gridCanvas.onmouseleave = () => { this.isDragging = false; };
        this.modalEl.onmouseup = () => { this.isDragging = false; };

        this.gridState.areas.forEach(area => {
            const isSelected = area.id === this.gridState.selectedAreaId;
            const block = gridCanvas.createDiv({ cls: `sc-builder-block${isSelected ? ' is-selected' : ''}` });
            block.dataset.areaId = area.id;
            block.setCssProps({
                '--sc-area-row': `${area.minRow + 1} / ${area.maxRow + 2}`,
                '--sc-area-col': `${area.minCol + 1} / ${area.maxCol + 2}`
            });

            block.createDiv({ cls: 'sc-builder-title', text: area.title });
            const spanRows = area.maxRow - area.minRow + 1;
            const spanCols = area.maxCol - area.minCol + 1;
            block.createDiv({ cls: 'sc-builder-dims', text: `${spanCols} × ${spanRows} · ${area.type}` });

            block.onclick = (e) => {
                e.stopPropagation();
                this.isDragging = false;
                if (anchorArea && anchorArea.id === area.id) {
                    this.gridState.selectedAreaId = area.id;
                    this.updateLivePreview();
                    this.renderModal();
                }
            };

            block.onmousedown = (e) => {
                if (e.button !== 0) return;
                this.isDragging = true;
                anchorArea = area;
                this.dragStart = { r: area.minRow, c: area.minCol };
                this.dragEnd = { r: area.maxRow, c: area.maxCol };
                this.gridState.selectedAreaId = area.id;
                this.updateSelectionStyles(gridCanvas);
            };

            block.onmouseenter = () => {
                if (this.isDragging && anchorArea) {
                    this.dragStart = {
                        r: Math.min(anchorArea.minRow, area.minRow),
                        c: Math.min(anchorArea.minCol, area.minCol)
                    };
                    this.dragEnd = {
                        r: Math.max(anchorArea.maxRow, area.maxRow),
                        c: Math.max(anchorArea.maxCol, area.maxCol)
                    };
                    this.updateSelectionStyles(gridCanvas);
                }
            };
        });
    }

    private clearDragState(): void {
        this.isDragging = false;
        this.dragStart = null;
        this.dragEnd = null;
    }

    private updateSelectionStyles(canvasEl: HTMLElement): void {
        if (!this.dragStart || !this.dragEnd) return;
        const minR = Math.min(this.dragStart.r, this.dragEnd.r);
        const maxR = Math.max(this.dragStart.r, this.dragEnd.r);
        const minC = Math.min(this.dragStart.c, this.dragEnd.c);
        const maxC = Math.max(this.dragStart.c, this.dragEnd.c);

        const areaById = new Map(this.gridState.areas.map(a => [a.id, a]));
        Array.from(canvasEl.children).forEach(child => {
            const el = child as HTMLElement;
            const area = el.dataset.areaId ? areaById.get(el.dataset.areaId) : undefined;
            if (!area) return;
            const inRange = area.minRow >= minR && area.maxRow <= maxR && area.minCol >= minC && area.maxCol <= maxC;
            el.classList.toggle('is-selected', inRange);
        });
    }

    private updateLivePreview(targetEl?: HTMLElement): void {
        const el = targetEl || this.liveDashboardEl;
        if (!el) return;

        el.empty();
        el.addClass('sc-dashboard-preview-host');

        const outerCallout = el.createDiv({ cls: 'callout sc-dashboard-preview-outer' });
        outerCallout.setAttribute('data-callout', 'multi-callout');

        const grid = outerCallout.createDiv({ cls: 'sc-dashboard-preview-grid' });
        grid.setCssProps({ '--sc-grid-cols': String(this.gridState.cols) });

        const component = this.resetPreviewComponent();
        const defaultListContent = '- Item 1\n- Item 2\n- Item 3\n- Item 4\n- Item 5\n- Item 6';

        this.gridState.areas.forEach((area, idx) => {
            const isSelected = area.id === this.gridState.selectedAreaId;
            const rawContent = area.content
                ? area.content
                : (area.col && area.col > 1 ? defaultListContent : `Main featured section for ${area.title || `Box ${idx + 1}`}...`);

            renderUnifiedCalloutNode({
                app: this.app,
                component,
                container: grid,
                style: draftToCalloutStyle(areaToDraft(area)),
                type: area.type || 'note',
                title: area.title || `Box ${idx + 1}`,
                content: rawContent,
                col: area.col,
                fold: area.fold,
                isSelected,
                areaId: area.id,
                gridPlacement: {
                    minRow: area.minRow,
                    maxRow: area.maxRow,
                    minCol: area.minCol,
                    maxCol: area.maxCol
                },
                onClick: () => {
                    this.gridState.selectedAreaId = area.id;
                    this.updateLivePreview();
                    this.renderModal();
                }
            });
        });
    }

    private buildSerializedMarkdown(): string {
        return serializeMultiCalloutMarkdown({
            areas: this.gridState.areas,
            cols: this.gridState.cols,
            rows: this.gridState.rows,
            layoutName: this.sourceLayoutName,
            settings: this.settings
        });
    }

    private insertCalloutIntoEditor(): void {
        if (!this.editor) return;
        const multiMarkdown = this.buildSerializedMarkdown();
        if (this.existingRange) {
            this.editor.replaceRange(multiMarkdown.trimEnd(), this.existingRange.from, this.existingRange.to);
            new Notice('Multi-column grid dashboard updated!');
        } else {
            this.editor.replaceSelection(multiMarkdown);
            new Notice('Multi-column grid dashboard inserted!');
        }
    }

    onClose(): void {
        this.liveDashboardEl = null;
        super.onClose();
    }
}

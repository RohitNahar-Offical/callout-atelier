/**
 * Special Callouts - MultiColumnBuilderModal
 * Interactive visual drag-and-drop dashboard matrix builder
 * Fully equipped with Content/Type editing, Spanned Block Canvas, Merge/Split, and clean Grid tokens
 */

import {
    App,
    Editor,
    setIcon,
    Notice
} from 'obsidian';
import { SpecialCalloutsSettings, CustomLayout, CustomLayoutBoxPreset } from '../types';
import { parseMetadata, parseGridLayout, extractMetadata, serializeMetadata } from '../parser';
import {
    findCalloutBlockAtCursor,
    MULTI_CALLOUT_HEADER_RE,
    SUB_CALLOUT_HEADER_RE,
    stripMultiCalloutContentLine,
    CalloutFold,
    normalizeCalloutFold
} from '../utils';
import { InsertCalloutModal } from './InsertCalloutModal';
import { BaseScModal, UniversalCalloutDraft } from './BaseScModal';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';

const SAVED_LAYOUT_DISPLAY_META: Record<string, { name: string; desc: string; icon: string }> = {
    'editorial-bento': { name: 'Editorial Bento', desc: 'Spotlight banner & dual tiles', icon: 'sparkles' },
    'studio-workspace': { name: 'Studio Workspace', desc: 'Header, sidebar & canvas', icon: 'layout-dashboard' },
    'telemetry-trio': { name: 'Telemetry Trio', desc: '3 balanced metric columns', icon: 'columns' },
    'minimal-quad': { name: 'Minimalist Quad', desc: '2×2 harmonized Bento grid', icon: 'grid' }
};

export interface GridAreaBlock {
    id: string; // e.g. "area1", "area2"
    label: string;
    minRow: number;
    maxRow: number;
    minCol: number;
    maxCol: number;
    type: string;
    title: string;
    content: string;
    bgColor?: string;
    borderColor?: string;
    titleColor?: string;
    iconColor?: string;
    iconName?: string;
    textColor?: string;
    linkColor?: string;
    neon?: string;
    gradient?: string;
    font?: string;
    fontSize?: number;
    borderWidth?: string;
    borderStyle?: string;
    borderRadius?: string;
    col?: number;
    compact?: boolean;
    center?: boolean;
    titleCenter?: boolean;
    noIcon?: boolean;
    fold?: CalloutFold;
}

export interface PluginSettingsSaver {
    saveSettings?: () => Promise<void>;
}

export interface MultiColumnBuilderOptions {
    isPresetMode?: boolean;
    layoutToEdit?: CustomLayout;
    onSavePreset?: (layout: CustomLayout) => Promise<void> | void;
    plugin?: PluginSettingsSaver;
    initialDraft?: UniversalCalloutDraft;
    existingRange?: { from: { line: number; ch: number }; to: { line: number; ch: number } } | null;
    targetLine?: number;
}

export class SavePresetDialogModal extends BaseScModal {
    private initialName: string;
    private onSave: (name: string, showInCommandPalette: boolean) => Promise<void> | void;
    private modalTitle: string;
    private modalDesc: string;
    private placeholder: string;
    private initialShowInCommandPalette: boolean;

    constructor(
        app: App,
        initialName: string,
        onSave: (name: string, showInCommandPalette: boolean) => Promise<void> | void,
        opts?: { title?: string; desc?: string; placeholder?: string; showInCommandPalette?: boolean }
    ) {
        super(app);
        this.initialName = initialName;
        this.onSave = onSave;
        this.modalTitle = opts?.title || 'Save Layout Preset';
        this.modalDesc = opts?.desc || 'Enter a name for this custom preset to reuse it across notes and in settings.';
        this.placeholder = opts?.placeholder || 'my-preset';
        this.initialShowInCommandPalette = Boolean(opts?.showInCommandPalette);
    }

    onOpen() {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-bento-modal', 'sc-bento-dialog');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.renderStudioHeader(contentEl, {
            icon: 'bookmark-plus',
            title: this.modalTitle,
            subtitle: this.modalDesc
        });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const card = this.createBentoCard(body, 'Preset Identity', 'tag');

        let presetName = this.initialName || '';
        const field = card.createDiv({ cls: 'sc-bento-field' });
        field.createDiv({ text: `Preset Name (e.g. ${this.placeholder})`, cls: 'sc-bento-label' });
        const input = field.createEl('input', {
            type: 'text',
            value: presetName,
            placeholder: this.placeholder,
            cls: 'sc-bento-input'
        });

        const errorEl = card.createDiv({ cls: 'sc-dialog-error sc-hidden', text: 'Please enter a name for the preset.' });

        let showInCommandPalette = this.initialShowInCommandPalette;
        this.createToggleRow(card, {
            label: 'Add to Command Palette',
            desc: 'Register a quick-insert command (bindable to a hotkey)',
            value: showInCommandPalette,
            onChange: (val) => {
                showInCommandPalette = val;
            }
        });

        const saveAction = async () => {
            const trimmed = presetName.trim();
            if (!trimmed) {
                errorEl.removeClass('sc-hidden');
                new Notice('Please enter a name for the preset.');
                return;
            }
            this.close();
            await this.onSave(trimmed, showInCommandPalette);
        };

        input.addEventListener('input', () => {
            presetName = input.value;
            errorEl.addClass('sc-hidden');
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                void saveAction();
            }
        });
        window.setTimeout(() => input.focus(), 10);

        this.renderStudioFooter(contentEl, {
            primaryLabel: 'Save Preset',
            onCancel: () => this.close(),
            onPrimary: () => void saveAction()
        });
    }
}

export class MultiColumnBuilderModal extends BaseScModal {
    private settings: SpecialCalloutsSettings;
    private editor: Editor | null;
    private selectedText: string;
    private liveDashboardEl: HTMLElement | null = null;

    // Preset Mode & Layout State
    public isPresetMode: boolean = false;
    public presetLayoutName: string = '';
    private onSavePreset?: (layout: CustomLayout) => Promise<void> | void;
    private pluginInstance?: PluginSettingsSaver;

    // Editing State
    private existingRange: { from: { line: number; ch: number }; to: { line: number; ch: number } } | null = null;
    private isEditingExisting: boolean = false;
    private targetLine?: number;

    // Grid Dimensions (Default 2x2, supports up to 6x6, e.g., 2x6, 4x4)
    private gridRows: number = 2;
    private gridCols: number = 3;

    // Selection & Area Blocks state
    private gridMatrix: string[][] = []; // matrix[row][col] -> areaId
    private areas: Map<string, GridAreaBlock> = new Map();
    private selectedAreaId: string = 'area1';
    private isViewingLayoutPicker: boolean = false;
    private activeLayoutKey: string = '';
    private hasUserEditedContent: boolean = false;

    // Drag Selection State
    private isDragging: boolean = false;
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
            this.applyCustomLayout(options.layoutToEdit);
            this.presetLayoutName = options.layoutToEdit.name;
            this.activeLayoutKey = `custom-layout:${options.layoutToEdit.name}`;
            this.hasUserEditedContent = true;
        } else if (options?.initialDraft) {
            this.applyDefaultDashboardPreset();
            const firstArea = this.areas.get(this.selectedAreaId) || Array.from(this.areas.values())[0];
            if (firstArea) {
                this.syncAreaFromDraft(firstArea, options.initialDraft);
                firstArea.label = options.initialDraft.title || firstArea.label;
                this.selectedAreaId = firstArea.id;
            }
            if (options.existingRange) {
                this.existingRange = options.existingRange;
                this.isEditingExisting = true;
            }
            this.hasUserEditedContent = true;
        } else if (editor) {
            // Check if cursor or selection is inside an existing multi-callout
            const detected = this.findMultiCalloutAtCursor();
            if (detected && this.parseExistingMultiCallout(detected.text)) {
                this.existingRange = { from: detected.from, to: detected.to };
                this.isEditingExisting = true;
                this.hasUserEditedContent = true;
            } else {
                this.applyDefaultDashboardPreset();
            }
        } else {
            this.applyDefaultDashboardPreset();
        }
    }

    private applyDefaultDashboardPreset(): void {
        const hasEditorialSaved = (this.settings.customLayouts || []).some(
            l => l.name.toLowerCase() === 'editorial-bento'
        );
        this.applyPresetLayout(hasEditorialSaved ? 'custom-layout:editorial-bento' : 'editorial_bento');
    }

    public async saveCurrentAsPreset(customName?: string, showInCommandPalette?: boolean): Promise<boolean> {
        let name = customName?.trim() || this.presetLayoutName?.trim();
        if (!name) {
            new Notice('Please enter a name for the layout preset.');
            return false;
        }

        name = name.toLowerCase().replace(/\s+/g, '-');
        if (!name) {
            new Notice('Please provide a valid layout name.');
            return false;
        }

        // Build gridAreas from gridMatrix
        const areaRows: string[] = [];
        for (let r = 0; r < this.gridRows; r++) {
            const rowTokens: string[] = [];
            for (let c = 0; c < this.gridCols; c++) {
                rowTokens.push(this.gridMatrix[r] && this.gridMatrix[r][c] ? this.gridMatrix[r][c] : `area${r * this.gridCols + c + 1}`);
            }
            areaRows.push(`"${rowTokens.join(' ')}"`);
        }
        const gridAreas = areaRows.join(' ');

        const boxes: CustomLayoutBoxPreset[] = Array.from(this.areas.values()).map((area) => {
            const box: CustomLayoutBoxPreset = {
                id: area.id,
                label: area.label,
                type: area.type,
                title: area.title,
                content: area.content
            };
            if (area.bgColor) box.bgColor = area.bgColor;
            if (area.borderColor) box.borderColor = area.borderColor;
            if (area.titleColor) box.titleColor = area.titleColor;
            if (area.iconColor) box.iconColor = area.iconColor;
            if (area.iconName) box.iconName = area.iconName;
            if (area.textColor) box.textColor = area.textColor;
            if (area.linkColor) box.linkColor = area.linkColor;
            if (area.neon) box.neon = area.neon;
            if (area.gradient) box.gradient = area.gradient;
            if (area.font) box.font = area.font;
            if (area.fontSize !== undefined) box.fontSize = area.fontSize;
            if (area.borderWidth) box.borderWidth = area.borderWidth;
            if (area.borderStyle) box.borderStyle = area.borderStyle;
            if (area.borderRadius) box.borderRadius = area.borderRadius;
            if (area.col !== undefined) box.col = area.col;
            if (area.compact) box.compact = true;
            if (area.center) box.center = true;
            if (area.titleCenter) box.titleCenter = true;
            if (area.noIcon) box.noIcon = true;
            return box;
        });

        if (!this.settings.customLayouts) {
            this.settings.customLayouts = [];
        }

        const existingIdx = this.settings.customLayouts.findIndex(l => l.name === name);
        const newLayout: CustomLayout = {
            name,
            cols: this.gridCols,
            rows: this.gridRows,
            gridAreas,
            boxes,
            showInCommandPalette: showInCommandPalette !== undefined
                ? showInCommandPalette
                : (existingIdx >= 0 ? Boolean(this.settings.customLayouts[existingIdx].showInCommandPalette) : false)
        };

        if (existingIdx >= 0) {
            this.settings.customLayouts[existingIdx] = newLayout;
        } else {
            this.settings.customLayouts.push(newLayout);
        }

        if (this.onSavePreset) {
            await this.onSavePreset(newLayout);
        } else if (this.pluginInstance && this.pluginInstance.saveSettings) {
            await this.pluginInstance.saveSettings();
        }

        new Notice(`Saved layout preset "${name}"!`);
        return true;
    }

    private findMultiCalloutAtCursor(): { text: string; from: { line: number; ch: number }; to: { line: number; ch: number } } | null {
        const selection = this.editor.getSelection();
        if (selection && /\[!multi-callout/i.test(selection) && /(?:^|\n)(?:\s*>){2,}\s*\[!/m.test(selection)) {
            const cursorFrom = this.editor.getCursor('from');
            const cursorTo = this.editor.getCursor('to');
            return { text: selection, from: cursorFrom, to: cursorTo };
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

    private parseExistingMultiCallout(markdown: string): boolean {
        const lines = markdown.split('\n');

        interface ParsedSubItem {
            type: string;
            metaStr: string;
            fold: CalloutFold;
            title: string;
            contentLines: string[];
        }

        const layoutNames = (this.settings.customLayouts || []).map(l => l.name);
        const items: ParsedSubItem[] = [];
        let currentItem: ParsedSubItem | null = null;
        let parentCustomLayoutName: string | null = null;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const headMatch = line.match(SUB_CALLOUT_HEADER_RE);
            if (headMatch) {
                const subType = headMatch[1].trim();
                if (subType.toLowerCase() === 'multi-callout') {
                    const parentPipeMeta = headMatch[2] ? headMatch[2].trim() : '';
                    const parentRawTitle = headMatch[4] ? headMatch[4].trim() : '';
                    const parentExtracted = extractMetadata(parentRawTitle, layoutNames);
                    const parentMetaStr = [parentPipeMeta, parentExtracted?.content].filter(Boolean).join(', ');
                    if (parentMetaStr) {
                        const parentParsed = parseMetadata(
                            parentMetaStr,
                            this.settings.standardColors,
                            this.settings.customColors,
                            layoutNames
                        );
                        parentCustomLayoutName = parentParsed.config.customLayout;
                        if (parentCustomLayoutName) {
                            this.activeLayoutKey = `custom-layout:${parentCustomLayoutName}`;
                        }
                    }
                    continue;
                }
                if (currentItem) {
                    items.push(currentItem);
                }
                const pipeMeta = headMatch[2] ? headMatch[2].trim() : '';
                const fold = normalizeCalloutFold(headMatch[3]);
                let rawTitle = headMatch[4] ? headMatch[4].trim() : '';
                let metaStr = pipeMeta;
                const extracted = extractMetadata(rawTitle, layoutNames);
                if (extracted) {
                    metaStr = metaStr ? `${metaStr}, ${extracted.content}` : extracted.content;
                    rawTitle = extracted.title;
                }
                currentItem = {
                    type: subType,
                    metaStr,
                    fold,
                    title: rawTitle,
                    contentLines: []
                };
            } else if (currentItem) {
                const stripped = stripMultiCalloutContentLine(line);
                if (stripped !== null && (stripped !== '' || /^\s*(?:>\s?){2,}/.test(line))) {
                    currentItem.contentLines.push(stripped);
                } else if (!/^\s*>/.test(line) && line.trim() !== '') {
                    currentItem.contentLines.push(line);
                }
            }
        }
        if (currentItem) {
            items.push(currentItem);
        }

        if (items.length === 0) return false;

        this.areas.clear();
        let maxColsFound = 1;
        let maxRowsFound = 1;

        const parentBoundsList: Array<{ minRow: number; maxRow: number; minCol: number; maxCol: number }> = [];
        if (parentCustomLayoutName) {
            const parentLayout = (this.settings.customLayouts || []).find(
                l => l.name.toLowerCase() === parentCustomLayoutName?.toLowerCase()
            );
            if (parentLayout) {
                maxColsFound = Math.max(1, parentLayout.cols);
                maxRowsFound = Math.max(1, parentLayout.rows);
                const rowMatches = parentLayout.gridAreas.match(/"([^"]+)"/g) || [];
                const boundsMap = new Map<string, { minRow: number; maxRow: number; minCol: number; maxCol: number }>();
                rowMatches.forEach((rowStr, rIdx) => {
                    const tokens = rowStr.replace(/"/g, '').trim().split(/\s+/);
                    tokens.forEach((token, cIdx) => {
                        if (!token) return;
                        const existing = boundsMap.get(token);
                        if (!existing) {
                            boundsMap.set(token, { minRow: rIdx, maxRow: rIdx, minCol: cIdx, maxCol: cIdx });
                        } else {
                            existing.minRow = Math.min(existing.minRow, rIdx);
                            existing.maxRow = Math.max(existing.maxRow, rIdx);
                            existing.minCol = Math.min(existing.minCol, cIdx);
                            existing.maxCol = Math.max(existing.maxCol, cIdx);
                        }
                    });
                });
                boundsMap.forEach(b => parentBoundsList.push(b));
            }
        }

        items.forEach((item, idx) => {
            const areaId = `area${idx + 1}`;
            const { config, layoutParam } = parseMetadata(
                item.metaStr,
                this.settings.standardColors,
                this.settings.customColors,
                layoutNames
            );

            let minCol = 0;
            let maxCol = 0;
            let minRow = 0;
            let maxRow = 0;

            if (layoutParam) {
                const gridConfig = parseGridLayout(layoutParam);
                if (gridConfig) {
                    minCol = gridConfig.position - 1;
                    maxCol = minCol + (gridConfig.colSpan || 1) - 1;
                    minRow = (gridConfig.row || 1) - 1;
                    maxRow = minRow + (gridConfig.rowSpan || 1) - 1;
                    if (gridConfig.columns > maxColsFound) maxColsFound = gridConfig.columns;
                    if (maxRow + 1 > maxRowsFound) maxRowsFound = maxRow + 1;
                }
            } else if (parentBoundsList[idx]) {
                minCol = parentBoundsList[idx].minCol;
                maxCol = parentBoundsList[idx].maxCol;
                minRow = parentBoundsList[idx].minRow;
                maxRow = parentBoundsList[idx].maxRow;
            } else {
                minCol = idx % 2;
                maxCol = minCol;
                minRow = Math.floor(idx / 2);
                maxRow = minRow;
                if (minCol + 1 > maxColsFound) maxColsFound = minCol + 1;
                if (maxRow + 1 > maxRowsFound) maxRowsFound = maxRow + 1;
            }

            this.areas.set(areaId, {
                id: areaId,
                label: item.title || `Area ${idx + 1}`,
                minRow: Math.max(0, minRow),
                maxRow: Math.max(0, maxRow),
                minCol: Math.max(0, minCol),
                maxCol: Math.max(0, maxCol),
                type: item.type || 'note',
                title: item.title || `Box ${idx + 1}`,
                content: item.contentLines.join('\n').trim(),
                bgColor: config.bg,
                borderColor: config.border,
                titleColor: config.titleColor,
                iconColor: config.iconColor,
                iconName: config.icon || undefined,
                textColor: config.text || undefined,
                linkColor: config.link || undefined,
                neon: config.neon,
                gradient: config.gradient || undefined,
                font: config.font,
                fontSize: config.fontSize || undefined,
                borderWidth: config.borderWidth,
                borderStyle: config.borderStyle,
                borderRadius: config.radius,
                col: config.col || undefined,
                compact: config.compact,
                center: config.center,
                titleCenter: config.titleCenter,
                noIcon: config.noIcon,
                fold: item.fold || ''
            });
        });

        this.gridCols = Math.min(6, Math.max(1, maxColsFound));
        this.gridRows = Math.min(6, Math.max(1, maxRowsFound));

        // Build matrix in O(R*C) using an area-first stamp pass
        this.gridMatrix = Array.from({ length: this.gridRows }, () => Array<string>(this.gridCols).fill(''));
        for (const area of this.areas.values()) {
            const rStart = Math.max(0, area.minRow);
            const rEnd = Math.min(this.gridRows - 1, area.maxRow);
            const cStart = Math.max(0, area.minCol);
            const cEnd = Math.min(this.gridCols - 1, area.maxCol);
            for (let r = rStart; r <= rEnd; r++) {
                for (let c = cStart; c <= cEnd; c++) {
                    if (!this.gridMatrix[r][c]) {
                        this.gridMatrix[r][c] = area.id;
                    }
                }
            }
        }
        for (let r = 0; r < this.gridRows; r++) {
            for (let c = 0; c < this.gridCols; c++) {
                if (!this.gridMatrix[r][c]) {
                    const newId = `area${this.areas.size + 1}`;
                    this.areas.set(newId, {
                        id: newId,
                        label: `Box ${this.areas.size + 1}`,
                        minRow: r,
                        maxRow: r,
                        minCol: c,
                        maxCol: c,
                        type: 'note',
                        title: `Box ${this.areas.size + 1}`,
                        content: '',
                        bgColor: '#448aff',
                        borderColor: '#448aff'
                    });
                    this.gridMatrix[r][c] = newId;
                }
            }
        }

        const firstArea = Array.from(this.areas.keys())[0];
        this.selectedAreaId = firstArea || 'area1';
        return true;
    }

    private applyPresetLayout(presetKey: string): void {
        const previousAreas = this.hasUserEditedContent ? Array.from(this.areas.values()) : [];
        this.areas.clear();
        this.activeLayoutKey = presetKey;

        if (presetKey.startsWith('custom-layout:')) {
            const layoutName = presetKey.slice('custom-layout:'.length);
            const customLayout = (this.settings.customLayouts || []).find(l => l.name === layoutName);
            if (customLayout) {
                this.applyCustomLayout(customLayout);
                this.restoreBoxContentAfterSwitch(previousAreas);
                return;
            }
        }

        switch (presetKey) {
            case 'editorial_bento': {
                this.gridRows = 2;
                this.gridCols = 2;
                this.gridMatrix = [
                    ['area1', 'area1'],
                    ['area2', 'area3']
                ];

                const safeSelected = this.selectedText && !/\[!multi-callout/i.test(this.selectedText)
                    ? this.selectedText
                    : '';
                this.areas.set('area1', {
                    id: 'area1', label: 'Spotlight', minRow: 0, maxRow: 0, minCol: 0, maxCol: 1,
                    type: 'info', title: 'Overview Spotlight', content: safeSelected || 'Executive summary or primary callout spanning top row...',
                    bgColor: '#1e1b4b', borderColor: '#818cf8', titleColor: '#c7d2fe', textColor: '#e2e8f0',
                    gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.16) 0%, rgba(168, 85, 247, 0.10) 100%)',
                    iconName: 'sparkles', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px', compact: true
                });
                this.areas.set('area2', {
                    id: 'area2', label: 'Key Insights', minRow: 1, maxRow: 1, minCol: 0, maxCol: 0,
                    type: 'tip', title: 'Key Insights', content: '- Refined palette\n- Balanced spacing',
                    bgColor: '#064e3b', borderColor: '#34d399', titleColor: '#a7f3d0', textColor: '#d1fae5',
                    iconName: 'leaf', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.areas.set('area3', {
                    id: 'area3', label: 'Architecture', minRow: 1, maxRow: 1, minCol: 1, maxCol: 1,
                    type: 'note', title: 'Architecture', content: 'Supporting notes and structured references...',
                    bgColor: '#1e293b', borderColor: '#64748b', titleColor: '#e2e8f0', textColor: '#cbd5e1',
                    iconName: 'layers', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.selectedAreaId = 'area1';
                break;
            }
            case 'studio_workspace': {
                this.gridRows = 3;
                this.gridCols = 3;
                this.gridMatrix = [
                    ['area1', 'area1', 'area1'],
                    ['area2', 'area3', 'area3'],
                    ['area2', 'area3', 'area3']
                ];

                this.areas.set('area1', {
                    id: 'area1', label: 'Top Header', minRow: 0, maxRow: 0, minCol: 0, maxCol: 2,
                    type: 'quote', title: 'Workspace Banner', content: 'Project status, milestone, and active sprint focus...',
                    bgColor: '#0f172a', borderColor: '#38bdf8', titleColor: '#bae6fd', textColor: '#e0f2fe',
                    gradient: 'linear-gradient(90deg, rgba(14, 165, 233, 0.14) 0%, rgba(99, 102, 241, 0.10) 100%)',
                    iconName: 'compass', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.areas.set('area2', {
                    id: 'area2', label: 'Index', minRow: 1, maxRow: 2, minCol: 0, maxCol: 0,
                    type: 'example', title: 'Navigation', content: '- Core Spec\n- API Routes\n- Benchmarks',
                    bgColor: '#18181b', borderColor: '#71717a', titleColor: '#e4e4e7', textColor: '#d4d4d8',
                    font: 'mono', iconName: 'terminal', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.areas.set('area3', {
                    id: 'area3', label: 'Primary Canvas', minRow: 1, maxRow: 2, minCol: 1, maxCol: 2,
                    type: 'note', title: 'Primary Canvas', content: 'Main technical breakdown and architectural notes...',
                    bgColor: '#1e1b4b', borderColor: '#818cf8', titleColor: '#e0e7ff', textColor: '#cbd5e1',
                    iconName: 'layers', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px'
                });
                this.selectedAreaId = 'area1';
                break;
            }
            case 'kpis_trio': {
                this.gridRows = 1;
                this.gridCols = 3;
                this.gridMatrix = [['area1', 'area2', 'area3']];

                this.areas.set('area1', {
                    id: 'area1', label: 'Velocity', minRow: 0, maxRow: 0, minCol: 0, maxCol: 0,
                    type: 'info', title: 'Velocity', content: '**98.4%**\nSprint efficiency',
                    bgColor: '#1e1b4b', borderColor: '#818cf8', titleColor: '#c7d2fe', textColor: '#e2e8f0',
                    iconName: 'sparkles', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.areas.set('area2', {
                    id: 'area2', label: 'Reliability', minRow: 0, maxRow: 0, minCol: 1, maxCol: 1,
                    type: 'success', title: 'Reliability', content: '**99.98%**\nSystem uptime',
                    bgColor: '#064e3b', borderColor: '#34d399', titleColor: '#a7f3d0', textColor: '#d1fae5',
                    iconName: 'check-circle', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.areas.set('area3', {
                    id: 'area3', label: 'Alerts', minRow: 0, maxRow: 0, minCol: 2, maxCol: 2,
                    type: 'warning', title: 'Review Queue', content: '**2 Open**\nPending sign-off',
                    bgColor: '#451a03', borderColor: '#fbbf24', titleColor: '#fde68a', textColor: '#fef3c7',
                    iconName: 'sun', borderWidth: '1px', borderStyle: 'solid', borderRadius: '10px', compact: true
                });
                this.selectedAreaId = 'area1';
                break;
            }
            case 'minimal_quad': {
                this.gridRows = 2;
                this.gridCols = 2;
                this.gridMatrix = [
                    ['area1', 'area2'],
                    ['area3', 'area4']
                ];

                this.areas.set('area1', {
                    id: 'area1', label: 'Slate', minRow: 0, maxRow: 0, minCol: 0, maxCol: 0,
                    type: 'note', title: 'Objectives', content: 'Primary quarterly targets...',
                    bgColor: '#1e293b', borderColor: '#64748b', titleColor: '#e2e8f0', textColor: '#cbd5e1',
                    iconName: 'layers', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px', compact: true
                });
                this.areas.set('area2', {
                    id: 'area2', label: 'Botanical', minRow: 0, maxRow: 0, minCol: 1, maxCol: 1,
                    type: 'tip', title: 'Progress', content: 'Verified deliverables...',
                    bgColor: '#064e3b', borderColor: '#34d399', titleColor: '#a7f3d0', textColor: '#d1fae5',
                    iconName: 'leaf', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px', compact: true
                });
                this.areas.set('area3', {
                    id: 'area3', label: 'Amber', minRow: 1, maxRow: 1, minCol: 0, maxCol: 0,
                    type: 'warning', title: 'Watchlist', content: 'Dependencies & risks...',
                    bgColor: '#451a03', borderColor: '#fbbf24', titleColor: '#fde68a', textColor: '#fef3c7',
                    iconName: 'sun', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px', compact: true
                });
                this.areas.set('area4', {
                    id: 'area4', label: 'Quartz', minRow: 1, maxRow: 1, minCol: 1, maxCol: 1,
                    type: 'quote', title: 'Retrospective', content: 'Team reflections & notes...',
                    bgColor: '#4c0519', borderColor: '#f472b6', titleColor: '#fbcfe8', textColor: '#fce7f3',
                    iconName: 'feather', borderWidth: '1px', borderStyle: 'solid', borderRadius: '12px', compact: true
                });
                this.selectedAreaId = 'area1';
                break;
            }
            default: {
                this.initMatrix(2, 3);
                break;
            }
        }

        this.restoreBoxContentAfterSwitch(previousAreas);
    }

    private restoreBoxContentAfterSwitch(previousAreas: GridAreaBlock[]): void {
        if (previousAreas.length === 0) return;
        const targetAreas = Array.from(this.areas.values());
        targetAreas.forEach((target, idx) => {
            const prev = previousAreas[idx];
            if (!prev) return;
            if (prev.title) {
                target.title = prev.title;
                target.label = prev.title;
            }
            if (prev.content !== undefined) {
                target.content = prev.content;
            }
        });
    }

    private applyCustomLayout(layout: CustomLayout): void {
        this.areas.clear();
        this.gridRows = Math.min(6, Math.max(1, layout.rows));
        this.gridCols = Math.min(6, Math.max(1, layout.cols));

        // Parse gridAreas string: e.g. '"area1 area2" "area1 area3"'
        const rowMatches = layout.gridAreas.match(/"([^"]+)"/g) || [];
        this.gridMatrix = [];

        if (rowMatches.length > 0) {
            for (let r = 0; r < this.gridRows; r++) {
                const rowTokens = (rowMatches[r] ? rowMatches[r].replace(/"/g, '').trim().split(/\s+/) : []);
                const rowArr: string[] = [];
                for (let c = 0; c < this.gridCols; c++) {
                    const token = rowTokens[c] || `area${r * this.gridCols + c + 1}`;
                    rowArr.push(token);
                }
                this.gridMatrix.push(rowArr);
            }
        } else {
            this.initMatrix(this.gridRows, this.gridCols);
            return;
        }

        // Compute unique bounding boxes for each area token
        const areaBounds: Map<string, { minRow: number; maxRow: number; minCol: number; maxCol: number }> = new Map();
        for (let r = 0; r < this.gridRows; r++) {
            for (let c = 0; c < this.gridCols; c++) {
                const id = this.gridMatrix[r][c];
                if (!areaBounds.has(id)) {
                    areaBounds.set(id, { minRow: r, maxRow: r, minCol: c, maxCol: c });
                } else {
                    const b = areaBounds.get(id);
                    if (b) {
                        b.minRow = Math.min(b.minRow, r);
                        b.maxRow = Math.max(b.maxRow, r);
                        b.minCol = Math.min(b.minCol, c);
                        b.maxCol = Math.max(b.maxCol, c);
                    }
                }
            }
        }

        let idx = 1;
        const colorPalette = ['#7c4dff', '#00e676', '#448aff', '#ffab00', '#ff5252', '#00bcd4', '#e040fb'];
        const iconList = ['sparkles', 'flame', 'pencil', 'alert-triangle', 'zap', 'layers', 'bookmark'];
        const typeList = ['info', 'tip', 'note', 'warning', 'danger', 'summary', 'example'];
        const savedBoxesById = new Map<string, CustomLayoutBoxPreset>(
            (layout.boxes || []).map(box => [box.id, box])
        );

        areaBounds.forEach((bounds, areaId) => {
            const saved = savedBoxesById.get(areaId) ?? layout.boxes?.[idx - 1];
            const defaultColor = colorPalette[(idx - 1) % colorPalette.length];
            const defaultIcon = iconList[(idx - 1) % iconList.length];
            const defaultType = typeList[(idx - 1) % typeList.length];

            this.areas.set(areaId, {
                id: areaId,
                label: saved?.label || `Box ${idx}`,
                minRow: bounds.minRow,
                maxRow: bounds.maxRow,
                minCol: bounds.minCol,
                maxCol: bounds.maxCol,
                type: saved?.type || defaultType,
                title: saved?.title ?? `Box ${idx}`,
                content: (idx === 1 && this.selectedText)
                    ? this.selectedText
                    : (saved?.content ?? `Content for Box ${idx}...`),
                bgColor: saved?.bgColor ?? (saved ? undefined : defaultColor),
                borderColor: saved?.borderColor ?? (saved ? undefined : defaultColor),
                titleColor: saved?.titleColor,
                iconColor: saved?.iconColor,
                iconName: saved?.iconName ?? (saved ? undefined : defaultIcon),
                textColor: saved?.textColor,
                linkColor: saved?.linkColor,
                neon: saved?.neon,
                gradient: saved?.gradient,
                font: saved?.font,
                fontSize: saved?.fontSize,
                borderWidth: saved?.borderWidth,
                borderStyle: saved?.borderStyle,
                borderRadius: saved?.borderRadius,
                col: saved?.col,
                compact: saved?.compact,
                center: saved?.center,
                titleCenter: saved?.titleCenter,
                noIcon: saved?.noIcon
            });
            idx++;
        });

        const firstAreaKey = Array.from(this.areas.keys())[0];
        this.selectedAreaId = firstAreaKey || 'area1';
    }

    private initMatrix(rows: number, cols: number): void {
        this.gridRows = Math.min(6, Math.max(1, rows));
        this.gridCols = Math.min(6, Math.max(1, cols));
        this.gridMatrix = [];
        this.areas.clear();

        let areaIdx = 1;
        for (let r = 0; r < this.gridRows; r++) {
            const rowArr: string[] = [];
            for (let c = 0; c < this.gridCols; c++) {
                const areaId = `area${areaIdx}`;
                rowArr.push(areaId);

                this.areas.set(areaId, {
                    id: areaId,
                    label: `Area ${areaIdx}`,
                    minRow: r,
                    maxRow: r,
                    minCol: c,
                    maxCol: c,
                    type: areaIdx % 2 === 0 ? 'tip' : 'note',
                    title: `Box ${areaIdx}`,
                    content: areaIdx === 1 && this.selectedText ? this.selectedText : `Content for Box ${areaIdx}...`,
                    bgColor: areaIdx % 2 === 0 ? '#00e676' : '#448aff',
                    borderColor: areaIdx % 2 === 0 ? '#00e676' : '#448aff',
                    iconName: areaIdx % 2 === 0 ? 'flame' : 'pencil'
                });
                areaIdx++;
            }
            this.gridMatrix.push(rowArr);
        }

        this.selectedAreaId = 'area1';
        this.isDragging = false;
        this.dragStart = null;
        this.dragEnd = null;
    }

    private setGridDimensions(newRows: number, newCols: number): void {
        newRows = Math.min(6, Math.max(1, newRows));
        newCols = Math.min(6, Math.max(1, newCols));
        if (newRows === this.gridRows && newCols === this.gridCols) return;

        const oldMatrix = this.gridMatrix;
        const oldRows = this.gridRows;
        const oldCols = this.gridCols;

        this.gridRows = newRows;
        this.gridCols = newCols;

        const newMatrix: string[][] = [];
        const validAreaIds = new Set<string>();

        let nextAreaNum = this.areas.size + 1;
        for (let r = 0; r < newRows; r++) {
            const rowArr: string[] = [];
            for (let c = 0; c < newCols; c++) {
                if (r < oldRows && c < oldCols && oldMatrix[r] && oldMatrix[r][c] && this.areas.has(oldMatrix[r][c])) {
                    const existingId = oldMatrix[r][c];
                    rowArr.push(existingId);
                    validAreaIds.add(existingId);
                } else {
                    const newId = `area${nextAreaNum++}`;
                    this.areas.set(newId, {
                        id: newId,
                        label: `Area ${newId.replace('area', '')}`,
                        minRow: r,
                        maxRow: r,
                        minCol: c,
                        maxCol: c,
                        type: 'note',
                        title: `Box ${newId.replace('area', '')}`,
                        content: '',
                        bgColor: '#448aff',
                        borderColor: '#448aff',
                        iconName: 'pencil'
                    });
                    rowArr.push(newId);
                    validAreaIds.add(newId);
                }
            }
            newMatrix.push(rowArr);
        }

        this.gridMatrix = newMatrix;

        // Clean up areas that no longer exist in the grid
        for (const id of Array.from(this.areas.keys())) {
            if (!validAreaIds.has(id)) {
                this.areas.delete(id);
            }
        }

        // Recalculate bounding boxes for all remaining areas
        this.areas.forEach((area, areaId) => {
            let minR = 999, maxR = -1, minC = 999, maxC = -1;
            for (let r = 0; r < newRows; r++) {
                for (let c = 0; c < newCols; c++) {
                    if (newMatrix[r][c] === areaId) {
                        if (r < minR) minR = r;
                        if (r > maxR) maxR = r;
                        if (c < minC) minC = c;
                        if (c > maxC) maxC = c;
                    }
                }
            }
            if (maxR !== -1) {
                area.minRow = minR;
                area.maxRow = maxR;
                area.minCol = minC;
                area.maxCol = maxC;
            }
        });

        if (!this.areas.has(this.selectedAreaId)) {
            const firstKey = Array.from(this.areas.keys())[0];
            this.selectedAreaId = firstKey || 'area1';
        }
        this.isDragging = false;
        this.dragStart = null;
        this.dragEnd = null;
    }

    onOpen(): void {
        this.modalEl.addClass('sc-inserter-modal', 'sc-bento-modal');
        this.renderModal();
    }

    private areaToDraft(area: GridAreaBlock): UniversalCalloutDraft {
        return {
            type: area.type || 'note',
            title: area.title || '',
            content: area.content || '',
            bgColor: area.bgColor || '#448aff',
            borderColor: area.borderColor || '#448aff',
            titleColor: area.titleColor || '',
            iconColor: area.iconColor || '',
            textColor: area.textColor || '',
            linkColor: area.linkColor || '',
            neon: area.neon || '',
            gradient: area.gradient || '',
            iconName: area.iconName || this.getDefaultIconForType(area.type),
            font: area.font || '',
            fontSize: area.fontSize ?? 3,
            borderWidth: area.borderWidth || '1px',
            borderStyle: area.borderStyle || 'solid',
            borderRadius: area.borderRadius || '8px',
            colCount: area.col ?? null,
            compact: !!area.compact,
            center: !!area.center,
            titleCenter: !!area.titleCenter,
            noIcon: !!area.noIcon,
            fold: area.fold || ''
        };
    }

    private syncAreaFromDraft(area: GridAreaBlock, d: UniversalCalloutDraft): void {
        area.type = d.type;
        area.title = d.title;
        area.content = d.content;
        area.bgColor = d.bgColor;
        area.borderColor = d.borderColor;
        area.titleColor = d.titleColor;
        area.iconColor = d.iconColor;
        area.textColor = d.textColor;
        area.linkColor = d.linkColor;
        area.neon = d.neon;
        area.gradient = d.gradient || undefined;
        area.iconName = d.iconName;
        area.font = d.font;
        area.fontSize = d.fontSize;
        area.borderWidth = d.borderWidth;
        area.borderStyle = d.borderStyle;
        area.borderRadius = d.borderRadius;
        area.col = d.colCount ?? undefined;
        area.compact = d.compact;
        area.center = d.center;
        area.titleCenter = d.titleCenter;
        area.noIcon = d.noIcon;
        area.fold = d.fold || '';
    }

    private renderModal(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.closeSuggesters();

        const titleText = this.isEditingExisting ? 'Edit Dashboard' : 'Callout Studio';
        const badgeText = this.isEditingExisting
            ? 'Editing Existing'
            : (this.presetLayoutName ? `Preset: ${this.presetLayoutName}` : undefined);

        const header = this.renderStudioHeader(contentEl, {
            icon: 'generative-dashboard',
            title: titleText,
            subtitle: `${this.gridRows}×${this.gridCols} Grid · ${this.areas.size} Boxes`,
            badge: badgeText,
            activeMode: this.editor ? 'multi' : undefined,
            onSwitchMode: this.editor
                ? (mode) => {
                    if (mode === 'single' || mode === 'inline') {
                        this.closeSuggesters();
                        this.close();
                        new InsertCalloutModal(
                            this.app,
                            this.settings,
                            this.editor,
                            undefined,
                            this.pluginInstance,
                            mode === 'inline'
                        ).open();
                    }
                }
                : undefined
        });

        // Sticky Live Dashboard Preview in Header
        const previewStrip = header.createDiv({ cls: 'sc-bento-preview-strip sc-bento-dashboard-preview' });
        this.liveDashboardEl = previewStrip.createDiv({ cls: 'callout sc-live-callout' });
        this.updateLivePreview();

        // Box Selector Pills + Layout / Grid Toggle Bar
        const barRow = header.createDiv({ cls: 'sc-bento-boxbar' });
        const boxPills = barRow.createDiv({ cls: 'sc-bento-box-pills' });
        Array.from(this.areas.values()).forEach((area, idx) => {
            const isActive = !this.isViewingLayoutPicker && area.id === this.selectedAreaId;
            const pill = boxPills.createEl('button', {
                type: 'button',
                text: area.title || `Box ${idx + 1}`,
                cls: `sc-box-pill${isActive ? ' is-active' : ''}`
            });
            pill.onclick = () => {
                this.selectedAreaId = area.id;
                this.isViewingLayoutPicker = false;
                this.renderModal();
            };
        });

        const layoutBtn = barRow.createEl('button', {
            type: 'button',
            cls: `sc-bento-layout-toggle${this.isViewingLayoutPicker ? ' is-active' : ''}`
        });
        const lic = layoutBtn.createSpan({ cls: 'sc-btn-ic' });
        setIcon(lic, this.isViewingLayoutPicker ? 'sliders-horizontal' : 'layout-grid');
        layoutBtn.createSpan({ text: this.isViewingLayoutPicker ? 'Edit Box' : 'Layout / Preset' });
        layoutBtn.onclick = () => {
            this.isViewingLayoutPicker = !this.isViewingLayoutPicker;
            this.renderModal();
        };

        // Scrollable Bento Body (exact same Studio body as Create Callout Studio)
        const body = contentEl.createDiv({ cls: 'sc-bento-body' });

        const activeArea = this.areas.get(this.selectedAreaId);
        if (this.isViewingLayoutPicker || !activeArea) {
            this.renderLayoutPresetsAndCanvas(body);
        } else {
            const grid = body.createDiv({ cls: 'sc-bento-grid' });
            const draft = this.areaToDraft(activeArea);
            this.renderUniversalCalloutBento(grid, draft, {
                settings: this.settings,
                editorRows: 4,
                contentPlaceholder: 'Type box content, [[links]], #tags, or lists...',
                onTitleInput: (nextTitle) => {
                    activeArea.title = nextTitle;
                    this.hasUserEditedContent = true;
                    const activePill = barRow.querySelector('.sc-box-pill.is-active');
                    if (activePill) activePill.textContent = nextTitle || 'Box';
                },
                onChange: () => {
                    this.hasUserEditedContent = true;
                    this.syncAreaFromDraft(activeArea, draft);
                    this.updateLivePreview();
                },
                onTypeChange: (val) => {
                    const nextDraft = this.areaToDraft(activeArea);
                    this.applyPresetToDraft(nextDraft, val, this.settings);
                    this.syncAreaFromDraft(activeArea, nextDraft);
                    this.renderModal();
                }
            });
        }

        // Unified Studio Footer
        if (this.isPresetMode || !this.editor) {
            this.renderStudioFooter(contentEl, {
                leftBtn: this.presetLayoutName.trim()
                    ? {
                        label: 'Save as New',
                        icon: 'bookmark-plus',
                        onClick: () => {
                            new SavePresetDialogModal(this.app, '', async (name, showInCmd) => {
                                this.presetLayoutName = name;
                                const saved = await this.saveCurrentAsPreset(name, showInCmd);
                                if (saved) this.close();
                            }).open();
                        }
                    }
                    : undefined,
                primaryLabel: 'Save Layout Preset',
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
                leftBtn: {
                    label: 'Save as Preset',
                    icon: 'bookmark-plus',
                    onClick: () => {
                        const existingLayout = this.settings.customLayouts?.find(
                            l => l.name.toLowerCase() === (this.presetLayoutName || '').trim().toLowerCase()
                        );
                        new SavePresetDialogModal(
                            this.app,
                            this.presetLayoutName,
                            async (name, showInCmd) => {
                                this.presetLayoutName = name;
                                await this.saveCurrentAsPreset(name, showInCmd);
                                this.renderModal();
                            },
                            { showInCommandPalette: existingLayout?.showInCommandPalette }
                        ).open();
                    }
                },
                primaryLabel: this.isEditingExisting ? 'Update Dashboard Callout' : 'Insert Dashboard Callout',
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

        // 1. Bento Card: Layout Presets Gallery
        const presetsCard = this.createBentoCard(stack, 'Layout Presets', 'line-md-compass-loop');
        if (this.areas.size > 0) {
            const head = presetsCard.querySelector('.sc-bento-card-head');
            if (head) {
                const doneBtn = head.createEl('button', { type: 'button', cls: 'sc-bento-head-action' });
                const ic = doneBtn.createSpan({ cls: 'sc-btn-ic' });
                setIcon(ic, 'sliders-horizontal');
                doneBtn.createSpan({ text: 'Edit Box Content' });
                doneBtn.onclick = () => {
                    this.isViewingLayoutPicker = false;
                    this.renderModal();
                };
            }
        }

        const galleryGrid = presetsCard.createDiv({ cls: 'sc-layout-preset-grid' });
        const presetCards: { key: string; name: string; desc: string; icon: string }[] = [];

        if (this.settings.customLayouts && this.settings.customLayouts.length > 0) {
            this.settings.customLayouts.forEach(layout => {
                const displayMeta = SAVED_LAYOUT_DISPLAY_META[layout.name.toLowerCase()];
                presetCards.push({
                    key: `custom-layout:${layout.name}`,
                    name: displayMeta?.name || layout.name,
                    desc: displayMeta?.desc || `Saved ${layout.cols}×${layout.rows} grid`,
                    icon: displayMeta?.icon || 'bookmark'
                });
            });
        } else {
            presetCards.push(
                { key: 'editorial_bento', name: 'Editorial Bento', desc: 'Spotlight banner & dual tiles', icon: 'sparkles' },
                { key: 'studio_workspace', name: 'Studio Workspace', desc: 'Header, sidebar & canvas', icon: 'layout-dashboard' },
                { key: 'kpis_trio', name: 'Telemetry Trio', desc: '3 balanced metric columns', icon: 'columns' },
                { key: 'minimal_quad', name: 'Minimalist Quad', desc: '2×2 harmonized Bento grid', icon: 'grid' }
            );
        }

        presetCards.forEach(p => {
            const isActive = p.key === this.activeLayoutKey;
            const card = galleryGrid.createEl('button', {
                type: 'button',
                cls: `sc-layout-preset-card${isActive ? ' is-active' : ''}`
            });
            const headRow = card.createDiv({ cls: 'sc-layout-preset-top' });
            const iconDiv = headRow.createSpan({ cls: 'sc-btn-ic sc-layout-preset-ic' });
            setIcon(iconDiv, p.icon);
            headRow.createSpan({ text: p.name, cls: 'sc-layout-preset-name' });
            card.createDiv({ text: p.desc, cls: 'sc-layout-preset-desc' });

            card.onclick = () => {
                this.applyPresetLayout(p.key);
                this.updateLivePreview();
                this.renderModal();
            };
        });

        // 2. Bento Card: Grid Matrix Designer
        const matrixCard = this.createBentoCard(stack, 'Grid Matrix · Drag Across Cells to Merge', 'line-md-grid-3');

        const ctrlRow = matrixCard.createDiv({ cls: 'sc-matrix-toolbar' });
        const dimRow = ctrlRow.createDiv({ cls: 'sc-matrix-dim-row' });

        const colsWrap = dimRow.createDiv({ cls: 'sc-matrix-select-wrap' });
        colsWrap.createSpan({ text: 'Cols', cls: 'sc-bento-sublabel' });
        const colsSelect = colsWrap.createEl('select', { cls: 'sc-bento-select sc-matrix-select' });
        [1, 2, 3, 4, 5, 6].forEach(c => {
            const opt = colsSelect.createEl('option', { value: String(c), text: `${c}` });
            if (c === this.gridCols) opt.selected = true;
        });
        colsSelect.onchange = (e) => {
            const newCols = Number((e.target as HTMLSelectElement).value);
            this.setGridDimensions(this.gridRows, newCols);
            this.renderModal();
        };

        const rowsWrap = dimRow.createDiv({ cls: 'sc-matrix-select-wrap' });
        rowsWrap.createSpan({ text: 'Rows', cls: 'sc-bento-sublabel' });
        const rowsSelect = rowsWrap.createEl('select', { cls: 'sc-bento-select sc-matrix-select' });
        [1, 2, 3, 4, 5, 6].forEach(r => {
            const opt = rowsSelect.createEl('option', { value: String(r), text: `${r}` });
            if (r === this.gridRows) opt.selected = true;
        });
        rowsSelect.onchange = (e) => {
            const newRows = Number((e.target as HTMLSelectElement).value);
            this.setGridDimensions(newRows, this.gridCols);
            this.renderModal();
        };

        const presetWrap = dimRow.createDiv({ cls: 'sc-matrix-select-wrap' });
        presetWrap.createSpan({ text: 'Template', cls: 'sc-bento-sublabel' });
        const presetSelect = presetWrap.createEl('select', { cls: 'sc-bento-select sc-matrix-template-select' });
        presetSelect.createEl('option', { value: '', text: 'Quick load...' });

        if (this.settings.customLayouts && this.settings.customLayouts.length > 0) {
            const customOptGroup = presetSelect.createEl('optgroup', { attr: { label: 'Layout Presets' } });
            this.settings.customLayouts.forEach(l => {
                const displayName = SAVED_LAYOUT_DISPLAY_META[l.name.toLowerCase()]?.name || l.name;
                const opt = customOptGroup.createEl('option', { value: `custom-layout:${l.name}`, text: `${displayName} (${l.cols}×${l.rows})` });
                if (this.activeLayoutKey === `custom-layout:${l.name}`) opt.selected = true;
            });
        } else {
            const stdOptGroup = presetSelect.createEl('optgroup', { attr: { label: 'Curated Layouts' } });
            stdOptGroup.createEl('option', { value: 'editorial_bento', text: 'Editorial Bento (2×2)' });
            stdOptGroup.createEl('option', { value: 'studio_workspace', text: 'Studio Workspace (3×3)' });
            stdOptGroup.createEl('option', { value: 'kpis_trio', text: 'Telemetry Trio (1×3)' });
            stdOptGroup.createEl('option', { value: 'minimal_quad', text: 'Minimalist Quad (2×2)' });
        }

        if (this.activeLayoutKey) {
            Array.from(presetSelect.options).forEach(opt => {
                if (opt.value === this.activeLayoutKey) opt.selected = true;
            });
        }

        presetSelect.onchange = (e) => {
            const val = (e.target as HTMLSelectElement).value;
            if (val) {
                this.applyPresetLayout(val);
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
            const ic = btn.createSpan({ cls: 'sc-btn-ic' });
            setIcon(ic, icon);
            btn.createSpan({ text: label });
            btn.onclick = onClick;
        };

        addMatrixBtn('Merge', 'combine', true, () => {
            this.mergeSelectedCells();
            this.updateLivePreview();
            this.renderModal();
        });
        addMatrixBtn('Split', 'scissors', false, () => {
            this.splitSelectedArea();
            this.updateLivePreview();
            this.renderModal();
        });
        addMatrixBtn('Reset', 'rotate-ccw', false, () => {
            this.initMatrix(this.gridRows, this.gridCols);
            this.updateLivePreview();
            this.renderModal();
        });

        // 3. Interactive Matrix Canvas
        const gridCanvas = matrixCard.createDiv({ cls: 'sc-builder-grid' });
        gridCanvas.setCssProps({
            '--sc-grid-cols': String(this.gridCols),
            '--sc-grid-rows': String(this.gridRows)
        });

        let anchorArea: GridAreaBlock | null = null;
        gridCanvas.onmouseleave = () => { this.isDragging = false; };
        this.modalEl.onmouseup = () => { this.isDragging = false; };

        const uniqueAreas = Array.from(this.areas.values());
        uniqueAreas.forEach(area => {
            const isSelected = area.id === this.selectedAreaId;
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
                    this.selectedAreaId = area.id;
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
                this.selectedAreaId = area.id;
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

    private updateSelectionStyles(canvasEl: HTMLElement): void {
        if (!this.dragStart || !this.dragEnd) return;

        const minR = Math.min(this.dragStart.r, this.dragEnd.r);
        const maxR = Math.max(this.dragStart.r, this.dragEnd.r);
        const minC = Math.min(this.dragStart.c, this.dragEnd.c);
        const maxC = Math.max(this.dragStart.c, this.dragEnd.c);

        Array.from(canvasEl.children).forEach(child => {
            const el = child as HTMLElement;
            const areaId = el.dataset.areaId;
            if (!areaId) return;

            const area = this.areas.get(areaId);
            if (!area) return;

            const inRange = area.minRow >= minR && area.maxRow <= maxR && area.minCol >= minC && area.maxCol <= maxC;
            el.classList.toggle('is-selected', inRange);
        });
    }

    private mergeSelectedCells(): void {
        if (!this.dragStart || !this.dragEnd) return;

        const minR = Math.min(this.dragStart.r, this.dragEnd.r);
        const maxR = Math.max(this.dragStart.r, this.dragEnd.r);
        const minC = Math.min(this.dragStart.c, this.dragEnd.c);
        const maxC = Math.max(this.dragStart.c, this.dragEnd.c);

        const targetAreaId = this.selectedAreaId || this.gridMatrix[minR]?.[minC] || 'area1';
        const targetArea = this.areas.get(targetAreaId);
        if (!targetArea) return;

        // Use a temporary sentinel ID so partial overlaps can never collide with remaining areas
        const mergeSentinelId = '__merge_target__';
        this.areas.set(mergeSentinelId, { ...targetArea });

        for (let r = minR; r <= maxR; r++) {
            for (let c = minC; c <= maxC; c++) {
                this.gridMatrix[r][c] = mergeSentinelId;
            }
        }

        this.selectedAreaId = mergeSentinelId;
        this.normalizeMatrix(mergeSentinelId);
        this.dragStart = null;
        this.dragEnd = null;
    }

    private splitSelectedArea(): void {
        const activeArea = this.areas.get(this.selectedAreaId);
        if (!activeArea) return;

        const firstCellId = `area_temp_${activeArea.minRow}_${activeArea.minCol}`;
        for (let r = activeArea.minRow; r <= activeArea.maxRow; r++) {
            for (let c = activeArea.minCol; c <= activeArea.maxCol; c++) {
                this.gridMatrix[r][c] = `area_temp_${r}_${c}`;
            }
        }
        this.areas.delete(this.selectedAreaId);
        this.normalizeMatrix(firstCellId);
        this.dragStart = null;
        this.dragEnd = null;
    }

    private normalizeMatrix(preferredOldId?: string): void {
        const newAreas = new Map<string, GridAreaBlock>();
        const nextMatrix: string[][] = Array.from({ length: this.gridRows }, (): string[] => Array<string>(this.gridCols).fill(''));
        const visited: boolean[][] = Array.from({ length: this.gridRows }, (): boolean[] => Array<boolean>(this.gridCols).fill(false));
        const usedPrevBlocks = new Set<string>();
        const targetOldId = preferredOldId || this.selectedAreaId;
        let nextSelectedId = '';
        let areaIdx = 1;

        for (let r = 0; r < this.gridRows; r++) {
            for (let c = 0; c < this.gridCols; c++) {
                if (visited[r][c]) continue;

                const oldId = this.gridMatrix[r][c];
                let maxC = c;
                while (maxC + 1 < this.gridCols && !visited[r][maxC + 1] && this.gridMatrix[r][maxC + 1] === oldId) {
                    maxC++;
                }

                let maxR = r;
                while (maxR + 1 < this.gridRows) {
                    let rowMatches = true;
                    for (let j = c; j <= maxC; j++) {
                        if (visited[maxR + 1][j] || this.gridMatrix[maxR + 1][j] !== oldId) {
                            rowMatches = false;
                            break;
                        }
                    }
                    if (!rowMatches) break;
                    maxR++;
                }

                const newId = `area${areaIdx}`;
                const rawPrev = !usedPrevBlocks.has(oldId) ? this.areas.get(oldId) : undefined;
                if (rawPrev) usedPrevBlocks.add(oldId);

                const isEven = areaIdx % 2 === 0;
                newAreas.set(newId, {
                    ...(rawPrev || {}),
                    id: newId,
                    label: `Area ${areaIdx}`,
                    minRow: r,
                    maxRow: maxR,
                    minCol: c,
                    maxCol: maxC,
                    type: rawPrev?.type || (isEven ? 'tip' : 'note'),
                    title: rawPrev?.title || `Box ${areaIdx}`,
                    content: rawPrev?.content || (areaIdx === 1 ? (this.selectedText || 'Content for Box 1...') : `Content for Box ${areaIdx}...`),
                    bgColor: rawPrev?.bgColor || (isEven ? '#00e676' : '#448aff'),
                    borderColor: rawPrev?.borderColor || (isEven ? '#00e676' : '#448aff'),
                    iconName: rawPrev?.iconName || (isEven ? 'flame' : 'pencil')
                });

                for (let i = r; i <= maxR; i++) {
                    for (let j = c; j <= maxC; j++) {
                        visited[i][j] = true;
                        nextMatrix[i][j] = newId;
                    }
                }

                if (oldId === targetOldId && !nextSelectedId) {
                    nextSelectedId = newId;
                }
                areaIdx++;
            }
        }

        this.gridMatrix = nextMatrix;
        this.areas = newAreas;
        this.selectedAreaId = nextSelectedId || (this.areas.has(this.selectedAreaId) ? this.selectedAreaId : 'area1');
    }

    // ==========================================
    // LIVE STICKY DASHBOARD PREVIEW & MARKDOWN OUTPUT
    private updateLivePreview(targetEl?: HTMLElement): void {
        const el = targetEl || this.liveDashboardEl;
        if (!el) return;

        el.empty();
        el.addClass('sc-dashboard-preview-host');

        const outerCallout = el.createDiv({ cls: 'callout sc-dashboard-preview-outer' });
        outerCallout.setAttribute('data-callout', 'multi-callout');

        const grid = outerCallout.createDiv({ cls: 'sc-dashboard-preview-grid' });
        grid.setCssProps({ '--sc-grid-cols': String(this.gridCols) });

        const component = this.resetPreviewComponent();
        const uniqueAreas = Array.from(this.areas.values());
        uniqueAreas.forEach((area, idx) => {
            const isSelected = area.id === this.selectedAreaId;
            const styleObj = this.draftToCalloutStyle(this.areaToDraft(area));

            const defaultListContent = '- Item 1\n- Item 2\n- Item 3\n- Item 4\n- Item 5\n- Item 6';
            const rawContent = area.content
                ? area.content
                : (area.col && area.col > 1 ? defaultListContent : `Main featured section for ${area.title || `Box ${idx + 1}`}...`);

            renderUnifiedCalloutNode({
                app: this.app,
                component,
                container: grid,
                style: styleObj,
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
                    this.selectedAreaId = area.id;
                    this.updateLivePreview();
                    this.renderModal();
                }
            });
        });
    }

    private insertCalloutIntoEditor(): void {
        let multiMarkdown = `> [!multi-callout]\n>\n`;

        const uniqueAreas = Array.from(this.areas.values());
        uniqueAreas.forEach((area, idx) => {
            const colStart = area.minCol + 1;
            const colEnd = area.maxCol + 1;
            const rowStart = area.minRow + 1;
            const rowEnd = area.maxRow + 1;

            const posToken = (colEnd > colStart || rowEnd > rowStart)
                ? `${colStart}-${colEnd}:${this.gridCols}:${rowStart}-${rowEnd}`
                : `${colStart}:${this.gridCols}:${rowStart}`;

            const serialized = serializeMetadata(this.draftToCalloutConfig(this.areaToDraft(area), this.settings));
            const metaParams = serialized ? `${posToken}, ${serialized}` : posToken;
            const foldToken = normalizeCalloutFold(area.fold);

            const subHeader = `>> [!${area.type || 'note'}]${foldToken} (${metaParams}) ${area.title || `Box ${idx + 1}`}\n`;
            const subLines = (area.content || '')
                .split('\n')
                .map(line => `>> ${line}`)
                .join('\n');

            multiMarkdown += `${subHeader}${subLines}\n>\n`;
        });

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

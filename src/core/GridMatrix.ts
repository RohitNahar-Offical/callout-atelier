/**
 * Pure Grid Matrix & Dashboard Area Block engine (zero Obsidian imports).
 * Extracted from MultiColumnBuilderModal for unit-testable grid math and layout round-trips.
 */

import { DEFAULT_STANDARD_STYLES, resolveCalloutType } from '../constants';
import { CalloutDraft, CalloutFold, CustomLayout, CustomLayoutBoxPreset } from '../types';

export interface GridAreaBlock {
    id: string;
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

export interface GridAreaBounds {
    id: string;
    minRow: number;
    maxRow: number;
    minCol: number;
    maxCol: number;
}

export interface GridState {
    rows: number;
    cols: number;
    matrix: string[][];
    areas: GridAreaBlock[];
    selectedAreaId: string;
}

const DEFAULT_BOX_PALETTE = ['#7c4dff', '#00e676', '#448aff', '#ffab00', '#ff5252', '#00bcd4', '#e040fb'];
const DEFAULT_BOX_ICONS = ['sparkles', 'flame', 'pencil', 'alert-triangle', 'zap', 'layers', 'bookmark'];
const DEFAULT_BOX_TYPES = ['info', 'tip', 'note', 'warning', 'danger', 'summary', 'example'];

function defaultIconForType(type?: string): string {
    const canonical = resolveCalloutType(type || 'note');
    return DEFAULT_STANDARD_STYLES[canonical]?.icon || 'pencil';
}

function clampGridDim(val: number): number {
    if (!Number.isFinite(val)) return 1;
    return Math.min(6, Math.max(1, Math.round(val)));
}

/**
 * Parses a CSS `grid-template-areas` string (e.g. `'"area1 area1" "area2 area3"'`)
 * into unique ordered bounding boxes.
 */
export function parseGridAreasBounds(gridAreas: string): GridAreaBounds[] {
    const rowMatches = (gridAreas || '').match(/"([^"]+)"/g) || [];
    const boundsMap = new Map<string, GridAreaBounds>();

    rowMatches.forEach((rowStr, rIdx) => {
        const tokens = rowStr.replace(/"/g, '').trim().split(/\s+/);
        tokens.forEach((token, cIdx) => {
            if (!token) return;
            const existing = boundsMap.get(token);
            if (!existing) {
                boundsMap.set(token, {
                    id: token,
                    minRow: rIdx,
                    maxRow: rIdx,
                    minCol: cIdx,
                    maxCol: cIdx
                });
            } else {
                existing.minRow = Math.min(existing.minRow, rIdx);
                existing.maxRow = Math.max(existing.maxRow, rIdx);
                existing.minCol = Math.min(existing.minCol, cIdx);
                existing.maxCol = Math.max(existing.maxCol, cIdx);
            }
        });
    });

    return Array.from(boundsMap.values());
}

/**
 * Returns true if the active grid dimensions and area bounding boxes still match `layout`
 * (allowing `(layoutName)` to be preserved without emitting colliding `posToken`s).
 */
export function doesGridMatchLayout(
    cols: number,
    rows: number,
    areas: ReadonlyArray<GridAreaBlock>,
    layout: CustomLayout
): boolean {
    if (!layout || layout.cols !== cols || layout.rows !== rows) return false;
    const expectedBounds = parseGridAreasBounds(layout.gridAreas);
    if (expectedBounds.length === 0 || expectedBounds.length !== areas.length) return false;

    for (let i = 0; i < expectedBounds.length; i++) {
        const exp = expectedBounds[i];
        const actual = areas[i];
        if (
            actual.minRow !== exp.minRow ||
            actual.maxRow !== exp.maxRow ||
            actual.minCol !== exp.minCol ||
            actual.maxCol !== exp.maxCol
        ) {
            return false;
        }
    }
    return true;
}

/**
 * Initializes a uniform `rows × cols` grid matrix with 1×1 areas.
 */
export function initGridMatrix(rows: number, cols: number, initialContent = ''): GridState {
    const gridRows = clampGridDim(rows);
    const gridCols = clampGridDim(cols);
    const matrix: string[][] = [];
    const areas: GridAreaBlock[] = [];

    let areaIdx = 1;
    for (let r = 0; r < gridRows; r++) {
        const rowArr: string[] = [];
        for (let c = 0; c < gridCols; c++) {
            const areaId = `area${areaIdx}`;
            rowArr.push(areaId);
            const isEven = areaIdx % 2 === 0;
            areas.push({
                id: areaId,
                label: `Area ${areaIdx}`,
                minRow: r,
                maxRow: r,
                minCol: c,
                maxCol: c,
                type: isEven ? 'tip' : 'note',
                title: `Box ${areaIdx}`,
                content: areaIdx === 1 && initialContent ? initialContent : `Content for Box ${areaIdx}...`,
                bgColor: isEven ? '#00e676' : '#448aff',
                borderColor: isEven ? '#00e676' : '#448aff',
                iconName: isEven ? 'flame' : 'pencil'
            });
            areaIdx++;
        }
        matrix.push(rowArr);
    }

    return {
        rows: gridRows,
        cols: gridCols,
        matrix,
        areas,
        selectedAreaId: 'area1'
    };
}

/**
 * Resizes an existing grid matrix to `newRows × newCols`, preserving surviving areas
 * and filling newly exposed cells with fresh 1×1 areas.
 */
export function resizeGridMatrix(state: GridState, newRows: number, newCols: number): GridState {
    const nextRows = clampGridDim(newRows);
    const nextCols = clampGridDim(newCols);
    if (nextRows === state.rows && nextCols === state.cols) {
        return {
            rows: state.rows,
            cols: state.cols,
            matrix: state.matrix.map(r => [...r]),
            areas: state.areas.map(a => ({ ...a })),
            selectedAreaId: state.selectedAreaId
        };
    }

    const areaMap = new Map<string, GridAreaBlock>(state.areas.map(a => [a.id, { ...a }]));
    const nextMatrix: string[][] = [];
    const validAreaIds = new Set<string>();
    let maxAreaNum = 0;
    for (const key of areaMap.keys()) {
        const match = /^area(\d+)$/.exec(key);
        if (match) {
            const num = parseInt(match[1], 10);
            if (num > maxAreaNum) maxAreaNum = num;
        }
    }
    let nextAreaNum = maxAreaNum + 1;

    for (let r = 0; r < nextRows; r++) {
        const rowArr: string[] = [];
        for (let c = 0; c < nextCols; c++) {
            const existingId = r < state.rows && c < state.cols ? state.matrix[r]?.[c] : undefined;
            if (existingId && areaMap.has(existingId)) {
                rowArr.push(existingId);
                validAreaIds.add(existingId);
            } else {
                while (areaMap.has(`area${nextAreaNum}`)) {
                    nextAreaNum++;
                }
                const newId = `area${nextAreaNum++}`;
                const num = newId.replace('area', '');
                areaMap.set(newId, {
                    id: newId,
                    label: `Area ${num}`,
                    minRow: r,
                    maxRow: r,
                    minCol: c,
                    maxCol: c,
                    type: 'note',
                    title: `Box ${num}`,
                    content: '',
                    bgColor: '#448aff',
                    borderColor: '#448aff',
                    iconName: 'pencil'
                });
                rowArr.push(newId);
                validAreaIds.add(newId);
            }
        }
        nextMatrix.push(rowArr);
    }

    const survivingAreas: GridAreaBlock[] = [];
    for (const [id, area] of areaMap) {
        if (!validAreaIds.has(id)) continue;
        let minR = 999;
        let maxR = -1;
        let minC = 999;
        let maxC = -1;
        for (let r = 0; r < nextRows; r++) {
            for (let c = 0; c < nextCols; c++) {
                if (nextMatrix[r][c] === id) {
                    if (r < minR) minR = r;
                    if (r > maxR) maxR = r;
                    if (c < minC) minC = c;
                    if (c > maxC) maxC = c;
                }
            }
        }
        if (maxR !== -1) {
            survivingAreas.push({
                ...area,
                minRow: minR,
                maxRow: maxR,
                minCol: minC,
                maxCol: maxC
            });
        }
    }

    const nextSelected = validAreaIds.has(state.selectedAreaId)
        ? state.selectedAreaId
        : (survivingAreas[0]?.id || 'area1');

    return {
        rows: nextRows,
        cols: nextCols,
        matrix: nextMatrix,
        areas: survivingAreas,
        selectedAreaId: nextSelected
    };
}

/**
 * Normalizes a raw grid matrix via maximal-rectangle decomposition into sequential `area1..areaN` blocks.
 */
export function normalizeGridMatrix(
    matrix: string[][],
    areas: ReadonlyArray<GridAreaBlock> | Map<string, GridAreaBlock>,
    rows: number,
    cols: number,
    preferredOldId?: string,
    initialContent = ''
): GridState {
    const gridRows = clampGridDim(rows);
    const gridCols = clampGridDim(cols);
    const prevMap = areas instanceof Map
        ? areas
        : new Map<string, GridAreaBlock>(areas.map(a => [a.id, a]));

    const nextMatrix: string[][] = Array.from({ length: gridRows }, () => Array<string>(gridCols).fill(''));
    const visited: boolean[][] = Array.from({ length: gridRows }, () => Array<boolean>(gridCols).fill(false));
    const nextAreas: GridAreaBlock[] = [];
    const usedPrevBlocks = new Set<string>();
    let nextSelectedId = '';
    let areaIdx = 1;

    for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
            if (visited[r][c]) continue;

            const oldId = matrix[r]?.[c] || '';
            let maxC = c;
            while (maxC + 1 < gridCols && !visited[r][maxC + 1] && (matrix[r]?.[maxC + 1] || '') === oldId) {
                maxC++;
            }

            let maxR = r;
            while (maxR + 1 < gridRows) {
                let rowMatches = true;
                for (let j = c; j <= maxC; j++) {
                    if (visited[maxR + 1][j] || (matrix[maxR + 1]?.[j] || '') !== oldId) {
                        rowMatches = false;
                        break;
                    }
                }
                if (!rowMatches) break;
                maxR++;
            }

            const newId = `area${areaIdx}`;
            const rawPrev = !usedPrevBlocks.has(oldId) ? prevMap.get(oldId) : undefined;
            if (rawPrev) usedPrevBlocks.add(oldId);

            const isEven = areaIdx % 2 === 0;
            nextAreas.push({
                ...(rawPrev || {}),
                id: newId,
                label: `Area ${areaIdx}`,
                minRow: r,
                maxRow: maxR,
                minCol: c,
                maxCol: maxC,
                type: rawPrev?.type || (isEven ? 'tip' : 'note'),
                title: rawPrev?.title || `Box ${areaIdx}`,
                content: rawPrev?.content ?? (areaIdx === 1 ? (initialContent || 'Content for Box 1...') : `Content for Box ${areaIdx}...`),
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

            if (preferredOldId && oldId === preferredOldId && !nextSelectedId) {
                nextSelectedId = newId;
            }
            areaIdx++;
        }
    }

    return {
        rows: gridRows,
        cols: gridCols,
        matrix: nextMatrix,
        areas: nextAreas,
        selectedAreaId: nextSelectedId || (nextAreas[0]?.id || 'area1')
    };
}

/**
 * Merges a rectangular cell selection `[start..end]` into a single area block and normalizes the matrix.
 */
export function mergeGridCells(
    state: GridState,
    start: { r: number; c: number },
    end: { r: number; c: number },
    targetAreaId?: string
): GridState {
    const minR = Math.max(0, Math.min(start.r, end.r));
    const maxR = Math.min(state.rows - 1, Math.max(start.r, end.r));
    const minC = Math.max(0, Math.min(start.c, end.c));
    const maxC = Math.min(state.cols - 1, Math.max(start.c, end.c));

    const chosenId = targetAreaId || state.selectedAreaId || state.matrix[minR]?.[minC] || 'area1';
    const targetArea = state.areas.find(a => a.id === chosenId) || state.areas[0];
    if (!targetArea) return state;

    const mergeSentinelId = '__merge_target__';
    const nextMatrix = state.matrix.map(r => [...r]);
    for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
            nextMatrix[r][c] = mergeSentinelId;
        }
    }

    const areaMap = new Map<string, GridAreaBlock>(state.areas.map(a => [a.id, { ...a }]));
    areaMap.set(mergeSentinelId, { ...targetArea });

    return normalizeGridMatrix(nextMatrix, areaMap, state.rows, state.cols, mergeSentinelId);
}

/**
 * Splits a merged area back into individual 1×1 cells and normalizes the matrix.
 */
export function splitGridArea(state: GridState, areaId?: string): GridState {
    const targetId = areaId || state.selectedAreaId;
    const activeArea = state.areas.find(a => a.id === targetId);
    if (!activeArea) return state;

    const firstCellId = `area_temp_${activeArea.minRow}_${activeArea.minCol}`;
    const nextMatrix = state.matrix.map(r => [...r]);
    for (let r = activeArea.minRow; r <= activeArea.maxRow; r++) {
        for (let c = activeArea.minCol; c <= activeArea.maxCol; c++) {
            nextMatrix[r][c] = `area_temp_${r}_${c}`;
        }
    }

    const remaining = state.areas.filter(a => a.id !== targetId);
    return normalizeGridMatrix(nextMatrix, remaining, state.rows, state.cols, firstCellId);
}

/**
 * Converts a saved `CustomLayout` into an interactive `GridState`.
 */
export function layoutToGridState(layout: CustomLayout, selectedText = ''): GridState {
    const gridRows = clampGridDim(layout.rows);
    const gridCols = clampGridDim(layout.cols);

    const rowMatches = (layout.gridAreas || '').match(/"([^"]+)"/g) || [];
    if (rowMatches.length === 0) {
        return initGridMatrix(gridRows, gridCols, selectedText);
    }

    const matrix: string[][] = [];
    for (let r = 0; r < gridRows; r++) {
        const rowTokens = rowMatches[r] ? rowMatches[r].replace(/"/g, '').trim().split(/\s+/) : [];
        const rowArr: string[] = [];
        for (let c = 0; c < gridCols; c++) {
            rowArr.push(rowTokens[c] || `area${r * gridCols + c + 1}`);
        }
        matrix.push(rowArr);
    }

    const areaBounds = new Map<string, GridAreaBounds>();
    for (let r = 0; r < gridRows; r++) {
        for (let c = 0; c < gridCols; c++) {
            const id = matrix[r][c];
            const existing = areaBounds.get(id);
            if (!existing) {
                areaBounds.set(id, { id, minRow: r, maxRow: r, minCol: c, maxCol: c });
            } else {
                existing.minRow = Math.min(existing.minRow, r);
                existing.maxRow = Math.max(existing.maxRow, r);
                existing.minCol = Math.min(existing.minCol, c);
                existing.maxCol = Math.max(existing.maxCol, c);
            }
        }
    }

    const savedBoxesById = new Map<string, CustomLayoutBoxPreset>(
        (layout.boxes || []).map(box => [box.id, box])
    );

    const areas: GridAreaBlock[] = [];
    let idx = 1;
    areaBounds.forEach((bounds, areaId) => {
        const saved = savedBoxesById.get(areaId) ?? layout.boxes?.[idx - 1];
        const defaultColor = DEFAULT_BOX_PALETTE[(idx - 1) % DEFAULT_BOX_PALETTE.length];
        const defaultIcon = DEFAULT_BOX_ICONS[(idx - 1) % DEFAULT_BOX_ICONS.length];
        const defaultType = DEFAULT_BOX_TYPES[(idx - 1) % DEFAULT_BOX_TYPES.length];

        areas.push({
            id: areaId,
            label: saved?.label || `Box ${idx}`,
            minRow: bounds.minRow,
            maxRow: bounds.maxRow,
            minCol: bounds.minCol,
            maxCol: bounds.maxCol,
            type: saved?.type || defaultType,
            title: saved?.title ?? `Box ${idx}`,
            content: idx === 1 && selectedText
                ? selectedText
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

    return {
        rows: gridRows,
        cols: gridCols,
        matrix,
        areas,
        selectedAreaId: areas[0]?.id || 'area1'
    };
}

/**
 * Serializes a `GridState` back into a persistable `CustomLayout`.
 */
export function gridStateToLayout(
    state: GridState,
    name: string,
    showInCommandPalette = false
): CustomLayout {
    const areaRows: string[] = [];
    for (let r = 0; r < state.rows; r++) {
        const rowTokens: string[] = [];
        for (let c = 0; c < state.cols; c++) {
            rowTokens.push(state.matrix[r]?.[c] || `area${r * state.cols + c + 1}`);
        }
        areaRows.push(`"${rowTokens.join(' ')}"`);
    }

    const boxes: CustomLayoutBoxPreset[] = state.areas.map((area) => {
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

    return {
        name,
        cols: state.cols,
        rows: state.rows,
        gridAreas: areaRows.join(' '),
        boxes,
        showInCommandPalette
    };
}

/**
 * Converts a `CustomLayoutBoxPreset` or `GridAreaBlock` into a canonical `CalloutDraft`.
 */
export function boxPresetToDraft(
    box: CustomLayoutBoxPreset | GridAreaBlock,
    fallbackType = 'note'
): CalloutDraft {
    const type = box.type || fallbackType;
    const fold = 'fold' in box ? box.fold : undefined;
    return {
        type,
        title: box.title || '',
        content: box.content || '',
        bgColor: box.bgColor || '#448aff',
        borderColor: box.borderColor || '#448aff',
        titleColor: box.titleColor || '',
        iconColor: box.iconColor || '',
        textColor: box.textColor || '',
        linkColor: box.linkColor || '',
        neon: box.neon || '',
        gradient: box.gradient || '',
        iconName: box.iconName || defaultIconForType(type),
        font: box.font || '',
        fontSize: box.fontSize ?? 3,
        borderWidth: box.borderWidth || '1px',
        borderStyle: box.borderStyle || 'solid',
        borderRadius: box.borderRadius || '8px',
        colCount: box.col ?? null,
        compact: Boolean(box.compact),
        center: Boolean(box.center),
        titleCenter: Boolean(box.titleCenter),
        noIcon: Boolean(box.noIcon),
        fold: fold || ''
    };
}

/**
 * Converts a `CalloutDraft` into a `CustomLayoutBoxPreset` for layout persistence.
 */
export function draftToBoxPreset(
    draft: CalloutDraft,
    id: string,
    label?: string
): CustomLayoutBoxPreset {
    const box: CustomLayoutBoxPreset = {
        id,
        label: label || draft.title || id,
        type: draft.type,
        title: draft.title,
        content: draft.content
    };
    if (draft.bgColor) box.bgColor = draft.bgColor;
    if (draft.borderColor) box.borderColor = draft.borderColor;
    if (draft.titleColor) box.titleColor = draft.titleColor;
    if (draft.iconColor) box.iconColor = draft.iconColor;
    if (draft.iconName) box.iconName = draft.iconName;
    if (draft.textColor) box.textColor = draft.textColor;
    if (draft.linkColor) box.linkColor = draft.linkColor;
    if (draft.neon) box.neon = draft.neon;
    if (draft.gradient) box.gradient = draft.gradient;
    if (draft.font) box.font = draft.font;
    if (draft.fontSize !== undefined) box.fontSize = draft.fontSize;
    if (draft.borderWidth) box.borderWidth = draft.borderWidth;
    if (draft.borderStyle) box.borderStyle = draft.borderStyle;
    if (draft.borderRadius) box.borderRadius = draft.borderRadius;
    if (draft.colCount !== null && draft.colCount !== undefined) box.col = draft.colCount;
    if (draft.compact) box.compact = true;
    if (draft.center) box.center = true;
    if (draft.titleCenter) box.titleCenter = true;
    if (draft.noIcon) box.noIcon = true;
    return box;
}

export function areaToDraft(area: GridAreaBlock): CalloutDraft {
    return boxPresetToDraft(area, 'note');
}

export function applyDraftToArea(area: GridAreaBlock, draft: CalloutDraft): GridAreaBlock {
    area.type = draft.type;
    area.title = draft.title;
    area.content = draft.content;
    area.bgColor = draft.bgColor;
    area.borderColor = draft.borderColor;
    area.titleColor = draft.titleColor;
    area.iconColor = draft.iconColor;
    area.textColor = draft.textColor;
    area.linkColor = draft.linkColor;
    area.neon = draft.neon;
    area.gradient = draft.gradient || undefined;
    area.iconName = draft.iconName;
    area.font = draft.font;
    area.fontSize = draft.fontSize;
    area.borderWidth = draft.borderWidth;
    area.borderStyle = draft.borderStyle;
    area.borderRadius = draft.borderRadius;
    area.col = draft.colCount ?? undefined;
    area.compact = draft.compact;
    area.center = draft.center;
    area.titleCenter = draft.titleCenter;
    area.noIcon = draft.noIcon;
    area.fold = draft.fold || '';
    return area;
}

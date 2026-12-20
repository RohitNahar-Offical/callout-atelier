/**
 * Studio Color Controls, HSV Board, Multi-Stop Gradient Studio, and WCAG Contrast Guard.
 * Strictly uses `setCssProps` + CSS custom properties (no inline `.style.*` or `!important`).
 */

import { setIcon } from 'obsidian';
import { CalloutDraft, SpecialCalloutsSettings } from '../types';
import { resolveColor } from '../utils';
import {
    EXTRA_STOP_CYCLE,
    GRADIENT_MIX_PRESETS,
    GradientMode,
    PaletteEntry,
    adjustColorForContrast,
    composeGradientCss,
    contrastRatio,
    estimateEffectiveBg,
    hexToHsv,
    hsvToHex,
    parseGradientCss,
    pickReadableTextColor,
    serializeGradientValue
} from '../utils/colorMath';

export type { PaletteEntry };

export type ColorFieldKey =
    | 'bgColor'
    | 'borderColor'
    | 'titleColor'
    | 'iconColor'
    | 'textColor'
    | 'linkColor'
    | 'neon';

export interface ColorFieldSpec {
    key: ColorFieldKey;
    label: string;
    defaultColor: string;
    fallback?: string;
    placeholder?: string;
}

export const BENTO_COLOR_SPECS: ReadonlyArray<ColorFieldSpec> = [
    { key: 'bgColor', label: 'Background Tint', defaultColor: '#448aff' },
    { key: 'borderColor', label: 'Border Color', defaultColor: '#448aff' },
    { key: 'titleColor', label: 'Title Color', defaultColor: '#ffffff' },
    { key: 'iconColor', label: 'Icon Color', defaultColor: '#ffffff' },
    { key: 'textColor', label: 'Body Text', defaultColor: '#ffffff' },
    { key: 'linkColor', label: 'Link Color', defaultColor: '#3498db' },
    { key: 'neon', label: 'Neon Glow', defaultColor: '#00f2ff', placeholder: 'Off' }
];

export interface CompactColorRowOptions {
    label: string;
    value: string;
    defaultColor: string;
    placeholder?: string;
    palette?: PaletteEntry[];
    stacked?: boolean;
    boardHost?: HTMLElement;
    onChange: (val: string) => void;
}

export interface CompactColorRowHandle {
    textInput: HTMLInputElement;
    setValue: (val: string) => void;
}

export function buildPaletteEntries(settings: SpecialCalloutsSettings): Array<{ name: string; color: string }> {
    const entries: Array<{ name: string; color: string }> = [];
    for (const [k, v] of Object.entries(settings.standardColors || {})) {
        entries.push({ name: k, color: v });
    }
    for (const c of settings.customColors || []) {
        if (c.name && c.hex) entries.push({ name: c.name, color: c.hex });
    }
    return entries;
}

function lookupPaletteColor(raw: string, palette?: PaletteEntry[]): string {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    const match = palette?.find(p => p.name.toLowerCase() === trimmed.toLowerCase());
    return match?.color || match?.hex || trimmed;
}

/**
 * Manages expandable HSV color pickers, the Gradient Studio drawer, and WCAG Contrast Guard UI.
 */
export class ColorControls {
    private activeBoardHost: HTMLElement | null = null;
    private activeSwatchBtn: HTMLElement | null = null;
    private activeBoardSync: ((val: string) => void) | null = null;

    resetActiveBoardRefs(): void {
        this.activeBoardHost = null;
        this.activeSwatchBtn = null;
        this.activeBoardSync = null;
    }

    closeCurrentBoard(): void {
        if (this.activeBoardHost) {
            this.activeBoardHost.empty();
            this.activeBoardHost.removeClass('is-open');
            this.activeBoardHost = null;
        }
        if (this.activeSwatchBtn) {
            this.activeSwatchBtn.removeClass('is-open');
            this.activeSwatchBtn = null;
        }
        this.activeBoardSync = null;
    }

    private scrollBoardIntoView(boardEl: HTMLElement): void {
        const win = boardEl.ownerDocument.defaultView ?? window;
        win.requestAnimationFrame(() => {
            if (!boardEl.isConnected) return;
            boardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
    }

    renderVisualColorBoard(
        boardHost: HTMLElement,
        opts: {
            value: string;
            defaultColor: string;
            palette?: PaletteEntry[];
            heading?: string;
            onClose?: () => void;
            onPick: (val: string) => void;
        }
    ): (val: string) => void {
        if (opts.heading) {
            const bar = boardHost.createDiv({ cls: 'sc-vcp-head' });
            bar.createSpan({ text: opts.heading, cls: 'sc-vcp-head-title' });
            if (opts.onClose) {
                const closeX = bar.createEl('button', { type: 'button', cls: 'sc-vcp-close', title: 'Close picker' });
                setIcon(closeX, 'x');
                closeX.onclick = opts.onClose;
            }
        }

        const resolvedInit = lookupPaletteColor(opts.value, opts.palette);
        const currentHex = /^#[0-9a-fA-F]{6}$/.test(resolvedInit) ? resolvedInit : opts.defaultColor;
        const hsv = hexToHsv(currentHex);

        const boardWrap = boardHost.createDiv({ cls: 'sc-vcp' });
        const svBoard = boardWrap.createDiv({ cls: 'sc-vcp-board' });
        const svThumb = svBoard.createDiv({ cls: 'sc-vcp-thumb' });

        const rightCol = boardWrap.createDiv({ cls: 'sc-vcp-side' });
        const hueSlider = rightCol.createEl('input', { type: 'range', cls: 'sc-vcp-hue' });
        hueSlider.min = '0';
        hueSlider.max = '360';
        hueSlider.value = String(hsv.h);

        const syncBoardVisuals = () => {
            const hueColor = hsvToHex(hsv.h, 100, 100);
            const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
            svBoard.setCssProps({ '--sc-vcp-hue': hueColor });
            svThumb.setCssProps({
                '--sc-vcp-x': `${hsv.s}%`,
                '--sc-vcp-y': `${100 - hsv.v}%`,
                '--sc-vcp-active': hex
            });
        };
        syncBoardVisuals();

        const updateSvFromPointer = (e: PointerEvent) => {
            const rect = svBoard.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
            hsv.s = Math.round(nx * 100);
            hsv.v = Math.round((1 - ny) * 100);
            const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
            syncBoardVisuals();
            opts.onPick(hex);
        };

        svBoard.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            svBoard.setPointerCapture(e.pointerId);
            updateSvFromPointer(e);
        });
        svBoard.addEventListener('pointermove', (e) => {
            if (e.buttons === 1) updateSvFromPointer(e);
        });

        hueSlider.addEventListener('input', () => {
            hsv.h = parseInt(hueSlider.value, 10);
            const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
            syncBoardVisuals();
            opts.onPick(hex);
        });

        if (opts.palette && opts.palette.length > 0) {
            const palRow = rightCol.createDiv({ cls: 'sc-vcp-pal' });
            opts.palette.slice(0, 12).forEach(p => {
                const dotColor = p.color || p.hex || '';
                if (!dotColor) return;
                const chip = palRow.createEl('button', {
                    type: 'button',
                    cls: 'sc-vcp-pal-dot',
                    title: p.name
                });
                chip.setCssProps({ '--sc-dot-color': dotColor });
                chip.onclick = () => {
                    const nextHsv = hexToHsv(dotColor);
                    hsv.h = nextHsv.h;
                    hsv.s = nextHsv.s;
                    hsv.v = nextHsv.v;
                    hueSlider.value = String(hsv.h);
                    syncBoardVisuals();
                    opts.onPick(p.name);
                };
            });
        }

        return (nextVal: string) => {
            const resolved = lookupPaletteColor(nextVal, opts.palette);
            const nextHex = /^#[0-9a-fA-F]{6}$/.test(resolved) ? resolved : opts.defaultColor;
            const nextHsv = hexToHsv(nextHex);
            hsv.h = nextHsv.h;
            hsv.s = nextHsv.s;
            hsv.v = nextHsv.v;
            hueSlider.value = String(hsv.h);
            syncBoardVisuals();
        };
    }

    createCompactColorRow(parent: HTMLElement, opts: CompactColorRowOptions): CompactColorRowHandle {
        const container = parent.createDiv({ cls: `sc-color-block${opts.stacked ? ' is-tile' : ''}` });
        const row = container.createDiv({ cls: opts.stacked ? 'sc-color-tile-inner' : 'sc-color-row' });
        row.createDiv({ text: opts.label, cls: 'sc-color-label' });

        const controls = row.createDiv({ cls: 'sc-color-controls' });
        const swatchBtn = controls.createEl('button', {
            type: 'button',
            cls: 'sc-color-swatch-btn',
            title: `Pick ${opts.label}`
        });

        const setSwatch = (val: string) => {
            const trimmed = (val || '').trim();
            if (!trimmed) {
                swatchBtn.addClass('is-empty');
                swatchBtn.setCssProps({ '--sc-swatch-color': 'transparent' });
                return;
            }
            const resolved = lookupPaletteColor(trimmed, opts.palette);
            swatchBtn.removeClass('is-empty');
            swatchBtn.setCssProps({ '--sc-swatch-color': resolved });
        };
        setSwatch(opts.value);

        const textInput = controls.createEl('input', { type: 'text', cls: 'sc-color-text' });
        textInput.value = opts.value || '';
        textInput.placeholder = opts.placeholder || 'Default';

        const clearBtn = controls.createEl('button', { type: 'button', cls: 'sc-color-clear', title: 'Reset color' });
        setIcon(clearBtn, 'x');

        const boardHost = opts.boardHost ?? container.createDiv({ cls: 'sc-color-board-host' });

        swatchBtn.onclick = () => {
            const wasThisOpen = this.activeSwatchBtn === swatchBtn;
            this.closeCurrentBoard();
            if (wasThisOpen) return;

            boardHost.empty();
            boardHost.addClass('is-open');
            swatchBtn.addClass('is-open');
            this.activeBoardHost = boardHost;
            this.activeSwatchBtn = swatchBtn;

            this.activeBoardSync = this.renderVisualColorBoard(boardHost, {
                value: textInput.value,
                defaultColor: opts.defaultColor,
                palette: opts.palette,
                heading: opts.boardHost ? `Color Picker: ${opts.label}` : undefined,
                onClose: () => this.closeCurrentBoard(),
                onPick: (picked) => {
                    textInput.value = picked;
                    setSwatch(picked);
                    opts.onChange(picked);
                }
            });
            this.scrollBoardIntoView(boardHost);
        };

        textInput.addEventListener('input', () => {
            const v = textInput.value.trim();
            setSwatch(v);
            if (this.activeSwatchBtn === swatchBtn) {
                this.activeBoardSync?.(v);
            }
            opts.onChange(v);
        });

        clearBtn.onclick = () => {
            textInput.value = '';
            setSwatch('');
            if (this.activeSwatchBtn === swatchBtn) {
                this.activeBoardSync?.('');
            }
            opts.onChange('');
        };

        return {
            textInput,
            setValue: (val: string) => {
                textInput.value = val;
                setSwatch(val);
                if (this.activeSwatchBtn === swatchBtn) {
                    this.activeBoardSync?.(val);
                }
            }
        };
    }

    createGradientTile(
        parent: HTMLElement,
        opts: {
            value: string;
            palette: PaletteEntry[];
            boardHost: HTMLElement;
            onChange: (val: string) => void;
        }
    ): void {
        const tile = parent.createDiv({ cls: 'sc-color-block is-tile sc-grad-tile' });
        const inner = tile.createDiv({ cls: 'sc-color-tile-inner' });
        inner.createDiv({ text: 'Gradient Fill', cls: 'sc-color-label' });

        const controls = inner.createDiv({ cls: 'sc-color-controls' });
        const swatchBtn = controls.createEl('button', {
            type: 'button',
            cls: 'sc-color-swatch-btn sc-grad-swatch-btn',
            title: 'Open gradient studio mixer'
        });

        const textInput = controls.createEl('input', { type: 'text', cls: 'sc-color-text' });
        textInput.value = opts.value || '';
        textInput.placeholder = 'Off (click box)';

        const clearBtn = controls.createEl('button', { type: 'button', cls: 'sc-color-clear', title: 'Clear gradient' });
        setIcon(clearBtn, 'x');

        const syncTileSwatch = (rawVal: string) => {
            const trimmed = (rawVal || '').trim();
            if (!trimmed) {
                swatchBtn.addClass('is-empty');
                swatchBtn.setCssProps({ '--sc-swatch-color': 'transparent', '--sc-grad-preview': 'none' });
                return;
            }
            const parsed = parseGradientCss(trimmed);
            const cssGrad = composeGradientCss(parsed, opts.palette);
            swatchBtn.removeClass('is-empty');
            swatchBtn.setCssProps({ '--sc-grad-preview': cssGrad });
        };
        syncTileSwatch(opts.value);

        const openGradientStudio = () => {
            opts.boardHost.empty();
            opts.boardHost.addClass('is-open');
            swatchBtn.addClass('is-open');
            this.activeBoardHost = opts.boardHost;
            this.activeSwatchBtn = swatchBtn;

            const state = parseGradientCss(textInput.value);
            let activeStopIdx: number | null = null;

            const studio = opts.boardHost.createDiv({ cls: 'sc-grad-studio' });
            this.scrollBoardIntoView(opts.boardHost);

            const head = studio.createDiv({ cls: 'sc-vcp-head' });
            head.createSpan({ text: 'Gradient Studio · Multi-Stop Mixer', cls: 'sc-vcp-head-title' });
            const liveBar = head.createDiv({ cls: 'sc-grad-live-bar' });
            const closeBtn = head.createEl('button', { type: 'button', cls: 'sc-vcp-close', title: 'Close gradient studio' });
            setIcon(closeBtn, 'x');
            closeBtn.onclick = () => this.closeCurrentBoard();

            const syncAll = (emit = true) => {
                const cssPreview = composeGradientCss(state, opts.palette);
                liveBar.setCssProps({ '--sc-grad-preview': cssPreview });
                if (emit) {
                    const out = serializeGradientValue(state, opts.palette);
                    textInput.value = out;
                    syncTileSwatch(out);
                    opts.onChange(out);
                }
            };
            syncAll(false);

            const dirRow = studio.createDiv({ cls: 'sc-grad-dir-row' });
            const dirModes: Array<{
                id: string;
                label: string;
                mode: GradientMode;
                angle: number;
                rainbow?: boolean;
            }> = [
                { id: 'horiz', label: 'Horiz →', mode: 'linear', angle: 90 },
                { id: 'vert', label: 'Vert ↓', mode: 'linear', angle: 180 },
                { id: 'diag1', label: 'Diag ↘', mode: 'linear', angle: 135 },
                { id: 'diag2', label: 'Diag ↗', mode: 'linear', angle: 45 },
                { id: 'radial', label: 'Radial ◉', mode: 'radial', angle: 0 },
                { id: 'conic', label: 'Side Mix ◐', mode: 'conic', angle: 0 },
                { id: 'rainbow', label: 'Rainbow ✦', mode: 'linear', angle: 90, rainbow: true }
            ];

            const dirButtons: Array<{ def: typeof dirModes[number]; el: HTMLButtonElement }> = [];
            const syncDirActive = () => {
                const isRainbowStops = state.stops.length >= 6 && state.stops[0].toLowerCase() === '#ff4d4d';
                dirButtons.forEach(({ def, el }) => {
                    const active = def.rainbow
                        ? isRainbowStops
                        : !isRainbowStops && def.mode === state.mode && (def.mode === 'radial' || def.angle === state.angle);
                    el.classList.toggle('is-active', active);
                });
            };

            const stopsSection = studio.createDiv({ cls: 'sc-grad-stops-section' });
            const stopsGrid = stopsSection.createDiv({ cls: 'sc-grad-stops' });
            const stopPickerHost = stopsSection.createDiv({ cls: 'sc-grad-stop-picker-host' });

            const angleWrap = studio.createDiv({ cls: 'sc-grad-angle-row' });
            angleWrap.createSpan({ text: 'Angle', cls: 'sc-grad-mini-lbl' });
            const angleRange = angleWrap.createEl('input', { type: 'range', cls: 'sc-slider-range' });
            angleRange.min = '0';
            angleRange.max = '360';
            angleRange.step = '15';
            angleRange.value = String(state.angle);
            const angleVal = angleWrap.createSpan({ text: `${state.angle}°`, cls: 'sc-slider-val' });

            const syncAngleVisibility = () => {
                angleWrap.classList.toggle('is-disabled', state.mode === 'radial');
                angleRange.disabled = state.mode === 'radial';
                angleRange.value = String(state.angle);
                angleVal.setText(state.mode === 'radial' ? 'Radial' : `${state.angle}°`);
            };

            angleRange.addEventListener('input', () => {
                state.angle = parseInt(angleRange.value, 10) || 0;
                angleVal.setText(`${state.angle}°`);
                syncDirActive();
                syncAll(true);
            });

            const renderStops = () => {
                stopsGrid.empty();
                stopPickerHost.empty();
                stopPickerHost.removeClass('is-open');

                state.stops.forEach((stopVal, idx) => {
                    const chip = stopsGrid.createDiv({ cls: `sc-grad-stop-chip${activeStopIdx === idx ? ' is-editing' : ''}` });

                    const stopSwatch = chip.createEl('button', {
                        type: 'button',
                        cls: 'sc-color-swatch-btn sc-grad-stop-swatch',
                        title: `Color ${idx + 1}`
                    });
                    const setStopSwatch = (v: string) => {
                        stopSwatch.setCssProps({ '--sc-swatch-color': lookupPaletteColor(v, opts.palette) || '#667eea' });
                    };
                    setStopSwatch(stopVal);

                    const stopInput = chip.createEl('input', {
                        type: 'text',
                        value: stopVal,
                        placeholder: '#hex',
                        cls: 'sc-grad-stop-input'
                    });

                    stopInput.addEventListener('input', () => {
                        state.stops[idx] = stopInput.value.trim() || '#667eea';
                        setStopSwatch(state.stops[idx]);
                        syncAll(true);
                    });

                    stopSwatch.onclick = () => {
                        if (activeStopIdx === idx && stopPickerHost.hasClass('is-open')) {
                            activeStopIdx = null;
                            chip.removeClass('is-editing');
                            stopPickerHost.empty();
                            stopPickerHost.removeClass('is-open');
                            return;
                        }
                        stopsGrid.querySelectorAll('.sc-grad-stop-chip').forEach(el => el.removeClass('is-editing'));
                        activeStopIdx = idx;
                        chip.addClass('is-editing');
                        stopPickerHost.empty();
                        stopPickerHost.addClass('is-open');
                        this.renderVisualColorBoard(stopPickerHost, {
                            value: state.stops[idx],
                            defaultColor: '#667eea',
                            palette: opts.palette,
                            heading: `Color Stop #${idx + 1}`,
                            onClose: () => {
                                activeStopIdx = null;
                                chip.removeClass('is-editing');
                                stopPickerHost.empty();
                                stopPickerHost.removeClass('is-open');
                            },
                            onPick: (picked) => {
                                state.stops[idx] = picked;
                                stopInput.value = picked;
                                setStopSwatch(picked);
                                syncAll(true);
                            }
                        });
                    };

                    if (state.stops.length > 2) {
                        const rmBtn = chip.createEl('button', {
                            type: 'button',
                            cls: 'sc-grad-stop-rm',
                            title: 'Remove color stop'
                        });
                        setIcon(rmBtn, 'x');
                        rmBtn.onclick = () => {
                            state.stops.splice(idx, 1);
                            if (activeStopIdx === idx) activeStopIdx = null;
                            else if (activeStopIdx !== null && activeStopIdx > idx) activeStopIdx--;
                            renderStops();
                            syncDirActive();
                            syncAll(true);
                        };
                    }
                });

                const addBtn = stopsGrid.createEl('button', {
                    type: 'button',
                    cls: 'sc-grad-add-stop',
                    title: 'Add another color to mix'
                });
                const addIc = addBtn.createSpan({ cls: 'sc-btn-ic' });
                setIcon(addIc, 'plus');
                addBtn.createSpan({ text: 'Add color' });
                addBtn.onclick = () => {
                    const nextColor = EXTRA_STOP_CYCLE[state.stops.length % EXTRA_STOP_CYCLE.length];
                    state.stops.push(nextColor);
                    activeStopIdx = state.stops.length - 1;
                    renderStops();
                    syncDirActive();
                    syncAll(true);
                };
            };

            dirModes.forEach(def => {
                const btn = dirRow.createEl('button', {
                    type: 'button',
                    text: def.label,
                    cls: 'sc-seg-btn sc-grad-dir-btn'
                });
                dirButtons.push({ def, el: btn });
                btn.onclick = () => {
                    if (def.rainbow) {
                        state.stops = ['#ff4d4d', '#ffa64d', '#ffd24d', '#4dff88', '#4da6ff', '#b84dff'];
                        state.mode = 'linear';
                        state.angle = 90;
                    } else {
                        state.mode = def.mode;
                        state.angle = def.angle;
                    }
                    syncAngleVisibility();
                    syncDirActive();
                    renderStops();
                    syncAll(true);
                };
            });

            syncAngleVisibility();
            syncDirActive();
            renderStops();

            const presetsRow = studio.createDiv({ cls: 'sc-grad-presets' });
            presetsRow.createSpan({ text: 'Presets:', cls: 'sc-grad-mini-lbl' });
            GRADIENT_MIX_PRESETS.forEach(p => {
                const pBtn = presetsRow.createEl('button', {
                    type: 'button',
                    cls: 'sc-grad-preset-pill',
                    title: p.name
                });
                const dot = pBtn.createSpan({ cls: 'sc-grad-preset-dot' });
                dot.setCssProps({ '--sc-grad-preview': composeGradientCss({ mode: p.mode, angle: p.angle, stops: p.stops }, opts.palette) });
                pBtn.createSpan({ text: p.name });
                pBtn.onclick = () => {
                    state.mode = p.mode;
                    state.angle = p.angle;
                    state.stops = [...p.stops];
                    activeStopIdx = null;
                    syncAngleVisibility();
                    syncDirActive();
                    renderStops();
                    syncAll(true);
                };
            });
        };

        swatchBtn.onclick = () => {
            const wasOpen = this.activeSwatchBtn === swatchBtn;
            this.closeCurrentBoard();
            if (!wasOpen) openGradientStudio();
        };

        textInput.addEventListener('input', () => {
            const v = textInput.value.trim();
            syncTileSwatch(v);
            opts.onChange(v);
        });

        clearBtn.onclick = () => {
            textInput.value = '';
            syncTileSwatch('');
            if (this.activeSwatchBtn === swatchBtn) {
                this.closeCurrentBoard();
            }
            opts.onChange('');
        };
    }

    /**
     * Renders the full 4×2 Colors & Glow bento grid plus a live WCAG Contrast Guard pill in `cardHead`.
     */
    renderColorsSection(
        colorsCard: HTMLElement,
        draft: CalloutDraft,
        settings: SpecialCalloutsSettings,
        onChange: () => void
    ): void {
        const paletteEntries = buildPaletteEntries(settings);
        const colorsGrid = colorsCard.createDiv({ cls: 'sc-color-grid-4' });
        const sharedBoardHost = colorsCard.createDiv({ cls: 'sc-color-board-host sc-color-board-drawer' });
        const rowHandles = new Map<ColorFieldKey, CompactColorRowHandle>();

        const headEl = colorsCard.querySelector<HTMLElement>('.sc-bento-card-head');
        const refreshContrast = headEl
            ? this.mountContrastGuard(headEl, draft, settings, (nextColors) => {
                draft.textColor = nextColors.textColor;
                draft.titleColor = nextColors.titleColor;
                draft.linkColor = nextColors.linkColor;
                rowHandles.get('textColor')?.setValue(nextColors.textColor);
                rowHandles.get('titleColor')?.setValue(nextColors.titleColor);
                rowHandles.get('linkColor')?.setValue(nextColors.linkColor);
                if (nextColors.iconColor !== undefined) {
                    draft.iconColor = nextColors.iconColor;
                    rowHandles.get('iconColor')?.setValue(nextColors.iconColor);
                }
                onChange();
                refreshContrast();
            })
            : () => {};

        this.createGradientTile(colorsGrid, {
            value: draft.gradient || '',
            palette: paletteEntries,
            boardHost: sharedBoardHost,
            onChange: (val) => {
                draft.gradient = val;
                onChange();
                refreshContrast();
            }
        });

        for (const spec of BENTO_COLOR_SPECS) {
            const handle = this.createCompactColorRow(colorsGrid, {
                label: spec.label,
                value: draft[spec.key],
                defaultColor: spec.defaultColor,
                placeholder: spec.placeholder,
                palette: paletteEntries,
                stacked: true,
                boardHost: sharedBoardHost,
                onChange: (val) => {
                    draft[spec.key] = val;
                    onChange();
                    refreshContrast();
                }
            });
            rowHandles.set(spec.key, handle);
        }

        refreshContrast();
    }

    private mountContrastGuard(
        cardHead: HTMLElement,
        draft: CalloutDraft,
        settings: SpecialCalloutsSettings,
        onAutoFix: (next: { textColor: string; titleColor: string; linkColor: string; iconColor?: string }) => void
    ): () => void {
        const bar = cardHead.createDiv({ cls: 'sc-contrast-bar' });
        const badge = bar.createSpan({ cls: 'sc-contrast-badge is-na', text: 'N/A' });
        const fixBtn = bar.createEl('button', {
            type: 'button',
            cls: 'sc-contrast-fix-btn sc-hidden',
            title: 'Adjust text, title, and link colors for WCAG AA readability'
        });
        const fixIc = fixBtn.createSpan({ cls: 'sc-btn-ic' });
        setIcon(fixIc, 'wand-2');
        fixBtn.createSpan({ text: 'Auto contrast' });

        let latestEffectiveBg: string | null = null;

        fixBtn.onclick = () => {
            const effectiveBg = latestEffectiveBg;
            if (!effectiveBg) return;
            const stdColors = settings.standardColors || {};
            const customColors = settings.customColors || [];
            const fallbackReadable = pickReadableTextColor(effectiveBg);
            const fallbackLink = fallbackReadable === '#0f172a' ? '#1d4ed8' : '#93c5fd';

            const fixField = (raw: string | undefined, fallback: string): string => {
                const trimmed = (raw || '').trim();
                if (!trimmed) return fallback;
                const resolved = resolveColor(trimmed, stdColors, customColors);
                const ratio = contrastRatio(resolved, effectiveBg);
                if (ratio !== null && ratio >= 4.5) return trimmed;
                return adjustColorForContrast(resolved, effectiveBg, 4.6);
            };

            const nextText = fixField(draft.textColor, fallbackReadable);
            const nextTitle = fixField(draft.titleColor, fallbackReadable);
            const nextLink = fixField(draft.linkColor, fallbackLink);
            const nextIcon = (draft.iconColor || '').trim()
                ? fixField(draft.iconColor, fallbackReadable)
                : undefined;

            onAutoFix({
                textColor: nextText,
                titleColor: nextTitle,
                linkColor: nextLink,
                iconColor: nextIcon
            });
        };

        const update = () => {
            const doc = cardHead.ownerDocument;
            const themeIsDark = doc.body.classList.contains('theme-dark');
            const stdColors = settings.standardColors || {};
            const customColors = settings.customColors || [];

            latestEffectiveBg = estimateEffectiveBg(
                draft.bgColor,
                draft.gradient,
                themeIsDark,
                stdColors,
                customColors
            );

            badge.removeClass('is-pass', 'is-warn', 'is-na');

            if (!latestEffectiveBg) {
                badge.addClass('is-na');
                badge.setText('N/A');
                badge.setAttribute('title', 'Contrast cannot be computed without a resolvable background color.');
                fixBtn.addClass('sc-hidden');
                return;
            }

            const ratios: number[] = [];
            const breakdown: string[] = [];
            const fgFields: Array<[string, string]> = [
                ['Text', (draft.textColor || '').trim()],
                ['Title', (draft.titleColor || '').trim()],
                ['Icon', (draft.iconColor || '').trim()],
                ['Link', (draft.linkColor || '').trim()]
            ];
            for (const [label, fgRaw] of fgFields) {
                if (!fgRaw) continue;
                const resolvedFg = resolveColor(fgRaw, stdColors, customColors);
                const r = contrastRatio(resolvedFg, latestEffectiveBg);
                if (r !== null) {
                    ratios.push(r);
                    breakdown.push(`${label}: ${r.toFixed(1)}:1 (${r >= 4.5 ? 'AA' : 'Low'})`);
                }
            }

            if (ratios.length === 0) {
                if (fgFields.some(([, fgRaw]) => Boolean(fgRaw))) {
                    badge.addClass('is-na');
                    badge.setText('N/A');
                    badge.setAttribute('title', 'Foreground uses an unresolvable CSS keyword or variable.');
                    fixBtn.removeClass('sc-hidden');
                    return;
                }
                const themeFallbackFg = themeIsDark ? '#dadada' : '#222222';
                const fallbackRatio = contrastRatio(themeFallbackFg, latestEffectiveBg);
                if (fallbackRatio === null) {
                    badge.addClass('is-na');
                    badge.setText('N/A');
                    fixBtn.addClass('sc-hidden');
                    return;
                }
                ratios.push(fallbackRatio);
                breakdown.push(`Default text: ${fallbackRatio.toFixed(1)}:1 (${fallbackRatio >= 4.5 ? 'AA' : 'Low'})`);
            }

            const minRatio = Math.min(...ratios);
            const formatted = minRatio.toFixed(1);
            const detail = breakdown.join(' · ');
            if (minRatio >= 4.5) {
                badge.addClass('is-pass');
                badge.setText(`AA ${formatted}:1`);
                badge.setAttribute('title', `Passes WCAG AA 4.5:1 — ${detail}`);
                fixBtn.addClass('sc-hidden');
            } else {
                badge.addClass('is-warn');
                badge.setText(`Low ${formatted}:1`);
                badge.setAttribute('title', `Below WCAG AA 4.5:1 — ${detail}. Click Auto contrast to nudge hues for readability.`);
                fixBtn.removeClass('sc-hidden');
            }
        };

        return update;
    }
}

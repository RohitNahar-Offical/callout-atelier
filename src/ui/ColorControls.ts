/**
 * Studio Color Controls, HSV Board, Multi-Stop Gradient Studio, and WCAG Contrast Guard.
 * Strictly uses `setCssProps` + CSS custom properties (no inline `.style.*` or `!important`).
 */

import { setIcon } from 'obsidian';
import { renderUiIcon } from './iconUtils';
import { CalloutDraft, SpecialCalloutsSettings } from '../types';
import { resolveColor } from '../utils';
import {
    HarmonyMode,
    MoodPreset,
    ThemeSurface,
    auditContrast,
    fixPaletteContrast,
    generatePalette
} from '../core/ColorEngine';
import { hexToOklch, normalizeHue, oklchToHex } from '../utils/oklch';
import {
    EXTRA_STOP_CYCLE,
    GRADIENT_MIX_PRESETS,
    GradientMode,
    PaletteEntry,
    composeGradientCss,
    hexToHsv,
    hsvToHex,
    parseGradientCss,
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
    ): { setValue: (val: string) => void } {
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

        return {
            setValue: (val: string) => {
                textInput.value = val;
                syncTileSwatch(val);
            }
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
        const harmonyHost = colorsCard.createDiv({ cls: 'sc-harmony-bar' });
        const colorsGrid = colorsCard.createDiv({ cls: 'sc-color-grid-4' });
        const sharedBoardHost = colorsCard.createDiv({ cls: 'sc-color-board-host sc-color-board-drawer' });
        const rowHandles = new Map<ColorFieldKey, CompactColorRowHandle>();

        let gradientHandle: { setValue: (val: string) => void } | null = null;
        const applyGeneratedPalette = (next: ReturnType<typeof generatePalette>) => {
            draft.bgColor = next.bg;
            draft.borderColor = next.border;
            draft.titleColor = next.titleColor;
            draft.iconColor = next.iconColor;
            draft.textColor = next.text;
            draft.linkColor = next.link;
            draft.gradient = next.gradient || '';
            draft.neon = next.neon || '';
            rowHandles.get('bgColor')?.setValue(draft.bgColor);
            rowHandles.get('borderColor')?.setValue(draft.borderColor);
            rowHandles.get('titleColor')?.setValue(draft.titleColor);
            rowHandles.get('iconColor')?.setValue(draft.iconColor);
            rowHandles.get('textColor')?.setValue(draft.textColor);
            rowHandles.get('linkColor')?.setValue(draft.linkColor);
            rowHandles.get('neon')?.setValue(draft.neon);
            gradientHandle?.setValue(draft.gradient);
            onChange();
            refreshContrast();
        };

        this.mountHarmonyGeneratorBar(harmonyHost, draft, settings, applyGeneratedPalette);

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
                if (nextColors.gradient !== undefined) {
                    draft.gradient = nextColors.gradient;
                    gradientHandle?.setValue(nextColors.gradient);
                }
                onChange();
                refreshContrast();
            })
            : () => {};

        gradientHandle = this.createGradientTile(colorsGrid, {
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

    private mountHarmonyGeneratorBar(
        host: HTMLElement,
        draft: CalloutDraft,
        settings: SpecialCalloutsSettings,
        onApply: (palette: ReturnType<typeof generatePalette>) => void
    ): void {
        const seedWrap = host.createDiv({ cls: 'sc-harmony-seed-wrap' });
        seedWrap.createSpan({ cls: 'sc-harmony-label', text: 'Theme' });

        const seedInput = seedWrap.createEl('input', {
            type: 'color',
            cls: 'sc-harmony-seed',
            title: 'Seed hue for harmony palette generation'
        });
        const initialSeed = resolveColor(
            draft.borderColor || draft.bgColor || '#6366f1',
            settings.standardColors || {},
            settings.customColors || []
        );
        seedInput.value = /^#[0-9a-fA-F]{6}$/.test(initialSeed) ? initialSeed : '#6366f1';

        const modeSelect = host.createEl('select', { cls: 'sc-harmony-select', title: 'Color harmony algorithm' });
        const modes: Array<[HarmonyMode, string]> = [
            ['analogous', 'Analogous'],
            ['monochromatic', 'Mono'],
            ['complementary', 'Complementary'],
            ['split-complementary', 'Split'],
            ['triadic', 'Triadic'],
            ['tetradic', 'Tetradic']
        ];
        for (const [val, label] of modes) {
            modeSelect.createEl('option', { value: val, text: label });
        }

        const moodSelect = host.createEl('select', { cls: 'sc-harmony-select', title: 'Aesthetic mood profile' });
        const moods: Array<[MoodPreset, string]> = [
            ['editorial', 'Editorial'],
            ['vivid', 'Vivid'],
            ['pastel', 'Pastel'],
            ['neon', 'Neon'],
            ['high-contrast', 'AAA Crisp']
        ];
        for (const [val, label] of moods) {
            moodSelect.createEl('option', { value: val, text: label });
        }
        moodSelect.value = settings.defaultHarmonyMood || 'editorial';

        const runGenerate = (seedHex: string) => {
            const doc = host.ownerDocument;
            const isLight = doc.body.classList.contains('theme-light');
            const palette = generatePalette(seedHex, {
                mode: modeSelect.value as HarmonyMode,
                mood: moodSelect.value as MoodPreset,
                polarity: isLight ? 'light' : 'dark',
                aaa: settings.contrastTarget === 'aaa'
            });
            onApply(palette);
        };

        const genBtn = host.createEl('button', {
            type: 'button',
            cls: 'sc-harmony-btn is-primary',
            title: 'Generate cohesive OKLCH palette from seed color'
        });
        const genIc = genBtn.createSpan({ cls: 'sc-btn-ic' });
        setIcon(genIc, 'sparkles');
        genBtn.createSpan({ text: 'Generate' });
        genBtn.onclick = () => runGenerate(seedInput.value);

        const surpriseBtn = host.createEl('button', {
            type: 'button',
            cls: 'sc-harmony-btn is-icon-only',
            title: 'Rotate seed hue by golden angle (137.5°)'
        });
        const surIc = surpriseBtn.createSpan({ cls: 'sc-btn-ic' });
        const renderedSur = renderUiIcon(surIc, 'generative-random');
        if (!renderedSur.svg) {
            setIcon(surIc, 'shuffle');
        }
        surpriseBtn.onclick = () => {
            const current = hexToOklch(seedInput.value) || { l: 0.62, c: 0.16, h: 255 };
            const nextHex = oklchToHex({ l: 0.62, c: Math.max(0.14, current.c), h: normalizeHue(current.h + 137.508) });
            seedInput.value = nextHex;
            runGenerate(nextHex);
        };
    }

    private mountContrastGuard(
        cardHead: HTMLElement,
        draft: CalloutDraft,
        settings: SpecialCalloutsSettings,
        onAutoFix: (next: {
            textColor: string;
            titleColor: string;
            linkColor: string;
            iconColor?: string;
            gradient?: string;
        }) => void
    ): () => void {
        const bar = cardHead.createDiv({ cls: 'sc-contrast-bar' });
        const badge = bar.createSpan({ cls: 'sc-contrast-badge is-na', text: 'N/A' });
        const fixBtn = bar.createEl('button', {
            type: 'button',
            cls: 'sc-contrast-fix-btn sc-hidden',
            title: 'Adjust failing colors (and extreme gradient stops) while preserving hues'
        });
        const fixIc = fixBtn.createSpan({ cls: 'sc-btn-ic' });
        setIcon(fixIc, 'wand-2');
        fixBtn.createSpan({ text: 'Auto contrast' });

        const getSurface = (): ThemeSurface => {
            const doc = cardHead.ownerDocument;
            const isLight = doc.body.classList.contains('theme-light');
            const cs = doc.defaultView?.getComputedStyle(doc.body);
            const bgPrimary = cs?.getPropertyValue('--background-primary')?.trim() || (isLight ? '#ffffff' : '#1e1e1e');
            const textNormal = cs?.getPropertyValue('--text-normal')?.trim() || (isLight ? '#222222' : '#dadada');
            return { polarity: isLight ? 'light' : 'dark', bgPrimary, textNormal };
        };

        fixBtn.onclick = () => {
            const surface = getSurface();
            const stdColors = settings.standardColors || {};
            const customColors = settings.customColors || [];
            const res = (raw?: string): string => (raw || '').trim() ? resolveColor((raw || '').trim(), stdColors, customColors) : '';

            const fixed = fixPaletteContrast(
                {
                    bg: res(draft.bgColor),
                    gradient: (draft.gradient || '').trim(),
                    border: res(draft.borderColor),
                    titleColor: res(draft.titleColor) || (surface.polarity === 'dark' ? '#f1f5f9' : '#0f172a'),
                    iconColor: res(draft.iconColor),
                    text: res(draft.textColor) || (surface.polarity === 'dark' ? '#e2e8f0' : '#1e293b'),
                    link: res(draft.linkColor) || (surface.polarity === 'dark' ? '#93c5fd' : '#1d4ed8')
                },
                surface,
                { aaa: settings.contrastTarget === 'aaa' }
            );

            onAutoFix({
                textColor: fixed.text,
                titleColor: fixed.titleColor,
                linkColor: fixed.link,
                iconColor: (draft.iconColor || '').trim() ? fixed.iconColor : undefined,
                gradient: (draft.gradient || '').trim() && fixed.gradient ? fixed.gradient : undefined
            });
        };

        const update = () => {
            const surface = getSurface();
            const stdColors = settings.standardColors || {};
            const customColors = settings.customColors || [];
            const res = (raw?: string): string => (raw || '').trim() ? resolveColor((raw || '').trim(), stdColors, customColors) : '';

            const report = auditContrast(
                {
                    bg: res(draft.bgColor),
                    gradient: (draft.gradient || '').trim(),
                    border: res(draft.borderColor),
                    titleColor: res(draft.titleColor),
                    iconColor: res(draft.iconColor),
                    text: res(draft.textColor) || surface.textNormal,
                    link: res(draft.linkColor)
                },
                surface,
                { aaa: settings.contrastTarget === 'aaa' }
            );

            badge.removeClass('is-pass', 'is-warn', 'is-na');

            const validFields = report.fields.filter(f => f.status !== 'na');
            if (validFields.length === 0) {
                badge.addClass('is-na');
                badge.setText('N/A');
                badge.setAttribute('title', 'Contrast cannot be computed without resolvable colors.');
                fixBtn.addClass('sc-hidden');
                return;
            }

            const detail = validFields
                .map(f => `${f.field[0].toUpperCase()}${f.field.slice(1)}: ${f.wcag.toFixed(1)}:1 / Lc ${f.apca} (${f.status.toUpperCase()})`)
                .join(' · ');
            const formatted = report.wcagMin.toFixed(1);
            const lcText = `Lc ${report.apcaMin}`;
            const gradNote = report.unsolvableGradientSpan
                ? ' [Gradient span too wide — Auto contrast will normalize stops]'
                : (report.isGradient ? ' [Worst-case gradient stop]' : '');

            if (report.passing) {
                badge.addClass('is-pass');
                const tier = report.wcagMin >= 7 ? 'AAA' : 'AA';
                badge.setText(`${tier} ${formatted}:1 · ${lcText}`);
                badge.setAttribute('title', `Passes WCAG ${tier} — ${detail}${gradNote}`);
                fixBtn.addClass('sc-hidden');
            } else {
                badge.addClass('is-warn');
                badge.setText(`Low ${formatted}:1 · ${lcText}`);
                badge.setAttribute('title', `Below target contrast — ${detail}${gradNote}`);
                fixBtn.removeClass('sc-hidden');
            }
        };

        return update;
    }
}

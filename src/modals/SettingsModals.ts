import { App, Notice, setIcon } from 'obsidian';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import { draftFromStyle, serializeSingleCalloutMarkdown, styleFromDraft } from '../core/CalloutModel';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
import { PluginWithSettings } from '../settings/SettingsContext';
import { CalloutDraft, CalloutStyle, CustomLayout, CustomLayoutBoxPreset, SpecialCalloutsSettings } from '../types';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { isValidHex } from '../utils';
import { BaseScModal } from './BaseScModal';
import { IconPickerModal } from './IconPickerModal';

export type ImportMode = 'merge' | 'replace';

export interface ValidatedImportPayload {
    customStyles?: CalloutStyle[];
    inlinePresets?: CalloutStyle[];
    customLayouts?: CustomLayout[];
    customColors?: Array<{ name: string; hex: string }>;
    standardColors?: Record<string, string>;
    standardStyles?: Record<string, CalloutStyle>;
    defaultPreset?: string;
    defaultLayoutPreset?: string;
    defaultInlinePreset?: string;
    continuousIconAnimation?: boolean;
    enableInlineCallouts?: boolean;
}

export type ImportValidationResult =
    | { ok: true; payload: ValidatedImportPayload; summary: string }
    | { ok: false; error: string };

function isPlainRecord(val: unknown): val is Record<string, unknown> {
    return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const OPTIONAL_STYLE_STRING_KEYS: ReadonlyArray<string> = [
    'bg', 'border', 'text', 'link', 'icon', 'iconColor', 'titleColor',
    'font', 'borderWidth', 'borderStyle', 'borderRadius', 'neon', 'gradient'
];

const OPTIONAL_STYLE_BOOL_KEYS: ReadonlyArray<string> = [
    'boldBorder', 'noIcon', 'compact', 'center', 'titleCenter', 'showInCommandPalette'
];

function validateStyleItem(raw: unknown, label: string): { ok: true; style: CalloutStyle } | { ok: false; error: string } {
    if (!isPlainRecord(raw)) {
        return { ok: false, error: `${label} must be an object.` };
    }
    if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
        return { ok: false, error: `${label} must have a non-empty string "name".` };
    }
    for (const key of OPTIONAL_STYLE_STRING_KEYS) {
        if (raw[key] !== undefined && typeof raw[key] !== 'string') {
            return { ok: false, error: `${label}.${key} must be a string.` };
        }
    }
    for (const key of OPTIONAL_STYLE_BOOL_KEYS) {
        if (raw[key] !== undefined && typeof raw[key] !== 'boolean') {
            return { ok: false, error: `${label}.${key} must be a boolean.` };
        }
    }
    if (raw.fontSize !== undefined && (typeof raw.fontSize !== 'number' || !Number.isFinite(raw.fontSize))) {
        return { ok: false, error: `${label}.fontSize must be a finite number.` };
    }

    const cloned = { ...raw } as Record<string, unknown>;
    const style: CalloutStyle = {
        ...(cloned as unknown as CalloutStyle),
        name: raw.name.trim(),
        bg: typeof raw.bg === 'string' ? raw.bg : '',
        border: typeof raw.border === 'string' ? raw.border : '',
        text: typeof raw.text === 'string' ? raw.text : '',
        link: typeof raw.link === 'string' ? raw.link : '',
        icon: typeof raw.icon === 'string' ? raw.icon : ''
    };
    return { ok: true, style };
}

function validateLayoutItem(raw: unknown, label: string): { ok: true; layout: CustomLayout } | { ok: false; error: string } {
    if (!isPlainRecord(raw)) {
        return { ok: false, error: `${label} must be an object.` };
    }
    if (typeof raw.name !== 'string' || raw.name.trim().length === 0) {
        return { ok: false, error: `${label} must have a non-empty string "name".` };
    }
    if (typeof raw.cols !== 'number' || !Number.isFinite(raw.cols) || raw.cols <= 0) {
        return { ok: false, error: `${label}.cols must be a finite positive number.` };
    }
    if (typeof raw.rows !== 'number' || !Number.isFinite(raw.rows) || raw.rows <= 0) {
        return { ok: false, error: `${label}.rows must be a finite positive number.` };
    }
    if (typeof raw.gridAreas !== 'string' || raw.gridAreas.trim().length === 0) {
        return { ok: false, error: `${label}.gridAreas must be a non-empty string.` };
    }
    if (raw.showInCommandPalette !== undefined && typeof raw.showInCommandPalette !== 'boolean') {
        return { ok: false, error: `${label}.showInCommandPalette must be a boolean.` };
    }

    let boxes: CustomLayoutBoxPreset[] | undefined;
    if (raw.boxes !== undefined) {
        if (!Array.isArray(raw.boxes)) {
            return { ok: false, error: `${label}.boxes must be an array.` };
        }
        const rawBoxes: unknown[] = raw.boxes;
        boxes = [];
        for (let i = 0; i < rawBoxes.length; i++) {
            const box = rawBoxes[i];
            if (!isPlainRecord(box) || typeof box.id !== 'string' || box.id.trim().length === 0) {
                return { ok: false, error: `${label}.boxes[${i}] must be an object with a non-empty string "id".` };
            }
            boxes.push({ ...(box as unknown as CustomLayoutBoxPreset) });
        }
    }

    const layout: CustomLayout = {
        name: raw.name.trim(),
        cols: raw.cols,
        rows: raw.rows,
        gridAreas: raw.gridAreas,
        ...(boxes ? { boxes } : {}),
        ...(typeof raw.showInCommandPalette === 'boolean' ? { showInCommandPalette: raw.showInCommandPalette } : {})
    };
    return { ok: true, layout };
}

/**
 * Validates raw JSON string or parsed object for Callout Atelier settings import.
 * Preserves v1.1.0 `data.json` shapes losslessly while rejecting malformed structures.
 */
export function validateImportPayload(raw: unknown): ImportValidationResult {
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) {
            return { ok: false, error: 'Please paste valid JSON.' };
        }
        try {
            parsed = JSON.parse(trimmed);
        } catch (err) {
            return { ok: false, error: `Invalid JSON syntax: ${(err as Error).message}` };
        }
    }

    if (!isPlainRecord(parsed)) {
        return { ok: false, error: 'Import data must be a JSON object.' };
    }

    const payload: ValidatedImportPayload = {};
    const parts: string[] = [];

    if (parsed.customStyles !== undefined) {
        if (!Array.isArray(parsed.customStyles)) {
            return { ok: false, error: '"customStyles" must be an array.' };
        }
        const rawStyles: unknown[] = parsed.customStyles;
        const validated: CalloutStyle[] = [];
        for (let i = 0; i < rawStyles.length; i++) {
            const res = validateStyleItem(rawStyles[i], `customStyles[${i}]`);
            if ('error' in res) return { ok: false, error: res.error };
            validated.push(res.style);
        }
        payload.customStyles = validated;
        parts.push(`${validated.length} style(s)`);
    }

    if (parsed.inlinePresets !== undefined) {
        if (!Array.isArray(parsed.inlinePresets)) {
            return { ok: false, error: '"inlinePresets" must be an array.' };
        }
        const rawPills: unknown[] = parsed.inlinePresets;
        const validated: CalloutStyle[] = [];
        for (let i = 0; i < rawPills.length; i++) {
            const res = validateStyleItem(rawPills[i], `inlinePresets[${i}]`);
            if ('error' in res) return { ok: false, error: res.error };
            validated.push(res.style);
        }
        payload.inlinePresets = validated;
        parts.push(`${validated.length} inline pill(s)`);
    }

    if (parsed.customLayouts !== undefined) {
        if (!Array.isArray(parsed.customLayouts)) {
            return { ok: false, error: '"customLayouts" must be an array.' };
        }
        const rawLayouts: unknown[] = parsed.customLayouts;
        const validated: CustomLayout[] = [];
        for (let i = 0; i < rawLayouts.length; i++) {
            const res = validateLayoutItem(rawLayouts[i], `customLayouts[${i}]`);
            if ('error' in res) return { ok: false, error: res.error };
            validated.push(res.layout);
        }
        payload.customLayouts = validated;
        parts.push(`${validated.length} layout(s)`);
    }

    if (parsed.customColors !== undefined) {
        if (!Array.isArray(parsed.customColors)) {
            return { ok: false, error: '"customColors" must be an array.' };
        }
        const rawColors: unknown[] = parsed.customColors;
        const validated: Array<{ name: string; hex: string }> = [];
        for (let i = 0; i < rawColors.length; i++) {
            const item = rawColors[i];
            if (!isPlainRecord(item)) {
                return { ok: false, error: `customColors[${i}] must be an object.` };
            }
            if (typeof item.name !== 'string' || item.name.trim().length === 0) {
                return { ok: false, error: `customColors[${i}] must have a non-empty string "name".` };
            }
            if (typeof item.hex !== 'string' || !isValidHex(item.hex)) {
                return { ok: false, error: `customColors[${i}] must have a valid hex color "hex".` };
            }
            validated.push({ name: item.name.trim(), hex: item.hex.trim() });
        }
        payload.customColors = validated;
        parts.push(`${validated.length} custom color(s)`);
    }

    if (parsed.standardColors !== undefined) {
        if (!isPlainRecord(parsed.standardColors)) {
            return { ok: false, error: '"standardColors" must be a plain object.' };
        }
        const validated: Record<string, string> = {};
        for (const [key, val] of Object.entries(parsed.standardColors)) {
            if (!key.trim()) {
                return { ok: false, error: 'standardColors keys must be non-empty strings.' };
            }
            if (typeof val !== 'string' || !isValidHex(val)) {
                return { ok: false, error: `standardColors["${key}"] must be a valid hex color.` };
            }
            validated[key] = val.trim();
        }
        payload.standardColors = validated;
        parts.push(`${Object.keys(validated).length} standard color(s)`);
    }

    if (parsed.standardStyles !== undefined) {
        if (!isPlainRecord(parsed.standardStyles)) {
            return { ok: false, error: '"standardStyles" must be a plain object.' };
        }
        const validated: Record<string, CalloutStyle> = {};
        for (const [key, val] of Object.entries(parsed.standardStyles)) {
            if (!key.trim()) {
                return { ok: false, error: 'standardStyles keys must be non-empty strings.' };
            }
            if (!isPlainRecord(val)) {
                return { ok: false, error: `standardStyles["${key}"] must be an object.` };
            }
            const normalizedEntry = val.name === undefined ? { ...val, name: key } : val;
            const res = validateStyleItem(normalizedEntry, `standardStyles["${key}"]`);
            if ('error' in res) return { ok: false, error: res.error };
            validated[key] = res.style;
        }
        payload.standardStyles = validated;
        parts.push(`${Object.keys(validated).length} standard style(s)`);
    }

    if (parsed.defaultPreset !== undefined) {
        if (typeof parsed.defaultPreset !== 'string') {
            return { ok: false, error: '"defaultPreset" must be a string.' };
        }
        payload.defaultPreset = parsed.defaultPreset;
    }

    if (parsed.defaultLayoutPreset !== undefined) {
        if (typeof parsed.defaultLayoutPreset !== 'string') {
            return { ok: false, error: '"defaultLayoutPreset" must be a string.' };
        }
        payload.defaultLayoutPreset = parsed.defaultLayoutPreset;
    }

    if (parsed.defaultInlinePreset !== undefined) {
        if (typeof parsed.defaultInlinePreset !== 'string') {
            return { ok: false, error: '"defaultInlinePreset" must be a string.' };
        }
        payload.defaultInlinePreset = parsed.defaultInlinePreset;
    }

    if (parsed.continuousIconAnimation !== undefined) {
        if (typeof parsed.continuousIconAnimation !== 'boolean') {
            return { ok: false, error: '"continuousIconAnimation" must be a boolean.' };
        }
        payload.continuousIconAnimation = parsed.continuousIconAnimation;
    }

    if (parsed.enableInlineCallouts !== undefined) {
        if (typeof parsed.enableInlineCallouts !== 'boolean') {
            return { ok: false, error: '"enableInlineCallouts" must be a boolean.' };
        }
        payload.enableInlineCallouts = parsed.enableInlineCallouts;
    }

    const hasAnyKey =
        payload.customStyles !== undefined ||
        payload.inlinePresets !== undefined ||
        payload.customLayouts !== undefined ||
        payload.customColors !== undefined ||
        payload.standardColors !== undefined ||
        payload.standardStyles !== undefined ||
        payload.defaultPreset !== undefined ||
        payload.defaultLayoutPreset !== undefined ||
        payload.defaultInlinePreset !== undefined ||
        payload.continuousIconAnimation !== undefined ||
        payload.enableInlineCallouts !== undefined;

    if (!hasAnyKey) {
        return { ok: false, error: 'No recognized Callout Atelier settings keys found in JSON.' };
    }

    const summary = parts.length > 0 ? parts.join(', ') : 'preferences updated';
    return { ok: true, payload, summary };
}

function mergeByName<T extends { name: string }>(
    existing: T[] | undefined,
    incoming: T[],
    clone: (item: T) => T
): T[] {
    const result = (existing || []).map(clone);
    const indexByName = new Map<string, number>();
    result.forEach((item, idx) => {
        if (item.name) indexByName.set(item.name.toLowerCase(), idx);
    });

    for (const rawItem of incoming) {
        const cloned = clone(rawItem);
        const key = cloned.name.toLowerCase();
        const existingIdx = indexByName.get(key);
        if (existingIdx !== undefined) {
            result[existingIdx] = cloned;
        } else {
            indexByName.set(key, result.length);
            result.push(cloned);
        }
    }
    return result;
}

function cloneLayout(layout: CustomLayout): CustomLayout {
    return {
        ...layout,
        boxes: layout.boxes ? layout.boxes.map(box => ({ ...box })) : undefined
    };
}

/**
 * Applies a validated import payload onto `settings` using `'merge'` (keep existing + add/update)
 * or `'replace'` (overwrite included sections).
 */
export function applyImportPayload(
    settings: SpecialCalloutsSettings,
    payload: ValidatedImportPayload,
    mode: ImportMode
): SpecialCalloutsSettings {
    if (mode === 'merge') {
        if (payload.customStyles) {
            settings.customStyles = mergeByName(settings.customStyles, payload.customStyles, s => ({ ...s }));
        }
        if (payload.inlinePresets) {
            settings.inlinePresets = mergeByName(settings.inlinePresets, payload.inlinePresets, s => ({ ...s }));
        }
        if (payload.customLayouts) {
            settings.customLayouts = mergeByName(settings.customLayouts, payload.customLayouts, cloneLayout);
        }
        if (payload.customColors) {
            settings.customColors = mergeByName(settings.customColors, payload.customColors, c => ({ ...c }));
        }
        if (payload.standardColors) {
            settings.standardColors = { ...(settings.standardColors || {}), ...payload.standardColors };
        }
        if (payload.standardStyles) {
            const nextStd: Record<string, CalloutStyle> = {};
            for (const [k, v] of Object.entries(settings.standardStyles || {})) {
                nextStd[k] = { ...v };
            }
            for (const [k, v] of Object.entries(payload.standardStyles)) {
                nextStd[k] = { ...v };
            }
            settings.standardStyles = nextStd;
        }
    } else {
        if (payload.customStyles) {
            settings.customStyles = payload.customStyles.map(s => ({ ...s }));
        }
        if (payload.inlinePresets) {
            settings.inlinePresets = payload.inlinePresets.map(s => ({ ...s }));
        }
        if (payload.customLayouts) {
            settings.customLayouts = payload.customLayouts.map(cloneLayout);
        }
        if (payload.customColors) {
            settings.customColors = payload.customColors.map(c => ({ ...c }));
        }
        if (payload.standardColors) {
            settings.standardColors = { ...payload.standardColors };
        }
        if (payload.standardStyles) {
            const nextStd: Record<string, CalloutStyle> = {};
            for (const [k, v] of Object.entries(payload.standardStyles)) {
                nextStd[k] = { ...v };
            }
            settings.standardStyles = nextStd;
        }
    }

    if (payload.defaultPreset !== undefined) {
        settings.defaultPreset = payload.defaultPreset;
    }
    if (payload.defaultLayoutPreset !== undefined) {
        settings.defaultLayoutPreset = payload.defaultLayoutPreset;
    }
    if (payload.defaultInlinePreset !== undefined) {
        settings.defaultInlinePreset = payload.defaultInlinePreset;
    }
    if (payload.continuousIconAnimation !== undefined) {
        settings.continuousIconAnimation = payload.continuousIconAnimation;
    }
    if (payload.enableInlineCallouts !== undefined) {
        settings.enableInlineCallouts = payload.enableInlineCallouts;
    }

    return settings;
}

/**
 * Custom Style & Inline Pill Editor Modal (Unified Bento UI)
 */
export class StyleEditorModal extends BaseScModal {
    plugin: PluginWithSettings;
    existingStyle?: CalloutStyle;
    editIndex?: number;
    onSave: () => void;
    isInlinePreset: boolean;

    style: CalloutStyle;
    private previewHost: HTMLElement | null = null;
    private tokenEngine: StyleTokenEngine;

    constructor(
        app: App,
        plugin: PluginWithSettings,
        existingStyle?: CalloutStyle,
        editIndex?: number,
        onSave: () => void = () => {},
        isInlinePreset = false
    ) {
        super(app);
        this.plugin = plugin;
        this.existingStyle = existingStyle;
        this.editIndex = editIndex;
        this.onSave = onSave;
        this.isInlinePreset = isInlinePreset;
        this.tokenEngine = new StyleTokenEngine(plugin.settings);

        this.style = existingStyle ? { ...existingStyle } : {
            name: '',
            bg: '#448aff',
            border: '#448aff',
            text: '',
            link: '',
            icon: 'pencil',
            iconColor: '',
            titleColor: '',
            boldBorder: false,
            font: '',
            fontSize: 3,
            borderWidth: '1px',
            borderStyle: 'solid',
            borderRadius: isInlinePreset ? '999px' : '8px',
            neon: '',
            gradient: '',
            noIcon: false,
            compact: false,
            center: false,
            titleCenter: false,
            showInCommandPalette: false
        };
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        this.modalEl.addClass('sc-bento-modal');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        const header = this.renderStudioHeader(contentEl, {
            icon: this.isInlinePreset ? 'tag' : 'palette',
            title: this.editIndex !== undefined
                ? `Edit ${this.isInlinePreset ? 'Inline Pill' : 'Style'}: ${this.style.name || 'Custom'}`
                : (this.isInlinePreset ? 'New Inline Pill Preset' : 'New Callout Style'),
            subtitle: this.isInlinePreset ? 'Reusable [!pill-name: Label] preset' : 'Reusable > [!style-name] preset'
        });

        this.previewHost = header.createDiv({ cls: 'sc-bento-preview-strip' });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const grid = body.createDiv({ cls: 'sc-bento-grid' });

        const draft: CalloutDraft = draftFromStyle(this.style, {
            type: this.style.name || 'custom',
            title: this.style.name || 'Sample Title',
            content: 'Live preview demonstrating background, typography, colors, and border styles.'
        });

        this.renderUniversalCalloutBento(grid, draft, {
            settings: this.plugin.settings,
            isInlineMode: this.isInlinePreset,
            onChange: () => {
                Object.assign(
                    this.style,
                    styleFromDraft(draft, this.style.name, Boolean(this.style.showInCommandPalette))
                );
                this.updateLivePreview();
            },
            showContentEditor: false,
            showColCount: false,
            customIdentityCard: (topSlot) => {
                const idCard = this.createBentoCard(topSlot, this.isInlinePreset ? 'Inline Pill Identity' : 'Style Identity', 'tag');
                const row = idCard.createDiv({ cls: 'sc-bento-identity-row' });
                const nameField = row.createDiv({ cls: 'sc-bento-field' });
                nameField.createSpan({
                    cls: 'sc-bento-sublabel',
                    text: this.isInlinePreset ? 'Identifier (used in [!name: Label])' : 'Identifier (used in > [!name])'
                });
                const nameInput = nameField.createEl('input', {
                    cls: 'sc-bento-input',
                    type: 'text',
                    value: this.style.name,
                    attr: { placeholder: this.isInlinePreset ? 'e.g. status-verified' : 'e.g. core-insight' }
                });
                nameInput.oninput = () => {
                    this.style.name = nameInput.value.toLowerCase().replace(/\s+/g, '-');
                    draft.type = this.style.name || 'custom';
                    draft.title = this.style.name || 'Sample Title';
                    this.updateLivePreview();
                };

                this.createToggleRow(row, {
                    label: 'Command palette',
                    desc: 'Register an insert command for this style',
                    value: Boolean(this.style.showInCommandPalette),
                    onChange: (val) => {
                        this.style.showInCommandPalette = val;
                    }
                });
            }
        });

        this.renderStudioFooter(contentEl, {
            leftBtn: {
                label: 'Copy Markdown',
                icon: 'generative-copy-text',
                onClick: () => {
                    void (async () => {
                        const md = serializeSingleCalloutMarkdown(
                            draftFromStyle(this.style, {
                                type: this.style.name || 'custom',
                                title: this.style.name || (this.isInlinePreset ? 'Label' : 'Sample Title'),
                                content: 'Callout content goes here...'
                            }),
                            this.plugin.settings,
                            { inline: this.isInlinePreset }
                        );
                        try {
                            await navigator.clipboard.writeText(md);
                            new Notice('Copied Markdown to clipboard.');
                        } catch {
                            new Notice('Could not copy to clipboard.');
                        }
                    })();
                }
            },
            cancelLabel: 'Cancel',
            primaryLabel: 'Save Style',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    if (!this.style.name) {
                        new Notice('Please enter a valid style name.');
                        return;
                    }
                    if (this.isInlinePreset) {
                        if (!this.plugin.settings.inlinePresets) this.plugin.settings.inlinePresets = [];
                        if (this.editIndex !== undefined) {
                            this.plugin.settings.inlinePresets[this.editIndex] = this.style;
                        } else {
                            this.plugin.settings.inlinePresets.push(this.style);
                        }
                    } else if (this.editIndex !== undefined) {
                        this.plugin.settings.customStyles[this.editIndex] = this.style;
                    } else {
                        this.plugin.settings.customStyles.push(this.style);
                    }
                    await this.plugin.saveSettings();
                    this.plugin.refreshStyleCommands?.();
                    new Notice(`Saved style "${this.style.name}".`);
                    this.onSave();
                    this.close();
                })();
            }
        });

        this.updateLivePreview();
    }

    onClose(): void {
        this.previewHost = null;
        this.tokenEngine.cleanup();
        super.onClose();
    }

    private updateLivePreview(): void {
        if (!this.previewHost) return;
        this.previewHost.empty();
        if (this.isInlinePreset) {
            const row = this.previewHost.createDiv({ cls: 'sc-inline-preview-row' });
            row.createSpan({ text: 'Preview: ' });
            const tempSettings: SpecialCalloutsSettings = {
                ...this.plugin.settings,
                inlinePresets: [
                    ...(this.plugin.settings.inlinePresets || []).filter(
                        p => p.name.toLowerCase() !== (this.style.name || 'custom').toLowerCase()
                    ),
                    { ...this.style, name: this.style.name || 'custom' }
                ]
            };
            this.tokenEngine.updateSettings(tempSettings);
            row.appendChild(
                buildInlineCalloutPill(
                    {
                        from: 0,
                        to: 0,
                        type: this.style.name || 'custom',
                        metadata: '',
                        label: this.style.name || 'Sample Pill'
                    },
                    this.tokenEngine,
                    Boolean(this.plugin.settings.continuousIconAnimation)
                )
            );
            return;
        }
        renderUnifiedCalloutNode({
            app: this.app,
            component: this.resetPreviewComponent(),
            container: this.previewHost,
            style: this.style,
            type: this.style.name || 'custom',
            title: this.style.name || 'Sample Title',
            content: 'This is a live preview demonstrating background, typography, colors, and border styles.'
        });
    }
}

/**
 * Standard Style Editor Modal (Unified Bento UI)
 * Exposes all 6 fields tracked by `isStandardStyleModified`: bg, border, text, titleColor, link, icon.
 */
export class StandardStyleEditorModal extends BaseScModal {
    plugin: PluginWithSettings;
    styleName: string;
    style: CalloutStyle;
    onSave: () => void;
    private previewHost: HTMLElement | null = null;

    constructor(app: App, plugin: PluginWithSettings, styleName: string, style: CalloutStyle, onSave: () => void = () => {}) {
        super(app);
        this.plugin = plugin;
        this.styleName = styleName;
        this.style = { ...style };
        this.onSave = onSave;
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        this.modalEl.addClass('sc-bento-modal');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        const defaultDef = DEFAULT_STANDARD_STYLES[this.styleName];
        const header = this.renderStudioHeader(contentEl, {
            icon: 'sparkles',
            title: `Customize "${this.styleName}"`,
            subtitle: 'Built-in standard callout override'
        });

        this.previewHost = header.createDiv({ cls: 'sc-bento-preview-strip' });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const grid = body.createDiv({ cls: 'sc-bento-grid' });
        const leftCol = grid.createDiv({ cls: 'sc-bento-col' });
        const rightCol = grid.createDiv({ cls: 'sc-bento-col' });

        const palette = this.buildPaletteEntries(this.plugin.settings);
        const colorsCard = this.createBentoCard(leftCol, 'Colors', 'palette');
        this.createCompactColorRow(colorsCard, {
            label: 'Background tint',
            value: this.style.bg || '',
            defaultColor: defaultDef?.bg || '#448aff',
            placeholder: defaultDef?.bg || '#448aff',
            palette,
            onChange: (val) => {
                this.style.bg = val;
                this.updateLivePreview();
            }
        });
        this.createCompactColorRow(colorsCard, {
            label: 'Border / accent',
            value: this.style.border || '',
            defaultColor: defaultDef?.border || '#448aff',
            placeholder: defaultDef?.border || '#448aff',
            palette,
            onChange: (val) => {
                this.style.border = val;
                this.updateLivePreview();
            }
        });
        this.createCompactColorRow(colorsCard, {
            label: 'Title color',
            value: this.style.titleColor || '',
            defaultColor: '#ffffff',
            placeholder: 'Theme default',
            palette,
            onChange: (val) => {
                this.style.titleColor = val;
                this.updateLivePreview();
            }
        });

        const textIconCard = this.createBentoCard(rightCol, 'Text, links & icon', 'type');
        this.createCompactColorRow(textIconCard, {
            label: 'Body text',
            value: this.style.text || '',
            defaultColor: '#ffffff',
            placeholder: 'Theme default',
            palette,
            onChange: (val) => {
                this.style.text = val;
                this.updateLivePreview();
            }
        });
        this.createCompactColorRow(textIconCard, {
            label: 'Link color',
            value: this.style.link || '',
            defaultColor: '#3498db',
            placeholder: 'Theme default',
            palette,
            onChange: (val) => {
                this.style.link = val;
                this.updateLivePreview();
            }
        });

        const iconField = textIconCard.createDiv({ cls: 'sc-bento-field' });
        iconField.createSpan({ cls: 'sc-bento-label', text: 'Callout icon' });
        const iconCtrls = iconField.createDiv({ cls: 'sc-bento-icon-ctrls' });
        const pickBtn = iconCtrls.createEl('button', { type: 'button', cls: 'sc-bento-icon-btn' });
        const pickIc = pickBtn.createSpan({ cls: 'sc-btn-ic' });
        setIcon(pickIc, this.style.icon || defaultDef?.icon || 'pencil');
        const pickLabel = pickBtn.createSpan({ text: this.style.icon || 'Browse icon...' });
        pickBtn.onclick = () => {
            new IconPickerModal(
                this.app,
                (icon) => {
                    this.style.icon = icon;
                    pickLabel.textContent = icon || 'Browse icon...';
                    pickIc.empty();
                    setIcon(pickIc, icon || defaultDef?.icon || 'pencil');
                    this.updateLivePreview();
                },
                this.style.icon
            ).open();
        };

        this.renderStudioFooter(contentEl, {
            leftBtn: defaultDef
                ? {
                    label: 'Reset to default',
                    icon: 'rotate-ccw',
                    onClick: () => {
                        this.style = { ...defaultDef };
                        this.onOpen();
                    }
                }
                : undefined,
            cancelLabel: 'Cancel',
            primaryLabel: 'Save changes',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    this.plugin.settings.standardStyles[this.styleName] = { ...this.style };
                    await this.plugin.saveSettings();
                    new Notice(`Updated "${this.styleName}" standard style.`);
                    this.onSave();
                    this.close();
                })();
            }
        });

        this.updateLivePreview();
    }

    onClose(): void {
        this.previewHost = null;
        super.onClose();
    }

    private updateLivePreview(): void {
        if (!this.previewHost) return;
        this.previewHost.empty();
        renderUnifiedCalloutNode({
            app: this.app,
            component: this.resetPreviewComponent(),
            container: this.previewHost,
            style: this.style,
            type: this.styleName || 'note',
            title: this.styleName.charAt(0).toUpperCase() + this.styleName.slice(1),
            content: 'Preview of your customized built-in callout with a [[sample link]].'
        });
    }
}

/**
 * Import Settings JSON Modal (Unified Bento UI)
 * Supports validated Merge vs Replace modes without corrupting existing settings on malformed inputs.
 */
export class ImportSettingsModal extends BaseScModal {
    plugin: PluginWithSettings;
    onImport: () => void;

    constructor(app: App, plugin: PluginWithSettings, onImport: () => void = () => {}) {
        super(app);
        this.plugin = plugin;
        this.onImport = onImport;
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-bento-modal', 'sc-bento-dialog');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.renderStudioHeader(contentEl, {
            icon: 'upload',
            title: 'Import Settings JSON',
            subtitle: 'Paste exported configuration to merge or restore styles and layouts'
        });

        let importMode: ImportMode = 'merge';

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const card = this.createBentoCard(body, 'Configuration JSON', 'file-code');

        const modeRow = card.createDiv({ cls: 'sc-import-mode-row' });
        modeRow.createSpan({ text: 'Import mode', cls: 'sc-bento-label' });
        this.createSegmentedControl<ImportMode>(
            modeRow,
            [
                { value: 'merge', label: 'Merge (keep existing + add/update)' },
                { value: 'replace', label: 'Replace all' }
            ],
            importMode,
            (val) => {
                importMode = val;
            }
        );

        const textarea = card.createEl('textarea', {
            cls: 'sc-import-textarea',
            attr: { placeholder: '{\n  "customStyles": [...]\n}' }
        });
        const errorEl = card.createDiv({ cls: 'sc-import-error sc-hidden' });
        textarea.oninput = () => {
            errorEl.addClass('sc-hidden');
            errorEl.textContent = '';
        };

        this.renderStudioFooter(contentEl, {
            cancelLabel: 'Cancel',
            primaryLabel: 'Import & apply',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    const validation = validateImportPayload(textarea.value);
                    if ('error' in validation) {
                        errorEl.textContent = validation.error;
                        errorEl.removeClass('sc-hidden');
                        new Notice(validation.error);
                        return;
                    }

                    applyImportPayload(this.plugin.settings, validation.payload, importMode);
                    await this.plugin.saveSettings();
                    this.plugin.refreshStyleCommands?.();
                    new Notice(`Settings imported (${importMode === 'merge' ? 'merged' : 'replaced'}): ${validation.summary}.`);
                    this.onImport();
                    this.close();
                })();
            }
        });
    }
}

/**
 * Confirmation dialog for resetting all plugin settings to starter defaults.
 */
export class ConfirmResetModal extends BaseScModal {
    private onConfirm: () => Promise<void>;

    constructor(app: App, onConfirm: () => Promise<void>) {
        super(app);
        this.onConfirm = onConfirm;
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-bento-modal', 'sc-bento-dialog');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.renderStudioHeader(contentEl, {
            icon: 'line-md-alert-loop',
            title: 'Reset All Settings',
            subtitle: 'Restore default colors, styles, and layouts'
        });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const card = this.createBentoCard(body, 'Confirmation', 'rotate-ccw');
        card.createEl('p', {
            text: 'Are you sure you want to reset all custom styles, inline pills, colors, and layouts to starter defaults? This cannot be undone.',
            cls: 'sc-section-desc'
        });

        this.renderStudioFooter(contentEl, {
            cancelLabel: 'Cancel',
            primaryLabel: 'Reset defaults',
            onCancel: () => this.close(),
            onPrimary: () => {
                void (async () => {
                    await this.onConfirm();
                    this.close();
                })();
            }
        });
    }
}

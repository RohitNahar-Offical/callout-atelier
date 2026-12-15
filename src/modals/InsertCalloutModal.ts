import { App, Editor, Notice } from 'obsidian';
import { SpecialCalloutsSettings, CalloutStyle } from '../types';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import { serializeMetadata, parseMetadata, extractMetadata } from '../parser';
import {
    findCalloutBlockAtCursor,
    TOP_CALLOUT_HEADER_RE,
    SINGLE_CALLOUT_HEADER_RE,
    CalloutFold,
    normalizeCalloutFold
} from '../utils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { findInlineCalloutMatches, InlineCalloutMatch } from '../core/InlineCalloutParser';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
import { BaseScModal, UniversalCalloutDraft } from './BaseScModal';
import { MultiColumnBuilderModal, SavePresetDialogModal } from './MultiColumnBuilderModal';

export class InsertCalloutModal extends BaseScModal {
    private settings: SpecialCalloutsSettings;
    private editor: Editor;
    private selectedText: string;
    private liveCalloutWrapper: HTMLElement | null = null;

    // Existing Callout Detection State
    private existingRange: { from: { line: number; ch: number }; to: { line: number; ch: number } } | null = null;
    private isEditingExisting: boolean = false;
    private targetLine?: number;
    private plugin?: { saveSettings?: () => Promise<void> };
    private isInlineMode: boolean = false;
    private tokenEngine: StyleTokenEngine;

    // Form State
    private calloutType: string = 'note';
    private titleText: string = 'Note';
    private contentText: string = '';
    private iconName: string = 'pencil';
    private iconColor: string = '';
    private titleColor: string = '';
    private bgColor: string = '#448aff';
    private borderColor: string = '#448aff';
    private textColor: string = '';
    private linkColor: string = '';
    private gradient: string = '';
    private font: string = '';
    private fontSize: number = 3;
    private borderWidth: string = '1px';
    private borderStyle: string = 'solid';
    private borderRadius: string = '8px';
    private neon: string = '';
    private colCount: number | null = null;
    private compact: boolean = false;
    private center: boolean = false;
    private titleCenter: boolean = false;
    private noIcon: boolean = false;
    private fold: CalloutFold = '';

    constructor(
        app: App,
        settings: SpecialCalloutsSettings,
        editor: Editor,
        targetLine?: number,
        plugin?: { saveSettings?: () => Promise<void> },
        initialInlineMode = false
    ) {
        super(app);
        this.settings = settings;
        this.editor = editor;
        this.targetLine = targetLine;
        this.plugin = plugin;
        this.isInlineMode = initialInlineMode;
        this.tokenEngine = new StyleTokenEngine(settings);
        this.selectedText = editor.getSelection().trim();

        // Check if cursor or selection is inside an existing single callout or inline pill
        const detected = this.findCalloutAtCursor();
        const inlineDetected = !detected ? this.findInlinePillAtCursor() : null;
        if (detected && this.parseExistingCallout(detected.text)) {
            this.existingRange = { from: detected.from, to: detected.to };
            this.isEditingExisting = true;
        } else if (inlineDetected) {
            this.isInlineMode = true;
            this.isEditingExisting = true;
            this.existingRange = {
                from: { line: inlineDetected.line, ch: inlineDetected.match.from },
                to: { line: inlineDetected.line, ch: inlineDetected.match.to }
            };
            this.calloutType = inlineDetected.match.type;
            this.titleText = inlineDetected.match.label;
            this.applyPresetAndMetadata(inlineDetected.match.type, inlineDetected.match.metadata);
        } else {
            this.contentText = this.selectedText || 'Callout content goes here...';

            const presetKey = (this.settings.defaultPreset ?? 'obsidian-glass').trim().toLowerCase();
            const customPreset = presetKey
                ? (this.settings.customStyles || []).find(s => s.name.toLowerCase() === presetKey)
                : undefined;
            const stdPreset = !customPreset && presetKey
                ? (this.settings.standardStyles?.[presetKey] || DEFAULT_STANDARD_STYLES[presetKey])
                : undefined;
            const preset = customPreset || stdPreset;

            if (preset) {
                const rawName = customPreset ? customPreset.name : presetKey;
                this.calloutType = rawName;
                this.titleText = rawName
                    .split(/[-_\s]+/)
                    .filter(Boolean)
                    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
                    .join(' ');
                this.bgColor = preset.bg || '';
                this.borderColor = preset.border || '';
                this.titleColor = preset.titleColor || '';
                this.textColor = preset.text || '';
                this.linkColor = preset.link || '';
                this.iconName = preset.icon || 'pencil';
                this.iconColor = preset.iconColor || '';
                this.gradient = preset.gradient || '';
                this.font = preset.font || '';
                this.fontSize = preset.fontSize ?? 3;
                this.borderWidth = preset.borderWidth || '1px';
                this.borderStyle = preset.borderStyle || 'solid';
                this.borderRadius = preset.borderRadius || '8px';
                this.neon = preset.neon || '';
                this.compact = Boolean(preset.compact);
                this.center = Boolean(preset.center);
                this.titleCenter = Boolean(preset.titleCenter);
                this.noIcon = Boolean(preset.noIcon);
            } else {
                this.calloutType = 'note';
                this.titleText = 'Note';
            }
        }
    }

    private findCalloutAtCursor(): { text: string; from: { line: number; ch: number }; to: { line: number; ch: number } } | null {
        const selection = this.editor.getSelection();
        if (selection && /^\s*>\s*\[!([a-zA-Z0-9_-]+)(?:\|[^\]]+)?\]/m.test(selection)) {
            const cursorFrom = this.editor.getCursor('from');
            const cursorTo = this.editor.getCursor('to');
            return { text: selection, from: cursorFrom, to: cursorTo };
        }

        return findCalloutBlockAtCursor(this.editor, TOP_CALLOUT_HEADER_RE, this.targetLine);
    }

    private findInlinePillAtCursor(): { match: InlineCalloutMatch; line: number } | null {
        const cursor = this.editor.getCursor();
        const lineNum = this.targetLine ?? cursor.line;
        const lineText = this.editor.getLine(lineNum);
        if (!lineText || !lineText.includes('[!')) return null;

        const matches = findInlineCalloutMatches(lineText);
        if (matches.length === 0) return null;

        const fromCh = this.editor.getCursor('from').ch;
        const toCh = this.editor.getCursor('to').ch;
        for (const match of matches) {
            if (cursor.ch >= match.from && cursor.ch <= match.to) {
                return { match, line: lineNum };
            }
            if (fromCh !== toCh && fromCh <= match.to && toCh >= match.from) {
                return { match, line: lineNum };
            }
        }
        return null;
    }

    private applyPresetAndMetadata(typeName: string, metaStr: string): void {
        const lower = typeName.toLowerCase();
        const std = this.settings.standardStyles?.[lower] || DEFAULT_STANDARD_STYLES[lower];
        if (std) {
            this.bgColor = std.bg;
            this.borderColor = std.border;
            this.iconName = std.icon;
        }
        const custom =
            (this.settings.customStyles || []).find(s => s.name.toLowerCase() === lower) ||
            (this.settings.inlinePresets || []).find(s => s.name.toLowerCase() === lower);
        if (custom) {
            this.bgColor = custom.bg || '#448aff';
            this.borderColor = custom.border || '#448aff';
            this.textColor = custom.text || '';
            this.linkColor = custom.link || '';
            this.titleColor = custom.titleColor || '';
            this.iconColor = custom.iconColor || '';
            this.iconName = custom.icon || 'pencil';
            this.font = custom.font || '';
            this.fontSize = custom.fontSize ?? 3;
            this.borderWidth = custom.borderWidth || '1px';
            this.borderStyle = custom.borderStyle || 'solid';
            this.borderRadius = custom.borderRadius || '8px';
            this.neon = custom.neon || '';
            this.gradient = custom.gradient || '';
            this.compact = !!custom.compact;
            this.center = !!custom.center;
            this.titleCenter = !!custom.titleCenter;
            this.noIcon = !!custom.noIcon;
        }

        if (metaStr) {
            const parsed = parseMetadata(
                metaStr,
                this.settings.standardColors,
                this.settings.customColors,
                (this.settings.customLayouts || []).map(l => l.name)
            );
            const cfg = parsed.config;
            if (cfg.bg) this.bgColor = cfg.bg;
            if (cfg.border) this.borderColor = cfg.border;
            if (cfg.text) this.textColor = cfg.text;
            if (cfg.link) this.linkColor = cfg.link;
            if (cfg.titleColor) this.titleColor = cfg.titleColor;
            if (cfg.iconColor) this.iconColor = cfg.iconColor;
            if (cfg.icon) this.iconName = cfg.icon;
            if (cfg.font) this.font = cfg.font;
            if (cfg.fontSize) this.fontSize = cfg.fontSize;
            if (cfg.borderWidth) this.borderWidth = cfg.borderWidth;
            if (cfg.borderStyle) this.borderStyle = cfg.borderStyle;
            if (cfg.radius) this.borderRadius = cfg.radius;
            if (cfg.neon) this.neon = cfg.neon;
            if (cfg.gradient) this.gradient = cfg.gradient;
            if (cfg.col) this.colCount = cfg.col;
            if (cfg.compact !== undefined) this.compact = cfg.compact;
            if (cfg.center !== undefined) this.center = cfg.center;
            if (cfg.titleCenter !== undefined) this.titleCenter = cfg.titleCenter;
            if (cfg.noIcon !== undefined) this.noIcon = cfg.noIcon;
        }
    }

    private parseExistingCallout(markdown: string): boolean {
        const lines = markdown.split('\n');
        if (lines.length === 0) return false;

        const headerLine = lines[0];
        const headMatch = headerLine.match(SINGLE_CALLOUT_HEADER_RE);
        if (!headMatch) return false;

        const rawType = headMatch[1].trim();
        if (rawType.toLowerCase() === 'multi-callout') {
            return false;
        }

        this.calloutType = rawType;
        const pipeMeta = headMatch[2] ? headMatch[2].trim() : '';
        this.fold = normalizeCalloutFold(headMatch[3]);
        let rawTitle = headMatch[4] ? headMatch[4].trim() : '';

        // Extract metadata span in title if present: e.g. "(bg:red, link:yellow) My Title" or "My Title (bg:red)"
        let metaStr = pipeMeta;
        const extracted = extractMetadata(rawTitle, (this.settings.customLayouts || []).map(l => l.name));
        if (extracted) {
            metaStr = metaStr ? `${metaStr}, ${extracted.content}` : extracted.content;
            rawTitle = extracted.title;
        }

        this.titleText = rawTitle || this.calloutType.charAt(0).toUpperCase() + this.calloutType.slice(1);

        // Extract clean body lines (strip leading > and optional space)
        const bodyLines = lines.slice(1).map(l => l.replace(/^\s*>\s?/, ''));
        this.contentText = bodyLines.join('\n');

        this.applyPresetAndMetadata(this.calloutType, metaStr);
        return true;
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

        // 1. Unified Studio Header + Sticky Live Preview
        const header = this.renderStudioHeader(contentEl, {
            icon: this.iconName || 'line-md-compass-loop',
            title: this.isEditingExisting
                ? (this.isInlineMode ? 'Edit Inline Pill' : 'Edit Callout')
                : (this.isInlineMode ? 'Inline Callout Pill' : 'Callout Studio'),
            subtitle: this.isInlineMode
                ? `Inline: [!${this.calloutType}: ${this.titleText || 'Label'}]`
                : `Type: [!${this.calloutType}]`,
            badge: this.isEditingExisting ? 'Editing' : undefined,
            activeMode: this.isInlineMode ? 'inline' : 'single',
            onSwitchMode: (mode) => {
                if (mode === 'multi') {
                    this.closeSuggesters();
                    this.close();
                    new MultiColumnBuilderModal(this.app, this.settings, this.editor, {
                        initialDraft: this.toDraft(),
                        existingRange: this.existingRange,
                        plugin: this.plugin
                    }).open();
                } else if (mode === 'inline' || mode === 'single') {
                    this.isInlineMode = mode === 'inline';
                    this.renderModal();
                }
            }
        });

        const previewWrap = header.createDiv({ cls: 'sc-bento-preview-strip' });
        this.liveCalloutWrapper = previewWrap.createDiv({ cls: 'sc-live-preview-wrap' });
        this.updateLivePreview();

        // 2. Two-Column Universal Bento Body
        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const grid = body.createDiv({ cls: 'sc-bento-grid' });
        const draft = this.toDraft();
        this.renderUniversalCalloutBento(grid, draft, {
            settings: this.settings,
            isInlineMode: this.isInlineMode,
            editorRows: 3,
            contentPlaceholder: 'Type callout content, [[links]], #tags, or lists...',
            onChange: () => {
                this.syncFromDraft(draft);
                this.updateLivePreview();
            },
            onTypeChange: (val, d) => {
                this.applyPresetToDraft(d, val, this.settings, { updateTitle: true });
                this.syncFromDraft(d);
                this.renderModal();
            }
        });

        // 3. Unified Studio Footer
        this.renderStudioFooter(contentEl, {
            leftBtn: {
                label: 'Save as Preset',
                icon: 'bookmark-plus',
                onClick: () => {
                    const defaultName = this.calloutType && !['note', 'tip', 'info', 'warning', 'danger', 'success', 'question', 'quote', 'bug', 'example', 'summary', 'important', 'caution', 'todo'].includes(this.calloutType.toLowerCase())
                        ? this.calloutType
                        : '';
                    const existingSaved =
                        (this.isInlineMode
                            ? (this.settings.inlinePresets || []).find(s => s.name.toLowerCase() === defaultName.toLowerCase())
                            : (this.settings.customStyles || []).find(s => s.name.toLowerCase() === defaultName.toLowerCase()));
                    new SavePresetDialogModal(
                        this.app,
                        defaultName,
                        async (name, showInCmd) => {
                            await this.saveCurrentAsPreset(name, showInCmd);
                        },
                        {
                            title: this.isInlineMode ? 'Save Inline Pill Preset' : 'Save Callout Style Preset',
                            desc: this.isInlineMode
                                ? 'Enter a name for this inline pill preset to reuse it via [!your-pill: Label] and in settings.'
                                : 'Enter a name for this custom callout style to reuse it via > [!your-preset] and in settings.',
                            placeholder: this.isInlineMode ? 'my-inline-pill' : 'my-custom-style',
                            showInCommandPalette: existingSaved?.showInCommandPalette
                        }
                    ).open();
                }
            },
            primaryLabel: this.isInlineMode
                ? (this.isEditingExisting ? 'Update Inline Pill' : 'Insert Inline Pill')
                : (this.isEditingExisting ? 'Update Callout' : 'Insert Into Note'),
            primaryIcon: 'line-md-document-add-twotone',
            onCancel: () => this.close(),
            onPrimary: () => {
                this.insertCallout();
                this.close();
            }
        });
    }

    private async saveCurrentAsPreset(name: string, showInCommandPalette = false): Promise<void> {
        const cleanName = name.trim().toLowerCase().replace(/\s+/g, '-');
        if (!cleanName) {
            new Notice('Please enter a valid preset name.');
            return;
        }

        const newStyle: CalloutStyle = {
            name: cleanName,
            bg: this.bgColor,
            border: this.borderColor,
            text: this.textColor || '',
            link: this.linkColor || '',
            titleColor: this.titleColor || '',
            iconColor: this.iconColor || '',
            icon: this.iconName || 'pencil',
            font: this.font || '',
            fontSize: this.fontSize,
            borderWidth: this.borderWidth,
            borderStyle: this.borderStyle,
            borderRadius: this.borderRadius,
            neon: this.neon || '',
            gradient: this.gradient || '',
            compact: !!this.compact,
            center: !!this.center,
            titleCenter: !!this.titleCenter,
            noIcon: !!this.noIcon,
            showInCommandPalette
        };

        if (this.isInlineMode) {
            if (!this.settings.inlinePresets) {
                this.settings.inlinePresets = [];
            }
            const existingIdx = this.settings.inlinePresets.findIndex(s => s.name.toLowerCase() === cleanName);
            if (existingIdx >= 0) {
                this.settings.inlinePresets[existingIdx] = newStyle;
                new Notice(`Updated inline pill preset "${cleanName}"!`);
            } else {
                this.settings.inlinePresets.push(newStyle);
                new Notice(`Saved inline pill preset "${cleanName}"!`);
            }
        } else {
            if (!this.settings.customStyles) {
                this.settings.customStyles = [];
            }
            const existingIdx = this.settings.customStyles.findIndex(s => s.name.toLowerCase() === cleanName);
            if (existingIdx >= 0) {
                this.settings.customStyles[existingIdx] = newStyle;
                new Notice(`Updated custom style preset "${cleanName}"!`);
            } else {
                this.settings.customStyles.push(newStyle);
                new Notice(`Saved custom style preset "${cleanName}"!`);
            }
        }

        if (this.plugin && typeof this.plugin.saveSettings === 'function') {
            await this.plugin.saveSettings();
        }

        this.calloutType = cleanName;
        this.updateLivePreview();
        this.renderModal();
    }

    private toDraft(): UniversalCalloutDraft {
        return {
            type: this.calloutType,
            title: this.titleText,
            content: this.contentText,
            bgColor: this.bgColor,
            borderColor: this.borderColor,
            titleColor: this.titleColor,
            iconColor: this.iconColor,
            textColor: this.textColor,
            linkColor: this.linkColor,
            neon: this.neon,
            gradient: this.gradient,
            iconName: this.iconName,
            font: this.font,
            fontSize: this.fontSize,
            borderWidth: this.borderWidth,
            borderStyle: this.borderStyle,
            borderRadius: this.borderRadius,
            colCount: this.colCount,
            compact: this.compact,
            center: this.center,
            titleCenter: this.titleCenter,
            noIcon: this.noIcon,
            fold: this.fold
        };
    }

    private syncFromDraft(d: UniversalCalloutDraft): void {
        this.calloutType = d.type;
        this.titleText = d.title;
        this.contentText = d.content;
        this.bgColor = d.bgColor;
        this.borderColor = d.borderColor;
        this.titleColor = d.titleColor;
        this.iconColor = d.iconColor;
        this.textColor = d.textColor;
        this.linkColor = d.linkColor;
        this.neon = d.neon;
        this.gradient = d.gradient;
        this.iconName = d.iconName;
        this.font = d.font;
        this.fontSize = d.fontSize;
        this.borderWidth = d.borderWidth;
        this.borderStyle = d.borderStyle;
        this.borderRadius = d.borderRadius;
        this.colCount = d.colCount ?? null;
        this.compact = d.compact;
        this.center = d.center;
        this.titleCenter = d.titleCenter;
        this.noIcon = d.noIcon;
        this.fold = d.fold || '';
    }

    private updateLivePreview(): void {
        if (!this.liveCalloutWrapper) return;
        this.liveCalloutWrapper.empty();

        if (this.isInlineMode) {
            const serialized = serializeMetadata(this.draftToCalloutConfig(this.toDraft(), this.settings));
            const sub = this.modalEl.querySelector('.sc-bento-subtitle');
            if (sub) {
                sub.textContent = `Inline: [!${this.calloutType}: ${this.titleText || 'Label'}]`;
            }
            const previewSentence = this.liveCalloutWrapper.createDiv({ cls: 'sc-inline-preview-row' });
            previewSentence.createSpan({ text: 'Preview in sentence: ' });
            const pill = buildInlineCalloutPill(
                {
                    from: 0,
                    to: 0,
                    type: this.calloutType,
                    metadata: serialized,
                    label: this.titleText || 'Label'
                },
                this.tokenEngine,
                Boolean(this.settings.continuousIconAnimation)
            );
            previewSentence.appendChild(pill);
            return;
        }

        renderUnifiedCalloutNode({
            app: this.app,
            component: this.resetPreviewComponent(),
            container: this.liveCalloutWrapper,
            style: this.draftToCalloutStyle(this.toDraft()),
            type: this.calloutType,
            title: this.titleText,
            content: this.contentText,
            col: this.colCount,
            fold: this.fold
        });
    }

    private insertCallout(): void {
        const serialized = serializeMetadata(this.draftToCalloutConfig(this.toDraft(), this.settings));
        const metaStr = serialized ? ` (${serialized})` : '';

        if (this.isInlineMode) {
            const pillMarkdown = `[!${this.calloutType}${metaStr}: ${this.titleText || 'Label'}]`;
            if (this.existingRange) {
                this.editor.replaceRange(pillMarkdown, this.existingRange.from, this.existingRange.to);
                new Notice('Inline Callout Pill updated!');
            } else {
                this.editor.replaceSelection(pillMarkdown);
                new Notice('Inserted Inline Callout Pill!');
            }
            return;
        }

        const foldToken = normalizeCalloutFold(this.fold);
        const header = `> [!${this.calloutType}]${foldToken}${metaStr} ${this.titleText}\n`;
        const body = this.contentText
            .split('\n')
            .map(l => `> ${l}`)
            .join('\n');

        const fullBlock = `${header}${body}\n`;
        if (this.existingRange) {
            this.editor.replaceRange(fullBlock.trimEnd() + '\n', this.existingRange.from, this.existingRange.to);
            new Notice('Callout updated!');
        } else {
            this.editor.replaceSelection(fullBlock);
            new Notice('Inserted Callout!');
        }
    }

    onClose(): void {
        this.liveCalloutWrapper = null;
        super.onClose();
    }
}

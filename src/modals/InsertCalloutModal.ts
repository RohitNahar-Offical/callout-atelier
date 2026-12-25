import { App, Editor, Notice } from 'obsidian';
import { CalloutDraft, SpecialCalloutsSettings } from '../types';
import { DEFAULT_STANDARD_STYLES } from '../constants';
import {
    applyMetadataToDraft,
    applyPresetToDraft,
    createDefaultDraft,
    createInitialDraftFromDefaultPreset,
    draftToCalloutConfig,
    draftToCalloutStyle,
    parseSingleCalloutMarkdown,
    serializeSingleCalloutMarkdown,
    styleFromDraft
} from '../core/CalloutModel';
import { serializeMetadata } from '../parser';
import { TOP_CALLOUT_HEADER_RE, findCalloutBlockAtCursor } from '../utils';
import { renderUnifiedCalloutNode } from '../ui/UIComponents';
import { StyleTokenEngine } from '../core/StyleTokenEngine';
import { ContentOriginTracker, PresetContentMigrator } from '../core/PresetContentMigrator';
import { InlineCalloutMatch, findInlineCalloutMatches } from '../core/InlineCalloutParser';
import { buildInlineCalloutPill } from '../rendering/InlineCalloutEngine';
import { BaseScModal } from './BaseScModal';
import { MultiColumnBuilderModal } from './MultiColumnBuilderModal';
import { SavePresetDialogModal } from './SavePresetDialogModal';

export class InsertCalloutModal extends BaseScModal {
    private settings: SpecialCalloutsSettings;
    private editor: Editor;
    private selectedText: string;
    private liveCalloutWrapper: HTMLElement | null = null;

    private existingRange: { from: { line: number; ch: number }; to: { line: number; ch: number } } | null = null;
    private isEditingExisting = false;
    private targetLine?: number;
    private plugin?: { saveSettings?: () => Promise<void> };
    private isInlineMode = false;
    private tokenEngine: StyleTokenEngine;
    private contentTracker = new ContentOriginTracker();
    private draft: CalloutDraft;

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

        const detected = this.findCalloutAtCursor();
        const inlineDetected = !detected ? this.findInlinePillAtCursor() : null;
        const parsedBlock = detected ? parseSingleCalloutMarkdown(detected.text, settings) : null;

        if (detected && parsedBlock) {
            this.draft = parsedBlock;
            this.existingRange = { from: detected.from, to: detected.to };
            this.isEditingExisting = true;
        } else if (inlineDetected) {
            this.isInlineMode = true;
            this.isEditingExisting = true;
            this.existingRange = {
                from: { line: inlineDetected.line, ch: inlineDetected.match.from },
                to: { line: inlineDetected.line, ch: inlineDetected.match.to }
            };
            this.draft = createDefaultDraft({
                type: inlineDetected.match.type,
                title: inlineDetected.match.label
            });
            applyPresetToDraft(this.draft, inlineDetected.match.type, settings);
            applyMetadataToDraft(this.draft, inlineDetected.match.metadata, settings);
        } else {
            this.draft = createInitialDraftFromDefaultPreset(settings, this.selectedText, {
                inline: initialInlineMode
            });
            if (!this.selectedText) {
                this.contentTracker.capture('single', {
                    title: this.draft.title,
                    content: this.draft.content
                });
            }
        }
    }

    private findCalloutAtCursor(): { text: string; from: { line: number; ch: number }; to: { line: number; ch: number } } | null {
        const selection = this.editor.getSelection();
        if (selection && /^\s*>\s*\[!([a-zA-Z0-9_-]+)(?:\|[^\]]+)?\]/m.test(selection)) {
            return {
                text: selection,
                from: this.editor.getCursor('from'),
                to: this.editor.getCursor('to')
            };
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

    onOpen(): void {
        this.modalEl.addClass('sc-inserter-modal', 'sc-bento-modal');
        this.renderModal();
    }

    private renderModal(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');
        this.closeSuggesters();

        const header = this.renderStudioHeader(contentEl, {
            icon: this.draft.iconName || 'line-md-compass-loop',
            title: this.isEditingExisting
                ? (this.isInlineMode ? 'Edit inline pill' : 'Edit callout')
                : (this.isInlineMode ? 'Inline callout pill' : 'Callout Atelier'),
            subtitle: this.isInlineMode
                ? `Inline: [!${this.draft.type}: ${this.draft.title || 'Label'}]`
                : `Type: [!${this.draft.type}]`,
            badge: this.isEditingExisting ? 'Editing' : undefined,
            activeMode: this.isInlineMode ? 'inline' : 'single',
            onSwitchMode: (mode) => {
                if (mode === 'multi') {
                    this.closeSuggesters();
                    this.close();
                    const carryDraft = PresetContentMigrator.shouldCarryDraftToDashboard({
                        isEditingExisting: this.isEditingExisting,
                        hasSelectedText: Boolean(this.selectedText),
                        draftHasUserText: !this.isEditingExisting && !this.selectedText
                            ? this.contentTracker.hasAnyUserEdit('single', {
                                title: this.draft.title,
                                content: this.draft.content
                            })
                            : true
                    });
                    new MultiColumnBuilderModal(this.app, this.settings, this.editor, {
                        initialDraft: carryDraft ? { ...this.draft } : undefined,
                        existingRange: this.existingRange,
                        plugin: this.plugin
                    }).open();
                } else {
                    this.isInlineMode = mode === 'inline';
                    this.renderModal();
                }
            }
        });

        const previewWrap = header.createDiv({ cls: 'sc-bento-preview-strip' });
        this.liveCalloutWrapper = previewWrap.createDiv({ cls: 'sc-live-preview-wrap' });
        this.updateLivePreview();

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const grid = body.createDiv({ cls: 'sc-bento-grid' });
        this.renderUniversalCalloutBento(grid, this.draft, {
            settings: this.settings,
            isInlineMode: this.isInlineMode,
            editorRows: 3,
            contentPlaceholder: 'Type callout content, [[links]], #tags, or lists...',
            onChange: () => this.updateLivePreview(),
            onTypeChange: (val, d) => {
                const keepCustomTitle = this.isEditingExisting || this.contentTracker.isTitleUserEdited('single', d.title);
                const keepCustomContent = this.isEditingExisting || Boolean(this.selectedText) || this.contentTracker.isContentUserEdited('single', d.content);
                applyPresetToDraft(d, val, this.settings, { updateTitle: !keepCustomTitle });
                if (!this.isEditingExisting && !this.selectedText && (!keepCustomTitle || !keepCustomContent)) {
                    this.contentTracker.capture('single', {
                        title: keepCustomTitle ? '' : d.title,
                        content: keepCustomContent ? '' : d.content
                    });
                }
                this.renderModal();
            }
        });

        this.renderStudioFooter(contentEl, {
            leftButtons: [
                {
                    label: 'Copy Markdown',
                    icon: 'generative-copy-text',
                    onClick: () => {
                        const md = serializeSingleCalloutMarkdown(this.draft, this.settings, { inline: this.isInlineMode });
                        void this.copyMarkdownToClipboard(
                            md,
                            this.isInlineMode ? 'Copied inline pill Markdown!' : 'Copied callout Markdown!'
                        );
                    }
                },
                {
                    label: 'Save as preset',
                    icon: 'bookmark-plus',
                    onClick: () => this.openSavePresetDialog()
                }
            ],
            primaryLabel: this.isInlineMode
                ? (this.isEditingExisting ? 'Update inline pill' : 'Insert inline pill')
                : (this.isEditingExisting ? 'Update callout' : 'Insert into note'),
            primaryIcon: 'line-md-document-add-twotone',
            onCancel: () => this.close(),
            onPrimary: () => {
                this.insertCallout();
                this.close();
            }
        });
    }

    private openSavePresetDialog(): void {
        const lowerType = (this.draft.type || '').toLowerCase();
        const isStandard = Boolean(DEFAULT_STANDARD_STYLES[lowerType]);
        const defaultName = this.draft.type && !isStandard ? this.draft.type : '';
        const list = this.isInlineMode ? this.settings.inlinePresets : this.settings.customStyles;
        const existingSaved = (list || []).find(s => s.name.toLowerCase() === defaultName.toLowerCase());

        new SavePresetDialogModal(
            this.app,
            defaultName,
            async (name, showInCmd) => {
                await this.saveCurrentAsPreset(name, showInCmd);
            },
            {
                title: this.isInlineMode ? 'Save inline pill preset' : 'Save callout style preset',
                desc: this.isInlineMode
                    ? 'Enter a name for this inline pill preset to reuse it via [!your-pill: Label] and in settings.'
                    : 'Enter a name for this custom callout style to reuse it via > [!your-preset] and in settings.',
                placeholder: this.isInlineMode ? 'my-inline-pill' : 'my-custom-style',
                showInCommandPalette: existingSaved?.showInCommandPalette
            }
        ).open();
    }

    private async saveCurrentAsPreset(name: string, showInCommandPalette = false): Promise<void> {
        const cleanName = name.trim().toLowerCase().replace(/\s+/g, '-');
        if (!cleanName) {
            new Notice('Please enter a valid preset name.');
            return;
        }

        const newStyle = styleFromDraft(this.draft, cleanName, showInCommandPalette);
        const list = this.isInlineMode
            ? (this.settings.inlinePresets ??= [])
            : (this.settings.customStyles ??= []);
        const existingIdx = list.findIndex(s => s.name.toLowerCase() === cleanName);

        if (existingIdx >= 0) {
            list[existingIdx] = newStyle;
            new Notice(`Updated ${this.isInlineMode ? 'inline pill' : 'custom style'} preset "${cleanName}"!`);
        } else {
            list.push(newStyle);
            new Notice(`Saved ${this.isInlineMode ? 'inline pill' : 'custom style'} preset "${cleanName}"!`);
        }

        await this.plugin?.saveSettings?.();
        this.draft.type = cleanName;
        this.renderModal();
    }

    private updateLivePreview(): void {
        if (!this.liveCalloutWrapper) return;
        this.liveCalloutWrapper.empty();

        if (this.isInlineMode) {
            const serialized = serializeMetadata(draftToCalloutConfig(this.draft, this.settings));
            const sub = this.modalEl.querySelector('.sc-bento-subtitle');
            if (sub) {
                sub.textContent = `Inline: [!${this.draft.type}: ${this.draft.title || 'Label'}]`;
            }
            const previewSentence = this.liveCalloutWrapper.createDiv({ cls: 'sc-inline-preview-row' });
            previewSentence.createSpan({ text: 'Preview in sentence: ' });
            previewSentence.appendChild(
                buildInlineCalloutPill(
                    {
                        from: 0,
                        to: 0,
                        type: this.draft.type,
                        metadata: serialized,
                        label: this.draft.title || 'Label'
                    },
                    this.tokenEngine,
                    Boolean(this.settings.continuousIconAnimation)
                )
            );
            return;
        }

        renderUnifiedCalloutNode({
            app: this.app,
            component: this.resetPreviewComponent(),
            container: this.liveCalloutWrapper,
            style: draftToCalloutStyle(this.draft),
            type: this.draft.type,
            title: this.draft.title,
            content: this.draft.content,
            col: this.draft.colCount,
            fold: this.draft.fold
        });
    }

    private insertCallout(): void {
        const md = serializeSingleCalloutMarkdown(this.draft, this.settings, { inline: this.isInlineMode });
        if (this.isInlineMode) {
            if (this.existingRange) {
                this.editor.replaceRange(md, this.existingRange.from, this.existingRange.to);
                new Notice('Inline callout pill updated!');
            } else {
                this.editor.replaceSelection(md);
                new Notice('Inserted inline callout pill!');
            }
            return;
        }

        const fullBlock = `${md}\n`;
        if (this.existingRange) {
            this.editor.replaceRange(fullBlock.trimEnd() + '\n', this.existingRange.from, this.existingRange.to);
            new Notice('Callout updated!');
        } else {
            this.editor.replaceSelection(fullBlock);
            new Notice('Inserted callout!');
        }
    }

    onClose(): void {
        this.liveCalloutWrapper = null;
        super.onClose();
    }
}

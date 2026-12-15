/**
 * Special Callouts - Main Plugin Entry Point
 * Advanced callout styling with grid layouts, custom colors, gradients, glow effects, and multi-column support
 * 
 * IMPORTANT: Before modifying this file, read RULES.md for mandatory protocols.
 * 
 * @author ROHIT-NAHAR
 * @license MIT
 */

import { Plugin, Editor, Menu, MarkdownView } from 'obsidian';
import { SpecialCalloutsSettings } from './src/types';
import { DEFAULT_SETTINGS, buildStarterCustomLayouts, buildStarterInlinePresets } from './src/constants';
import { CalloutProcessor } from './src/processor';
import { clearMetadataCache } from './src/parser';
import { isCursorInMultiCallout, clearUtilsCaches } from './src/utils';
import { SpecialCalloutsSettingTab } from './src/settings/SettingsTab';
import { InsertCalloutModal } from './src/modals/InsertCalloutModal';
import { MultiColumnBuilderModal } from './src/modals/MultiColumnBuilderModal';
import { clearIconPickerCache } from './src/modals/IconPickerModal';
import { CalloutEditorSuggest, buildLayoutMarkdown } from './src/ui/CalloutEditorSuggest';
import { registerAnimatedUiIcons } from './src/ui/animatedIcons';
import { renderUiIcon, clearUiIconCache } from './src/ui/iconUtils';
import { ChangelogService } from './src/services/ChangelogService';
import { InlineCalloutEngine } from './src/rendering/InlineCalloutEngine';

/**
 * Main plugin class
 */
export default class SpecialCallouts extends Plugin {
    settings: SpecialCalloutsSettings;
    private processor: CalloutProcessor;
    private inlineEngine: InlineCalloutEngine;
    private changelogService: ChangelogService;
    private registeredStyleCommands: Set<string> = new Set();

    async onload(): Promise<void> {
        await this.loadSettings();

        // Initialize callout processor, inline pill engine & changelog service
        this.processor = new CalloutProcessor(this.settings);
        this.inlineEngine = new InlineCalloutEngine(this.settings);
        this.changelogService = new ChangelogService({
            app: this.app,
            getVersion: () => this.manifest.version,
            getSettings: () => this.settings,
            saveSettings: () => this.saveSettings()
        });

        // Add settings tab
        this.addSettingTab(new SpecialCalloutsSettingTab(this.app, this));

        // Register commands, >[! / [! autocomplete suggest & Live Preview inline pill extension
        this.registerCommands();
        this.registerEditorSuggest(new CalloutEditorSuggest(this.app, () => this.settings));
        this.registerEditorExtension(this.inlineEngine.createEditorExtension());

        // Register markdown post processor for callouts & inline pills
        this.registerMarkdownPostProcessor((element) => {
            if (element.classList?.contains('callout')) {
                this.processor.processCallout(element);
            }
            const nested = element.querySelectorAll<HTMLElement>('.callout');
            for (let i = 0; i < nested.length; i++) {
                this.processor.processCallout(nested[i]);
            }
            this.inlineEngine.processReadingView(element);
        });

        // Live Preview (Editing Mode) observer for dynamic CodeMirror 6 widget additions with debounced RAF batching
        const pendingNodes: Set<HTMLElement> = new Set();
        let rafId: number | null = null;

        const processPendingNodes = () => {
            rafId = null;
            if (pendingNodes.size === 0) return;

            for (const el of pendingNodes) {
                if (!el.isConnected) continue;

                if (el.classList.contains('callout')) {
                    this.processor.processCallout(el);
                } else {
                    const callouts = el.querySelectorAll<HTMLElement>('.callout');
                    const len = callouts.length;
                    for (let j = 0; j < len; j++) {
                        this.processor.processCallout(callouts[j]);
                    }
                }
            }
            pendingNodes.clear();
        };

        const livePreviewObserver = new MutationObserver((mutations) => {
            let queued = false;
            for (let i = 0; i < mutations.length; i++) {
                const mutation = mutations[i];
                for (let j = 0; j < mutation.addedNodes.length; j++) {
                    const node = mutation.addedNodes[j];
                    if (node.nodeType === 1) {
                        const el = node as HTMLElement;
                        const cls = (typeof el.className === "string" ? el.className : (typeof (el.className as unknown as { baseVal?: string })?.baseVal === "string" ? (el.className as unknown as { baseVal?: string }).baseVal : "")) || "";
                        // Early fast-path exit for non-editor structural UI nodes
                        if (cls && (
                            cls.includes('tree-item') ||
                            cls.includes('nav-folder') ||
                            cls.includes('workspace-ribbon') ||
                            cls.includes('status-bar') ||
                            cls.includes('menu') ||
                            cls.includes('tooltip') ||
                            cls.includes('suggestion')
                        )) {
                            continue;
                        }

                        if (el.classList.contains('callout')) {
                            pendingNodes.add(el);
                            queued = true;
                        } else if (el.childElementCount > 0 && (
                            cls.includes('cm-embed-block') ||
                            cls.includes('cm-callout') ||
                            cls.includes('cm-content') ||
                            cls.includes('markdown-rendered') ||
                            cls.includes('workspace-leaf') ||
                            cls.includes('view-content')
                        )) {
                            pendingNodes.add(el);
                            queued = true;
                        }
                    }
                }
            }

            if (queued && rafId === null) {
                rafId = window.requestAnimationFrame(processPendingNodes);
            }
        });

        const targetContainer = this.app.workspace.containerEl || activeDocument.body;
        livePreviewObserver.observe(targetContainer, { childList: true, subtree: true });
        this.register(() => {
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            livePreviewObserver.disconnect();
        });

        // Register right-click context menu in editor
        this.registerEvent(
            this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor) => {
                menu.addItem((item) => {
                    item
                        .setTitle('Callout Studio (Create / Edit)...')
                        .setIcon('layout-grid')
                        .onClick(() => this.openStudioForEditor(editor));
                });
            })
        );

        // Augment Obsidian's Live Preview rendered callout context menu (Edit / Callout type)
        this.registerDomEvent(this.app.workspace.containerEl, 'contextmenu', (evt: MouseEvent) => {
            const target = evt.target as HTMLElement | null;
            const cmCallout = target?.closest<HTMLElement>('.cm-callout');
            if (!cmCallout) return;

            const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
            const editor = activeView?.editor;
            if (!editor) return;

            let targetLine: number | undefined;
            try {
                const cm = (editor as unknown as {
                    cm?: {
                        posAtDOM?: (node: Node) => number;
                        state?: { doc?: { lineAt?: (pos: number) => { number: number } } };
                    };
                }).cm;
                if (cm?.posAtDOM && cm.state?.doc?.lineAt) {
                    const pos = cm.posAtDOM(cmCallout);
                    targetLine = cm.state.doc.lineAt(pos).number - 1;
                }
            } catch {
                targetLine = undefined;
            }

            window.requestAnimationFrame(() => {
                const doc = cmCallout.ownerDocument;
                const menus = doc.querySelectorAll<HTMLElement>('.menu');
                const menuEl = menus.length > 0 ? menus[menus.length - 1] : null;
                if (!menuEl || menuEl.querySelector('.sc-callout-studio-menu-item')) return;

                const menuGroup = menuEl.querySelector<HTMLElement>('.menu-group') || menuEl;
                menuGroup.createDiv({ cls: 'menu-separator' });
                const itemEl = menuGroup.createDiv({ cls: 'menu-item sc-callout-studio-menu-item' });
                const iconEl = itemEl.createDiv({ cls: 'menu-item-icon' });
                renderUiIcon(iconEl, 'line-md-edit');
                itemEl.createDiv({ cls: 'menu-item-title', text: 'Edit in Callout Studio' });

                itemEl.addEventListener('mouseenter', () => {
                    menuEl.querySelectorAll('.menu-item.selected').forEach(el => el.removeClass('selected'));
                    itemEl.addClass('selected');
                });
                itemEl.addEventListener('click', (clickEvt) => {
                    clickEvt.preventDefault();
                    clickEvt.stopPropagation();
                    doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
                    if (menuEl.isConnected) menuEl.remove();
                    this.openStudioForEditor(editor, targetLine);
                });
            });
        });

        // Process already-mounted callouts & defer icon registration / changelog check until layout is ready
        this.app.workspace.onLayoutReady(() => {
            const initRaf = window.requestAnimationFrame(() => {
                registerAnimatedUiIcons();
                this.processor.reprocessContainer(this.app.workspace.containerEl);
            });
            this.register(() => window.cancelAnimationFrame(initRaf));

            const changelogTimer = window.setTimeout(() => {
                void this.changelogService.checkVersionChangelog();
            }, 1000);
            this.register(() => window.clearTimeout(changelogTimer));
        });

        // Re-sync animated icons when switching between Editing Mode and Reading View / Preview tabs
        let layoutSyncTimer: number | null = null;
        this.register(() => {
            if (layoutSyncTimer !== null) {
                window.clearTimeout(layoutSyncTimer);
                layoutSyncTimer = null;
            }
        });
        this.registerEvent(
            this.app.workspace.on('layout-change', () => {
                if (layoutSyncTimer !== null) {
                    window.clearTimeout(layoutSyncTimer);
                }
                layoutSyncTimer = window.setTimeout(() => {
                    layoutSyncTimer = null;
                    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
                    const targetRoot = activeView?.containerEl || this.app.workspace.containerEl;
                    this.processor.reprocessContainer(targetRoot);
                    this.processor.restartAnimatedIcons(targetRoot);
                }, 80);
            })
        );
    }

    private openStudioForEditor(editor: Editor, targetLine?: number): void {
        if (isCursorInMultiCallout(editor, targetLine)) {
            new MultiColumnBuilderModal(this.app, this.settings, editor, { targetLine, plugin: this }).open();
        } else {
            new InsertCalloutModal(this.app, this.settings, editor, targetLine, this).open();
        }
    }

    /**
     * Registers core and custom plugin commands
     */
    private registerCommands(): void {
        // Unified Callout Studio (Create / Edit Single & Multi)
        this.addCommand({
            id: 'open-special-callout-studio',
            name: 'Callout Studio (Create / Edit Single & Multi)...',
            editorCallback: (editor) => this.openStudioForEditor(editor)
        });

        this.addCommand({
            id: 'view-changelog',
            name: "View What's New / Changelog",
            callback: () => {
                void this.openChangelogModal();
            }
        });

        this.registerStyleCommands();
    }

    /**
     * Registers one insert command per saved custom style.
     */
    private registerStyleCommands(): void {
        this.settings.customStyles
            .filter((style) => style.showInCommandPalette === true)
            .forEach((style) => {
                const id = `insert-${style.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
                if (this.registeredStyleCommands.has(id)) return;
                this.registeredStyleCommands.add(id);

                this.addCommand({
                    id,
                    name: `Insert "${style.name}" Callout`,
                    editorCallback: (editor) => this.insertCalloutTemplate(editor, style.name)
                });
            });

        (this.settings.customLayouts || [])
            .filter((layout) => layout.showInCommandPalette === true)
            .forEach((layout) => {
                const id = `insert-layout-${layout.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
                if (this.registeredStyleCommands.has(id)) return;
                this.registeredStyleCommands.add(id);

                this.addCommand({
                    id,
                    name: `Insert "${layout.name}" Layout`,
                    editorCallback: (editor) => {
                        editor.replaceRange(buildLayoutMarkdown(layout), editor.getCursor());
                    }
                });
            });

        (this.settings.inlinePresets || [])
            .filter((pill) => pill.showInCommandPalette === true)
            .forEach((pill) => {
                const id = `insert-inline-${pill.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
                if (this.registeredStyleCommands.has(id)) return;
                this.registeredStyleCommands.add(id);

                this.addCommand({
                    id,
                    name: `Insert "${pill.name}" Inline Pill`,
                    editorCallback: (editor) => {
                        const sel = editor.getSelection().trim();
                        const token = `[!${pill.name}: ${sel}]`;
                        const cursor = editor.getCursor('from');
                        editor.replaceSelection(token);
                        if (!sel) {
                            editor.setCursor({ line: cursor.line, ch: cursor.ch + token.length - 1 });
                        }
                    }
                });
            });
    }

    /**
     * Helper to insert a callout template
     */
    private insertCalloutTemplate(editor: Editor, type: string): void {
        const cursor = editor.getCursor();
        const calloutText = `> [!${type}]\n> `;
        editor.replaceRange(calloutText, cursor);
        editor.setCursor({ line: cursor.line + 1, ch: 2 });
    }

    onunload(): void {
        this.processor.cleanup();
        this.inlineEngine.cleanup();
        clearMetadataCache();
        clearUtilsCaches();
        clearUiIconCache();
        clearIconPickerCache();
    }

    /**
     * Fetches version.md and displays the ChangelogModal.
     */
    async openChangelogModal(): Promise<void> {
        await this.changelogService.openChangelogModal();
    }

    /**
     * Loads settings, filling in defaults the saved file predates.
     */
    async loadSettings(): Promise<void> {
        const saved = ((await this.loadData()) || {}) as Partial<SpecialCalloutsSettings>;

        this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
        this.settings.customStyles = Array.isArray(saved.customStyles) ? saved.customStyles : (DEFAULT_SETTINGS.customStyles || []);
        this.settings.inlinePresets = Array.isArray(saved.inlinePresets) ? saved.inlinePresets : buildStarterInlinePresets();
        this.settings.customColors = Array.isArray(saved.customColors) ? saved.customColors : (DEFAULT_SETTINGS.customColors || []);
        this.settings.customLayouts = Array.isArray(saved.customLayouts) ? saved.customLayouts : buildStarterCustomLayouts();
        if (Array.isArray(saved.customLayouts) && saved.lastVersion !== this.manifest.version) {
            const existingLayoutNames = new Set(this.settings.customLayouts.map(l => l.name.toLowerCase()));
            for (const starter of buildStarterCustomLayouts()) {
                if (!existingLayoutNames.has(starter.name.toLowerCase())) {
                    this.settings.customLayouts.push(starter);
                    existingLayoutNames.add(starter.name.toLowerCase());
                }
            }
        }
        this.settings.standardStyles = Object.assign({}, DEFAULT_SETTINGS.standardStyles, saved.standardStyles);
        this.settings.standardColors = Object.assign({}, DEFAULT_SETTINGS.standardColors, saved.standardColors);
        if (typeof saved.defaultPreset !== 'string') {
            this.settings.defaultPreset = DEFAULT_SETTINGS.defaultPreset;
        }
    }

    async saveSettings(): Promise<void> {
        await this.saveData(this.settings);
        this.registerStyleCommands();
        clearMetadataCache();
        if (this.processor) {
            this.processor.updateSettings(this.settings);
            this.processor.reprocessContainer(this.app.workspace.containerEl);
        }
        if (this.inlineEngine) {
            this.inlineEngine.updateSettings(this.settings);
        }
    }
}


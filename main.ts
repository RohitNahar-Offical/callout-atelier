/**
 * Special Callouts - Main Plugin Entry Point
 * Advanced callout styling with grid layouts, custom colors, gradients, glow effects, and multi-column support
 * 
 * IMPORTANT: Before modifying this file, read RULES.md for mandatory protocols.
 * 
 * @author ROHIT-NAHAR
 * @license MIT
 */

import { Plugin, Editor, Menu, MenuItem, MarkdownView } from 'obsidian';
import { SpecialCalloutsSettings } from './src/types';
import { migrateSettings } from './src/core/migration';
import { CalloutProcessor } from './src/processor';
import { ThemeSurface, clearColorEngineCache } from './src/core/ColorEngine';
import { clearMetadataCache } from './src/parser';
import { isCursorInMultiCallout, clearUtilsCaches } from './src/utils';
import { SpecialCalloutsSettingTab } from './src/settings/SettingsTab';
import { InsertCalloutModal } from './src/modals/InsertCalloutModal';
import { MultiColumnBuilderModal } from './src/modals/MultiColumnBuilderModal';
import { QuickCalloutModal } from './src/modals/QuickCalloutModal';
import { clearIconPickerCache } from './src/modals/IconPickerModal';
import { CalloutEditorSuggest } from './src/ui/CalloutEditorSuggest';
import { buildLayoutMarkdown } from './src/core/CalloutModel';
import { registerAnimatedUiIcons } from './src/ui/animatedIcons';
import { renderUiIcon, clearUiIconCache } from './src/ui/iconUtils';
import { ChangelogService } from './src/services/ChangelogService';
import { toggleCalloutFoldAtCursor, wrapSelectionInCallout } from './src/services/editorActions';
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
    private registeredStyleCommandNames: Map<string, string> = new Map();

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

        // Register markdown post processor for callouts & inline pills (higher priority so inline pills beat third-party tokenizers)
        this.registerMarkdownPostProcessor((element) => {
            if (element.classList?.contains('callout')) {
                this.processor.processCallout(element);
            }
            const nested = element.querySelectorAll<HTMLElement>('.callout');
            for (let i = 0; i < nested.length; i++) {
                this.processor.processCallout(nested[i]);
            }
            this.inlineEngine.processReadingView(element);
        }, -100);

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
                    if (node.nodeType !== Node.ELEMENT_NODE) continue;

                    const el = node as HTMLElement;
                    const isCallout = el.classList.contains('callout');
                    if (!isCallout && el.childElementCount === 0) continue;

                    const cls = (typeof el.className === 'string'
                        ? el.className
                        : (typeof (el.className as unknown as { baseVal?: string })?.baseVal === 'string'
                            ? (el.className as unknown as { baseVal?: string }).baseVal
                            : '')) || '';

                    // Early fast-path exit for non-editor structural UI nodes
                    if (cls && (
                        cls.includes('tree-item') ||
                        cls.includes('nav-folder') ||
                        cls.includes('workspace-ribbon') ||
                        cls.includes('status-bar') ||
                        cls.includes('menu') ||
                        cls.includes('tooltip') ||
                        cls.includes('suggestion') ||
                        cls.includes('setting-item') ||
                        cls.includes('modal')
                    )) {
                        continue;
                    }

                    if (isCallout) {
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

            if (queued && rafId === null) {
                rafId = window.requestAnimationFrame(processPendingNodes);
            }
        });

        const targetContainer = this.app.workspace.containerEl || activeDocument.body;
        let observerStarted = false;
        this.register(() => {
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            if (observerStarted) livePreviewObserver.disconnect();
        });

        // Register right-click context menu in editor with submenu (Callout, Dashboard, Pill)
        this.registerEvent(
            this.app.workspace.on('editor-menu', (menu: Menu, editor: Editor) => {
                menu.addItem((item) => {
                    const submenuItem = item
                        .setTitle('Callout Atelier (Create / Edit)...')
                        .setIcon('layout-grid')
                        .onClick(() => this.openStudioForEditor(editor)) as MenuItem & { setSubmenu?: () => Menu };

                    if (typeof submenuItem.setSubmenu === 'function') {
                        const submenu = submenuItem.setSubmenu();

                        submenu.addItem((sub: MenuItem) => {
                            sub
                                .setTitle('Callout')
                                .setIcon('message-square')
                                .onClick(() => {
                                    registerAnimatedUiIcons();
                                    new InsertCalloutModal(this.app, this.settings, editor, undefined, this, false).open();
                                });
                        });

                        submenu.addItem((sub: MenuItem) => {
                            sub
                                .setTitle('Dashboard')
                                .setIcon('layout-grid')
                                .onClick(() => {
                                    registerAnimatedUiIcons();
                                    new MultiColumnBuilderModal(this.app, this.settings, editor, { plugin: this }).open();
                                });
                        });

                        submenu.addItem((sub: MenuItem) => {
                            sub
                                .setTitle('Pill')
                                .setIcon('tag')
                                .onClick(() => {
                                    registerAnimatedUiIcons();
                                    new InsertCalloutModal(this.app, this.settings, editor, undefined, this, true).open();
                                });
                        });

                        submenu.addSeparator();

                        submenu.addItem((sub: MenuItem) => {
                            sub
                                .setTitle('Edit')
                                .setIcon('pencil')
                                .onClick(() => this.openStudioForEditor(editor));
                        });
                    }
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
                registerAnimatedUiIcons();
                renderUiIcon(iconEl, 'line-md-edit');
                itemEl.createDiv({ cls: 'menu-item-title', text: 'Edit in Callout Atelier' });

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

        // Process already-mounted callouts & start observer only after layout is ready (zero cold-start DOM churn)
        this.app.workspace.onLayoutReady(() => {
            const initRaf = window.requestAnimationFrame(() => {
                this.processor.reprocessContainer(this.app.workspace.containerEl);
                livePreviewObserver.observe(targetContainer, { childList: true, subtree: true });
                observerStarted = true;
            });
            this.register(() => window.cancelAnimationFrame(initRaf));

            const idleIconTimer = window.setTimeout(() => {
                registerAnimatedUiIcons();
            }, 1500);
            this.register(() => window.clearTimeout(idleIconTimer));

            const changelogTimer = window.setTimeout(() => {
                void this.changelogService.checkVersionChangelog();
            }, 1000);
            this.register(() => window.clearTimeout(changelogTimer));
        });

        // Re-adapt callout palettes immediately when Obsidian theme surface or polarity changes
        const sampleThemeSurface = (): ThemeSurface => {
            const isLight = activeDocument.body?.classList?.contains('theme-light') ?? false;
            const cs = activeDocument.defaultView?.getComputedStyle(activeDocument.body);
            const bgPrimary = cs?.getPropertyValue('--background-primary')?.trim() || (isLight ? '#ffffff' : '#1e1e1e');
            const textNormal = cs?.getPropertyValue('--text-normal')?.trim() || (isLight ? '#222222' : '#dadada');
            const accent = cs?.getPropertyValue('--text-accent')?.trim() || undefined;
            return { polarity: isLight ? 'light' : 'dark', bgPrimary, textNormal, accent };
        };

        let lastSurface = sampleThemeSurface();
        this.processor.setThemeSurface(lastSurface);
        let lastSurfaceKey = `${lastSurface.polarity}|${lastSurface.bgPrimary}|${lastSurface.textNormal}`;

        this.registerEvent(
            this.app.workspace.on('css-change', () => {
                const nextSurface = sampleThemeSurface();
                const nextKey = `${nextSurface.polarity}|${nextSurface.bgPrimary}|${nextSurface.textNormal}`;
                if (nextKey === lastSurfaceKey) return;
                lastSurface = nextSurface;
                lastSurfaceKey = nextKey;
                clearColorEngineCache();
                this.processor.setThemeSurface(nextSurface);
                this.processor.reprocessContainer(this.app.workspace.containerEl);
            })
        );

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
        registerAnimatedUiIcons();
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
            name: 'Create / Edit Callout (Single & Multi)...',
            editorCallback: (editor) => this.openStudioForEditor(editor)
        });

        this.addCommand({
            id: 'quick-callout-switcher',
            name: 'Quick insert / apply callout style...',
            editorCallback: (editor) => new QuickCalloutModal(this.app, this.settings, editor).open()
        });

        this.addCommand({
            id: 'toggle-callout-fold',
            name: 'Toggle callout fold state (none / open / closed)',
            editorCallback: (editor) => {
                toggleCalloutFoldAtCursor(editor);
            }
        });

        this.addCommand({
            id: 'wrap-selection-callout',
            name: 'Wrap selection in default callout',
            editorCallback: (editor) => wrapSelectionInCallout(editor, this.settings.defaultPreset)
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
     * Registers one insert command per saved custom style, layout, and inline pill.
     */
    private registerStyleCommands(): void {
        this.refreshStyleCommands();
    }

    /**
     * Synchronizes dynamic command palette entries with current settings,
     * registering newly enabled items and removing stale/disabled/deleted ones.
     */
    public refreshStyleCommands(): void {
        const desired = new Map<string, { name: string; editorCallback: (editor: Editor) => void }>();

        for (const style of this.settings.customStyles || []) {
            if (style?.showInCommandPalette !== true || !style.name) continue;
            const id = `insert-${style.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
            const styleName = style.name;
            desired.set(id, {
                name: `Insert "${styleName}" Callout`,
                editorCallback: (editor) => this.insertCalloutTemplate(editor, styleName)
            });
        }

        for (const layout of this.settings.customLayouts || []) {
            if (layout?.showInCommandPalette !== true || !layout.name) continue;
            const id = `insert-layout-${layout.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
            const layoutName = layout.name;
            const fallbackLayout = layout;
            desired.set(id, {
                name: `Insert "${layoutName}" Layout`,
                editorCallback: (editor) => {
                    const currentLayout = (this.settings.customLayouts || []).find(
                        (l) => l.name.toLowerCase() === layoutName.toLowerCase()
                    ) || fallbackLayout;
                    editor.replaceRange(buildLayoutMarkdown(currentLayout), editor.getCursor());
                }
            });
        }

        for (const pill of this.settings.inlinePresets || []) {
            if (pill?.showInCommandPalette !== true || !pill.name) continue;
            const id = `insert-inline-${pill.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
            const pillName = pill.name;
            desired.set(id, {
                name: `Insert "${pillName}" Inline Pill`,
                editorCallback: (editor) => {
                    const sel = editor.getSelection().trim();
                    const token = `[!${pillName}: ${sel}]`;
                    const cursor = editor.getCursor('from');
                    editor.replaceSelection(token);
                    if (!sel) {
                        editor.setCursor({ line: cursor.line, ch: cursor.ch + token.length - 1 });
                    }
                }
            });
        }

        const removeCmd = (this as unknown as { removeCommand?: (id: string) => void }).removeCommand;

        // Unregister commands that were disabled, deleted, or whose display name changed
        for (const existingId of Array.from(this.registeredStyleCommands)) {
            const nextSpec = desired.get(existingId);
            const prevName = this.registeredStyleCommandNames.get(existingId);
            if (!nextSpec || (prevName !== undefined && prevName !== nextSpec.name)) {
                removeCmd?.call(this, existingId);
                this.registeredStyleCommands.delete(existingId);
                this.registeredStyleCommandNames.delete(existingId);
            }
        }

        // Register new (or renamed) commands
        for (const [id, spec] of desired) {
            if (this.registeredStyleCommands.has(id)) continue;
            this.registeredStyleCommands.add(id);
            this.registeredStyleCommandNames.set(id, spec.name);
            this.addCommand({
                id,
                name: spec.name,
                editorCallback: spec.editorCallback
            });
        }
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
        clearColorEngineCache();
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
        const { settings } = migrateSettings(saved, this.manifest.version);
        this.settings = settings;
    }

    async saveSettings(): Promise<void> {
        await this.saveData(this.settings);
        this.refreshStyleCommands();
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


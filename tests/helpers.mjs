/**
 * Loads a TypeScript module from src/ so tests run against the real source rather than a
 * transcribed copy — a copy would drift and quietly stop testing anything.
 *
 * esbuild is already a build dependency, so this adds nothing to install.
 */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', 'package.json'));
const esbuild = require('esbuild');

const cache = new Map();

/**
 * @param {string} relativePath - path from the plugin root, e.g. 'src/parser.ts'
 * @returns {Promise<Record<string, unknown>>} the module's exports
 */
export async function loadModule(relativePath) {
    if (cache.has(relativePath)) return cache.get(relativePath);

    const result = esbuild.buildSync({
        entryPoints: [join(here, '..', relativePath)],
        bundle: true,
        format: 'esm',
        platform: 'neutral',
        write: false,
        // Obsidian's runtime is not available under `node --test`; nothing exercised here
        // touches it, but parser/utils could gain such an import later.
        external: ['obsidian'],
    });

    const code = result.outputFiles[0].text;
    const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
    cache.set(relativePath, mod);
    return mod;
}

let stubCounter = 0;

/**
 * Loads a TypeScript module from src/ with virtual runtime stubs (e.g. 'obsidian', '@codemirror/*')
 * so modules with UI/editor imports can still be unit-tested in Node.
 *
 * @param {string} relativePath - path from the plugin root, e.g. 'src/modals/SettingsModals.ts'
 * @param {Record<string, Record<string, unknown>>} stubs - map of module specifier -> exported bindings
 * @returns {Promise<Record<string, unknown>>} the module's exports
 */
export async function loadModuleWithStubs(relativePath, stubs = {}) {
    const stubKey = `__scTestStubs_${++stubCounter}`;
    globalThis[stubKey] = stubs;
    const stubNames = Object.keys(stubs);

    const result = await esbuild.build({
        entryPoints: [join(here, '..', relativePath)],
        bundle: true,
        format: 'esm',
        platform: 'neutral',
        write: false,
        plugins: stubNames.length > 0 ? [{
            name: 'sc-test-stubs',
            setup(build) {
                for (const modName of stubNames) {
                    const escaped = modName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    build.onResolve({ filter: new RegExp(`^${escaped}$`) }, (args) => ({
                        path: args.path,
                        namespace: 'sc-test-stub'
                    }));
                }
                build.onLoad({ filter: /.*/, namespace: 'sc-test-stub' }, (args) => {
                    const exportsObj = stubs[args.path] || {};
                    const lines = Object.keys(exportsObj).map(
                        (k) => `export const ${k} = globalThis[${JSON.stringify(stubKey)}][${JSON.stringify(args.path)}][${JSON.stringify(k)}];`
                    );
                    return { contents: lines.join('\n'), loader: 'js' };
                });
            }
        }] : [],
        external: stubNames.length > 0 ? [] : ['obsidian'],
    });

    const code = result.outputFiles[0].text;
    return await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}

/** Minimal Obsidian runtime stub for loading modal/rendering modules under node --test. */
export function createObsidianStub(overrides = {}) {
    class BaseModalStub {
        constructor(app) {
            this.app = app;
            this.modalEl = {};
            this.contentEl = {};
        }
        open() {}
        close() {}
    }
    class BaseComponentStub {
        load() {}
        unload() {}
    }
    class NoticeStub {
        constructor(message) {
            this.message = message;
        }
    }
    class FuzzySuggestModalStub extends BaseModalStub {
        setPlaceholder() {}
    }
    class EditorSuggestStub {
        constructor(app) {
            this.app = app;
        }
    }
    class SettingStub {
        constructor(containerEl) {
            this.containerEl = containerEl;
        }
        setName() { return this; }
        setDesc() { return this; }
        addText() { return this; }
        addToggle() { return this; }
        addButton() { return this; }
        addDropdown() { return this; }
    }

    return {
        App: class App {},
        Component: BaseComponentStub,
        Editor: class Editor {},
        EditorSuggest: EditorSuggestStub,
        FuzzySuggestModal: FuzzySuggestModalStub,
        MarkdownRenderer: { render: async () => {} },
        Modal: BaseModalStub,
        Notice: NoticeStub,
        Setting: SettingStub,
        TFile: class TFile {},
        getIconIds: () => ['pencil', 'sparkles', 'flame', 'check', 'info', 'zap', 'layers'],
        setIcon: () => {},
        ...overrides
    };
}

/** The default palette, so colour tests do not depend on the user's settings. */
export const PALETTE = {
    red: '#e74c3c',
    blue: '#3498db',
    green: '#2ecc71',
    grey: '#95a5a6',
};

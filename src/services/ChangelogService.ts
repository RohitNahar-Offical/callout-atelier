import { App, requestUrl } from 'obsidian';
import { SpecialCalloutsSettings } from '../types';
import { ChangelogModal } from '../modals/ChangelogModal';

const VERSION_URLS = [
    'https://raw.githubusercontent.com/RohitNahar-Offical/callout-atelier/main/version.md',
    'https://raw.githubusercontent.com/RohitNahar-Offical/callout-atelier/dev/version.md'
] as const;

export interface ChangelogServiceDeps {
    app: App;
    getVersion: () => string;
    getSettings: () => SpecialCalloutsSettings;
    saveSettings: () => Promise<void>;
}

/**
 * Handles version-change detection and remote release note presentation.
 */
export class ChangelogService {
    private readonly deps: ChangelogServiceDeps;

    constructor(deps: ChangelogServiceDeps) {
        this.deps = deps;
    }

    async checkVersionChangelog(): Promise<void> {
        const currentVersion = this.deps.getVersion();
        const settings = this.deps.getSettings();
        if (!settings.lastVersion || settings.lastVersion !== currentVersion) {
            settings.lastVersion = currentVersion;
            await this.deps.saveSettings();
            await this.openChangelogModal();
        }
    }

    async openChangelogModal(): Promise<void> {
        try {
            const currentVersion = this.deps.getVersion();
            let content = '';

            for (const url of VERSION_URLS) {
                try {
                    const response = await requestUrl({ url });
                    if (response.status === 200 && response.text) {
                        content = response.text;
                        if (content.includes(currentVersion)) break;
                    }
                } catch {
                    // Network or branch unreachable; try next fallback
                }
            }

            if (content && content.trim().length > 0) {
                new ChangelogModal(this.deps.app, content, currentVersion).open();
            }
        } catch (err) {
            console.error('Callout Atelier: failed to display changelog', err as Error);
        }
    }
}

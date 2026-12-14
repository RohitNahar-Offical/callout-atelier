import { App, Component, MarkdownRenderer, Modal } from 'obsidian';

/**
 * Displays release notes from version.md after plugin installation or update.
 */
export class ChangelogModal extends Modal {
    private content: string;
    private version: string;
    private renderComponent: Component;

    constructor(app: App, content: string, version = '') {
        super(app);
        this.content = content;
        this.version = version;
        this.renderComponent = new Component();
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-changelog-modal-container');
        contentEl.addClass('sc-changelog-modal');

        const header = contentEl.createDiv({ cls: 'sc-changelog-header' });
        header.createDiv({
            cls: 'sc-changelog-title',
            text: "What's new in Callout Atelier"
        });
        if (this.version) {
            header.createSpan({
                cls: 'sc-changelog-version-pill',
                text: `v${this.version}`
            });
        }

        const body = contentEl.createDiv({ cls: 'sc-changelog-body' });
        this.renderComponent.load();
        MarkdownRenderer.render(this.app, this.content, body, '', this.renderComponent).catch((err) => {
            console.error('Callout Atelier: failed to render changelog markdown', err as Error);
        });

        const footer = contentEl.createDiv({ cls: 'sc-changelog-footer' });

        const sponsorBtn = footer.createEl('button', {
            type: 'button',
            text: 'Support the developer',
            cls: 'sc-changelog-sponsor-btn'
        });
        sponsorBtn.onclick = () => {
            window.open('https://github.com/sponsors/RohitNahar-Offical', '_blank');
        };

        const closeBtn = footer.createEl('button', {
            type: 'button',
            text: 'Got it!',
            cls: 'mod-cta'
        });
        closeBtn.onclick = () => this.close();
    }

    onClose(): void {
        this.renderComponent.unload();
        this.contentEl.empty();
    }
}

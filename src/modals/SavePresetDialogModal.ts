import { App, Notice } from 'obsidian';
import { BaseScModal } from './BaseScModal';

export interface SavePresetDialogOptions {
    title?: string;
    desc?: string;
    placeholder?: string;
    showInCommandPalette?: boolean;
}

export class SavePresetDialogModal extends BaseScModal {
    private initialName: string;
    private onSave: (name: string, showInCommandPalette: boolean) => Promise<void> | void;
    private modalTitle: string;
    private modalDesc: string;
    private placeholder: string;
    private initialShowInCommandPalette: boolean;

    constructor(
        app: App,
        initialName: string,
        onSave: (name: string, showInCommandPalette: boolean) => Promise<void> | void,
        opts?: SavePresetDialogOptions
    ) {
        super(app);
        this.initialName = initialName;
        this.onSave = onSave;
        this.modalTitle = opts?.title || 'Save layout preset';
        this.modalDesc = opts?.desc || 'Enter a name for this custom preset to reuse it across notes and in settings.';
        this.placeholder = opts?.placeholder || 'my-preset';
        this.initialShowInCommandPalette = Boolean(opts?.showInCommandPalette);
    }

    onOpen(): void {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        modalEl.addClass('sc-bento-modal', 'sc-bento-dialog');
        contentEl.addClass('special-callouts-ui', 'sc-bento-shell');

        this.renderStudioHeader(contentEl, {
            icon: 'bookmark-plus',
            title: this.modalTitle,
            subtitle: this.modalDesc
        });

        const body = contentEl.createDiv({ cls: 'sc-bento-body' });
        const card = this.createBentoCard(body, 'Preset identity', 'tag');

        let presetName = this.initialName || '';
        const field = card.createDiv({ cls: 'sc-bento-field' });
        field.createDiv({ text: `Preset name (e.g. ${this.placeholder})`, cls: 'sc-bento-label' });
        const input = field.createEl('input', {
            type: 'text',
            value: presetName,
            placeholder: this.placeholder,
            cls: 'sc-bento-input'
        });

        const errorEl = card.createDiv({ cls: 'sc-dialog-error sc-hidden', text: 'Please enter a name for the preset.' });

        let showInCommandPalette = this.initialShowInCommandPalette;
        this.createToggleRow(card, {
            label: 'Add to command palette',
            desc: 'Register a quick-insert command (bindable to a hotkey)',
            value: showInCommandPalette,
            onChange: (val) => {
                showInCommandPalette = val;
            }
        });

        const saveAction = async () => {
            const trimmed = presetName.trim();
            if (!trimmed) {
                errorEl.removeClass('sc-hidden');
                new Notice('Please enter a name for the preset.');
                return;
            }
            this.close();
            await this.onSave(trimmed, showInCommandPalette);
        };

        input.addEventListener('input', () => {
            presetName = input.value;
            errorEl.addClass('sc-hidden');
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                void saveAction();
            }
        });
        window.setTimeout(() => input.focus(), 10);

        this.renderStudioFooter(contentEl, {
            primaryLabel: 'Save preset',
            onCancel: () => this.close(),
            onPrimary: () => void saveAction()
        });
    }
}

import { BaseSettingsSection } from './SettingsContext';

/**
 * Renders the Plugin Guide tab with two top-level collapsible sections:
 * 1. Plugin Efficient Usage (open by default) — simple guide to clean preset-first notes.
 * 2. Syntax Guide (collapsed by default) — full parameter & command reference.
 */
export class SyntaxGuideView extends BaseSettingsSection {
    render(container: HTMLElement): void {
        const stack = container.createDiv({ cls: 'sc-settings-stack' });

        // Section 1: Plugin Efficient Usage (open by default)
        this.createCollapsibleGuideSection(stack, 'Plugin Efficient Usage', true, (body) => {
            const compareGrid = this.createBentoGrid(body, 2);

            this.createGuideCodeCard(
                compareGrid,
                'Avoid: Repeating Full Styling',
                '> [!note] (bg:#1e1b4b, border:#818cf8, icon:sparkles) Idea\n> Notes...',
                'Hard to read and slow to update later.'
            );

            this.createGuideCodeCard(
                compareGrid,
                'Best: Save Once as a Preset',
                '> [!obsidian-glass] Idea\n> Notes...',
                'Short, clean Markdown. Edit the preset once and every note updates.'
            );

            const tipsGrid = this.createBentoGrid(body, 2);

            this.createGuideCodeCard(
                tipsGrid,
                'Tweak Only One Option',
                '> [!obsidian-glass] (compact) Quick Tip\n> [!obsidian-glass] (font:mono) Code Note',
                'Start with a preset and add only what changes inside ( ).'
            );

            this.createGuideCodeCard(
                tipsGrid,
                'Short Pills & Named Dashboards',
                'Check [!key-term: OKLCH] by [!deadline-due: Fri]\n> [!multi-callout] (editorial-bento)',
                'Reuse inline pills and saved layout names instead of raw coordinates.'
            );

            this.createGuideTable(body, 'Quick Habits', [
                ['Save Presets', 'Design once in Callout Atelier, reuse with >[!name].'],
                ['Name Colors', 'Add brand colors in Color Palette and write bg:brand.'],
                ['Use Autocomplete', 'Type >[! for blocks, [! for pills, ( for options.'],
                ['Stay Readable', 'Let Light/Dark auto-adapt, or click Auto contrast.']
            ]);
        });

        // Section 2: Theme Generator & Harmony Guide (collapsed by default)
        this.createCollapsibleGuideSection(stack, 'Theme Generator & Harmony Guide', false, (themeBody) => {
            this.createGuideTable(themeBody, 'Controls', [
                ['THEME (Color Dot)', 'Your starting seed color. Every generated color is built around this hue.'],
                ['Harmony Dropdown', 'Controls which partner colors are picked around your seed color (Analogous, Mono, etc.).'],
                ['Mood Dropdown', 'Controls the overall vibe — calm, bright, soft, glowing, or ultra-crisp.'],
                ['Generate', 'Builds a complete, readable palette (background, border, title, icon, text, link) for your active Light/Dark mode.'],
                ['Shuffle (⇄)', 'Rotates your seed color by the golden angle (137.5°) for a fresh, balanced color idea in one click.']
            ]);

            const tablesGrid = this.createBentoGrid(themeBody, 2);
            this.createGuideTable(tablesGrid, 'Harmony Modes (Color Pairing)', [
                ['Analogous', 'Neighboring colors — calm, smooth, great for everyday notes.'],
                ['Mono', 'Shades of one color — clean, minimal, distraction-free.'],
                ['Complementary', 'Opposite colors — bold contrast for alerts or hero boxes.'],
                ['Split', 'Seed + two near-opposites — lively yet easier on the eyes.'],
                ['Triadic', '3 evenly spaced colors — ideal for colorful 3-box dashboards.'],
                ['Tetradic', '4 balanced colors — best for rich 4-box grids and preset sets.']
            ]);

            this.createGuideTable(tablesGrid, 'Moods (Overall Feel)', [
                ['Editorial', 'Muted, classy, easy to read — great for long-form writing.'],
                ['Vivid', 'Brighter accents + subtle gradient — modern SaaS look.'],
                ['Pastel', 'Soft airy surfaces & gentle borders — light and friendly.'],
                ['Neon', 'Dark jewel base + glowing edge (soft elevation in light mode).'],
                ['AAA Crisp', 'Extra-high contrast (≥ 7:1) for maximum readability.']
            ]);

            this.createGuideTable(themeBody, 'Recommended Combinations', [
                ['Mono + Editorial', 'Best for calm reading notes, journals, and study summaries.'],
                ['Analogous + Vivid', 'Best for modern project hubs and feature cards.'],
                ['Complementary + Neon', 'Best for standout warnings, status alerts, and dark themes.'],
                ['Triadic + Pastel', 'Best for friendly multi-column dashboards and study boards.'],
                ['Any + AAA Crisp', 'Best when you need the sharpest possible contrast everywhere.']
            ]);
        });

        // Section 3: Full Syntax Guide (collapsed by default)
        this.createCollapsibleGuideSection(stack, 'Syntax Guide', false, (syntaxBody) => {
            const topGrid = this.createBentoGrid(syntaxBody, 2);

            this.createGuideCodeCard(
                topGrid,
                'Block Callouts & >[! / ( Autocomplete',
                '> [!type] (param:value, flag) Title Text\n> [!type]+ Expanded collapsible  |  > [!type]- Collapsed\n> Content lines...',
                'Type >[! for callouts, presets, and layouts. Type ( after [!type] or [!pill to autocomplete metadata keys and values—normal title text like (Phase 1) never triggers.'
            );

            this.createGuideCodeCard(
                topGrid,
                'Inline Callout Pills & [! Autocomplete',
                'Status [!verified-badge: Done] or [!tip (neon:cyan): Ready]',
                'Type [! mid-sentence to insert styled inline pills inside paragraphs, lists, tables, and blockquotes. Type ( before : for metadata autocomplete.'
            );

            this.createCollapsibleGuideSection(syntaxBody, 'Quick Switcher & Editor Commands', true, (body) => {
                this.createGuideTable(body, '', [
                    ['Quick insert / apply callout style...', 'Fuzzy switcher for standard callouts, custom styles, inline pills, and layouts—works inside existing callouts, on selections, or at the cursor'],
                    ['Toggle callout fold state', 'Cycles none → open (+) → closed (-) on single callouts and nested >> [!type] dashboard panels'],
                    ['Wrap selection in default callout', 'Wraps the active selection or current line in your configured default callout preset in one keystroke'],
                    ['Create / Edit Callout (Single & Multi)...', 'Opens the visual Bento Studio for single callouts, inline pills, or multi-callout grids']
                ]);
            });

            this.createCollapsibleGuideSection(syntaxBody, 'Colors & Gradients', true, (body) => {
                this.createGuideTable(body, '', [
                    ['bg:red or bg:#ff0000', 'Background color tint (15% opacity)'],
                    ['border:red or border:none', 'Border color, or remove border'],
                    ['title:cyan or title:#00e5ff', 'Title text and default icon color'],
                    ['text:white or text:#ffffff', 'Content body text color'],
                    ['icon-color:gold', 'Override icon color independently'],
                    ['link:orange or link:#ff9800', 'Internal and external link color'],
                    ['gradient:#667eea-#764ba2', 'Multi-stop or CSS gradient fill'],
                    ['neon:#00f2ff', 'Outer neon glow (independent of border color/width)']
                ]);
            });

            this.createCollapsibleGuideSection(syntaxBody, 'Typography & Readability', false, (body) => {
                this.createGuideTable(body, '', [
                    ['font:mono / serif / sans / hand / marker', 'Change font family'],
                    ['font-size:1 to 5', 'Relative font size (3 = default)'],
                    ['text:dark-border / light-border', 'Readability outline stroke'],
                    ['text:(white, dark-border)', 'Grouped text color + stroke'],
                    ['title:(cyan, dark-border)', 'Grouped title color + stroke']
                ]);
            });

            this.createCollapsibleGuideSection(syntaxBody, 'Borders & Icons', false, (body) => {
                this.createGuideTable(body, '', [
                    ['bw:2 or border-width:4px', 'Custom border thickness'],
                    ['bs:dashed / dotted / double / solid', 'Border line style'],
                    ['radius:12px or radius:8', 'Corner radius (0 to 30px)'],
                    ['no-icon', 'Hide callout icon'],
                    ['icon:sparkles', 'Custom Lucide, animated, or Obsidian-registered icon (Iconize, Colorful Folders, etc.)']
                ]);
            });

            this.createCollapsibleGuideSection(syntaxBody, 'Layouts, Lists & Multi-Callout Grids', false, (body) => {
                this.createGuideTable(body, '', [
                    ['compact / dense', 'Tighter padding and line-height'],
                    ['center / title:center', 'Center all text or title only'],
                    ['col:2 to col:6', 'Reflow bullet/numbered lists into columns'],
                    ['span:2 to span:6', 'Span N columns inside a multi-callout grid (clamped to grid columns)'],
                    ['style:your-style-name', 'Apply a saved custom style preset']
                ]);
                const examplesGrid = this.createBentoGrid(body, 2);
                this.createGuideCodeCard(
                    examplesGrid,
                    'Multi-Column List (col:3)',
                    '> [!todo] (col:3, compact) Sprint Backlog\n> - Task 1\n> - Task 2\n> - Task 3\n> - Task 4',
                    'Reflows lists into vertical columns inside one callout.'
                );
                this.createGuideCodeCard(
                    examplesGrid,
                    'Multi-Callout Dashboard & span:N',
                    '> [!multi-callout]\n> > [!info] (1:3, span:2, compact) Featured\n> > **1,280**\n>\n> > [!success] (3:3, compact) Status\n> > **$42,500**',
                    'Side-by-side grid tiles separated by an empty ">" line; use span:N to widen any tile.'
                );
            });
        });
    }

    private createCollapsibleGuideSection(
        container: HTMLElement,
        title: string,
        open: boolean,
        renderBody: (body: HTMLElement) => void
    ): void {
        const details = container.createEl('details', { cls: 'sc-guide-details' });
        if (open) details.setAttribute('open', '');
        details.createEl('summary', { text: title });
        const body = details.createDiv({ cls: 'sc-settings-stack' });
        renderBody(body);
    }

    private createGuideTable(container: HTMLElement, title: string, rows: [string, string][]): void {
        const section = container.createDiv({ cls: 'sc-guide-card' });
        if (title) {
            section.createDiv({ text: title, cls: 'sc-guide-heading' });
        }
        const table = section.createEl('table', { cls: 'sc-guide-table' });

        rows.forEach(([param, desc]) => {
            const tr = table.createEl('tr');
            const td1 = tr.createEl('td', { cls: 'sc-guide-td-param' });
            td1.createEl('code', { text: param, cls: 'sc-guide-code' });
            tr.createEl('td', { text: desc, cls: 'sc-guide-td-desc' });
        });
    }

    private createGuideCodeCard(container: HTMLElement, title: string, syntax: string, desc: string): void {
        const card = container.createDiv({ cls: 'sc-guide-card' });
        card.createDiv({ text: title, cls: 'sc-guide-heading' });
        const pre = card.createEl('pre', { cls: 'sc-guide-pre' });
        pre.createEl('code', { text: syntax });
        card.createEl('p', { text: desc, cls: 'sc-guide-desc' });
    }
}

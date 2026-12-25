/**
 * Special Callouts - Constants
 * All constant values and default configurations
 */

import { SpecialCalloutsSettings, CalloutStyle, CalloutConfig, CustomLayout } from './types';

/**
 * How much of the chosen colour `bg:` actually paints.
 *
 * A tint, not a fill — the single most surprising thing about the parameter, and the reason
 * `gradient:` exists. Defined here so the renderer and the settings preview cannot disagree
 * about what a background will look like.
 */
export const BG_TINT_OPACITY = 15;

/**
 * Default standard color palette
 */
export const DEFAULT_STANDARD_COLORS: Record<string, string> = {
    red: '#e74c3c',
    blue: '#3498db',
    green: '#2ecc71',
    yellow: '#f1c40f',
    orange: '#e67e22',
    purple: '#9b59b6',
    pink: '#e84393',
    teal: '#1abc9c',
    grey: '#95a5a6',
    gray: '#95a5a6'
};

/**
 * Obsidian's default callout types with their default colors
 */
export const DEFAULT_STANDARD_STYLES: Record<string, CalloutStyle> = {
    note: { name: 'note', bg: '#448aff', border: '#448aff', text: '', link: '', icon: 'pencil', titleColor: '' },
    abstract: { name: 'abstract', bg: '#00b8d4', border: '#00b8d4', text: '', link: '', icon: 'clipboard-list', titleColor: '' },
    info: { name: 'info', bg: '#00b8d4', border: '#00b8d4', text: '', link: '', icon: 'info', titleColor: '' },
    todo: { name: 'todo', bg: '#0288d1', border: '#0288d1', text: '', link: '', icon: 'check-circle-2', titleColor: '' },
    tip: { name: 'tip', bg: '#00bfa5', border: '#00bfa5', text: '', link: '', icon: 'flame', titleColor: '' },
    success: { name: 'success', bg: '#00c853', border: '#00c853', text: '', link: '', icon: 'check', titleColor: '' },
    question: { name: 'question', bg: '#ffab00', border: '#ffab00', text: '', link: '', icon: 'help-circle', titleColor: '' },
    warning: { name: 'warning', bg: '#ff9100', border: '#ff9100', text: '', link: '', icon: 'alert-triangle', titleColor: '' },
    failure: { name: 'failure', bg: '#ff5252', border: '#ff5252', text: '', link: '', icon: 'x', titleColor: '' },
    danger: { name: 'danger', bg: '#ff1744', border: '#ff1744', text: '', link: '', icon: 'zap', titleColor: '' },
    bug: { name: 'bug', bg: '#ff1744', border: '#ff1744', text: '', link: '', icon: 'bug', titleColor: '' },
    example: { name: 'example', bg: '#7c4dff', border: '#7c4dff', text: '', link: '', icon: 'list', titleColor: '' },
    quote: { name: 'quote', bg: '#9e9e9e', border: '#9e9e9e', text: '', link: '', icon: 'quote', titleColor: '' }
};

/**
 * Obsidian's own aliases for the standard callout types.
 *
 * Obsidian renders `[!tldr]` exactly as `[!abstract]`, but the plugin only knew the
 * canonical names, so recolouring abstract in settings left tldr and summary untouched.
 * These resolve to their canonical type instead of becoming entries of their own: the
 * settings list stays thirteen rows rather than twenty-seven near-duplicates, and an alias
 * cannot drift away from the type it is an alias for.
 */
export const CALLOUT_TYPE_ALIASES: Record<string, string> = {
    summary: 'abstract',
    tldr: 'abstract',
    hint: 'tip',
    important: 'tip',
    check: 'success',
    done: 'success',
    help: 'question',
    faq: 'question',
    caution: 'warning',
    attention: 'warning',
    fail: 'failure',
    missing: 'failure',
    error: 'danger',
    cite: 'quote'
};

/**
 * Maps an alias to the standard type it renders as; any other name is returned unchanged.
 */
export function resolveCalloutType(calloutType: string): string {
    const lowered = calloutType.toLowerCase();
    return CALLOUT_TYPE_ALIASES[lowered] || lowered;
}

/**
 * Default callout configuration (for parsing)
 */
export const DEFAULT_CALLOUT_CONFIG: CalloutConfig = {
    bg: '',
    text: '',
    textBorder: '',
    link: '',
    linkBorder: '',
    titleColor: '',
    titleBorder: '',
    border: '',
    borderWidth: '',
    borderStyle: '',
    neon: '',
    radius: '',
    gradient: '',
    font: '',
    fontSize: null,
    col: null,
    customLayout: null,
    compact: false,
    dense: false,
    noIcon: false,
    center: false,
    titleCenter: false,
    icon: null,
    iconColor: '',
    span: null
};

/**
 * Predefined font families
 */
export const FONT_FAMILIES: Record<string, string> = {
    'mono': 'var(--font-monospace)',
    'serif': 'var(--font-interface-theme), ui-serif, serif',
    'sans': 'var(--font-interface), ui-sans-serif, sans-serif',
    'hand': '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive',
    'marker': '"Permanent Marker", "Segoe Print", "Chalkboard", cursive'
};

/**
 * Font size multipliers (1-5 scale, 3 is default/1rem)
 */
export const FONT_SIZES: Record<number, string> = {
    1: '0.85em',
    2: '0.92em',
    3: '1em',
    4: '1.2em',
    5: '1.5em'
};

/**
 * Fields tracked when checking whether a user customized a built-in standard callout style.
 */
export const MODIFIED_STANDARD_FIELDS: ReadonlyArray<keyof CalloutStyle> = [
    'bg',
    'border',
    'icon',
    'text',
    'titleColor',
    'link'
];

/**
 * Returns true if a standard callout style entry differs from its built-in default
 * across any tracked field (bg, border, icon, text, titleColor, link).
 */
export function isStandardStyleModified(
    style?: CalloutStyle | null,
    def?: CalloutStyle | null
): boolean {
    if (!style || !def) return false;
    return (
        (style.bg || '') !== (def.bg || '') ||
        (style.border || '') !== (def.border || '') ||
        (style.icon || '') !== (def.icon || '') ||
        (style.text || '') !== (def.text || '') ||
        (style.titleColor || '') !== (def.titleColor || '') ||
        (style.link || '') !== (def.link || '')
    );
}

/**
 * Curated starter callout style presets — designed for PKM, note-taking, and idea management
 */
export const STARTER_CALLOUT_STYLES: ReadonlyArray<CalloutStyle> = [
    {
        name: 'core-insight',
        bg: '#1e1b4b',
        border: '#818cf8',
        titleColor: '#e0e7ff',
        text: '#e2e8f0',
        link: '#a5b4fc',
        icon: 'sparkles',
        iconColor: '#c084fc',
        gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.18) 0%, rgba(168, 85, 247, 0.10) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '12px',
        titleCenter: true,
        showInCommandPalette: false
    },
    {
        name: 'key-concept',
        bg: '#172554',
        border: '#60a5fa',
        titleColor: '#dbeafe',
        text: '#e2e8f0',
        link: '#93c5fd',
        icon: 'layers',
        iconColor: '#60a5fa',
        font: 'sans',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '10px',
        compact: true,
        showInCommandPalette: false
    },
    {
        name: 'literature-note',
        bg: '#1c1917',
        border: '#fb7185',
        titleColor: '#fecdd3',
        text: '#f5f5f4',
        link: '#fda4af',
        icon: 'book-open',
        iconColor: '#fb7185',
        font: 'serif',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'double',
        borderRadius: '6px',
        showInCommandPalette: false
    },
    {
        name: 'synthesis-hub',
        bg: '#064e3b',
        border: '#34d399',
        titleColor: '#d1fae5',
        text: '#ecfdf5',
        link: '#6ee7b7',
        icon: 'git-branch',
        iconColor: '#34d399',
        gradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(52, 211, 153, 0.08) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '14px',
        showInCommandPalette: false
    },
    {
        name: 'open-question',
        bg: '#422006',
        border: '#fbbf24',
        titleColor: '#fef3c7',
        text: '#fffbeb',
        link: '#fcd34d',
        icon: 'help-circle',
        iconColor: '#fbbf24',
        gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.16) 0%, rgba(217, 119, 6, 0.08) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '12px',
        showInCommandPalette: false
    },
    {
        name: 'action-plan',
        bg: '#0f172a',
        border: '#38bdf8',
        titleColor: '#e0f2fe',
        text: '#e2e8f0',
        link: '#7dd3fc',
        icon: 'list-todo',
        iconColor: '#38bdf8',
        font: 'mono',
        fontSize: 2,
        borderWidth: '3px',
        borderStyle: 'dashed',
        borderRadius: '8px',
        compact: true,
        showInCommandPalette: false
    },
    {
        name: 'decision-log',
        bg: '#0b1320',
        border: '#22d3ee',
        titleColor: '#cffafe',
        text: '#e2e8f0',
        link: '#67e8f9',
        icon: 'scale',
        iconColor: '#22d3ee',
        font: 'mono',
        fontSize: 2,
        neon: '#22d3ee',
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '8px',
        compact: true,
        showInCommandPalette: false
    },
    {
        name: 'reflection-box',
        bg: '#4c0519',
        border: '#f472b6',
        titleColor: '#fce7f3',
        text: '#fdf2f8',
        link: '#f9a8d4',
        icon: 'feather',
        iconColor: '#f472b6',
        gradient: 'radial-gradient(circle, rgba(244, 114, 182, 0.20) 0%, rgba(192, 132, 252, 0.12) 55%, rgba(129, 140, 248, 0.08) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '14px',
        titleCenter: true,
        showInCommandPalette: false
    }
];

export function buildStarterCalloutStyles(): CalloutStyle[] {
    return STARTER_CALLOUT_STYLES.map((preset) => ({ ...preset }));
}

export const STARTER_CUSTOM_LAYOUTS: ReadonlyArray<CustomLayout> = [
    {
        name: 'note-overview',
        cols: 2,
        rows: 2,
        gridAreas: '"area1 area1" "area2 area3"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Core Thesis',
                type: 'info',
                title: 'Core Thesis',
                content: 'Distill the single big idea of this note in 1–2 crisp sentences...',
                bgColor: '#1e1b4b',
                borderColor: '#818cf8',
                iconColor: '#c084fc',
                linkColor: '#a5b4fc',
                gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.18) 0%, rgba(168, 85, 247, 0.10) 100%)',
                iconName: 'sparkles',
                fontSize: 4,
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                titleCenter: true,
                compact: true
            },
            {
                id: 'area2',
                label: 'Key Takeaways',
                type: 'tip',
                title: 'Key Takeaways',
                content: '- Atomic insight one\n- Supporting mental model',
                bgColor: '#064e3b',
                borderColor: '#34d399',
                iconColor: '#34d399',
                iconName: 'git-branch',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Related Links',
                type: 'note',
                title: 'Related Links',
                content: '- [[Linked Concept]]\n- Open follow-up question...',
                bgColor: '#172554',
                borderColor: '#60a5fa',
                iconColor: '#60a5fa',
                iconName: 'layers',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            }
        ]
    },
    {
        name: 'research-canvas',
        cols: 3,
        rows: 3,
        gridAreas: '"area1 area1 area1" "area2 area3 area3" "area2 area3 area3"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Research Question',
                type: 'quote',
                title: 'Research Question',
                content: 'What core problem, hypothesis, or topic are you investigating?',
                bgColor: '#0f172a',
                borderColor: '#38bdf8',
                iconColor: '#38bdf8',
                gradient: 'linear-gradient(90deg, rgba(14, 165, 233, 0.14) 0%, rgba(99, 102, 241, 0.10) 100%)',
                iconName: 'compass',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                titleCenter: true,
                compact: true
            },
            {
                id: 'area2',
                label: 'Sources',
                type: 'example',
                title: 'Sources',
                content: '- Paper / Book\n- Primary Quote\n- Author / Year',
                bgColor: '#1c1917',
                borderColor: '#fb7185',
                iconColor: '#fb7185',
                font: 'mono',
                fontSize: 2,
                iconName: 'book-open',
                borderWidth: '3px',
                borderStyle: 'dashed',
                borderRadius: '10px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Synthesis',
                type: 'note',
                title: 'Synthesis',
                content: 'Connect evidence in your own words to form durable evergreen notes...',
                bgColor: '#1e1b4b',
                borderColor: '#818cf8',
                iconColor: '#a5b4fc',
                linkColor: '#93c5fd',
                iconName: 'sparkles',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px'
            }
        ]
    },
    {
        name: 'sprint-snapshot',
        cols: 3,
        rows: 1,
        gridAreas: '"area1 area2 area3"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Top Priority',
                type: 'info',
                title: 'Top Priority',
                content: '- Core deliverable\n- Next milestone',
                bgColor: '#0f172a',
                borderColor: '#38bdf8',
                iconColor: '#38bdf8',
                font: 'mono',
                fontSize: 2,
                iconName: 'list-todo',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                compact: true
            },
            {
                id: 'area2',
                label: 'Completed',
                type: 'success',
                title: 'Completed',
                content: '- Verified progress\n- Shipped notes',
                bgColor: '#064e3b',
                borderColor: '#34d399',
                iconColor: '#34d399',
                iconName: 'check-circle-2',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Blockers',
                type: 'warning',
                title: 'Blockers',
                content: '- Open decision\n- Waiting on input',
                bgColor: '#422006',
                borderColor: '#fbbf24',
                iconColor: '#fbbf24',
                iconName: 'alert-triangle',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                compact: true
            }
        ]
    },
    {
        name: 'weekly-review',
        cols: 2,
        rows: 2,
        gridAreas: '"area1 area2" "area3 area4"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Wins',
                type: 'success',
                title: 'Wins & Progress',
                content: '- Finished key draft\n- Cleared inbox',
                bgColor: '#064e3b',
                borderColor: '#34d399',
                iconColor: '#34d399',
                gradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(52, 211, 153, 0.08) 100%)',
                iconName: 'git-branch',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            },
            {
                id: 'area2',
                label: 'Lessons',
                type: 'tip',
                title: 'Lessons Learned',
                content: '- What worked well?\n- What surprised me?',
                bgColor: '#172554',
                borderColor: '#60a5fa',
                iconColor: '#60a5fa',
                iconName: 'lightbulb',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Friction',
                type: 'warning',
                title: 'Friction & Risks',
                content: '- Stalled notes or tasks\n- Bottlenecks to clear',
                bgColor: '#422006',
                borderColor: '#fbbf24',
                iconColor: '#fbbf24',
                iconName: 'help-circle',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            },
            {
                id: 'area4',
                label: 'Next Focus',
                type: 'quote',
                title: 'Next Week Focus',
                content: 'Choose the 1–3 outcomes that matter most next week...',
                bgColor: '#4c0519',
                borderColor: '#f472b6',
                iconColor: '#f472b6',
                gradient: 'radial-gradient(circle, rgba(244, 114, 182, 0.18) 0%, rgba(192, 132, 252, 0.10) 100%)',
                iconName: 'feather',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                titleCenter: true,
                compact: true
            }
        ]
    }
];

export function buildStarterCustomLayouts(): CustomLayout[] {
    return STARTER_CUSTOM_LAYOUTS.map((layout) => ({
        ...layout,
        boxes: layout.boxes ? layout.boxes.map((box) => ({ ...box })) : undefined
    }));
}

export const STARTER_INLINE_PRESETS: CalloutStyle[] = [
    {
        name: 'status-verified',
        bg: '#064e3b',
        border: '#10b981',
        titleColor: '#a7f3d0',
        text: '#ecfdf5',
        link: '#6ee7b7',
        icon: 'check-circle-2',
        iconColor: '#34d399',
        neon: '#10b981',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'critical-risk',
        bg: '#450a0a',
        border: '#f87171',
        titleColor: '#fecaca',
        text: '#fef2f2',
        link: '#fca5a5',
        icon: 'alert-triangle',
        iconColor: '#f87171',
        neon: '#ef4444',
        font: 'mono',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '6px'
    },
    {
        name: 'insight-pill',
        bg: '#1e1b4b',
        border: '#818cf8',
        titleColor: '#e0e7ff',
        text: '#e2e8f0',
        link: '#a5b4fc',
        icon: 'sparkles',
        iconColor: '#c084fc',
        gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.24) 0%, rgba(168, 85, 247, 0.16) 100%)',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'fleeting-note',
        bg: '#451a03',
        border: '#f59e0b',
        titleColor: '#fde68a',
        text: '#fef3c7',
        link: '#fcd34d',
        icon: 'pencil-line',
        iconColor: '#fbbf24',
        font: 'hand',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'dashed',
        borderRadius: '8px'
    },
    {
        name: 'evergreen-ref',
        bg: '#14532d',
        border: '#4ade80',
        titleColor: '#dcfce7',
        text: '#f0fdf4',
        link: '#86efac',
        icon: 'sprout',
        iconColor: '#4ade80',
        font: 'serif',
        fontSize: 2,
        borderWidth: '3px',
        borderStyle: 'double',
        borderRadius: '6px'
    },
    {
        name: 'priority-now',
        bg: '#4c0519',
        border: '#fb7185',
        titleColor: '#fecdd3',
        text: '#fff1f2',
        link: '#fda4af',
        icon: 'flame',
        iconColor: '#fb7185',
        neon: '#fb7185',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px',
        compact: true
    },
    {
        name: 'moc-link',
        bg: '#0f172a',
        border: '#2dd4bf',
        titleColor: '#ccfbf1',
        text: '#f0fdfa',
        link: '#5eead4',
        icon: 'compass',
        iconColor: '#5eead4',
        gradient: 'linear-gradient(120deg, rgba(14, 165, 233, 0.24) 0%, rgba(45, 212, 191, 0.20) 50%, rgba(168, 85, 247, 0.22) 100%)',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'concept-axiom',
        bg: '#0f172a',
        border: '#38bdf8',
        titleColor: '#bae6fd',
        text: '#e0f2fe',
        link: '#7dd3fc',
        icon: 'cpu',
        iconColor: '#38bdf8',
        font: 'mono',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'dashed',
        borderRadius: '6px'
    },
    {
        name: 'key-term',
        bg: '#172554',
        border: '#60a5fa',
        titleColor: '#dbeafe',
        text: '#eff6ff',
        link: '#93c5fd',
        icon: 'book-open',
        iconColor: '#60a5fa',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'action-item',
        bg: '#422006',
        border: '#f59e0b',
        titleColor: '#fef3c7',
        text: '#fffbeb',
        link: '#fcd34d',
        icon: 'list-todo',
        iconColor: '#fbbf24',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'dashed',
        borderRadius: '999px',
        compact: true
    },
    {
        name: 'question-open',
        bg: '#2e1065',
        border: '#a78bfa',
        titleColor: '#ede9fe',
        text: '#f5f3ff',
        link: '#c4b5fd',
        icon: 'help-circle',
        iconColor: '#a78bfa',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'source-cite',
        bg: '#134e4a',
        border: '#2dd4bf',
        titleColor: '#ccfbf1',
        text: '#f0fdfa',
        link: '#5eead4',
        icon: 'quote',
        iconColor: '#2dd4bf',
        font: 'serif',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '6px'
    },
    {
        name: 'idea-spark',
        bg: '#3f2e05',
        border: '#facc15',
        titleColor: '#fef9c3',
        text: '#fefce8',
        link: '#fde047',
        icon: 'lightbulb',
        iconColor: '#facc15',
        gradient: 'linear-gradient(120deg, rgba(250, 204, 21, 0.22) 0%, rgba(251, 146, 60, 0.16) 100%)',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'deadline-due',
        bg: '#450a0a',
        border: '#f87171',
        titleColor: '#fee2e2',
        text: '#fef2f2',
        link: '#fca5a5',
        icon: 'calendar-clock',
        iconColor: '#f87171',
        font: 'mono',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '6px',
        compact: true
    }
];

export function buildStarterInlinePresets(): CalloutStyle[] {
    return STARTER_INLINE_PRESETS.map((preset) => ({ ...preset }));
}

/**
 * Default plugin settings
 */
export const DEFAULT_SETTINGS: SpecialCalloutsSettings = {
    customColors: [],
    standardColors: { ...DEFAULT_STANDARD_COLORS },
    customStyles: buildStarterCalloutStyles(),
    inlinePresets: buildStarterInlinePresets(),
    standardStyles: { ...DEFAULT_STANDARD_STYLES },
    customLayouts: buildStarterCustomLayouts(),
    defaultPreset: 'core-insight',
    defaultLayoutPreset: 'note-overview',
    defaultInlinePreset: 'status-verified',
    lastVersion: '',
    continuousIconAnimation: false,
    enableInlineCallouts: true
};

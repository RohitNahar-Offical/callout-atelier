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
 * Curated starter callout style presets — showcasing every Studio styling option
 */
export const STARTER_CALLOUT_STYLES: ReadonlyArray<CalloutStyle> = [
    {
        name: 'nordic-slate',
        bg: '#1e293b',
        border: '#64748b',
        titleColor: '#e2e8f0',
        text: '#cbd5e1',
        link: '#93c5fd',
        icon: 'layers',
        iconColor: '#94a3b8',
        font: 'sans',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '10px',
        compact: true,
        showInCommandPalette: false
    },
    {
        name: 'obsidian-glass',
        bg: '#1e1b4b',
        border: '#818cf8',
        titleColor: '#c7d2fe',
        text: '#e2e8f0',
        link: '#a5b4fc',
        icon: 'sparkles',
        iconColor: '#c084fc',
        gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.16) 0%, rgba(168, 85, 247, 0.10) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '14px',
        titleCenter: true,
        showInCommandPalette: false
    },
    {
        name: 'swiss-editorial',
        bg: '#18181b',
        border: '#f43f5e',
        titleColor: '#fda4af',
        text: '#f4f4f5',
        link: '#fb7185',
        icon: 'book-open',
        iconColor: '#f43f5e',
        font: 'serif',
        fontSize: 4,
        borderWidth: '3px',
        borderStyle: 'double',
        borderRadius: '4px',
        showInCommandPalette: false
    },
    {
        name: 'sage-botanical',
        bg: '#064e3b',
        border: '#34d399',
        titleColor: '#a7f3d0',
        text: '#d1fae5',
        link: '#6ee7b7',
        icon: 'leaf',
        iconColor: '#34d399',
        gradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(52, 211, 153, 0.08) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '16px',
        showInCommandPalette: false
    },
    {
        name: 'amber-warmth',
        bg: '#451a03',
        border: '#fbbf24',
        titleColor: '#fde68a',
        text: '#fef3c7',
        link: '#fcd34d',
        icon: 'sun',
        iconColor: '#fbbf24',
        gradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.16) 0%, rgba(217, 119, 6, 0.08) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '12px',
        center: true,
        showInCommandPalette: false
    },
    {
        name: 'cyan-telemetry',
        bg: '#0b1320',
        border: '#22d3ee',
        titleColor: '#67e8f9',
        text: '#cbd5e1',
        link: '#38bdf8',
        icon: 'terminal',
        iconColor: '#22d3ee',
        font: 'mono',
        fontSize: 2,
        neon: '#22d3ee',
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '6px',
        compact: true,
        showInCommandPalette: false
    },
    {
        name: 'rose-quartz',
        bg: '#4c0519',
        border: '#f472b6',
        titleColor: '#fbcfe8',
        text: '#fce7f3',
        link: '#f9a8d4',
        icon: 'feather',
        iconColor: '#f472b6',
        gradient: 'radial-gradient(circle, rgba(244, 114, 182, 0.22) 0%, rgba(192, 132, 252, 0.14) 55%, rgba(129, 140, 248, 0.10) 100%)',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'solid',
        borderRadius: '15px',
        titleCenter: true,
        showInCommandPalette: false
    },
    {
        name: 'cobalt-blueprint',
        bg: '#0f172a',
        border: '#38bdf8',
        titleColor: '#bae6fd',
        text: '#e0f2fe',
        link: '#7dd3fc',
        icon: 'compass',
        iconColor: '#38bdf8',
        font: 'mono',
        fontSize: 2,
        borderWidth: '3px',
        borderStyle: 'dashed',
        borderRadius: '8px',
        compact: true,
        showInCommandPalette: false
    }
];

export function buildStarterCalloutStyles(): CalloutStyle[] {
    return STARTER_CALLOUT_STYLES.map((preset) => ({ ...preset }));
}

export const STARTER_CUSTOM_LAYOUTS: ReadonlyArray<CustomLayout> = [
    {
        name: 'editorial-bento',
        cols: 2,
        rows: 2,
        gridAreas: '"area1 area1" "area2 area3"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Spotlight',
                type: 'info',
                title: 'Overview Spotlight',
                content: 'Executive summary or primary callout spanning top row...',
                bgColor: '#1e1b4b',
                borderColor: '#818cf8',
                iconColor: '#c084fc',
                linkColor: '#a5b4fc',
                gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.16) 0%, rgba(168, 85, 247, 0.10) 100%)',
                iconName: 'sparkles',
                fontSize: 4,
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '14px',
                titleCenter: true,
                compact: true
            },
            {
                id: 'area2',
                label: 'Key Insights',
                type: 'tip',
                title: 'Key Insights',
                content: '- Refined palette\n- Balanced spacing',
                bgColor: '#064e3b',
                borderColor: '#34d399',
                iconColor: '#34d399',
                iconName: 'leaf',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Architecture',
                type: 'note',
                title: 'Architecture',
                content: 'Supporting notes and structured references...',
                bgColor: '#1e293b',
                borderColor: '#64748b',
                iconColor: '#94a3b8',
                iconName: 'layers',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px',
                compact: true
            }
        ]
    },
    {
        name: 'studio-workspace',
        cols: 3,
        rows: 3,
        gridAreas: '"area1 area1 area1" "area2 area3 area3" "area2 area3 area3"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Top Header',
                type: 'quote',
                title: 'Workspace Banner',
                content: 'Project status, milestone, and active sprint focus...',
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
                label: 'Index',
                type: 'example',
                title: 'Navigation',
                content: '- Core Spec\n- API Routes\n- Benchmarks',
                bgColor: '#18181b',
                borderColor: '#71717a',
                iconColor: '#a1a1aa',
                font: 'mono',
                fontSize: 2,
                iconName: 'terminal',
                borderWidth: '3px',
                borderStyle: 'dashed',
                borderRadius: '10px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Primary Canvas',
                type: 'note',
                title: 'Primary Canvas',
                content: 'Main technical breakdown and architectural notes...',
                bgColor: '#1e1b4b',
                borderColor: '#818cf8',
                iconColor: '#a5b4fc',
                linkColor: '#93c5fd',
                iconName: 'layers',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '12px'
            }
        ]
    },
    {
        name: 'telemetry-trio',
        cols: 3,
        rows: 1,
        gridAreas: '"area1 area2 area3"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Velocity',
                type: 'info',
                title: 'Velocity',
                content: '**98.4%**\nSprint efficiency',
                bgColor: '#0b1320',
                borderColor: '#22d3ee',
                titleColor: '#67e8f9',
                iconColor: '#22d3ee',
                textColor: '#cbd5e1',
                neon: '#22d3ee',
                font: 'mono',
                fontSize: 2,
                iconName: 'terminal',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                center: true,
                compact: true
            },
            {
                id: 'area2',
                label: 'Reliability',
                type: 'success',
                title: 'Reliability',
                content: '**99.98%**\nSystem uptime',
                bgColor: '#064e3b',
                borderColor: '#34d399',
                titleColor: '#a7f3d0',
                iconColor: '#34d399',
                textColor: '#d1fae5',
                iconName: 'check-circle',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                center: true,
                compact: true
            },
            {
                id: 'area3',
                label: 'Review Queue',
                type: 'warning',
                title: 'Review Queue',
                content: '**2 Open**\nPending sign-off',
                bgColor: '#451a03',
                borderColor: '#fbbf24',
                titleColor: '#fde68a',
                iconColor: '#fbbf24',
                textColor: '#fef3c7',
                iconName: 'sun',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '10px',
                center: true,
                compact: true
            }
        ]
    },
    {
        name: 'minimal-quad',
        cols: 2,
        rows: 2,
        gridAreas: '"area1 area2" "area3 area4"',
        showInCommandPalette: false,
        boxes: [
            {
                id: 'area1',
                label: 'Objectives',
                type: 'note',
                title: 'Objectives',
                content: '- Ship v2.1\n- Polish presets',
                bgColor: '#1e293b',
                borderColor: '#64748b',
                titleColor: '#e2e8f0',
                textColor: '#cbd5e1',
                iconName: 'layers',
                col: 2,
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '14px',
                compact: true
            },
            {
                id: 'area2',
                label: 'Botanical',
                type: 'tip',
                title: 'Progress',
                content: 'Verified deliverables...',
                bgColor: '#064e3b',
                borderColor: '#34d399',
                titleColor: '#a7f3d0',
                textColor: '#d1fae5',
                gradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(52, 211, 153, 0.08) 100%)',
                iconName: 'leaf',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '14px',
                compact: true
            },
            {
                id: 'area3',
                label: 'Watchlist',
                type: 'warning',
                title: 'Watchlist',
                content: 'Dependencies & risks...',
                bgColor: '#18181b',
                borderColor: '#f43f5e',
                titleColor: '#fda4af',
                textColor: '#f4f4f5',
                font: 'serif',
                iconName: 'book-open',
                borderWidth: '3px',
                borderStyle: 'double',
                borderRadius: '8px',
                compact: true
            },
            {
                id: 'area4',
                label: 'Quartz',
                type: 'quote',
                title: 'Retrospective',
                content: 'Team reflections & notes...',
                bgColor: '#4c0519',
                borderColor: '#f472b6',
                titleColor: '#fbcfe8',
                textColor: '#fce7f3',
                gradient: 'radial-gradient(circle, rgba(244, 114, 182, 0.22) 0%, rgba(192, 132, 252, 0.14) 100%)',
                iconName: 'feather',
                borderWidth: '3px',
                borderStyle: 'solid',
                borderRadius: '14px',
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
        name: 'verified-badge',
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
        name: 'cyber-alert',
        bg: '#090d16',
        border: '#00f2ff',
        titleColor: '#67e8f9',
        text: '#ecfeff',
        link: '#22d3ee',
        icon: 'zap',
        iconColor: '#00f2ff',
        neon: '#00f2ff',
        font: 'mono',
        fontSize: 2,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '6px'
    },
    {
        name: 'glass-chip',
        bg: '#1e1b4b',
        border: '#818cf8',
        titleColor: '#e0e7ff',
        text: '#e2e8f0',
        link: '#a5b4fc',
        icon: 'sparkles',
        iconColor: '#c084fc',
        gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.24) 0%, rgba(168, 85, 247, 0.16) 100%)',
        fontSize: 3,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'draft-note',
        bg: '#451a03',
        border: '#f59e0b',
        titleColor: '#fde68a',
        text: '#fef3c7',
        link: '#fcd34d',
        icon: 'pencil',
        iconColor: '#fbbf24',
        font: 'hand',
        fontSize: 3,
        borderWidth: '1.5px',
        borderStyle: 'dashed',
        borderRadius: '8px'
    },
    {
        name: 'editorial-tag',
        bg: '#1c1917',
        border: '#a8a29e',
        titleColor: '#f5f5f4',
        text: '#e7e5e4',
        link: '#d6d3d1',
        icon: 'bookmark',
        iconColor: '#d6d3d1',
        font: 'serif',
        fontSize: 3,
        borderWidth: '3px',
        borderStyle: 'double',
        borderRadius: '4px'
    },
    {
        name: 'hot-fix',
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
        name: 'aurora-pill',
        bg: '#0f172a',
        border: '#2dd4bf',
        titleColor: '#ccfbf1',
        text: '#f0fdfa',
        link: '#5eead4',
        icon: 'wand-2',
        iconColor: '#5eead4',
        gradient: 'linear-gradient(120deg, rgba(14, 165, 233, 0.24) 0%, rgba(45, 212, 191, 0.20) 50%, rgba(168, 85, 247, 0.22) 100%)',
        fontSize: 3,
        borderWidth: '1.5px',
        borderStyle: 'solid',
        borderRadius: '999px'
    },
    {
        name: 'blueprint-ref',
        bg: '#0f172a',
        border: '#38bdf8',
        titleColor: '#bae6fd',
        text: '#e0f2fe',
        link: '#7dd3fc',
        icon: 'compass',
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
    defaultPreset: 'obsidian-glass',
    lastVersion: '',
    continuousIconAnimation: false,
    enableInlineCallouts: true
};

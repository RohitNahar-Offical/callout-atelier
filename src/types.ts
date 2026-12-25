/**
 * Special Callouts - Type Definitions
 * All TypeScript interfaces and types
 */

/**
 * Shared visual styling properties across presets, standard styles, and drafts.
 */
export interface CalloutVisualProps {
    bg?: string;
    border?: string;
    text?: string;
    link?: string;
    icon?: string;
    iconColor?: string;
    titleColor?: string;
    font?: string;
    fontSize?: number;
    borderWidth?: string;
    borderStyle?: string;
    borderRadius?: string;
    neon?: string;
    gradient?: string;
    noIcon?: boolean;
    compact?: boolean;
    center?: boolean;
    titleCenter?: boolean;
}

/**
 * Custom callout style definition
 */
export interface CalloutStyle extends CalloutVisualProps {
    name: string;
    bg: string;
    border: string;
    text: string;
    link: string;
    icon: string;
    boldBorder?: boolean;
    showInCommandPalette?: boolean;
}

export type CalloutFold = '' | '+' | '-';

/**
 * Canonical studio/editor draft model for single callouts, inline pills, and dashboard panels.
 */
export interface CalloutDraft {
    type: string;
    title: string;
    content: string;
    bgColor: string;
    borderColor: string;
    titleColor: string;
    iconColor: string;
    textColor: string;
    linkColor: string;
    neon: string;
    gradient: string;
    iconName: string;
    font: string;
    fontSize: number;
    borderWidth: string;
    borderStyle: string;
    borderRadius: string;
    colCount?: number | null;
    compact: boolean;
    center: boolean;
    titleCenter: boolean;
    noIcon: boolean;
    fold?: CalloutFold;
}

/**
 * Saved box style and content configuration within a CustomLayout preset
 */
export interface CustomLayoutBoxPreset {
    id: string;
    label?: string;
    type?: string;
    title?: string;
    content?: string;
    bgColor?: string;
    borderColor?: string;
    titleColor?: string;
    iconColor?: string;
    iconName?: string;
    textColor?: string;
    linkColor?: string;
    neon?: string;
    gradient?: string;
    font?: string;
    fontSize?: number;
    borderWidth?: string;
    borderStyle?: string;
    borderRadius?: string;
    col?: number;
    compact?: boolean;
    center?: boolean;
    titleCenter?: boolean;
    noIcon?: boolean;
}

/**
 * Custom Layout configuration (Grid Areas)
 */
export interface CustomLayout {
    name: string;
    cols: number;
    rows: number;
    gridAreas: string; // CSS grid-template-areas format: '"area1 area2" "area1 area3"'
    boxes?: Array<CustomLayoutBoxPreset>;
    showInCommandPalette?: boolean;
}

/**
 * Plugin settings structure
 */
export interface SpecialCalloutsSettings {
    customColors: Array<{ name: string; hex: string }>;
    standardColors: Record<string, string>;
    customStyles: Array<CalloutStyle>;
    inlinePresets?: Array<CalloutStyle>;
    standardStyles: Record<string, CalloutStyle>;
    customLayouts: Array<CustomLayout>;
    defaultPreset?: string;
    defaultLayoutPreset?: string;
    defaultInlinePreset?: string;
    lastVersion?: string;
    continuousIconAnimation?: boolean;
    enableInlineCallouts?: boolean;
    autoAdaptPolarity?: boolean;
    contrastTarget?: 'aa' | 'aaa';
    defaultHarmonyMood?: 'editorial' | 'vivid' | 'pastel' | 'neon' | 'high-contrast';
}

/**
 * Parsed configuration from callout metadata
 */
export interface CalloutConfig {
    bg: string;
    text: string;
    textBorder: string;
    link: string;
    linkBorder: string;
    titleColor: string;
    titleBorder: string;
    border: string;
    borderWidth: string;
    borderStyle: string;
    neon: string;
    radius: string;
    gradient: string;
    font: string;
    fontSize: number | null;
    col: number | null;
    customLayout: string | null;
    compact: boolean;
    dense: boolean;
    noIcon: boolean;
    center: boolean;
    titleCenter: boolean;
    icon: string | null;
    iconColor: string;
    span: number | null;
}

/**
 * Grid layout configuration
 */
export interface GridConfig {
    position: number;
    columns: number;
    row: number;
    colSpan?: number;
    rowSpan?: number;
}

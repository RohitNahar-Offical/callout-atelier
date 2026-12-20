import type { App } from 'obsidian';

export interface ExternalCalloutType {
    id: string;
    label: string;
    source: string;
    icon: string;
    color: string;
}

interface CalloutStudioIconDef {
    type?: string;
    value?: string;
}

interface CalloutStudioEntry {
    id?: string;
    displayName?: string;
    aliases?: string[];
    icon?: CalloutStudioIconDef | string;
    colorDark?: string;
    colorLight?: string;
}

interface CalloutStudioPlugin {
    registry?: {
        getAll?: () => CalloutStudioEntry[];
    };
}

interface AppWithPlugins extends App {
    plugins?: {
        plugins?: Record<string, unknown>;
    };
}

function normalizeExternalIcon(raw?: CalloutStudioIconDef | string): string {
    if (!raw) return 'message-square';
    if (typeof raw === 'string') return raw.replace(/^lucide-/, '') || 'message-square';
    if (raw.type === 'lucide' && typeof raw.value === 'string' && raw.value.trim()) {
        return raw.value.trim().replace(/^lucide-/, '');
    }
    return 'message-square';
}

/**
 * Discovers live callout definitions registered by compatible plugins (currently Callout Studio)
 * without copying them into Callout Atelier's `data.json`.
 */
export function getExternalCalloutTypes(app: App): ExternalCalloutType[] {
    const out: ExternalCalloutType[] = [];
    const seen = new Set<string>();

    try {
        const pluginMap = (app as AppWithPlugins).plugins?.plugins;
        const studio = pluginMap?.['callout-studio'] as CalloutStudioPlugin | undefined;
        const entries = studio?.registry?.getAll?.();
        if (!Array.isArray(entries)) return out;

        const isDark = typeof activeDocument !== 'undefined' && activeDocument.body?.classList?.contains('theme-dark');

        for (const entry of entries) {
            const id = (entry?.id || '').trim().toLowerCase();
            if (!id || seen.has(id)) continue;
            seen.add(id);

            const color = (isDark ? entry.colorDark : entry.colorLight)
                || entry.colorDark
                || entry.colorLight
                || '#818cf8';

            out.push({
                id,
                label: (entry.displayName || id).trim(),
                source: 'Callout Studio',
                icon: normalizeExternalIcon(entry.icon),
                color
            });
        }
    } catch {
        // Ignore third-party plugin API mismatches safely
    }

    return out;
}

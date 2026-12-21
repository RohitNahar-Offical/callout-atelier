/**
 * Smart OOP preset content & title migration engine (zero Obsidian imports).
 *
 * Tracks per-slot baseline snapshots (preset-provided defaults) so that:
 * - User-authored titles and content migrate seamlessly when switching presets or modes.
 * - Untouched preset defaults or cleared/empty fields adopt the incoming preset's own
 *   title, label, and content instead of leaking stale placeholders (e.g. "Obsidian Glass").
 */

import { GridAreaBlock } from './GridMatrix';

export interface ContentSnapshot {
    title: string;
    content: string;
}

function normalizeText(value: string | null | undefined): string {
    return (value ?? '').trim();
}

/**
 * Tracks baseline (preset-provided) title & content per logical slot
 * (e.g. `'single'` or dashboard area IDs like `'area1'`, `'area2'`, ...).
 */
export class ContentOriginTracker {
    private baselines = new Map<string, ContentSnapshot>();

    capture(slotId: string, snapshot: ContentSnapshot): void {
        this.baselines.set(slotId, {
            title: normalizeText(snapshot.title),
            content: normalizeText(snapshot.content)
        });
    }

    captureAll(areas: ReadonlyArray<Pick<GridAreaBlock, 'id' | 'title' | 'content'>>): void {
        this.baselines.clear();
        for (const area of areas) {
            this.capture(area.id, { title: area.title, content: area.content });
        }
    }

    isTitleUserEdited(slotId: string, currentTitle: string | null | undefined): boolean {
        const val = normalizeText(currentTitle);
        if (!val) return false;
        const base = this.baselines.get(slotId);
        return !base || val !== base.title;
    }

    isContentUserEdited(slotId: string, currentContent: string | null | undefined): boolean {
        const val = normalizeText(currentContent);
        if (!val) return false;
        const base = this.baselines.get(slotId);
        return !base || val !== base.content;
    }

    hasAnyUserEdit(slotId: string, current: ContentSnapshot): boolean {
        return (
            this.isTitleUserEdited(slotId, current.title) ||
            this.isContentUserEdited(slotId, current.content)
        );
    }

    reset(): void {
        this.baselines.clear();
    }
}

export interface DashboardHandoffContext {
    isEditingExisting: boolean;
    hasSelectedText: boolean;
    draftHasUserText: boolean;
}

/**
 * Stateless strategy for migrating user-authored text between presets
 * while letting untouched or empty slots adopt the target preset's defaults.
 */
export class PresetContentMigrator {
    /**
     * Migrates user-edited title/content from `previousAreas` into `targetAreas`
     * on a per-area, per-field basis using `tracker` baselines.
     * Mutates `targetAreas` in place and refreshes `tracker` with the new target baselines.
     */
    static migrateDashboardAreas(
        previousAreas: ReadonlyArray<GridAreaBlock>,
        targetAreas: GridAreaBlock[],
        tracker: ContentOriginTracker
    ): void {
        // 1. Capture user-authored deltas BEFORE refreshing baselines to target preset
        const edits = previousAreas.map((prev) => ({
            customTitle: tracker.isTitleUserEdited(prev.id, prev.title) ? prev.title : null,
            customContent: tracker.isContentUserEdited(prev.id, prev.content) ? prev.content : null
        }));

        // 2. Refresh baselines to match the incoming preset's own defaults
        tracker.captureAll(targetAreas);

        // 3. Re-apply ONLY user-authored fields onto matching target slots
        for (let i = 0; i < targetAreas.length; i++) {
            const edit = edits[i];
            if (!edit) continue;
            if (edit.customTitle !== null) {
                targetAreas[i].title = edit.customTitle;
                targetAreas[i].label = edit.customTitle;
            }
            if (edit.customContent !== null) {
                targetAreas[i].content = edit.customContent;
            }
        }
    }

    /**
     * Determines whether switching from Single mode to Dashboard should carry
     * `initialDraft` onto `area1` (true only if the user edited text, selected
     * text in the editor, or is editing an existing callout).
     */
    static shouldCarryDraftToDashboard(ctx: DashboardHandoffContext): boolean {
        return ctx.isEditingExisting || ctx.hasSelectedText || ctx.draftHasUserText;
    }
}

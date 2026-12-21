import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers.mjs';

const { ContentOriginTracker, PresetContentMigrator } = await loadModule('src/core/PresetContentMigrator.ts');

function makeAreas(items) {
    return items.map(([id, title, content], idx) => ({
        id,
        label: title,
        minRow: 0,
        maxRow: 0,
        minCol: idx,
        maxCol: idx,
        type: 'note',
        title,
        content
    }));
}

describe('ContentOriginTracker & PresetContentMigrator', () => {
    it('adopts incoming preset titles and content when previous areas are untouched defaults', () => {
        const tracker = new ContentOriginTracker();
        const prev = makeAreas([
            ['area1', 'Core Thesis', 'Distill the single big idea...'],
            ['area2', 'Key Takeaways', '- Atomic insight']
        ]);
        tracker.captureAll(prev);

        const next = makeAreas([
            ['area1', 'Research Question', 'What problem are you investigating?'],
            ['area2', 'Sources', '- Book / Paper']
        ]);

        PresetContentMigrator.migrateDashboardAreas(prev, next, tracker);

        assert.equal(next[0].title, 'Research Question');
        assert.equal(next[0].content, 'What problem are you investigating?');
        assert.equal(next[1].title, 'Sources');
        assert.equal(next[1].content, '- Book / Paper');
    });

    it('migrates only user-edited fields while letting untouched fields adopt the new preset', () => {
        const tracker = new ContentOriginTracker();
        const prev = makeAreas([
            ['area1', 'Core Thesis', 'Distill the single big idea...'],
            ['area2', 'Key Takeaways', '- Atomic insight']
        ]);
        tracker.captureAll(prev);

        // User edits area1 title and area2 content ONLY
        prev[0].title = 'My Custom Thesis';
        prev[1].content = '- Real takeaway from meeting';

        const next = makeAreas([
            ['area1', 'Research Question', 'What problem are you investigating?'],
            ['area2', 'Sources', '- Book / Paper']
        ]);

        PresetContentMigrator.migrateDashboardAreas(prev, next, tracker);

        assert.equal(next[0].title, 'My Custom Thesis');
        assert.equal(next[0].label, 'My Custom Thesis');
        assert.equal(next[0].content, 'What problem are you investigating?');
        assert.equal(next[1].title, 'Sources');
        assert.equal(next[1].content, '- Real takeaway from meeting');
    });

    it('treats cleared/empty fields as untouched so the next preset fills them', () => {
        const tracker = new ContentOriginTracker();
        const prev = makeAreas([
            ['area1', 'Core Thesis', 'Some default text']
        ]);
        tracker.captureAll(prev);

        prev[0].title = '   ';
        prev[0].content = '';

        const next = makeAreas([
            ['area1', 'Wins & Progress', '- Finished key draft']
        ]);

        PresetContentMigrator.migrateDashboardAreas(prev, next, tracker);

        assert.equal(next[0].title, 'Wins & Progress');
        assert.equal(next[0].content, '- Finished key draft');
    });

    it('preserves user edits across multi-hop preset switches without leaking stale preset defaults', () => {
        const tracker = new ContentOriginTracker();
        const overview = makeAreas([
            ['area1', 'Core Thesis', 'Default thesis'],
            ['area2', 'Key Takeaways', 'Default takeaways']
        ]);
        tracker.captureAll(overview);
        overview[0].content = 'User-authored note content';

        const research = makeAreas([
            ['area1', 'Research Question', 'Default question'],
            ['area2', 'Sources', 'Default sources']
        ]);
        PresetContentMigrator.migrateDashboardAreas(overview, research, tracker);

        const weekly = makeAreas([
            ['area1', 'Wins & Progress', 'Default wins'],
            ['area2', 'Lessons Learned', 'Default lessons']
        ]);
        PresetContentMigrator.migrateDashboardAreas(research, weekly, tracker);

        assert.equal(weekly[0].title, 'Wins & Progress');
        assert.equal(weekly[0].content, 'User-authored note content');
        assert.equal(weekly[1].title, 'Lessons Learned');
        assert.equal(weekly[1].content, 'Default lessons');
    });

    it('shouldCarryDraftToDashboard blocks untouched Single defaults and allows real user content', () => {
        assert.equal(
            PresetContentMigrator.shouldCarryDraftToDashboard({
                isEditingExisting: false,
                hasSelectedText: false,
                draftHasUserText: false
            }),
            false
        );
        assert.equal(
            PresetContentMigrator.shouldCarryDraftToDashboard({
                isEditingExisting: false,
                hasSelectedText: false,
                draftHasUserText: true
            }),
            true
        );
        assert.equal(
            PresetContentMigrator.shouldCarryDraftToDashboard({
                isEditingExisting: false,
                hasSelectedText: true,
                draftHasUserText: false
            }),
            true
        );
        assert.equal(
            PresetContentMigrator.shouldCarryDraftToDashboard({
                isEditingExisting: true,
                hasSelectedText: false,
                draftHasUserText: false
            }),
            true
        );
    });
});

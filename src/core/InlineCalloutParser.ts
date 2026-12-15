export interface InlineCalloutMatch {
    from: number;
    to: number;
    type: string;
    metadata: string;
    label: string;
}

/**
 * Computes inline backtick code-span ranges `[start, end)` in a single line or text node
 * so `[!type: label]` inside `` `code` `` is never transformed into a pill.
 */
function getInlineCodeRanges(text: string): Array<[number, number]> {
    const ranges: Array<[number, number]> = [];
    let i = 0;
    while (i < text.length) {
        if (text[i] === '\\') {
            i += 2;
            continue;
        }
        if (text[i] !== '`') {
            i++;
            continue;
        }
        let tickCount = 0;
        const start = i;
        while (i < text.length && text[i] === '`') {
            tickCount++;
            i++;
        }
        let closeIdx = -1;
        let scan = i;
        while (scan < text.length) {
            if (text[scan] === '`') {
                let run = 0;
                const runStart = scan;
                while (scan < text.length && text[scan] === '`') {
                    run++;
                    scan++;
                }
                if (run === tickCount) {
                    closeIdx = runStart + run;
                    break;
                }
            } else {
                scan++;
            }
        }
        if (closeIdx !== -1) {
            ranges.push([start, closeIdx]);
            i = closeIdx;
        }
    }
    return ranges;
}

function isInsideRanges(pos: number, ranges: Array<[number, number]>): boolean {
    for (let i = 0; i < ranges.length; i++) {
        if (pos >= ranges[i][0] && pos < ranges[i][1]) return true;
    }
    return false;
}

/**
 * Scans `text` for inline callout tokens: `[!type: label]` or `[!type (meta): label]`.
 * Skips escaped `\[!`, inline code spans, and Markdown links `[...](...)`.
 */
export function findInlineCalloutMatches(text: string): InlineCalloutMatch[] {
    if (!text.includes('[!')) return [];

    const codeRanges = getInlineCodeRanges(text);
    const matches: InlineCalloutMatch[] = [];
    let idx = 0;

    while (idx < text.length) {
        const openIdx = text.indexOf('[!', idx);
        if (openIdx === -1) break;

        if ((openIdx > 0 && text[openIdx - 1] === '\\') || isInsideRanges(openIdx, codeRanges)) {
            idx = openIdx + 2;
            continue;
        }

        let cursor = openIdx + 2;
        const typeStart = cursor;
        while (cursor < text.length && /[A-Za-z0-9_-]/.test(text[cursor])) {
            cursor++;
        }
        if (cursor === typeStart) {
            idx = openIdx + 2;
            continue;
        }
        const type = text.slice(typeStart, cursor);

        while (cursor < text.length && (text[cursor] === ' ' || text[cursor] === '\t')) {
            cursor++;
        }

        let metadata = '';
        if (cursor < text.length && text[cursor] === '(') {
            let depth = 0;
            const metaStart = cursor + 1;
            let metaEnd = -1;
            for (let j = cursor; j < text.length; j++) {
                const ch = text[j];
                if (ch === '\n' || ch === '\r') break;
                if (ch === '(') depth++;
                else if (ch === ')') {
                    depth--;
                    if (depth === 0) {
                        metaEnd = j;
                        break;
                    }
                }
            }
            if (metaEnd === -1) {
                idx = openIdx + 2;
                continue;
            }
            metadata = text.slice(metaStart, metaEnd).trim();
            cursor = metaEnd + 1;
            while (cursor < text.length && (text[cursor] === ' ' || text[cursor] === '\t')) {
                cursor++;
            }
        }

        if (cursor >= text.length || text[cursor] !== ':') {
            idx = openIdx + 2;
            continue;
        }
        cursor++;

        const closeIdx = text.indexOf(']', cursor);
        if (closeIdx === -1) {
            idx = openIdx + 2;
            continue;
        }
        const rawBetween = text.slice(cursor, closeIdx);
        if (rawBetween.includes('\n') || rawBetween.includes('\r')) {
            idx = openIdx + 2;
            continue;
        }

        if (closeIdx + 1 < text.length && text[closeIdx + 1] === '(') {
            idx = closeIdx + 1;
            continue;
        }

        const label = rawBetween.trim();
        if (!label) {
            idx = closeIdx + 1;
            continue;
        }

        matches.push({
            from: openIdx,
            to: closeIdx + 1,
            type,
            metadata,
            label
        });
        idx = closeIdx + 1;
    }

    return matches;
}

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers.mjs';

const { findInlineCalloutMatches } = await loadModule('src/core/InlineCalloutParser.ts');
const { StyleTokenEngine } = await loadModule('src/core/StyleTokenEngine.ts');
const { DEFAULT_SETTINGS } = await loadModule('src/constants.ts');

describe('InlineCalloutParser', () => {
    it('parses basic inline callouts and multiple pills per line', () => {
        const text = 'Status [!success: Verified] and [!warning: Check logs] before deploy.';
        const matches = findInlineCalloutMatches(text);
        assert.equal(matches.length, 2);
        assert.deepEqual(matches[0], {
            from: 7,
            to: 27,
            type: 'success',
            metadata: '',
            label: 'Verified'
        });
        assert.deepEqual(matches[1], {
            from: 32,
            to: 54,
            type: 'warning',
            metadata: '',
            label: 'Check logs'
        });
    });

    it('parses balanced metadata parentheses including nested gradients', () => {
        const text = 'Build [!tip (neon:cyan, gradient:linear-gradient(90deg, red, blue)): Ready] now.';
        const matches = findInlineCalloutMatches(text);
        assert.equal(matches.length, 1);
        assert.equal(matches[0].type, 'tip');
        assert.equal(matches[0].metadata, 'neon:cyan, gradient:linear-gradient(90deg, red, blue)');
        assert.equal(matches[0].label, 'Ready');
    });

    it('skips inline code spans, escaped tokens, and markdown links', () => {
        const text = 'Code `[!tip: ignored]` and \\[!note: escaped] and [!info: link](https://example.com) vs [!tip: Real]';
        const matches = findInlineCalloutMatches(text);
        assert.equal(matches.length, 1);
        assert.equal(matches[0].type, 'tip');
        assert.equal(matches[0].label, 'Real');
    });

    it('ignores empty labels and unbalanced metadata', () => {
        assert.equal(findInlineCalloutMatches('[!note:   ]').length, 0);
        assert.equal(findInlineCalloutMatches('[!note (bg:red: broken]').length, 0);
        assert.equal(findInlineCalloutMatches('[!note:\nmultiline]').length, 0);
    });
});

describe('StyleTokenEngine', () => {
    it('resolves custom presets like obsidian-glass', () => {
        const engine = new StyleTokenEngine(DEFAULT_SETTINGS);
        const resolved = engine.resolveInlineCallout('obsidian-glass');
        assert.equal(resolved.canonicalType, 'obsidian-glass');
        assert.equal(resolved.icon, 'sparkles');
        assert.ok(resolved.cssProps['--sc-inline-gradient']);
        assert.equal(resolved.attrs['data-sc-gradient'], '');
    });

    it('resolves standard aliases and applies metadata overrides', () => {
        const engine = new StyleTokenEngine(DEFAULT_SETTINGS);
        const resolved = engine.resolveInlineCallout('tldr', 'neon:cyan, font:mono, no-icon');
        assert.equal(resolved.canonicalType, 'abstract');
        assert.equal(resolved.noIcon, true);
        assert.equal(resolved.icon, '');
        assert.equal(resolved.attrs['data-sc-neon'], '');
        assert.equal(resolved.attrs['data-sc-font'], 'mono');
        assert.ok(resolved.cssProps['--sc-inline-glow']);
    });
});

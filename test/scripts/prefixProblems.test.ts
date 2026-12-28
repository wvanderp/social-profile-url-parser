/* eslint-disable unicorn/prefer-https, sonarjs/no-clear-text-protocols */
import { describe, expect, it } from 'vitest';
import findPrefixProblems, { prunePrefixExemptions } from '../../scripts/prefixProblems';

function getProblems(pattern: string, ...urlFormatters: string[]): string[] {
    return findPrefixProblems([{ property: 'P1', urlPatterns: [{ pattern }], urlFormatters }])
        .map(({ problem }) => problem);
}

const schemeProblem = 'start with https?:// or, when the site requires it, https://';

describe('scheme', () => {
    it.each([
        String.raw`https?:\/\/(?:www\.)?one\.com\/(\d+)`,
        String.raw`https?://(?:www\.)?one\.com/(\d+)`,
        String.raw`https:\/\/(?:www\.)?one\.com\/(\d+)`,
    ])('accepts %s', (pattern) => {
        expect(getProblems(pattern, 'https://www.one.com/$1')).toEqual([]);
    });

    it.each([
        String.raw`http:\/\/one\.com\/(\d+)`,
        String.raw`http?:\/\/one\.com\/(\d+)`,
        String.raw`http(?:s)?:\/\/one\.com\/(\d+)`,
        String.raw`https:\/\one\.com\/(\d+)`,
        String.raw`one\.com\/(\d+)`,
    ])('rejects %s', (pattern) => {
        expect(getProblems(pattern)).toEqual([schemeProblem]);
    });

    it('rejects required https when the formatter uses http', () => {
        expect(getProblems(String.raw`https:\/\/one\.com\/(\d+)`, 'http://one.com/$1'))
            .toEqual(['the formatter uses http://, so https can not be required: https?://']);
    });

    it('ignores app links and patterns with an optional wrapper', () => {
        expect(getProblems('spotify:artist:([a-z]+)')).toEqual([]);
        expect(getProblems(String.raw`(?:https:\/\/archive\.org\/)?http:\/\/one\.com\/(\d+)`)).toEqual([]);
    });
});

describe('www spelling', () => {
    it.each([
        [String.raw`https?:\/\/(www\.)?one\.com\/(\d+)`, String.raw`do not capture www: (?:www\.)?`],
        [String.raw`https?:\/\/(?:www.)?one\.com\/(\d+)`, String.raw`escape the dot: www\.`],
        [String.raw`https?:\/\/www.one\.com\/(\d+)`, String.raw`escape the dot: www\.`],
        [
            String.raw`https?:\/\/(?:www)?\.one\.com\/(\d+)`,
            String.raw`put the dot inside the optional group: (?:www\.)?`,
        ],
        [
            String.raw`https?:\/\/(?:www\.)one\.com\/(\d+)`,
            String.raw`a group that is not optional does nothing: (?:www\.)? or www\.`,
        ],
    ])('rejects %s', (pattern, problem) => {
        expect(getProblems(pattern, 'https://www.one.com/$1')).toEqual([problem]);
    });

    it.each([
        String.raw`https?:\/\/www\.one\.com\/(\d+)`,
        String.raw`https?:\/\/(?:www\.|m\.)?one\.com\/(\d+)`,
        String.raw`https?:\/\/(?:www|m)\.one\.com\/(\d+)`,
        String.raw`https?:\/\/(?:(?:www|m)\.)?one\.com\/(\d+)`,
    ])('accepts %s', (pattern) => {
        expect(getProblems(pattern, 'https://www.one.com/$1')).toEqual([]);
    });
});

describe('www compared with the formatters', () => {
    const optional = String.raw`https?:\/\/(?:www\.)?data\.one\.co\.uk\/(\d+)`;
    const unneeded = String.raw`no formatter uses www for this subdomain: remove (?:www\.)?`;

    it('rejects the group on a subdomain that is never used with www', () => {
        expect(getProblems(optional, 'https://data.one.co.uk/$1')).toEqual([unneeded]);
    });

    it('keeps the group when any formatter uses www, also inside an archive URL', () => {
        expect(getProblems(
            optional,
            'https://data.one.co.uk/$1',
            'https://web.archive.org/web/0/http://www.data.one.co.uk/$1',
        )).toEqual([]);
    });

    it('keeps the group when there is no formatter for the site', () => {
        expect(getProblems(optional)).toEqual([]);
        expect(getProblems(optional, 'https://two.com/$1')).toEqual([]);
    });

    it('keeps the group on plain domains, because those usually do have www', () => {
        expect(getProblems(String.raw`https?:\/\/(?:www\.)?one\.com\/(\d+)`, 'https://one.com/$1'))
            .toEqual([]);
        expect(getProblems(String.raw`https?:\/\/(?:www\.)?one\.co\.uk\/(\d+)`, 'https://one.co.uk/$1'))
            .toEqual([]);
    });

    it('rejects a missing group when the formatter uses www', () => {
        expect(getProblems(String.raw`https?:\/\/one\.com\/(\d+)`, 'https://www.one.com/$1'))
            .toEqual([String.raw`the formatter uses www.one.com: add (?:www\.)?`]);
    });

    it('rejects required www when the formatter does not use it', () => {
        expect(getProblems(String.raw`https?:\/\/www\.one\.com\/(\d+)`, 'https://one.com/$1'))
            .toEqual(['the formatter uses one.com: www can not be required']);
    });

    it('accepts a stricter pattern when another pattern matches the formatter', () => {
        expect(findPrefixProblems([{
            property: 'P1',
            urlFormatters: ['https://www.one.com/$1'],
            urlPatterns: [
                { pattern: String.raw`https?:\/\/one\.com\/(\d+)` },
                { pattern: String.raw`https?:\/\/(?:www\.)?one\.com\/id\/(\d+)` },
            ],
        }])).toEqual([]);
    });
});

describe('prunePrefixExemptions', () => {
    it('removes fixed properties, keeps missing ones and adds nothing', () => {
        expect(prunePrefixExemptions(['P1', 'P2', 'P4'], [
            { property: 'P1', urlPatterns: [{ pattern: String.raw`https?:\/\/one\.com\/(\d+)` }] },
            { property: 'P2', urlPatterns: [{ pattern: String.raw`http:\/\/two\.com\/(\d+)` }] },
            { property: 'P3', urlPatterns: [{ pattern: String.raw`http:\/\/three\.com\/(\d+)` }] },
        ])).toEqual(['P2', 'P4']);
    });
});

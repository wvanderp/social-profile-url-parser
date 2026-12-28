import { describe, expect, it } from 'vitest';
import findExampleFailures, { pruneExemptions } from '../../scripts/exampleFailures';

const pattern = String.raw`https://one\.example/([a-z]+)`;
const property = {
    property: 'P1',
    propertyLabel: 'One',
    urlPatterns: [{ pattern }],
    examples: ['jack'],
};

describe('findExampleFailures', () => {
    it('accepts a property when one formatter and example combination matches', () => {
        expect(findExampleFailures([{
            ...property,
            urlFormatters: ['https://moved.example/$1', 'https://one.example/$1'],
            examples: ['123', 'jack'],
        }])).toEqual([]);
    });

    it('reports a property when no combination matches', () => {
        expect(findExampleFailures([{
            ...property,
            urlFormatters: ['https://moved.example/$1'],
        }])).toEqual([{
            property: 'P1',
            propertyLabel: 'One',
            url: 'https://moved.example/jack',
            expected: 'jack',
            found: undefined,
            patterns: [pattern],
        }]);
    });

    it('reports the identifier when a pattern extracts the wrong one', () => {
        expect(findExampleFailures([{
            ...property,
            urlFormatters: ['https://moved.example/$1', 'https://one.example/$1'],
            examples: ['jack-2'],
        }])).toEqual([{
            property: 'P1',
            propertyLabel: 'One',
            url: 'https://one.example/jack-2',
            expected: 'jack-2',
            found: 'jack',
            patterns: [pattern],
        }]);
    });

    it('reports a property whose only pattern does not compile', () => {
        expect(findExampleFailures([{
            ...property,
            urlPatterns: [{ pattern: 'broken)' }],
            urlFormatters: ['https://one.example/$1'],
        }])).toEqual([{
            property: 'P1',
            propertyLabel: 'One',
            url: 'https://one.example/jack',
            expected: 'jack',
            found: undefined,
            patterns: ['broken)'],
        }]);
    });

    it('applies the replacement before comparing', () => {
        expect(findExampleFailures([{
            ...property,
            urlPatterns: [{ pattern, replacement: String.raw`\U\1` }],
            urlFormatters: ['https://one.example/$1'],
            examples: ['JACK'],
        }])).toEqual([]);
    });

    it('skips properties that only have archive or redirect formatters', () => {
        expect(findExampleFailures([{
            ...property,
            urlFormatters: [
                'https://web.archive.org/web/0/https://old.example/$1',
                'https://wikidata-externalid-url.toolforge.org/?p=1&id=$1',
            ],
        }])).toEqual([]);
    });

    it('skips properties without examples or formatters', () => {
        expect(findExampleFailures([
            { ...property, examples: undefined, urlFormatters: ['https://moved.example/$1'] },
            property,
        ])).toEqual([]);
    });
});

describe('pruneExemptions', () => {
    const passing = { ...property, urlFormatters: ['https://one.example/$1'] };
    const failing = { ...property, property: 'P2', urlFormatters: ['https://moved.example/$1'] };
    const unchecked = { ...property, property: 'P3' };

    it('removes only the properties that match their examples', () => {
        expect(pruneExemptions(['P1', 'P2', 'P3', 'P4'], [passing, failing, unchecked]))
            .toEqual(['P2', 'P3', 'P4']);
    });

    it('does not add new failures', () => {
        expect(pruneExemptions([], [failing])).toEqual([]);
    });
});

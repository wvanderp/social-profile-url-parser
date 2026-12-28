import { describe, expect, it } from 'vitest';
import {
    buildFixQueue, findClosestPair, getFixLinks, shuffleQueue, type FixItem,
} from '../../scripts/fixQueue';

const getIds = (items: FixItem[]) => items.map(({ property }) => property);

describe('findClosestPair', () => {
    const pattern = String.raw`https?:\/\/one\.com\/people\/(\d+)\.html`;

    it('chooses the formatter for the same site and path', () => {
        expect(findClosestPair([pattern], {
            property: 'P1',
            urlFormatter: 'https://two.com/$1',
            urlFormatters: ['https://one.com/films/$1', 'https://one.com/people/$1', 'https://two.com/$1'],
        })).toEqual({ pattern, formatter: 'https://one.com/people/$1' });
    });

    it('chooses the preferred formatter when several are equally close', () => {
        expect(findClosestPair([pattern], {
            property: 'P1',
            urlFormatter: 'https://one.com/people/$1',
            urlFormatters: ['https://one.com/people/$1.nt', 'https://one.com/people/$1'],
        })).toEqual({ pattern, formatter: 'https://one.com/people/$1' });
    });

    it('chooses the closest pattern as well', () => {
        expect(findClosestPair([String.raw`https?:\/\/two\.com\/(\d+)`, pattern], {
            property: 'P1',
            urlFormatters: ['https://one.com/people/$1'],
        })).toEqual({ pattern, formatter: 'https://one.com/people/$1' });
    });

    it('only uses an archive formatter when there is no other', () => {
        const archive = 'https://web.archive.org/web/0/https://one.com/people/$1.html';
        expect(findClosestPair([pattern], {
            property: 'P1', urlFormatters: [archive, 'https://two.com/$1'],
        })).toEqual({ pattern, formatter: 'https://two.com/$1' });
        expect(findClosestPair([pattern], { property: 'P1', urlFormatters: [archive] }))
            .toEqual({ pattern, formatter: archive });
    });

    it('returns only the pattern when there are no formatters', () => {
        expect(findClosestPair([pattern], { property: 'P1' })).toEqual({ pattern });
    });
});

describe('buildFixQueue', () => {
    const broken = {
        property: 'P1',
        propertyLabel: 'One',
        urlPatterns: [{ pattern: String.raw`http?:\/\/one\.com\/id\/(\d+)` }],
        urlFormatters: ['https://one.com/$1'],
        examples: ['12', '34'],
    };
    const working = {
        property: 'P2',
        urlPatterns: [{ pattern: String.raw`https?:\/\/two\.com\/(\d+)` }],
        urlFormatters: ['https://two.com/$1'],
        examples: ['12'],
    };

    it('combines all problems of a property and leaves out working ones', () => {
        expect(buildFixQueue([broken, working])).toEqual([{
            property: 'P1',
            propertyLabel: 'One',
            problems: [
                'no example URL gives back its own identifier',
                'start with https?:// or, when the site requires it, https://',
            ],
            pattern: String.raw`http?:\/\/one\.com\/id\/(\d+)`,
            formatter: 'https://one.com/$1',
            exampleUrls: ['https://one.com/12', 'https://one.com/34'],
        }]);
    });

    it('includes properties with only an example or only a prefix problem', () => {
        const onlyExample = { ...working, property: 'P3', urlFormatters: ['https://two.com/id/$1'] };
        const onlyPrefix = {
            ...working,
            property: 'P4',
            urlPatterns: [{ pattern: String.raw`http(?:s)?:\/\/two\.com\/(\d+)` }],
        };
        expect(buildFixQueue([working, onlyExample, onlyPrefix])
            .map(({ property, problems }) => ({ property, problems }))).toEqual([
            { property: 'P3', problems: ['no example URL gives back its own identifier'] },
            {
                property: 'P4',
                problems: ['start with https?:// or, when the site requires it, https://'],
            },
        ]);
    });
});

describe('shuffleQueue', () => {
    const queue = Array.from({ length: 50 }, (_, index) => ({
        property: `P${index}`, propertyLabel: '', problems: [], pattern: '', exampleUrls: [],
    }));

    it('changes the order and keeps every property exactly once', () => {
        const shuffled = getIds(shuffleQueue(queue));
        // the chance that 50 properties end up in their original order is 1 in 50!
        expect(shuffled).not.toEqual(getIds(queue));
        expect(shuffled.toSorted((a, b) => Number(a.slice(1)) - Number(b.slice(1))))
            .toEqual(getIds(queue));
    });

    it('starts with the requested property', () => {
        expect(shuffleQueue(queue, 'P42')[0].property).toBe('P42');
    });
});

describe('getFixLinks', () => {
    it('links to Wikidata, two examples and a filled in regex101', () => {
        const links = getFixLinks({
            property: 'P1',
            propertyLabel: 'One',
            problems: [],
            pattern: String.raw`https?:\/\/one\.com\/a+&b=(\d+)`,
            exampleUrls: ['https://one.com/1', 'https://one.com/2', 'https://one.com/3'],
        });
        expect(links.slice(0, 3)).toEqual([
            'https://www.wikidata.org/wiki/Property:P1#P8966',
            'https://one.com/1',
            'https://one.com/2',
        ]);

        // eslint-disable-next-line compat/compat
        const regex101 = new URL(links[3]);
        expect(regex101.origin).toBe('https://regex101.com');
        expect(Object.fromEntries(regex101.searchParams)).toEqual({
            regex: String.raw`^https?:\/\/one\.com\/a+&b=(\d+)`,
            testString: 'https://one.com/1\nhttps://one.com/2\nhttps://one.com/3',
            flags: 'gim',
            delimiter: '/',
            flavor: 'javascript',
        });
        expect(links).toHaveLength(4);
    });
});

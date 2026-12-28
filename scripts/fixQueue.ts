import { randomInt } from 'crypto';
import { applyUrlFormatter } from '../src/formatter';
import type { RawProperty } from '../src/types';
import findExampleFailures, { type ExampleFailure, indirectFormatter } from './exampleFailures';
import findPrefixProblems, { type PrefixProblem } from './prefixProblems';

export type FixItem = {
    property: string;
    propertyLabel: string;
    problems: string[];
    pattern: string;
    /**
     * The formatter that looks most like the pattern, if the property has one.
     */
    formatter?: string;
    exampleUrls: string[];
};

const examplePageCount = 2;
const testStringCount = 10;

function getWords(text: string): Set<string> {
    const words = text.toLowerCase().match(/[a-z\d]{3,}/g) ?? [];
    return new Set(words.filter((word) => !['http', 'https', 'www'].includes(word)));
}

function getHost(formatter: string): string {
    return /^https?:\/\/(?:www\.)?([^/:?]+)/.exec(formatter)?.[1].toLowerCase() ?? '';
}

// The share of words in common, plus one when the pattern is for the same host.
function getSimilarity(pattern: string, formatter: string): number {
    const text = pattern.replaceAll(/\\(.)/g, '$1').toLowerCase();
    const patternWords = getWords(text);
    const formatterWords = getWords(formatter);
    const shared = [...patternWords].filter((word) => formatterWords.has(word)).length;
    const total = patternWords.size + formatterWords.size;
    const host = getHost(formatter);
    return (host && text.includes(host) ? 1 : 0) + (total > 0 ? (2 * shared) / total : 0);
}

/**
 * Find the pattern and formatter that look most like each other.
 * Archive and redirect formatters are only used when there is nothing else.
 * @param patterns - The URL patterns to choose from.
 * @param property - The property with the formatters. Its preferred formatter wins a tie.
 * @returns The best pair. The formatter is undefined when the property has none.
 */
export function findClosestPair(
    patterns: string[],
    property: RawProperty,
): { pattern: string; formatter?: string } {
    const { urlFormatter, urlFormatters = [] } = property;
    const direct = urlFormatters.filter((formatter) => !indirectFormatter.test(formatter));
    const candidates = (direct.length > 0 ? direct : urlFormatters)
        .toSorted((a, b) => Number(b === urlFormatter) - Number(a === urlFormatter));

    const [best] = patterns
        .flatMap((pattern) => candidates.map((formatter) => ({
            pattern, formatter, similarity: getSimilarity(pattern, formatter),
        })))
        .toSorted((a, b) => b.similarity - a.similarity);
    return best ? { pattern: best.pattern, formatter: best.formatter } : { pattern: patterns[0] };
}

function createItem(
    property: RawProperty,
    failure: ExampleFailure | undefined,
    prefixProblems: PrefixProblem[],
): FixItem {
    const {
        property: id, propertyLabel = '', examples = [], urlPatterns = [],
    } = property;
    const patterns = prefixProblems.length > 0 ? prefixProblems : urlPatterns;
    const { pattern, formatter } = findClosestPair(
        patterns.map((entry) => entry.pattern),
        property,
    );
    const problems = new Set(prefixProblems.map(({ problem }) => problem));

    return {
        property: id,
        propertyLabel,
        problems: failure
            ? ['no example URL gives back its own identifier', ...problems]
            : [...problems],
        pattern,
        formatter,
        exampleUrls: formatter
            ? examples.map((example) => applyUrlFormatter(formatter, example))
            : [],
    };
}

/**
 * List the properties that need to be fixed on Wikidata, for their examples or their prefix.
 * @param properties - The properties as stored in `data/properties.raw.json`.
 * @returns One item per property, with every problem that was found.
 */
export function buildFixQueue(properties: RawProperty[]): FixItem[] {
    const failures = findExampleFailures(properties);
    const prefixProblems = findPrefixProblems(properties);
    const ids = new Set([...failures, ...prefixProblems].map(({ property }) => property));

    return properties
        .filter(({ property }) => ids.has(property))
        .map((property) => createItem(
            property,
            failures.find((failure) => failure.property === property.property),
            prefixProblems.filter((problem) => problem.property === property.property),
        ));
}

/**
 * Put the queue in a random order. Fixed properties stay in the data until the next collection, so
 * a fixed order would start with the same ones every time.
 * @param queue - The properties to fix.
 * @param startId - The property to start with, if any.
 * @returns The shuffled queue.
 */
export function shuffleQueue(queue: FixItem[], startId?: string): FixItem[] {
    return queue
        .map((item) => ({ item, position: item.property === startId ? -1 : randomInt(2 ** 32) }))
        .toSorted((a, b) => a.position - b.position)
        .map(({ item }) => item);
}

/**
 * Get the pages that are needed to fix a property.
 * @param item - The property to fix.
 * @returns The Wikidata page, up to two example pages, and regex101 with the pattern and examples.
 */
export function getFixLinks(item: FixItem): string[] {
    const { property, pattern, exampleUrls } = item;
    // the anchor was removed when the data was collected, but it is needed on Wikidata
    const regex = /^(?:\^|\(\?:\^)/.test(pattern) ? pattern : `^${pattern}`;
    // eslint-disable-next-line compat/compat
    const query = new URLSearchParams({
        regex,
        testString: exampleUrls.slice(0, testStringCount).join('\n'),
        flags: 'gim',
        delimiter: '/',
        flavor: 'javascript',
    });

    return [
        `https://www.wikidata.org/wiki/Property:${property}#P8966`,
        ...exampleUrls.slice(0, examplePageCount),
        `https://regex101.com/?${query.toString().replaceAll('+', '%20')}`,
    ];
}

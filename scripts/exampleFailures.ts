import compileDefinitions from '../src/compile';
import { applyUrlFormatter } from '../src/formatter';
import { createParser } from '../src/parse';
import type { RawProperty } from '../src/types';

export type ExampleFailure = {
    property: string;
    propertyLabel?: string;
    /**
     * The first example URL that was tried.
     */
    url: string;
    expected: string;
    /**
     * The identifier found in the URL, or undefined when no pattern matched it.
     */
    found?: string;
    patterns: string[];
};

// These sites wrap the real URL, so the URL pattern is not expected to match them.
export const indirectFormatter = /^https?:\/\/(?:web\.archive\.org|archive\.(?:is|ph|today)|wikidata-externalid-url\.toolforge\.org)\//;

type CheckResult = {
    status: 'passed' | 'skipped' | 'failed';
    failure?: ExampleFailure;
};

function checkProperty(property: RawProperty): CheckResult {
    const { urlFormatters = [], examples = [], urlPatterns = [] } = property;
    const parse = createParser(compileDefinitions([property]));

    const attempts = urlFormatters.flatMap((urlFormatter) => examples.map((expected) => {
        const url = applyUrlFormatter(urlFormatter, expected);
        const identifiers = parse(url).map(({ identifier }) => identifier);
        return {
            url, expected, identifiers, isDirect: !indirectFormatter.test(urlFormatter),
        };
    }));

    if (attempts.some(({ identifiers, expected }) => identifiers.includes(expected))) {
        return { status: 'passed' };
    }

    if (attempts.every(({ isDirect }) => !isDirect)) {
        return { status: 'skipped' };
    }

    // an attempt that matched says more about the problem than one that did not
    const direct = attempts.filter(({ isDirect }) => isDirect);
    const attempt = direct.find(({ identifiers }) => identifiers.length > 0) ?? direct[0];
    return {
        status: 'failed',
        failure: {
            property: property.property,
            propertyLabel: property.propertyLabel,
            url: attempt.url,
            expected: attempt.expected,
            found: attempt.identifiers[0],
            patterns: urlPatterns.map(({ pattern }) => pattern),
        },
    };
}

/**
 * Find properties whose URL patterns do not recognize any of their own Wikidata examples.
 * Every example is put in every formatter; one URL that parses back to its example is enough.
 * Properties without examples or without a direct formatter can not be checked and are skipped.
 * @param properties - The properties as stored in `data/properties.raw.json`.
 * @returns One entry per failing property.
 */
export default function findExampleFailures(properties: RawProperty[]): ExampleFailure[] {
    return properties
        .map((property) => checkProperty(property).failure)
        .filter((failure): failure is ExampleFailure => failure !== undefined);
}

/**
 * Remove the properties that match their examples again, so they have to keep matching from now on.
 * Properties that are missing or can not be checked stay on the list, because nothing shows they
 * are fixed. New failures are never added.
 * @param exemptions - The IDs of the properties that are allowed to fail.
 * @param properties - The properties as stored in `data/properties.raw.json`.
 * @returns The IDs that are still allowed to fail.
 */
export function pruneExemptions(exemptions: string[], properties: RawProperty[]): string[] {
    const passed = new Set(properties
        .filter((property) => checkProperty(property).status === 'passed')
        .map(({ property }) => property));
    return exemptions.filter((property) => !passed.has(property));
}

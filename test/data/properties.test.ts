import { describe, expect, it } from 'vitest';
import exampleExemptions from '../../data/exampleExemptions.json';
import prefixExemptions from '../../data/prefixExemptions.json';
import compiledProperties from '../../data/properties.compiled.json';
import rawProperties from '../../data/properties.raw.json';
import compileProperties, { findDuplicatePatterns } from '../../scripts/compileProperties';
import findExampleFailures, { pruneExemptions } from '../../scripts/exampleFailures';
import findInvalidPatterns from '../../scripts/invalidPatterns';
import findPrefixProblems, { prunePrefixExemptions } from '../../scripts/prefixProblems';
import type { CompiledProperty, RawProperty } from '../../src/types';

const raw = rawProperties as RawProperty[];
const compiled = compiledProperties as CompiledProperty[];

describe('collected property files', () => {
    it('properties.compiled.json is up to date with properties.raw.json (run `pnpm compile-data`)', () => {
        expect(compiled).toStrictEqual(compileProperties(raw));
    });

    it('properties.compiled.json has no duplicate URL patterns', () => {
        expect(findDuplicatePatterns(compiled)).toEqual([]);
    });

    // A duplicate means the property has the same P8966 (and P8967) statement more than once on
    // Wikidata. Remove the extra statements on Wikidata; the compile step only hides them.
    it('properties.raw.json has no duplicate P8966 URL match pattern statements', () => {
        expect(findDuplicatePatterns(raw)).toEqual([]);
    });

    // The runtime silently skips patterns that do not compile. Fix the P8966 statement on Wikidata.
    it('properties.raw.json has only URL match patterns that compile in JavaScript', () => {
        expect(findInvalidPatterns(raw)).toEqual([]);
    });

    // Fix the P8966 pattern, P1630 formatter or examples on Wikidata, then run `pnpm collect`.
    // Only exempt a property when it can not be fixed there.
    it('every non-exempt property matches at least one of its own examples', () => {
        const exempt = new Set(exampleExemptions);
        const failures = findExampleFailures(raw);
        expect(failures.filter(({ property }) => !exempt.has(property))).toEqual([]);
    });

    it('exampleExemptions.json has no properties that pass the check (run `pnpm collect`)', () => {
        const stillExempt = new Set(pruneExemptions(exampleExemptions, raw));
        expect(exampleExemptions.filter((property) => !stillExempt.has(property))).toEqual([]);
    });

    // Fix the P8966 pattern on Wikidata, then run `pnpm collect`.
    // Only exempt a property when the site really needs a different prefix.
    it('every non-exempt property has a standard scheme and www prefix', () => {
        const exempt = new Set(prefixExemptions);
        const problems = findPrefixProblems(raw);
        expect(problems.filter(({ property }) => !exempt.has(property))).toEqual([]);
    });

    it('prefixExemptions.json has no properties that pass the check (run `pnpm collect`)', () => {
        const stillExempt = new Set(prunePrefixExemptions(prefixExemptions, raw));
        expect(prefixExemptions.filter((property) => !stillExempt.has(property))).toEqual([]);
    });
});

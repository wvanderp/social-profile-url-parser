import type { CompiledProperty } from '../src/types';

export type InvalidPattern = {
    property: string;
    pattern: string;
};

function isValidPattern(pattern: string): boolean {
    if (typeof pattern !== 'string' || pattern.length === 0) {
        return false;
    }

    try {
        // the flags must be the same as the ones the runtime uses in src/compile.ts
        return new RegExp(pattern, 'gi') instanceof RegExp;
    } catch {
        return false;
    }
}

/**
 * Find URL patterns that JavaScript can not compile. The runtime silently skips these.
 * @param properties - The properties to check.
 * @returns One entry per invalid pattern.
 */
export default function findInvalidPatterns(properties: CompiledProperty[]): InvalidPattern[] {
    return properties.flatMap(({ property, urlPatterns = [] }) => urlPatterns
        .filter(({ pattern }) => !isValidPattern(pattern))
        .map(({ pattern }) => ({ property, pattern })));
}

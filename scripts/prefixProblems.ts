import type { RawProperty } from '../src/types';

export type PrefixProblem = {
    property: string;
    pattern: string;
    problem: string;
};

type SiteUrl = {
    scheme: string;
    host: string;
    /**
     * False when the URL is wrapped in another one, such as an archive link.
     */
    isDirect: boolean;
};

type PatternPrefix = {
    hasStandardScheme: boolean;
    requiresHttps: boolean;
    /**
     * The pattern after `https?://`.
     */
    rest: string;
    /**
     * Matches the host names the pattern accepts, or undefined when that can not be determined.
     */
    host?: RegExp;
};

const removeWww = (host: string) => host.replace(/^www\./, '');

// Country domains where sites are registered one level deeper, such as `example.co.uk`.
const secondLevelDomain = /\.(?:ac|co|com|edu|go|gob|gouv|gov|govt|gub|gv|ne|net|or|org)\.[a-z]{2}$/;

function isSubdomain(host: string): boolean {
    return host.split('.').length > (secondLevelDomain.test(host) ? 3 : 2);
}

function isBalanced(source: string): boolean {
    const withoutClasses = source.replaceAll(/\\./g, '').replaceAll(/\[[^[\]]*\]/g, '');
    return !withoutClasses.includes('[')
        && withoutClasses.split('(').length === withoutClasses.split(')').length;
}

// The host ends at the first slash, question mark, hash or end anchor outside a group or class.
function getHostSource(rest: string): string {
    for (const { index } of rest.matchAll(/\\?\/|\\\?|[#$]/g)) {
        const source = rest.slice(0, index);
        if (isBalanced(source)) {
            return source;
        }
    }

    return rest;
}

function compileHost(rest: string): RegExp | undefined {
    try {
        return new RegExp(`^(?:${getHostSource(rest)})$`, 'i');
    } catch {
        return undefined;
    }
}

function parsePrefix(pattern: string): PatternPrefix {
    const scheme = /^http(?:\(\?:s\)\??|[^(:]*):(?:\\?\/){2}/.exec(pattern)?.[0] ?? '';
    const rest = pattern.slice(scheme.length);
    return {
        hasStandardScheme: /^https\??\\?:/.test(scheme),
        requiresHttps: /^https\\?:/.test(scheme),
        rest,
        host: scheme ? compileHost(rest) : undefined,
    };
}

function decode(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

function getSiteUrls(urlFormatters: string[]): SiteUrl[] {
    return urlFormatters.flatMap((formatter) => Array.from(
        decode(formatter).matchAll(/(https?):\/\/([^\s#&/:?]+)/gi),
        ({ 1: scheme, 2: host, index }) => ({
            scheme: scheme.toLowerCase(),
            host: host.toLowerCase(),
            isDirect: index === 0,
        }),
    )).filter(({ host }) => !host.includes('$'));
}

// Wikidata also has patterns for app links, such as `spotify:artist:`, and patterns that start with
// an optional wrapper, such as an archive URL. The rules for web addresses do not apply to those.
function isWebPattern(pattern: string): boolean {
    return !pattern.startsWith('(') && (pattern.startsWith('http') || !/^[a-z]+:/.test(pattern));
}

function findWwwSpellingProblem(rest: string): string | undefined {
    if (/^www\.|^\([^()]*www\.[^()]*\)/.test(rest)) {
        return String.raw`escape the dot: www\.`;
    }

    const group = /^\((\?:)?([^()?][^()]*)\)(\??)/.exec(rest);
    if (!group || !/(?:^|\|)www(?:\\\.)?(?:\||$)/.test(group[2])) {
        return undefined;
    }

    const [groupText, nonCapturing, content, optional] = group;
    if (!nonCapturing) {
        return String.raw`do not capture www: (?:www\.)?`;
    }

    if (!optional && content === String.raw`www\.`) {
        return String.raw`a group that is not optional does nothing: (?:www\.)? or www\.`;
    }

    // `(?:www)?\.site` does not match `site`, only `www.site` and `.site`
    const hasDotOutside = /^\\\.(?!\?)/.test(rest.slice(groupText.length));
    if (optional && hasDotOutside) {
        return String.raw`put the dot inside the optional group: (?:www\.)?`;
    }

    return undefined;
}

function findPatternProblems(pattern: string, siteUrls: SiteUrl[]): string[] {
    const {
        hasStandardScheme, requiresHttps, rest, host,
    } = parsePrefix(pattern);
    const problems: string[] = [];
    if (!hasStandardScheme) {
        problems.push('start with https?:// or, when the site requires it, https://');
    }

    const spellingProblem = findWwwSpellingProblem(rest);
    if (spellingProblem) {
        problems.push(spellingProblem);
    }

    const sameSite = siteUrls.filter((url) => {
        const bareHost = removeWww(url.host);
        return host?.test(bareHost) || host?.test(`www.${bareHost}`);
    });
    const direct = sameSite.filter(({ isDirect }) => isDirect);
    if (requiresHttps && direct.length > 0 && direct.every(({ scheme }) => scheme === 'http')) {
        problems.push('the formatter uses http://, so https can not be required: https?://');
    }

    // Nearly every plain domain also has a www address, even when the formatter does not use it.
    // Most subdomains do not, so only there the group is not needed.
    const isWwwUnneeded = sameSite.length > 0
        && sameSite.every((url) => !url.host.startsWith('www.') && isSubdomain(url.host));
    if (isWwwUnneeded && rest.startsWith(String.raw`(?:www\.)?`)) {
        problems.push(String.raw`no formatter uses www for this subdomain: remove (?:www\.)?`);
    }

    return problems;
}

// One pattern that accepts the formatter's host is enough, the others may be for other addresses.
function findHostProblems(patterns: string[], siteUrls: SiteUrl[]): PrefixProblem[] {
    const hosts = patterns.map((pattern) => ({ pattern, host: parsePrefix(pattern).host }));
    const formatterHosts = new Set(siteUrls
        .filter(({ isDirect }) => isDirect)
        .map(({ host }) => host));

    return [...formatterHosts]
        .filter((formatterHost) => hosts.every(({ host }) => !host?.test(formatterHost)))
        .flatMap((formatterHost) => {
            const hasWww = formatterHost.startsWith('www.');
            const otherHost = hasWww ? removeWww(formatterHost) : `www.${formatterHost}`;
            const problem = hasWww
                ? String.raw`the formatter uses ${formatterHost}: add (?:www\.)?`
                : `the formatter uses ${formatterHost}: www can not be required`;
            return hosts
                .filter(({ host }) => host?.test(otherHost))
                .map(({ pattern }) => ({ property: '', pattern, problem }));
        });
}

/**
 * Find URL patterns with a non-standard `https?://(?:www\.)?` prefix.
 * The scheme and www are compared with the property's own formatters for the same site. Without
 * such a formatter there is no evidence, so only the spelling is checked.
 * @param properties - The properties as stored in `data/properties.raw.json`.
 * @returns One entry per problem.
 */
export default function findPrefixProblems(properties: RawProperty[]): PrefixProblem[] {
    return properties.flatMap(({ property, urlFormatters = [], urlPatterns = [] }) => {
        const siteUrls = getSiteUrls(urlFormatters);
        const patterns = urlPatterns
            .map(({ pattern }) => pattern)
            .filter((pattern) => isWebPattern(pattern));

        return [
            ...patterns.flatMap((pattern) => findPatternProblems(pattern, siteUrls)
                .map((problem) => ({ property, pattern, problem }))),
            ...findHostProblems(patterns, siteUrls).map((entry) => ({ ...entry, property })),
        ];
    });
}

/**
 * Remove the properties that have no prefix problems anymore, so they have to stay that way.
 * Properties that are missing from the data stay on the list. New problems are never added.
 * @param exemptions - The IDs of the properties that are allowed to have prefix problems.
 * @param properties - The properties as stored in `data/properties.raw.json`.
 * @returns The IDs that are still allowed to have prefix problems.
 */
export function prunePrefixExemptions(exemptions: string[], properties: RawProperty[]): string[] {
    const collected = new Set(properties.map(({ property }) => property));
    const withProblems = new Set(findPrefixProblems(properties).map(({ property }) => property));
    return exemptions.filter((id) => withProblems.has(id) || !collected.has(id));
}

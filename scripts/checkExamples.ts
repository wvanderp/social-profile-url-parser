/* eslint-disable no-console */
// this file reports the properties whose URL patterns do not match their own Wikidata examples
// the data tests fail on the ones that are not in data/exampleExemptions.json

import fs from 'fs';
import { readExampleExemptions, readRawProperties } from './dataFiles';
import findExampleFailures, { type ExampleFailure } from './exampleFailures';

function formatFailure({
    property, propertyLabel = '', url, expected, found, patterns,
}: ExampleFailure): string {
    const result = found === undefined ? 'no match' : `found \`${found}\``;
    return [
        `- [${property}](https://www.wikidata.org/wiki/Property:${property}) ${propertyLabel}`,
        `  - \`${url}\`: expected \`${expected}\`, ${result}`,
        ...patterns.map((pattern) => `  - pattern: \`${pattern}\``),
    ].join('\n');
}

const failures = findExampleFailures(readRawProperties());
const exemptions = new Set(readExampleExemptions());
const newFailures = failures.filter(({ property }) => !exemptions.has(property));
const exemptFailures = failures.filter(({ property }) => exemptions.has(property));

const report = [
    '## URL patterns that do not match their own Wikidata examples',
    `### Not exempt, these block the release: ${newFailures.length}`,
    ...newFailures.map((failure) => formatFailure(failure)),
    `### Exempt: ${exemptFailures.length}`,
    ...exemptFailures.map((failure) => formatFailure(failure)),
    '',
].join('\n\n');

console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}

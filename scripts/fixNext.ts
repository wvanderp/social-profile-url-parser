/* eslint-disable no-console, compat/compat */
// this file opens the pages that are needed to fix a random property on Wikidata
// usage: pnpm fix-next [property ID to start with] [--print]

import { execFile } from 'child_process';
import { createInterface } from 'readline/promises';
import { readRawProperties } from './dataFiles';
import {
    buildFixQueue, getFixLinks, shuffleQueue, type FixItem,
} from './fixQueue';

function getOpenCommand(url: string): [string, string[]] {
    if (process.platform === 'win32') {
        return ['rundll32', ['url.dll,FileProtocolHandler', url]];
    }

    return [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
}

function openUrl(link: string): void {
    // the links contain text from Wikidata, so only web pages may be opened
    const url = URL.canParse(link) ? new URL(link) : undefined;
    if (!url || !['http:', 'https:'].includes(url.protocol)) {
        console.log(`Not opened, because it is not a web page: ${link}`);
        return;
    }

    const [command, commandArguments] = getOpenCommand(url.href);
    execFile(command, commandArguments, (error) => {
        if (error) {
            console.log(`Could not open ${url.href}: ${error.message}`);
        }
    });
}

function describeItem(item: FixItem, position: string): string {
    return [
        '',
        `${position} ${item.property} ${item.propertyLabel}`,
        ...item.problems.map((problem) => `  problem:   ${problem}`),
        `  pattern:   ${item.pattern}`,
        `  formatter: ${item.formatter ?? 'none'}`,
        ...(item.exampleUrls.length === 0 ? ['  no example URLs available'] : []),
    ].join('\n');
}

const run = async () => {
    const commandArguments = process.argv.slice(2);
    const isPrintOnly = commandArguments.includes('--print');
    const startId = commandArguments.find((argument) => !argument.startsWith('--'))?.toUpperCase();

    const queue = shuffleQueue(buildFixQueue(readRawProperties()), startId);
    if (startId && queue[0]?.property !== startId) {
        throw new Error(`${startId} has no known problems. Run \`pnpm collect\` to refresh the data.`);
    }

    const prompt = process.stdin.isTTY
        ? createInterface({ input: process.stdin, output: process.stdout })
        : undefined;
    for (const [index, item] of queue.entries()) {
        console.log(describeItem(item, `[${index + 1}/${queue.length}]`));
        for (const link of getFixLinks(item)) {
            if (isPrintOnly) {
                console.log(`  ${link}`);
            } else {
                openUrl(link);
            }
        }

        // eslint-disable-next-line no-await-in-loop
        const answer = await prompt?.question('\nEnter for the next one, q to stop: ');
        if (answer === undefined || answer.trim().toLowerCase() === 'q') {
            break;
        }
    }

    prompt?.close();
};

// eslint-disable-next-line unicorn/prefer-top-level-await
run().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});

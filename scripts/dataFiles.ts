import fs from 'fs';
import path from 'path';
import type { RawProperty } from '../src/types';
import compileProperties from './compileProperties';
import { pruneExemptions } from './exampleFailures';
import { prunePrefixExemptions } from './prefixProblems';

export const rawPropertiesPath = path.join(__dirname, '../data/properties.raw.json');
export const compiledPropertiesPath = path.join(__dirname, '../data/properties.compiled.json');
export const exampleExemptionsPath = path.join(__dirname, '../data/exampleExemptions.json');
export const prefixExemptionsPath = path.join(__dirname, '../data/prefixExemptions.json');

function writeJson(filePath: string, data: unknown): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    // eslint-disable-next-line unicorn/no-null
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

export function readRawProperties(): RawProperty[] {
    return JSON.parse(fs.readFileSync(rawPropertiesPath, 'utf8')) as RawProperty[];
}

export function writeRawProperties(rawProperties: RawProperty[]): void {
    writeJson(rawPropertiesPath, rawProperties);
}

export function writeCompiledProperties(rawProperties: RawProperty[]): void {
    writeJson(compiledPropertiesPath, compileProperties(rawProperties));
}

export function readExampleExemptions(): string[] {
    return JSON.parse(fs.readFileSync(exampleExemptionsPath, 'utf8')) as string[];
}

/**
 * Take the properties that match their examples again off `data/exampleExemptions.json`.
 * @param rawProperties - The properties collected from Wikidata.
 */
export function updateExampleExemptions(rawProperties: RawProperty[]): void {
    writeJson(exampleExemptionsPath, pruneExemptions(readExampleExemptions(), rawProperties));
}

export function readPrefixExemptions(): string[] {
    return JSON.parse(fs.readFileSync(prefixExemptionsPath, 'utf8')) as string[];
}

/**
 * Take the properties without prefix problems off `data/prefixExemptions.json`.
 * @param rawProperties - The properties collected from Wikidata.
 */
export function updatePrefixExemptions(rawProperties: RawProperty[]): void {
    writeJson(prefixExemptionsPath, prunePrefixExemptions(readPrefixExemptions(), rawProperties));
}

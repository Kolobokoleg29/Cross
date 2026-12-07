#!/usr/bin/env node
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent, validatePuzzle } from '../src/game/QuoteContentValidator.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));
const formatCounts = (label, stats) => {
    console.log(`${label}: ${stats.puzzles} puzzles, ${stats.answers} answers, ${stats.symbols} unique symbols`);
    console.log(`  by mode: ${formatMap(stats.byMode)}`);
    console.log(`  by topic: ${formatMap(stats.byTopic)}`);
};
const formatMap = (map) => Object.keys(map).length
    ? Object.entries(map).map(([key, count]) => `${key}=${count}`).join(', ')
    : '(none)';

function combineStats(target, source) {
    target.puzzles += source.puzzles;
    target.answers += source.answers;
    target.symbols += source.symbols;
    for (const [key, value] of Object.entries(source.byMode)) target.byMode[key] = (target.byMode[key] ?? 0) + value;
    for (const [key, value] of Object.entries(source.byTopic)) target.byTopic[key] = (target.byTopic[key] ?? 0) + value;
}

async function main() {
    const content = await readJson('src/data/crossword-content.json');
    const tutorialSource = await readJson('reference/apk/tutorial-content-ru.json');
    const symbolAudit = await readJson('reference/apk/tutorial-symbol-audit.json');
    const production = validateContent(content, { tutorialSource, symbolAudit });
    if (!production.ok) {
        console.error('Production content validation failed:');
        for (const error of production.errors) console.error(`- ${error.path} [${error.code}]: ${error.message}`);
        process.exitCode = 1;
        return;
    }
    formatCounts('Production', production.stats);
    for (const warning of production.warnings) console.warn(`WARN ${warning.path} [${warning.code}]: ${warning.message}`);

    const validDir = path.join(root, 'tests/fixtures/crossword/valid');
    const fixtureFiles = (await readdir(validDir)).filter((name) => name.endsWith('.json')).sort();
    const fixtureStats = { puzzles: 0, answers: 0, symbols: 0, byMode: {}, byTopic: {} };
    const fixtureErrors = [];
    for (const name of fixtureFiles) {
        const puzzle = JSON.parse(await readFile(path.join(validDir, name), 'utf8'));
        const result = validatePuzzle(puzzle, { allowDevFixtures: true });
        if (!result.ok) fixtureErrors.push(...result.errors.map((error) => ({ ...error, path: `${name}:${error.path}` })));
        combineStats(fixtureStats, result.stats);
        for (const warning of result.warnings) console.warn(`WARN ${name}:${warning.path} [${warning.code}]: ${warning.message}`);
    }
    if (fixtureErrors.length) {
        console.error('Dev fixture validation failed:');
        for (const error of fixtureErrors) console.error(`- ${error.path} [${error.code}]: ${error.message}`);
        process.exitCode = 1;
        return;
    }
    formatCounts(`Valid dev fixtures (${fixtureFiles.length} files)`, fixtureStats);
    console.log(`Total checked: ${production.stats.puzzles + fixtureStats.puzzles} valid puzzles.`);
}

main().catch((error) => {
    console.error(`Content validation could not run: ${error.message}`);
    process.exitCode = 1;
});

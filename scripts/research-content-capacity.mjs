#!/usr/bin/env node
/**
 * Research-only capacity audit for the accepted quote-decoding content format.
 * Reads production JSON, never writes runtime content, and does not generate
 * puzzles. Run: node scripts/research-content-capacity.mjs
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { autoSolvePuzzle, normalizeAnswer } from '../src/game/QuoteContentValidator.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'docs/research/content-capacity-baseline.json');
const content = JSON.parse(await readFile(path.join(root, 'src/data/crossword-content.json'), 'utf8'));
const catalog = JSON.parse(await readFile(path.join(root, 'src/data/crossword-catalog.json'), 'utf8'));
const bytes = (await readFile(path.join(root, 'src/data/crossword-content.json'))).byteLength;
const catalogBytes = (await readFile(path.join(root, 'src/data/crossword-catalog.json'))).byteLength;

function minimumTokenCover(tokens, alphabet) {
    const target = new Set(alphabet);
    const sets = tokens.map((word) => new Set(word));
    let best = null;
    function visit(index, chosen, covered) {
        if (best && chosen.length >= best.length) return;
        if (covered.size === target.size) {
            best = [...chosen];
            return;
        }
        if (index >= tokens.length) return;
        visit(index + 1, chosen, covered);
        const next = new Set(covered);
        for (const letter of sets[index]) next.add(letter);
        if (next.size > covered.size) visit(index + 1, [...chosen, tokens[index]], next);
    }
    visit(0, [], new Set());
    return best;
}

const puzzles = content.puzzles.map((puzzle) => {
    const quote = normalizeAnswer(autoSolvePuzzle(puzzle).quote);
    const quoteLetters = [...quote.replace(/[^А-Я]/gu, '')];
    const tokens = [...new Set(quote.split(/[^А-Я]+/u).filter(Boolean))];
    const minCover = minimumTokenCover(tokens, [...new Set(quoteLetters)]);
    const answerLengths = puzzle.answers.map(({ answer }) => answer.length);
    return {
        id: puzzle.id,
        order: puzzle.order,
        mode: puzzle.mode,
        topicId: puzzle.topicId,
        answers: puzzle.answers.length,
        uniqueSymbols: new Set(puzzle.answers.flatMap(({ symbols }) => symbols)).size,
        quoteLetters: quoteLetters.length,
        quoteWords: tokens.length,
        minimumQuoteTokenCover: minCover?.length ?? null,
        minimumQuoteTokenCoverWords: minCover,
        answerLetters: answerLengths.reduce((sum, length) => sum + length, 0),
        answerLengthMin: Math.min(...answerLengths),
        answerLengthMax: Math.max(...answerLengths),
        locks: puzzle.answers.reduce((sum, answer) => sum + (answer.locks?.length ?? 0), 0),
    };
});

const production = puzzles.filter(({ id }) => id !== 'tutorial_ru');
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const average = (rows, field) => Number((sum(rows, field) / rows.length).toFixed(2));
const newPuzzleBytes = (bytes - Buffer.byteLength(JSON.stringify(content.puzzles[0]), 'utf8')) / production.length;
const newCatalogBytes = catalogBytes / Math.max(1, catalog.puzzles.length);
const projectedContentBytes = Math.round(newPuzzleBytes * 201);
const projectedCatalogBytes = Math.round(newCatalogBytes * 201);

const report = {
    schemaVersion: 1,
    generatedFor: 'research: 200-level content capacity',
    runtimeChanges: false,
    source: {
        content: 'src/data/crossword-content.json',
        catalog: 'src/data/crossword-catalog.json',
        note: 'Current production content is static quote-decoding JSON. No scanword grid or crossing-word occupancy exists.',
    },
    current: {
        puzzles: puzzles.length,
        tutorialPuzzles: puzzles.length - production.length,
        newPuzzles: production.length,
        answers: sum(puzzles, 'answers'),
        uniqueSymbolsAcrossPuzzles: sum(puzzles, 'uniqueSymbols'),
        quoteLetters: sum(puzzles, 'quoteLetters'),
        answerLetters: sum(puzzles, 'answerLetters'),
        contentBytes: bytes,
        catalogBytes,
        byMode: Object.fromEntries(['definition', 'synonym', 'antonym', 'compose'].map((mode) => [
            mode, puzzles.filter((puzzle) => puzzle.mode === mode).length,
        ])),
        byTopic: Object.fromEntries([...new Set(puzzles.map(({ topicId }) => topicId))].map((topicId) => [
            topicId, puzzles.filter((puzzle) => puzzle.topicId === topicId).length,
        ])),
    },
    nonTutorialAverages: {
        answers: average(production, 'answers'),
        uniqueSymbols: average(production, 'uniqueSymbols'),
        quoteLetters: average(production, 'quoteLetters'),
        answerLetters: average(production, 'answerLetters'),
        minimumQuoteTokenCover: average(production, 'minimumQuoteTokenCover'),
    },
    projection200AfterTutorial: {
        totalPuzzlesIncludingTutorial: 201,
        newPuzzles: 200,
        answersEstimate: Math.round(average(production, 'answers') * 200),
        quoteLettersEstimate: Math.round(average(production, 'quoteLetters') * 200),
        answerLettersEstimate: Math.round(average(production, 'answerLetters') * 200),
        contentBytesEstimate: projectedContentBytes,
        catalogBytesEstimate: projectedCatalogBytes,
        note: 'Linear estimate only; actual source metadata, longer quotes, difficulty fields and pretty-printing change size. Full payload remains lazy-loaded in the current architecture.',
    },
    structuralExperiment: {
        method: 'For each existing authored quote, compute the minimum number of its own normalized word tokens whose union covers every quote letter. This tests the 4–10 answer budget only; it does not assess clue quality, antonym/synonym suitability, licenses, facts, or editorial acceptance.',
        nonTutorialMinimumCoverRange: [
            Math.min(...production.map(({ minimumQuoteTokenCover }) => minimumQuoteTokenCover)),
            Math.max(...production.map(({ minimumQuoteTokenCover }) => minimumQuoteTokenCover)),
        ],
        allCurrentQuotesFit4To10WithTheirOwnWords: production.every(({ minimumQuoteTokenCover }) => minimumQuoteTokenCover >= 4 && minimumQuoteTokenCover <= 10),
    },
    puzzles,
};

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
    current: report.current,
    nonTutorialAverages: report.nonTutorialAverages,
    projection200AfterTutorial: report.projection200AfterTutorial,
    structuralExperiment: report.structuralExperiment,
    outputPath: path.relative(root, outputPath),
}, null, 2));
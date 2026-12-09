#!/usr/bin/env node
/**
 * Offline compiler for the 20-level pilot. It never runs in the game bundle.
 * Source: content-src/pilot-20.json
 * Output: static src/data/crossword-content.json + machine-readable QA report.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import {
    autoSolvePuzzle,
    normalizeAnswer,
    validateContent,
    validatePuzzle,
} from '../src/game/QuoteContentValidator.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_STAMP = 'project-authored; original project text; 2026-12-09; general-knowledge editorial Q&A; no copied grids or external quotations';
const readJson = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));

function hashSeed(value) {
    let hash = 2166136261;
    for (const char of value) {
        hash ^= char.codePointAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function randomFrom(seed) {
    let state = seed || 1;
    return () => {
        state = Math.imul(state ^ (state >>> 15), 1 | state);
        state ^= state + Math.imul(state ^ (state >>> 7), 61 | state);
        return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
    };
}

function symbolMapFor(id, alphabet) {
    const letters = [...alphabet].sort((a, b) => a.localeCompare(b, 'ru'));
    const random = randomFrom(hashSeed(id));
    for (let index = letters.length - 1; index > 0; index -= 1) {
        const other = Math.floor(random() * (index + 1));
        [letters[index], letters[other]] = [letters[other], letters[index]];
    }
    return Object.fromEntries(letters.map((letter, index) => [letter, index + 1]));
}

function locksFor(order) {
    if (order >= 13 && order <= 16) return [{ answerIndex: 1, letterIndex: 1, kind: 'single' }];
    if (order >= 17 && order <= 20) return [{ answerIndex: 1, letterIndex: 1, kind: 'question' }];
    if (order >= 21 && order <= 24) return [{ answerIndex: 2, letterIndex: 1, kind: 'single' }];
    if (order >= 25 && order <= 28) return [{ answerIndex: 2, letterIndex: 1, kind: 'double' }];
    return [
        { answerIndex: 1, letterIndex: 2, kind: 'question' },
        { answerIndex: 3, letterIndex: 1, kind: 'single' },
    ];
}

function quoteCellsFor(lines, letterToCode) {
    const cells = [];
    lines.forEach((line, lineIndex) => {
        const normalizedLine = normalizeAnswer(line).normalize('NFKC');
        for (const char of normalizedLine) {
            if (/[А-Я]/u.test(char)) cells.push({ symbol: letterToCode[char], line: lineIndex });
            else cells.push({ fixed: char, line: lineIndex });
        }
        if (lineIndex < lines.length - 1) cells.push({ fixed: ' ', line: lineIndex });
    });
    return cells;
}

function compilePuzzle(spec) {
    const quote = normalizeAnswer(spec.quoteLines.join(' '));
    const alphabet = new Set(quote.replace(/[^А-Я]/gu, ''));
    const answers = spec.answers.map((answer, answerIndex) => {
        const normalized = normalizeAnswer(answer.answer);
        if (!/^[А-Я]+$/u.test(normalized)) throw new Error(`${spec.id}: invalid answer ${answer.answer}`);
        return {
            id: `a${answerIndex + 1}`,
            type: spec.mode,
            clue: answer.clue,
            answer: normalized,
            symbols: [],
            locks: [],
            ...(spec.mode === 'compose' ? { composeGroups: answer.composeGroups } : {}),
        };
    });
    if (answers.length < 4 || answers.length > 10) throw new Error(`${spec.id}: expected 4–10 answers`);
    const covered = new Set();
    for (const answer of answers) {
        for (const letter of answer.answer) {
            if (!alphabet.has(letter)) throw new Error(`${spec.id}: ${answer.answer} contains ${letter} absent from quote`);
            covered.add(letter);
        }
    }
    const missing = [...alphabet].filter((letter) => !covered.has(letter));
    if (missing.length) throw new Error(`${spec.id}: quote letters not covered: ${missing.join(', ')}`);

    const letterToCode = symbolMapFor(spec.id, alphabet);
    for (const answer of answers) answer.symbols = [...answer.answer].map((letter) => letterToCode[letter]);
    for (const lock of locksFor(spec.order)) {
        const answer = answers[lock.answerIndex];
        if (!answer) throw new Error(`${spec.id}: lock answer index out of range`);
        if (lock.letterIndex < 0 || lock.letterIndex >= answer.answer.length) throw new Error(`${spec.id}: lock letter index out of range`);
        if ((lock.kind === 'double' || lock.kind === 'doubleQuestion')
            && (lock.letterIndex === 0 || lock.letterIndex === answer.answer.length - 1)) {
            throw new Error(`${spec.id}: double lock on edge`);
        }
        answer.locks.push({ letterIndex: lock.letterIndex, kind: lock.kind });
    }

    return {
        id: spec.id,
        schemaVersion: 1,
        topicId: spec.topicId,
        topicTitle: spec.topicTitle,
        mode: spec.mode,
        title: spec.title,
        order: spec.order,
        devOnly: false,
        source: SOURCE_STAMP,
        answers,
        quoteCells: quoteCellsFor(spec.quoteLines, letterToCode),
        fact: {
            title: spec.factTitle,
            text: spec.factText,
            source: SOURCE_STAMP,
        },
        completionText: spec.completionText,
        reward: { coins: 10 },
        livesMode: 'off',
    };
}

function autoplay(puzzle) {
    const model = new QuotePuzzleModel(puzzle);
    for (let pass = 0; pass < 30 && !model.getState().levelComplete; pass += 1) {
        let changed = false;
        for (const answer of puzzle.answers) {
            for (let index = 0; index < answer.answer.length; index += 1) {
                const cell = model.getState().entries[answer.id][index];
                if (cell.correct || cell.locked) continue;
                model.selectCell(answer.id, index);
                const result = model.inputLetter(normalizeAnswer(answer.answer[index]));
                if (result.errors.length) throw new Error(`${puzzle.id}: ${result.errors.map(({ message }) => message).join('; ')}`);
                if (result.changedCells.length || result.changedQuoteCells.length) changed = true;
            }
        }
        if (!changed && !model.getState().levelComplete) break;
    }
    return model.getState().levelComplete;
}

function difficultyMetrics(puzzle, target) {
    const answerLengths = puzzle.answers.map(({ answer }) => answer.length);
    const occurrences = new Map();
    for (const answer of puzzle.answers) {
        for (const letter of new Set(answer.answer)) occurrences.set(letter, (occurrences.get(letter) ?? 0) + 1);
    }
    const shared = [...occurrences.values()].filter((count) => count > 1).length;
    return {
        target,
        answerCount: puzzle.answers.length,
        uniqueSymbols: new Set(puzzle.answers.flatMap(({ symbols }) => symbols)).size,
        quoteLetters: puzzle.quoteCells.filter((cell) => Object.hasOwn(cell, 'symbol')).length,
        answerLetters: answerLengths.reduce((sum, length) => sum + length, 0),
        averageAnswerLength: Number((answerLengths.reduce((sum, length) => sum + length, 0) / answerLengths.length).toFixed(2)),
        maxAnswerLength: Math.max(...answerLengths),
        sharedCodeRatio: Number((shared / Math.max(1, occurrences.size)).toFixed(3)),
        locks: puzzle.answers.reduce((sum, answer) => sum + answer.locks.length, 0),
    };
}

const [source, current, tutorialSource, symbolAudit] = await Promise.all([
    readJson('content-src/pilot-20.json'),
    readJson('src/data/crossword-content.json'),
    readJson('reference/apk/tutorial-content-ru.json'),
    readJson('reference/apk/tutorial-symbol-audit.json'),
]);
if (source.packId !== 'pilot-20' || source.puzzles.length !== 20) throw new Error('Expected exactly 20 pilot source puzzles.');
const orders = source.puzzles.map(({ order }) => order).sort((a, b) => a - b);
if (JSON.stringify(orders) !== JSON.stringify(Array.from({ length: 20 }, (_, index) => index + 13))) {
    throw new Error(`Pilot orders must be 13–32: ${orders.join(', ')}`);
}
const topicCounts = {};
const modeCounts = {};
for (const puzzle of source.puzzles) {
    topicCounts[puzzle.topicId] = (topicCounts[puzzle.topicId] ?? 0) + 1;
    modeCounts[puzzle.mode] = (modeCounts[puzzle.mode] ?? 0) + 1;
}
if (Object.values(topicCounts).some((count) => count !== 5)) throw new Error(`Each topic needs 5 pilot puzzles: ${JSON.stringify(topicCounts)}`);
if (JSON.stringify(modeCounts) !== JSON.stringify({ definition: 8, synonym: 4, antonym: 4, compose: 4 })) {
    throw new Error(`Unexpected mode quota: ${JSON.stringify(modeCounts)}`);
}

const compiled = source.puzzles.map(compilePuzzle).sort((a, b) => a.order - b.order);
for (const puzzle of compiled) {
    const validation = validatePuzzle(puzzle);
    if (!validation.ok) throw new Error(`${puzzle.id}: ${JSON.stringify(validation.errors)}`);
    if (!autoSolvePuzzle(puzzle).completed) throw new Error(`${puzzle.id}: autoSolvePuzzle failed`);
    if (!autoplay(puzzle)) throw new Error(`${puzzle.id}: QuotePuzzleModel autoplay failed`);
}
const preserved = current.puzzles.filter(({ order }) => order < 13 || order > 32);
const content = {
    schemaVersion: 1,
    puzzles: [...preserved, ...compiled].sort((a, b) => a.order - b.order),
};
const fullValidation = validateContent(content, { tutorialSource, symbolAudit });
if (!fullValidation.ok) throw new Error(`Combined content invalid: ${JSON.stringify(fullValidation.errors)}`);

const report = {
    schemaVersion: 1,
    packId: source.packId,
    generatedAt: source.createdAt,
    source: 'content-src/pilot-20.json',
    runtimeGeneration: false,
    sourcePolicy: SOURCE_STAMP,
    newPuzzles: compiled.length,
    orders: [13, 32],
    topicCounts,
    modeCounts,
    totalProductionPuzzles: content.puzzles.length,
    totalAnswers: content.puzzles.reduce((sum, puzzle) => sum + puzzle.answers.length, 0),
    validation: {
        ok: fullValidation.ok,
        stats: fullValidation.stats,
        warnings: fullValidation.warnings,
    },
    puzzles: compiled.map((puzzle, index) => ({
        id: puzzle.id,
        order: puzzle.order,
        topicId: puzzle.topicId,
        mode: puzzle.mode,
        title: puzzle.title,
        quote: autoSolvePuzzle(puzzle).quote,
        answers: puzzle.answers.map(({ id, answer, clue, symbols, locks }) => ({ id, answer, clue, symbols, locks })),
        fact: puzzle.fact,
        completionText: puzzle.completionText,
        difficulty: difficultyMetrics(puzzle, source.puzzles.find(({ id }) => id === puzzle.id).difficultyTarget),
        validator: 'pass',
        autoSolve: 'pass',
        modelAutoplay: 'pass',
    })),
};

await writeFile(path.join(root, 'src/data/crossword-content.json'), `${JSON.stringify(content, null, 2)}\n`);
const reportDir = path.join(root, 'docs/review/pilot-20');
await mkdir(reportDir, { recursive: true });
await writeFile(path.join(reportDir, 'content-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
    result: 'PASS',
    newPuzzles: compiled.length,
    totalProductionPuzzles: content.puzzles.length,
    totalAnswers: report.totalAnswers,
    modeCounts,
    topicCounts,
    content: 'src/data/crossword-content.json',
    report: 'docs/review/pilot-20/content-report.json',
}, null, 2));
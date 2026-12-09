import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createHash as makeHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
    autoSolvePuzzle,
    buildSymbolMap,
    getContentStats,
    normalizeAnswer,
    validateContent,
    validatePuzzle,
} from '../src/game/QuoteContentValidator.js';
import { content, getContentStats as getRuntimeStats, getOrderedPuzzles, getPuzzleById } from '../src/data/crossword-content.js';
import { CROSSWORD_ASSETS, getCrosswordAssetPath } from '../src/data/crossword-assets.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));
const validDirectory = 'tests/fixtures/crossword/valid';
const invalidDirectory = 'tests/fixtures/crossword/invalid';
const tutorialSourcePromise = readJson('reference/apk/tutorial-content-ru.json');
const symbolAuditPromise = readJson('reference/apk/tutorial-symbol-audit.json');
const productionContentPromise = readJson('src/data/crossword-content.json');

function codes(result) {
    return result.errors.map((error) => error.code);
}

async function readFixture(directory, name) {
    return readJson(`${directory}/${name}`);
}

describe('QuoteContentValidator: tutorial content', () => {
    it('validates the exact embedded tutorial and strict audited symbol map', async () => {
        const [content, tutorialSource, symbolAudit] = await Promise.all([
            productionContentPromise,
            tutorialSourcePromise,
            symbolAuditPromise,
        ]);
        const result = validateContent(content, { tutorialSource, symbolAudit });
        expect(result.ok, JSON.stringify(result.errors, null, 2)).toBe(true);
        expect(result.errors).toEqual([]);
        expect(result.stats).toMatchObject({
            puzzles: 33, answers: 208, symbols: 581,
            byMode: { definition: 13, synonym: 7, antonym: 7, compose: 6 },
            byTopic: { tutorial: 1, nature: 8, history: 8, science: 8, culture: 8 },
        });

        const puzzle = content.puzzles[0];
        expect(puzzle.id).toBe('tutorial_ru');
        expect(puzzle.devOnly).toBe(false);
        expect(puzzle.reward.coins).toBe(0);
        expect(autoSolvePuzzle(puzzle)).toMatchObject({ completed: true, quote: 'ПРАВИЛА ИГРЫ', errors: [] });
        expect(symbolAudit.unusedAnswerCodes).toEqual([]);
        expect(symbolAudit.quoteCodesMissingFromAnswers).toEqual([]);
    });

    it('normalizes Ё to Е before checking the symbol map', async () => {
        expect(normalizeAnswer('ёж')).toBe('ЕЖ');
        const valid = await readFixture(validDirectory, 'yo-normalization.json');
        expect(validatePuzzle(valid, { allowDevFixtures: true }).ok).toBe(true);
        expect(buildSymbolMap(valid)).toMatchObject({ codeToLetter: { 1: 'Е', 2: 'Ж' }, letterToCode: { Е: 1, Ж: 2 } });
    });

    it('rejects different codes for Е and Ё after normalization', async () => {
        const fixture = await readFixture(invalidDirectory, 'post-normalization-yo-e-conflict.json');
        const result = validatePuzzle(fixture, { allowDevFixtures: true });
        expect(result.ok).toBe(false);
        expect(codes(result)).toContain('LETTER_CODE_CONFLICT');
    });
});

describe('QuoteContentValidator: dev fixtures', () => {
    it.each([
        ['definition-01.json', 'definition'],
        ['definition-02.json', 'definition'],
        ['synonym-01.json', 'synonym'],
        ['synonym-02.json', 'synonym'],
        ['antonym-01.json', 'antonym'],
        ['antonym-02.json', 'antonym'],
        ['compose-01.json', 'compose'],
        ['compose-02.json', 'compose'],
        ['yo-normalization.json', 'definition'],
    ])('accepts valid %s (%s)', async (name) => {
        const fixture = await readFixture(validDirectory, name);
        const result = validatePuzzle(fixture, { allowDevFixtures: true });
        expect(result.ok, JSON.stringify(result.errors, null, 2)).toBe(true);
        expect(autoSolvePuzzle(fixture).completed).toBe(true);
    });

    it('allows unused answer codes only on explicit dev-only fixtures', async () => {
        const fixture = await readFixture(validDirectory, 'allow-unused-dev.json');
        expect(validatePuzzle(fixture, { allowDevFixtures: true }).ok).toBe(true);
        const productionAttempt = validatePuzzle(fixture);
        expect(productionAttempt.ok).toBe(false);
        expect(codes(productionAttempt)).toContain('DEV_FIXTURE_NOT_ALLOWED');
        expect(codes(productionAttempt)).toContain('DEV_FLAG_NOT_ALLOWED');
    });

    it('filters dev-only fixtures from production helper results', async () => {
        const devFixture = await readFixture(validDirectory, 'compose-01.json');
        const mixed = { ...content, puzzles: [...content.puzzles, devFixture] };
        expect(getPuzzleById('tutorial_ru', mixed)?.id).toBe('tutorial_ru');
        expect(getPuzzleById(devFixture.id, mixed)).toBeNull();
        expect(getOrderedPuzzles(mixed).map((puzzle) => puzzle.id)).toEqual(content.puzzles.map((puzzle) => puzzle.id));
        expect(getRuntimeStats(mixed).puzzles).toBe(33);
        expect(content.puzzles.every((puzzle) => puzzle.devOnly !== true)).toBe(true);
    });
});

describe('QuoteContentValidator: invalid content', () => {
    it.each([
        ['unknown-quote-symbol.json', 'UNKNOWN_QUOTE_SYMBOL'],
        ['code-letter-conflict.json', 'CODE_LETTER_CONFLICT'],
        ['letter-code-conflict.json', 'LETTER_CODE_CONFLICT'],
        ['unused-answer-symbol.json', 'UNUSED_ANSWER_SYMBOL'],
        ['compose-multiset-mismatch.json', 'COMPOSE_MULTISET_MISMATCH'],
        ['double-lock-edge.json', 'DOUBLE_LOCK_EDGE'],
        ['latin-answer-character.json', 'INVALID_ANSWER_CHARACTERS'],
        ['external-url.json', 'EXTERNAL_URL'],
        ['decreasing-lines.json', 'LINE_ORDER'],
    ])('rejects %s with %s', async (name, expectedCode) => {
        const fixture = await readFixture(invalidDirectory, name);
        const result = validatePuzzle(fixture, { allowDevFixtures: true });
        expect(result.ok).toBe(false);
        expect(codes(result)).toContain(expectedCode);
        expect(result.errors.every(({ path, code, message }) => path && code && message)).toBe(true);
    });

    it('rejects duplicate puzzle IDs in content with a stable indexed path', async () => {
        const fixture = await readFixture(invalidDirectory, 'duplicate-puzzle-ids.json');
        const result = validateContent(fixture, { allowDevFixtures: true });
        expect(result.ok).toBe(false);
        expect(result.errors).toContainEqual(expect.objectContaining({
            path: 'puzzles[1].id',
            code: 'DUPLICATE_PUZZLE_ID',
        }));
    });

    it('normalizes the legacy standard mode to definition with a warning', async () => {
        const fixture = await readFixture(validDirectory, 'definition-01.json');
        fixture.mode = 'standard';
        fixture.answers[0].type = 'standard';
        const result = validatePuzzle(fixture, { allowDevFixtures: true });
        expect(result.ok).toBe(true);
        expect(codes({ errors: result.warnings })).toContain('MODE_NORMALIZED');
    });
});

describe('content loader and asset contract', () => {
    it('reports counts without mutating production data', async () => {
        const contentData = await productionContentPromise;
        expect(getContentStats(contentData)).toEqual({
            puzzles: 33,
            answers: 208,
            symbols: 581,
            byMode: { definition: 13, synonym: 7, antonym: 7, compose: 6 },
            byTopic: { tutorial: 1, nature: 8, history: 8, science: 8, culture: 8 },
        });
    });

    it('keeps the asset whitelist, runtime files, owned SVG provenance and SHA-256 in sync', async () => {
        const manifest = await readJson('public/assets/crossword/manifest.json');
        expect(manifest.schemaVersion).toBe(2);
        expect(manifest.provenance).toBe('project-created-original-svg');
        expect(manifest.assets.length).toBeGreaterThan(0);
        expect(manifest.assets.every((asset) => asset.licenseStatus === 'project-created')).toBe(true);
        expect(Object.keys(CROSSWORD_ASSETS).sort()).toEqual(manifest.assets.map((asset) => asset.key).sort());

        let totalBytes = 0;
        for (const asset of manifest.assets) {
            const runtimePath = path.join(root, 'public', asset.path);
            const sourcePath = path.join(root, asset.source);
            const bytes = await readFile(runtimePath);
            const sourceBytes = await readFile(sourcePath);
            totalBytes += bytes.byteLength;
            expect(getCrosswordAssetPath(asset.key)).toBe(asset.path);
            expect(asset.source).toMatch(/^art-src\/.+\.svg$/u);
            expect(asset.transparentBackground).toBe(true);
            expect(makeHash('sha256').update(bytes).digest('hex')).toBe(asset.sha256);
            expect(makeHash('sha256').update(sourceBytes).digest('hex')).toBe(asset.sourceSha256);
            expect(asset.path).not.toContain('reference/');
        }
        expect(totalBytes).toBeLessThan(15 * 1024 * 1024);
    });
});

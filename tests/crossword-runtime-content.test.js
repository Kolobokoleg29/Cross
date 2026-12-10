import { describe, expect, it, vi } from 'vitest';
import { loadRuntimePuzzle, normalizePuzzleModes } from '../src/data/crossword-runtime-content.js';
import { getContentStats, getOrderedPuzzles } from '../src/data/crossword-content.js';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import { normalizeAnswer, validatePuzzle } from '../src/game/QuoteContentValidator.js';

const fixtureModules = import.meta.glob('./fixtures/crossword/valid/*.json', { eager: true, import: 'default' });
const fixtures = Object.values(fixtureModules).filter(({ id }) => id !== 'reference-proverbs');
const referenceFixture = Object.values(fixtureModules).find(({ id }) => id === 'reference-proverbs');

describe('crossword runtime content isolation and normalization', () => {
    it('normalizes modes without mutating the source and warns once per legacy/unknown value in development', () => {
        const source = {
            id: 'sample', mode: 'standard',
            quoteCells: [{ symbol: 1, line: 7 }],
            answers: [{ id: 'a1', type: 'future-mode', composeGroups: ['АБА', 'РЖУ'], locks: [] }],
        };
        const warn = vi.fn();
        const normalized = normalizePuzzleModes(source, { dev: true, warn });
        expect(normalized).toMatchObject({
            mode: 'definition',
            quoteCells: [{ symbol: 1, line: 7 }],
            answers: [{ type: 'definition', composeGroups: ['АБА', 'РЖУ'], locks: [] }],
        });
        expect(source.mode).toBe('standard');
        expect(source.answers[0].type).toBe('future-mode');
        expect(warn).toHaveBeenCalledTimes(2);
        normalizePuzzleModes(source, { dev: true, warn });
        expect(warn).toHaveBeenCalledTimes(2);
        const silent = vi.fn();
        normalizePuzzleModes(source, { dev: false, warn: silent });
        expect(silent).not.toHaveBeenCalled();
    });

    it('keeps exact tutorial_ru as production default and safely falls back for missing fixture IDs', async () => {
        const ordinary = await loadRuntimePuzzle({ dev: false, puzzleId: 'dev-compose-01' });
        expect(ordinary).toMatchObject({ puzzle: { id: 'tutorial_ru', mode: 'definition' }, isDevFixture: false, requestedPuzzleId: null });
        const fallback = await loadRuntimePuzzle({ dev: true, puzzleId: 'missing-fixture', warn: vi.fn() });
        expect(fallback).toMatchObject({ puzzle: { id: 'tutorial_ru' }, isDevFixture: false, requestedPuzzleId: 'missing-fixture' });
        expect(validatePuzzle(ordinary.puzzle).ok).toBe(true);
    });

    it('loads every ordered production puzzle by explicit ID through embedded content in DEV and production modes', async () => {
        for (const definition of getOrderedPuzzles()) {
            const loaded = loadRuntimePuzzle({ puzzleId: definition.id, dev: false });
            expect(loaded).toMatchObject({ puzzle: { id: definition.id }, isDevFixture: false, requestedPuzzleId: definition.id });
            expect(validatePuzzle(loaded.puzzle).ok).toBe(true);
            const devServer = await loadRuntimePuzzle({ puzzleId: definition.id, dev: true, warn: vi.fn() });
            expect(devServer).toMatchObject({ puzzle: { id: definition.id }, isDevFixture: false });
        }
    });

    it('loads the reference-proverbs fixture explicitly in DEV mode', async () => {
        expect(referenceFixture).toBeTruthy();
        const result = await loadRuntimePuzzle({ puzzleId: referenceFixture.id, dev: true, warn: vi.fn() });
        expect(result).toMatchObject({ puzzle: { id: 'reference-proverbs' }, isDevFixture: true });
        expect(validatePuzzle(result.puzzle, { allowDevFixtures: true }).ok).toBe(true);
    });

    it('loads all ten original fixtures only through DEV loader, validates and completes them with the accepted model', async () => {
        expect(fixtures).toHaveLength(10);
        const loadedIds = [];
        for (const fixture of fixtures) {
            const result = await loadRuntimePuzzle({ puzzleId: fixture.id, dev: true, warn: vi.fn() });
            expect(result.isDevFixture).toBe(true);
            expect(result.puzzle.id).toBe(fixture.id);
            expect(validatePuzzle(result.puzzle, { allowDevFixtures: true }).ok).toBe(true);
            const model = new QuotePuzzleModel(result.puzzle);
            for (const answer of result.puzzle.answers) {
                model.selectAnswer(answer.id);
                for (let index = 0; index < answer.answer.length; index += 1) {
                    model.selectCell(answer.id, index);
                    model.inputLetter(normalizeAnswer(answer.answer)[index]);
                }
            }
            expect(model.getState().levelComplete, fixture.id).toBe(true);
            loadedIds.push(result.puzzle.id);
        }
        expect(new Set(loadedIds).size).toBe(10);
        expect(getOrderedPuzzles().some(({ devOnly }) => devOnly === true)).toBe(false);
        expect(getContentStats().puzzles).toBe(getOrderedPuzzles().length);
    });
});

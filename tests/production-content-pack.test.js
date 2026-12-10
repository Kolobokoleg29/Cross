import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import productionContent from '../src/data/crossword-content.json';
import { getOrderedPuzzles } from '../src/data/crossword-content.js';
import catalog from '../src/data/crossword-catalog.json';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import {
    autoSolvePuzzle,
    normalizeAnswer,
    validateContent,
    validatePuzzle,
} from '../src/game/QuoteContentValidator.js';

const devFixtureModules = import.meta.glob('./fixtures/crossword/valid/*.json', {
    eager: true,
    import: 'default',
});
const devFixtures = Object.values(devFixtureModules).filter(({ id }) => id !== 'reference-proverbs');
const stamp = 'project-authored; original project text; 2026-12-07; no external quotation or OCR';
const pilotStamp = 'project-authored; original project text; 2026-12-09; general-knowledge editorial Q&A; no copied grids or external quotations';
const expectedNewModes = { definition: 4, synonym: 3, antonym: 3, compose: 2 };
const expectedPilotModes = { definition: 8, synonym: 4, antonym: 4, compose: 4 };

function solveEveryEditableCell(model, puzzle) {
    for (let pass = 0; pass < 20 && !model.getState().levelComplete; pass += 1) {
        for (const answer of puzzle.answers) {
            for (let index = 0; index < answer.answer.length; index += 1) {
                const cell = model.getState().entries[answer.id][index];
                if (cell.correct || cell.locked) continue;
                model.selectCell(answer.id, index);
                model.inputLetter(normalizeAnswer(answer.answer[index]));
            }
        }
    }
}

describe('T-206B authored production content pack', () => {
    it('retains the accepted tutorial/12-puzzle pack and adds the stable 20-puzzle pilot quota', () => {
        const tutorial = productionContent.puzzles[0];
        const tutorialHash = createHash('sha256').update(JSON.stringify(tutorial)).digest('hex');
        expect(tutorialHash).toBe('5e2e10b1f8d8a4b7c9cbf20375a9b9b07a0612341c669d79951fe91b9dacc2d3');
        expect(tutorial).toMatchObject({ id: 'tutorial_ru', order: 0, devOnly: false, source: 'reference/apk/tutorial-content-ru.json' });

        const puzzles = productionContent.puzzles.slice(1);
        const originalPack = puzzles.slice(0, 12);
        const pilotPack = puzzles.slice(12);
        const countsFor = (pack) => Object.fromEntries(['definition', 'synonym', 'antonym', 'compose'].map((mode) => [
            mode, pack.filter((puzzle) => puzzle.mode === mode).length,
        ]));
        expect(puzzles).toHaveLength(32);
        expect(countsFor(originalPack)).toEqual(expectedNewModes);
        expect(countsFor(pilotPack)).toEqual(expectedPilotModes);
        expect(originalPack.map(({ order }) => order)).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
        expect(pilotPack.map(({ order }) => order)).toEqual(Array.from({ length: 20 }, (_, index) => index + 13));
        expect(new Set(puzzles.map(({ id }) => id)).size).toBe(32);
        expect(new Set(puzzles.map(({ topicId }) => topicId))).toEqual(new Set(['nature', 'history', 'science', 'culture']));
        expect(puzzles.every(({ answers }) => answers.length >= 4 && answers.length <= 10)).toBe(true);
        for (const topicId of ['nature', 'history', 'science', 'culture']) {
            expect(pilotPack.filter((puzzle) => puzzle.topicId === topicId)).toHaveLength(5);
        }
    });

    it('keeps pilot answers and decoded quotes distinct from the earlier pack and from each other', () => {
        const earlier = productionContent.puzzles.slice(0, 13);
        const pilot = productionContent.puzzles.slice(13);
        const earlierAnswers = new Set(earlier.flatMap(({ answers }) => answers.map(({ answer }) => normalizeAnswer(answer))));
        const pilotAnswers = pilot.flatMap(({ id, answers }) => answers.map(({ answer }) => ({ id, answer: normalizeAnswer(answer) })));
        expect(pilotAnswers.filter(({ answer }) => earlierAnswers.has(answer))).toEqual([]);
        expect(new Set(pilotAnswers.map(({ answer }) => answer)).size).toBe(pilotAnswers.length);
        const pilotClues = pilot.flatMap(({ answers }) => answers.map(({ clue }) => clue));
        expect(new Set(pilotClues).size).toBe(pilotClues.length);
        const quotes = productionContent.puzzles.map((puzzle) => autoSolvePuzzle(puzzle).quote);
        expect(new Set(quotes).size).toBe(productionContent.puzzles.length);
    });

    it('has authored source/fact/reward metadata, valid lock boundaries, and no dev or URL content', () => {
        for (const puzzle of productionContent.puzzles.slice(1)) {
            const expectedStamp = puzzle.order <= 12 ? stamp : pilotStamp;
            expect(puzzle).toMatchObject({ schemaVersion: 1, devOnly: false, livesMode: 'off', reward: { coins: 10 } });
            expect(puzzle.source).toBe(expectedStamp);
            expect(puzzle.fact).toMatchObject({ title: expect.any(String), text: expect.any(String), source: expectedStamp });
            expect(puzzle.completionText.length).toBeGreaterThan(20);
            expect(JSON.stringify(puzzle)).not.toMatch(/https?:\/\/|www\.|allowUnusedSymbols|devOnly":true/iu);
            expect(puzzle.answers.every((answer) => answer.type === puzzle.mode && Array.isArray(answer.locks))).toBe(true);
            for (const answer of puzzle.answers) {
                for (const lock of answer.locks) {
                    expect(lock.letterIndex).toBeGreaterThanOrEqual(0);
                    expect(lock.letterIndex).toBeLessThan(answer.answer.length);
                    if (lock.kind === 'double' || lock.kind === 'doubleQuestion') {
                        expect(lock.letterIndex).toBeGreaterThan(0);
                        expect(lock.letterIndex).toBeLessThan(answer.answer.length - 1);
                    }
                }
            }
        }
        expect(productionContent.puzzles.every(({ devOnly }) => devOnly === false)).toBe(true);
        expect(validateContent(productionContent).ok).toBe(true);
    });

    it('validator and accepted model autoplay complete all 33 production puzzles, including locked/resumed states', () => {
        const records = [];
        for (const puzzle of productionContent.puzzles) {
            const validation = validatePuzzle(puzzle);
            expect(validation.ok, `${puzzle.id}: ${JSON.stringify(validation.errors)}`).toBe(true);
            const autoplay = autoSolvePuzzle(puzzle);
            expect(autoplay.completed, puzzle.id).toBe(true);
            expect(autoplay.errors, puzzle.id).toEqual([]);

            const model = new QuotePuzzleModel(puzzle);
            const firstAnswer = puzzle.answers[0];
            model.selectAnswer(firstAnswer.id);
            const firstEditable = model.getState().entries[firstAnswer.id].findIndex((cell) => !cell.locked);
            expect(firstEditable).toBeGreaterThanOrEqual(0);
            model.selectCell(firstAnswer.id, firstEditable);
            model.inputLetter(normalizeAnswer(firstAnswer.answer[firstEditable]));
            const snapshot = model.serialize();
            const resumed = new QuotePuzzleModel(puzzle);
            expect(resumed.restore(snapshot).errors).toEqual([]);
            solveEveryEditableCell(resumed, puzzle);
            expect(resumed.getState().levelComplete, puzzle.id).toBe(true);

            records.push({
                id: puzzle.id,
                order: puzzle.order,
                mode: puzzle.mode,
                topicId: puzzle.topicId,
                answerCount: puzzle.answers.length,
                decodedQuote: autoplay.quote,
                validator: 'pass',
                resumedModelLevelComplete: true,
                modelOperations: ['selectAnswer', 'selectCell', 'inputLetter', 'serialize', 'restore'],
            });
        }
        expect(records).toHaveLength(33);
        expect(records.filter(({ id }) => id !== 'tutorial_ru')).toHaveLength(32);
    });

    it('keeps the lightweight boot catalog exact while excluding answer/fact payloads', () => {
        const fields = ['id', 'schemaVersion', 'topicId', 'topicTitle', 'mode', 'title', 'order', 'devOnly', 'reward', 'livesMode'];
        const expected = productionContent.puzzles
            .filter((puzzle) => puzzle.devOnly !== true)
            .map((puzzle) => Object.fromEntries(fields
                .filter((field) => Object.hasOwn(puzzle, field))
                .map((field) => [field, puzzle[field]])));
        expect(catalog.puzzles).toEqual(expected);
        expect(catalog.puzzles).toHaveLength(33);
        for (const puzzle of catalog.puzzles) {
            expect(puzzle).not.toHaveProperty('answers');
            expect(puzzle).not.toHaveProperty('quoteCells');
            expect(puzzle).not.toHaveProperty('fact');
            expect(puzzle).not.toHaveProperty('completionText');
        }
    });

    it('keeps static production helpers at 33 puzzles and excludes every dev fixture ID', () => {
        const productionIds = new Set(productionContent.puzzles.map(({ id }) => id));
        expect(new Set(getOrderedPuzzles().map(({ id }) => id))).toEqual(productionIds);
        expect(getOrderedPuzzles()).toHaveLength(33);
        expect(devFixtures).toHaveLength(10);
        for (const fixture of devFixtures) {
            expect(fixture.devOnly).toBe(true);
            expect(productionIds.has(fixture.id)).toBe(false);
        }
    });
});

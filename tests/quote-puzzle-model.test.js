import { describe, expect, it } from 'vitest';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QuotePuzzleModel, QuotePuzzleModelError } from '../src/game/QuotePuzzleModel.js';
import { normalizeAnswer } from '../src/game/QuoteContentValidator.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (relativePath) => JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));
const tutorialContent = await readJson('src/data/crossword-content.json');
const tutorial = tutorialContent.puzzles.find(({ id }) => id === 'tutorial_ru');
const validFixtureDirectory = path.join(root, 'tests/fixtures/crossword/valid');

function puzzle({ id = 'test', answers, quoteCells } = {}) {
    const resolvedAnswers = answers ?? [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [] }];
    return {
        id,
        answers: resolvedAnswers,
        quoteCells: quoteCells ?? resolvedAnswers[0].symbols.map((symbol) => ({ symbol })),
    };
}

function enterAnswer(model, answerId, answer) {
    [...answer.normalize('NFKC').toUpperCase().replaceAll('Ё', 'Е')].forEach((letter, letterIndex) => {
        const selected = model.selectCell(answerId, letterIndex);
        expect(selected.errors.filter(({ code }) => code !== 'WRONG_LETTER')).toEqual([]);
        model.inputLetter(letter);
    });
}

describe('QuotePuzzleModel construction and symbol mapping', () => {
    it('normalizes Ё to Е and rejects both directions of symbol-map conflict', () => {
        const yo = puzzle({ answers: [{ id: 'a1', answer: 'ЁЖ', symbols: [1, 2], locks: [] }] });
        const model = new QuotePuzzleModel(yo);
        model.selectCell('a1', 0);
        const input = model.inputLetter('ё');
        expect(input.changedCells[0]).toMatchObject({ entered: 'Е', correct: true });
        expect(model.getState().quoteCells[0]).toMatchObject({ value: 'Е', revealed: true });

        expect(() => new QuotePuzzleModel(puzzle({
            answers: [
                { id: 'first', answer: 'А', symbols: [1], locks: [] },
                { id: 'second', answer: 'Б', symbols: [1], locks: [] },
            ],
        }))).toThrowError(expect.objectContaining({ code: 'CODE_LETTER_CONFLICT' }));
        expect(() => new QuotePuzzleModel(puzzle({
            answers: [
                { id: 'first', answer: 'АБ', symbols: [1, 2], locks: [] },
                { id: 'second', answer: 'А', symbols: [3], locks: [] },
            ],
        }))).toThrowError(expect.objectContaining({ code: 'LETTER_CODE_CONFLICT' }));
    });

    it('rejects invalid definitions with a clear model error', () => {
        expect(() => new QuotePuzzleModel({ id: 'bad', answers: [], quoteCells: [] }))
            .toThrowError(QuotePuzzleModelError);
        expect(() => new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'КOТ', symbols: [1, 2, 3], locks: [] }],
        }))).toThrowError(expect.objectContaining({ code: 'INVALID_ANSWER_TEXT' }));
    });
});

describe('QuotePuzzleModel selection, entry, quote decoding and completion', () => {
    it('opens every quote occurrence for a correct symbol, never for wrong input, and clears wrong state on correction', () => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [] }],
            quoteCells: [{ symbol: 1 }, { symbol: 2 }, { symbol: 1 }, { fixed: ' ' }, { symbol: 3 }],
        }));
        model.selectCell('a1', 0);
        const wrong = model.inputLetter('Б');
        expect(wrong.errors).toEqual([expect.objectContaining({ code: 'WRONG_LETTER', answerId: 'a1', letterIndex: 0 })]);
        expect(model.getState().quoteCells.filter(({ symbol }) => symbol === 1).every(({ revealed }) => !revealed)).toBe(true);

        model.selectCell('a1', 0);
        const corrected = model.inputLetter('К');
        expect(corrected.errors).toEqual([]);
        expect(corrected.changedQuoteCells.filter(({ symbol }) => symbol === 1)).toHaveLength(2);
        expect(corrected.changedQuoteCells.filter(({ symbol }) => symbol === 1).every(({ value, revealed }) => value === 'К' && revealed)).toBe(true);
        expect(model.getState().mistakes).toBe(1);
    });

    it('autoplays the exact tutorial and completes only after all answers and quote symbols are revealed', () => {
        const model = new QuotePuzzleModel(tutorial);
        for (const answer of tutorial.answers) enterAnswer(model, answer.id, answer.answer);
        const state = model.getState();
        expect(state.completedAnswers).toEqual(tutorial.answers.map(({ id }) => id));
        expect(state.levelComplete).toBe(true);
        expect(state.quoteCells.filter(({ fixed }) => !fixed).every(({ revealed }) => revealed)).toBe(true);
        expect(state.quoteCells.map(({ value }) => value ?? '').join('')).toBe('ПРАВИЛА ИГРЫ');
    });

    it('round-trips completed selection and a completed answer selected within an unfinished puzzle', () => {
        const oneAnswer = puzzle({ answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [] }] });
        const completed = new QuotePuzzleModel(oneAnswer);
        completed.selectAnswer('a1');
        completed.inputLetter('К');
        completed.inputLetter('О');
        completed.inputLetter('Т');
        expect(completed.getState()).toMatchObject({ levelComplete: true, selectedAnswerId: 'a1', selectedLetterIndex: null });
        const restoredCompleted = new QuotePuzzleModel(oneAnswer);
        expect(restoredCompleted.restore(completed.serialize()).errors).toEqual([]);
        expect(restoredCompleted.getState()).toEqual(completed.getState());

        const twoAnswers = puzzle({
            answers: [
                { id: 'a1', answer: 'А', symbols: [1], locks: [] },
                { id: 'a2', answer: 'Б', symbols: [2], locks: [] },
            ],
        });
        const unfinished = new QuotePuzzleModel(twoAnswers);
        unfinished.selectCell('a1', 0);
        unfinished.inputLetter('А');
        unfinished.selectAnswer('a1');
        expect(unfinished.getState()).toMatchObject({ levelComplete: false, selectedAnswerId: 'a1', selectedLetterIndex: null });
        const restoredUnfinished = new QuotePuzzleModel(twoAnswers);
        expect(restoredUnfinished.restore(unfinished.serialize()).errors).toEqual([]);
        expect(restoredUnfinished.getState()).toEqual(unfinished.getState());
    });

    it('moves the caret to the next unfinished fully-filled answer at its first wrong cell', () => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [
                { id: 'a1', answer: 'А', symbols: [1], locks: [] },
                { id: 'a2', answer: 'Б', symbols: [2], locks: [] },
            ],
        }));
        model.selectCell('a2', 0);
        model.inputLetter('В');
        model.selectCell('a1', 0);
        model.inputLetter('А');
        expect(model.getState()).toMatchObject({ selectedAnswerId: 'a2', selectedLetterIndex: 0 });
    });

    it('skips revealed and locked cells, respects backspace bounds, and advances to the next unfinished answer', () => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [
                { id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [{ letterIndex: 1, kind: 'single' }] },
                { id: 'a2', answer: 'ДОМ', symbols: [4, 2, 6], locks: [] },
            ],
        }));
        const selected = model.selectAnswer('a1');
        expect(selected.lockedCells).toEqual([expect.objectContaining({ answerId: 'a1', letterIndex: 1, kind: 'single' })]);
        expect(model.getState()).toMatchObject({ selectedAnswerId: 'a1', selectedLetterIndex: 0 });
        expect(model.backspace().changedCells).toEqual([]);

        model.inputLetter('К');
        expect(model.getState()).toMatchObject({ selectedAnswerId: 'a1', selectedLetterIndex: 1 });
        expect(model.getState().entries.a1[1].locked).toBe(false);
        model.selectCell('a1', 2);
        model.inputLetter('Т');
        expect(model.getState()).toMatchObject({ selectedAnswerId: 'a2', selectedLetterIndex: 0 });

        model.revealCell('a2', 0);
        const selectedAgain = model.selectAnswer('a2');
        expect(selectedAgain.errors).toEqual([]);
        expect(model.getState()).toMatchObject({ selectedAnswerId: 'a2', selectedLetterIndex: 1 });
        expect(model.selectCell('a2', 0).errors).toContainEqual(expect.objectContaining({ code: 'CELL_REVEALED' }));
    });

    it('replaces user-filled letters and backspace clears current, then previous editable cell', () => {
        const model = new QuotePuzzleModel(puzzle());
        model.selectCell('a1', 0);
        model.inputLetter('Б');
        model.selectCell('a1', 0);
        model.inputLetter('К');
        expect(model.getState().entries.a1[0]).toMatchObject({ entered: 'К', correct: true, wrong: false });
        model.selectCell('a1', 1);
        model.inputLetter('О');
        model.selectCell('a1', 2);
        expect(model.backspace().changedCells).toContainEqual(expect.objectContaining({ letterIndex: 1, entered: null }));
        expect(model.getState()).toMatchObject({ selectedAnswerId: 'a1', selectedLetterIndex: 1 });
        expect(model.backspace().changedCells).toContainEqual(expect.objectContaining({ letterIndex: 0, entered: null }));
    });
});

describe('QuotePuzzleModel hint, review and 50/50', () => {
    it('reveals exactly one editable letter and allows the final hint to complete the answer and puzzle', () => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [] }],
        }));
        model.selectCell('a1', 0);
        model.inputLetter('К');
        model.inputLetter('О');
        const hint = model.revealSelectedCell();
        expect(hint.changedCells).toHaveLength(1);
        expect(hint.changedCells[0]).toMatchObject({ entered: 'Т', revealed: true, correct: true });
        expect(hint.completedAnswers).toEqual(['a1']);
        expect(hint.levelComplete).toBe(true);
        expect(model.getState().hintsUsed).toBe(1);
        expect(model.selectCell('a1', 2).errors).toContainEqual(expect.objectContaining({ code: 'CELL_REVEALED' }));
    });

    it('reviews all wrong positions, counts a duplicate review once, then accepts a clean review after changes', () => {
        const model = new QuotePuzzleModel(puzzle());
        model.selectCell('a1', 0);
        model.inputLetter('Б');
        model.selectCell('a1', 1);
        model.inputLetter('Д');
        const failedReview = model.review();
        expect(failedReview.reviewStatus).toBe('errors');
        expect(failedReview.errors.map(({ letterIndex }) => letterIndex)).toEqual([0, 1]);
        expect(model.getState().reviewsUsed).toBe(1);
        expect(model.review()).toMatchObject({ reviewStatus: 'errors', reviewDuplicate: true });
        expect(model.getState().reviewsUsed).toBe(1);

        model.selectCell('a1', 0);
        model.inputLetter('К');
        model.selectCell('a1', 1);
        model.inputLetter('О');
        const cleanReview = model.review();
        expect(cleanReview).toMatchObject({ reviewStatus: 'clean', reviewDuplicate: false, errors: [] });
        expect(model.getState().reviewsUsed).toBe(2);
    });

    it('charges a review after the field changes and reverts, including across serialize/restore', () => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'А', symbols: [1], locks: [] }],
        }));
        model.selectCell('a1', 0);
        model.inputLetter('В');
        expect(model.review()).toMatchObject({ reviewDuplicate: false });
        expect(model.getState().reviewsUsed).toBe(1);
        expect(model.review()).toMatchObject({ reviewDuplicate: true });
        expect(model.getState().reviewsUsed).toBe(1);

        model.selectCell('a1', 0);
        model.inputLetter('Б');
        model.selectCell('a1', 0);
        model.inputLetter('В');
        const restored = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'А', symbols: [1], locks: [] }],
        }));
        expect(restored.restore(model.serialize()).errors).toContainEqual(expect.objectContaining({ code: 'WRONG_LETTER' }));
        expect(restored.review()).toMatchObject({ reviewDuplicate: false });
        expect(restored.getState().reviewsUsed).toBe(2);
        expect(restored.review()).toMatchObject({ reviewDuplicate: true });
        expect(restored.getState().reviewsUsed).toBe(2);
    });

    it('exposes disabled letters only after 50/50 is applied and preserves them across restore', () => {
        const definition = puzzle();
        const model = new QuotePuzzleModel(definition);
        expect(model.getState().fiftyFiftyAppliedByAnswer.a1).toBe(false);
        expect(model.getFiftyFiftyDisabledLetters('a1')).toEqual([]);

        const applied = model.applyFiftyFifty('a1');
        const disabled = model.getFiftyFiftyDisabledLetters('a1');
        expect(applied.disabledLetters).toEqual(disabled);
        expect(disabled).toHaveLength(29);
        expect(disabled).not.toContain('К');
        expect(disabled).not.toContain('О');
        expect(disabled).not.toContain('Т');
        expect(model.getFiftyFiftyDisabledLetters('missing')).toEqual([]);

        expect(model.applyFiftyFifty('a1').errors).toContainEqual(expect.objectContaining({ code: 'FIFTY_FIFTY_ALREADY_APPLIED' }));
        expect(model.getFiftyFiftyDisabledLetters('a1')).toEqual(disabled);
        const restored = new QuotePuzzleModel(definition);
        expect(restored.restore(model.serialize()).errors).toEqual([]);
        expect(restored.getState().fiftyFiftyAppliedByAnswer.a1).toBe(true);
        expect(restored.getFiftyFiftyDisabledLetters('a1')).toEqual(disabled);
    });

    it('applies 50/50 once per answer without changing answer cells', () => {
        const model = new QuotePuzzleModel(puzzle());
        model.applyFiftyFifty('a1');
        expect(model.getState().entries.a1.map(({ entered }) => entered)).toEqual([null, null, null]);
        expect(model.applyFiftyFifty('a1').errors).toContainEqual(expect.objectContaining({ code: 'FIFTY_FIFTY_ALREADY_APPLIED' }));
    });
});

describe('QuotePuzzleModel locks and snapshots', () => {
    it.each([
        ['single', [true, false]],
        ['question', [true, false]],
        ['double', [false, true]],
        ['doubleQuestion', [false, true]],
    ])('unlocks %s only after the required correct neighbors and persists the unlock', (kind, [unlockAfterOne, unlockAfterBoth]) => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [{ letterIndex: 1, kind }] }],
        }));
        model.selectCell('a1', 0);
        model.inputLetter('К');
        expect(model.getState().entries.a1[1].locked).toBe(!unlockAfterOne);
        if (!unlockAfterOne) {
            model.selectCell('a1', 2);
            model.inputLetter('Т');
            expect(model.getState().entries.a1[1].locked).toBe(!unlockAfterBoth);
        }
        expect(model.selectCell('a1', 1).errors).toEqual([]);

        model.selectCell('a1', 0);
        model.inputLetter('Б');
        expect(model.getState().entries.a1[1].locked).toBe(false);
        const restored = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [{ letterIndex: 1, kind }] }],
        }));
        expect(restored.restore(model.serialize()).errors).toContainEqual(expect.objectContaining({ code: 'WRONG_LETTER' }));
        expect(restored.getState().entries.a1[1].locked).toBe(false);
    });

    it('round-trips selection, errors, counters, quote, locks and 50/50 without serializing hidden answers', () => {
        const definition = puzzle({
            answers: [
                { id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [{ letterIndex: 1, kind: 'single' }] },
                { id: 'a2', answer: 'ДОМ', symbols: [4, 2, 6], locks: [] },
            ],
        });
        const model = new QuotePuzzleModel(definition, { elapsedMs: 1200 });
        model.selectCell('a1', 0);
        model.inputLetter('Б');
        model.applyFiftyFifty('a2');
        model.revealCell('a1', 2);
        model.review();
        const snapshot = model.serialize();
        expect(JSON.stringify(snapshot)).not.toContain('expected');
        expect(JSON.stringify(snapshot)).not.toContain('КОТ');
        expect(() => JSON.stringify(snapshot)).not.toThrow();

        const restored = new QuotePuzzleModel(definition);
        expect(restored.restore(JSON.parse(JSON.stringify(snapshot))).errors).toContainEqual(expect.objectContaining({ code: 'WRONG_LETTER' }));
        expect(restored.getState()).toEqual(model.getState());
        expect(restored.serialize()).toEqual(snapshot);

        const detached = restored.getState();
        detached.entries.a1[0].entered = 'Я';
        detached.quoteCells[0].value = 'Я';
        expect(restored.getState()).toEqual(model.getState());
    });

    it('rejects incompatible snapshots without mutating model state', () => {
        const model = new QuotePuzzleModel(puzzle());
        const before = model.getState();
        const invalid = { ...model.serialize(), puzzleId: 'other' };
        expect(model.restore(invalid).errors).toContainEqual(expect.objectContaining({ code: 'SNAPSHOT_MISMATCH' }));
        const unknownSelection = { ...model.serialize(), selectedAnswerId: 'missing', selectedLetterIndex: null };
        expect(model.restore(unknownSelection).errors).toContainEqual(expect.objectContaining({ code: 'INVALID_SNAPSHOT' }));
        const invalidIndex = { ...model.serialize(), selectedAnswerId: 'a1', selectedLetterIndex: 99 };
        expect(model.restore(invalidIndex).errors).toContainEqual(expect.objectContaining({ code: 'INVALID_SNAPSHOT' }));
        expect(model.getState()).toEqual(before);
    });
});

describe('QuotePuzzleModel validation and import boundaries', () => {
    it('autoplays every valid content fixture to levelComplete', async () => {
        const files = (await readdir(validFixtureDirectory)).filter((name) => name.endsWith('.json'));
        for (const file of files) {
            const definition = await readJson(path.relative(root, path.join(validFixtureDirectory, file)));
            const model = new QuotePuzzleModel(definition);
            // Reference-proverbs includes a question lock. Fill every currently
            // editable cell, then revisit cells unlocked by correct neighbours.
            for (let pass = 0; pass < 20 && !model.getState().levelComplete; pass += 1) {
                for (const answer of definition.answers) {
                    for (let index = 0; index < answer.answer.length; index += 1) {
                        if (model.getState().entries[answer.id][index].locked) continue;
                        if (model.getState().entries[answer.id][index].correct) continue;
                        const selected = model.selectCell(answer.id, index);
                        expect(selected.errors.filter(({ code }) => code !== 'WRONG_LETTER')).toEqual([]);
                        model.inputLetter(normalizeAnswer(answer.answer)[index]);
                    }
                }
            }
            expect(model.getState().levelComplete, file).toBe(true);
        }
    });

    it('returns structured errors and leaves state unchanged for invalid operations', () => {
        const model = new QuotePuzzleModel(puzzle());
        const before = model.getState();
        expect(model.inputLetter('AB').errors).toContainEqual(expect.objectContaining({ code: 'INVALID_LETTER' }));
        expect(model.selectAnswer('missing').errors).toContainEqual(expect.objectContaining({ code: 'UNKNOWN_ANSWER' }));
        expect(model.selectCell('a1', 99).errors).toContainEqual(expect.objectContaining({ code: 'CELL_OUT_OF_RANGE' }));
        expect(model.getState()).toEqual(before);
    });

    it('returns the common result shape from every mutation operation', () => {
        const model = new QuotePuzzleModel(puzzle({
            answers: [{ id: 'a1', answer: 'А', symbols: [1], locks: [] }],
        }));
        const results = [
            model.selectAnswer('a1'),
            model.selectCell('a1', 0),
            model.inputLetter('Б'),
            model.backspace(),
            model.revealSelectedCell(),
            model.revealCell('a1', 0),
            model.review(),
            model.applyFiftyFifty('a1'),
            model.restore(model.serialize()),
        ];
        const required = ['changedCells', 'changedQuoteCells', 'completedAnswers', 'levelComplete', 'errors', 'lockedCells'];
        for (const result of results) {
            expect(result).toEqual(expect.objectContaining({
                changedCells: expect.any(Array),
                changedQuoteCells: expect.any(Array),
                completedAnswers: expect.any(Array),
                levelComplete: expect.any(Boolean),
                errors: expect.any(Array),
                lockedCells: expect.any(Array),
            }));
            expect(Object.keys(result)).toEqual(expect.arrayContaining(required));
        }
    });

    it('has no Phaser, DOM, storage, platform, repository, timer, or network imports', async () => {
        const source = await readFile(path.join(root, 'src/game/QuotePuzzleModel.js'), 'utf8');
        const imports = [...source.matchAll(/^\s*import\s+.*?from\s+['"]([^'"]+)['"]/gmu)].map((match) => match[1]);
        expect(imports).toEqual([]);
        expect(source).not.toMatch(/\b(?:window|document|localStorage|sessionStorage|setTimeout|setInterval|fetch|XMLHttpRequest)\b/u);
        expect(source).not.toMatch(/\b(?:phaser|repositories\/index|platform|analytics)\b/iu);
    });
});

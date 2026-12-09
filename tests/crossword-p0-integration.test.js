import { afterEach, describe, expect, it, vi } from 'vitest';
import content from '../src/data/crossword-content.json';
import { getOrderedPuzzles } from '../src/data/crossword-content.js';
import { loadRuntimePuzzle } from '../src/data/crossword-runtime-content.js';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import { normalizeAnswer, validateContent } from '../src/game/QuoteContentValidator.js';
import { createProgressionModel } from '../src/game/ProgressionModel.js';
import { HelpService } from '../src/game/HelpService.js';
import { CrosswordProgressRepository } from '../src/repositories/CrosswordProgressRepository.js';

const values = new Map();
const localStorageMock = {
    getItem: vi.fn((key) => values.get(key) ?? null),
    setItem: vi.fn((key, value) => values.set(key, String(value))),
    removeItem: vi.fn((key) => values.delete(key)),
};
const makeRepo = () => new CrosswordProgressRepository({ platform: 'web', storageEventTarget: null });

function solveWithAcceptedModel(model, puzzle) {
    for (let pass = 0; pass < puzzle.answers.length + 2 && !model.getState().levelComplete; pass += 1) {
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

afterEach(() => {
    values.clear();
    globalThis.localStorage = localStorageMock;
    vi.clearAllMocks();
});
globalThis.localStorage = localStorageMock;

describe('T-212 P0 integration against accepted content/model/repository', () => {
    it('validates and completes tutorial plus all 33 production puzzles through runtime loader, real model and durable progression', async () => {
        expect(validateContent(content).ok).toBe(true);
        const puzzles = getOrderedPuzzles();
        expect(puzzles).toHaveLength(33);
        expect(puzzles.reduce((total, puzzle) => total + puzzle.answers.length, 0)).toBe(208);
        expect(new Set(puzzles.map(({ mode }) => mode))).toEqual(new Set(['definition', 'synonym', 'antonym', 'compose']));
        let repo = makeRepo();
        expect(repo.getProfile().inventory).toEqual({ hints: 3, reviews: 1, fiftyFifty: 0 });

        const results = [];
        for (const puzzle of puzzles) {
            const progression = createProgressionModel(repo.getProfile());
            expect(progression.getPuzzle(puzzle.id)?.unlocked, `${puzzle.id} should be unlocked in order`).toBe(true);
            const loaded = await loadRuntimePuzzle({ puzzleId: puzzle.id, dev: false });
            expect(loaded).toMatchObject({ puzzle: { id: puzzle.id }, isDevFixture: false });

            const model = new QuotePuzzleModel(loaded.puzzle);
            const firstAnswer = puzzle.answers[0];
            const firstEditable = model.getState().entries[firstAnswer.id].findIndex(({ locked }) => !locked);
            model.selectCell(firstAnswer.id, firstEditable);
            model.inputLetter(normalizeAnswer(firstAnswer.answer[firstEditable]));
            const middleSnapshot = model.serialize();
            expect(repo.saveAttempt(puzzle.id, middleSnapshot, { topicId: puzzle.topicId })).toBe(true);

            // Simulate refresh: reload the real version-1 repository document and restore via the model.
            repo.dispose(); repo = makeRepo();
            const restored = new QuotePuzzleModel(loaded.puzzle);
            const restoreResult = restored.restore(repo.getAttempt(puzzle.id).snapshot);
            expect(restoreResult.errors.filter(({ code }) => code !== 'WRONG_LETTER')).toEqual([]);
            solveWithAcceptedModel(restored, puzzle);
            expect(restored.getState().levelComplete, puzzle.id).toBe(true);

            const reward = puzzle.reward?.coins ?? 0;
            const completion = repo.completePuzzle(puzzle.id, {
                mistakes: restored.getState().mistakes,
                timeMs: restored.getState().elapsedMs,
                reward,
                operationId: `t212:complete:${puzzle.id}`,
            });
            expect(completion).toMatchObject({ ok: true, reward });
            const duplicateCallback = repo.completePuzzle(puzzle.id, {
                mistakes: 0, timeMs: 0, reward, operationId: `t212:complete:${puzzle.id}`,
            });
            expect(duplicateCallback.duplicate).toBe(true);
            const replayCompletion = repo.completePuzzle(puzzle.id, {
                mistakes: 0, timeMs: 0, reward, operationId: `t212:replay:${puzzle.id}`,
            });
            expect(replayCompletion).toMatchObject({ ok: true, code: 'already-completed', reward: 0 });
            expect(repo.getProfile().completed[puzzle.id].rewardClaimed).toBe(true);
            expect(repo.getAttempt(puzzle.id)).toBeNull();
            results.push({ id: puzzle.id, mode: puzzle.mode, answers: puzzle.answers.length, reward, completion: completion.code });
        }
        expect(results).toHaveLength(33);
        expect(repo.getProfile().stats.levelsCompleted).toBe(33);
        expect(repo.getProfile().coins).toBe(320);
        expect(createProgressionModel(repo.getProfile()).current).toBeNull();
        // Tutorial replay must stay zero-reward after refresh/replay.
        expect(repo.completePuzzle('tutorial_ru', { reward: 999, operationId: 't212:tutorial-replay' })).toMatchObject({ reward: 0, code: 'already-completed' });
        repo.dispose();
    });

    it('persists hint/review/50-50 state and inventory idempotently without bypassing locks', () => {
        let repo = makeRepo();
        const puzzle = getOrderedPuzzles()[1];
        const model = new QuotePuzzleModel(puzzle);
        const answer = puzzle.answers[0];
        model.selectAnswer(answer.id);
        const service = new HelpService({ model, repository: repo, puzzleId: puzzle.id, metadata: { topicId: puzzle.topicId }, makeOperationId: (key) => `t212:${key}` });
        const lockedBefore = model.getState().entries[answer.id].filter(({ locked }) => locked).length;
        expect(lockedBefore).toBeGreaterThan(0);
        const hint = service.perform('hint');
        expect(hint.ok).toBe(true);
        expect(service.counters().hints).toBe(2);
        expect(model.getState().entries[answer.id].some(({ revealed }) => revealed)).toBe(true);
        expect(service.perform('review').ok).toBe(true);
        expect(service.counters().reviews).toBe(0);
        expect(repo.grantInventory({ operationId: 't212:grant-fifty', item: 'fiftyFifty', quantity: 1 }).ok).toBe(true);
        const fifty = service.perform('fiftyFifty');
        expect(fifty.ok).toBe(true);
        expect(model.getState().fiftyFiftyAppliedByAnswer[answer.id]).toBe(true);
        expect(service.counters().fiftyFifty).toBe(0);

        repo.dispose(); repo = makeRepo();
        const persisted = repo.getAttempt(puzzle.id).snapshot;
        const restored = new QuotePuzzleModel(puzzle);
        expect(restored.restore(persisted).errors.filter(({ code }) => code !== 'WRONG_LETTER')).toEqual([]);
        expect(restored.getState().fiftyFiftyAppliedByAnswer[answer.id]).toBe(true);
        expect(restored.getState().entries[answer.id].some(({ revealed }) => revealed)).toBe(true);
        expect(repo.getProfile().inventory).toEqual({ hints: 2, reviews: 0, fiftyFifty: 0 });
        expect(repo.grantInventory({ operationId: 't212:grant-fifty', item: 'fiftyFifty', quantity: 1 })).toMatchObject({ duplicate: true });
        repo.dispose();
    });

    it('keeps Home resume pointer and user strings out of persisted attempt snapshots', () => {
        const puzzle = getOrderedPuzzles()[1];
        let repo = makeRepo();
        repo.completePuzzle('tutorial_ru', { reward: 0, operationId: 't212:resume-seed' });
        const model = new QuotePuzzleModel(puzzle);
        model.selectAnswer(puzzle.answers[0].id);
        const index = model.getState().entries[puzzle.answers[0].id].findIndex(({ locked }) => !locked);
        model.selectCell(puzzle.answers[0].id, index);
        model.inputLetter(normalizeAnswer(puzzle.answers[0].answer[index]));
        repo.saveAttempt(puzzle.id, model.serialize(), { topicId: puzzle.topicId });
        const raw = values.get('web:cross:save:v1');
        expect(raw).not.toContain(puzzle.answers[0].answer);
        repo.dispose(); repo = makeRepo();
        const profile = repo.getProfile();
        expect(profile.currentPuzzleByTopic[puzzle.topicId]).toBe(puzzle.id);
        expect(createProgressionModel(profile).getPuzzle(puzzle.id).unlocked).toBe(true);
        expect(repo.getAttempt(puzzle.id)?.snapshot).toBeTruthy();
        repo.dispose();
    });
});

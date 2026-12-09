import { describe, expect, it } from 'vitest';
import { createProgressionModel } from '../src/game/ProgressionModel.js';
import { getOrderedPuzzles } from '../src/data/crossword-content.js';

const puzzles = getOrderedPuzzles();
const done = (...ids) => ({ completed: Object.fromEntries(ids.map((id) => [id, { rewardClaimed: true }])) });

describe('ProgressionModel', () => {
    it('unlocks only the ordered completed prefix; topic grouping does not affect availability', () => {
        const model = createProgressionModel(done(
            puzzles[0].id,
            puzzles[1].id,
            puzzles[4].id, // A later marker cannot skip an incomplete puzzle.
        ));
        expect(model.total).toBe(33);
        expect(model.solved).toBe(3);
        expect(model.puzzles.slice(0, 3).map(({ state }) => state)).toEqual(['completed', 'completed', 'current']);
        expect(model.puzzles[3].state).toBe('locked');
        expect(model.puzzles[4].state).toBe('completed');
        expect(model.current.id).toBe(puzzles[2].id);
        expect(model.getNextPuzzle(puzzles[2].id).id).toBe(puzzles[3].id);
        expect(model.topics.find(({ id }) => id === 'science').puzzles.length).toBeGreaterThan(1);
    });

    it('routes each first-time completion to the immediate next puzzle by stable order', () => {
        let profile = {};
        for (let index = 0; index < puzzles.length - 1; index += 1) {
            const current = createProgressionModel(profile);
            const next = current.getNextPuzzle(puzzles[index].id);
            expect(next?.id).toBe(puzzles[index + 1].id);
            profile = done(...puzzles.slice(0, index + 1).map(({ id }) => id));
        }
        expect(createProgressionModel(profile).current.id).toBe(puzzles.at(-1).id);
    });

    it('does not skip an already completed immediate successor when replaying an earlier puzzle', () => {
        const model = createProgressionModel(done(
            'tutorial_ru',
            'nature-definition-01',
            'history-definition-01',
            'science-definition-01',
        ));
        expect(model.getNextPuzzle('tutorial_ru').id).toBe('nature-definition-01');
        expect(model.getNextPuzzle('tutorial_ru').completed).toBe(true);
    });

    it('keeps tutorial available; replaying it still has its immediate next even when all puzzles are done', () => {
        const fresh = createProgressionModel({});
        expect(fresh.firstAvailable.id).toBe('tutorial_ru');
        expect(fresh.puzzles[0].unlocked).toBe(true);
        const completeProfile = done(...puzzles.map(({ id }) => id));
        const complete = createProgressionModel(completeProfile);
        expect(complete.solved).toBe(33);
        expect(complete.current).toBeNull();
        expect(complete.getNextPuzzle('tutorial_ru').id).toBe('nature-definition-01');
        expect(complete.getNextPuzzle(puzzles.at(-1).id)).toBeNull();
        expect(complete.getNextPuzzle('unknown')).toBeNull();
    });
});

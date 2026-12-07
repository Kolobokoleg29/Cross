import { describe, expect, it } from 'vitest';
import { createProgressionModel } from '../src/game/ProgressionModel.js';
import { getOrderedPuzzles } from '../src/data/crossword-content.js';

describe('ProgressionModel', () => {
    it('unlocks only the ordered completed prefix; topics do not control availability', () => {
        const puzzles = getOrderedPuzzles();
        const model = createProgressionModel({ completed: {
            [puzzles[0].id]: { rewardClaimed: true },
            [puzzles[1].id]: { rewardClaimed: true },
            // A later marker cannot skip an incomplete puzzle.
            [puzzles[4].id]: { rewardClaimed: true },
        } });
        expect(model.total).toBe(13);
        expect(model.solved).toBe(3);
        expect(model.puzzles.slice(0, 3).map(({ state }) => state)).toEqual(['completed', 'completed', 'current']);
        expect(model.puzzles[3].state).toBe('locked');
        expect(model.puzzles[4].state).toBe('completed');
        expect(model.current.id).toBe(puzzles[2].id);
        expect(model.getNextPuzzle(puzzles[2].id)).toBeNull();
        expect(model.topics.find(({ id }) => id === 'science').puzzles.length).toBeGreaterThan(1);
    });

    it('keeps tutorial available and distinguishes no next puzzle after full completion', () => {
        const puzzles = getOrderedPuzzles();
        const fresh = createProgressionModel({});
        expect(fresh.firstAvailable.id).toBe('tutorial_ru');
        expect(fresh.puzzles[0].unlocked).toBe(true);
        const done = createProgressionModel({ completed: Object.fromEntries(puzzles.map(({ id }) => [id, { rewardClaimed: true }])) });
        expect(done.solved).toBe(13);
        expect(done.current).toBeNull();
        expect(done.getNextPuzzle(puzzles.at(-1).id)).toBeNull();
    });
});

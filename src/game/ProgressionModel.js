import { getOrderedPuzzles } from '../data/crossword-content.js';

/** Pure view of ordered production progression. Repository completion markers are authoritative. */
export function createProgressionModel(profile = {}, puzzles = getOrderedPuzzles()) {
    const ordered = [...puzzles].filter((puzzle) => puzzle?.devOnly !== true).sort((a, b) => a.order - b.order);
    const completed = profile?.completed ?? {};
    const completedPrefix = [];
    for (const puzzle of ordered) {
        if (completed[puzzle.id]?.rewardClaimed === true) completedPrefix.push(puzzle.id);
        else break;
    }
    const prefix = new Set(completedPrefix);
    const states = ordered.map((puzzle, index) => {
        const isCompleted = completed[puzzle.id]?.rewardClaimed === true;
        const isTutorial = index === 0;
        const unlocked = isTutorial || index <= completedPrefix.length;
        return Object.freeze({
            ...puzzle,
            isTutorial,
            completed: isCompleted,
            unlocked,
            locked: !unlocked,
            current: unlocked && !isCompleted,
            state: isCompleted ? 'completed' : (unlocked ? 'current' : 'locked'),
        });
    });
    const current = states.find((puzzle) => puzzle.current) ?? null;
    const firstAvailable = states.find((puzzle) => puzzle.unlocked) ?? null;
    const topicMap = new Map();
    for (const puzzle of states) {
        if (!topicMap.has(puzzle.topicId)) topicMap.set(puzzle.topicId, { id: puzzle.topicId, title: puzzle.topicTitle, puzzles: [] });
        topicMap.get(puzzle.topicId).puzzles.push(puzzle);
    }
    const topics = [...topicMap.values()].map((topic) => Object.freeze({
        ...topic,
        puzzles: Object.freeze(topic.puzzles),
        completed: topic.puzzles.filter(({ completed: done }) => done).length,
        total: topic.puzzles.length,
    }));
    const getPuzzle = (id) => states.find(({ id: puzzleId }) => puzzleId === id) ?? null;
    const getNextPuzzle = (id) => {
        const index = states.findIndex(({ id: puzzleId }) => puzzleId === id);
        if (index < 0) return null;
        return states.slice(index + 1).find(({ unlocked, completed: done }) => unlocked && !done) ?? null;
    };
    return Object.freeze({
        topics: Object.freeze(topics),
        puzzles: Object.freeze(states),
        total: states.length,
        solved: states.filter(({ completed: done }) => done).length,
        completedPrefix: Object.freeze(completedPrefix),
        current,
        firstAvailable,
        next: current ? getNextPuzzle(current.id) : null,
        getPuzzle,
        getNextPuzzle,
    });
}

export const ProgressionModel = Object.freeze({ create: createProgressionModel });

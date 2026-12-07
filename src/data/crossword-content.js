import content from './crossword-content.json';
import { getContentStats as calculateContentStats } from '../game/QuoteContentValidator.js';

export { content };
export default content;

export function getPuzzleById(id, source = content) {
    return source.puzzles.find((puzzle) => puzzle.id === id && puzzle.devOnly !== true) ?? null;
}

export function getOrderedPuzzles(source = content) {
    return source.puzzles
        .filter((puzzle) => puzzle.devOnly !== true)
        .slice()
        .sort((a, b) => a.order - b.order);
}

export function getContentStats(source = content) {
    return calculateContentStats({
        ...source,
        puzzles: source.puzzles.filter((puzzle) => puzzle.devOnly !== true),
    });
}

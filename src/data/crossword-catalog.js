import catalog from './crossword-catalog.json';

// Lightweight boot metadata. Full answers/facts stay in crossword-content.js and
// are loaded only when a puzzle scene actually needs them.
export { catalog };
export default catalog;

export function getPuzzleSummaryById(id, source = catalog) {
    return source.puzzles.find((puzzle) => puzzle.id === id && puzzle.devOnly !== true) ?? null;
}

export function getOrderedPuzzles(source = catalog) {
    return source.puzzles
        .filter((puzzle) => puzzle.devOnly !== true)
        .slice()
        .sort((a, b) => a.order - b.order);
}

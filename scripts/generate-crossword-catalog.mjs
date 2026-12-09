import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentPath = path.join(root, 'src/data/crossword-content.json');
const outputPath = path.join(root, 'src/data/crossword-catalog.json');
const CATALOG_FIELDS = [
    'id', 'schemaVersion', 'topicId', 'topicTitle', 'mode', 'title', 'order', 'devOnly', 'reward', 'livesMode',
];

export function buildCrosswordCatalog(content) {
    return {
        schemaVersion: content.schemaVersion,
        puzzles: content.puzzles
            .filter((puzzle) => puzzle.devOnly !== true)
            .map((puzzle) => Object.fromEntries(CATALOG_FIELDS
                .filter((field) => Object.hasOwn(puzzle, field))
                .map((field) => [field, puzzle[field]]))),
    };
}

const content = JSON.parse(await fs.readFile(contentPath, 'utf8'));
const next = `${JSON.stringify(buildCrosswordCatalog(content), null, 2)}\n`;
let current = null;
try { current = await fs.readFile(outputPath, 'utf8'); } catch { /* first generation */ }
if (current !== next) {
    await fs.writeFile(outputPath, next);
    console.log(`crossword catalog updated: ${path.relative(root, outputPath)}`);
} else {
    console.log('crossword catalog is current');
}

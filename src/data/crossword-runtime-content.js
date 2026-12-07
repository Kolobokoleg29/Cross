import { getPuzzleById } from './crossword-content.js';
import { validatePuzzle } from '../game/QuoteContentValidator.js';

const CLUE_MODES = new Set(['definition', 'synonym', 'antonym', 'compose']);
const warnedValues = new Set();
const FALLBACK_ID = 'tutorial_ru';

function warnOnce(value, reason, { dev, warn }) {
    if (!dev) return;
    const key = `${reason}:${String(value)}`;
    if (warnedValues.has(key)) return;
    warnedValues.add(key);
    warn(`[Word Cross] ${reason} "${String(value)}" normalized to definition.`);
}

function normalizeMode(value, options) {
    if (value === 'standard') {
        warnOnce(value, 'Legacy clue mode', options);
        return 'definition';
    }
    if (CLUE_MODES.has(value)) return value;
    warnOnce(value ?? 'missing', 'Unknown clue mode', options);
    return 'definition';
}

/** Clone and normalize presentation mode fields without mutating loaded content. */
export function normalizePuzzleModes(source, { dev = import.meta.env.DEV, warn = console.warn } = {}) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
    const puzzle = JSON.parse(JSON.stringify(source));
    puzzle.mode = normalizeMode(puzzle.mode, { dev, warn });
    if (Array.isArray(puzzle.answers)) {
        puzzle.answers = puzzle.answers.map((answer) => ({
            ...answer,
            type: normalizeMode(answer?.type, { dev, warn }),
        }));
    }
    return puzzle;
}

function validateRuntimePuzzle(puzzle, { allowDevFixtures }) {
    return validatePuzzle(puzzle, { allowDevFixtures }).ok;
}

function getProductionPuzzle(puzzleId, options) {
    const source = getPuzzleById(puzzleId) ?? getPuzzleById(FALLBACK_ID);
    if (!source) throw new Error('The embedded tutorial_ru puzzle is unavailable.');
    const normalized = normalizePuzzleModes(source, options);
    if (!validateRuntimePuzzle(normalized, { allowDevFixtures: false })) {
        throw new Error(`The embedded production puzzle ${source.id} failed runtime validation.`);
    }
    return normalized;
}

function getProductionTutorial(options) { return getProductionPuzzle(FALLBACK_ID, options); }

/**
 * Resolve the embedded tutorial by default. The only fixture access path is an
 * explicit DEV query and a lazily loaded development-only fixture registry.
 */
export function loadRuntimePuzzle({ puzzleId = null, dev = import.meta.env.DEV, warn = console.warn } = {}) {
    const canLoadFixtures = dev === true && import.meta.env.DEV === true;
    const options = { dev: canLoadFixtures, warn };
    const requested = typeof puzzleId === 'string' && puzzleId.length > 0 ? puzzleId : null;
    if (requested && getPuzzleById(requested)) {
        return {
            puzzle: getProductionPuzzle(requested, options),
            isDevFixture: false,
            requestedPuzzleId: requested,
        };
    }
    if (canLoadFixtures && requested) {
        return import('./crossword-dev-fixtures.js').then(({ getDevPuzzleById }) => {
            const fixture = getDevPuzzleById(puzzleId);
            if (!fixture) {
                warn(`[Word Cross] Development puzzle "${puzzleId}" is unavailable; using tutorial_ru.`);
                return { puzzle: getProductionTutorial(options), isDevFixture: false, requestedPuzzleId: puzzleId };
            }
            const normalized = normalizePuzzleModes(fixture, options);
            if (normalized?.devOnly !== true || !validateRuntimePuzzle(normalized, { allowDevFixtures: true })) {
                warn(`[Word Cross] Development puzzle "${puzzleId}" failed validation; using tutorial_ru.`);
                return { puzzle: getProductionTutorial(options), isDevFixture: false, requestedPuzzleId: puzzleId };
            }
            return { puzzle: normalized, isDevFixture: true, requestedPuzzleId: puzzleId };
        }).catch((error) => {
            warn(`[Word Cross] Development puzzle load failed; using tutorial_ru (${error?.name ?? 'Error'}).`);
            return { puzzle: getProductionTutorial(options), isDevFixture: false, requestedPuzzleId: puzzleId };
        });
    }
    if (requested && canLoadFixtures) warn(`[Word Cross] Development puzzle "${requested}" is unavailable; using tutorial_ru.`);
    return { puzzle: getProductionTutorial({ ...options, dev: canLoadFixtures }), isDevFixture: false, requestedPuzzleId: canLoadFixtures ? requested : null };
}

export function clearModeNormalizationWarningsForTests() {
    warnedValues.clear();
}

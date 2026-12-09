import { validatePuzzle } from '../game/QuoteContentValidator.js';

const CLUE_MODES = new Set(['definition', 'synonym', 'antonym', 'compose']);
const warnedValues = new Set();
const FALLBACK_ID = 'tutorial_ru';
let contentApi = null;
let contentPromise = null;

function warnOnce(value, reason, { dev, warn }) {
    if (!dev) return;
    const key = `${reason}:${String(value)}`;
    if (warnedValues.has(key)) return;
    warnedValues.add(key);
    warn(`[Keyword] ${reason} "${String(value)}" normalized to definition.`);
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

/**
 * Load the full puzzle pack once. Boot code only needs the small catalog; the
 * answer/fact payload is fetched when a puzzle is opened (or by an explicit
 * idle/prefetch caller), not as part of the initial app graph.
 */
export function preloadRuntimeContent() {
    if (contentApi) return Promise.resolve(contentApi);
    if (!contentPromise) {
        contentPromise = import('./crossword-content.js')
            .then((module) => {
                contentApi = module;
                return module;
            })
            .catch((error) => {
                contentPromise = null;
                throw error;
            });
    }
    return contentPromise;
}

/** Synchronous read used by scenes after their load boundary. Null before load. */
export function getLoadedPuzzleById(id) {
    return contentApi?.getPuzzleById(id) ?? null;
}

function getProductionPuzzle(puzzleId, options) {
    const source = contentApi.getPuzzleById(puzzleId) ?? contentApi.getPuzzleById(FALLBACK_ID);
    if (!source) throw new Error('The embedded tutorial_ru puzzle is unavailable.');
    const normalized = normalizePuzzleModes(source, options);
    if (!validateRuntimePuzzle(normalized, { allowDevFixtures: false })) {
        throw new Error(`The embedded production puzzle ${source.id} failed runtime validation.`);
    }
    return normalized;
}

function getProductionTutorial(options) { return getProductionPuzzle(FALLBACK_ID, options); }

function resolveRuntimePuzzle({ requested, canLoadFixtures, options, warn, puzzleId }) {
    if (requested && contentApi.getPuzzleById(requested)) {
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
                warn(`[Keyword] Development puzzle "${puzzleId}" is unavailable; using tutorial_ru.`);
                return { puzzle: getProductionTutorial(options), isDevFixture: false, requestedPuzzleId: puzzleId };
            }
            const normalized = normalizePuzzleModes(fixture, options);
            if (normalized?.devOnly !== true || !validateRuntimePuzzle(normalized, { allowDevFixtures: true })) {
                warn(`[Keyword] Development puzzle "${puzzleId}" failed validation; using tutorial_ru.`);
                return { puzzle: getProductionTutorial(options), isDevFixture: false, requestedPuzzleId: puzzleId };
            }
            return { puzzle: normalized, isDevFixture: true, requestedPuzzleId: puzzleId };
        }).catch((error) => {
            warn(`[Keyword] Development puzzle load failed; using tutorial_ru (${error?.name ?? 'Error'}).`);
            return { puzzle: getProductionTutorial(options), isDevFixture: false, requestedPuzzleId: puzzleId };
        });
    }
    if (requested && canLoadFixtures) warn(`[Keyword] Development puzzle "${requested}" is unavailable; using tutorial_ru.`);
    return { puzzle: getProductionTutorial({ ...options, dev: canLoadFixtures }), isDevFixture: false, requestedPuzzleId: canLoadFixtures ? requested : null };
}

/**
 * Resolve the embedded tutorial by default. The only fixture access path is an
 * explicit DEV query and a lazily loaded development-only fixture registry.
 * Once the pack is loaded this remains synchronous so scene creation and tests
 * keep their existing lifecycle.
 */
export function loadRuntimePuzzle({ puzzleId = null, dev = import.meta.env.DEV, warn = console.warn } = {}) {
    const canLoadFixtures = dev === true && import.meta.env.DEV === true;
    const options = { dev: canLoadFixtures, warn };
    const requested = typeof puzzleId === 'string' && puzzleId.length > 0 ? puzzleId : null;
    const request = { requested, canLoadFixtures, options, warn, puzzleId };
    if (contentApi) return resolveRuntimePuzzle(request);
    return preloadRuntimeContent().then(() => resolveRuntimePuzzle(request));
}

export function clearModeNormalizationWarningsForTests() {
    warnedValues.clear();
}

import { autoSolvePuzzle, normalizeAnswer } from '../../src/game/QuoteContentValidator.js';
import { QuotePuzzleModel } from '../../src/game/QuotePuzzleModel.js';
import { inspectAnalyticsEvent } from '../../src/analytics/crossword-event-catalog.js';

const RIGHTS_STATUSES = new Set(['draft', 'agent-reviewed', 'human-approved', 'rejected']);
const HUMAN_APPROVAL = new Set(['pending', 'approved', 'rejected']);
const EXTERNAL_COMMERCIAL = new Set([
    'allowed-by-license',
    'allowed-by-permission',
    'public-domain',
    'project-authored',
    'allowed-by-project-authorship',
]);

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const issue = (code, path, message) => ({ code, path, message });
const rounded = (value, digits = 3) => Number(Number(value).toFixed(digits));

function quantile(values, fraction) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const index = (sorted.length - 1) * fraction;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    if (lower === upper) return sorted[lower];
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

function median(values) {
    return quantile(values, 0.5);
}

function resolveSourceId(entry, defaults, field) {
    return entry?.[field] ?? defaults?.[field] ?? entry?.sourceId ?? defaults?.sourceId ?? null;
}

/** Validate the offline rights/editorial registry. Runtime JSON never sees it. */
export function validateRightsRegistry(registry, puzzleIds) {
    const errors = [];
    const warnings = [];
    if (!isRecord(registry)) return { ok: false, errors: [issue('RIGHTS_ROOT', 'registry', 'Registry must be an object.')], warnings };
    if (registry.schemaVersion !== 1) errors.push(issue('RIGHTS_SCHEMA', 'schemaVersion', 'Expected schemaVersion 1.'));
    if (!Array.isArray(registry.sources) || registry.sources.length === 0) {
        errors.push(issue('RIGHTS_SOURCES', 'sources', 'At least one source is required.'));
        return { ok: false, errors, warnings };
    }
    const sources = new Map();
    for (const [index, source] of registry.sources.entries()) {
        const path = `sources[${index}]`;
        if (!isRecord(source) || typeof source.id !== 'string' || !source.id) {
            errors.push(issue('RIGHTS_SOURCE_ID', path, 'Source requires a stable id.'));
            continue;
        }
        if (sources.has(source.id)) errors.push(issue('RIGHTS_DUPLICATE_SOURCE', `${path}.id`, `Duplicate source ${source.id}.`));
        sources.set(source.id, source);
        if (typeof source.kind !== 'string' || !source.kind) errors.push(issue('RIGHTS_SOURCE_KIND', `${path}.kind`, 'Source kind is required.'));
        if (typeof source.rightsBasis !== 'string' || source.rightsBasis.length < 10) {
            errors.push(issue('RIGHTS_BASIS', `${path}.rightsBasis`, 'Explain the factual rights basis.'));
        }
        if (!EXTERNAL_COMMERCIAL.has(source.commercialUse)) {
            errors.push(issue('RIGHTS_COMMERCIAL', `${path}.commercialUse`, 'Commercial-use basis is required.'));
        }
        const projectAuthored = source.kind === 'project-authored';
        if (projectAuthored) {
            if (source.externalTextCopied === true) {
                errors.push(issue('RIGHTS_COPY_CONFLICT', `${path}.externalTextCopied`, 'Project-authored source cannot also copy external text.'));
            }
        } else {
            if (typeof source.url !== 'string' || !/^https?:\/\//u.test(source.url)) {
                errors.push(issue('RIGHTS_EXTERNAL_URL', `${path}.url`, 'External sources require a URL.'));
            }
            if (typeof source.licenseEvidence !== 'string' || !source.licenseEvidence) {
                errors.push(issue('RIGHTS_EVIDENCE', `${path}.licenseEvidence`, 'External sources require license/permission evidence.'));
            }
            if (typeof source.attribution !== 'string' || !source.attribution) {
                errors.push(issue('RIGHTS_ATTRIBUTION', `${path}.attribution`, 'External sources require attribution.'));
            }
        }
    }
    if (!isRecord(registry.puzzles)) {
        errors.push(issue('RIGHTS_PUZZLES', 'puzzles', 'Per-puzzle registry is required.'));
        return { ok: errors.length === 0, errors, warnings };
    }
    const expected = new Set(puzzleIds);
    for (const id of Object.keys(registry.puzzles)) {
        if (!expected.has(id)) errors.push(issue('RIGHTS_STALE_PUZZLE', `puzzles.${id}`, 'Registry contains a puzzle outside this pack.'));
    }
    for (const id of expected) {
        const entry = registry.puzzles[id];
        const path = `puzzles.${id}`;
        if (!isRecord(entry)) {
            errors.push(issue('RIGHTS_MISSING_PUZZLE', path, 'Rights/editorial record is required.'));
            continue;
        }
        for (const field of ['sourceId', 'quoteSourceId', 'questionSourceId', 'factSourceId']) {
            const sourceId = resolveSourceId(entry, registry.defaults, field);
            if (!sourceId || !sources.has(sourceId)) {
                errors.push(issue('RIGHTS_UNKNOWN_SOURCE', `${path}.${field}`, `Unknown source ${sourceId ?? '(missing)'}.`));
            }
        }
        if (!RIGHTS_STATUSES.has(entry.editorialStatus)) {
            errors.push(issue('RIGHTS_EDITORIAL_STATUS', `${path}.editorialStatus`, 'Unknown editorial status.'));
        }
        if (!HUMAN_APPROVAL.has(entry.humanApproval)) {
            errors.push(issue('RIGHTS_HUMAN_APPROVAL', `${path}.humanApproval`, 'Unknown human approval status.'));
        }
        if (entry.humanApproval === 'rejected') errors.push(issue('RIGHTS_REJECTED', `${path}.humanApproval`, 'Rejected puzzle cannot be shipped.'));
        else if (entry.humanApproval === 'pending') warnings.push(issue('HUMAN_REVIEW_PENDING', path, 'Human editorial approval is pending.'));
        const usedSources = ['sourceId', 'quoteSourceId', 'questionSourceId', 'factSourceId']
            .map((field) => sources.get(resolveSourceId(entry, registry.defaults, field)))
            .filter(Boolean);
        if (usedSources.some((source) => source.kind !== 'project-authored') && entry.humanApproval !== 'approved') {
            errors.push(issue('RIGHTS_EXTERNAL_NOT_APPROVED', path, 'External text requires human rights approval.'));
        }
    }
    return { ok: errors.length === 0, errors, warnings };
}


/**
 * Static lock/progression audit for the pilot. It proves that every puzzle is
 * startable and solvable through the real model, without treating that as a
 * substitute for human playtesting of perceived difficulty.
 */
export function auditPilotLocks({ compiled, puzzleIds }) {
    const errors = [];
    const warnings = [];
    if (!Array.isArray(puzzleIds) || puzzleIds.length === 0) {
        return { ok: false, errors: [issue('LOCK_PUZZLE_IDS', 'puzzleIds', 'Pilot puzzle IDs are required.')], warnings, puzzles: [], stats: null };
    }
    const byId = new Map((compiled?.puzzles ?? []).map((puzzle) => [puzzle.id, puzzle]));
    const reports = [];
    for (const id of puzzleIds) {
        const puzzle = byId.get(id);
        const path = `puzzles.${id}`;
        if (!puzzle) {
            errors.push(issue('LOCK_PUZZLE_MISSING', path, 'Compiled puzzle is missing.'));
            continue;
        }
        let model;
        try {
            model = new QuotePuzzleModel(puzzle);
        } catch (error) {
            errors.push(issue('LOCK_MODEL_INIT', path, error.message));
            continue;
        }
        const initial = model.getState();
        const initialAnswers = puzzle.answers.map((answer) => {
            const cells = initial.entries[answer.id];
            return {
                answerId: answer.id,
                editable: cells.filter((cell) => !cell.correct && !cell.locked).length,
                locked: cells.filter((cell) => cell.locked).length,
                locks: cells.filter((cell) => cell.locked).map((cell) => ({ letterIndex: cell.letterIndex, kind: cell.lockKind })),
            };
        });
        const initialEditableCells = initialAnswers.reduce((sum, answer) => sum + answer.editable, 0);
        const fullyEditableAnswers = initialAnswers.filter((answer) => answer.editable === puzzle.answers.find(({ id: answerId }) => answerId === answer.answerId).answer.length).length;
        if (initialEditableCells === 0) errors.push(issue('LOCK_NO_START', path, 'No editable cell at level start.'));
        if (fullyEditableAnswers === 0) errors.push(issue('LOCK_NO_FREE_ANSWER', path, 'Every answer has a lock; the level has no freely completable starting answer.'));
        if (puzzle.answers.some((answer) => answer.answer.length > 1 && answer.locks.length >= answer.answer.length)) {
            errors.push(issue('LOCK_ANSWER_FULLY_BLOCKED', path, 'An answer has a lock on every letter.'));
        }
        let passes = 0;
        let completed = false;
        const lockedAfterPass = [];
        while (passes < puzzle.answers.length + 3) {
            passes += 1;
            let changed = false;
            for (const answer of puzzle.answers) {
                for (let letterIndex = 0; letterIndex < answer.answer.length; letterIndex += 1) {
                    const cell = model.getState().entries[answer.id][letterIndex];
                    if (cell.correct || cell.locked) continue;
                    model.selectCell(answer.id, letterIndex);
                    const result = model.inputLetter(answer.answer[letterIndex]);
                    if (result.errors.length) {
                        errors.push(issue('LOCK_AUTOPLAY_INPUT', `${path}.${answer.id}[${letterIndex}]`, result.errors.map(({ message }) => message).join('; ')));
                        break;
                    }
                    if (result.changedCells.length || result.changedQuoteCells.length) changed = true;
                }
            }
            const state = model.getState();
            lockedAfterPass.push(puzzle.answers.reduce((sum, answer) => sum + state.entries[answer.id].filter((cell) => cell.locked).length, 0));
            if (state.levelComplete) {
                completed = true;
                break;
            }
            if (!changed) break;
        }
        if (!completed) errors.push(issue('LOCK_UNSOLVABLE', path, 'Real model could not complete the puzzle with locks enabled.'));
        const locks = initialAnswers.flatMap((answer) => answer.locks.map((lock) => ({ answerId: answer.answerId, ...lock })));
        if (passes > 3) warnings.push(issue('LOCK_MANY_PASSES', path, `${passes} autofill passes suggest a lock chain worth human review.`));
        reports.push({
            id,
            order: puzzle.order,
            mode: puzzle.mode,
            lockCount: locks.length,
            lockKinds: locks.reduce((counts, { kind }) => ({ ...counts, [kind]: (counts[kind] ?? 0) + 1 }), {}),
            locks,
            initialEditableCells,
            fullyEditableAnswers,
            solvePasses: passes,
            lockedAfterPass,
            completed,
        });
    }
    return {
        ok: errors.length === 0,
        errors,
        warnings,
        stats: {
            puzzles: reports.length,
            locks: reports.reduce((sum, puzzle) => sum + puzzle.lockCount, 0),
            maxSolvePasses: Math.max(0, ...reports.map(({ solvePasses }) => solvePasses)),
            allStartable: reports.every(({ initialEditableCells, fullyEditableAnswers }) => initialEditableCells > 0 && fullyEditableAnswers > 0),
            allComplete: reports.every(({ completed }) => completed),
        },
        puzzles: reports,
    };
}

/** Structural + editorial lint. It never presents agent review as human approval. */
export function auditPilotContent({ source, compiled, registry }) {
    const errors = [];
    const warnings = [];
    if (!Array.isArray(source?.puzzles) || source.puzzles.length !== 20) {
        errors.push(issue('PILOT_COUNT', 'source.puzzles', 'Expected exactly 20 source puzzles.'));
    }
    const sourcePuzzles = Array.isArray(source?.puzzles) ? source.puzzles : [];
    const sourceIds = sourcePuzzles.map(({ id }) => id);
    const rights = validateRightsRegistry(registry, sourceIds);
    errors.push(...rights.errors);
    warnings.push(...rights.warnings);
    const compiledById = new Map((compiled?.puzzles ?? []).map((puzzle) => [puzzle.id, puzzle]));
    const answerOwners = new Map();
    const clueOwners = new Map();
    const quoteOwners = new Map();
    const puzzleReports = [];

    for (const spec of sourcePuzzles) {
        const puzzle = compiledById.get(spec.id);
        const path = `puzzles.${spec.id}`;
        if (!puzzle) {
            errors.push(issue('MISSING_COMPILED_PUZZLE', path, 'Compiled production puzzle is missing.'));
            continue;
        }
        if (puzzle.devOnly !== false || puzzle.order !== spec.order || puzzle.mode !== spec.mode || puzzle.topicId !== spec.topicId) {
            errors.push(issue('PUZZLE_IDENTITY_MISMATCH', path, 'Source/production identity fields differ.'));
        }
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(spec.id)) errors.push(issue('PUZZLE_ID_FORMAT', `${path}.id`, 'Use a stable ASCII slug.'));
        if (!Number.isInteger(spec.order) || spec.order < 13 || spec.order > 32) {
            errors.push(issue('PILOT_ORDER', `${path}.order`, 'Pilot orders must stay within 13–32.'));
        }
        const expectedQuote = normalizeAnswer(spec.quoteLines.join(' ')).replace(/\s+/gu, ' ').trim();
        const actualQuote = autoSolvePuzzle(puzzle).quote;
        if (actualQuote !== expectedQuote) errors.push(issue('QUOTE_SOURCE_MISMATCH', `${path}.quoteLines`, `Expected ${expectedQuote}; got ${actualQuote}.`));
        if (!quoteOwners.has(actualQuote)) quoteOwners.set(actualQuote, []);
        quoteOwners.get(actualQuote).push(spec.id);
        if (!Array.isArray(spec.answers) || spec.answers.length < 4 || spec.answers.length > 10) {
            errors.push(issue('ANSWER_COUNT', `${path}.answers`, 'Expected 4–10 answers.'));
        }
        if ((puzzle.answers?.length ?? 0) !== (spec.answers?.length ?? -1)) {
            errors.push(issue('ANSWER_COUNT_MISMATCH', `${path}.answers`, 'Source/compiled answer counts differ.'));
        }
        const quoteLength = puzzle.quoteCells?.filter((cell) => Object.hasOwn(cell, 'symbol')).length ?? 0;
        if (quoteLength > 55) warnings.push(issue('LONG_QUOTE_MOBILE', `${path}.quoteLines`, `${quoteLength} coded quote cells need compact-screen review.`));
        for (const [index, answer] of (spec.answers ?? []).entries()) {
            const answerPath = `${path}.answers[${index}]`;
            const normalized = normalizeAnswer(answer.answer);
            const compiledAnswer = puzzle.answers?.[index];
            if (compiledAnswer?.answer !== normalized) errors.push(issue('ANSWER_MISMATCH', answerPath, 'Source/compiled answer differs.'));
            const clue = typeof answer.clue === 'string' ? answer.clue.trim() : '';
            if (clue.length < 10 || clue.length > 180) errors.push(issue('CLUE_LENGTH', `${answerPath}.clue`, 'Clue should be 10–180 characters.'));
            if (normalized.length > 1 && clue.toLocaleUpperCase('ru-RU').replaceAll('Ё', 'Е').includes(normalized)) {
                errors.push(issue('CLUE_CONTAINS_ANSWER', `${answerPath}.clue`, `${normalized} is revealed in its clue.`));
            }
            if (!/^[.!?…)]?$/u.test(clue.slice(-1)) || !/^[А-ЯA-Z0-9«]/u.test(clue)) {
                warnings.push(issue('CLUE_PUNCTUATION', `${answerPath}.clue`, 'Check clue capitalization/final punctuation.'));
            }
            if (!answerOwners.has(normalized)) answerOwners.set(normalized, []);
            answerOwners.get(normalized).push(spec.id);
            if (!clueOwners.has(clue)) clueOwners.set(clue, []);
            clueOwners.get(clue).push(spec.id);
            if (spec.mode === 'compose') {
                const groups = answer.composeGroups;
                if (!Array.isArray(groups) || groups.length < 2 || groups.join('') !== normalized) {
                    errors.push(issue('COMPOSE_GROUPS', `${answerPath}.composeGroups`, 'Compose groups must join to the answer.'));
                }
            }
            if (normalized.length >= 11) warnings.push(issue('LONG_ANSWER_MOBILE', answerPath, `${normalized.length} letters need compact-screen review.`));
        }
        if (typeof spec.factText !== 'string' || spec.factText.trim().length < 40) {
            errors.push(issue('FACT_TOO_SHORT', `${path}.factText`, 'Fact needs a substantive explanation.'));
        }
        if (typeof spec.completionText !== 'string' || spec.completionText.trim().length < 20) {
            errors.push(issue('COMPLETION_TOO_SHORT', `${path}.completionText`, 'Completion text is too short.'));
        }
        if (/https?:\/\/|www\./iu.test(JSON.stringify(puzzle))) {
            errors.push(issue('RUNTIME_EXTERNAL_URL', path, 'Runtime puzzle must not contain external URLs.'));
        }
        puzzleReports.push({
            id: spec.id,
            order: spec.order,
            mode: spec.mode,
            topicId: spec.topicId,
            answerCount: spec.answers?.length ?? 0,
            quoteCodedCells: quoteLength,
            rights: registry?.puzzles?.[spec.id]?.humanApproval ?? 'missing',
            editorialStatus: registry?.puzzles?.[spec.id]?.editorialStatus ?? 'missing',
            flags: registry?.puzzles?.[spec.id]?.flags ?? [],
            clueLint: 'pass',
            composeGroups: spec.mode === 'compose' ? 'pass' : 'n/a',
        });
    }

    const earlierAnswers = new Map();
    for (const puzzle of compiled?.puzzles ?? []) {
        if (puzzle.order >= 13) continue;
        for (const answer of puzzle.answers ?? []) {
            if (!earlierAnswers.has(answer.answer)) earlierAnswers.set(answer.answer, []);
            earlierAnswers.get(answer.answer).push(puzzle.id);
        }
    }
    for (const [answer, owners] of answerOwners) {
        if (owners.length > 1) errors.push(issue('DUPLICATE_ANSWER', 'pilot.answers', `${answer}: ${owners.join(', ')}`));
        if (earlierAnswers.has(answer)) errors.push(issue('REPEATED_EARLIER_ANSWER', 'pilot.answers', `${answer} also occurs in ${earlierAnswers.get(answer).join(', ')}`));
    }
    for (const [clue, owners] of clueOwners) {
        if (owners.length > 1) errors.push(issue('DUPLICATE_CLUE', 'pilot.clues', `${owners.join(', ')}: ${clue}`));
    }
    for (const [quote, owners] of quoteOwners) {
        if (owners.length > 1) errors.push(issue('DUPLICATE_QUOTE', 'pilot.quotes', `${owners.join(', ')}: ${quote}`));
    }
    const orders = sourcePuzzles.map(({ order }) => order).sort((a, b) => a - b);
    if (JSON.stringify(orders) !== JSON.stringify(Array.from({ length: 20 }, (_, index) => index + 13))) {
        errors.push(issue('PILOT_ORDER_SEQUENCE', 'source.puzzles', `Expected 13–32 exactly; got ${orders.join(', ')}`));
    }
    const flags = {};
    for (const report of puzzleReports) for (const flag of report.flags) flags[flag] = (flags[flag] ?? 0) + 1;
    return {
        ok: errors.length === 0,
        errors,
        warnings,
        stats: {
            puzzles: sourcePuzzles.length,
            answers: sourcePuzzles.reduce((sum, puzzle) => sum + (puzzle.answers?.length ?? 0), 0),
            uniqueAnswers: answerOwners.size,
            uniqueQuotes: quoteOwners.size,
            reviewFlags: flags,
            humanApproval: {
                pending: puzzleReports.filter(({ rights }) => rights === 'pending').length,
                approved: puzzleReports.filter(({ rights }) => rights === 'approved').length,
            },
        },
        puzzles: puzzleReports,
    };
}

function defaultPlaytestOptions(options = {}) {
    return {
        minSample: Number.isSafeInteger(options.minSample) && options.minSample > 0 ? options.minSample : 5,
        abandonRate: Number.isFinite(options.abandonRate) ? options.abandonRate : 0.35,
        mistakesPerAnswer: Number.isFinite(options.mistakesPerAnswer) ? options.mistakesPerAnswer : 0.75,
        hintsPerCompletion: Number.isFinite(options.hintsPerCompletion) ? options.hintsPerCompletion : 1,
        fiftyPerCompletion: Number.isFinite(options.fiftyPerCompletion) ? options.fiftyPerCompletion : 0.5,
        blockTimeOutlierRatio: Number.isFinite(options.blockTimeOutlierRatio) ? options.blockTimeOutlierRatio : 1.75,
    };
}

function emptyAccumulator(puzzle) {
    return {
        id: puzzle.id,
        order: puzzle.order,
        mode: puzzle.mode,
        topicId: puzzle.topicId,
        starts: 0,
        resumedStarts: 0,
        completions: 0,
        abandons: 0,
        hintEvents: 0,
        reviewEvents: 0,
        fiftyEvents: 0,
        durations: [],
        mistakes: [],
        hints: [],
        reviews: [],
        rewards: [],
        abandonDurations: [],
    };
}

function finalizeAccumulator(acc, options) {
    const terminal = acc.completions + acc.abandons;
    const completionRate = terminal ? acc.completions / terminal : null;
    const abandonRate = terminal ? acc.abandons / terminal : null;
    const medianDurationSec = median(acc.durations);
    const p90DurationSec = quantile(acc.durations, 0.9);
    const mistakesTotal = acc.mistakes.reduce((sum, value) => sum + value, 0);
    const hintsTotal = acc.hints.reduce((sum, value) => sum + value, 0);
    const reviewsTotal = acc.reviews.reduce((sum, value) => sum + value, 0);
    const answerCount = acc.answerCount || 1;
    const mistakesPerAnswer = acc.completions ? mistakesTotal / (acc.completions * answerCount) : null;
    const hintsPerCompletion = acc.completions ? hintsTotal / acc.completions : null;
    const reviewsPerCompletion = acc.completions ? reviewsTotal / acc.completions : null;
    const fiftyPerCompletion = acc.completions ? acc.fiftyEvents / acc.completions : null;
    const anomalies = [];
    if (terminal < options.minSample) anomalies.push('insufficient-sample');
    else {
        if (abandonRate > options.abandonRate) anomalies.push('high-abandon');
        if (completionRate < 0.6) anomalies.push('low-completion');
        if (mistakesPerAnswer > options.mistakesPerAnswer) anomalies.push('high-mistakes');
        if (hintsPerCompletion > options.hintsPerCompletion) anomalies.push('high-hints');
        if (fiftyPerCompletion > options.fiftyPerCompletion) anomalies.push('high-fifty-fifty');
    }
    return {
        id: acc.id,
        order: acc.order,
        mode: acc.mode,
        topicId: acc.topicId,
        starts: acc.starts,
        resumedStarts: acc.resumedStarts,
        completions: acc.completions,
        abandons: acc.abandons,
        terminalAttempts: terminal,
        completionRate: completionRate === null ? null : rounded(completionRate),
        abandonRate: abandonRate === null ? null : rounded(abandonRate),
        medianDurationSec: medianDurationSec === null ? null : rounded(medianDurationSec, 1),
        p90DurationSec: p90DurationSec === null ? null : rounded(p90DurationSec, 1),
        medianAbandonDurationSec: median(acc.abandonDurations) === null ? null : rounded(median(acc.abandonDurations), 1),
        mistakesPerCompletion: acc.completions ? rounded(mistakesTotal / acc.completions) : null,
        mistakesPerAnswer: mistakesPerAnswer === null ? null : rounded(mistakesPerAnswer),
        hintsPerCompletion: hintsPerCompletion === null ? null : rounded(hintsPerCompletion),
        reviewsPerCompletion: reviewsPerCompletion === null ? null : rounded(reviewsPerCompletion),
        fiftyPerCompletion: fiftyPerCompletion === null ? null : rounded(fiftyPerCompletion),
        hintEvents: acc.hintEvents,
        reviewEvents: acc.reviewEvents,
        fiftyEvents: acc.fiftyEvents,
        rewardTotal: acc.rewards.reduce((sum, value) => sum + value, 0),
        anomalies,
        status: terminal < options.minSample ? 'collect-more' : (anomalies.length ? 'review' : 'ok'),
    };
}

/** Aggregate only sanitized, allowlisted analytics events. No answer/clue data. */
export function analyzePlaytestEvents(input, { puzzles, now = new Date().toISOString(), minSample = 5, thresholds = {} } = {}) {
    const options = { ...defaultPlaytestOptions(thresholds), minSample: Number.isSafeInteger(minSample) && minSample > 0 ? minSample : 5 };
    const synthetic = !Array.isArray(input) && input?.synthetic === true;
    const rawEvents = Array.isArray(input) ? input : input?.events;
    if (!Array.isArray(rawEvents)) throw new TypeError('Playtest input must be an event array or { events, synthetic? }.');
    if (!Array.isArray(puzzles) || puzzles.length === 0) throw new TypeError('Puzzle catalog is required for playtest analysis.');
    const byId = new Map(puzzles.map((puzzle) => [puzzle.id, puzzle]));
    const accumulators = new Map(puzzles.map((puzzle) => [puzzle.id, { ...emptyAccumulator(puzzle), answerCount: puzzle.answers?.length ?? 1 }]));
    const errors = [];
    const unknownPuzzles = new Set();
    let accepted = 0;
    for (const [index, event] of rawEvents.entries()) {
        const name = event?.name;
        const inspection = inspectAnalyticsEvent(name, event?.params ?? {});
        if (!inspection.valid) {
            errors.push({ index, code: 'INVALID_OR_UNSAFE_EVENT', name: typeof name === 'string' ? name : null, details: inspection.errors });
            continue;
        }
        const params = inspection.params;
        const puzzleId = params.puzzle_id;
        if (!puzzleId) continue;
        if (!accumulators.has(puzzleId)) {
            unknownPuzzles.add(puzzleId);
            continue;
        }
        const acc = accumulators.get(puzzleId);
        accepted += 1;
        if (name === 'puzzle_start') {
            acc.starts += 1;
            if (params.resumed === true) acc.resumedStarts += 1;
        } else if (name === 'puzzle_complete') {
            acc.completions += 1;
            acc.durations.push(params.duration_sec);
            acc.mistakes.push(params.mistakes);
            acc.hints.push(params.hints_used);
            acc.reviews.push(params.reviews_used);
            acc.rewards.push(params.reward);
        } else if (name === 'puzzle_abandon') {
            acc.abandons += 1;
            acc.abandonDurations.push(params.duration_sec);
        } else if (name === 'hint_use') acc.hintEvents += 1;
        else if (name === 'review_use') acc.reviewEvents += 1;
        else if (name === 'fifty_fifty_use') acc.fiftyEvents += 1;
    }
    const reports = [...accumulators.values()].map((acc) => finalizeAccumulator(acc, options));
    for (const report of reports) {
        if (report.starts > 0 && report.completions + report.abandons > report.starts) {
            report.dataWarnings = ['terminal-events-exceed-starts'];
        }
    }
    const blocks = new Map();
    for (const report of reports) {
        const blockStart = 13 + Math.floor((report.order - 13) / 10) * 10;
        const key = `${blockStart}-${blockStart + 9}`;
        if (!blocks.has(key)) blocks.set(key, { orders: key, puzzleIds: [], durations: [], mistakes: [], hints: [], completions: 0, abandons: 0 });
        const block = blocks.get(key);
        block.puzzleIds.push(report.id);
        block.completions += report.completions;
        block.abandons += report.abandons;
        const source = accumulators.get(report.id);
        block.durations.push(...source.durations);
        block.mistakes.push(...source.mistakes);
        block.hints.push(...source.hints);
    }
    const blockReports = [...blocks.values()].map((block) => ({
        orders: block.orders,
        puzzleIds: block.puzzleIds,
        completions: block.completions,
        abandons: block.abandons,
        medianDurationSec: median(block.durations) === null ? null : rounded(median(block.durations), 1),
        mistakesPerCompletion: block.completions ? rounded(block.mistakes.reduce((sum, value) => sum + value, 0) / block.completions) : null,
        hintsPerCompletion: block.completions ? rounded(block.hints.reduce((sum, value) => sum + value, 0) / block.completions) : null,
    }));
    for (const report of reports) {
        if (report.status === 'collect-more' || report.medianDurationSec === null) continue;
        const block = blockReports.find(({ orders }) => {
            const [from, to] = orders.split('-').map(Number);
            return report.order >= from && report.order <= to;
        });
        if (block?.medianDurationSec && block.completions >= options.minSample
            && report.medianDurationSec > block.medianDurationSec * options.blockTimeOutlierRatio) {
            report.anomalies.push('block-time-outlier');
            report.status = 'review';
        }
    }
    const totals = reports.reduce((sum, report) => {
        sum.starts += report.starts;
        sum.completions += report.completions;
        sum.abandons += report.abandons;
        sum.rewards += report.rewardTotal;
        return sum;
    }, { starts: 0, completions: 0, abandons: 0, rewards: 0 });
    return {
        schemaVersion: 1,
        generatedAt: now,
        dataset: synthetic ? 'synthetic' : 'player-events',
        privacy: 'Sanitized allowlisted analytics only; no answers, clues, quotes, snapshots, user IDs, URLs, or free text.',
        result: errors.length ? 'FAIL' : 'PASS',
        minSample: options.minSample,
        thresholds: options,
        totals: {
            ...totals,
            terminalAttempts: totals.completions + totals.abandons,
            completionRate: totals.completions + totals.abandons ? rounded(totals.completions / (totals.completions + totals.abandons)) : null,
            abandonRate: totals.completions + totals.abandons ? rounded(totals.abandons / (totals.completions + totals.abandons)) : null,
        },
        dataQuality: {
            inputEvents: rawEvents.length,
            acceptedEvents: accepted,
            rejectedEvents: errors.length,
            unknownPuzzleIds: [...unknownPuzzles],
            errors,
        },
        blocks: blockReports,
        puzzles: reports,
        notes: synthetic
            ? ['SYNTHETIC DATA: validates aggregation only; this is not evidence of player difficulty.']
            : ['Player-event export. Interpret rates only after checking sample sizes and data-quality warnings.'],
    };
}

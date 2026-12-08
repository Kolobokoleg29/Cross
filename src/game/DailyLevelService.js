import { getOrderedPuzzles } from '../data/crossword-content.js';

const DAY_MS = 86_400_000;
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/u;

function asDate(value) {
    const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (!Number.isFinite(date.getTime())) throw new TypeError('Daily clock must return a valid Date or timestamp.');
    return date;
}

/** Format the device-local calendar date. Offset is minutes west of UTC, like Date#getTimezoneOffset(). */
export function localDateKey(value = new Date(), getTimezoneOffset = (date) => date.getTimezoneOffset()) {
    const date = asDate(value);
    const offset = getTimezoneOffset(date);
    if (!Number.isFinite(offset) || !Number.isInteger(offset) || Math.abs(offset) > 24 * 60) {
        throw new TypeError('Timezone offset must be an integer number of minutes within one day.');
    }
    // Shifting by the local offset and reading UTC fields is equivalent to reading local fields,
    // but lets deterministic tests inject offsets without mutating the process timezone.
    const local = new Date(date.getTime() - offset * 60_000);
    return `${String(local.getUTCFullYear()).padStart(4, '0')}-${String(local.getUTCMonth() + 1).padStart(2, '0')}-${String(local.getUTCDate()).padStart(2, '0')}`;
}

export function isLocalDateKey(value) {
    const match = typeof value === 'string' ? DATE_KEY.exec(value) : null;
    if (!match) return false;
    const [, year, month, day] = match.map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}

function dateOrdinal(dateKey) {
    if (!isLocalDateKey(dateKey)) throw new TypeError('Daily date key must be a valid YYYY-MM-DD calendar date.');
    const [year, month, day] = dateKey.split('-').map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** Selects the production puzzle by local-day ordinal; adjacent days rotate through the sorted pack. */
export function selectDailyPuzzle(puzzles, dateKey) {
    const ordered = (puzzles ?? []).filter((puzzle) => puzzle?.devOnly !== true && typeof puzzle?.id === 'string')
        .slice().sort((a, b) => a.order - b.order);
    if (!ordered.length) throw new Error('Daily level requires at least one production puzzle.');
    return ordered[dateOrdinal(dateKey) % ordered.length];
}

export class DailyLevelService {
    constructor(repository, puzzles = getOrderedPuzzles(), {
        now = () => new Date(),
        getTimezoneOffset = (date) => date.getTimezoneOffset(),
    } = {}) {
        if (!repository || typeof repository.ensureDailyRecord !== 'function') {
            throw new TypeError('DailyLevelService requires a CrosswordProgressRepository.');
        }
        this.repository = repository;
        this.puzzles = puzzles;
        this.now = now;
        this.getTimezoneOffset = getTimezoneOffset;
    }

    getDateKey() { return localDateKey(this.now(), this.getTimezoneOffset); }

    getToday() {
        const dateKey = this.getDateKey();
        const selected = selectDailyPuzzle(this.puzzles, dateKey);
        const record = this.repository.ensureDailyRecord(dateKey, selected.id);
        return { dateKey, puzzleId: record.puzzleId, completed: record.completedAt !== null, record };
    }
}

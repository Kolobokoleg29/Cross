import { PLATFORM, PLATFORMS } from '../platform/config.js';
import { StorageAdapter } from './StorageAdapter.js';

export const CROSS_SAVE_SCHEMA_VERSION = 1;
export const CROSS_SAVE_KEY = 'cross:save:v1';
export const MAX_PROCESSED_OPERATIONS = 1024;
export const MAX_DAILY_LEVEL_RECORDS = 31;
const VALID_PLATFORMS = new Set(Object.values(PLATFORMS));
const clone = (value) => JSON.parse(JSON.stringify(value));
const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);
const isCounter = (value) => Number.isSafeInteger(value) && value >= 0;
const DAILY_DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/u;
const DAILY_ATTEMPT_PREFIX = 'daily:';

function validDateKey(value) {
    const match = typeof value === 'string' ? DAILY_DATE_KEY.exec(value) : null;
    if (!match) return false;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}

function emptyDailyLevel() { return { records: {} }; }

function normalizeDailyLevel(value) {
    if (!isRecord(value) || !isRecord(value.records)) return emptyDailyLevel();
    const records = {};
    const keys = Object.keys(value.records).filter(validDateKey).sort().slice(-MAX_DAILY_LEVEL_RECORDS);
    for (const dateKey of keys) {
        const entry = value.records[dateKey];
        if (!isRecord(entry) || typeof entry.puzzleId !== 'string' || entry.puzzleId.length > 120
            || !(entry.completedAt === null || isCounter(entry.completedAt))) continue;
        const record = { puzzleId: entry.puzzleId, completedAt: entry.completedAt,
            bestMistakes: isCounter(entry.bestMistakes) ? entry.bestMistakes : 0,
            bestTimeMs: isCounter(entry.bestTimeMs) ? entry.bestTimeMs : 0, attempt: null };
        const attempt = entry.attempt;
        if (attempt === null || attempt === undefined) record.attempt = null;
        else if (isRecord(attempt) && isPuzzleSnapshot(attempt.snapshot, `${DAILY_ATTEMPT_PREFIX}${dateKey}`)
            && isCounter(attempt.updatedAt)) {
            record.attempt = { snapshot: clone(attempt.snapshot), updatedAt: attempt.updatedAt,
                metadata: sanitizeMetadata(attempt.metadata) };
        }
        records[dateKey] = record;
    }
    return { records };
}

export function createCrossProfile() {
    return {
        schemaVersion: CROSS_SAVE_SCHEMA_VERSION,
        coins: 0,
        inventory: { hints: 3, reviews: 1, fiftyFifty: 0 },
        unlocked: {},
        completed: {},
        modeTutorials: {},
        currentPuzzleByTopic: {},
        attempts: {},
        lives: { count: 3, updatedAt: 0, mode: 'off' },
        daily: { lastClaimDate: null, streak: 0, claimedDates: [], freeHintAt: null },
        dailyLevel: emptyDailyLevel(),
        stats: { solvedWords: 0, mistakes: 0, hintsUsed: 0, reviewsUsed: 0, levelsCompleted: 0, totalTimeMs: 0 },
        settings: { sound: true, music: true, locale: 'ru', oneHand: false, fontSize: 'normal', reducedMotion: false },
        processedOperations: {},
    };
}

function validProfile(profile) {
    const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
    const nonNegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0;
    return record(profile)
        && profile.schemaVersion === CROSS_SAVE_SCHEMA_VERSION
        && nonNegativeInteger(profile.coins)
        && record(profile.inventory) && ['hints', 'reviews', 'fiftyFifty'].every((key) => nonNegativeInteger(profile.inventory[key]))
        && ['unlocked', 'completed', 'currentPuzzleByTopic', 'attempts', 'processedOperations'].every((key) => record(profile[key]))
        && Object.values(profile.completed).every((entry) => record(entry)
            && nonNegativeInteger(entry.completedAt) && nonNegativeInteger(entry.bestMistakes)
            && nonNegativeInteger(entry.bestTimeMs) && typeof entry.rewardClaimed === 'boolean')
        && (profile.modeTutorials === undefined || (record(profile.modeTutorials)
            && Object.entries(profile.modeTutorials).every(([mode, seen]) => (
                ['definition', 'synonym', 'antonym', 'compose'].includes(mode) && typeof seen === 'boolean'
            ))))
        && record(profile.lives) && nonNegativeInteger(profile.lives.count) && nonNegativeInteger(profile.lives.updatedAt)
        && record(profile.daily) && nonNegativeInteger(profile.daily.streak) && Array.isArray(profile.daily.claimedDates)
        && record(profile.stats) && ['solvedWords', 'mistakes', 'hintsUsed', 'reviewsUsed', 'levelsCompleted', 'totalTimeMs'].every((key) => nonNegativeInteger(profile.stats[key]))
        && record(profile.settings) && typeof profile.settings.sound === 'boolean' && typeof profile.settings.music === 'boolean';
}

const SNAPSHOT_KEYS = new Set([
    'schemaVersion', 'puzzleId', 'entries', 'quoteCells', 'selectedAnswerId', 'selectedLetterIndex',
    'mistakes', 'hintsUsed', 'reviewsUsed', 'fieldRevision', 'lastReviewedRevision',
    'fiftyFiftyAppliedByAnswer', 'completedAnswers', 'levelComplete', 'elapsedMs',
]);

function isPuzzleSnapshot(snapshot, puzzleId) {
    const counter = (value) => Number.isSafeInteger(value) && value >= 0;
    const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
    if (!record(snapshot) || Object.keys(snapshot).some((key) => !SNAPSHOT_KEYS.has(key))
        || snapshot.schemaVersion !== 1 || snapshot.puzzleId !== puzzleId
        || !record(snapshot.entries) || !Array.isArray(snapshot.quoteCells) || !Array.isArray(snapshot.completedAnswers)
        || !record(snapshot.fiftyFiftyAppliedByAnswer)
        || !(snapshot.selectedAnswerId === null || typeof snapshot.selectedAnswerId === 'string')
        || !(snapshot.selectedLetterIndex === null || counter(snapshot.selectedLetterIndex))
        || !['mistakes', 'hintsUsed', 'reviewsUsed', 'fieldRevision', 'elapsedMs'].every((key) => counter(snapshot[key]))
        || !(snapshot.lastReviewedRevision === null || counter(snapshot.lastReviewedRevision))
        || typeof snapshot.levelComplete !== 'boolean'
        || snapshot.completedAnswers.some((id) => typeof id !== 'string')
        || Object.values(snapshot.fiftyFiftyAppliedByAnswer).some((value) => typeof value !== 'boolean')) return false;
    for (const cells of Object.values(snapshot.entries)) {
        if (!Array.isArray(cells) || cells.some((cell) => !record(cell)
            || Object.keys(cell).some((key) => !['entered', 'revealed', 'locked'].includes(key))
            || !(cell.entered === null || (typeof cell.entered === 'string' && /^[А-Я]$/u.test(cell.entered)))
            || typeof cell.revealed !== 'boolean' || typeof cell.locked !== 'boolean')) return false;
    }
    return snapshot.quoteCells.every((cell) => record(cell)
        && Object.keys(cell).every((key) => ['revealed', 'locked'].includes(key))
        && typeof cell.revealed === 'boolean' && typeof cell.locked === 'boolean');
}

function validOperationId(id) { return typeof id === 'string' && id.length > 0 && id.length <= 200; }

export class CrosswordProgressRepository {
    constructor({ platform = PLATFORM, adapter = null, storageEventTarget = globalThis.window, now = () => Date.now() } = {}) {
        if (!VALID_PLATFORMS.has(platform)) throw new TypeError(`Unsupported platform namespace: ${platform}`);
        this.platform = platform;
        this.storageKey = `${platform}:${CROSS_SAVE_KEY}`;
        this.adapter = adapter ?? new StorageAdapter(this.storageKey, undefined, { exactKey: true, migrateLegacy: false, quarantineCorrupt: true });
        this.now = now;
        this.profile = createCrossProfile();
        this.disposed = false;
        this.storageEventTarget = storageEventTarget;
        this.storageHandler = (event) => this.handleStorageEvent(event);
        this.storageEventTarget?.addEventListener?.('storage', this.storageHandler);
        this.load();
    }

    load() {
        const raw = this.adapter.getData();
        if (Object.keys(raw ?? {}).length === 0) {
            this.profile = createCrossProfile();
        } else if (isRecord(raw)) {
            const normalized = clone(raw);
            // Schema-v1 saves predating T-210 remain valid. A malformed additive daily field
            // is discarded in isolation so it cannot reset campaign/save data.
            normalized.dailyLevel = normalizeDailyLevel(normalized.dailyLevel);
            if (!validProfile(normalized)) {
                const badRaw = this.adapter.getRawString?.();
                if (badRaw) this.adapter.quarantine?.(badRaw, 'invalid-cross-profile');
                this.profile = createCrossProfile();
            } else {
                this.profile = normalized;
                this.profile.modeTutorials ??= {};
            }
        } else {
            const badRaw = this.adapter.getRawString?.();
            if (badRaw) this.adapter.quarantine?.(badRaw, 'invalid-cross-profile');
            this.profile = createCrossProfile();
        }
        this.adapter.data = clone(this.profile);
        this.needsInitialWrite = !this.adapter.exists();
        return this.getProfile();
    }

    getProfile() { return clone(this.profile); }
    getSettings() { return clone(this.profile.settings); }

    saveSettings(settings = {}) {
        const allowed = ['sound', 'music', 'reducedMotion'];
        if (!settings || typeof settings !== 'object' || Array.isArray(settings)
            || Object.keys(settings).some((key) => !allowed.includes(key))
            || allowed.some((key) => Object.hasOwn(settings, key) && typeof settings[key] !== 'boolean')) return false;
        const next = clone(this.profile);
        for (const key of allowed) if (Object.hasOwn(settings, key)) next.settings[key] = settings[key];
        this.#commit(next);
        return true;
    }

    getAttempt(puzzleId) { return this.profile.attempts[puzzleId] ? clone(this.profile.attempts[puzzleId]) : null; }

    getDailyRecord(dateKey) {
        const record = this.profile.dailyLevel?.records?.[dateKey];
        return record ? clone(record) : null;
    }

    ensureDailyRecord(dateKey, puzzleId) {
        if (!validDateKey(dateKey) || typeof puzzleId !== 'string' || puzzleId.length < 1 || puzzleId.length > 120) {
            throw new TypeError('Daily record requires a valid local date key and production puzzle ID.');
        }
        const existing = this.getDailyRecord(dateKey);
        if (existing?.puzzleId === puzzleId) return existing;
        const next = clone(this.profile);
        next.dailyLevel ??= emptyDailyLevel();
        next.dailyLevel.records ??= {};
        next.dailyLevel.records[dateKey] = { puzzleId, completedAt: null, bestMistakes: 0, bestTimeMs: 0, attempt: null };
        this.#trimDailyRecords(next.dailyLevel.records, dateKey);
        this.#commit(next);
        return this.getDailyRecord(dateKey);
    }

    saveDailyAttempt(dateKey, snapshot, metadata = {}) {
        const record = this.profile.dailyLevel?.records?.[dateKey];
        const attemptId = `${DAILY_ATTEMPT_PREFIX}${dateKey}`;
        if (!record || record.completedAt !== null || !isPuzzleSnapshot(snapshot, attemptId)) return false;
        const next = clone(this.profile);
        next.dailyLevel.records[dateKey].attempt = {
            snapshot: clone(snapshot), updatedAt: this.now(), metadata: sanitizeMetadata(metadata),
        };
        this.#commit(next);
        return true;
    }

    clearDailyAttempt(dateKey) {
        const record = this.profile.dailyLevel?.records?.[dateKey];
        if (!record?.attempt) return false;
        const next = clone(this.profile);
        next.dailyLevel.records[dateKey].attempt = null;
        this.#commit(next);
        return true;
    }

    completeDaily(dateKey, { puzzleId, mistakes = 0, timeMs = 0, solvedWords = 0, hintsUsed = 0, reviewsUsed = 0 } = {}) {
        if (!validDateKey(dateKey) || typeof puzzleId !== 'string'
            || ![mistakes, timeMs, solvedWords, hintsUsed, reviewsUsed].every(isCounter)) {
            return { ok: false, code: 'invalid-daily-completion' };
        }
        const operationId = `daily-complete:${dateKey}`;
        const previous = this.profile.processedOperations[operationId];
        if (previous) return { ...clone(previous), duplicate: true };
        const record = this.profile.dailyLevel?.records?.[dateKey];
        if (!record || record.puzzleId !== puzzleId) return { ok: false, code: 'daily-record-mismatch' };
        if (record.completedAt !== null) return { ok: true, code: 'already-completed', reward: 0, coins: this.profile.coins, duplicate: true };
        const next = clone(this.profile);
        const counters = next.stats;
        const additions = {
            solvedWords, mistakes, hintsUsed, reviewsUsed, levelsCompleted: 1, totalTimeMs: timeMs,
        };
        if (Object.entries(additions).some(([key, amount]) => !Number.isSafeInteger(counters[key] + amount))) {
            return { ok: false, code: 'invalid-daily-completion' };
        }
        for (const [key, amount] of Object.entries(additions)) counters[key] += amount;
        const completedAt = this.now();
        const dailyRecord = next.dailyLevel.records[dateKey];
        dailyRecord.completedAt = completedAt;
        dailyRecord.bestMistakes = mistakes;
        dailyRecord.bestTimeMs = timeMs;
        dailyRecord.attempt = null;
        const result = { ok: true, code: 'daily-completed', dateKey, puzzleId, completedAt, reward: 0, coins: next.coins };
        // The date-keyed completion marker itself remains the idempotency guard if the
        // bounded shared operation journal is full. Daily completion never grants coins.
        this.#recordOperation(next, operationId, result);
        this.#commit(next);
        return result;
    }

    hasSeenModeTutorial(mode) {
        return ['definition', 'synonym', 'antonym', 'compose'].includes(mode)
            && this.profile.modeTutorials?.[mode] === true;
    }

    markModeTutorialSeen(mode) {
        if (!['definition', 'synonym', 'antonym', 'compose'].includes(mode) || this.hasSeenModeTutorial(mode)) return false;
        const next = clone(this.profile);
        next.modeTutorials ??= {};
        next.modeTutorials[mode] = true;
        this.#commit(next);
        return true;
    }

    saveAttempt(puzzleId, snapshot, metadata = {}) {
        if (!isPuzzleSnapshot(snapshot, puzzleId) || snapshot.levelComplete) return false;
        const next = clone(this.profile);
        const safeMetadata = sanitizeMetadata(metadata);
        next.attempts[puzzleId] = { snapshot: clone(snapshot), updatedAt: this.now(), metadata: safeMetadata };
        const topic = safeMetadata.topic === 'dev' ? 'dev' : (safeMetadata.topicId ?? 'tutorial');
        next.currentPuzzleByTopic[topic] = puzzleId;
        this.#commit(next);
        return true;
    }

    clearAttempt(puzzleId) {
        if (!Object.hasOwn(this.profile.attempts, puzzleId)) return false;
        const next = clone(this.profile);
        delete next.attempts[puzzleId];
        this.#commit(next);
        return true;
    }

    restartAttempt(puzzleId) { return this.clearAttempt(puzzleId); }

    completePuzzle(puzzleId, { mistakes = 0, timeMs = 0, statsTimeMs = timeMs, reward = 0, solvedWords = 0, hintsUsed = 0, reviewsUsed = 0,
        operationId = `complete:${puzzleId}` } = {}) {
        if (![mistakes, timeMs, statsTimeMs, reward, solvedWords, hintsUsed, reviewsUsed].every(isCounter) || !validOperationId(operationId)) {
            return { ok: false, code: 'INVALID_COMPLETION' };
        }
        const priorOperation = this.profile.processedOperations[operationId];
        if (priorOperation) return { ...clone(priorOperation), duplicate: true };
        const existing = this.profile.completed[puzzleId];
        if (existing?.rewardClaimed) {
            const next = clone(this.profile);
            delete next.attempts[puzzleId];
            const result = { ok: true, code: 'already-completed', reward: 0, coins: next.coins };
            // The durable completed[puzzleId] marker is an additional permanent
            // completion idempotency guard even when the bounded journal is full.
            this.#recordOperation(next, operationId, result);
            this.#commit(next);
            return result;
        }
        const next = clone(this.profile);
        const completedAt = this.now();
        const actualReward = reward;
        if (!Number.isSafeInteger(next.coins + actualReward)) return { ok: false, code: 'INVALID_COMPLETION' };
        next.coins += actualReward;
        next.completed[puzzleId] = {
            completedAt,
            bestMistakes: existing ? Math.min(existing.bestMistakes, mistakes) : mistakes,
            bestTimeMs: existing ? Math.min(existing.bestTimeMs, timeMs) : timeMs,
            rewardClaimed: true,
        };
        const additions = { levelsCompleted: 1, solvedWords, mistakes, hintsUsed, reviewsUsed, totalTimeMs: statsTimeMs };
        if (Object.entries(additions).some(([key, amount]) => !Number.isSafeInteger(next.stats[key] + amount))) {
            return { ok: false, code: 'INVALID_COMPLETION' };
        }
        for (const [key, amount] of Object.entries(additions)) next.stats[key] += amount;
        delete next.attempts[puzzleId];
        const result = { ok: true, code: 'completed', reward: actualReward, coins: next.coins };
        // Completion itself is permanently idempotent via completed[puzzleId];
        // if the operation journal is full, do not evict older keys or block completion.
        this.#recordOperation(next, operationId, result);
        this.#commit(next);
        return result;
    }

    applyInventoryOperation({ operationId, item, snapshot, metadata = {} } = {}) {
        if (!validOperationId(operationId) || !['hints', 'reviews', 'fiftyFifty'].includes(item)) return { ok: false, code: 'invalid-operation' };
        const duplicate = this.profile.processedOperations[operationId];
        if (duplicate) return { ...clone(duplicate), duplicate: true };
        if (this.profile.inventory[item] < 1) return { ok: false, code: 'insufficient-items' };
        if (!isPuzzleSnapshot(snapshot, snapshot?.puzzleId)) return { ok: false, code: 'invalid-snapshot' };
        const next = clone(this.profile);
        next.inventory[item] -= 1;
        if (!snapshot.levelComplete) {
            const safeMetadata = sanitizeMetadata(metadata);
            const dailyDateKey = safeMetadata.dailyDateKey;
            if (dailyDateKey) {
                const dailyRecord = next.dailyLevel?.records?.[dailyDateKey];
                if (!dailyRecord || dailyRecord.completedAt !== null || snapshot.puzzleId !== `${DAILY_ATTEMPT_PREFIX}${dailyDateKey}`) {
                    return { ok: false, code: 'daily-record-mismatch' };
                }
                dailyRecord.attempt = { snapshot: clone(snapshot), updatedAt: this.now(), metadata: safeMetadata };
            } else {
                next.attempts[snapshot.puzzleId] = { snapshot: clone(snapshot), updatedAt: this.now(), metadata: safeMetadata };
                next.currentPuzzleByTopic[safeMetadata.topic === 'dev' ? 'dev' : (safeMetadata.topicId ?? 'tutorial')] = snapshot.puzzleId;
            }
        }
        const result = { ok: true, code: 'inventory-consumed', item, quantity: next.inventory[item] };
        if (!this.#recordOperation(next, operationId, result)) return { ok: false, code: 'operation-journal-full' };
        this.#commit(next);
        return result;
    }

    grantInventory({ operationId, item, quantity = 1 } = {}) {
        if (!validOperationId(operationId) || !['hints', 'reviews', 'fiftyFifty'].includes(item)
            || !Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, code: 'invalid-operation' };
        const duplicate = this.profile.processedOperations[operationId];
        if (duplicate) return { ...clone(duplicate), duplicate: true };
        const next = clone(this.profile);
        if (!Number.isSafeInteger(next.inventory[item] + quantity)) return { ok: false, code: 'invalid-amount' };
        next.inventory[item] += quantity;
        const result = { ok: true, code: 'inventory-granted', item, quantity: next.inventory[item] };
        if (!this.#recordOperation(next, operationId, result)) return { ok: false, code: 'operation-journal-full' };
        this.#commit(next);
        return result;
    }

    transact({ operationId, type, amount = 0, item = null, quantity = 1 } = {}) {
        if (!validOperationId(operationId) || !['reward', 'spend', 'buy', 'refund'].includes(type)) return { ok: false, code: 'invalid-operation' };
        const duplicate = this.profile.processedOperations[operationId];
        if (duplicate) return { ...clone(duplicate), duplicate: true };
        if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, code: 'invalid-amount' };
        if (['buy', 'refund'].includes(type) && (typeof item !== 'string' || !['hints', 'reviews', 'fiftyFifty'].includes(item))) return { ok: false, code: 'invalid-item' };

        const next = clone(this.profile);
        let result;
        if (type === 'reward') {
            next.coins += amount;
            result = { ok: true, code: 'rewarded', coins: next.coins };
        } else if (type === 'spend') {
            if (next.coins < amount) return { ok: false, code: 'insufficient-funds', coins: next.coins };
            next.coins -= amount;
            result = { ok: true, code: 'spent', coins: next.coins };
        } else if (type === 'buy') {
            const cost = amount * quantity;
            if (!Number.isSafeInteger(cost) || next.coins < cost) return { ok: false, code: 'insufficient-funds', coins: next.coins };
            next.coins -= cost;
            next.inventory[item] += quantity;
            result = { ok: true, code: 'bought', coins: next.coins, quantity: next.inventory[item] };
        } else {
            if (next.inventory[item] < quantity) return { ok: false, code: 'insufficient-items', coins: next.coins };
            next.inventory[item] -= quantity;
            next.coins += amount;
            result = { ok: true, code: 'refunded', coins: next.coins, quantity: next.inventory[item] };
        }
        if (!Number.isSafeInteger(next.coins)) return { ok: false, code: 'invalid-amount' };
        if (type === 'buy' && !Number.isSafeInteger(next.inventory[item])) return { ok: false, code: 'invalid-amount' };
        if (!this.#recordOperation(next, operationId, result)) return { ok: false, code: 'operation-journal-full' };
        this.#commit(next);
        return result;
    }

    flush() {
        if (this.needsInitialWrite) {
            this.needsInitialWrite = false;
            return this.adapter.save();
        }
        return this.getSaveStatus();
    }
    getSaveStatus() { return this.adapter.getStatus?.() ?? 'saved'; }

    handleStorageEvent(event) {
        if (event?.key !== this.storageKey || typeof event.newValue !== 'string') return false;
        const parsed = this.adapter.parseRaw?.(event.newValue);
        if (!parsed?.ok || !validProfile(parsed.data)) return false;
        if (!this.adapter.acceptExternalRaw?.(event.newValue)) return false;
        const external = this.adapter.getData();
        // Documented last-write-wins: adopt the most recently delivered valid storage event.
        this.profile = clone(external);
        this.needsInitialWrite = false;
        return true;
    }

    dispose() {
        if (this.disposed) return;
        this.storageEventTarget?.removeEventListener?.('storage', this.storageHandler);
        this.disposed = true;
    }

    #trimDailyRecords(records, preserveDateKey) {
        const keys = Object.keys(records).sort();
        while (keys.length > MAX_DAILY_LEVEL_RECORDS) {
            const index = keys[0] === preserveDateKey ? 1 : 0;
            const [removed] = keys.splice(index, 1);
            delete records[removed];
        }
    }

    #recordOperation(profile, operationId, result) {
        if (!Object.hasOwn(profile.processedOperations, operationId) && Object.keys(profile.processedOperations).length >= MAX_PROCESSED_OPERATIONS) return false;
        profile.processedOperations[operationId] = clone(result);
        return true;
    }

    #commit(next) {
        this.profile = next;
        this.adapter.data = clone(next);
        this.needsInitialWrite = false;
        this.adapter.save();
    }
}

function sanitizeMetadata(metadata) {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {};
    const result = {};
    for (const key of ['source', 'topic', 'topicId']) {
        const value = metadata[key];
        if (typeof value === 'string' && value.length <= 80) result[key] = value;
    }
    if (isCounter(metadata.activeTimeMs)) result.activeTimeMs = metadata.activeTimeMs;
    if (validDateKey(metadata.dailyDateKey)) result.dailyDateKey = metadata.dailyDateKey;
    return result;
}

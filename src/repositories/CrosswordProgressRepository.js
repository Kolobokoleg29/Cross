import { PLATFORM, PLATFORMS } from '../platform/config.js';
import { StorageAdapter } from './StorageAdapter.js';

export const CROSS_SAVE_SCHEMA_VERSION = 1;
export const CROSS_SAVE_KEY = 'cross:save:v1';
export const MAX_PROCESSED_OPERATIONS = 1024;
const VALID_PLATFORMS = new Set(Object.values(PLATFORMS));
const clone = (value) => JSON.parse(JSON.stringify(value));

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
        } else if (validProfile(raw)) {
            this.profile = clone(raw);
            this.profile.modeTutorials ??= {};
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

    completePuzzle(puzzleId, { mistakes = 0, timeMs = 0, reward = 0, operationId = `complete:${puzzleId}` } = {}) {
        if (!Number.isSafeInteger(mistakes) || mistakes < 0 || !Number.isSafeInteger(timeMs) || timeMs < 0
            || !Number.isSafeInteger(reward) || reward < 0 || !validOperationId(operationId)) {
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
        next.stats.levelsCompleted += 1;
        next.stats.mistakes += mistakes;
        next.stats.totalTimeMs += timeMs;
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
            next.attempts[snapshot.puzzleId] = { snapshot: clone(snapshot), updatedAt: this.now(), metadata: safeMetadata };
            next.currentPuzzleByTopic[safeMetadata.topic === 'dev' ? 'dev' : (safeMetadata.topicId ?? 'tutorial')] = snapshot.puzzleId;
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
    return result;
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import { getPuzzleById } from '../src/data/crossword-content.js';
import { EconomyService } from '../src/game/EconomyService.js';
import { CrosswordProgressRepository, CROSS_SAVE_KEY, MAX_PROCESSED_OPERATIONS } from '../src/repositories/CrosswordProgressRepository.js';
import { StorageAdapter } from '../src/repositories/StorageAdapter.js';

const values = new Map();
let storageMode = 'normal';
const storage = {
    getItem: vi.fn((key) => {
        if (storageMode === 'security-read') throw Object.assign(new Error('blocked'), { name: 'SecurityError' });
        return values.has(key) ? values.get(key) : null;
    }),
    setItem: vi.fn((key, value) => {
        if (storageMode === 'quota') throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
        if (storageMode === 'security-write') throw Object.assign(new Error('blocked'), { name: 'SecurityError' });
        values.set(key, String(value));
    }),
    removeItem: vi.fn((key) => values.delete(key)),
};
const tutorial = getPuzzleById('tutorial_ru');
const makeSnapshot = () => {
    const model = new QuotePuzzleModel(tutorial);
    model.selectCell('q1', 0);
    model.inputLetter('А');
    return model.serialize();
};
const makeRepo = (options = {}) => new CrosswordProgressRepository({ storageEventTarget: null, ...options });

afterEach(() => {
    values.clear();
    storageMode = 'normal';
    globalThis.localStorage = storage;
    vi.clearAllMocks();
});
globalThis.localStorage = storage;

describe('CrosswordProgressRepository single-document storage', () => {
    it('saves additive settings and routes attempts by production topicId without changing schema', () => {
        const repo = makeRepo({ platform: 'web' });
        expect(repo.saveSettings({ sound: false, music: false, reducedMotion: true })).toBe(true);
        expect(repo.saveSettings({ legacySetting: true })).toBe(false);
        expect(repo.getProfile().schemaVersion).toBe(1);
        expect(repo.getSettings()).toMatchObject({ sound: false, music: false, reducedMotion: true });
        expect(repo.saveAttempt('nature-definition-01', { ...makeSnapshot(), puzzleId: 'nature-definition-01' }, { topic: 'nature', topicId: 'nature' })).toBe(true);
        expect(repo.getProfile().currentPuzzleByTopic.nature).toBe('nature-definition-01');
    });

    it('writes each logical commit once and flush does not repeat an already-synchronous write', () => {
        const repo = makeRepo({ platform: 'web' });
        storage.setItem.mockClear();
        expect(repo.saveAttempt('tutorial_ru', makeSnapshot())).toBe(true);
        expect(storage.setItem).toHaveBeenCalledTimes(1);
        repo.flush();
        expect(storage.setItem).toHaveBeenCalledTimes(1);
    });

    it('persists independent first-use flags once per mode and defaults older profiles safely', () => {
        const repo = makeRepo({ platform: 'web' });
        expect(repo.getProfile().modeTutorials).toEqual({});
        expect(repo.hasSeenModeTutorial('definition')).toBe(false);
        expect(repo.markModeTutorialSeen('definition')).toBe(true);
        expect(repo.markModeTutorialSeen('definition')).toBe(false);
        expect(repo.hasSeenModeTutorial('definition')).toBe(true);
        expect(repo.hasSeenModeTutorial('synonym')).toBe(false);
        expect(repo.markModeTutorialSeen('compose')).toBe(true);
        expect(repo.getProfile().modeTutorials).toEqual({ definition: true, compose: true });
        const reloaded = makeRepo({ platform: 'web' });
        expect(reloaded.hasSeenModeTutorial('definition')).toBe(true);
        expect(reloaded.hasSeenModeTutorial('compose')).toBe(true);
        expect(reloaded.hasSeenModeTutorial('antonym')).toBe(false);

        const legacy = reloaded.getProfile();
        delete legacy.modeTutorials;
        repo.adapter.data = legacy;
        repo.adapter.save();
        expect(repo.load().modeTutorials).toEqual({});
    });

    it('isolates development attempts from the production tutorial cursor', () => {
        const repo = makeRepo({ platform: 'web' });
        repo.saveAttempt('tutorial_ru', makeSnapshot());
        const devPuzzle = { ...tutorial, id: 'dev-definition-01', devOnly: true };
        const devModel = new QuotePuzzleModel(devPuzzle);
        devModel.selectCell('q1', 0);
        devModel.inputLetter('А');
        repo.saveAttempt('dev-definition-01', devModel.serialize(), { topic: 'dev' });
        expect(repo.getProfile().currentPuzzleByTopic).toEqual({ tutorial: 'tutorial_ru', dev: 'dev-definition-01' });
        expect(repo.getAttempt('tutorial_ru')).not.toBeNull();
    });

    it('uses safe defaults and leaves the legacy game_economy=100 sentinel untouched', () => {
        values.set('game_economy', JSON.stringify({ coins: 100 }));
        const repo = makeRepo({ platform: 'web' });
        expect(repo.getProfile()).toMatchObject({ coins: 0, inventory: { hints: 3, reviews: 1, fiftyFifty: 0 } });
        expect(values.get('game_economy')).toBe(JSON.stringify({ coins: 100 }));
        expect(values.has(`web:${CROSS_SAVE_KEY}`)).toBe(false);
        repo.flush();
        expect(values.has(`web:${CROSS_SAVE_KEY}`)).toBe(true);
        expect(values.get('game_economy')).toBe(JSON.stringify({ coins: 100 }));
    });

    it('isolates the exact web/vk/ok/yandex document keys without legacy migration', () => {
        const repos = ['web', 'vk', 'ok', 'yandex'].map((platform) => makeRepo({ platform }));
        repos.forEach((repo, index) => repo.saveAttempt('tutorial_ru', makeSnapshot(), { source: `tab-${index}` }));
        for (const platform of ['web', 'vk', 'ok', 'yandex']) expect(values.has(`${platform}:${CROSS_SAVE_KEY}`)).toBe(true);
        expect(values.has('cross:save:v1')).toBe(false);
        expect(values.has('game_economy')).toBe(false);
        repos.forEach((repo) => repo.dispose());
    });

    it('quarantines corrupt JSON and hash mismatch into bounded raw backups, then uses defaults', () => {
        values.set('web:cross:save:v1', '{not-json');
        const invalidJson = makeRepo({ platform: 'web' });
        expect(invalidJson.getProfile().coins).toBe(0);
        expect(JSON.parse(values.get('web:cross:save:v1:corrupt-backup'))).toMatchObject({ reason: 'invalid-json', raw: '{not-json' });

        values.set('vk:cross:save:v1', JSON.stringify({ schemaVersion: 1, coins: 45, hash: 'bad' }));
        const mismatch = makeRepo({ platform: 'vk' });
        expect(mismatch.getProfile().coins).toBe(0);
        expect(JSON.parse(values.get('vk:cross:save:v1:corrupt-backup')).reason).toBe('hash-mismatch');
        expect(invalidJson.getSaveStatus()).toBe('error');
    });

    it('keeps memory-only state on quota and SecurityError failures without throwing', () => {
        const repo = makeRepo({ platform: 'web' });
        storageMode = 'quota';
        expect(() => repo.saveAttempt('tutorial_ru', makeSnapshot())).not.toThrow();
        expect(repo.getSaveStatus()).toBe('memory-only');
        expect(repo.getAttempt('tutorial_ru')).not.toBeNull();
        storageMode = 'normal';
        repo.dispose();
        storageMode = 'security-read';
        const blockedRead = makeRepo({ platform: 'vk' });
        expect(blockedRead.getProfile().coins).toBe(0);
        storageMode = 'security-write';
        expect(() => blockedRead.saveAttempt('tutorial_ru', makeSnapshot())).not.toThrow();
        expect(blockedRead.getSaveStatus()).toBe('memory-only');
    });

    it('round-trips the complete accepted model snapshot without expected answer strings', () => {
        const puzzle = {
            id: 'snapshot-fixture',
            answers: [
                { id: 'locked', answer: 'КОТ', symbols: [1, 2, 3], locks: [{ letterIndex: 1, kind: 'single' }] },
                { id: 'other', answer: 'ДОМ', symbols: [4, 2, 6], locks: [] },
            ],
            quoteCells: [{ symbol: 1 }, { symbol: 2 }, { symbol: 3 }, { fixed: ' ' }, { symbol: 4 }, { symbol: 2 }, { symbol: 6 }],
        };
        const model = new QuotePuzzleModel(puzzle);
        model.selectCell('locked', 0);
        model.inputLetter('А');
        model.review();
        model.applyFiftyFifty('other');
        model.selectCell('other', 0);
        model.inputLetter('Д');
        model.selectCell('locked', 1);
        const snapshot = model.serialize();
        const repo = makeRepo({ platform: 'web' });
        expect(repo.saveAttempt(puzzle.id, snapshot)).toBe(true);
        const raw = values.get('web:cross:save:v1');
        expect(raw).not.toContain('КОТ');
        expect(raw).not.toContain('ДОМ');
        const restored = new QuotePuzzleModel(puzzle);
        expect(restored.restore(repo.getAttempt(puzzle.id).snapshot).errors).toContainEqual(expect.objectContaining({ code: 'WRONG_LETTER' }));
        expect(restored.serialize()).toEqual(snapshot);
        expect(restored.getState()).toMatchObject({ mistakes: 1, reviewsUsed: 1, selectedAnswerId: 'other', selectedLetterIndex: 1 });
        expect(restored.getState().entries.locked[1].locked).toBe(true);
        expect(restored.getState().fiftyFiftyAppliedByAnswer.other).toBe(true);
    });

    it('restartAttempt removes only attempt while preserving coins, inventory, unlocks and completion', () => {
        const repo = makeRepo({ platform: 'web' });
        repo.transact({ operationId: 'seed', type: 'reward', amount: 17 });
        const before = repo.getProfile();
        before.inventory.hints = 5;
        before.unlocked.chapter2 = true;
        before.completed.other = { completedAt: 1, bestMistakes: 0, bestTimeMs: 100, rewardClaimed: true };
        repo.adapter.data = before;
        repo.adapter.save();
        repo.load();
        repo.saveAttempt('tutorial_ru', makeSnapshot());
        expect(repo.restartAttempt('tutorial_ru')).toBe(true);
        expect(repo.getProfile()).toMatchObject({ coins: 17, inventory: { hints: 5 }, unlocked: { chapter2: true }, completed: { other: { rewardClaimed: true } }, attempts: {} });
    });

    it('completes and records best results/reward exactly once across replay and duplicate calls', () => {
        const repo = makeRepo({ platform: 'web' });
        repo.saveAttempt('tutorial_ru', makeSnapshot());
        const first = repo.completePuzzle('tutorial_ru', { mistakes: 2, timeMs: 900, reward: 0 });
        expect(first).toMatchObject({ ok: true, code: 'completed', reward: 0, coins: 0 });
        expect(repo.getProfile()).toMatchObject({ completed: { tutorial_ru: { bestMistakes: 2, bestTimeMs: 900, rewardClaimed: true } }, attempts: {}, stats: { levelsCompleted: 1 } });
        const second = repo.completePuzzle('tutorial_ru', { mistakes: 0, timeMs: 400, reward: 10 });
        expect(second).toMatchObject({ duplicate: true, reward: 0 });
        const replay = makeRepo({ platform: 'web' });
        expect(replay.getProfile().coins).toBe(0);
        expect(replay.getProfile().stats.levelsCompleted).toBe(1);
        expect(replay.getProfile().completed.tutorial_ru.bestMistakes).toBe(2);
    });

    it('enforces bounded non-evicting operation IDs and refuses unsafe operations after the cap', () => {
        const repo = makeRepo({ platform: 'web' });
        repo.profile.processedOperations = Object.fromEntries(Array.from({ length: MAX_PROCESSED_OPERATIONS }, (_, i) => [`op-${i}`, { ok: true }]));
        const full = repo.transact({ operationId: 'cannot-evict', type: 'reward', amount: 1 });
        expect(full).toMatchObject({ ok: false, code: 'operation-journal-full' });
        expect(Object.keys(repo.getProfile().processedOperations)).toHaveLength(MAX_PROCESSED_OPERATIONS);
        expect(repo.transact({ operationId: 'op-0', type: 'reward', amount: 1 })).toMatchObject({ duplicate: true });
    });

    it('adopts valid cross-tab storage events as last-write-wins and ignores malformed events', () => {
        const listeners = new Map();
        const target = { addEventListener: vi.fn((type, fn) => listeners.set(type, fn)), removeEventListener: vi.fn((type, fn) => listeners.delete(type)) };
        const repo = makeRepo({ platform: 'web', storageEventTarget: target });
        const second = makeRepo({ platform: 'web' });
        second.transact({ operationId: 'tab-b-reward', type: 'reward', amount: 3 });
        const externalRaw = values.get('web:cross:save:v1');
        expect(repo.handleStorageEvent({ key: 'web:cross:save:v1', newValue: externalRaw })).toBe(true);
        expect(repo.getProfile().coins).toBe(3);
        expect(repo.handleStorageEvent({ key: 'unrelated', newValue: externalRaw })).toBe(false);
        expect(repo.handleStorageEvent({ key: 'web:cross:save:v1', newValue: 'bad' })).toBe(false);
        repo.dispose();
        expect(target.removeEventListener).toHaveBeenCalledWith('storage', expect.any(Function));
    });
});

describe('EconomyService transactions', () => {
    it('makes reward/spend/buy/refund atomic, idempotent, and never negative', () => {
        const repo = makeRepo({ platform: 'web' });
        const economy = new EconomyService(repo);
        expect(economy.spend({ operationId: 'too-much', amount: 1 })).toMatchObject({ ok: false, code: 'insufficient-funds' });
        expect(economy.reward({ operationId: 'reward-1', amount: 20 })).toMatchObject({ coins: 20 });
        expect(economy.reward({ operationId: 'reward-1', amount: 20 })).toMatchObject({ duplicate: true, coins: 20 });
        expect(economy.spend({ operationId: 'spend-1', amount: 8 })).toMatchObject({ coins: 12 });
        expect(economy.buy({ operationId: 'buy-1', item: 'hints', quantity: 2, unitPrice: 5 })).toMatchObject({ coins: 2 });
        expect(repo.getProfile().inventory.hints).toBe(5);
        expect(economy.buy({ operationId: 'buy-too-much', item: 'reviews', quantity: 1, unitPrice: 99 })).toMatchObject({ ok: false, code: 'insufficient-funds' });
        expect(economy.refund({ operationId: 'refund-too-many', item: 'hints', quantity: 99, amount: 10 })).toMatchObject({ ok: false, code: 'insufficient-items' });
        expect(economy.refund({ operationId: 'refund-1', item: 'hints', quantity: 1, amount: 5 })).toMatchObject({ coins: 7 });
        expect(economy.refund({ operationId: 'refund-1', item: 'hints', quantity: 1, amount: 5 })).toMatchObject({ duplicate: true });
        expect(repo.getProfile()).toMatchObject({ coins: 7, inventory: { hints: 4 } });
        expect(repo.getProfile().coins).toBeGreaterThanOrEqual(0);
        expect(Object.values(repo.getProfile().inventory).every((count) => count >= 0)).toBe(true);
    });
});

describe('additive inventory transactions', () => {
    it('atomically consumes inventory with an attempt snapshot, prevents negatives, and journals rewarded grants once', () => {
        const repo = makeRepo({ platform: 'web' });
        const snapshot = makeSnapshot();
        const applied = repo.applyInventoryOperation({ operationId: 'hint-1', item: 'hints', snapshot, metadata: { topic: 'tutorial' } });
        expect(applied).toMatchObject({ ok: true, quantity: 2 });
        expect(repo.getAttempt(snapshot.puzzleId).snapshot).toEqual(snapshot);
        expect(repo.applyInventoryOperation({ operationId: 'hint-2', item: 'hints', snapshot })).toMatchObject({ ok: true, quantity: 1 });
        expect(repo.applyInventoryOperation({ operationId: 'hint-3', item: 'hints', snapshot })).toMatchObject({ ok: true, quantity: 0 });
        expect(repo.applyInventoryOperation({ operationId: 'hint-4', item: 'hints', snapshot })).toMatchObject({ ok: false, code: 'insufficient-items' });
        expect(repo.getProfile().inventory.hints).toBe(0);
        expect(repo.grantInventory({ operationId: 'ad-op', item: 'hints' })).toMatchObject({ ok: true, quantity: 1 });
        expect(repo.grantInventory({ operationId: 'ad-op', item: 'hints' })).toMatchObject({ duplicate: true, quantity: 1 });
        expect(repo.getProfile().inventory.hints).toBe(1);
        const reloaded = makeRepo({ platform: 'web' });
        expect(reloaded.getProfile().inventory.hints).toBe(1);
        expect(reloaded.getAttempt(snapshot.puzzleId).snapshot).toEqual(snapshot);
    });
});

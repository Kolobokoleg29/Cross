import { afterEach, describe, expect, it, vi } from 'vitest';
import { DailyLevelService, localDateKey, selectDailyPuzzle } from '../src/game/DailyLevelService.js';
import { ShopService } from '../src/game/ShopService.js';
import { CROSSWORD_SHOP_PRICES } from '../src/game/crosswordShopConfig.js';
import { CrosswordProgressRepository } from '../src/repositories/CrosswordProgressRepository.js';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import { getOrderedPuzzles, getPuzzleById } from '../src/data/crossword-content.js';
import { ActivePlayClock } from '../src/game/ActivePlayClock.js';

const persistence = { data: {} };
function makeRepository(now = () => 1_800_000_000_000) {
    const adapter = {
        data: structuredClone(persistence.data),
        getData() { return structuredClone(this.data); },
        getRawString() { return null; },
        exists() { return Object.keys(this.data).length > 0; },
        save() { persistence.data = structuredClone(this.data); return true; },
        getStatus() { return 'saved'; },
        dispose() {},
    };
    const repo = new CrosswordProgressRepository({ adapter, storageEventTarget: null, now });
    return repo;
}

afterEach(() => { persistence.data = {}; });

describe('T-210 active-time and statistics events', () => {
    it('counts only active foreground intervals around pause/resume boundaries using an injected monotonic clock', () => {
        let now = 10_000;
        const clock = new ActivePlayClock({ now: () => now });
        clock.restore(2_000);
        clock.resume();
        now += 450;
        expect(clock.elapsedMs()).toBe(2_450);
        clock.pause();
        expect(clock.elapsedMs()).toBe(2_450);
        now += 30_000;
        clock.resume();
        now += 200;
        clock.pause();
        expect(clock.elapsedMs()).toBe(2_650);
    });
});

describe('T-210 deterministic daily levels', () => {
    it('uses injected local-date offsets and keeps selection stable until local midnight', () => {
        const instant = Date.UTC(2026, 0, 1, 0, 15);
        expect(localDateKey(instant, () => 60)).toBe('2025-12-31');
        expect(localDateKey(instant, () => -120)).toBe('2026-01-01');
        const ordered = getOrderedPuzzles();
        expect(selectDailyPuzzle(ordered, '2026-06-15').id).toBe(selectDailyPuzzle(ordered, '2026-06-15').id);
        const clock = vi.fn(() => new Date('2026-06-15T00:30:00Z'));
        const firstRepo = makeRepository();
        const daily = new DailyLevelService(firstRepo, ordered, { now: clock, getTimezoneOffset: () => 60 });
        const first = daily.getToday();
        expect(first.dateKey).toBe('2026-06-14');
        expect(new DailyLevelService(firstRepo, ordered, { now: clock, getTimezoneOffset: () => 60 }).getToday()).toMatchObject(first);
        clock.mockReturnValue(new Date('2026-06-15T01:00:00Z'));
        expect(daily.getToday().dateKey).toBe('2026-06-15');
        firstRepo.dispose();
    });

    it('bounds saved daily history to 31 date records', () => {
        const repo = makeRepository();
        const puzzle = getPuzzleById('tutorial_ru');
        for (let offset = 0; offset < 35; offset += 1) {
            const dateKey = new Date(Date.UTC(2026, 0, 1 + offset)).toISOString().slice(0, 10);
            repo.ensureDailyRecord(dateKey, puzzle.id);
        }
        const dates = Object.keys(repo.getProfile().dailyLevel.records).sort();
        expect(dates).toHaveLength(31);
        expect(dates[0]).toBe('2026-01-05');
        expect(dates.at(-1)).toBe('2026-02-04');
        repo.dispose();
    });

    it('records completion once without changing campaign unlocks or coins', () => {
        let now = 500;
        const repo = makeRepository(() => ++now);
        const puzzle = getPuzzleById('tutorial_ru');
        const dateKey = '2026-07-01';
        repo.ensureDailyRecord(dateKey, puzzle.id);
        const dailyId = `daily:${dateKey}`;
        const model = new QuotePuzzleModel({ ...puzzle, id: dailyId });
        expect(repo.applyInventoryOperation({ operationId: 'daily-help-use', item: 'hints', snapshot: model.serialize(),
            metadata: { dailyDateKey: dateKey, activeTimeMs: 23_000 } }).ok).toBe(true);
        expect(repo.getProfile().attempts[dailyId]).toBeUndefined();
        expect(repo.getDailyRecord(dateKey).attempt.snapshot.puzzleId).toBe(dailyId);
        expect(repo.saveDailyAttempt(dateKey, model.serialize(), { activeTimeMs: 23_000 })).toBe(true);
        const before = repo.getProfile();
        const data = { dateKey, puzzleId: puzzle.id, mistakes: 2, timeMs: 23_000, solvedWords: puzzle.answers.length };
        expect(repo.completeDaily(dateKey, data).code).toBe('daily-completed');
        expect(repo.completeDaily(dateKey, data).duplicate).toBe(true);
        const profile = repo.getProfile();
        expect(profile.coins).toBe(before.coins);
        expect(profile.unlocked).toEqual(before.unlocked);
        expect(profile.stats.levelsCompleted).toBe(1);
        expect(profile.stats.solvedWords).toBe(puzzle.answers.length);
        expect(repo.getDailyRecord(dateKey).attempt).toBeNull();
        repo.dispose();
    });
});

describe('T-210 configurable coin shop', () => {
    it('reconciles completed campaign statistics from real model state and excludes replay rewards', () => {
        const repo = makeRepository();
        const puzzle = getPuzzleById('tutorial_ru');
        const model = new QuotePuzzleModel(puzzle);
        for (const answer of puzzle.answers) {
            for (let index = 0; index < answer.answer.length; index += 1) {
                const cell = model.getState().entries[answer.id][index];
                if (cell.locked || cell.revealed) continue;
                model.selectCell(answer.id, index);
                model.inputLetter(answer.answer[index]);
            }
        }
        const state = model.getState();
        expect(state.levelComplete).toBe(true);
        const result = repo.completePuzzle(puzzle.id, {
            mistakes: state.mistakes, timeMs: state.elapsedMs, statsTimeMs: 12_000, reward: puzzle.reward.coins,
            solvedWords: state.completedAnswers.length, hintsUsed: state.hintsUsed, reviewsUsed: state.reviewsUsed,
        });
        expect(result.ok).toBe(true);
        const snapshot = repo.getProfile().stats;
        expect(snapshot).toMatchObject({ levelsCompleted: 1, solvedWords: puzzle.answers.length, mistakes: 0, hintsUsed: 0, reviewsUsed: 0, totalTimeMs: 12_000 });
        expect(repo.completePuzzle(puzzle.id, { timeMs: 10_000, solvedWords: puzzle.answers.length, reward: 99 }).reward).toBe(0);
        expect(repo.getProfile().stats).toEqual(snapshot);
        repo.dispose();
    });

    it('checks exact balance atomically and persists one idempotent purchase', () => {
        expect(CROSSWORD_SHOP_PRICES).toEqual({ hints: 10, reviews: 10, fiftyFifty: 15 });
        const repo = makeRepository();
        const shop = new ShopService(repo);
        repo.transact({ operationId: 'test-fund', type: 'reward', amount: 10 });
        const purchase = shop.buy('hints', { operationId: 'shop:test:hint' });
        expect(purchase).toMatchObject({ ok: true, coins: 0 });
        expect(shop.buy('hints', { operationId: 'shop:test:hint' })).toMatchObject({ duplicate: true });
        expect(repo.getProfile().inventory.hints).toBe(4);
        expect(shop.buy('reviews', { operationId: 'shop:test:review' })).toMatchObject({ ok: false, code: 'insufficient-funds' });
        const reloaded = makeRepository();
        expect(reloaded.getProfile()).toMatchObject({ coins: 0, inventory: { hints: 4 } });
        repo.dispose(); reloaded.dispose();
    });
});

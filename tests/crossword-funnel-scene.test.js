import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const shellMocks = vi.hoisted(() => ({
    addPill: vi.fn(),
    addText: vi.fn(),
    drawButton: vi.fn(),
    drawPanel: vi.fn(),
    drawShellBackground: vi.fn(),
    nextProfile: null,
    nextCompleteResult: null,
}));

vi.mock('phaser', () => ({
    default: {
        Scene: class MockScene {
            constructor(settings = {}) { this.sceneKey = settings.key; }
        },
        Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
}));
vi.mock('../src/scenes/crosswordShellHelpers.js', () => shellMocks);
vi.mock('../src/game/crosswordDpi.js', () => ({ configureCrosswordCamera: vi.fn() }));
vi.mock('../src/repositories/CrosswordProgressRepository.js', () => ({
    CrosswordProgressRepository: class MockProgressRepository {
        constructor() {
            this.profile = shellMocks.nextProfile ?? {
                completed: {}, attempts: {}, coins: 0,
                inventory: { hints: 3, reviews: 1, fiftyFifty: 1 },
                currentPuzzleByTopic: {}, settings: { sound: true, music: true, reducedMotion: false },
            };
            shellMocks.nextProfile = null;
            this.completeResult = shellMocks.nextCompleteResult ?? { ok: true, code: 'completed', reward: 20 };
            shellMocks.nextCompleteResult = null;
            this.calls = {
                saveAttempt: vi.fn(), flush: vi.fn(() => 'saved'), completePuzzle: vi.fn(() => this.completeResult),
                completeDaily: vi.fn(() => this.completeResult), dispose: vi.fn(), clearAttempt: vi.fn(),
                clearDailyAttempt: vi.fn(), markModeTutorialSeen: vi.fn(), saveDailyAttempt: vi.fn(),
            };
            this.dailyRecords = {};
        }
        getProfile() { return this.profile; }
        getSettings() { return this.profile.settings ?? { sound: true, music: true, reducedMotion: false }; }
        saveSettings() { return true; }
        applyInventoryOperation() { return { ok: true }; }
        grantInventory() { return { ok: true }; }
        hasSeenModeTutorial() { return true; }
        markModeTutorialSeen(...args) { return this.calls.markModeTutorialSeen(...args); }
        getAttempt(id) { return this.profile.attempts[id] ?? null; }
        ensureDailyRecord(dateKey, puzzleId) { return this.dailyRecords[dateKey] ?? (this.dailyRecords[dateKey] = { puzzleId, completedAt: null }); }
        getDailyRecord(dateKey) { return this.dailyRecords[dateKey] ?? null; }
        saveAttempt(...args) { return this.calls.saveAttempt(...args); }
        saveDailyAttempt(...args) { return this.calls.saveDailyAttempt(...args); }
        flush(...args) { return this.calls.flush(...args); }
        completePuzzle(...args) { return this.calls.completePuzzle(...args); }
        completeDaily(...args) { return this.calls.completeDaily(...args); }
        clearAttempt(...args) { return this.calls.clearAttempt(...args); }
        clearDailyAttempt(...args) { return this.calls.clearDailyAttempt(...args); }
        dispose(...args) { return this.calls.dispose(...args); }
        getSaveStatus() { return 'saved'; }
    },
}));
vi.mock('../src/game/EconomyService.js', () => ({ EconomyService: class MockEconomyService {} }));

import { CrosswordGameScene } from '../src/scenes/CrosswordGameScene.js';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import { getPuzzleById } from '../src/data/crossword-content.js';
import { preloadRuntimeContent } from '../src/data/crossword-runtime-content.js';
import { AnalyticsTracker } from '../src/analytics/index.js';
import { resetCrosswordFunnelForTests } from '../src/analytics/index.js';
import { AnalyticsManager } from '../src/managers/AnalyticsManager.js';

function makeGameScene() {
    const scene = new CrosswordGameScene();
    scene.scene = { start: vi.fn() };
    scene.events = { once: vi.fn() };
    scene.drawTopBar = vi.fn();
    scene.createViews = vi.fn();
    scene.renderFromModel = vi.fn();
    scene.showModeTutorial = vi.fn();
    scene.attachPhysicalKeyboard = vi.fn();
    return scene;
}

function eventsNamed(name) {
    return AnalyticsManager.getAnalyticsEvents().filter((event) => event.name === name);
}

beforeAll(async () => {
    await preloadRuntimeContent();
});

beforeEach(() => {
    vi.clearAllMocks();
    resetCrosswordFunnelForTests();
    AnalyticsManager.setAnalyticsTracker(new AnalyticsTracker({ platform: 'web' }));
    globalThis.window = {
        devicePixelRatio: 1,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    };
    globalThis.document = {
        visibilityState: 'visible',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    };
});

afterEach(() => {
    vi.useRealTimers();
    delete globalThis.window;
    delete globalThis.document;
});

describe('BP-05B CrosswordGameScene funnel instrumentation', () => {
    it('emits one puzzle_start after initialization and does not duplicate it on shutdown', () => {
        const game = makeGameScene();
        game.create();
        expect(eventsNamed('puzzle_start')).toHaveLength(1);
        expect(eventsNamed('puzzle_start')[0].params).toMatchObject({
            puzzle_id: 'tutorial_ru', topic_id: 'tutorial', mode: 'definition', daily: false, resumed: false,
        });
        game.trackPuzzleStart();
        game.handleShutdown();
        expect(eventsNamed('puzzle_start')).toHaveLength(1);
    });

    it('marks a valid restored attempt resumed and emits exactly one start', () => {
        const definition = getPuzzleById('tutorial_ru');
        const savedModel = new QuotePuzzleModel(definition);
        savedModel.selectAnswer('q1');
        shellMocks.nextProfile = {
            completed: {},
            attempts: { tutorial_ru: { snapshot: savedModel.serialize(), updatedAt: 1 } },
            coins: 0,
            inventory: { hints: 3, reviews: 1, fiftyFifty: 1 },
            currentPuzzleByTopic: {},
            settings: { sound: true, music: true, reducedMotion: false },
        };
        const game = makeGameScene();
        game.create();
        expect(eventsNamed('puzzle_start')).toHaveLength(1);
        expect(eventsNamed('puzzle_start')[0].params.resumed).toBe(true);
        expect(eventsNamed('game_error')).toHaveLength(0);
    });

    it('reports controlled storage recovery once when a structurally invalid save is discarded', () => {
        shellMocks.nextProfile = {
            completed: {},
            attempts: { tutorial_ru: { snapshot: { schemaVersion: 999 }, updatedAt: 1 } },
            coins: 0,
            inventory: { hints: 3, reviews: 1, fiftyFifty: 1 },
            currentPuzzleByTopic: {},
            settings: { sound: true, music: true, reducedMotion: false },
        };
        const game = makeGameScene();
        game.create();
        expect(eventsNamed('puzzle_start')).toHaveLength(1);
        expect(eventsNamed('puzzle_start')[0].params.resumed).toBe(false);
        expect(eventsNamed('game_error')).toHaveLength(1);
        expect(eventsNamed('game_error')[0].params).toMatchObject({
            code: 'saved_attempt_invalid', area: 'storage', recoverable: true,
        });
        expect(eventsNamed('game_recovered')).toHaveLength(1);
        expect(eventsNamed('game_recovered')[0].params).toMatchObject({
            code: 'saved_attempt_invalid', area: 'storage', action: 'restore',
        });
        game.trackGameError({ code: 'saved_attempt_invalid', area: 'storage', recoverable: true, fingerprint: 'campaign-restore' });
        expect(eventsNamed('game_error')).toHaveLength(1);
    });

    it('emits hint/review/50-50 catalog events only after successful help transactions', () => {
        const game = makeGameScene();
        game.create();
        game.showReviewModal = vi.fn();
        for (const action of ['hint', 'review', 'fiftyFifty']) {
            game.lastHelpTapAt = 0;
            game.performHelp(action);
        }
        expect(eventsNamed('hint_use')).toHaveLength(1);
        expect(eventsNamed('hint_use')[0].params).toMatchObject({ puzzle_id: 'tutorial_ru', mode: 'definition' });
        expect(eventsNamed('review_use')).toHaveLength(1);
        expect(eventsNamed('fifty_fifty_use')).toHaveLength(1);
        expect(AnalyticsManager.getAnalyticsEvents().some(({ name }) => /^cross_/u.test(name))).toBe(false);
    });

    it('emits puzzle_complete only after a successful transaction and dedupes replay calls', () => {
        shellMocks.nextCompleteResult = { ok: true, code: 'completed', reward: 20 };
        const game = makeGameScene();
        game.create();
        const state = game.model.getState();
        game.recordCompletion(state);
        game.recordCompletion(state);
        expect(game.progressRepository.calls.completePuzzle).toHaveBeenCalledTimes(1);
        expect(eventsNamed('puzzle_complete')).toHaveLength(1);
        expect(eventsNamed('puzzle_complete')[0].params).toMatchObject({
            puzzle_id: 'tutorial_ru', mode: 'definition', daily: false, reward: 20,
        });
        expect(eventsNamed('puzzle_abandon')).toHaveLength(0);
    });

    it('does not emit puzzle_complete when the completion transaction fails', () => {
        shellMocks.nextCompleteResult = { ok: false, code: 'INVALID_COMPLETION' };
        const game = makeGameScene();
        game.create();
        game.recordCompletion(game.model.getState());
        expect(eventsNamed('puzzle_complete')).toHaveLength(0);
    });

    it('emits at most one abandon on Back and suppresses it after completion', () => {
        const game = makeGameScene();
        game.create();
        game.returnHome();
        game.handleShutdown();
        expect(eventsNamed('puzzle_abandon')).toHaveLength(1);
        expect(eventsNamed('puzzle_abandon')[0].params).toMatchObject({
            puzzle_id: 'tutorial_ru', progress_bucket: '0', daily: false,
        });

        const completed = makeGameScene();
        completed.create();
        completed.recordCompletion(completed.model.getState());
        completed.returnHome();
        completed.handleShutdown();
        expect(eventsNamed('puzzle_abandon')).toHaveLength(1);
    });

    it('keeps all funnel payloads free of answers, quotes, clues, saves, URLs and PII', () => {
        const game = makeGameScene();
        game.create();
        game.lastHelpTapAt = 0;
        game.performHelp('hint');
        game.recordCompletion(game.model.getState());
        const serialized = JSON.stringify(AnalyticsManager.getAnalyticsEvents());
        expect(serialized).not.toMatch(/"(?:answer|answers|clue|quote|save|snapshot|token|url|email|phone|title)"|https?:\/\//iu);
        for (const event of AnalyticsManager.getAnalyticsEvents()) {
            expect(event.schema_version).toBe(1);
            expect(event.event_id).toMatch(/^evt_/u);
            expect(Object.keys(event.params).length).toBeLessThanOrEqual(16);
        }
    });
});
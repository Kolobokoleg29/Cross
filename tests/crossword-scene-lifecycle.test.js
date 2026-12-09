import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const shellMocks = vi.hoisted(() => ({
    addPill: vi.fn(),
    addText: vi.fn(),
    drawButton: vi.fn(),
    drawPanel: vi.fn(),
    drawShellBackground: vi.fn(),
    ellipsizeTextToWidth: vi.fn(() => true),
    fitTextToWidth: vi.fn(() => true),
    repoInstances: [],
    nextProfile: null,
    nextModeTutorialSeen: true,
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
vi.mock('../src/platform/index.js', () => ({ platform: { notifyReady: vi.fn() } }));
vi.mock('../src/repositories/CrosswordProgressRepository.js', () => ({
    CrosswordProgressRepository: class MockProgressRepository {
        constructor() {
            this.profile = shellMocks.nextProfile ?? { completed: {}, attempts: {}, coins: 0, inventory: { hints: 3, reviews: 1 }, currentPuzzleByTopic: {} };
            shellMocks.nextProfile = null;
            this.modeTutorialSeen = shellMocks.nextModeTutorialSeen;
            shellMocks.nextModeTutorialSeen = true;
            this.calls = { saveAttempt: vi.fn(), flush: vi.fn(() => 'saved'), completePuzzle: vi.fn(), dispose: vi.fn(), clearAttempt: vi.fn(), markModeTutorialSeen: vi.fn() };
            this.dailyRecords = {};
            shellMocks.repoInstances.push(this);
        }
        getProfile() { return this.profile; }
        getSettings() { return this.profile.settings ?? { sound: true, music: true, reducedMotion: false }; }
        saveSettings() { return true; }
        applyInventoryOperation() { return { ok: true }; }
        grantInventory() { return { ok: true }; }
        hasSeenModeTutorial() { return this.modeTutorialSeen; }
        markModeTutorialSeen(...args) { this.modeTutorialSeen = true; return this.calls.markModeTutorialSeen(...args); }
        getAttempt(id) { return this.profile.attempts[id] ?? null; }
        ensureDailyRecord(dateKey, puzzleId) { return this.dailyRecords[dateKey] ?? (this.dailyRecords[dateKey] = { puzzleId, completedAt: null }); }
        getDailyRecord(dateKey) { return this.dailyRecords[dateKey] ?? null; }
        transact() { return { ok: true }; }
        saveAttempt(...args) { return this.calls.saveAttempt(...args); }
        flush(...args) { return this.calls.flush(...args); }
        completePuzzle(...args) { return this.calls.completePuzzle(...args); }
        clearAttempt(...args) { return this.calls.clearAttempt(...args); }
        dispose(...args) { return this.calls.dispose(...args); }
        getSaveStatus() { return 'saved'; }
    },
}));
vi.mock('../src/game/EconomyService.js', () => ({ EconomyService: class MockEconomyService {} }));

import { CrosswordHomeScene } from '../src/scenes/CrosswordHomeScene.js';
import { CrosswordGameScene } from '../src/scenes/CrosswordGameScene.js';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import { getPuzzleById } from '../src/data/crossword-content.js';
import { preloadRuntimeContent } from '../src/data/crossword-runtime-content.js';

function makeHomeScene() {
    const scene = Object.create(CrosswordHomeScene.prototype);
    scene.transitionStarted = false;
    scene.scene = { start: vi.fn() };
    scene.game = {
        canvas: {
            width: 610,
            height: 1356,
            getBoundingClientRect: () => ({ width: 610, height: 1356 }),
        },
    };
    scene.scale = { gameSize: { width: 610, height: 1356 } };
    scene.drawBrand = vi.fn();
    scene.drawHero = vi.fn();
    scene.drawDailyTools = vi.fn();
    scene.drawTutorialCard = vi.fn();
    scene.drawPrimaryAction = vi.fn();
    scene.drawPuzzleList = vi.fn();
    scene.drawFooter = vi.fn();
    scene.events = { once: vi.fn() };
    return scene;
}

function makeGameScene() {
    const scene = new CrosswordGameScene();
    scene.transitionStarted = false;
    scene.scene = { start: vi.fn() };
    scene.events = { once: vi.fn() };
    scene.drawTopBar = vi.fn();
    scene.createViews = vi.fn();
    scene.renderFromModel = vi.fn();
    scene.showModeTutorial = vi.fn();
    scene.attachPhysicalKeyboard = vi.fn();
    return scene;
}

describe('restart-safe navigation guards for Phaser scene reuse', () => {
    beforeEach(() => {
        vi.clearAllMocks();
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
        shellMocks.repoInstances.length = 0;
    });

    afterEach(() => {
        vi.useRealTimers();
        delete globalThis.window;
        delete globalThis.document;
    });

    beforeAll(async () => {
        await preloadRuntimeContent();
    });

    it('allows another Home → Game after the same Home scene instance is re-entered', () => {
        const home = makeHomeScene();

        // First visit: Home -> Game, then return to the already-created Home instance.
        home.create();
        home.openGame();
        home.openGame();
        expect(home.scene.start).toHaveBeenCalledTimes(1);
        expect(home.scene.start).toHaveBeenLastCalledWith('CrosswordGameScene', { puzzleId: 'tutorial_ru' });

        // Phaser reuses the instance and calls create() again on scene.start().
        home.create();
        home.openGame();
        home.openGame();
        expect(home.scene.start).toHaveBeenCalledTimes(2);
        expect(home.scene.start).toHaveBeenLastCalledWith('CrosswordGameScene', { puzzleId: 'tutorial_ru' });
    });

    it('prioritizes a returned current-puzzle attempt over stale Home-instance selection and offers Continue', () => {
        shellMocks.nextProfile = {
            completed: { tutorial_ru: { completedAt: 1, bestMistakes: 0, bestTimeMs: 0, rewardClaimed: true } },
            attempts: { 'nature-definition-01': { snapshot: {}, updatedAt: 2, metadata: { topic: 'nature', topicId: 'nature' } } },
            currentPuzzleByTopic: { nature: 'nature-definition-01' },
            coins: 0, inventory: { hints: 3, reviews: 1 },
        };
        const home = makeHomeScene();
        home.selectedPuzzleId = 'tutorial_ru';
        home.create();
        expect(home.progression.current.id).toBe('nature-definition-01');
        expect(home.selectedPuzzleId).toBe('nature-definition-01');

        shellMocks.drawButton.mockReturnValue({ graphics: {}, text: { text: 'Продолжить' }, zone: {} });
        home.drawPrimaryAction = CrosswordHomeScene.prototype.drawPrimaryAction;
        home.drawPrimaryAction();
        expect(shellMocks.drawButton.mock.calls.at(-1)[1].label).toBe('Продолжить · Уровень 1');
    });

    it('removes the physical keyboard listener on shutdown', () => {
        const game = Object.create(CrosswordGameScene.prototype);
        const keyboard = { on: vi.fn(), off: vi.fn() };
        game.input = { keyboard };
        game.quoteView = { destroy: vi.fn() };
        game.answerRowsView = { destroy: vi.fn() };
        game.cluePanel = { destroy: vi.fn() };
        game.keyboard = { destroy: vi.fn() };
        game.statusText = { destroy: vi.fn() };

        game.attachPhysicalKeyboard();
        const handler = keyboard.on.mock.calls[0][1];
        expect(keyboard.on).toHaveBeenCalledWith('keydown', handler);
        game.handleShutdown();
        expect(keyboard.off).toHaveBeenCalledWith('keydown', handler);
        expect(game.quoteView.destroy).toHaveBeenCalledTimes(1);
        expect(game.keyboard.destroy).toHaveBeenCalledTimes(1);
    });

    it('gates first-use mode input until close, then persists only that mode flag', () => {
        shellMocks.nextModeTutorialSeen = false;
        const game = makeGameScene();
        game.create();
        expect(game.inputEnabled).toBe(false);
        expect(game.canAcceptInput()).toBe(false);
        expect(game.showModeTutorial).toHaveBeenCalledTimes(1);
        const close = vi.fn();
        game.modeTutorialCard = { destroy: close };
        game.closeModeTutorial();
        expect(close).toHaveBeenCalledTimes(1);
        expect(game.progressRepository.calls.markModeTutorialSeen).toHaveBeenCalledWith('definition');
        expect(game.progressRepository.hasSeenModeTutorial()).toBe(true);
        expect(game.inputEnabled).toBe(true);
        expect(game.canAcceptInput()).toBe(true);
    });

    it('restores a valid wrong-letter attempt instead of treating model wrong-cell feedback as invalid', () => {
        const definition = getPuzzleById('tutorial_ru');
        const savedModel = new QuotePuzzleModel(definition);
        savedModel.selectCell('q1', 0);
        savedModel.inputLetter('А');
        shellMocks.nextProfile = { completed: {}, attempts: { tutorial_ru: { snapshot: savedModel.serialize(), updatedAt: 1 } } };
        const game = makeGameScene();
        game.create();
        expect(game.model.getState().entries.q1[0]).toMatchObject({ entered: 'А', wrong: true });
        expect(game.model.getState().mistakes).toBe(1);
        expect(game.progressRepository.calls.clearAttempt).not.toHaveBeenCalled();
    });

    it('starts a completed replay fresh and discards a structurally invalid snapshot', () => {
        shellMocks.nextProfile = { completed: { tutorial_ru: { rewardClaimed: true } }, attempts: { tutorial_ru: { snapshot: {} } } };
        const replay = makeGameScene();
        replay.create();
        expect(replay.model.getState().levelComplete).toBe(false);
        expect(replay.model.getState().entries.q1.every(({ entered }) => entered === null)).toBe(true);
        expect(replay.progressRepository.calls.clearAttempt).toHaveBeenCalledWith('tutorial_ru');

        const definition = getPuzzleById('tutorial_ru');
        const invalid = new QuotePuzzleModel(definition).serialize();
        invalid.schemaVersion = 999;
        shellMocks.nextProfile = { completed: {}, attempts: { tutorial_ru: { snapshot: invalid, updatedAt: 2 } } };
        const recovered = makeGameScene();
        recovered.create();
        expect(recovered.model.getState().entries.q1.every(({ entered }) => entered === null)).toBe(true);
        expect(recovered.progressRepository.calls.clearAttempt).toHaveBeenCalledWith('tutorial_ru');
    });

    it('keeps physical Enter available while the on-screen keyboard is hidden', () => {
        const game = makeGameScene();
        game.create();
        game.keyboardVisible = false;
        expect(game.model.getState().selectedAnswerId).toBe('q1');
        game.selectNextAnswer();
        expect(game.model.getState().selectedAnswerId).toBe('q1');
        game.selectNextAnswer({ physical: true });
        expect(game.model.getState().selectedAnswerId).toBe('q2');
    });

    it('debounces snapshot writes by 300 ms and flushes once on Back before shutdown', () => {
        vi.useFakeTimers();
        const game = makeGameScene();
        game.create();
        const repo = game.progressRepository;
        game.selectAnswer('q2');
        expect(repo.calls.saveAttempt).not.toHaveBeenCalled();
        vi.advanceTimersByTime(299);
        expect(repo.calls.saveAttempt).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(repo.calls.saveAttempt).toHaveBeenCalledTimes(1);
        expect(repo.calls.saveAttempt.mock.calls[0][1]).toMatchObject({ selectedAnswerId: 'q2' });

        game.selectAnswer('q3');
        game.returnHome();
        expect(repo.calls.saveAttempt).toHaveBeenCalledTimes(2);
        expect(repo.calls.saveAttempt.mock.calls[1][1]).toMatchObject({ selectedAnswerId: 'q3' });
        game.handleShutdown();
        expect(repo.calls.saveAttempt).toHaveBeenCalledTimes(2);
        expect(repo.calls.dispose).toHaveBeenCalledTimes(1);
    });

    it('flushes pagehide and hidden visibilitychange, then detaches lifecycle listeners', () => {
        const game = makeGameScene();
        game.create();
        const repo = game.progressRepository;
        game.selectAnswer('q2');
        const pagehide = globalThis.window.addEventListener.mock.calls.find(([type]) => type === 'pagehide')[1];
        pagehide();
        expect(repo.calls.saveAttempt).toHaveBeenCalledTimes(1);
        game.selectAnswer('q3');
        globalThis.document.visibilityState = 'hidden';
        const visibility = globalThis.document.addEventListener.mock.calls.find(([type]) => type === 'visibilitychange')[1];
        visibility();
        expect(repo.calls.saveAttempt).toHaveBeenCalledTimes(2);
        game.handleShutdown();
        expect(globalThis.window.removeEventListener).toHaveBeenCalledWith('pagehide', game.pageHideHandler);
        expect(globalThis.document.removeEventListener).toHaveBeenCalledWith('visibilitychange', game.visibilityHandler);
    });

    it('does not accumulate persistence listeners or duplicate saves over five scene re-entries', () => {
        vi.useFakeTimers();
        const game = makeGameScene();
        const repos = [];
        for (let cycle = 0; cycle < 5; cycle += 1) {
            game.create();
            repos.push(game.progressRepository);
            game.selectAnswer('q2');
            game.returnHome();
            game.handleShutdown();
        }
        expect(repos).toHaveLength(5);
        for (const repo of repos) {
            expect(repo.calls.saveAttempt).toHaveBeenCalledTimes(1);
            expect(repo.calls.dispose).toHaveBeenCalledTimes(1);
        }
        expect(globalThis.window.addEventListener).toHaveBeenCalledTimes(5);
        expect(globalThis.window.removeEventListener).toHaveBeenCalledTimes(5);
        expect(globalThis.document.addEventListener).toHaveBeenCalledTimes(5);
        expect(globalThis.document.removeEventListener).toHaveBeenCalledTimes(5);
    });

    it('formats review error counts with Russian singular, paucal and plural forms including 11–14', () => {
        const cases = [[1, '1 ошибка'], [2, '2 ошибки'], [4, '4 ошибки'], [5, '5 ошибок'], [11, '11 ошибок'], [12, '12 ошибок'], [14, '14 ошибок'], [21, '21 ошибка']];
        for (const [count, expected] of cases) {
            const game = Object.create(CrosswordGameScene.prototype);
            game.showInfoModal = vi.fn();
            game.showReviewModal({ errors: Array.from({ length: count }, () => ({ code: 'WRONG_LETTER' })) });
            expect(game.showInfoModal).toHaveBeenCalledWith('Некоторые слова некорректны', expect.stringContaining(expected));
        }
    });

    it('guards 50/50 disabled letters on physical keyboard input while retaining required letters', () => {
        const game = Object.create(CrosswordGameScene.prototype);
        const puzzle = { id: 'physical-5050', answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks: [] }], quoteCells: [{ symbol: 1 }, { symbol: 2 }, { symbol: 3 }] };
        game.model = new QuotePuzzleModel(puzzle);
        game.model.selectAnswer('a1');
        game.model.applyFiftyFifty('a1');
        game.inputEnabled = true;
        game.transitionStarted = false;
        game.modalOpen = false;
        game.keyboardVisible = true;
        game.recordInput = vi.fn();
        game.scheduleAttemptSave = vi.fn();
        game.renderFromModel = vi.fn();
        game.handlePhysicalKey({ key: 'А', preventDefault: vi.fn() });
        expect(game.model.getState().entries.a1[0].entered).toBeNull();
        expect(game.recordInput).not.toHaveBeenCalled();
        game.handlePhysicalKey({ key: 'К', preventDefault: vi.fn() });
        expect(game.model.getState().entries.a1[0]).toMatchObject({ entered: 'К', correct: true });
        expect(game.recordInput).toHaveBeenCalledTimes(1);
    });

    it('allows another Game → Home after the same Game scene instance is re-entered', () => {
        const game = makeGameScene();

        game.create();
        game.returnHome();
        game.returnHome();
        expect(game.scene.start).toHaveBeenCalledTimes(1);
        expect(game.scene.start).toHaveBeenLastCalledWith('CrosswordHomeScene');

        // Re-enter the same Phaser instance and ensure its back action is live again.
        game.create();
        game.returnHome();
        game.returnHome();
        expect(game.scene.start).toHaveBeenCalledTimes(2);
        expect(game.scene.start).toHaveBeenLastCalledWith('CrosswordHomeScene');
    });
});

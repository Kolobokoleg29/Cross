import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const shellMocks = vi.hoisted(() => ({
    addPill: vi.fn(),
    addText: vi.fn(),
    drawButton: vi.fn(),
    drawPanel: vi.fn(),
    drawShellBackground: vi.fn(),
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

import { CrosswordHomeScene } from '../src/scenes/CrosswordHomeScene.js';
import { CrosswordGameScene } from '../src/scenes/CrosswordGameScene.js';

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
    scene.drawTutorialCard = vi.fn();
    scene.drawPrimaryAction = vi.fn();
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
    scene.attachPhysicalKeyboard = vi.fn();
    return scene;
}

describe('restart-safe navigation guards for Phaser scene reuse', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        globalThis.window = { devicePixelRatio: 1 };
    });

    afterEach(() => {
        delete globalThis.window;
    });

    it('allows another Home → Game after the same Home scene instance is re-entered', () => {
        const home = makeHomeScene();

        // First visit: Home -> Game, then return to the already-created Home instance.
        home.create();
        home.openGame();
        home.openGame();
        expect(home.scene.start).toHaveBeenCalledTimes(1);
        expect(home.scene.start).toHaveBeenLastCalledWith('CrosswordGameScene');

        // Phaser reuses the instance and calls create() again on scene.start().
        home.create();
        home.openGame();
        home.openGame();
        expect(home.scene.start).toHaveBeenCalledTimes(2);
        expect(home.scene.start).toHaveBeenLastCalledWith('CrosswordGameScene');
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

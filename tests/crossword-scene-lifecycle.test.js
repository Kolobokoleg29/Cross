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
    const scene = Object.create(CrosswordGameScene.prototype);
    scene.transitionStarted = false;
    scene.scene = { start: vi.fn() };
    scene.drawTopBar = vi.fn();
    scene.drawReservedZone = vi.fn();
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

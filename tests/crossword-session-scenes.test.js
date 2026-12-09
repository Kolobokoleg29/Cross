import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
    tracker: null,
    platform: null,
}));

vi.mock('phaser', () => ({
    default: {
        Scene: class MockScene {
            constructor(settings = {}) { this.sceneKey = settings.key; }
        },
        Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    },
}));
vi.mock('../src/scenes/crosswordShellHelpers.js', () => ({
    addText: vi.fn(),
    drawPanel: vi.fn(),
    drawShellBackground: vi.fn(),
}));
vi.mock('../src/game/crosswordDpi.js', () => ({ configureCrosswordCamera: vi.fn() }));
vi.mock('../src/repositories/CrosswordProgressRepository.js', () => ({
    CrosswordProgressRepository: class MockProgressRepository {
        getProfile() { return profile(); }
        getSettings() { return { sound: true, music: true, reducedMotion: false }; }
        getAttempt() { return null; }
        getDailyRecord() { return null; }
        ensureDailyRecord(_dateKey, puzzleId) { return { puzzleId, completedAt: null }; }
        transact() { return { ok: true }; }
        dispose() {}
    },
}));
vi.mock('../src/platform/index.js', () => {
    const platform = {
        platform: 'web',
        init: vi.fn(async () => true),
        notifyReady: vi.fn(),
        trackEvent: (...args) => hoisted.tracker.trackEvent(...args),
        trackEventOnce: (...args) => hoisted.tracker.trackEventOnce(...args),
    };
    hoisted.platform = platform;
    return { platform };
});

import { AnalyticsTracker, resetCrosswordFunnelForTests } from '../src/analytics/index.js';
import { CrosswordHomeScene } from '../src/scenes/CrosswordHomeScene.js';
import { CrosswordBootScene } from '../src/scenes/CrosswordBootScene.js';
import { CrosswordPreloadScene } from '../src/scenes/CrosswordPreloadScene.js';

const profile = () => ({
    completed: {}, attempts: {}, coins: 0,
    inventory: { hints: 3, reviews: 1, fiftyFifty: 0 },
    currentPuzzleByTopic: {}, settings: { sound: true, music: true, reducedMotion: false },
});

function makeHomeScene() {
    const scene = Object.create(CrosswordHomeScene.prototype);
    scene.transitionStarted = false;
    scene.scene = { start: vi.fn() };
    scene.game = { canvas: { getBoundingClientRect: () => ({ width: 610, height: 1356 }) } };
    scene.scale = { gameSize: { width: 610, height: 1356 } };
    scene.drawBrand = vi.fn();
    scene.drawHero = vi.fn();
    scene.drawDailyTools = vi.fn();
    scene.drawTutorialCard = vi.fn();
    scene.drawPrimaryAction = vi.fn();
    scene.drawPuzzleList = vi.fn();
    scene.drawFooter = vi.fn();
    scene.events = { once: vi.fn() };
    scene.repository = {
        getProfile: profile,
        getSettings: () => profile().settings,
        getAttempt: () => null,
        getDailyRecord: () => null,
        ensureDailyRecord: (_dateKey, puzzleId) => ({ puzzleId, completedAt: null }),
        dispose: vi.fn(),
    };
    return scene;
}

beforeEach(() => {
    vi.clearAllMocks();
    resetCrosswordFunnelForTests();
    hoisted.tracker = new AnalyticsTracker({ platform: 'web' });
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

function eventsNamed(name) {
    return hoisted.tracker.getEvents().filter((event) => event.name === name);
}

describe('BP-05B Home session lifecycle', () => {
    it('starts once after Home is ready and ends on the page terminal path', () => {
        const home = makeHomeScene();
        home.create();
        home.create();
        expect(eventsNamed('session_start')).toHaveLength(1);
        expect(eventsNamed('session_start')[0].params).toMatchObject({ entry: 'home', platform: 'web', app_version: '1.0.0' });

        const pagehide = globalThis.window.addEventListener.mock.calls.find(([type]) => type === 'pagehide')[1];
        pagehide();
        expect(eventsNamed('session_end')).toHaveLength(1);
        expect(eventsNamed('session_end')[0].params.reason).toBe('pagehide');
    });
});

describe('BP-05B controlled boot/preload errors and recovery', () => {
    it('reports platform init failure and the offline continuation without raw errors', async () => {
        hoisted.platform.init = vi.fn().mockRejectedValue(new Error('private SDK detail'));
        const boot = Object.create(CrosswordBootScene.prototype);
        boot.transitionStarted = false;
        boot.sys = { isActive: () => true };
        boot.scene = { start: vi.fn() };
        await boot.initializePlatform();
        expect(eventsNamed('game_error')).toHaveLength(1);
        expect(eventsNamed('game_error')[0].params).toMatchObject({
            code: 'platform_init_unavailable', area: 'platform', recoverable: true,
        });
        expect(eventsNamed('game_recovered')).toHaveLength(1);
        expect(eventsNamed('game_recovered')[0].params).toMatchObject({
            code: 'platform_init_unavailable', area: 'platform', action: 'continue',
        });
        expect(JSON.stringify(hoisted.tracker.getEvents())).not.toContain('private SDK detail');
        expect(boot.scene.start).toHaveBeenCalledWith('CrosswordPreloadScene');
    });

    it('reports asset fallback once per failed key and recovery before Home', () => {
        const preload = Object.create(CrosswordPreloadScene.prototype);
        let loadError;
        preload.load = {
            on: vi.fn((type, handler) => { if (type === 'loaderror') loadError = handler; }),
            once: vi.fn(),
            image: vi.fn(),
            audio: vi.fn(),
        };
        preload.cameras = { main: { setBackgroundColor: vi.fn() } };
        preload.add = {
            graphics: () => ({
                clear: vi.fn().mockReturnThis(),
                fillGradientStyle: vi.fn().mockReturnThis(),
                fillRect: vi.fn().mockReturnThis(),
                fillStyle: vi.fn().mockReturnThis(),
                fillRoundedRect: vi.fn().mockReturnThis(),
            }),
        };
        preload.time = { delayedCall: vi.fn(() => ({ remove: vi.fn() })) };
        preload.events = { once: vi.fn() };
        preload.scene = { start: vi.fn() };
        preload.preload();
        loadError({ key: 'Hint' });
        loadError({ key: 'Hint' });
        expect(eventsNamed('game_error')).toHaveLength(1);
        expect(eventsNamed('game_error')[0].params).toMatchObject({ code: 'asset_missing', area: 'assets' });
        preload.openHome();
        expect(eventsNamed('game_recovered')).toHaveLength(1);
        expect(eventsNamed('game_recovered')[0].params).toMatchObject({
            code: 'asset_missing', area: 'assets', action: 'fallback',
        });
        expect(preload.scene.start).toHaveBeenCalledWith('CrosswordHomeScene');
    });
});
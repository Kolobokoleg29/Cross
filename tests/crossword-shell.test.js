import { describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { CROSSWORD_CANVAS, SHELL_LAYOUT } from '../src/game/crosswordShellLayout.js';
import { applyHighDpiBackingStore, configureCrosswordCamera, normalizeCrosswordDpr } from '../src/game/crosswordDpi.js';
import { createReadyNotifier, initializePlatformWithFallback } from '../src/game/crosswordRuntime.js';

const readSource = (path) => readFile(new URL(path, import.meta.url), 'utf8');

describe('T-202 portrait shell foundation', () => {
    it('uses the specified logical portrait canvas and separates reserved game zones', () => {
        expect(CROSSWORD_CANVAS).toEqual({ width: 610, height: 1356 });
        const { quote, answers, clue, keyboard, actions } = SHELL_LAYOUT.game;
        const bottom = (zone) => zone.y + zone.height / 2;
        const top = (zone) => zone.y - zone.height / 2;
        expect(bottom(quote)).toBeLessThan(top(answers));
        expect(bottom(answers)).toBeLessThan(top(clue));
        expect(bottom(clue)).toBeLessThan(top(keyboard));
        expect(bottom(keyboard)).toBeLessThan(actions.y);
    });

    it('sets a DPR2 physical backing store while preserving logical game size and refreshing input scale', () => {
        const refresh = vi.fn();
        const game = {
            canvas: { width: 610, height: 1356 },
            scale: {
                gameSize: { width: 610, height: 1356 },
                baseSize: {
                    width: 610,
                    height: 1356,
                    setSize(width, height) { this.width = width; this.height = height; },
                },
                refresh,
            },
        };
        const metrics = applyHighDpiBackingStore(game, 2);
        expect(game.canvas).toMatchObject({ width: 1220, height: 2712 });
        expect(game.scale.gameSize).toEqual({ width: 610, height: 1356 });
        expect(game.scale.baseSize).toMatchObject({ width: 1220, height: 2712 });
        expect(metrics).toMatchObject({ dpr: 2, logicalWidth: 610, logicalHeight: 1356, backingWidth: 1220, backingHeight: 2712 });
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it('prepares physical base size before Phaser creates its canvas', () => {
        const refresh = vi.fn();
        const game = {
            canvas: null,
            scale: {
                gameSize: { width: 610, height: 1356 },
                baseSize: {
                    width: 610,
                    height: 1356,
                    setSize(width, height) { this.width = width; this.height = height; },
                },
                refresh,
            },
        };
        const metrics = applyHighDpiBackingStore(game, 2);
        expect(game.scale.baseSize).toMatchObject({ width: 1220, height: 2712 });
        expect(metrics).toMatchObject({ backingWidth: 1220, backingHeight: 2712 });
        expect(refresh).not.toHaveBeenCalled();
    });

    it('configures the scene camera with physical viewport and logical world zoom', () => {
        const camera = {
            setViewport: vi.fn().mockReturnThis(),
            setZoom: vi.fn().mockReturnThis(),
            setScroll: vi.fn().mockReturnThis(),
        };
        const dpr = configureCrosswordCamera({
            scale: { gameSize: { width: 610, height: 1356 }, baseSize: { width: 1220, height: 2712 } },
            cameras: { main: camera },
        });
        expect(dpr).toBe(2);
        expect(camera.setViewport).toHaveBeenCalledWith(0, 0, 1220, 2712);
        expect(camera.setZoom).toHaveBeenCalledWith(2);
        expect(camera.setScroll).toHaveBeenCalledWith(-305, -678);

        const standardCamera = {
            setViewport: vi.fn().mockReturnThis(),
            setZoom: vi.fn().mockReturnThis(),
            setScroll: vi.fn().mockReturnThis(),
        };
        configureCrosswordCamera({
            scale: { gameSize: { width: 610, height: 1356 }, baseSize: { width: 610, height: 1356 } },
            cameras: { main: standardCamera },
        });
        expect(standardCamera.setViewport).not.toHaveBeenCalled();
        expect(standardCamera.setZoom).not.toHaveBeenCalled();
        expect(standardCamera.setScroll).not.toHaveBeenCalled();
    });

    it('normalizes rendering DPR to the supported one-to-two range', () => {
        expect(normalizeCrosswordDpr(1)).toBe(1);
        expect(normalizeCrosswordDpr(2)).toBe(2);
        expect(normalizeCrosswordDpr(3)).toBe(2);
        expect(normalizeCrosswordDpr(0)).toBe(1);
    });

    it('wires high-DPI backing setup before renderer creation via Phaser preBoot', async () => {
        const source = await readSource('../src/main.js');
        expect(source).toContain('game.scale.preBoot = () =>');
        expect(source).toContain('applyHighDpiBackingStore(game, window.devicePixelRatio || 1)');
        expect(source).not.toMatch(/resolution:\s*Math\.min/);
    });

    it('guards platform.notifyReady so Home and returning Home can send it once only', () => {
        const notifyReady = vi.fn();
        const ready = createReadyNotifier(notifyReady);
        expect(ready()).toBe(true);
        expect(ready()).toBe(false);
        expect(ready()).toBe(false);
        expect(notifyReady).toHaveBeenCalledTimes(1);
    });

    it('accepts platform initialization and safely reports rejection or timeout', async () => {
        await expect(initializePlatformWithFallback({ init: async () => true }, 30))
            .resolves.toEqual({ initialized: true });
        await expect(initializePlatformWithFallback({ init: async () => { throw new Error('offline'); } }, 30))
            .resolves.toMatchObject({ initialized: false, error: expect.any(Error) });
        await expect(initializePlatformWithFallback({ init: () => new Promise(() => {}) }, 5))
            .resolves.toEqual({ initialized: false, timedOut: true });
    });

    it('registers only the five Crossword scenes in the active entry point', async () => {
        const source = await readSource('../src/main.js');
        const activeSceneList = source.match(/scene:\s*\[([\s\S]*?)\]/);
        expect(activeSceneList).not.toBeNull();
        expect(activeSceneList[1].match(/Crossword\w+Scene/g)).toEqual([
            'CrosswordBootScene',
            'CrosswordPreloadScene',
            'CrosswordHomeScene',
            'CrosswordGameScene',
            'CrosswordFactScene',
        ]);
        expect(source).not.toMatch(/from ['"].*\/(BootScene|PreloadScene|MenuScene|GameScene|MapScene)\.js/);
        expect(source).not.toMatch(/loadPlatformSdk|AnalyticsManager|eventBus|DailyQuestsManager/);
    });

    it('preloads only a whitelisted crossword asset and has a vector fallback', async () => {
        const source = await readSource('../src/scenes/CrosswordPreloadScene.js');
        expect(source).toContain("OPTIONAL_ASSETS = Object.freeze(['BackButtonIcon'");
        expect(source).toContain("AUDIO_ASSETS = Object.freeze(['tile_select'");
        expect(source).toContain('getCrosswordAssetPath(key)');
        expect(source).toContain('using vector fallback');
        expect(source).not.toMatch(/dictionary|WordWheel|VictoryModal|levels\.json/i);
    });

    it('routes accepted production completion from Game to Fact while Home remains the launch scene', async () => {
        const [home, game, fact] = await Promise.all([
            readSource('../src/scenes/CrosswordHomeScene.js'),
            readSource('../src/scenes/CrosswordGameScene.js'),
            readSource('../src/scenes/CrosswordFactScene.js'),
        ]);
        expect(home).not.toContain("scene.start('CrosswordFactScene')");
        expect(game).toContain("startCrosswordScene(this, 'CrosswordFactScene'");
        expect(game).toContain('completePuzzle');
        expect(fact).toContain("'Поздравляем!'");
        expect(home.match(/\(\) => platform\.notifyReady\(\)/g)).toHaveLength(1);
        expect(home).toContain('createReadyNotifier');
    });
});

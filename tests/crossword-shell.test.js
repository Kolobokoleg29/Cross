import { describe, expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { CROSSWORD_CANVAS, SHELL_LAYOUT } from '../src/game/crosswordShellLayout.js';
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
        const activeSceneList = source.match(/scene:\s*\[([\s\S]*?)\],\s*\};/);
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
        expect(source).toContain("OPTIONAL_ASSETS = Object.freeze(['BackButtonIcon'])");
        expect(source).toContain('getCrosswordAssetPath(key)');
        expect(source).toContain('using vector fallback');
        expect(source).not.toMatch(/dictionary|WordWheel|VictoryModal|levels\.json/i);
    });

    it('keeps the Fact scene registered without routing to it from the shell', async () => {
        const [home, game] = await Promise.all([
            readSource('../src/scenes/CrosswordHomeScene.js'),
            readSource('../src/scenes/CrosswordGameScene.js'),
        ]);
        expect(home + game).not.toContain("scene.start('CrosswordFactScene')");
        expect(home.match(/\(\) => platform\.notifyReady\(\)/g)).toHaveLength(1);
        expect(home).toContain('createReadyNotifier');
    });
});

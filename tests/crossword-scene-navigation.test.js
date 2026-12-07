import { describe, expect, it, vi } from 'vitest';
import { startCrosswordScene, enterCrosswordScene } from '../src/scenes/crosswordSceneNavigation.js';

describe('reduced-motion scene navigation', () => {
    it('skips fades when reduced motion is saved and routes immediately', () => {
        const scene = {
            repository: { getSettings: () => ({ reducedMotion: true }) },
            scene: { start: vi.fn() },
            cameras: { main: { fadeOut: vi.fn(), fadeIn: vi.fn(), once: vi.fn() } },
        };
        expect(startCrosswordScene(scene, 'Fact', { puzzleId: 'sample' })).toBe(false);
        expect(scene.scene.start).toHaveBeenCalledWith('Fact', { puzzleId: 'sample' });
        expect(scene.cameras.main.fadeOut).not.toHaveBeenCalled();
        expect(enterCrosswordScene(scene)).toBe(false);
        expect(scene.cameras.main.fadeIn).not.toHaveBeenCalled();
    });

    it('uses a short transition when reduced motion is off', () => {
        const scene = {
            repository: { getSettings: () => ({ reducedMotion: false }) },
            scene: { start: vi.fn() },
            cameras: { main: { fadeOut: vi.fn(), fadeIn: vi.fn(), once: vi.fn((event, callback) => { scene.callback = callback; }) } },
        };
        expect(startCrosswordScene(scene, 'Game')).toBe(true);
        expect(scene.cameras.main.fadeOut).toHaveBeenCalledWith(150, 12, 18, 34);
        scene.callback();
        expect(scene.scene.start).toHaveBeenCalledWith('Game');
        expect(enterCrosswordScene(scene)).toBe(true);
        expect(scene.cameras.main.fadeIn).toHaveBeenCalledWith(150, 12, 18, 34);
    });
});

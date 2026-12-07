import Phaser from 'phaser';
import { CROSSWORD_CANVAS } from './game/crosswordShellLayout.js';
import { applyHighDpiBackingStore } from './game/crosswordDpi.js';
import { setShellDiagnostic } from './game/crosswordRuntime.js';
import { CrosswordBootScene } from './scenes/CrosswordBootScene.js';
import { CrosswordPreloadScene } from './scenes/CrosswordPreloadScene.js';
import { CrosswordHomeScene } from './scenes/CrosswordHomeScene.js';
import { CrosswordGameScene } from './scenes/CrosswordGameScene.js';
import { CrosswordFactScene } from './scenes/CrosswordFactScene.js';

const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: CROSSWORD_CANVAS.width,
    height: CROSSWORD_CANVAS.height,
    backgroundColor: '#0c1222',
    input: { activePointers: 2 },
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [
        CrosswordBootScene,
        CrosswordPreloadScene,
        CrosswordHomeScene,
        CrosswordGameScene,
        CrosswordFactScene,
    ],
    callbacks: {
        preBoot(game) {
            // Phaser parses the logical ScaleManager size immediately after this callback.
            // Wrap that parse so baseSize is DPR-scaled before Phaser creates the renderer.
            const scalePreBoot = game.scale.preBoot.bind(game.scale);
            game.scale.preBoot = () => {
                scalePreBoot();
                const backing = applyHighDpiBackingStore(game, window.devicePixelRatio || 1);
                setShellDiagnostic({
                    dpr: backing.dpr,
                    logicalCanvas: [backing.logicalWidth, backing.logicalHeight],
                    canvasBacking: [backing.backingWidth, backing.backingHeight],
                });
            };
        },
    },
};

setShellDiagnostic({
    scene: 'starting',
    canvas: `${CROSSWORD_CANVAS.width}x${CROSSWORD_CANVAS.height}`,
    devicePixelRatio: window.devicePixelRatio || 1,
    registeredScenes: [
        'CrosswordBootScene',
        'CrosswordPreloadScene',
        'CrosswordHomeScene',
        'CrosswordGameScene',
        'CrosswordFactScene',
    ],
    notifyReadyCount: 0,
});

const game = new Phaser.Game(config);
if (import.meta.env.DEV) window.__WORD_CROSS_GAME__ = game;
game.events.once(Phaser.Core.Events.BOOT, () => {
    requestAnimationFrame(() => {
        const cssRect = game.canvas.getBoundingClientRect();
        setShellDiagnostic({ canvasCss: [cssRect.width, cssRect.height] });
    });
});

function tryResumeAudio() {
    const context = game.sound?.context;
    if (!context || context.state !== 'suspended' || typeof context.resume !== 'function') return;
    Promise.resolve(context.resume()).catch(() => {
        // Audio is optional in the shell; do not turn an unlock failure into a boot failure.
    });
}

// No autoplay: try to unlock only after a real user gesture.
document.addEventListener('pointerdown', tryResumeAudio, { once: true, passive: true });
game.events.on('resume', tryResumeAudio);
game.events.on('visible', tryResumeAudio);

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tryResumeAudio();
});

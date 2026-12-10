import Phaser from 'phaser';
import { CROSSWORD_CANVAS } from './game/crosswordShellLayout.js';
import { applyHighDpiBackingStore } from './game/crosswordDpi.js';
import { setShellDiagnostic } from './game/crosswordRuntime.js';
import { registerWebOfflineWorker } from './offline/registerWebOffline.js';
import { CrosswordBootScene } from './scenes/CrosswordBootScene.js';
import { CrosswordPreloadScene } from './scenes/CrosswordPreloadScene.js';
import { CrosswordHomeScene } from './scenes/CrosswordHomeScene.js';
import { CrosswordGameScene } from './scenes/CrosswordGameScene.js';
import { CrosswordFactScene } from './scenes/CrosswordFactScene.js';
import { ReferenceUiLabScene } from './scenes/ReferenceUiLabScene.js';

const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: CROSSWORD_CANVAS.width,
    height: CROSSWORD_CANVAS.height,
    backgroundColor: '#eaf0f7',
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
        ReferenceUiLabScene,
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
        'ReferenceUiLabScene',
    ],
    notifyReadyCount: 0,
});

const game = new Phaser.Game(config);
void registerWebOfflineWorker();
if (import.meta.env.DEV) window.__WORD_CROSS_GAME__ = game;
game.events.once(Phaser.Core.Events.BOOT, () => {
    requestAnimationFrame(() => {
        const cssRect = game.canvas.getBoundingClientRect();
        setShellDiagnostic({ canvasCss: [cssRect.width, cssRect.height] });
    });
});

// The controller is created by the first gameplay scene. Remember an earlier
// Home tap so optional music can start only after that real user gesture.
game.__crosswordAudioPendingGesture = false;
const unlockAudioAfterGesture = () => {
    game.__crosswordAudioPendingGesture = true;
    game.__crosswordAudioController?.unlockFromGesture();
};
document.addEventListener('pointerdown', unlockAudioAfterGesture, { once: true, capture: true, passive: true });
game.events.once(Phaser.Core.Events.DESTROY, () => document.removeEventListener('pointerdown', unlockAudioAfterGesture, true));

import Phaser from 'phaser';
import { CROSSWORD_CANVAS, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { getCrosswordAssetPath } from '../data/crossword-assets.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';
import { addText } from './crosswordShellHelpers.js';

const OPTIONAL_ASSETS = Object.freeze(['BackButtonIcon', 'cell_background', 'cell_frame', 'cell_select_frame', 'cell_shadow', 'phrase_bg', 'keyboard_button_T', 'keyboard_button_M', 'backspace_icon', 'hide_keyboard_icon', 'Hint', 'hint_icon', 'FiftyFifty', 'Coin', 'Lock', 'Button_Small', 'Button_Small_Secondary', 'home_icon', 'play_icon', 'settings_button_icon', 'logo', 'home', 'question_white', 'delete_icon', 'keyboard_icon']);
const AUDIO_ASSETS = Object.freeze(['tile_select', 'word_success', 'error', 'victory', 'coin']);
const PRELOAD_FALLBACK_MS = 3500;

export class CrosswordPreloadScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordPreloadScene' });
        this.transitionStarted = false;
    }

    preload() {
        configureCrosswordCamera(this);
        setShellDiagnostic({ scene: 'CrosswordPreloadScene' });
        this.cameras.main.setBackgroundColor(SHELL_COLORS.backgroundDeep);
        this.add.graphics().fillGradientStyle(0xf8fafc, 0xf8fafc, 0xe8eff7, 0xe8eff7, 1)
            .fillRect(0, 0, CROSSWORD_CANVAS.width, CROSSWORD_CANVAS.height);
        addText(this, 305, 565, 'WORD CROSS', {
            fontSize: '28px', fontStyle: 'bold', letterSpacing: 5, color: '#2869ae',
        });
        addText(this, 305, 630, 'Загружаем оформление', { fontSize: '20px', color: '#aeb9ce' });
        const bar = this.add.graphics();
        const drawProgress = (value) => {
            bar.clear();
            bar.fillStyle(0xffffff, 0.12);
            bar.fillRoundedRect(160, 683, 290, 8, 4);
            bar.fillStyle(SHELL_COLORS.accent, 1);
            bar.fillRoundedRect(160, 683, Math.max(8, 290 * value), 8, 4);
        };
        drawProgress(0);
        this.load.on('progress', drawProgress);
        this.load.on('loaderror', (file) => {
            console.warn(`[Word Cross] Optional asset unavailable (${file.key}); using vector fallback.`);
            setShellDiagnostic({ optionalAssetFallback: file.key });
        });

        const assetBase = import.meta.env.BASE_URL || '/';
        for (const key of OPTIONAL_ASSETS) {
            const path = getCrosswordAssetPath(key);
            if (path) this.load.image(key, `${assetBase}${path}`);
        }
        const audioBase = `${assetBase}assets/audio/`;
        for (const key of AUDIO_ASSETS) this.load.audio(key, `${audioBase}${key}.wav`);
        this.load.audio('bgm_theme', `${audioBase}bgm_theme.ogg`);

        this.load.once('complete', () => this.openHome());
        this.fallbackTimer = this.time.delayedCall(PRELOAD_FALLBACK_MS, () => {
            if (!this.transitionStarted) {
                console.warn('[Word Cross] Asset preload timed out; continuing with vector fallbacks.');
                setShellDiagnostic({ preloadFallback: true });
                // Starting Home shuts down this optional loader with the scene; no API call is needed.
                this.openHome();
            }
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.fallbackTimer?.remove(false));
    }

    create() {
        // Phaser fires create when the queue is empty, including a zero-file queue.
        this.openHome();
    }

    openHome() {
        if (this.transitionStarted) return;
        this.transitionStarted = true;
        this.fallbackTimer?.remove(false);
        setShellDiagnostic({ scene: 'CrosswordHomeScene', preload: 'complete' });
        this.scene.start('CrosswordHomeScene');
    }
}

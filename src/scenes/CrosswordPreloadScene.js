import Phaser from 'phaser';
import { CROSSWORD_CANVAS, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { getCrosswordAssetPath } from '../data/crossword-assets.js';
import { getReferenceAssetPath } from '../data/reference-assets.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';
import { addText } from './crosswordShellHelpers.js';
import { PRODUCT_NAME } from '../game/crosswordBrand.js';
import { platform } from '../platform/index.js';
import {
    safeAnalyticsToken,
    trackControlledError,
    trackGameRecovered,
} from '../analytics/index.js';

const OPTIONAL_ASSETS = Object.freeze(['BackButtonIcon', 'ExitGameIcon', 'ReferenceBackIcon', 'ReferenceCoin', 'ReferenceHelpLeft', 'ReferenceHelpRight', 'ReferenceHelpButtonLeft', 'ReferenceHelpButtonRight', 'ReferenceHintMarker', 'ReferenceLockCell', 'ReferenceQuestionLock', 'ReferenceStatusBar', 'ReferenceFooter', 'gameplay_background', 'backspace_icon', 'cell_background', 'cell_frame', 'phrase_bg', 'keyboard_button_T', 'keyboard_button_M', 'Hint', 'checkmark', 'question', 'question_orange', 'StatisticButtonIcon', 'FiftyFifty', 'Coin', 'Lock', 'Button_Small', 'Button_Small_Secondary', 'settings_button_icon', 'logo', 'play', 'shop', 'daily_card', 'trophy']);
const AUDIO_ASSETS = Object.freeze(['tile_select', 'word_success', 'error', 'victory', 'coin']);
const PRELOAD_FALLBACK_MS = 3500;

function isReferenceUiLabRequested() {
    if (!import.meta.env.DEV) return false;
    const search = globalThis.location?.search ?? '';
    return new URLSearchParams(search).get('uiLab') === '1';
}

export class CrosswordPreloadScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordPreloadScene' });
        this.transitionStarted = false;
    }

    preload() {
        configureCrosswordCamera(this);
        this.fontReady = globalThis.document?.fonts?.load
            ? Promise.all([
                globalThis.document.fonts.load('600 20px "Crossword UI"'),
                globalThis.document.fonts.load('700 13px "Crossword UI"'),
                globalThis.document.fonts.load('400 25px "Crossword Keyboard"'),
            ]).catch(() => [])
            : Promise.resolve([]);
        setShellDiagnostic({ scene: 'CrosswordPreloadScene' });
        this.cameras.main.setBackgroundColor(SHELL_COLORS.backgroundDeep);
        this.add.graphics().fillGradientStyle(0xf8fafc, 0xf8fafc, 0xe8eff7, 0xe8eff7, 1)
            .fillRect(0, 0, CROSSWORD_CANVAS.width, CROSSWORD_CANVAS.height);
        addText(this, 305, 565, PRODUCT_NAME, {
            fontSize: '30px', fontStyle: 'bold', letterSpacing: 2, color: '#2869ae',
        });
        addText(this, 305, 630, 'Загружаем оформление', { fontSize: '20px', color: SHELL_COLORS.muted });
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
        this.failedAssetFingerprints = new Set();
        this.recoveredAssetFingerprints = new Set();
        this.load.on('loaderror', (file) => {
            const fingerprint = safeAnalyticsToken(file?.key, 'unknown', 32);
            this.failedAssetFingerprints.add(fingerprint);
            console.warn(`[Keyword] Optional asset unavailable (${file.key}); using vector fallback.`);
            setShellDiagnostic({ optionalAssetFallback: file.key });
            trackControlledError({
                tracker: platform,
                attemptKey: 'preload',
                code: 'asset_missing',
                area: 'assets',
                recoverable: true,
                platform: platform.platform,
                fingerprint,
            });
        });

        const assetBase = import.meta.env.BASE_URL || '/';
        for (const key of OPTIONAL_ASSETS) {
            const path = getCrosswordAssetPath(key) ?? getReferenceAssetPath(key);
            if (path) this.load.image(key, `${assetBase}${path}`);
        }
        const audioBase = `${assetBase}assets/audio/`;
        for (const key of AUDIO_ASSETS) this.load.audio(key, `${audioBase}${key}.wav`);
        // BGM is intentionally outside the boot queue: the audio controller
        // loads it after the first gesture when music is enabled.

        this.load.once('complete', () => this.openHome());
        this.fallbackTimer = this.time.delayedCall(PRELOAD_FALLBACK_MS, () => {
            if (!this.transitionStarted) {
                console.warn('[Keyword] Asset preload timed out; continuing with vector fallbacks.');
                setShellDiagnostic({ preloadFallback: true });
                trackControlledError({
                    tracker: platform,
                    attemptKey: 'preload',
                    code: 'asset_preload_timeout',
                    area: 'assets',
                    recoverable: true,
                    platform: platform.platform,
                    fingerprint: 'preload-timeout',
                });
                trackGameRecovered({
                    tracker: platform,
                    attemptKey: 'preload',
                    code: 'asset_preload_timeout',
                    area: 'assets',
                    action: 'fallback',
                    fingerprint: 'preload-timeout',
                });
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
        for (const fingerprint of this.failedAssetFingerprints ?? []) {
            if (this.recoveredAssetFingerprints?.has(fingerprint)) continue;
            this.recoveredAssetFingerprints?.add(fingerprint);
            trackGameRecovered({
                tracker: platform,
                attemptKey: 'preload',
                code: 'asset_missing',
                area: 'assets',
                action: 'fallback',
                fingerprint,
            });
        }
        if (isReferenceUiLabRequested()) {
            setShellDiagnostic({ scene: 'ReferenceUiLabScene', preload: 'complete' });
            this.scene.start('ReferenceUiLabScene');
            return;
        }
        setShellDiagnostic({ scene: 'CrosswordHomeScene', preload: 'complete' });
        this.scene.start('CrosswordHomeScene');
    }
}

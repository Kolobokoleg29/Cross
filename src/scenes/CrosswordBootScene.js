import Phaser from 'phaser';
import { CROSSWORD_CANVAS, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { initializePlatformWithFallback, PLATFORM_INIT_TIMEOUT_MS, setShellDiagnostic } from '../game/crosswordRuntime.js';
import { platform } from '../platform/index.js';
import { addText } from './crosswordShellHelpers.js';
import { PRODUCT_NAME } from '../game/crosswordBrand.js';
import { trackControlledError, trackGameRecovered } from '../analytics/index.js';

export class CrosswordBootScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordBootScene' });
        this.transitionStarted = false;
    }

    create() {
        configureCrosswordCamera(this);
        this.cameras.main.setBackgroundColor(SHELL_COLORS.backgroundDeep);
        const graphics = this.add.graphics();
        graphics.fillGradientStyle(0xf8fafc, 0xf8fafc, 0xe8eff7, 0xe8eff7, 1);
        graphics.fillRect(0, 0, CROSSWORD_CANVAS.width, CROSSWORD_CANVAS.height);
        addText(this, 305, 565, PRODUCT_NAME, {
            fontSize: '30px', fontStyle: 'bold', letterSpacing: 2, color: '#2869ae',
        });
        addText(this, 305, 632, 'Готовим поле…', { fontSize: '21px', color: SHELL_COLORS.muted });
        graphics.fillStyle(0xf6c65b, 0.2);
        graphics.fillRoundedRect(209, 690, 192, 6, 3);
        graphics.fillStyle(0xf6c65b, 0.9);
        graphics.fillRoundedRect(209, 690, 66, 6, 3);

        setShellDiagnostic({ scene: 'CrosswordBootScene', platformInit: 'pending', notifyReadyCount: 0 });
        this.initializePlatform();
    }

    async initializePlatform() {
        const result = await initializePlatformWithFallback(platform, PLATFORM_INIT_TIMEOUT_MS);
        if (result.initialized) {
            setShellDiagnostic({ platformInit: 'ready', bootActive: this.sys.isActive() });
        } else {
            const reason = result.timedOut ? 'timeout' : 'unavailable';
            const code = result.timedOut ? 'platform_init_timeout' : 'platform_init_unavailable';
            setShellDiagnostic({ platformInit: reason });
            console.warn(`[Keyword] Platform SDK ${reason}; continuing in offline mode.`);
            trackControlledError({
                tracker: platform,
                attemptKey: 'boot',
                code,
                area: 'platform',
                recoverable: true,
                platform: platform.platform,
                fingerprint: 'platform-init',
            });
            // Offline shell — реальное controlled recovery, а не live success.
            trackGameRecovered({
                tracker: platform,
                attemptKey: 'boot',
                code,
                area: 'platform',
                action: 'continue',
                fingerprint: 'platform-init',
            });
        }
        if (this.transitionStarted || !this.sys.isActive()) return;
        this.transitionStarted = true;
        setShellDiagnostic({ scene: 'CrosswordPreloadScene' });
        this.scene.start('CrosswordPreloadScene');
    }
}

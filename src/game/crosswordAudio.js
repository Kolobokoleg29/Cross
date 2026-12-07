const AUDIO_KEYS = Object.freeze({
    select: 'tile_select',
    success: 'word_success',
    error: 'error',
    victory: 'victory',
    coin: 'coin',
});

/** One controller per Phaser game; sound/music preferences remain independent. */
export class CrosswordAudioController {
    constructor({ sound, documentTarget = globalThis.document, diagnostic = () => {} } = {}) {
        this.sound = sound;
        this.documentTarget = documentTarget;
        this.diagnostic = diagnostic;
        this.settings = { sound: true, music: true, reducedMotion: false };
        this.musicInstance = null;
        this.unlocked = false;
        this.visible = true;
        this.playCounts = Object.create(null);
        this.visibilityHandler = () => this.setVisible(!this.documentTarget?.hidden);
        this.documentTarget?.addEventListener?.('visibilitychange', this.visibilityHandler);
    }

    setSettings(settings = {}) {
        this.settings = { ...this.settings, ...settings };
        if (this.musicInstance) {
            if (!this.settings.music || !this.visible) this.musicInstance.pause?.();
            else if (this.unlocked && !this.musicInstance.isPlaying) this.musicInstance.play?.();
        }
    }

    unlockFromGesture() {
        this.unlocked = true;
        try { Promise.resolve(this.sound?.context?.resume?.()).catch(() => {}); } catch { /* optional audio */ }
        this.startMusicIfAllowed();
    }

    startMusicIfAllowed() {
        if (!this.unlocked || !this.settings.music || !this.visible || !this.sound) return false;
        try {
            if (!this.musicInstance) this.musicInstance = this.sound.add('bgm_theme', { loop: true, volume: 0.18 });
            if (!this.musicInstance.isPlaying) this.musicInstance.play();
            return true;
        } catch {
            return false;
        }
    }

    setVisible(visible) {
        this.visible = Boolean(visible);
        if (!this.visible) this.musicInstance?.pause?.();
        else this.startMusicIfAllowed();
    }

    play(event) {
        const key = AUDIO_KEYS[event];
        if (!key || !this.settings.sound || !this.sound) return false;
        try {
            const audio = this.sound.play(key, { volume: event === 'select' ? 0.36 : 0.68 });
            this.playCounts[event] = (this.playCounts[event] ?? 0) + 1;
            this.diagnostic({ audioLastEvent: event, audioPlayCounts: { ...this.playCounts } });
            return Boolean(audio !== false);
        } catch {
            return false;
        }
    }

    dispose() {
        this.documentTarget?.removeEventListener?.('visibilitychange', this.visibilityHandler);
        this.musicInstance?.stop?.();
        this.musicInstance?.destroy?.();
        this.musicInstance = null;
    }
}

export function getCrosswordAudio(scene, settings) {
    const game = scene.game;
    if (!game) {
        const localController = new CrosswordAudioController({ sound: scene.sound, documentTarget: null });
        localController.setSettings(settings);
        return localController;
    }
    if (!game.__crosswordAudioController) {
        game.__crosswordAudioController = new CrosswordAudioController({
            sound: scene.sound,
            diagnostic: (patch) => {
                if (import.meta.env?.DEV && typeof window !== 'undefined') {
                    window.__WORD_CROSS_DIAGNOSTICS__ = { ...window.__WORD_CROSS_DIAGNOSTICS__, ...patch };
                }
            },
        });
        if (game.__crosswordAudioPendingGesture) game.__crosswordAudioController.unlockFromGesture();
        game.events?.once?.('destroy', () => game.__crosswordAudioController?.dispose());
    }
    game.__crosswordAudioController.setSettings(settings);
    return game.__crosswordAudioController;
}

const AUDIO_KEYS = Object.freeze({
    select: 'tile_select',
    success: 'word_success',
    error: 'error',
    victory: 'victory',
    coin: 'coin',
});

/** One controller per Phaser game; sound/music preferences remain independent. */
export class CrosswordAudioController {
    constructor({ sound, documentTarget = globalThis.document, diagnostic = () => {}, loadMusic = null } = {}) {
        this.sound = sound;
        this.documentTarget = documentTarget;
        this.diagnostic = diagnostic;
        this.settings = { sound: true, music: true, reducedMotion: false };
        this.musicInstance = null;
        this.musicLoadState = 'idle';
        this.loadMusic = typeof loadMusic === 'function' ? loadMusic : null;
        this.unlocked = false;
        this.visible = true;
        this.disposed = false;
        this.playCounts = Object.create(null);
        this.visibilityHandler = () => this.setVisible(!this.documentTarget?.hidden);
        this.documentTarget?.addEventListener?.('visibilitychange', this.visibilityHandler);
    }

    setMusicLoader(loadMusic) {
        this.loadMusic = typeof loadMusic === 'function' ? loadMusic : null;
        if (this.musicLoadState === 'error') this.musicLoadState = 'idle';
    }

    setSettings(settings = {}) {
        this.settings = { ...this.settings, ...settings };
        if (this.musicInstance) {
            if (!this.settings.music || !this.visible) this.musicInstance.pause?.();
            else if (this.unlocked && !this.musicInstance.isPlaying) this.musicInstance.play?.();
        } else if (this.unlocked && this.settings.music) {
            this.startMusicIfAllowed();
        }
    }

    unlockFromGesture() {
        this.unlocked = true;
        try { Promise.resolve(this.sound?.context?.resume?.()).catch(() => {}); } catch { /* optional audio */ }
        this.startMusicIfAllowed();
    }

    startMusicIfAllowed() {
        if (this.disposed || !this.unlocked || !this.settings.music || !this.visible || !this.sound) return false;
        if (!this.musicInstance && this.loadMusic && this.musicLoadState !== 'loaded') {
            if (this.musicLoadState === 'loading') return false;
            this.musicLoadState = 'loading';
            try {
                const loadedNow = this.loadMusic(
                    () => {
                        if (this.disposed) return;
                        this.musicLoadState = 'loaded';
                        this.startMusicIfAllowed();
                    },
                    () => {
                        if (!this.disposed) this.musicLoadState = 'error';
                    },
                );
                if (loadedNow === false) return false;
                this.musicLoadState = 'loaded';
            } catch {
                this.musicLoadState = 'error';
                return false;
            }
        }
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
        this.disposed = true;
        this.documentTarget?.removeEventListener?.('visibilitychange', this.visibilityHandler);
        this.musicInstance?.stop?.();
        this.musicInstance?.destroy?.();
        this.musicInstance = null;
    }
}

function createMusicLoader(scene) {
    return (onReady, onError) => {
        const cache = scene?.cache?.audio;
        if (cache?.exists?.('bgm_theme')) return true;
        const base = import.meta.env.BASE_URL || '/';
        const url = `${base}assets/audio/bgm_theme.ogg`;
        const context = scene?.sound?.context;
        // Web Audio can decode into Phaser's shared audio cache directly. This
        // deliberately avoids a scene-owned Loader, which may shut down while
        // the user is moving Home -> Game.
        if (context?.decodeAudioData && typeof fetch === 'function' && typeof cache?.add === 'function') {
            fetch(url)
                .then((response) => {
                    if (!response.ok) throw new Error(`BGM request failed (${response.status})`);
                    return response.arrayBuffer();
                })
                .then((data) => context.decodeAudioData(data))
                .then((buffer) => {
                    cache.add('bgm_theme', buffer);
                    onReady();
                })
                .catch(() => onError());
            return false;
        }
        const loader = scene?.load;
        if (typeof loader?.audio !== 'function' || typeof loader?.start !== 'function') return true;
        let settled = false;
        let timer = null;
        const finish = () => {
            if (settled) return;
            settled = true;
            if (timer !== null) clearInterval(timer);
            loader.off?.('complete', finish);
            loader.off?.('loaderror', finish);
            if (cache?.exists?.('bgm_theme')) onReady();
            else onError();
        };
        loader.once?.('complete', finish);
        loader.once?.('loaderror', finish);
        timer = setInterval(() => {
            if (cache?.exists?.('bgm_theme')) finish();
        }, 100);
        setTimeout(() => finish(), 15000);
        loader.audio('bgm_theme', url);
        loader.start();
        return false;
    };
}

export function getCrosswordAudio(scene, settings) {
    const game = scene.game;
    const loadMusic = createMusicLoader(scene);
    if (!game) {
        const localController = new CrosswordAudioController({ sound: scene.sound, documentTarget: null, loadMusic });
        localController.setSettings(settings);
        return localController;
    }
    if (!game.__crosswordAudioController) {
        game.__crosswordAudioController = new CrosswordAudioController({
            sound: scene.sound,
            loadMusic,
            diagnostic: (patch) => {
                if (import.meta.env?.DEV && typeof window !== 'undefined') {
                    window.__WORD_CROSS_DIAGNOSTICS__ = { ...window.__WORD_CROSS_DIAGNOSTICS__, ...patch };
                }
            },
        });
        game.__crosswordAudioController.setSettings(settings);
        if (game.__crosswordAudioPendingGesture) game.__crosswordAudioController.unlockFromGesture();
        game.events?.once?.('destroy', () => game.__crosswordAudioController?.dispose());
    } else {
        // Keep the loader attached to the currently active scene.
        game.__crosswordAudioController.setMusicLoader(loadMusic);
        game.__crosswordAudioController.setSettings(settings);
    }
    return game.__crosswordAudioController;
}

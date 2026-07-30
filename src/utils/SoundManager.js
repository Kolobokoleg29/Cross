// src/utils/SoundManager.js
import { settings, eventBus } from '../repositories/index.js';

class SoundManager {
    constructor() {
        this.scene = null;
        this.bgMusic = null;
        this.isMuted = false;
        this.isMusicMuted = false;
        this.isSfxMuted = false;
        // Подпишемся на изменения настроек
        this._settingsHandler = null;
    }

    init(scene) {
        this.scene = scene;
        // Загружаем настройки из репозитория settings
        this.isMuted = settings.isMuted;
        this.isMusicMuted = settings.isMusicMuted;
        this.isSfxMuted = settings.isSfxMuted;

        if (this.scene.sound) {
            this.scene.sound.mute = this.isMuted;
        }

        // Подписываемся на изменения настроек через eventBus
        if (!this._settingsHandler) {
            this._settingsHandler = (data) => {
                if (data.isMuted !== undefined) {
                    this.isMuted = data.isMuted;
                    if (this.scene && this.scene.sound) {
                        this.scene.sound.mute = this.isMuted;
                    }
                }
                if (data.isMusicMuted !== undefined) {
                    this.isMusicMuted = data.isMusicMuted;
                    if (this.isMusicMuted) {
                        this.stopBackgroundMusic();
                    } else if (!this.isMuted) {
                        this.playBackgroundMusic();
                    }
                }
                if (data.isSfxMuted !== undefined) {
                    this.isSfxMuted = data.isSfxMuted;
                }
            };
            eventBus.on('settingsChanged', this._settingsHandler);
        }
    }

    play(key, config = {}) {
        if (!this.scene || !this.scene.sound) return;
        if (this.isMuted || this.isSfxMuted) return;

        const keyMap = {
            'word_success': 'snd_success',
            'error': 'snd_error',
            'victory': 'snd_victory',
            'coin': 'snd_coin',
            'tile_select': 'snd_select',
            'tile_pop': 'snd_select',
            'click': 'snd_select',
            'btn_click': 'snd_select',
            'letter_select': 'snd_select',
            'letter_deselect': 'snd_select',
            'bg_music': 'bgm_theme',
            'bgm': 'bgm_theme'
        };

        const mappedKey = keyMap[key] || key;

        try {
            this.scene.sound.play(mappedKey, config);
        } catch (e) {
            console.warn(`[SoundManager] Ошибка воспроизведения звука '${mappedKey}' (из '${key}'):`, e);
        }
    }

    playClick() {
        this.play('click');
    }

    playBtn() {
        this.play('btn_click');
    }

    playLetterSelect() {
        this.play('letter_select');
    }

    playLetterDeselect() {
        this.play('letter_deselect');
    }

    playSound(key, config) {
        this.play(key, config);
    }

    playTileSelect() {
        this.play('tile_select');
    }

    playTilePop() {
        this.play('tile_pop');
    }

    playWordSuccess() {
        this.play('word_success');
    }

    playError() {
        this.play('error');
    }

    playVictory() {
        this.play('victory');
    }

    playCoin() {
        this.play('coin');
    }

    playBackgroundMusic(key = 'bgm_theme') {
        const mappedKey = (key === 'bg_music' || key === 'bgm') ? 'bgm_theme' : key;

        if (!this.scene || !this.scene.sound) return;

        if (!this.bgMusic) {
            if (this.scene.cache.audio.exists(mappedKey)) {
                this.bgMusic = this.scene.sound.add(mappedKey, { loop: true, volume: 0.5 });
            } else {
                console.warn(`[SoundManager] Аудио-ключ "${mappedKey}" не найден в кэше`);
                return;
            }
        }

        if (this.bgMusic && !this.bgMusic.isPlaying && !this.isMuted && !this.isMusicMuted) {
            this.bgMusic.play();
        }
    }

    stopBackgroundMusic() {
        if (this.bgMusic && this.bgMusic.isPlaying) {
            this.bgMusic.stop();
        }
    }

    pauseAll() {
        if (this.scene && this.scene.sound) {
            this.scene.sound.pauseAll();
        }
    }

    resumeAll() {
        if (this.scene && this.scene.sound) {
            this.scene.sound.resumeAll();
        }
    }

    toggleMute(mute) {
        this.isMuted = mute !== undefined ? mute : !this.isMuted;
        settings.setMuted(this.isMuted);
        // Событие уже отправляется внутри setMuted, но мы обновим и локально
        if (this.scene && this.scene.sound) {
            this.scene.sound.mute = this.isMuted;
        }
    }

    toggleMusic(mute) {
        this.isMusicMuted = mute !== undefined ? mute : !this.isMusicMuted;
        settings.setMusicMuted(this.isMusicMuted);
        if (this.isMusicMuted) {
            this.stopBackgroundMusic();
        } else if (!this.isMuted) {
            this.playBackgroundMusic();
        }
    }

    toggleSfx(mute) {
        this.isSfxMuted = mute !== undefined ? mute : !this.isSfxMuted;
        settings.setSfxMuted(this.isSfxMuted);
    }

    destroy() {
        if (this._settingsHandler) {
            eventBus.off('settingsChanged', this._settingsHandler);
            this._settingsHandler = null;
        }
    }
}

export const soundManager = new SoundManager();
export default soundManager;
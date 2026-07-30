// src/components/SettingsModal.js
import { UIBuilder } from '../utils/UIBuilder.js';
import { soundManager } from '../utils/SoundManager.js';
import { settings } from '../repositories/index.js';

export class SettingsModal {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onClose = options.onClose;
        this.container = null;
        this.isProcessing = false; // защита от двойных кликов
    }

    show() {
        this.destroy();
        this.isProcessing = false;

        const { width, height } = this.scene.cameras.main;

        this.container = this.scene.add.container(0, 0).setDepth(180);

        const overlay = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.65)
            .setInteractive();

        const panel = this.scene.add.image(width / 2, height / 2, 'panel_scroll')
            .setDisplaySize(340, 380);

        const title = this.scene.add.text(width / 2, height / 2 - 130, '⚙️ НАСТРОЙКИ', {
            fontSize: '22px',
            fontStyle: 'bold',
            color: '#f1c40f',
            stroke: '#1a252f',
            strokeThickness: 3
        }).setOrigin(0.5);

        // --- Переключатель Звука (SFX) ---
        // ✅ Читаем состояние из settings репозитория
        const sfxStatus = !settings.isMuted;
        const sfxBtn = this.createToggleOption(
            width / 2,
            height / 2 - 50,
            '🔔 Звуковые эффекты',
            sfxStatus,
            (newState) => {
                // ✅ Сохраняем в settings репозиторий и обновляем soundManager
                settings.setMuted(!newState);
                if (soundManager) {
                    soundManager.setSoundEnabled?.(newState);
                }
                // Обновляем глобальный mute в сцене
                this.scene.sound.mute = !newState;
            }
        );

        // --- Переключатель Музыки (BGM) ---
        // ✅ Читаем состояние из settings репозитория
        const musicStatus = !settings.isMusicMuted;
        const musicBtn = this.createToggleOption(
            width / 2,
            height / 2 + 10,
            '🎵 Фоновая музыка',
            musicStatus,
            (newState) => {
                // ✅ Сохраняем в settings репозиторий
                settings.setMusicMuted(!newState);
                if (soundManager) {
                    soundManager.setMusicEnabled?.(newState);
                    if (newState) {
                        soundManager.playBackgroundMusic?.(this.scene);
                    } else {
                        soundManager.stopBackgroundMusic?.();
                    }
                }
            }
        );

        // ✅ ИСПРАВЛЕНО: 'btn_wood' — опечатка, такого файла нет; во всём остальном коде
        // используется 'btn_wood_medium' или 'btn_wood_long' (оба реально существуют).
        const closeBtn = UIBuilder.createWoodenButton(
            this.scene,
            width / 2,
            height / 2 + 100,
            'ГОТОВО',
            () => this.destroy(),
            'btn_wood_medium',
            0.6
        );

        this.container.add([overlay, panel, title, ...sfxBtn, ...musicBtn, closeBtn]);
    }

    createToggleOption(x, y, label, initialState, onToggle) {
        let currentState = initialState;
        // ✅ ИСПРАВЛЕНО: раньше оба тумблера (звук/музыка) использовали общий this.isProcessing,
        // из-за чего клик по одному на 150мс блокировал другой, хотя они независимы.
        let toggling = false;

        const text = this.scene.add.text(x - 90, y, label, {
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#2c3e50'
        }).setOrigin(0, 0.5);

        const btnBg = this.scene.add.rectangle(x + 90, y, 60, 28, currentState ? 0x2ecc71 : 0x7f8c8d)
            .setInteractive({ useHandCursor: true });

        const btnHandle = this.scene.add.circle(x + (currentState ? 105 : 75), y, 11, 0xffffff);

        btnBg.on('pointerdown', () => {
            // ✅ Защита от двойных кликов (локальная для этого конкретного тумблера)
            if (toggling) return;
            toggling = true;

            soundManager?.playClick?.(this.scene);
            currentState = !currentState;

            btnBg.setFillStyle(currentState ? 0x2ecc71 : 0x7f8c8d);
            
            this.scene.tweens.add({
                targets: btnHandle,
                x: x + (currentState ? 105 : 75),
                duration: 150,
                ease: 'Power1',
                onComplete: () => {
                    toggling = false;
                }
            });

            onToggle(currentState);
        });

        return [text, btnBg, btnHandle];
    }

    destroy() {
        // ✅ ИСПРАВЛЕНО: onClose() раньше вызывался безусловно, включая случай, когда show()
        // сам вызывает destroy() как "сброс перед показом" — из-за этого MapScene/MenuScene
        // сразу обнуляли свою ссылку this.settingsModal ещё ДО того, как модалка реально
        // закрывалась, что приводило к дублирующимся окнам настроек и к тому, что cleanup()
        // сцены никогда не находил модалку, чтобы её закрыть.
        const hadContainer = Boolean(this.container);
        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }
        this.isProcessing = false;
        if (hadContainer && this.onClose) this.onClose();
    }
}
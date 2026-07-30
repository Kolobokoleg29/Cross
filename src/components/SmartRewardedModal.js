// src/components/SmartRewardedModal.js
import Phaser from 'phaser';
import { soundManager } from '../utils/SoundManager.js';
import { YandexManager } from '../managers/YandexManager.js';
import { economy } from '../repositories/index.js';

export class SmartRewardedModal {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onSuccess = options.onSuccess || null;
        this.onClose = options.onClose || null;
        this.container = null;
        this.isProcessing = false; // ✅ защита от двойных кликов (раньше отсутствовала)
    }

    show(reason = 'fail_streak') {
        const { width, height } = this.scene.cameras.main;

        this.container = this.scene.add.container(0, 0).setDepth(1000);

        const overlay = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.6)
            .setOrigin(0)
            .setInteractive();

        const modalBg = this.scene.add.rectangle(width / 2, height / 2, 340, 280, 0x2c3e50)
            .setStrokeStyle(3, 0xf1c40f);

        let titleText = '💡 Застряли?';
        let bodyText = 'Посмотрите короткую рекламу,\nчтобы получить 50 монет и подсказку!';

        if (reason === 'no_coins') {
            titleText = '💰 Не хватает монет?';
            bodyText = 'Посмотрите видео и получите\n+50 монет и бесплатную подсказку!';
        } else if (reason === 'fail_streak') {
            titleText = '🔥 Сложный ребус?';
            bodyText = 'Не сдавайтесь! Посмотрите рекламу,\nчтобы открылась буква и +50 монет!';
        }

        const title = this.scene.add.text(width / 2, height / 2 - 90, titleText, {
            fontSize: '22px',
            fontStyle: 'bold',
            color: '#f1c40f'
        }).setOrigin(0.5);

        const info = this.scene.add.text(width / 2, height / 2 - 30, bodyText, {
            fontSize: '15px',
            color: '#ffffff',
            align: 'center',
            lineSpacing: 4
        }).setOrigin(0.5);

        const watchBtnBg = this.scene.add.rectangle(width / 2, height / 2 + 45, 220, 48, 0x27ae60)
            .setInteractive({ useHandCursor: true });

        const watchBtnText = this.scene.add.text(width / 2, height / 2 + 45, '🎬 Посмотреть (+50🪙)', {
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#ffffff'
        }).setOrigin(0.5);

        const closeBtnBg = this.scene.add.rectangle(width / 2, height / 2 + 105, 140, 36, 0x7f8c8d)
            .setInteractive({ useHandCursor: true });

        const closeBtnText = this.scene.add.text(width / 2, height / 2 + 105, 'Закрыть', {
            fontSize: '14px',
            color: '#ffffff'
        }).setOrigin(0.5);

        watchBtnBg.on('pointerdown', () => {
            if (this.isProcessing) return;
            soundManager.playClick?.();
            this.watchAd();
        });

        closeBtnBg.on('pointerdown', () => {
            if (this.isProcessing) return;
            soundManager.playClick?.();
            if (typeof this.onClose === 'function') {
                this.onClose();
            }
            this.destroy();
        });

        this.container.add([overlay, modalBg, title, info, watchBtnBg, watchBtnText, closeBtnBg, closeBtnText]);
    }

// В методе watchAd() заменяем вызов:
    watchAd() {
        if (this.isProcessing) return;
        this.isProcessing = true;

        YandexManager.getInstance().showRewardedVideo(
            // 1. onReward
            () => {
                economy.addCoins(50);
                if (this.scene.crosswordGrid) {
                    this.scene.crosswordGrid.revealRandomLetter();
                }
                if (this.scene.inputController && typeof this.scene.inputController.resetFailStreak === 'function') {
                    this.scene.inputController.resetFailStreak();
                }
                if (typeof this.onSuccess === 'function') {
                    this.onSuccess();
                }
                if (typeof this.scene.showToast === 'function') {
                    this.scene.showToast('🎁 Награда получена: +50 монет и подсказка!');
                }
                soundManager.playCoin?.();
                this.isProcessing = false;
                this.destroy();
            },
            // 2. onClose (ничего не делаем, просто закрываем)
            () => {
                // можно ничего не делать
                this.isProcessing = false;
            },
            // 3. onError
            (err) => {
                console.warn('[SmartRewardedModal] Ошибка просмотра рекламы:', err);
                if (typeof this.scene.showToast === 'function') {
                    this.scene.showToast('Ошибка загрузки рекламы');
                }
                this.isProcessing = false;
            }
        );
    }

    destroy() {
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
    }
}

export default SmartRewardedModal;
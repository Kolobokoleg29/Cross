// src/controllers/InputController.js
import Phaser from 'phaser';
import { economy } from '../repositories/index.js';

export class InputController {
    constructor(scene, wordWheel, onWordAssembled) {
        this.scene = scene;
        this.wordWheel = wordWheel;
        this.onWordAssembled = onWordAssembled;

        this.failStreak = 0;
        this.MAX_FAIL_STREAK = 4;
        this.isModalOpen = false;
        this.isDestroyed = false;

        this.boundPointerDown = this.onPointerDown.bind(this);
        this.boundPointerMove = this.onPointerMove.bind(this);
        this.boundPointerUp = this.onPointerUp.bind(this);

        this.createPreviewUI();
        this.setupWheelCallbacks();
        this.setupInputListeners();
    }

    onPointerDown(pointer) {}
    onPointerMove(pointer) {}
    onPointerUp(pointer) {}

    createPreviewUI() {
        const { width, height } = this.scene.cameras.main;
        const wheelY = height - 170;

        this.previewContainer = this.scene.add.container(width / 2, wheelY - 140)
            .setDepth(15)
            .setVisible(false);

        this.previewBg = this.scene.add.rectangle(0, 0, 180, 40, 0x2c3e50, 0.85)
            .setStrokeStyle(2, 0xf1c40f);

        this.previewText = this.scene.add.text(0, 0, '', {
            fontSize: '22px',
            fontStyle: 'bold',
            color: '#ffffff'
        }).setOrigin(0.5);

        this.previewContainer.add([this.previewBg, this.previewText]);
    }

    setupWheelCallbacks() {
        if (!this.wordWheel) return;

        this.wordWheel.onWordChange = (currentWord) => {
            this.updatePreview(currentWord);
        };

        this.wordWheel.onWordSubmit = (finalWord) => {
            this.previewContainer.setVisible(false);
            if (finalWord.length >= 3 && this.onWordAssembled) {
                this.onWordAssembled(finalWord.toUpperCase());
            }
        };
    }

    setupInputListeners() {
        if (this.scene && this.scene.input) {
            this.scene.input.on('pointerdown', this.boundPointerDown);
            this.scene.input.on('pointermove', this.boundPointerMove);
            this.scene.input.on('pointerup', this.boundPointerUp);
        }
    }

    updatePreview(word) {
        if (!word || word.length === 0) {
            this.previewContainer.setVisible(false);
            return;
        }

        this.previewText.setText(word);
        const newWidth = Math.max(120, word.length * 25 + 40);
        this.previewBg.setSize(newWidth, 40);
        this.previewBg.setFillStyle(0x2c3e50);
        this.previewContainer.setVisible(true);
    }

    resetFailStreak() {
        this.failStreak = 0;
    }

    onSuccess() {
        this.resetFailStreak();
        this.previewContainer.setVisible(false);
    }

    onFail() {
        this.failStreak++;
        this.shakePreview();

        // Используем EconomyRepository вместо Storage
        const currentCoins = economy.getCoins();

        if (this.failStreak >= this.MAX_FAIL_STREAK || currentCoins <= 0) {
            const reason = currentCoins <= 0 ? 'no_coins' : 'fail_streak';
            this.triggerSmartRewardedModal(reason);
        }
    }

    triggerSmartRewardedModal(reason) {
        if (this.scene && typeof this.scene.showSmartRewardedModal === 'function') {
            this.scene.showSmartRewardedModal(reason);
        } else if (this.scene && this.scene.events) {
            this.scene.events.emit('show-smart-rewarded', reason);
        }
    }

    shakePreview() {
        this.previewContainer.setVisible(true);
        this.previewBg.setFillStyle(0xe74c3c);

        this.scene.tweens.add({
            targets: this.previewContainer,
            x: this.previewContainer.x + 10,
            duration: 50,
            yoyo: true,
            repeat: 3,
            onComplete: () => {
                this.previewContainer.setVisible(false);
                this.previewBg.setFillStyle(0x2c3e50);
            }
        });
    }

    destroy() {
        if (this.isDestroyed) return;
        this.isDestroyed = true;

        if (this.wordWheel) {
            this.wordWheel.onWordChange = null;
            this.wordWheel.onWordSubmit = null;
        }

        if (this.scene && this.scene.input) {
            this.scene.input.off('pointerdown', this.boundPointerDown);
            this.scene.input.off('pointermove', this.boundPointerMove);
            this.scene.input.off('pointerup', this.boundPointerUp);
        }

        if (this.previewContainer) {
            this.previewContainer.destroy(true);
            this.previewContainer = null;
        }

        this.scene = null;
    }
}
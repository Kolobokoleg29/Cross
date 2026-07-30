// src/components/BonusChestModal.js
import Phaser from 'phaser';
import { soundManager } from '../utils/SoundManager.js';
import { economy, progress, eventBus } from '../repositories/index.js';

export class BonusChestModal {
    constructor(scene) {
        this.scene = scene;
        this.container = null;
        this.bonusWordsSet = null;
        this.countText = null;
        this.chestIcon = null;
        this.REQUIRED_WORDS = 5;
        this.isProcessing = false; // защита от двойных кликов
    }

    createUI(x, y, bonusWordsSet) {
        this.bonusWordsSet = bonusWordsSet;

        const btnBg = this.scene.add.circle(x, y, 25, 0x8e44ad)
            .setInteractive({ useHandCursor: true });

        this.chestIcon = this.scene.add.text(x, y - 2, '🎁', { fontSize: '22px' }).setOrigin(0.5);

        this.countText = this.scene.add.text(x, y + 16, `${this.bonusWordsSet.size}/${this.REQUIRED_WORDS}`, {
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#ffffff',
            backgroundColor: '#2c3e50',
            padding: { x: 3, y: 1 }
        }).setOrigin(0.5);

        btnBg.on('pointerdown', () => {
            soundManager.playClick?.();
            this.showModal();
        });
    }

    updateCount(count) {
        if (this.countText) {
            this.countText.setText(`${count}/${this.REQUIRED_WORDS}`);
        }
    }

    showModal() {
        const { width, height } = this.scene.cameras.main;
        const currentCount = this.bonusWordsSet ? this.bonusWordsSet.size : 0;
        const isReady = currentCount >= this.REQUIRED_WORDS;

        // Сбрасываем флаг при открытии модалки
        this.isProcessing = false;

        this.container = this.scene.add.container(0, 0).setDepth(1000);

        const overlay = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.6)
            .setOrigin(0)
            .setInteractive();

        const modalBg = this.scene.add.rectangle(width / 2, height / 2, 320, 260, 0x2c3e50)
            .setStrokeStyle(3, 0x8e44ad);

        const title = this.scene.add.text(width / 2, height / 2 - 90, '🎁 Бонусный сундук', {
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#f1c40f'
        }).setOrigin(0.5);

        const info = this.scene.add.text(width / 2, height / 2 - 40, 
            `Собрано слов: ${currentCount}/${this.REQUIRED_WORDS}\nНаграда: +50 монет`, {
            fontSize: '16px',
            color: '#ffffff',
            align: 'center'
        }).setOrigin(0.5);

        const actionBtnBg = this.scene.add.rectangle(
            width / 2, 
            height / 2 + 40, 
            180, 
            45, 
            isReady ? 0x27ae60 : 0x7f8c8d
        ).setInteractive({ useHandCursor: isReady });

        const actionBtnText = this.scene.add.text(width / 2, height / 2 + 40, isReady ? 'Забрать 50💰' : 'Закрыть', {
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#ffffff'
        }).setOrigin(0.5);

        actionBtnBg.on('pointerdown', () => {
            soundManager.playClick?.();
            if (isReady) {
                // Защита от двойных кликов
                if (this.isProcessing) return;
                this.isProcessing = true;
                this.claimReward();
            } else {
                this.closeModal();
            }
        });

        this.container.add([overlay, modalBg, title, info, actionBtnBg, actionBtnText]);
    }

    claimReward() {
        const REWARD_COINS = 50;

        // 1. Начисляем монеты через EconomyRepository
        economy.addCoins(REWARD_COINS);

        // 2. Очищаем локальный in-memory Set
        if (this.bonusWordsSet) {
            this.bonusWordsSet.clear();
        }

        // 3. Сбрасываем слова в ProgressRepository
        progress.clearBonusWords();

        // 4. Обновляем счётчик плашки
        this.updateCount(0);

        soundManager.playCoin?.();
        this.closeModal();
    }

    closeModal() {
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
        // Сбрасываем флаг при закрытии
        this.isProcessing = false;
    }
}

export default BonusChestModal;
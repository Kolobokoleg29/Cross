// src/components/DailyQuestsModal.js
import Phaser from 'phaser';
import { soundManager } from '../utils/SoundManager.js';
import { DailyQuestsManager } from '../managers/DailyQuestsManager.js';
import { economy } from '../repositories/index.js';

export class DailyQuestsModal {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onRewardClaimed = options.onRewardClaimed || null;
        this.container = null;
        this.isProcessing = false; // защита от двойных кликов
    }

    show() {
        const { width, height } = this.scene.cameras.main;
        const quests = DailyQuestsManager.getInstance().getQuests();

        // Сбрасываем флаг при открытии
        this.isProcessing = false;

        this.container = this.scene.add.container(0, 0).setDepth(1000);

        const overlay = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.6)
            .setOrigin(0)
            .setInteractive();

        const modalBg = this.scene.add.rectangle(width / 2, height / 2, 340, 380, 0x2c3e50)
            .setStrokeStyle(3, 0x3498db);

        const title = this.scene.add.text(width / 2, height / 2 - 150, '📜 Ежедневные Квесты', {
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#f1c40f'
        }).setOrigin(0.5);

        let startY = height / 2 - 90;

        quests.forEach((quest) => {
            const isCompleted = quest.progress >= quest.maxProgress;
            const isClaimed = quest.claimed;

            const questBg = this.scene.add.rectangle(width / 2, startY, 300, 60, 0x34495e);

            const questText = this.scene.add.text(width / 2 - 130, startY - 15, quest.title, {
                fontSize: '14px',
                color: '#ffffff'
            });

            const progressText = this.scene.add.text(width / 2 - 130, startY + 5, `${quest.progress}/${quest.maxProgress}`, {
                fontSize: '12px',
                color: '#bdc3c7'
            });

            let btnColor = 0x7f8c8d;
            let btnTextStr = `${quest.reward}💰`;

            if (isClaimed) {
                btnTextStr = 'Взято';
            } else if (isCompleted) {
                btnColor = 0x27ae60;
                btnTextStr = 'Забрать';
            }

            const claimBtn = this.scene.add.rectangle(width / 2 + 95, startY, 80, 35, btnColor)
                .setInteractive({ useHandCursor: isCompleted && !isClaimed });

            const claimBtnText = this.scene.add.text(width / 2 + 95, startY, btnTextStr, {
                fontSize: '12px',
                fontStyle: 'bold',
                color: '#ffffff'
            }).setOrigin(0.5);

            if (isCompleted && !isClaimed) {
                claimBtn.on('pointerdown', () => {
                    // ✅ Защита от двойных кликов
                    if (this.isProcessing) return;
                    this.isProcessing = true;

                    soundManager.playBtn?.();

                    // Начисление монет через менеджер квестов
                    DailyQuestsManager.getInstance().claimReward(quest.id);

                    // Начисляем монеты через репозиторий
                    economy.addCoins(quest.reward);

                    if (typeof this.onRewardClaimed === 'function') {
                        this.onRewardClaimed(quest.reward);
                    }

                    this.close();
                    this.show(); // Перерисовка модалки
                });
            }

            this.container.add([questBg, questText, progressText, claimBtn, claimBtnText]);
            startY += 70;
        });

        const closeBtn = this.scene.add.rectangle(width / 2, height / 2 + 150, 120, 35, 0xe74c3c)
            .setInteractive({ useHandCursor: true });

        const closeBtnText = this.scene.add.text(width / 2, height / 2 + 150, 'Закрыть', {
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#ffffff'
        }).setOrigin(0.5);

        closeBtn.on('pointerdown', () => {
            soundManager.playClick?.();
            this.close();
        });

        this.container.add([overlay, modalBg, title, closeBtn, closeBtnText]);
    }

    close() {
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
        this.isProcessing = false; // сбрасываем флаг
    }
}

export default DailyQuestsModal;
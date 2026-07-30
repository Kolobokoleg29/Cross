// src/components/DailyRewardModal.js
import Phaser from 'phaser';
import { soundManager } from '../utils/SoundManager.js';
import { daily, economy } from '../repositories/index.js';

export class DailyRewardModal {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onClaim = options.onClaim || null;
        this.container = null;
        this.isProcessing = false; // защита от двойных кликов
    }

    show(onClaim) {
        // ✅ ИСПРАВЛЕНО: оба места вызова (MenuScene, MapScene) передают колбэк в show(...),
        // а не в конструктор — раньше show() этот аргумент полностью игнорировал, из-за чего
        // options.onClaim оставался null и монеты не начислялись ВООБЩЕ. Теперь колбэк из
        // show() имеет приоритет, но по-прежнему можно передать его и через конструктор.
        if (typeof onClaim === 'function') {
            this.onClaim = onClaim;
        }

        const { width, height } = this.scene.cameras.main;
        const streakInfo = daily.getStreakInfo();

        const streak = streakInfo.canClaim ? streakInfo.streak + 1 : streakInfo.streak;
        const rewardAmount = daily.calculateRewardForStreak(streak);
        const canClaim = streakInfo.canClaim;

        // Сбрасываем флаг при открытии
        this.isProcessing = false;

        this.container = this.scene.add.container(0, 0).setDepth(1000);

        const bgOverlay = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.6)
            .setOrigin(0)
            .setInteractive();

        const modalBg = this.scene.add.rectangle(width / 2, height / 2, 320, 240, 0x2c3e50)
            .setStrokeStyle(3, 0xf1c40f);

        const title = this.scene.add.text(width / 2, height / 2 - 80, '🎁 Ежедневная награда!', {
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#f1c40f'
        }).setOrigin(0.5);

        const infoText = this.scene.add.text(
            width / 2,
            height / 2 - 30,
            canClaim ? `День ${streak}: +${rewardAmount} монет` : 'Награда уже получена!', {
                fontSize: '18px',
                color: '#ffffff'
            }
        ).setOrigin(0.5);

        const btnColor = canClaim ? 0x27ae60 : 0x7f8c8d;
        const btnLabel = canClaim ? 'Забрать' : 'Закрыть';

        const claimBtnBg = this.scene.add.rectangle(width / 2, height / 2 + 50, 180, 45, btnColor)
            .setInteractive({ useHandCursor: true });

        const claimBtnText = this.scene.add.text(width / 2, height / 2 + 50, btnLabel, {
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#ffffff'
        }).setOrigin(0.5);

        claimBtnBg.on('pointerdown', () => {
            soundManager.playClick?.();

            if (canClaim) {
                // ✅ Защита от двойных кликов
                if (this.isProcessing) return;
                this.isProcessing = true;

                // Клеймим награду через DailyRepository
                const claimResult = daily.claimReward();

                if (!claimResult) {
                    // Награду забрать не удалось (например, состояние поменялось между
                    // открытием модалки и кликом) — не начисляем монеты и не закрываем молча.
                    console.warn('[DailyRewardModal] claimReward() вернул null, награда не начислена');
                    this.isProcessing = false;
                    this.close();
                    return;
                }

                const claimedReward = claimResult.rewardAmount;

                // ✅ ИСПРАВЛЕНО: начисляем монеты напрямую через economy, а не полагаемся
                // только на onClaim — раньше при неверной сигнатуре show()/onClaim награда
                // не начислялась вообще, хотя streak уже отмечался как использованный.
                economy.addCoins(claimedReward);

                if (typeof this.onClaim === 'function') {
                    this.onClaim(claimedReward);
                }

                this.close();
            } else {
                this.close();
            }
        });

        bgOverlay.on('pointerdown', () => {
            this.close();
        });

        this.container.add([bgOverlay, modalBg, title, infoText, claimBtnBg, claimBtnText]);
    }

    close() {
        if (this.container) {
            this.container.destroy();
            this.container = null;
        }
        this.isProcessing = false; // сбрасываем флаг
    }
}

export default DailyRewardModal;
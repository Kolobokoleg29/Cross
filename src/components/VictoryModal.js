// src/components/VictoryModal.js
import { devLog } from '../utils/logger.js';
import { UIBuilder } from '../utils/UIBuilder.js';
import { getChapterInfo } from '../data/campaign-chapters.js';
import { YandexManager } from '../managers/YandexManager.js';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';

export class VictoryModal {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onNext = options.onNext;
        this.container = null;
        this.baseReward = 0;
        this.isProcessing = false;
    }

    show(levelIndex, rewardCoins = 25) {
        const { width, height } = this.scene.cameras.main;
        const centerX = width / 2;
        const centerY = height / 2;

        this.baseReward = rewardCoins;
        this.isProcessing = false;

        const currentLevelNumber = levelIndex + 1;
        const isChapterEnd = currentLevelNumber % 8 === 0;
        
        const chapter = isChapterEnd ? getChapterInfo(levelIndex) : null;
        const artifact = chapter?.artifact ?? null;

        this.destroy();

        this.container = this.scene.add.container(0, 0).setDepth(100);

        const overlay = this.scene.add.rectangle(centerX, centerY, width, height, 0x000000, 0.6)
            .setInteractive();
        this.container.add(overlay);

        const contentContainer = this.scene.add.container(centerX, centerY);

        const scroll = this.scene.add.image(0, -20, 'panel_scroll')
            .setDisplaySize(420, 560);
        contentContainer.add(scroll);

        const titleText = isChapterEnd ? 'ГЛАВА ЗАВЕРШЕНА!' : 'УРОВЕНЬ ПРОЙДЕН!';
        const title = this.scene.add.text(0, -140, titleText, {
            fontSize: '24px',
            fontStyle: 'bold',
            color: isChapterEnd ? '#2ecc71' : '#2c3e50'
        }).setOrigin(0.5);
        contentContainer.add(title);

        const rewardTextStr = rewardCoins > 0 ? `Награда: +${rewardCoins}` : 'Повторное прохождение';
        const reward = this.scene.add.text(0, -70, rewardTextStr, {
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#d35400'
        }).setOrigin(rewardCoins > 0 ? 0.6 : 0.5, 0.5);
        contentContainer.add(reward);

        if (rewardCoins > 0) {
            const coinIcon = this.scene.add.image(reward.x + (reward.width / 2) + 15, -70, 'icon_coin')
                .setDisplaySize(26, 26)
                .setOrigin(0.5);
            contentContainer.add(coinIcon);
        }

        const progressText = isChapterEnd 
            ? 'Новая глава разблокирована!' 
            : this.getChapterProgressText(currentLevelNumber);
        const progressColor = isChapterEnd ? '#27ae60' : '#34495e';

        const chapterProgress = this.scene.add.text(0, -10, progressText, {
            fontSize: '16px',
            fontStyle: 'bold',
            color: progressColor,
            backgroundColor: '#f1f2f6',
            padding: { x: 12, y: 6 }
        }).setOrigin(0.5);
        contentContainer.add(chapterProgress);

        if (isChapterEnd && artifact) {
            const artifactText = this.scene.add.text(0, 40, `Артефакт: ${artifact}`, {
                fontSize: '16px',
                fontStyle: 'bold',
                color: '#8e44ad',
                backgroundColor: '#ffffffcc',
                padding: { x: 10, y: 4 }
            }).setOrigin(0.5);
            contentContainer.add(artifactText);
        }

        const onNextCallback = () => {
            this.destroy();
            if (this.onNext) {
                devLog('🔄 [VictoryModal] Вызов onNext');
                this.onNext();
            } else {
                console.warn('⚠️ [VictoryModal] onNext не задан');
            }
        };

        // КНОПКИ (Далее, Удвоить, Поделиться)
        let currentBtnY = (isChapterEnd && artifact) ? 100 : 70;

        const nextBtn = UIBuilder.createWoodenButton(
            this.scene, 0, currentBtnY, 'ДАЛЕЕ',
            () => {
                if (this.isProcessing) return;
                this.isProcessing = true;
                onNextCallback();
            }, 'btn_wood_long', 0.65
        );
        contentContainer.add(nextBtn);
        currentBtnY += 55;

        if (rewardCoins > 0) {
            const doubleAmount = rewardCoins * 2;
            const doubleAdBtn = UIBuilder.createWoodenButton(
                this.scene, 0, currentBtnY, `УДВОИТЬ (+${doubleAmount})`,
                () => {
                    if (this.isProcessing) return;
                    this.isProcessing = true;

                    YandexManager.getInstance().showRewardedVideo(
                        // 1. onRewarded – награда получена
                        async () => {
                            AnalyticsManager.logAdImpression('rewarded', 'completed', 'victory_double');
                            AnalyticsManager.logCoinTransaction('earned', this.baseReward, 'victory_double_ad');

                            // Начисляем монеты через сцену (обновит репозиторий и UI)
                            if (this.scene.addCoins) {
                                this.scene.addCoins(this.baseReward);
                            }

                            // ✅ Немедленно синхронизируем с облаком
                            try {
                                await YandexManager.getInstance().saveData();
                                devLog('[VictoryModal] Бонус синхронизирован с облаком');
                            } catch (saveError) {
                                console.warn('[VictoryModal] Не удалось синхронизировать бонус:', saveError);
                            }

                            // Переходим к следующему уровню
                            onNextCallback();
                        },
                        // 2. onClose – снимаем блокировку
                        () => {
                            this.isProcessing = false;
                        },
                        // 3. onError – ошибка рекламы
                        () => {
                            this.isProcessing = false;
                            if (this.scene && typeof this.scene.showToast === 'function') {
                                this.scene.showToast('Реклама недоступна. Попробуйте позже');
                            }
                        }
                    );
                }, 'btn_wood_long', 0.65
            );
            contentContainer.add(doubleAdBtn);
            currentBtnY += 55;
        }

        // КНОПКА "ПОДЕЛИТЬСЯ"
        const shareBtn = UIBuilder.createWoodenButton(
            this.scene, 0, currentBtnY, 'ПОДЕЛИТЬСЯ',
            async () => {
                if (this.isProcessing) return;
                const success = await YandexManager.getInstance().shareResult(currentLevelNumber);
                if (this.scene && typeof this.scene.showToast === 'function') {
                    if (success) {
                        this.scene.showToast('Спасибо за то, что поделились!');
                    } else {
                        this.scene.showToast(`Скопируйте: Я прошёл уровень ${currentLevelNumber}!`);
                    }
                }
            }, 'btn_wood_long', 0.65
        );
        contentContainer.add(shareBtn);

        this.container.add(contentContainer);

        contentContainer.setScale(0);
        this.scene.tweens.add({
            targets: contentContainer,
            scaleX: 1,
            scaleY: 1,
            duration: 300,
            ease: 'Back.easeOut'
        });
    }

    getChapterProgressText(currentLevelNumber) {
        const levelsLeft = 8 - (currentLevelNumber % 8);
        const wordForm = levelsLeft === 1 ? 'уровень' : (levelsLeft < 5 ? 'уровня' : 'уровней');
        return `До новой главы: ${levelsLeft} ${wordForm}`;
    }

    destroy() {
        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }
        this.isProcessing = false;
    }

    hide() {
        this.destroy();
    }
}
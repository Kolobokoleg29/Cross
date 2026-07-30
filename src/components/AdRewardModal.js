// src/components/AdRewardModal.js
import { UIBuilder } from '../utils/UIBuilder.js';
import { YandexManager } from '../managers/YandexManager.js';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';
import { soundManager } from '../utils/SoundManager.js';

export class AdRewardModal {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onSuccess = options.onSuccess;
        this.container = null;
        this.isProcessing = false;
    }

    show(rewardCoins = 50) {
        this.destroy();
        this.isProcessing = false;

        const width = this.scene.cameras.main.width;
        const height = this.scene.cameras.main.height;
        const centerX = width / 2;
        const centerY = height / 2;

        this.container = this.scene.add.container(0, 0).setDepth(150);

        // Затемнение
        const overlay = this.scene.add.rectangle(centerX, centerY, width, height, 0x000000, 0.65)
            .setInteractive();
        this.container.add(overlay);

        // Внутренний контейнер для плавной анимации появления из центра
        const contentContainer = this.scene.add.container(centerX, centerY);

        // Спрайтовая панель
        const panel = this.scene.add.image(0, 0, 'panel_scroll')
            .setDisplaySize(380, 420);

        // Заголовок
        const title = this.scene.add.text(0, -120, 'НЕ ХВАТАЕТ МОНЕТ!', {
            fontSize: '22px',
            fontStyle: 'bold',
            color: '#e74c3c'
        }).setOrigin(0.5);

        // Описание
        const description = this.scene.add.text(0, -40, `Посмотри короткий ролик,\nчтобы получить +${rewardCoins} монет!`, {
            fontSize: '18px',
            color: '#2c3e50',
            align: 'center'
        }).setOrigin(0.5);

        // Иконка монеты
        const coinIcon = this.scene.add.image(0, 30, 'icon_coin')
            .setDisplaySize(48, 48);

        // Кнопка закрытия (крестик) вместо текста "Не сейчас"
        const closeBtn = this.scene.add.image(160, -160, 'btn_close')
            .setDisplaySize(32, 32)
            .setInteractive({ useHandCursor: true });

        closeBtn.on('pointerdown', () => {
            soundManager.playClick?.(this.scene);
            this.destroy();
        });

        // Кнопка "ПОСМОТРЕТЬ РЕКЛАМУ" без эмодзи в тексте
        const watchBtn = UIBuilder.createWoodenButton(
            this.scene,
            0,
            100,
            `ПОЛУЧИТЬ +${rewardCoins}`,
            () => {
                if (this.isProcessing) return;
                this.isProcessing = true;

                YandexManager.getInstance().showRewardedVideo(
                    // 1. Колбэк успешной награды
                    () => {
                        AnalyticsManager.logAdImpression('rewarded', 'completed', 'no_coins_modal');
                        AnalyticsManager.logCoinTransaction('earned', rewardCoins, 'rewarded_ad');
                        const callback = this.onSuccess;
                        this.destroy();
                        if (callback) callback(rewardCoins);
                    },
                    // 2. Колбэк закрытия окна
                    () => {
                        this.isProcessing = false;
                    },
                    // 3. Колбэк ошибки / AdBlock
                    (error) => {
                        this.isProcessing = false;
                        if (this.scene && typeof this.scene.showToast === 'function') {
                            this.scene.showToast('Реклама недоступна. Попробуйте позже');
                        }
                    }
                );
            },
            'btn_wood_long',
            0.65
        );

        contentContainer.add([panel, title, description, coinIcon, watchBtn, closeBtn]);
        this.container.add(contentContainer);

        // Анимация появления
        contentContainer.setScale(0);
        this.scene.tweens.add({
            targets: contentContainer,
            scaleX: 1,
            scaleY: 1,
            duration: 250,
            ease: 'Back.easeOut'
        });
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
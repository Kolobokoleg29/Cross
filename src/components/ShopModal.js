// src/components/ShopModal.js
import Phaser from 'phaser';
import { devLog } from '../utils/logger.js';
import { UIBuilder } from '../utils/UIBuilder.js';
import { platform } from '../platform/index.js';
import { soundManager } from '../utils/SoundManager.js';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';
import { economy, purchases } from '../repositories/index.js';

export default class ShopModal {
    constructor(scene) {
        this.scene = scene;
        this.container = null;
        this.overlay = null;
        this.isProcessing = false;
        this.productElements = [];

        this.products = [
            { id: 'remove_ads', title: 'Отключить рекламу', price: '99 ₽', type: 'no_ads', consumable: false },
            { id: 'starter_pack', title: 'Стартовый набор\n(250 🪙)', price: '149 ₽', type: 'starter', consumable: false },
            { id: 'coin_pack_small', title: '100 Монет', price: '49 ₽', type: 'coins', amount: 100, consumable: true },
            { id: 'coin_pack_medium', title: '300 Монет', price: '99 ₽', type: 'coins', amount: 300, consumable: true },
            { id: 'coin_pack_large', title: '1000 Монет', price: '249 ₽', type: 'coins', amount: 1000, consumable: true }
        ];
    }

    show() {
        const { width, height } = this.scene.cameras.main;
        const centerX = width / 2;
        const centerY = height / 2;

        this.destroy();

        AnalyticsManager.logEvent('shop_opened');

        this.container = this.scene.add.container(0, 0).setDepth(300);

        const overlay = this.scene.add.rectangle(centerX, centerY, width, height, 0x000000, 0.8)
            .setInteractive();

        const bg = this.scene.add.image(centerX, centerY, 'panel_scroll')
            .setDisplaySize(360, 520);

        const titleText = this.scene.add.text(centerX, centerY - 210, 'МАГАЗИН', {
            fontSize: '24px',
            fontStyle: 'bold',
            color: '#2c3e50'
        }).setOrigin(0.5);

        const closeBtn = UIBuilder.createIconButton(this.scene, centerX + 150, centerY - 230, 'btn_close', () => {
            soundManager.playClick?.(this.scene);
            this.close();
        }, 0.5);

        this.container.add([overlay, bg, titleText, closeBtn]);
        this.renderProducts(centerX, centerY - 140);

        this.container.setScale(0);
        this.scene.tweens.add({
            targets: this.container,
            scale: 1,
            duration: 250,
            ease: 'Back.easeOut'
        });

        this.createBlockingOverlay();
    }

    createBlockingOverlay() {
        const { width, height } = this.scene.cameras.main;
        this.overlay = this.scene.add.container(0, 0).setDepth(400).setVisible(false);

        const bg = this.scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6)
            .setInteractive({ useHandCursor: false })
            .setDepth(400);

        const spinner = this.scene.add.text(width / 2, height / 2 - 20, '⏳', {
            fontSize: '48px'
        }).setOrigin(0.5).setDepth(401);

        const label = this.scene.add.text(width / 2, height / 2 + 30, 'Обработка покупки...', {
            fontSize: '20px',
            color: '#ffffff',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(401);

        this.scene.tweens.add({
            targets: spinner,
            angle: 360,
            duration: 1500,
            repeat: -1,
            ease: 'Linear'
        });

        this.overlay.add([bg, spinner, label]);
        this.scene.add.existing(this.overlay);
    }

    showBlockingOverlay() {
        if (this.overlay) {
            this.overlay.setVisible(true);
        }
    }

    hideBlockingOverlay() {
        if (this.overlay) {
            this.overlay.setVisible(false);
        }
    }

    renderProducts(startX, startY) {
        if (this.productElements) {
            this.productElements.forEach(el => el.destroy());
        }
        this.productElements = [];

        let currentY = startY;

        this.products.forEach(product => {
            if (product.id === 'remove_ads' && purchases.adsRemoved) {
                this.createPurchasedRow(startX, currentY, product.title);
            } else if (product.id === 'starter_pack' && purchases.starterPackBought) {
                this.createPurchasedRow(startX, currentY, 'Стартовый набор');
            } else {
                this.createBuyRow(startX, currentY, product);
            }
            currentY += 75;
        });
    }

    createPurchasedRow(x, y, title) {
        const bg = this.scene.add.rectangle(x, y, 280, 60, 0xbdc3c7, 0.4).setStrokeStyle(2, 0x7f8c8d);
        const text = this.scene.add.text(x, y, `${title}\n(Куплено)`, {
            fontSize: '16px',
            color: '#7f8c8d',
            align: 'center'
        }).setOrigin(0.5);
        this.container.add([bg, text]);
        this.productElements.push(bg, text);
    }

    createBuyRow(x, y, product) {
        const bg = this.scene.add.rectangle(x, y, 280, 60, 0xffffff, 0.1).setStrokeStyle(2, 0xf39c12);

        const title = this.scene.add.text(x - 130, y, product.title, {
            fontSize: '16px',
            fontStyle: 'bold',
            color: '#2c3e50',
            wordWrap: { width: 150 }
        }).setOrigin(0, 0.5);

        const buyBtn = UIBuilder.createWoodenButton(
            this.scene,
            x + 80,
            y,
            product.price,
            () => {
                soundManager.playClick?.(this.scene);
                this.processPurchase(product);
            },
            'btn_wood_medium',
            0.55
        );

        this.container.add([bg, title, buyBtn]);
        this.productElements.push(bg, title, buyBtn);
    }

    async processPurchase(product) {
        if (this.isProcessing) {
            console.warn('[ShopModal] Покупка уже обрабатывается');
            return;
        }
        this.isProcessing = true;
        this.showBlockingOverlay();

        const platformManager = platform;
        this.showToast('Открытие кассы...');

        AnalyticsManager.logEvent('purchase_started', { product_id: product.id, product_type: product.type });

        try {
            if (!platform.capabilities.purchases) {
                throw new Error('Покупки на этой платформе пока не настроены');
            }

            const purchase = await platformManager.purchaseProduct(product.id);

            AnalyticsManager.logEvent('purchase_success', { product_id: product.id });

            // ✅ КРИТИЧЕСКОЕ ИСПРАВЛЕНИЕ:
            // Сначала потребляем покупку, только потом начисляем награду.
            // consumePurchase() НЕ бросает исключение при ошибке (возвращает false) — раньше
            // возвращаемое значение просто игнорировалось, и grantReward() вызывался всегда,
            // даже если потребление на стороне Yandex не удалось. Из-за этого при сетевом сбое
            // покупка оставалась непотреблённой и могла быть засчитана повторно при следующем
            // restorePurchases(), задваивая награду.
            if (product.consumable) {
                const consumed = await platformManager.consumePurchase(purchase.purchaseToken);
                if (!consumed) {
                    throw new Error('Не удалось подтвердить покупку (consumePurchase). Попробуйте ещё раз.');
                }
            }

            // Начисляем награду только после успешного потребления
            this.grantReward(product);

            // Синхронизация с облаком
            try {
                await platformManager.saveData();
                devLog('[ShopModal] Данные синхронизированы с облаком после покупки');
            } catch (saveError) {
                console.warn('[ShopModal] Не удалось синхронизировать с облаком:', saveError);
                this.showToast('Прогресс сохранён локально, будет синхронизирован позже');
            }

            this.showToast('Успешная покупка!');

            const { width, height } = this.scene.cameras.main;
            this.renderProducts(width / 2, height / 2 - 140);

        } catch (error) {
            console.warn('[ShopModal] Ошибка покупки:', error);
            AnalyticsManager.logEvent('purchase_failed', { product_id: product.id, error: error.message || 'unknown' });
            this.showToast('Покупка отменена или недоступна');
        } finally {
            // ✅ Оверлей гарантированно скрывается и флаг сбрасывается
            this.hideBlockingOverlay();
            this.isProcessing = false;
        }
    }

    grantReward(product) {
        if (product.type === 'no_ads') {
            purchases.setAdsRemoved(true);
        } else if (product.type === 'starter') {
            purchases.setStarterPackBought(true);
            economy.addCoins(250);
        } else if (product.type === 'coins') {
            economy.addCoins(product.amount);
        }
    }

    showToast(message) {
        if (this.scene.showToast) {
            this.scene.showToast(message);
        } else {
            const { width } = this.scene.cameras.main;
            const toast = this.scene.add.text(width / 2, 120, message, {
                fontSize: '16px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2c3e50', padding: { x: 16, y: 8 }
            }).setOrigin(0.5).setDepth(400);

            this.scene.tweens.add({
                targets: toast, y: 90, alpha: 0, duration: 1500, ease: 'Power2',
                onComplete: () => toast.destroy()
            });
        }
    }

    close() {
        if (!this.container) return;
        this.scene.tweens.add({
            targets: this.container,
            alpha: 0,
            duration: 200,
            onComplete: () => this.destroy()
        });
    }

    destroy() {
        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }
        if (this.overlay) {
            this.overlay.destroy(true);
            this.overlay = null;
        }
        this.isProcessing = false;
        this.productElements = [];
    }
}
// src/scenes/MenuScene.js
import Phaser from 'phaser';
import { DailyRewardModal } from '../components/DailyRewardModal.js';
import ShopModal from '../components/ShopModal.js';
import { LeaderboardModal } from '../components/LeaderboardModal.js';
import { soundManager } from '../utils/SoundManager.js';
import { YandexManager } from '../managers/YandexManager.js';
import { UIBuilder } from '../utils/UIBuilder.js';
import { economy, progress, eventBus } from '../repositories/index.js';

export class MenuScene extends Phaser.Scene {
    constructor() {
        super('MenuScene');
        this.onCoinsUpdatedHandler = null;
        this.shopModal = null;
        this.lbModal = null;
        this.dailyModal = null; // добавим для очистки
    }

    create() {
        const { width, height } = this.cameras.main;
        this.events.once('shutdown', this.cleanup, this);

        // ✅ Переносим notifyReady() сюда (после полной загрузки ресурсов и готовности UI)
        YandexManager.getInstance().notifyReady();

        this.onCoinsUpdatedHandler = (coins) => this.updateCoinsUI(coins);
        eventBus.on('coinsUpdated', this.onCoinsUpdatedHandler);

        this.add.image(width / 2, height / 2, 'background').setDisplaySize(width, height);
        this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.3);

        this.createCoinsUI(width - 70, 40);

        const shopBtn = this.add.image(width - 40, 100, 'icon_chest')
            .setDisplaySize(44, 44).setInteractive({ useHandCursor: true });
        shopBtn.on('pointerdown', () => {
            soundManager.playClick?.(this);
            if (!this.shopModal) this.shopModal = new ShopModal(this);
            this.shopModal.show();
        });

        const lbBtn = this.add.image(width - 40, 160, 'icon_trophy')
            .setDisplaySize(44, 44).setInteractive({ useHandCursor: true });
        lbBtn.on('pointerdown', () => {
            soundManager.playClick?.(this);
            if (!this.lbModal) this.lbModal = new LeaderboardModal(this);
            this.lbModal.show();
        });

        this.add.text(width / 2, height / 3, 'РЕБУСЫ', {
            fontFamily: 'Arial', fontSize: '64px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);

        this.add.text(width / 2, height / 3 + 80, 'Угадай слово', {
            fontFamily: 'Arial', fontSize: '32px', color: '#d0d0d0'
        }).setOrigin(0.5);

        const playBtn = this.add.image(width / 2, height / 2 + 50, 'btn_play').setInteractive({ useHandCursor: true });
        this.add.text(width / 2, height / 2 + 50, 'ИГРАТЬ', {
            fontFamily: 'Arial', fontSize: '36px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);

        playBtn.on('pointerdown', () => {
            const playerData = this.registry.get('playerData') || {};
            // ✅ ИСПРАВЛЕНО: в playerData поле называется currentLevel (не currentLevelIndex) —
            // раньше это работало только "случайно", благодаря fallback через ??.
            const savedLevelIndex = playerData.currentLevel !== undefined
                ? playerData.currentLevel - 1
                : progress.getCurrentLevel() - 1;
            this.scene.start('GameScene', { levelIndex: savedLevelIndex });
        });

        UIBuilder.createWoodenButton(this, width / 2, height / 2 + 130, 'ПРИГЛАСИТЬ ДРУГА', async () => {
            soundManager.playClick?.(this);
            const success = await YandexManager.getInstance().inviteFriend();
            if (success) {
                this.showToast('Приглашение отправлено! +50 🪙');
                economy.addCoins(50);
            } else {
                this.showToast('Приглашения временно недоступны.');
            }
        }, 'btn_wood_long', 0.6);

        this.add.text(width / 2, height - 40, 'v 1.0.0', {
            fontFamily: 'Arial', fontSize: '18px', color: '#aaaaaa'
        }).setOrigin(0.5);

        // Сохраняем ссылку на модалку, чтобы можно было закрыть при очистке
        this.dailyModal = new DailyRewardModal(this);
        this.dailyModal.show(() => {
            // Можно ничего не делать
        });
    }

    createCoinsUI(x, y) {
        this.coinsContainer = this.add.container(x, y).setDepth(30);
        const bg = this.add.rectangle(0, 0, 100, 36, 0x000000, 0.5).setStrokeStyle(2, 0xf1c40f);
        const coinIcon = this.add.text(-35, 0, '🪙', { fontSize: '18px' }).setOrigin(0.5);
        this.coinsText = this.add.text(10, 0, `${economy.getCoins()}`, { fontSize: '16px', fontStyle: 'bold', color: '#f1c40f' }).setOrigin(0.5);
        this.coinsContainer.add([bg, coinIcon, this.coinsText]);
    }

    updateCoinsUI(coins) {
        const coinAmount = coins !== undefined ? coins : economy.getCoins();
        if (this.coinsText) this.coinsText.setText(`${coinAmount}`);
    }

    showToast(message) {
        const { width } = this.cameras.main;
        const toast = this.add.text(width / 2, 100, message, {
            fontSize: '16px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2c3e50', padding: { x: 16, y: 8 }
        }).setOrigin(0.5).setDepth(200);

        this.tweens.add({
            targets: toast, y: 80, alpha: 0, duration: 1500, ease: 'Power2',
            onComplete: () => toast.destroy()
        });
    }

    cleanup() {
        if (this.onCoinsUpdatedHandler) {
            eventBus.off('coinsUpdated', this.onCoinsUpdatedHandler);
            this.onCoinsUpdatedHandler = null;
        }
        if (this.shopModal) {
            this.shopModal.destroy();
            this.shopModal = null;
        }
        if (this.lbModal) {
            this.lbModal.destroy();
            this.lbModal = null;
        }
        if (this.dailyModal) {
            if (typeof this.dailyModal.close === 'function') this.dailyModal.close();
            this.dailyModal = null;
        }
        this.events.off('shutdown', this.cleanup, this);
    }
}
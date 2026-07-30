// src/scenes/MapScene.js
import Phaser from 'phaser';
import { getChapterInfo } from '../data/campaign-chapters.js';
import { UIBuilder } from '../utils/UIBuilder.js';
import { DailyQuestsModal } from '../components/DailyQuestsModal.js';
import { SettingsModal } from '../components/SettingsModal.js';
import { DailyRewardModal } from '../components/DailyRewardModal.js';
import { StoryModal } from '../components/StoryModal.js';
import ShopModal from '../components/ShopModal.js';
import { LeaderboardModal } from '../components/LeaderboardModal.js';
import { DailyQuestsManager } from '../managers/DailyQuestsManager.js';
import { dailyRewardManager } from '../managers/DailyRewardManager.js';
import { safeImage } from '../utils/safeImage.js';
import { YandexManager } from '../managers/YandexManager.js';
import { soundManager } from '../utils/SoundManager.js';
import { economy, progress, eventBus } from '../repositories/index.js';

export class MapScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MapScene' });
        this.nodesList = [];
        this.linesList = [];
        this.onCoinsUpdatedHandler = null;
        this.storyModal = null;
        this.settingsModal = null;
        this.shopModal = null;
        this.lbModal = null;
        this.dailyQuestsModal = null;
        this.dailyRewardModal = null;
        this.isDestroyed = false;
        this.mapContainer = null;
        this.pointerDownHandler = null;
        this.pointerMoveHandler = null;
        this.pointerUpHandler = null;
    }

    create() {
        const width = this.cameras.main.width;
        const height = this.cameras.main.height;
        const currentLevel = progress.getCurrentLevel() - 1; // 0-based

        this.isDestroyed = false;
        this.events.once('shutdown', this.cleanup, this);

        this.storyModal = new StoryModal(this);
        this.onCoinsUpdatedHandler = (coins) => this.updateCoinsUI(coins);
        eventBus.on('coinsUpdated', this.onCoinsUpdatedHandler);

        this.add.image(width / 2, height / 2, 'map_bg').setDisplaySize(width, height);

        UIBuilder.createIconButton(this, 40, 40, 'btn_home', () => {
            soundManager.playClick?.(this);
            this.scene.start('GameScene');
        }, 0.5);

        UIBuilder.createIconButton(this, width - 40, 40, 'btn_settings', () => {
            soundManager.playClick?.(this);
            if (!this.settingsModal) {
                this.settingsModal = new SettingsModal(this, { 
                    onClose: () => { this.settingsModal = null; } 
                });
            }
            this.settingsModal.show();
        }, 0.5);

        const shopBtn = this.add.image(width - 40, 100, 'icon_chest')
            .setDisplaySize(44, 44)
            .setInteractive({ useHandCursor: true });
        shopBtn.on('pointerdown', () => {
            soundManager.playClick?.(this);
            if (!this.shopModal) this.shopModal = new ShopModal(this);
            this.shopModal.show();
        });

        const lbBtn = this.add.image(width - 40, 160, 'icon_trophy')
            .setDisplaySize(44, 44)
            .setInteractive({ useHandCursor: true });
        lbBtn.on('pointerdown', () => {
            soundManager.playClick?.(this);
            if (!this.lbModal) this.lbModal = new LeaderboardModal(this);
            this.lbModal.show();
        });

        this.createCoinsUI(width - 120, 40);

        this.add.text(width / 2, 40, 'КАРТА ЭКСПЕДИЦИИ', {
            fontSize: '22px', fontStyle: 'bold', color: '#f1c40f', stroke: '#000000', strokeThickness: 4
        }).setOrigin(0.5).setDepth(20);

        this.createQuestButton(40, 100);
        this.createDailyRewardButton(40, 160);

        const inviteBtn = UIBuilder.createWoodenButton(this, 90, height - 50, 'ПРИГЛАСИТЬ', async () => {
            soundManager.playClick?.(this);
            const success = await YandexManager.getInstance().inviteFriend();
            if (success) {
                this.showToast('Приглашение отправлено! +50 🪙');
                economy.addCoins(50);
            } else {
                this.showToast('Приглашения временно недоступны.');
            }
        }, 'btn_wood_medium', 0.5);

        this.createInfiniteLevelNodes(width, height, currentLevel);
    }

    createCoinsUI(x, y) {
        this.coinsContainer = this.add.container(x, y).setDepth(25);
        const bg = this.add.rectangle(0, 0, 90, 32, 0x000000, 0.5).setStrokeStyle(2, 0xf1c40f);
        const coinIcon = this.add.text(-30, 0, '🪙', { fontSize: '16px' }).setOrigin(0.5);
        this.coinsText = this.add.text(8, 0, `${economy.getCoins()}`, { fontSize: '14px', fontStyle: 'bold', color: '#f1c40f' }).setOrigin(0.5);
        this.coinsContainer.add([bg, coinIcon, this.coinsText]);
    }

    updateCoinsUI(coins) {
        const coinAmount = coins !== undefined ? coins : economy.getCoins();
        if (this.coinsText) this.coinsText.setText(`${coinAmount}`);
    }

    createQuestButton(x, y) {
        const scrollBtn = this.add.image(x, y, 'icon_scroll')
            .setDisplaySize(44, 44)
            .setInteractive({ useHandCursor: true })
            .setDepth(20);
        
        // ✅ 'icon_badge' не был загружен в PreloadScene и файла нет в public/assets —
        // используется красная точка-заглушка, пока не добавлен реальный ассет.
        this.questBadge = safeImage(this, x + 14, y - 14, 'icon_badge', { size: 16, color: 0xe74c3c })
            .setDisplaySize(16, 16)
            .setDepth(21)
            .setVisible(false);

        scrollBtn.on('pointerdown', () => {
            soundManager.playClick?.(this);
            this.tweens.add({
                targets: scrollBtn,
                scale: 0.85,
                duration: 80,
                yoyo: true,
                onComplete: () => {
                    if (!this.dailyQuestsModal) {
                        this.dailyQuestsModal = new DailyQuestsModal(this, { 
                            onRewardClaimed: (coins) => {
                                economy.addCoins(coins);
                                this.updateQuestBadge();
                            }
                        });
                    }
                    this.dailyQuestsModal.show();
                }
            });
        });
        this.updateQuestBadge();
    }

    createDailyRewardButton(x, y) {
        const rewardBtn = this.add.image(x, y, 'icon_scroll')
            .setDisplaySize(44, 44)
            .setInteractive({ useHandCursor: true })
            .setDepth(20);
        
        // ✅ 'icon_badge' не был загружен в PreloadScene и файла нет в public/assets —
        // используется красная точка-заглушка, пока не добавлен реальный ассет.
        this.dailyRewardBadge = safeImage(this, x + 14, y - 14, 'icon_badge', { size: 16, color: 0xe74c3c })
            .setDisplaySize(16, 16)
            .setDepth(21)
            .setVisible(false);

        rewardBtn.on('pointerdown', () => {
            soundManager.playClick?.(this);
            if (!this.dailyRewardModal) {
                this.dailyRewardModal = new DailyRewardModal(this);
            }
            this.dailyRewardModal.show(() => {
                this.updateDailyRewardBadge();
                // Не обнуляем ссылку здесь, чтобы модалка могла сама себя уничтожить
                // (она вызовет close, который обнулит container, но не саму ссылку)
                // Мы обнулим в cleanup, а здесь просто обновим бейдж.
                // this.dailyRewardModal = null; // <- не делаем этого здесь
            });
        });
        this.updateDailyRewardBadge();
    }

    updateQuestBadge() {
        try {
            const manager = DailyQuestsManager.getInstance ? DailyQuestsManager.getInstance() : DailyQuestsManager;
            const quests = typeof manager.getQuests === 'function' ? manager.getQuests() : [];
            const hasClaimable = quests.some(q => {
                const targetValue = q.maxProgress ?? q.target ?? 1;
                return q.progress >= targetValue && !q.claimed;
            });
            if (this.questBadge) this.questBadge.setVisible(hasClaimable);
        } catch (e) {
            // Если менеджер не инициализирован, просто скрываем бейдж
            if (this.questBadge) this.questBadge.setVisible(false);
        }
    }

    updateDailyRewardBadge() {
        try {
            // ✅ ИСПРАВЛЕНО: раньше здесь использовался класс DailyRewardManager вместо
            // экспортируемого singleton'а — isAvailable() метод экземпляра, а не статический,
            // поэтому проверка всегда была false и бейдж никогда не показывался.
            const isAvailable = dailyRewardManager.isAvailable();
            if (this.dailyRewardBadge) this.dailyRewardBadge.setVisible(isAvailable);
        } catch (e) {
            if (this.dailyRewardBadge) this.dailyRewardBadge.setVisible(false);
        }
    }

    createInfiniteLevelNodes(width, height, currentLevel) {
        // Очищаем предыдущие данные, если они есть
        this.clearMapNodes();

        const startY = height - 120;
        const stepY = 85;
        const minLevelToShow = Math.max(0, currentLevel - 15);
        const maxLevelToShow = currentLevel + 35;

        this.nodesList = [];
        this.linesList = [];
        this.mapContainer = this.add.container(0, 0);

        // Рисуем линии между узлами
        for (let i = minLevelToShow + 1; i <= maxLevelToShow; i++) {
            const prevX = width / 2 + Math.sin((i - 1) * 0.8) * 110;
            const prevY = startY - ((i - 1) * stepY);
            const currX = width / 2 + Math.sin(i * 0.8) * 110;
            const currY = startY - (i * stepY);

            const isLinePassed = i <= currentLevel;
            const line = this.add.graphics();
            line.lineStyle(6, isLinePassed ? 0x2ecc71 : 0x7f8c8d, 0.7);
            line.lineBetween(prevX, prevY, currX, currY);
            this.mapContainer.add(line);
            this.linesList.push({ graphic: line, y: (prevY + currY) / 2 });
        }

        // Рисуем узлы
        for (let i = minLevelToShow; i <= maxLevelToShow; i++) {
            const x = width / 2 + Math.sin(i * 0.8) * 110;
            const y = startY - (i * stepY);

            const isPassed = i < currentLevel;
            const isCurrent = i === currentLevel;
            const isLocked = i > currentLevel;
            const nodeElements = [];

            // Подпись главы
            if (i % 8 === 0) {
                const chapter = getChapterInfo(i);
                const chapterTitle = chapter?.title || `Экспедиция ${Math.floor(i / 8) + 1}`;
                const chapterTag = this.add.text(width / 2, y + 42, `Глава ${Math.floor(i / 8) + 1}: ${chapterTitle}`, {
                    fontSize: '11px', fontStyle: 'bold', color: '#f1c40f', backgroundColor: '#111111', padding: { x: 8, y: 3 }
                }).setOrigin(0.5);
                this.mapContainer.add(chapterTag);
                nodeElements.push(chapterTag);
            }

            let nodeTexture = 'map_node_passed';
            if (isCurrent) nodeTexture = 'map_node_current';
            if (isLocked) nodeTexture = 'map_node_locked';

            const nodeBg = this.add.image(x, y, nodeTexture)
                .setDisplaySize(isCurrent ? 52 : 42, isCurrent ? 52 : 42);
            
            let nodeContent = null;
            if (isLocked) {
                nodeContent = this.add.image(x, y, 'icon_lock').setDisplaySize(20, 20);
            } else {
                nodeContent = this.add.text(x, y, `${i + 1}`, {
                    fontSize: '16px', fontStyle: 'bold', color: '#ffffff'
                }).setOrigin(0.5);
            }

            if (!isLocked) {
                nodeBg.setInteractive({ useHandCursor: true });
                nodeBg.on('pointerdown', () => {
                    if (!this.hasDragged) {
                        this.scene.start('GameScene', { levelIndex: i });
                    }
                });
            }

            // Анимация для текущего узла
            if (isCurrent) {
                this.tweens.add({
                    targets: [nodeBg, nodeContent],
                    scaleX: 1.15,
                    scaleY: 1.15,
                    duration: 600,
                    yoyo: true,
                    repeat: -1
                });
            }

            this.mapContainer.add([nodeBg, nodeContent]);
            nodeElements.push(nodeBg, nodeContent);

            // Артефакты в конце глав
            if ((i + 1) % 8 === 0) {
                const isArtifactCollected = i < currentLevel;
                const artifactX = x + (x > width / 2 ? -48 : 48);
                const artifactY = y - 10;
                const artifactIcon = this.add.image(artifactX, artifactY, 'icon_trophy')
                    .setDisplaySize(32, 32)
                    .setInteractive({ useHandCursor: true });

                if (isArtifactCollected) {
                    artifactIcon.setAlpha(1.0);
                    this.tweens.add({
                        targets: artifactIcon,
                        y: artifactY - 4,
                        duration: 1200,
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut'
                    });
                } else {
                    artifactIcon.setAlpha(0.45).setTint(0x555555);
                }

                artifactIcon.on('pointerdown', () => {
                    if (!this.hasDragged) {
                        soundManager.playClick?.(this);
                        this.storyModal.showArtifactView(i);
                    }
                });

                this.mapContainer.add(artifactIcon);
                nodeElements.push(artifactIcon);
            }
            this.nodesList.push({ elements: nodeElements, y: y });
        }

        const maxScrollY = (maxLevelToShow * stepY) - height + 200;
        this.setupMapScrolling(width, height, startY, currentLevel, stepY, maxScrollY);
    }

    clearMapNodes() {
        // Удаляем старый контейнер, если он есть
        if (this.mapContainer) {
            this.mapContainer.destroy(true);
            this.mapContainer = null;
        }
        this.nodesList = [];
        this.linesList = [];
    }

    setupMapScrolling(width, screenHeight, startY, currentLevel, stepY, maxScrollY) {
        let isDragging = false;
        let startPointerY = 0;
        let startContainerY = 0;
        this.hasDragged = false;

        // Удаляем старые обработчики, если они были
        if (this.pointerDownHandler) {
            this.input.off('pointerdown', this.pointerDownHandler);
            this.pointerDownHandler = null;
        }
        if (this.pointerMoveHandler) {
            this.input.off('pointermove', this.pointerMoveHandler);
            this.pointerMoveHandler = null;
        }
        if (this.pointerUpHandler) {
            this.input.off('pointerup', this.pointerUpHandler);
            this.pointerUpHandler = null;
        }

        const targetY = (currentLevel * stepY) - (screenHeight / 2) + (screenHeight - startY);
        this.mapContainer.y = Phaser.Math.Clamp(targetY, 0, maxScrollY);
        this.updateCulling(this.mapContainer.y, screenHeight);

        this.pointerDownHandler = (pointer) => {
            isDragging = true;
            this.hasDragged = false;
            startPointerY = pointer.y;
            startContainerY = this.mapContainer.y;
        };

        this.pointerMoveHandler = (pointer) => {
            if (!isDragging) return;
            const deltaY = pointer.y - startPointerY;
            if (Math.abs(deltaY) > 8) this.hasDragged = true;
            this.mapContainer.y = Phaser.Math.Clamp(startContainerY + deltaY, 0, maxScrollY);
            this.updateCulling(this.mapContainer.y, screenHeight);
        };

        this.pointerUpHandler = () => {
            isDragging = false;
        };

        this.input.on('pointerdown', this.pointerDownHandler);
        this.input.on('pointermove', this.pointerMoveHandler);
        this.input.on('pointerup', this.pointerUpHandler);
    }

    updateCulling(containerY, screenHeight) {
        const minY = -containerY - 200;
        const maxY = -containerY + screenHeight + 200;

        for (let i = 0; i < this.nodesList.length; i++) {
            const item = this.nodesList[i];
            const isVisible = item.y >= minY && item.y <= maxY;
            for (let j = 0; j < item.elements.length; j++) {
                if (item.elements[j] && typeof item.elements[j].setVisible === 'function') {
                    item.elements[j].setVisible(isVisible);
                }
            }
        }

        for (let i = 0; i < this.linesList.length; i++) {
            const item = this.linesList[i];
            const isVisible = item.y >= minY && item.y <= maxY;
            if (item.graphic && typeof item.graphic.setVisible === 'function') {
                item.graphic.setVisible(isVisible);
            }
        }
    }

    showToast(message) {
        const { width } = this.cameras.main;
        const toast = this.add.text(width / 2, 100, message, {
            fontSize: '16px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2c3e50', padding: { x: 16, y: 8 }
        }).setOrigin(0.5).setDepth(200);

        this.tweens.add({
            targets: toast,
            y: 80,
            alpha: 0,
            duration: 1500,
            ease: 'Power2',
            onComplete: () => toast.destroy()
        });
    }

    cleanup() {
        if (this.isDestroyed) return;
        this.isDestroyed = true;

        // Отписываемся от событий
        if (this.onCoinsUpdatedHandler) {
            eventBus.off('coinsUpdated', this.onCoinsUpdatedHandler);
            this.onCoinsUpdatedHandler = null;
        }

        // Удаляем обработчики ввода
        if (this.pointerDownHandler) {
            this.input.off('pointerdown', this.pointerDownHandler);
            this.pointerDownHandler = null;
        }
        if (this.pointerMoveHandler) {
            this.input.off('pointermove', this.pointerMoveHandler);
            this.pointerMoveHandler = null;
        }
        if (this.pointerUpHandler) {
            this.input.off('pointerup', this.pointerUpHandler);
            this.pointerUpHandler = null;
        }
        // Альтернатива: this.input.removeAllListeners(), но это может задеть другие сцены

        // Останавливаем все твины
        this.tweens.killAll();

        // Уничтожаем модалки (с проверками)
        if (this.dailyQuestsModal) {
            if (typeof this.dailyQuestsModal.destroy === 'function') this.dailyQuestsModal.destroy();
            else if (typeof this.dailyQuestsModal.close === 'function') this.dailyQuestsModal.close();
            this.dailyQuestsModal = null;
        }
        if (this.settingsModal) {
            if (typeof this.settingsModal.destroy === 'function') this.settingsModal.destroy();
            else if (typeof this.settingsModal.close === 'function') this.settingsModal.close();
            this.settingsModal = null;
        }
        if (this.dailyRewardModal) {
            if (typeof this.dailyRewardModal.close === 'function') this.dailyRewardModal.close();
            else if (typeof this.dailyRewardModal.destroy === 'function') this.dailyRewardModal.destroy();
            this.dailyRewardModal = null;
        }
        if (this.storyModal) {
            if (typeof this.storyModal.destroy === 'function') this.storyModal.destroy();
            this.storyModal = null;
        }
        if (this.shopModal) {
            if (typeof this.shopModal.destroy === 'function') this.shopModal.destroy();
            this.shopModal = null;
        }
        if (this.lbModal) {
            if (typeof this.lbModal.destroy === 'function') this.lbModal.destroy();
            this.lbModal = null;
        }

        // Очищаем ссылки на элементы карты
        this.clearMapNodes();

        this.events.off('shutdown', this.cleanup, this);
    }
}
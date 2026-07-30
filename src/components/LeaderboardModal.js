// src/components/LeaderboardModal.js
import Phaser from 'phaser';
import { UIBuilder } from '../utils/UIBuilder.js';
import { YandexManager } from '../managers/YandexManager.js';
import { soundManager } from '../utils/SoundManager.js';

export class LeaderboardModal {
    constructor(scene) {
        this.scene = scene;
        this.container = null;
        this.listContainer = null;
        this.currentTab = 'level_score';
        this.entries = [];
        this.userRank = null;
        this.currentPage = 0;
        this.itemsPerPage = 6;
        this.isLoading = false;
    }

    show() {
        const { width, height } = this.scene.cameras.main;
        const centerX = width / 2;
        const centerY = height / 2;

        this.destroy();
        this.isLoading = false;

        this.container = this.scene.add.container(0, 0).setDepth(300);

        // Затемнение
        const overlay = this.scene.add.rectangle(centerX, centerY, width, height, 0x000000, 0.8)
            .setInteractive();
        
        // Фон
        const bg = this.scene.add.image(centerX, centerY, 'panel_scroll')
            .setDisplaySize(380, 560);

        // Заголовок
        const titleText = this.scene.add.text(centerX, centerY - 230, 'ТАБЛИЦА РЕКОРДОВ', {
            fontSize: '22px',
            fontStyle: 'bold',
            color: '#2c3e50'
        }).setOrigin(0.5);

        // Кнопка закрытия
        const closeBtn = UIBuilder.createIconButton(this.scene, centerX + 150, centerY - 240, 'btn_close', () => {
            soundManager.playClick?.(this.scene);
            this.close();
        }, 0.5);

        // Табы – теперь возвращают контейнеры
        this.btnTabLevels = this.createTabButton(centerX - 80, centerY - 180, 'ПО УРОВНЯМ', true, () => this.switchTab('level_score'));
        this.btnTabCoins = this.createTabButton(centerX + 80, centerY - 180, 'ПО МОНЕТАМ', false, () => this.switchTab('coins_total'));

        // Контейнер списка
        this.listContainer = this.scene.add.container(centerX, centerY - 120);

        // Пагинация
        this.btnPrev = UIBuilder.createWoodenButton(this.scene, centerX - 100, centerY + 180, '<', () => this.changePage(-1), 'btn_wood_medium', 0.4);
        this.btnNext = UIBuilder.createWoodenButton(this.scene, centerX + 100, centerY + 180, '>', () => this.changePage(1), 'btn_wood_medium', 0.4);
        
        this.pageText = this.scene.add.text(centerX, centerY + 180, '1/1', {
            fontSize: '16px', fontStyle: 'bold', color: '#2c3e50'
        }).setOrigin(0.5);

        // Кнопка обновления
        const refreshBtn = UIBuilder.createWoodenButton(this.scene, centerX, centerY + 230, 'ОБНОВИТЬ', () => {
            soundManager.playClick?.(this.scene);
            this.loadData();
        }, 'btn_wood_long', 0.5);

        // Добавляем все элементы в контейнер
        this.container.add([
            overlay,
            bg,
            titleText,
            closeBtn,
            this.btnTabLevels,   // теперь это контейнер
            this.btnTabCoins,    // теперь это контейнер
            this.listContainer,
            this.btnPrev,
            this.btnNext,
            this.pageText,
            refreshBtn
        ]);

        // Анимация
        this.container.setScale(0);
        this.scene.tweens.add({
            targets: this.container,
            scale: 1,
            duration: 250,
            ease: 'Back.easeOut',
            onComplete: () => this.loadData()
        });
    }

    /**
     * Создаёт кнопку-таб, возвращает контейнер с фоном и текстом
     */
    createTabButton(x, y, text, isActive, callback) {
        const container = this.scene.add.container(x, y);

        const bg = this.scene.add.rectangle(0, 0, 140, 40, isActive ? 0x2ecc71 : 0x95a5a6)
            .setInteractive({ useHandCursor: true });
        const label = this.scene.add.text(0, 0, text, { fontSize: '14px', fontStyle: 'bold', color: '#ffffff' })
            .setOrigin(0.5);

        container.add([bg, label]);

        bg.on('pointerdown', () => {
            soundManager.playClick?.(this.scene);
            callback();
        });

        // Сохраняем ссылку на bg для изменения цвета
        container.bg = bg;
        container.setActive = (active) => {
            bg.setFillStyle(active ? 0x2ecc71 : 0x95a5a6);
        };

        return container;
    }

    switchTab(tabName) {
        if (this.currentTab === tabName || this.isLoading) return;
        this.currentTab = tabName;
        this.btnTabLevels.setActive(tabName === 'level_score');
        this.btnTabCoins.setActive(tabName === 'coins_total');
        this.loadData();
    }

    async loadData() {
        if (this.isLoading) return;
        this.isLoading = true;
        this.renderLoading();

        try {
            const data = await YandexManager.getInstance().getLeaderboardEntries(this.currentTab);
            if (data) {
                this.entries = data.entries || [];
                this.userRank = data.userRank;
            } else {
                this.entries = [];
            }
            this.currentPage = 0;
            this.renderPage();
        } catch (e) {
            console.warn('[LeaderboardModal] Ошибка загрузки:', e);
            this.entries = [];
            this.renderPage();
        } finally {
            this.isLoading = false;
        }
    }

    changePage(delta) {
        if (this.isLoading) return;
        const maxPage = Math.max(0, Math.ceil(this.entries.length / this.itemsPerPage) - 1);
        const newPage = this.currentPage + delta;
        if (newPage >= 0 && newPage <= maxPage) {
            soundManager.playClick?.(this.scene);
            this.currentPage = newPage;
            this.renderPage();
        }
    }

    renderLoading() {
        this.listContainer.removeAll(true);
        const text = this.scene.add.text(0, 120, 'Загрузка...', { fontSize: '20px', color: '#7f8c8d' }).setOrigin(0.5);
        this.listContainer.add(text);
        this.btnPrev.setVisible(false);
        this.btnNext.setVisible(false);
        this.pageText.setVisible(false);
    }

    renderPage() {
        this.listContainer.removeAll(true);
        
        if (this.entries.length === 0) {
            const text = this.scene.add.text(0, 120, 'Нет данных', { fontSize: '20px', color: '#7f8c8d' }).setOrigin(0.5);
            this.listContainer.add(text);
            this.btnPrev.setVisible(false);
            this.btnNext.setVisible(false);
            this.pageText.setVisible(false);
            return;
        }

        const startIdx = this.currentPage * this.itemsPerPage;
        const pageEntries = this.entries.slice(startIdx, startIdx + this.itemsPerPage);

        let currentY = 0;
        const rowHeight = 45;

        pageEntries.forEach((entry) => {
            const isUser = entry.rank === this.userRank;
            const bg = this.scene.add.rectangle(0, currentY, 320, 38, isUser ? 0xf1c40f : 0xffffff, isUser ? 0.3 : 0.1)
                .setStrokeStyle(1, isUser ? 0xf39c12 : 0xbdc3c7);
            
            const nameStr = entry.player?.publicName || 'Скрытый игрок';
            const rankText = this.scene.add.text(-140, currentY, `#${entry.rank}`, { fontSize: '16px', fontStyle: 'bold', color: isUser ? '#d35400' : '#2c3e50' }).setOrigin(0, 0.5);
            const nameText = this.scene.add.text(-80, currentY, nameStr.substring(0, 15), { fontSize: '16px', color: '#34495e' }).setOrigin(0, 0.5);
            const scoreText = this.scene.add.text(140, currentY, entry.score.toString(), { fontSize: '16px', fontStyle: 'bold', color: '#27ae60' }).setOrigin(1, 0.5);

            this.listContainer.add([bg, rankText, nameText, scoreText]);
            currentY += rowHeight;
        });

        const maxPage = Math.max(0, Math.ceil(this.entries.length / this.itemsPerPage) - 1);
        this.pageText.setText(`${this.currentPage + 1}/${maxPage + 1}`);
        this.pageText.setVisible(true);
        this.btnPrev.setVisible(this.currentPage > 0);
        this.btnNext.setVisible(this.currentPage < maxPage);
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
        this.isLoading = false;
    }
}
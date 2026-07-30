// src/components/DebugPanel.js
import { economy, progress } from '../repositories/index.js';
import { CHAPTERS } from '../data/campaign-chapters.js';

export class DebugPanel {
    constructor(scene) {
        // Проверка – доступен только в локальной разработке
        const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        if (!isLocalhost) {
            console.warn('[DebugPanel] Доступен только в локальной разработке');
            // Создаём заглушку, чтобы методы не падали
            this.isVisible = false;
            this.container = null;
            this.scene = null;
            this.keyboardHandler = null;
            return;
        }

        this.scene = scene;
        this.isVisible = false;
        this.keyboardHandler = null;
        this.createPanel();
        this.bindEvents();
    }

    createPanel() {
        const width = this.scene.cameras.main.width;
        const height = this.scene.cameras.main.height;

        this.container = this.scene.add.container(width / 2, height / 2).setDepth(1000).setVisible(false);

        const bg = this.scene.add.rectangle(0, 0, 320, 420, 0x000000, 0.9)
            .setStrokeStyle(2, 0x2ecc71);

        const title = this.scene.add.text(0, -180, '🛠️ DEBUG PANEL (WOW)', {
            fontSize: '18px', fontStyle: 'bold', color: '#2ecc71'
        }).setOrigin(0.5);

        this.infoText = this.scene.add.text(0, -140, '', {
            fontSize: '13px', color: '#ffffff', align: 'center', wordWrap: { width: 290 }
        }).setOrigin(0.5);

        const btnNext = this.createButton(0, -80, '➡️ Следующий уровень (+1)', () => {
            const nextIdx = this.scene.currentLevelIndex + 1;
            this.scene.scene.restart({ levelIndex: nextIdx });
        });

        const btnPrev = this.createButton(0, -35, '⬅️ Предыдущий уровень (-1)', () => {
            const prevIdx = Math.max(0, this.scene.currentLevelIndex - 1);
            this.scene.scene.restart({ levelIndex: prevIdx });
        });

        const btnWin = this.createButton(0, 10, '🏆 Авто-Победа (Выиграть)', () => {
            if (this.scene.crosswordGrid && typeof this.scene.crosswordGrid.revealAll === 'function') {
                this.scene.crosswordGrid.revealAll();
            } else if (this.scene.wordsToFind) {
                this.scene.wordsToFind.forEach(w => this.scene.foundWords.add(w));
            }
            this.toggle();
            this.scene.onLevelComplete();
        });

        const btnCoins = this.createButton(0, 55, '🪙 Добавить +100 Монет', () => {
            economy.addCoins(100);
            if (this.scene.headerUI) {
                this.scene.headerUI.updateCoins(economy.getCoins());
            }
            this.updateInfo();
        });

        const btnReset = this.createButton(0, 100, '🔄 Сбросить прогресс к Ур.1', () => {
            progress.setCurrentLevel(1);
            this.scene.scene.restart({ levelIndex: 0 });
        });

        const btnClose = this.createButton(0, 155, '❌ Закрыть [Клавиша D]', () => {
            this.toggle();
        }, 0xe74c3c);

        this.container.add([bg, title, this.infoText, btnNext, btnPrev, btnWin, btnCoins, btnReset, btnClose]);
    }

    createButton(x, y, label, callback, color = 0x34495e) {
        const btnContainer = this.scene.add.container(x, y);

        const bg = this.scene.add.rectangle(0, 0, 260, 32, color)
            .setInteractive({ useHandCursor: true })
            .setStrokeStyle(1, 0xffffff);

        const text = this.scene.add.text(0, 0, label, {
            fontSize: '13px', fontStyle: 'bold', color: '#ffffff'
        }).setOrigin(0.5);

        btnContainer.add([bg, text]);

        bg.on('pointerdown', () => {
            this.scene.tweens.add({
                targets: btnContainer, scale: 0.95, duration: 50, yoyo: true,
                onComplete: callback
            });
        });

        return btnContainer;
    }

    bindEvents() {
        if (!this.scene.input.keyboard) return;

        this.keyboardHandler = () => {
            this.toggle();
        };

        this.scene.input.keyboard.on('keydown-D', this.keyboardHandler);
    }

    toggle() {
        if (!this.container) return;
        this.isVisible = !this.isVisible;
        this.container.setVisible(this.isVisible);
        if (this.isVisible) {
            this.updateInfo();
        }
    }

    updateInfo() {
        if (!this.scene) return;
        const idx = this.scene.currentLevelIndex;
        const info = this.scene.chapterInfo;
        const wordsStr = this.scene.wordsToFind ? this.scene.wordsToFind.join(', ') : 'Н/Д';
        const coins = economy.getCoins();

        this.infoText.setText(
            `Индекс уровня: ${idx} (Глава ${info?.chapterId || 1})\n` +
            `Буквы: [ ${this.scene.letters?.join(', ') || ''} ]\n` +
            `Слова (${this.scene.wordsToFind?.length || 0}): ${wordsStr}\n` +
            `Монет: ${coins}`
        );
    }

    destroy() {
        if (this.scene && this.scene.input && this.scene.input.keyboard && this.keyboardHandler) {
            this.scene.input.keyboard.off('keydown-D', this.keyboardHandler);
            this.keyboardHandler = null;
        }

        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }

        this.scene = null;
    }
}
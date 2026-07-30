// src/components/CrosswordGrid.js
import { soundManager } from '../utils/SoundManager.js';

export class CrosswordGrid {
    constructor(scene) {
        this.scene = scene;
        this.container = null;
        this.gridCells = new Map();
        this.cellMatrix = new Map();
        this._targetSelectionCallback = null;
    }

    create(wordsConfig) {
        this.destroy();

        this.container = this.scene.add.container(0, 0);

        const CELL_SIZE = 46;
        const CELL_GAP = 4;
        const STEP = CELL_SIZE + CELL_GAP;

        let minRow = Infinity, maxRow = -Infinity;
        let minCol = Infinity, maxCol = -Infinity;

        wordsConfig.forEach(cfg => {
            const len = cfg.word.length;
            if (cfg.dir === 'H') {
                minRow = Math.min(minRow, cfg.row);
                maxRow = Math.max(maxRow, cfg.row);
                minCol = Math.min(minCol, cfg.col);
                maxCol = Math.max(maxCol, cfg.col + len - 1);
            } else {
                minRow = Math.min(minRow, cfg.row);
                maxRow = Math.max(maxRow, cfg.row + len - 1);
                minCol = Math.min(minCol, cfg.col);
                maxCol = Math.max(maxCol, cfg.col);
            }
        });

        const gridCols = (maxCol - minCol) + 1;
        const gridRows = (maxRow - minRow) + 1;
        const gridWidth = gridCols * STEP;
        const gridHeight = gridRows * STEP;

        this.gridCells = new Map();
        this.cellMatrix = new Map();

        wordsConfig.forEach(cfg => {
            const wordCells = [];
            for (let i = 0; i < cfg.word.length; i++) {
                const r = cfg.dir === 'V' ? cfg.row + i : cfg.row;
                const c = cfg.dir === 'H' ? cfg.col + i : cfg.col;
                const key = `${r},${c}`;
                const currentLetter = cfg.word[i];

                if (!this.cellMatrix.has(key)) {
                    const localX = (c - minCol) * STEP + CELL_SIZE / 2;
                    const localY = (r - minRow) * STEP + CELL_SIZE / 2;

                    // Спрайт cell_empty
                    const bg = this.scene.add.image(localX, localY, 'cell_empty');
                    
                    // Вычисляем базовый масштаб для сохранения точного CELL_SIZE
                    const baseScale = CELL_SIZE / bg.width;
                    bg.setScale(baseScale);

                    const text = this.scene.add.text(localX, localY, currentLetter, {
                        fontSize: '22px',
                        fontStyle: 'bold',
                        color: '#ffffff',
                        stroke: '#1a252f',
                        strokeThickness: 3
                    }).setOrigin(0.5).setVisible(false);

                    const cellObj = { bg, text, letter: currentLetter, isOpened: false, baseScale };
                    this.container.add([bg, text]);
                    this.cellMatrix.set(key, cellObj);
                }
                wordCells.push(this.cellMatrix.get(key));
            }
            this.gridCells.set(cfg.word, wordCells);
        });

        const screenWidth = this.scene.cameras.main.width;
        const maxAllowedWidth = screenWidth - 40;
        const maxAllowedHeight = 330;

        const fitScale = Math.min(1, maxAllowedWidth / gridWidth, maxAllowedHeight / gridHeight);
        this.container.setScale(fitScale);

        const scaledWidth = gridWidth * fitScale;
        const scaledHeight = gridHeight * fitScale;

        this.container.x = (screenWidth - scaledWidth) / 2;
        this.container.y = 90 + (maxAllowedHeight - scaledHeight) / 2;
    }

    // ============================================================
    // ⚡ [CW-10 JUICE] СОЧНОЕ ОТКРЫТИЕ СЛОВА
    // ============================================================
    revealWord(word, timePlugin = this.scene.time, tweensPlugin = this.scene.tweens) {
        const cells = this.gridCells.get(word);
        if (!cells) return;

        cells.forEach((cell, index) => {
            timePlugin.delayedCall(index * 90, () => {
                const isFirstTimeVisible = !cell.text.visible;
                cell.text.setVisible(true);
                cell.isOpened = true;

                if (!isFirstTimeVisible) {
                    tweensPlugin.add({
                        targets: [cell.bg, cell.text],
                        scale: cell.baseScale * 1.15,
                        duration: 100,
                        yoyo: true
                    });
                    return;
                }

                cell.bg.setTint(0xf1c40f);
                if (soundManager?.playTilePop) {
                    soundManager.playTilePop(this.scene, index);
                }

                tweensPlugin.add({
                    targets: [cell.bg, cell.text],
                    scaleX: cell.baseScale * 1.35,
                    scaleY: cell.baseScale * 1.35,
                    duration: 140,
                    ease: 'Back.easeOut',
                    yoyo: true,
                    onComplete: () => {
                        cell.bg.setTint(0x2ecc71);
                    }
                });
            });
        });
    }

    /**
     * Мгновенное открытие слова без анимации
     */
    revealWordInstant(word) {
        const cells = this.gridCells.get(word);
        if (!cells) return;

        cells.forEach(cell => {
            cell.text.setVisible(true);
            cell.bg.setTint(0x2ecc71);
            cell.isOpened = true;
        });
    }

    // ============================================================
    // 💡 ЛОГИКА ПОДСКАЗОК (HINT SYSTEM)
    // ============================================================

    revealRandomLetter() {
        const hiddenCells = [];
        this.cellMatrix.forEach(cellObj => {
            if (!cellObj.text.visible) {
                hiddenCells.push(cellObj);
            }
        });

        if (hiddenCells.length === 0) return null;

        const randomCell = Phaser.Utils.Array.GetRandom(hiddenCells);
        this.revealCell(randomCell);
        return randomCell;
    }

    revealCell(cellObj) {
        if (!cellObj || cellObj.text.visible) return;

        cellObj.text.setVisible(true);
        cellObj.isOpened = true;
        cellObj.bg.setTint(0xf1c40f);

        if (soundManager?.playTilePop) {
            soundManager.playTilePop(this.scene, 0);
        }

        this.scene.tweens.add({
            targets: [cellObj.bg, cellObj.text],
            scale: cellObj.baseScale * 1.3,
            duration: 150,
            yoyo: true,
            ease: 'Back.easeOut',
            onComplete: () => {
                cellObj.bg.setTint(0x2ecc71);
            }
        });
    }

    enableTargetSelectionMode(onCellSelectedCallback) {
        // ✅ Запоминаем колбэк, чтобы гарантированно вызвать его (с null), если режим будет
        // отменён без выбора ячейки — иначе вызывающий код (например, GameScene.useTargetHint)
        // может навсегда остаться в состоянии isProcessing = true, если игрок уйдёт с уровня
        // не выбрав ячейку.
        this._targetSelectionCallback = onCellSelectedCallback || null;

        this.cellMatrix.forEach((cellObj) => {
            if (!cellObj.text.visible) {
                cellObj.bg.setInteractive({ useHandCursor: true });
                cellObj.bg.setTint(0xf39c12);

                this.scene.tweens.add({
                    targets: cellObj.bg,
                    scale: cellObj.baseScale * 1.12,
                    duration: 350,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });

                cellObj.bg.once('pointerdown', () => {
                    // Забираем и очищаем колбэк ДО disableTargetSelectionMode(), чтобы тот не
                    // вызвал его повторно с null (он это делает для "отменённого" режима).
                    const callback = this._targetSelectionCallback;
                    this._targetSelectionCallback = null;
                    // disableTargetSelectionMode() гасит "пульсирующий" твин выбора режима на
                    // ВСЕХ ячейках — это обязательно должно произойти ДО revealCell(), иначе
                    // killTweensOf() оборвёт анимацию открытия только что выбранной ячейки.
                    this.disableTargetSelectionMode();
                    this.revealCell(cellObj);
                    if (callback) callback(cellObj);
                });
            }
        });
    }

    /**
     * Явная отмена режима прицельной подсказки (например, при выходе с уровня).
     * Гарантированно вызывает отложенный колбэк с null, если он ещё не был вызван.
     */
    cancelTargetSelectionMode() {
        this.disableTargetSelectionMode();
    }

    disableTargetSelectionMode() {
        this.cellMatrix.forEach((cellObj) => {
            if (!cellObj || !cellObj.bg || !cellObj.bg.active) return;

            if (cellObj.bg.input) {
                cellObj.bg.disableInteractive();
            }

            if (this.scene && this.scene.tweens) {
                this.scene.tweens.killTweensOf(cellObj.bg);
            }

            if (!cellObj.isOpened) {
                cellObj.bg.clearTint();
            }
            cellObj.bg.setScale(cellObj.baseScale);
        });

        // ✅ Если колбэк выбора ячейки ещё "висит" (никто не выбрал ячейку) — вызываем его
        // с null, чтобы вызывающий код мог корректно сбросить своё состояние (isProcessing и т.п.)
        if (this._targetSelectionCallback) {
            const callback = this._targetSelectionCallback;
            this._targetSelectionCallback = null;
            callback(null);
        }
    }

    /**
     * Проверяет, раскрыт ли кроссворд полностью (все ячейки открыты)
     * @returns {boolean} true, если все ячейки открыты
     */
    isFullySolved() {
        if (!this.cellMatrix || this.cellMatrix.size === 0) {
            return false;
        }

        for (const cellObj of this.cellMatrix.values()) {
            if (!cellObj.isOpened && !cellObj.text.visible) {
                return false;
            }
        }
        return true;
    }

    destroy() {
        try {
            this.disableTargetSelectionMode();
        } catch (e) {
            console.warn('[CrosswordGrid] Предупреждение при отключении интерактива:', e);
        }

        this.cellMatrix.forEach((cellObj) => {
            if (this.scene && this.scene.tweens) {
                this.scene.tweens.killTweensOf([cellObj.bg, cellObj.text]);
            }
        });

        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }
        this.gridCells.clear();
        this.cellMatrix.clear();
    }
}
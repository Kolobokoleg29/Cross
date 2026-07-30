// game-grid-metrics.mjs
// Дублирует формулу расчёта размера клетки из GameScene.buildGrid(), чтобы
// генератор мог заранее (а не постфактум через предупреждение) отбраковывать
// сетки, которые на реальном экране получатся слишком мелкими для чтения.
//
// Если поменяете константы в GameScene.js (topMargin, отступы, canvas
// width/height из main.js) — обновите и здесь, иначе проверка разъедется
// с реальной игрой.

export const CANVAS_WIDTH = 720;
export const CANVAS_HEIGHT = 1280;
const TOP_MARGIN = 120;
const BOTTOM_RESERVED = 380; // место под круг с буквами
const SIDE_PADDING = 40; // по 20px с каждой стороны
const CELL_SPACING = 4;
const MAX_CELL_SIZE = 80;

export function computeCellSize(rows, cols) {
    const availableWidth = CANVAS_WIDTH - SIDE_PADDING;
    const availableHeight = (CANVAS_HEIGHT - BOTTOM_RESERVED) - TOP_MARGIN;
    const maxCellByWidth = (availableWidth - (cols - 1) * CELL_SPACING) / cols;
    const maxCellByHeight = (availableHeight - (rows - 1) * CELL_SPACING) / rows;
    return Math.min(maxCellByWidth, maxCellByHeight, MAX_CELL_SIZE);
}

export function gridDimensions(placedWords) {
    let minRow = Infinity, maxRow = -Infinity, minCol = Infinity, maxCol = -Infinity;
    for (const w of placedWords) {
        for (let i = 0; i < w.word.length; i++) {
            const row = w.direction === 'horizontal' ? w.startRow : w.startRow + i;
            const col = w.direction === 'horizontal' ? w.startCol + i : w.startCol;
            minRow = Math.min(minRow, row); maxRow = Math.max(maxRow, row);
            minCol = Math.min(minCol, col); maxCol = Math.max(maxCol, col);
        }
    }
    return { rows: maxRow - minRow + 1, cols: maxCol - minCol + 1 };
}

// Ниже этого размера буква на клетке становится некомфортно мелкой для
// чтения на телефоне (шрифт = cellSize * 0.5, т.е. ~20px при 40px клетке —
// это уже нижняя разумная граница на маленьких экранах).
export const MIN_COMFORTABLE_CELL = 40;
// Ниже — просто предупреждение, ещё не блокирующая проблема.
export const IDEAL_CELL = 55;

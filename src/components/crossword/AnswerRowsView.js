import { logicalTouchTarget, SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildAnswerRowsViewModel, paginateAnswerRows } from '../../game/crosswordUiViewModels.js';

export const ANSWER_PAGE_SIZE = 2;

export class AnswerRowsView {
    constructor(scene, { onSelectAnswer, onSelectCell }) {
        this.scene = scene; this.onSelectAnswer = onSelectAnswer; this.onSelectCell = onSelectCell;
        this.objects = []; this.page = 0; this.lastSelectedAnswerId = null; this.cellPageByAnswer = new Map(); this.lastSelectedCellIndex = null;
    }

    render(definition, state) {
        this.clear();
        const zone = SHELL_LAYOUT.game.answers;
        const compact = SHELL_LAYOUT.game.compactTouch;
        const pageSize = compact ? 1 : ANSWER_PAGE_SIZE;
        const target = logicalTouchTarget(this.scene);
        drawPanel(this.scene, this.objects, zone.x, zone.y, zone.width, zone.height);
        const rows = buildAnswerRowsViewModel(definition, state);
        const selectionChanged = this.lastSelectedAnswerId !== state.selectedAnswerId;
        const selectedAnswerRow = rows.find(({ id }) => id === state.selectedAnswerId);
        const selectedCellIndex = selectedAnswerRow?.cells.findIndex(({ caret }) => caret) ?? -1;
        const pageState = paginateAnswerRows(rows, state.selectedAnswerId, pageSize, this.page, selectionChanged);
        this.page = pageState.page;
        this.lastSelectedAnswerId = state.selectedAnswerId;
        if (compact && (selectionChanged || selectedCellIndex !== this.lastSelectedCellIndex) && selectedCellIndex >= 0) {
            const visibleCells = compactVisibleCellCount(zone.width, target);
            this.cellPageByAnswer.set(state.selectedAnswerId, Math.floor(selectedCellIndex / visibleCells));
        }
        this.lastSelectedCellIndex = selectedCellIndex;
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 22, zone.y - zone.height / 2 + 20, 'ОТВЕТЫ', {
            fontSize: '16px', fontStyle: 'bold', color: SHELL_COLORS.subtle,
        }, 0, 0.5);
        const count = rows.length;
        const selectedRowForRange = rows.find(({ id }) => id === state.selectedAnswerId);
        const selectedLetterPage = selectedRowForRange ? (this.cellPageByAnswer.get(selectedRowForRange.id) ?? 0) : 0;
        const cellRange = compact && selectedRowForRange
            ? ` · ${selectedLetterPage * compactVisibleCellCount(zone.width, target) + 1}–${Math.min((selectedLetterPage + 1) * compactVisibleCellCount(zone.width, target), selectedRowForRange.cells.length)}/${selectedRowForRange.cells.length}`
            : '';
        addText(this.scene, this.objects, zone.x + 12, zone.y - zone.height / 2 + 20,
            `${count ? pageState.start + 1 : 0}–${pageState.end} / ${count}${cellRange}`, { fontSize: '12px', fontStyle: 'bold', color: SHELL_COLORS.muted });
        const prevX = zone.x + zone.width / 2 - target * 1.6;
        const nextX = zone.x + zone.width / 2 - target / 2;
        const pagerY = zone.y - zone.height / 2 + target / 2 + 1;
        const browsePage = (direction) => {
            if (compact) {
                const nextPage = Math.max(0, Math.min(pageState.totalPages - 1, pageState.page + direction));
                const nextRow = rows[nextPage * pageSize];
                if (nextRow) this.onSelectAnswer?.(nextRow.id);
            } else {
                this.page = Math.max(0, Math.min(pageState.totalPages - 1, this.page + direction));
                this.render(definition, state);
            }
        };
        this.addPageButton(prevX, pagerY, '‹', this.page > 0, () => browsePage(-1), 'answer-page-prev');
        this.addPageButton(nextX, pagerY, '›', this.page + 1 < pageState.totalPages, () => browsePage(1), 'answer-page-next');

        if (compact) {
            const top = zone.y - zone.height / 2 + target + 5;
            const rowHeight = zone.height - target - 15;
            pageState.rows.forEach((row) => {
                const cellPage = this.cellPageByAnswer.get(row.id) ?? 0;
                drawCompactAnswerRow(this.scene, this.objects, row, top, rowHeight, target, cellPage, this.onSelectCell,
                    (id, page) => { this.cellPageByAnswer.set(id, page); this.render(definition, state); });
            });
        } else {
            const rowTop = zone.y - zone.height / 2 + 96;
            const rowHeight = Math.min(82, Math.max(68, (zone.height - 78) / ANSWER_PAGE_SIZE));
            pageState.rows.forEach((row, rowIndex) => drawAnswerRow(this.scene, this.objects, row, rowTop + rowIndex * rowHeight, rowHeight, this.onSelectAnswer, this.onSelectCell));
        }
    }

    addPageButton(x, y, label, enabled, callback, name) {
        const size = logicalTouchTarget(this.scene);
        const half = size / 2;
        const g = this.scene.add.graphics();
        g.fillStyle(enabled ? 0xeaf2fc : 0xf3f6fa, 1); g.fillRoundedRect(x - half, y - half, size, size, 16);
        g.lineStyle(1, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - half, y - half, size, size, 16); this.objects.push(g);
        addText(this.scene, this.objects, x, y - 1, label, { fontSize: '32px', fontStyle: 'bold', color: enabled ? '#356aa7' : '#b7c2cf' });
        const zone = this.scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: enabled });
        zone.setName?.(name);
        if (enabled) zone.on('pointerup', callback);
        this.objects.push(zone);
    }

    clear() { for (const object of this.objects.splice(0)) object.destroy?.(); }
    destroy() { this.clear(); }
}

export function compactVisibleCellCount(zoneWidth, target) {
    return Math.max(1, Math.floor((zoneWidth - 2 * target - 8) / (target + 3)));
}

function drawCompactAnswerRow(scene, objects, row, top, rowHeight, target, page, onSelectCell, onCellPage) {
    const card = scene.add.graphics();
    card.fillStyle(row.selected ? 0xe7f1ff : (row.complete ? 0xeaf5f0 : 0xf6f8fb), 1);
    card.fillRoundedRect(30, top, 550, rowHeight - 3, 11);
    card.lineStyle(row.selected ? 2 : 1, row.selected ? 0x5c92d1 : SHELL_COLORS.outline, 1);
    card.strokeRoundedRect(30, top, 550, rowHeight - 3, 11); objects.push(card);
    const count = row.cells.length;
    const visibleCount = compactVisibleCellCount(550, target);
    const totalPages = Math.max(1, Math.ceil(count / visibleCount));
    const currentPage = Math.min(totalPages - 1, Math.max(0, page));
    const first = currentPage * visibleCount;
    const cells = row.cells.slice(first, first + visibleCount);
    const y = top + rowHeight / 2;
    const gap = 3;
    const totalWidth = cells.length * target + Math.max(0, cells.length - 1) * gap;
    const startX = 305 - totalWidth / 2 + target / 2;
    cells.forEach((cell, index) => drawAnswerCell(scene, objects, cell, startX + index * (target + gap), y, target, target, onSelectCell, `answer-cell:${row.id}:${first + index}`));
    if (totalPages > 1) {
        drawCellPager(scene, objects, 70, y, target, currentPage > 0, '‹', () => onCellPage(row.id, currentPage - 1), `answer-cell-prev:${row.id}`);
        drawCellPager(scene, objects, 540, y, target, currentPage + 1 < totalPages, '›', () => onCellPage(row.id, currentPage + 1), `answer-cell-next:${row.id}`);
    }
}

function drawCellPager(scene, objects, x, y, size, enabled, label, callback, name) {
    const g = scene.add.graphics();
    g.fillStyle(enabled ? 0xeaf2fc : 0xf3f6fa, 1); g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 14);
    g.lineStyle(1, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 14); objects.push(g);
    addText(scene, objects, x, y, label, { fontSize: '32px', fontStyle: 'bold', color: enabled ? '#356aa7' : '#b7c2cf' });
    const zone = scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: enabled });
    zone.setName?.(name);
    if (enabled) zone.on('pointerup', callback); objects.push(zone);
}

function drawAnswerRow(scene, objects, row, y, rowHeight, onSelectAnswer, onSelectCell) {
    const top = y - rowHeight / 2;
    const rowGraphics = scene.add.graphics();
    rowGraphics.fillStyle(row.selected ? 0xe7f1ff : (row.complete ? 0xeaf5f0 : 0xf6f8fb), 1);
    rowGraphics.fillRoundedRect(30, top, 550, rowHeight - 3, 11);
    rowGraphics.lineStyle(row.selected ? 2 : 1, row.selected ? 0x5c92d1 : SHELL_COLORS.outline, 1);
    rowGraphics.strokeRoundedRect(30, top, 550, rowHeight - 3, 11); objects.push(rowGraphics);
    const clueText = `${row.order}. ${row.clue}`;
    const clue = scene.add.text(43, y - 1, clueText, {
        fontFamily: 'Crossword Sans, sans-serif', fontSize: '17px', color: row.selected ? '#263e5a' : '#61748a',
        wordWrap: { width: 190 }, maxLines: 2,
    }).setOrigin(0, 0.5); objects.push(clue);
    const rowZone = scene.add.zone(117, y, 182, Math.max(44, rowHeight)).setInteractive({ useHandCursor: true });
    rowZone.on('pointerup', () => onSelectAnswer?.(row.id)); objects.push(rowZone);
    const cellWidth = row.cells.length > 8 ? 25 : (row.cells.length > 6 ? 28 : 33);
    const cellGap = 3;
    const totalWidth = row.cells.length * cellWidth + Math.max(0, row.cells.length - 1) * cellGap;
    const startX = 420 - totalWidth / 2;
    row.cells.forEach((cell, index) => drawAnswerCell(scene, objects, cell, startX + index * (cellWidth + cellGap) + cellWidth / 2, y - 2, cellWidth, Math.max(31, rowHeight - 9), onSelectCell));
}

function drawAnswerCell(scene, objects, cell, x, y, width, height, onSelectCell, name = `answer-cell:${cell.answerId}:${cell.letterIndex}`) {
    const palette = cell.locked ? [0xe8edf3, 0x9aa8b7, '#586b7e']
        : cell.wrong ? [0xffe9e8, 0xe17a75, '#a63d3d']
            : cell.revealed ? [0xfff3d9, 0xe0a43c, '#805816']
                : cell.correct ? [0xe4f4ed, 0x65aa8f, '#276c54']
                    : [0xffffff, cell.caret ? 0x4682c8 : 0xc2cfdd, '#203b58'];
    const [fill, border, letterColor] = palette;
    const sprite = scene.textures?.exists?.('cell_background') ? scene.add.image(x, y, 'cell_background').setDisplaySize(width, height).setTint(fill) : null;
    if (sprite) objects.push(sprite);
    const graphics = scene.add.graphics();
    if (!sprite) { graphics.fillStyle(fill, 1); graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 7); }
    graphics.lineStyle(cell.caret ? 2 : 1.2, border, 1); graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 7); objects.push(graphics);
    if (cell.locked) drawLock(scene, objects, x, y, cell.lockKind);
    else if (cell.entered !== null) addText(scene, objects, x, y - 1, cell.entered, { fontSize: '21px', fontStyle: 'bold', color: letterColor });
    if (cell.symbol !== null) addText(scene, objects, x, y + height / 2 - 4, String(cell.symbol), { fontSize: '8px', color: '#72849a' });
    const cellZone = scene.add.zone(x, y, Math.max(31, width), Math.max(44, height)).setInteractive({ useHandCursor: !cell.locked && !cell.revealed });
    cellZone.setName?.(name);
    if (!cell.locked && !cell.revealed) cellZone.on('pointerup', () => onSelectCell?.(cell.answerId, cell.letterIndex));
    objects.push(cellZone);
}
function drawLock(scene, objects, x, y, kind) {
    if (kind === 'question' || kind === 'doubleQuestion') {
        const key = kind === 'doubleQuestion' ? 'question_orange' : 'question';
        if (scene.textures?.exists?.(key)) objects.push(scene.add.image(x, y, key).setDisplaySize(15, 15));
        else { const q = scene.add.text(x, y, kind === 'doubleQuestion' ? '??' : '?', { fontFamily: 'Crossword Sans, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#76879a' }).setOrigin(0.5); objects.push(q); }
        return;
    }
    if (scene.textures?.exists?.('Lock')) {
        if (kind === 'double') { objects.push(scene.add.image(x - 4, y, 'Lock').setDisplaySize(12, 15)); objects.push(scene.add.image(x + 4, y, 'Lock').setDisplaySize(12, 15)); }
        else objects.push(scene.add.image(x, y - 1, 'Lock').setDisplaySize(15, 18));
        return;
    }
    const g = scene.add.graphics(); g.lineStyle(1.5, 0x718096, 1); g.strokeRoundedRect(x - 5, y - 3, 10, 9, 2); g.strokeCircle(x, y - 4, 4);
    if (kind === 'double') { g.strokeCircle(x - 5, y - 4, 3); g.strokeCircle(x + 5, y - 4, 3); }
    objects.push(g);
}
function drawPanel(scene, objects, x, y, width, height) {
    const g = scene.add.graphics(); g.fillStyle(0xffffff, 1); g.fillRoundedRect(x - width / 2, y - height / 2, width, height, 20);
    g.lineStyle(1.5, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 20); objects.push(g);
}
function addText(scene, objects, x, y, value, style = {}, ox = 0.5, oy = 0.5) {
    const text = scene.add.text(x, y, value, { fontFamily: 'Crossword Sans, sans-serif', color: SHELL_COLORS.text, fontSize: '16px', ...style }).setOrigin(ox, oy); objects.push(text); return text;
}

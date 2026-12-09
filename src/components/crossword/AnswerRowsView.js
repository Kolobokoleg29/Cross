import { cssFontSize, logicalSizeForCss, logicalTouchTarget, SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildAnswerRowsViewModel, paginateAnswerRows } from '../../game/crosswordUiViewModels.js';
import { pageForIndex } from '../../game/crosswordLongContent.js';
import { addOwnedImage } from '../../scenes/crosswordShellHelpers.js';

export const ANSWER_PAGE_SIZE = 2;
const NON_COMPACT_CELL_AREA = Object.freeze({ left: 218, right: 570, gap: 3 });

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
        const selectedPaging = selectedAnswerRow
            ? answerCellPageMetrics(selectedAnswerRow.cells.length, target, { compact })
            : null;
        if (selectedPaging && (selectionChanged || selectedCellIndex !== this.lastSelectedCellIndex) && selectedCellIndex >= 0) {
            this.cellPageByAnswer.set(state.selectedAnswerId,
                pageForIndex(selectedCellIndex, selectedPaging.pageSize, selectedPaging.totalPages));
        }
        this.lastSelectedCellIndex = selectedCellIndex;
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 22, zone.y - zone.height / 2 + 20, 'ОТВЕТЫ', {
            fontSize: cssFontSize(this.scene, 12), fontStyle: 'bold', color: SHELL_COLORS.subtle,
        }, 0, 0.5);
        const count = rows.length;
        const selectedRowForRange = rows.find(({ id }) => id === state.selectedAnswerId);
        const selectedLetterPage = selectedRowForRange ? (this.cellPageByAnswer.get(selectedRowForRange.id) ?? 0) : 0;
        const selectedRange = selectedRowForRange
            ? answerCellPageMetrics(selectedRowForRange.cells.length, target, { compact })
            : null;
        const firstCell = selectedRange ? selectedLetterPage * selectedRange.pageSize + 1 : 0;
        const lastCell = selectedRange
            ? Math.min((selectedLetterPage + 1) * selectedRange.pageSize, selectedRowForRange.cells.length)
            : 0;
        const cellRange = selectedRange?.totalPages > 1 ? ` · ${firstCell}–${lastCell}/${selectedRowForRange.cells.length}` : '';
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 132, zone.y - zone.height / 2 + 20,
            `${count ? pageState.start + 1 : 0}–${pageState.end} / ${count}${cellRange}`, {
                fontSize: cssFontSize(this.scene, 12), fontStyle: 'bold', color: SHELL_COLORS.muted,
            }, 0, 0.5);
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
            const rowHeight = Math.max(1, zone.height - target - 5);
            pageState.rows.forEach((row) => {
                const cellPage = this.cellPageByAnswer.get(row.id) ?? 0;
                drawCompactAnswerRow(this.scene, this.objects, row, top, rowHeight, target, cellPage, this.onSelectCell,
                    (id, page) => { this.cellPageByAnswer.set(id, page); this.render(definition, state); });
            });
        } else {
            const rowHeight = Math.min(82, Math.max(68, (zone.height - 78) / ANSWER_PAGE_SIZE));
            const hitHeight = Math.max(target, Math.min(rowHeight, target + 12));
            const pagerY = zone.y - zone.height / 2 + target / 2 + 1;
            const firstRowCenter = pagerY + (target + hitHeight) / 2 + 5;
            const rowTop = Math.max(zone.y - zone.height / 2 + 96, firstRowCenter + 2);
            pageState.rows.forEach((row, rowIndex) => drawAnswerRow(this.scene, this.objects, row,
                rowTop + rowIndex * rowHeight, rowHeight, target, this.cellPageByAnswer.get(row.id) ?? 0,
                this.onSelectAnswer, this.onSelectCell,
                (id, page) => { this.cellPageByAnswer.set(id, page); this.render(definition, state); }));
        }
    }

    addPageButton(x, y, label, enabled, callback, name) {
        const size = logicalTouchTarget(this.scene);
        const half = size / 2;
        const g = this.scene.add.graphics();
        g.fillStyle(enabled ? 0xeaf2fc : 0xf3f6fa, 1); g.fillRoundedRect(x - half, y - half, size, size, 16);
        g.lineStyle(1, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - half, y - half, size, size, 16); this.objects.push(g);
        addText(this.scene, this.objects, x, y - 1, label, {
            fontSize: cssFontSize(this.scene, 20), fontStyle: 'bold', color: enabled ? '#356aa7' : '#5b6d82',
        });
        const zone = this.scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: enabled });
        zone.setName?.(name);
        if (enabled) zone.on('pointerup', callback);
        this.objects.push(zone);
    }

    clear() { for (const object of this.objects.splice(0)) object.destroy?.(); }
    destroy() { this.clear(); }
}

export function compactVisibleCellCount(zoneWidth, target) {
    // Paged rows reserve the two 44px-class pager targets plus a 3px gutter.
    // The old formula reserved only the pager widths and let edge cells slide
    // underneath them on wider compact screens.
    return Math.max(1, Math.floor((zoneWidth - target - 83) / (target + 3)));
}

export function compactUnpagedVisibleCellCount(zoneWidth, target) {
    return Math.max(1, Math.floor((zoneWidth + 3) / (target + 3)));
}

/** Pure cell-paging geometry shared by rendering and regression tests. */
export function answerCellPageMetrics(cellCount, target, { compact = false } = {}) {
    const count = Math.max(0, Math.floor(cellCount) || 0);
    const safeTarget = Math.max(1, Math.ceil(target) || 1);
    let pageSize;
    if (compact) {
        const unpaged = compactUnpagedVisibleCellCount(550, safeTarget);
        pageSize = count > unpaged ? compactVisibleCellCount(550, safeTarget) : unpaged;
    } else {
        const base = Math.max(1, Math.floor((NON_COMPACT_CELL_AREA.right - NON_COMPACT_CELL_AREA.left + NON_COMPACT_CELL_AREA.gap)
            / (safeTarget + NON_COMPACT_CELL_AREA.gap)));
        const paged = count > base;
        const available = NON_COMPACT_CELL_AREA.right - NON_COMPACT_CELL_AREA.left
            - (paged ? 2 * (safeTarget + NON_COMPACT_CELL_AREA.gap) : 0);
        pageSize = Math.max(1, Math.floor((available + NON_COMPACT_CELL_AREA.gap) / (safeTarget + NON_COMPACT_CELL_AREA.gap)));
    }
    return Object.freeze({
        pageSize,
        totalPages: Math.max(1, Math.ceil(count / pageSize)),
        paged: count > pageSize,
    });
}

/** Non-overlapping cell/pager rectangles for a non-compact answer row. */
export function nonCompactAnswerCellGeometry(cellCount, target, page = 0) {
    const metrics = answerCellPageMetrics(cellCount, target);
    const { left, right, gap } = NON_COMPACT_CELL_AREA;
    const currentPage = Math.max(0, Math.min(metrics.totalPages - 1, Math.floor(page) || 0));
    const first = currentPage * metrics.pageSize;
    const visibleCount = Math.max(0, Math.min(metrics.pageSize, Math.max(0, cellCount - first)));
    const contentLeft = left + (metrics.paged ? target + gap : 0);
    const contentRight = right - (metrics.paged ? target + gap : 0);
    const totalWidth = visibleCount * target + Math.max(0, visibleCount - 1) * gap;
    const start = contentLeft + Math.max(0, (contentRight - contentLeft - totalWidth) / 2);
    const cells = Array.from({ length: visibleCount }, (_, index) => ({
        index: first + index,
        x: start + index * (target + gap) + target / 2,
        y: 0,
        width: target,
        height: target,
    }));
    const pagers = metrics.paged ? [
        { name: 'prev', x: left + target / 2, y: 0, width: target, height: target },
        { name: 'next', x: right - target / 2, y: 0, width: target, height: target },
    ] : [];
    return { ...metrics, page: currentPage, first, cells, pagers, area: { left, right } };
}

function drawCompactAnswerRow(scene, objects, row, top, rowHeight, target, page, onSelectCell, onCellPage) {
    const card = scene.add.graphics();
    card.fillStyle(row.selected ? 0xe7f1ff : (row.complete ? 0xeaf5f0 : 0xf6f8fb), 1);
    card.fillRoundedRect(30, top, 550, Math.max(1, rowHeight - 3), 11);
    card.lineStyle(row.selected ? 2 : 1, row.selected ? 0x5c92d1 : SHELL_COLORS.outline, 1);
    card.strokeRoundedRect(30, top, 550, Math.max(1, rowHeight - 3), 11); objects.push(card);
    const count = row.cells.length;
    const unpaged = compactUnpagedVisibleCellCount(550, target);
    const visibleCount = count > unpaged ? compactVisibleCellCount(550, target) : unpaged;
    const totalPages = Math.max(1, Math.ceil(count / visibleCount));
    const currentPage = Math.min(totalPages - 1, Math.max(0, page));
    const first = currentPage * visibleCount;
    const cells = row.cells.slice(first, first + visibleCount);
    const y = top + rowHeight / 2;
    const gap = 3;
    const totalWidth = cells.length * target + Math.max(0, cells.length - 1) * gap;
    const startX = 305 - totalWidth / 2 + target / 2;
    cells.forEach((cell, index) => drawAnswerCell(scene, objects, cell,
        startX + index * (target + gap), y, target, target, onSelectCell,
        `answer-cell:${row.id}:${first + index}`, target, target));
    if (totalPages > 1) {
        drawCellPager(scene, objects, 70, y, target, currentPage > 0, '‹', () => onCellPage(row.id, currentPage - 1), `answer-cell-prev:${row.id}`);
        drawCellPager(scene, objects, 540, y, target, currentPage + 1 < totalPages, '›', () => onCellPage(row.id, currentPage + 1), `answer-cell-next:${row.id}`);
    }
}

function drawCellPager(scene, objects, x, y, size, enabled, label, callback, name) {
    const g = scene.add.graphics();
    g.fillStyle(enabled ? 0xeaf2fc : 0xf3f6fa, 1); g.fillRoundedRect(x - size / 2, y - size / 2, size, size, 14);
    g.lineStyle(1, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, 14); objects.push(g);
    addText(scene, objects, x, y, label, {
        fontSize: cssFontSize(scene, 20), fontStyle: 'bold', color: enabled ? '#356aa7' : '#5b6d82',
    });
    const zone = scene.add.zone(x, y, size, size).setInteractive({ useHandCursor: enabled });
    zone.setName?.(name);
    if (enabled) zone.on('pointerup', callback); objects.push(zone);
}

function drawAnswerRow(scene, objects, row, y, rowHeight, target, page, onSelectAnswer, onSelectCell, onCellPage) {
    const top = y - rowHeight / 2;
    const rowGraphics = scene.add.graphics();
    rowGraphics.fillStyle(row.selected ? 0xe7f1ff : (row.complete ? 0xeaf5f0 : 0xf6f8fb), 1);
    rowGraphics.fillRoundedRect(30, top, 550, rowHeight - 3, 11);
    rowGraphics.lineStyle(row.selected ? 2 : 1, row.selected ? 0x5c92d1 : SHELL_COLORS.outline, 1);
    rowGraphics.strokeRoundedRect(30, top, 550, rowHeight - 3, 11); objects.push(rowGraphics);
    const clueText = `${row.order}. ${row.clue}`;
    const clue = scene.add.text(43, y - 1, clueText, {
        fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(scene, 12),
        color: row.selected ? '#263e5a' : SHELL_COLORS.muted,
        wordWrap: { width: 160 }, maxLines: 2,
    }).setOrigin(0, 0.5);
    clue.setName?.(`answer-clue:${row.id}`);
    clue.setData?.('fullText', row.clue);
    objects.push(clue);
    const rowZone = scene.add.zone(117, y, 182, Math.max(logicalSizeForCss(scene, 44), rowHeight)).setInteractive({ useHandCursor: true });
    rowZone.setName?.(`answer-row:${row.id}`);
    rowZone.on('pointerup', () => onSelectAnswer?.(row.id)); objects.push(rowZone);
    const geometry = nonCompactAnswerCellGeometry(row.cells.length, target, page);
    const visualHeight = Math.min(rowHeight - 9, target + 8);
    const hitHeight = Math.max(target, Math.min(rowHeight, target + 12));
    geometry.cells.forEach((cellGeometry) => {
        const cell = row.cells[cellGeometry.index];
        drawAnswerCell(scene, objects, cell, cellGeometry.x, y - 2, target, visualHeight,
            onSelectCell, `answer-cell:${row.id}:${cellGeometry.index}`, target, hitHeight);
    });
    if (geometry.paged) {
        drawCellPager(scene, objects, geometry.pagers[0].x, y, target, geometry.page > 0, '‹',
            () => onCellPage(row.id, geometry.page - 1), `answer-cell-prev:${row.id}`);
        drawCellPager(scene, objects, geometry.pagers[1].x, y, target, geometry.page + 1 < geometry.totalPages, '›',
            () => onCellPage(row.id, geometry.page + 1), `answer-cell-next:${row.id}`);
    }
}

function drawAnswerCell(scene, objects, cell, x, y, width, height, onSelectCell, name, hitWidth = width, hitHeight = height) {
    const palette = cell.locked ? [0xe8edf3, 0x9aa8b7, '#586b7e']
        : cell.wrong ? [0xffe9e8, 0xe17a75, '#a63d3d']
            : cell.revealed ? [0xfff3d9, 0xe0a43c, '#805816']
                : cell.correct ? [0xe4f4ed, 0x65aa8f, '#276c54']
                    : [0xffffff, cell.caret ? 0x4682c8 : 0xc2cfdd, '#203b58'];
    const [fill, border, letterColor] = palette;
    const sprite = addOwnedImage(scene, 'cell_background', x, y, width, height, { slice: [14, 14, 14, 14], tint: fill });
    if (sprite) objects.push(sprite);
    const graphics = scene.add.graphics();
    if (!sprite) { graphics.fillStyle(fill, 1); graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 7); }
    graphics.lineStyle(cell.caret ? 2 : 1.2, border, 1); graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 7); objects.push(graphics);
    if (cell.locked) drawLock(scene, objects, x, y, cell.lockKind);
    else if (cell.entered !== null) addText(scene, objects, x, y - 1, cell.entered, {
        fontSize: cssFontSize(scene, 16), fontStyle: 'bold', color: letterColor,
    });
    if (!cell.locked && cell.entered !== null) {
        const marker = cell.wrong ? '!' : (cell.revealed ? '◆' : (cell.correct ? '✓' : ''));
        if (marker) addText(scene, objects, x - width / 2 + 3, y - height / 2 + 2, marker, {
            fontSize: cssFontSize(scene, 12), fontStyle: 'bold', color: letterColor,
        }, 0, 0);
    }
    if (cell.symbol !== null) addText(scene, objects, x, y + height / 2 - 2, String(cell.symbol), {
        fontSize: cssFontSize(scene, 10), color: SHELL_COLORS.muted,
    }, 0.5, 1);
    const minHit = logicalSizeForCss(scene, 44);
    const cellZone = scene.add.zone(x, y, Math.max(minHit, hitWidth), Math.max(minHit, hitHeight)).setInteractive({ useHandCursor: !cell.locked && !cell.revealed });
    cellZone.setName?.(name);
    if (!cell.locked && !cell.revealed) cellZone.on('pointerup', () => onSelectCell?.(cell.answerId, cell.letterIndex));
    objects.push(cellZone);
}
function drawLock(scene, objects, x, y, kind) {
    if (kind === 'question' || kind === 'doubleQuestion') {
        const key = kind === 'doubleQuestion' ? 'question_orange' : 'question';
        if (scene.textures?.exists?.(key)) objects.push(scene.add.image(x, y, key).setDisplaySize(15, 19));
        else { const q = scene.add.text(x, y, kind === 'doubleQuestion' ? '??' : '?', { fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(scene, 12), fontStyle: 'bold', color: '#76879a' }).setOrigin(0.5); objects.push(q); }
        return;
    }
    if (scene.textures?.exists?.('Lock')) {
        if (kind === 'double') { objects.push(scene.add.image(x - 5, y, 'Lock').setDisplaySize(13, 13)); objects.push(scene.add.image(x + 5, y, 'Lock').setDisplaySize(13, 13)); }
        else objects.push(scene.add.image(x, y - 1, 'Lock').setDisplaySize(17, 17));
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

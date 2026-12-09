import { cssFontSize, logicalTouchTarget, SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildQuoteRows, wrapQuoteRowsForWidth } from '../../game/crosswordUiViewModels.js';
import { addOwnedImage } from '../../scenes/crosswordShellHelpers.js';

export function buildQuotePresentation(definition, state, maxWidth = 528) {
    const semanticRows = buildQuoteRows(definition, state, 12);
    return wrapQuoteRowsForWidth(semanticRows, maxWidth);
}

export class QuoteView {
    constructor(scene) { this.scene = scene; this.objects = []; this.page = 0; }

    render(definition, state) {
        this.clear();
        this.currentDefinition = definition;
        this.currentState = state;
        const zone = SHELL_LAYOUT.game.quote;
        drawPanel(this.scene, this.objects, zone.x, zone.y, zone.width, zone.height);
        const headerY = zone.y - zone.height / 2 + 17;
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 22, headerY, 'ФРАЗА', {
            fontSize: cssFontSize(this.scene, 12), fontStyle: 'bold', letterSpacing: 1.1, color: SHELL_COLORS.subtle,
        }, 0, 0.5);

        const rows = buildQuotePresentation(definition, state, zone.width - 36);
        const headerHeight = 31;
        const available = Math.max(1, zone.height - headerHeight - 18);
        const numericFont = logicalCssFont(this.scene, 10);
        const revealedFont = logicalCssFont(this.scene, 16);
        const cellHeight = Math.max(34, numericFont + 6, revealedFont + 6);
        const minPitch = cellHeight + 3;
        const capacity = Math.max(1, Math.floor(available / minPitch));
        const totalPages = Math.max(1, Math.ceil(rows.length / capacity));
        this.page = Math.max(0, Math.min(totalPages - 1, this.page));
        const pageRows = rows.slice(this.page * capacity, (this.page + 1) * capacity);
        const pitch = Math.min(48, available / Math.max(1, pageRows.length));
        const renderedCellHeight = Math.min(cellHeight, pitch - 3);
        const contentTop = zone.y - zone.height / 2 + headerHeight;
        const blockHeight = pitch * pageRows.length;
        const startY = contentTop + Math.max(0, (available - blockHeight) / 2) + pitch / 2;
        const gap = 3;
        pageRows.forEach((row, rowIndex) => {
            const widths = row.cells.map((cell) => cell.fixed
                ? (String(cell.fixedValue ?? '').trim() ? 13 : 7)
                : 28);
            const rowWidth = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, widths.length - 1) * gap;
            let x = zone.x - rowWidth / 2;
            const y = startY + rowIndex * pitch;
            row.cells.forEach((cell, cellIndex) => {
                const width = widths[cellIndex];
                if (cell.fixed) {
                    if (String(cell.fixedValue ?? '').trim()) addText(this.scene, this.objects, x + width / 2, y, cell.fixedValue, {
                        fontSize: cssFontSize(this.scene, 12), fontStyle: 'bold', color: SHELL_COLORS.muted,
                    }).setName?.(`quote-fixed:${cell.index}:line-${row.line ?? 'none'}`);
                } else drawQuoteCell(this.scene, this.objects, x + width / 2, y, width, renderedCellHeight, cell, numericFont, revealedFont, row.line);
                x += width + gap;
            });
        });
        if (totalPages > 1) this.drawPager(zone, headerY, totalPages);
    }

    drawPager(zone, y, totalPages) {
        const target = logicalTouchTarget(this.scene);
        const nextX = zone.x + zone.width / 2 - target / 2 - 4;
        const prevX = nextX - target - 8;
        addText(this.scene, this.objects, prevX - target / 2 - 6, y, `${this.page + 1}/${totalPages}`, {
            fontSize: cssFontSize(this.scene, 12), fontStyle: 'bold', color: SHELL_COLORS.muted,
        }, 1, 0.5).setName?.('quote-page-indicator');
        this.addPagerButton(prevX, y, '‹', this.page > 0, () => { this.page -= 1; this.render(this.currentDefinition, this.currentState); }, 'quote-page-prev', target);
        this.addPagerButton(nextX, y, '›', this.page + 1 < totalPages, () => { this.page += 1; this.render(this.currentDefinition, this.currentState); }, 'quote-page-next', target);
    }

    addPagerButton(x, y, label, enabled, callback, name, target) {
        const visualWidth = Math.min(34, target);
        const visualHeight = Math.min(28, target);
        const g = this.scene.add.graphics();
        g.fillStyle(enabled ? 0xeaf2fc : 0xf3f6fa, 1);
        g.fillRoundedRect(x - visualWidth / 2, y - visualHeight / 2, visualWidth, visualHeight, 9);
        g.lineStyle(1, SHELL_COLORS.outline, 1);
        g.strokeRoundedRect(x - visualWidth / 2, y - visualHeight / 2, visualWidth, visualHeight, 9);
        this.objects.push(g);
        addText(this.scene, this.objects, x, y - 1, label, {
            fontSize: cssFontSize(this.scene, 18), fontStyle: 'bold', color: enabled ? '#356aa7' : '#5b6d82',
        });
        const zone = this.scene.add.zone(x, y, target, target).setInteractive({ useHandCursor: enabled });
        zone.setName?.(name);
        if (enabled) zone.on('pointerup', callback);
        this.objects.push(zone);
    }

    clear() { destroyAll(this.objects); }
    destroy() { this.clear(); }
}

function logicalCssFont(scene, cssPixels) {
    return Number.parseInt(cssFontSize(scene, cssPixels), 10);
}

function drawQuoteCell(scene, objects, x, y, width, height, cell, numericFont, revealedFont, semanticLine = null) {
    const fill = cell.revealed ? 0xe2f3ed : 0xf0f5fa;
    const stroke = cell.revealed ? 0x52a88d : 0xc7d5e3;
    const image = addOwnedImage(scene, 'cell_background', x, y, width, height, { slice: [14, 14, 14, 14], tint: fill });
    if (image) objects.push(image);
    const frame = addOwnedImage(scene, 'cell_frame', x, y, width + 2, height + 2, { slice: [14, 14, 14, 14], tint: stroke });
    if (frame) objects.push(frame);
    if (!image || !frame) {
        const graphics = scene.add.graphics();
        graphics.fillStyle(fill, 1); graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 7);
        graphics.lineStyle(1.4, stroke, 1); graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 7);
        objects.push(graphics);
    }
    addText(scene, objects, x, y, cell.revealed ? cell.value ?? '' : String(cell.symbol), {
        fontSize: `${cell.revealed ? revealedFont : numericFont}px`,
        fontStyle: 'bold', color: cell.revealed ? '#276f59' : SHELL_COLORS.muted,
    }).setName?.(`quote-cell:${cell.index}:line-${semanticLine ?? 'none'}`);
}

function drawPanel(scene, objects, x, y, width, height) {
    const panel = addOwnedImage(scene, 'phrase_bg', x, y, width, height, { slice: [34, 34, 34, 34] });
    if (panel) { objects.push(panel); return; }
    const g = scene.add.graphics(); g.fillStyle(0xffffff, 1); g.fillRoundedRect(x - width / 2, y - height / 2, width, height, 22);
    g.lineStyle(1.5, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 22); objects.push(g);
}
function addText(scene, objects, x, y, value, style = {}, originX = 0.5, originY = 0.5) {
    const text = scene.add.text(x, y, value, { fontFamily: 'Crossword Sans, sans-serif', color: SHELL_COLORS.text, fontSize: '16px', ...style }).setOrigin(originX, originY);
    objects.push(text); return text;
}
function destroyAll(objects) { for (const object of objects.splice(0)) object.destroy?.(); }

import { SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildQuoteRows, wrapQuoteRowsForWidth } from '../../game/crosswordUiViewModels.js';

export function buildQuotePresentation(definition, state, maxWidth = 528) {
    const semanticRows = buildQuoteRows(definition, state, 12);
    return wrapQuoteRowsForWidth(semanticRows, maxWidth);
}

export class QuoteView {
    constructor(scene) { this.scene = scene; this.objects = []; }

    render(definition, state) {
        this.clear();
        const zone = SHELL_LAYOUT.game.quote;
        drawPanel(this.scene, this.objects, zone.x, zone.y, zone.width, zone.height);
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 22, zone.y - zone.height / 2 + 17, 'ФРАЗА', {
            fontSize: '13px', fontStyle: 'bold', letterSpacing: 1.1, color: SHELL_COLORS.subtle,
        }, 0, 0.5);

        const rows = buildQuotePresentation(definition, state, zone.width - 36);
        const headerHeight = 31;
        const available = Math.max(1, zone.height - headerHeight - 18);
        const pitch = Math.min(39, available / Math.max(1, rows.length));
        const cellHeight = SHELL_LAYOUT.game.compactTouch
            ? Math.max(12, Math.min(35, pitch - 3))
            : Math.max(22, Math.min(35, pitch - 3));
        const gap = 3;
        const startY = zone.y - zone.height / 2 + headerHeight + pitch / 2;
        rows.forEach((row, rowIndex) => {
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
                        fontSize: '19px', fontStyle: 'bold', color: SHELL_COLORS.muted,
                    });
                } else drawQuoteCell(this.scene, this.objects, x + width / 2, y, width, cellHeight, cell);
                x += width + gap;
            });
        });
    }

    clear() { destroyAll(this.objects); }
    destroy() { this.clear(); }
}

function drawQuoteCell(scene, objects, x, y, width, height, cell) {
    const fill = cell.revealed ? 0xe2f3ed : 0xf0f5fa;
    const stroke = cell.revealed ? 0x52a88d : 0xc7d5e3;
    const image = scene.textures?.exists?.('cell_background') ? scene.add.image(x, y, 'cell_background').setDisplaySize(width, height).setTint(fill) : null;
    if (image) objects.push(image);
    const frame = scene.textures?.exists?.('cell_frame') ? scene.add.image(x, y, 'cell_frame').setDisplaySize(width + 2, height + 2).setTint(stroke) : null;
    if (frame) objects.push(frame);
    if (!image || !frame) {
        const graphics = scene.add.graphics();
        graphics.fillStyle(fill, 1); graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 7);
        graphics.lineStyle(1.4, stroke, 1); graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 7);
        objects.push(graphics);
    }
    const compact = height < 20;
    addText(scene, objects, x, y, cell.revealed ? cell.value ?? '' : String(cell.symbol), {
        fontSize: cell.revealed ? (compact ? `${Math.max(8, Math.round(height * 0.72))}px` : '18px')
            : (compact ? `${Math.max(7, Math.round(height * 0.58))}px` : '11px'),
        fontStyle: 'bold', color: cell.revealed ? '#276f59' : SHELL_COLORS.muted,
    });
}

function drawPanel(scene, objects, x, y, width, height) {
    if (scene.textures?.exists?.('phrase_bg')) { objects.push(scene.add.image(x, y, 'phrase_bg').setDisplaySize(width, height)); return; }
    const g = scene.add.graphics(); g.fillStyle(0xffffff, 1); g.fillRoundedRect(x - width / 2, y - height / 2, width, height, 22);
    g.lineStyle(1.5, SHELL_COLORS.outline, 1); g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 22); objects.push(g);
}
function addText(scene, objects, x, y, value, style = {}, originX = 0.5, originY = 0.5) {
    const text = scene.add.text(x, y, value, { fontFamily: 'Crossword Sans, sans-serif', color: SHELL_COLORS.text, fontSize: '16px', ...style }).setOrigin(originX, originY);
    objects.push(text); return text;
}
function destroyAll(objects) { for (const object of objects.splice(0)) object.destroy?.(); }

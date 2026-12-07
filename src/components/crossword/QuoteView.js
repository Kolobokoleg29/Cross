import { SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildQuoteRows } from '../../game/crosswordUiViewModels.js';

export class QuoteView {
    constructor(scene) {
        this.scene = scene;
        this.objects = [];
    }

    render(definition, state) {
        this.clear();
        const zone = SHELL_LAYOUT.game.quote;
        drawPanel(this.scene, this.objects, zone.x, zone.y, zone.width, zone.height);
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 22, zone.y - zone.height / 2 + 22, 'ЦИТАТА', {
            fontSize: '12px', fontStyle: 'bold', letterSpacing: 1.7, color: '#93a3bc',
        }, 0, 0.5);

        const rows = buildQuoteRows(definition, state, 12);
        const cellHeight = 46;
        const rowGap = 13;
        const totalHeight = rows.length * cellHeight + Math.max(0, rows.length - 1) * rowGap;
        const startY = zone.y + 18 - totalHeight / 2 + cellHeight / 2;
        rows.forEach((row, rowIndex) => {
            const widths = row.cells.map((cell) => cell.fixed
                ? (cell.fixedValue.trim() ? 22 : 12)
                : 38);
            const gaps = Math.max(0, row.cells.length - 1) * 5;
            const rowWidth = widths.reduce((sum, width) => sum + width, 0) + gaps;
            let x = zone.x - rowWidth / 2;
            const y = startY + rowIndex * (cellHeight + rowGap);
            row.cells.forEach((cell, cellIndex) => {
                const width = widths[cellIndex];
                if (cell.fixed) {
                    if (cell.fixedValue.trim()) {
                        addText(this.scene, this.objects, x + width / 2, y, cell.fixedValue, {
                            fontSize: '25px', color: SHELL_COLORS.muted,
                        });
                    }
                } else {
                    drawQuoteCell(this.scene, this.objects, x + width / 2, y, width, cellHeight, cell);
                }
                x += width + 5;
            });
        });
    }

    clear() {
        destroyAll(this.objects);
    }

    destroy() {
        this.clear();
    }
}

function drawQuoteCell(scene, objects, x, y, width, height, cell) {
    const graphics = scene.add.graphics();
    const fill = cell.revealed ? 0x294b53 : 0x202c47;
    const stroke = cell.revealed ? 0x74b7a6 : 0x53627d;
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 11);
    graphics.lineStyle(cell.revealed ? 2 : 1.5, stroke, 0.9);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 11);
    objects.push(graphics);
    addText(scene, objects, x, y - 1, cell.revealed ? cell.value ?? '' : String(cell.symbol), {
        fontSize: cell.revealed ? '23px' : '15px',
        fontStyle: 'bold',
        color: cell.revealed ? '#d9f1e7' : '#c4cde0',
    });
}

function drawPanel(scene, objects, x, y, width, height) {
    const g = scene.add.graphics();
    g.fillStyle(0x18233a, 0.98);
    g.fillRoundedRect(x - width / 2, y - height / 2, width, height, 24);
    g.lineStyle(2, 0x3a4965, 0.5);
    g.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 24);
    objects.push(g);
}

function addText(scene, objects, x, y, value, style = {}, originX = 0.5, originY = 0.5) {
    const text = scene.add.text(x, y, value, {
        fontFamily: 'Arial, sans-serif',
        color: SHELL_COLORS.text,
        fontSize: '18px',
        ...style,
    }).setOrigin(originX, originY);
    objects.push(text);
    return text;
}

function destroyAll(objects) {
    for (const object of objects.splice(0)) object.destroy?.();
}

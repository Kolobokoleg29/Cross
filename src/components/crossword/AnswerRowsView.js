import { SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildAnswerRowsViewModel } from '../../game/crosswordUiViewModels.js';

export class AnswerRowsView {
    constructor(scene, { onSelectAnswer, onSelectCell }) {
        this.scene = scene;
        this.onSelectAnswer = onSelectAnswer;
        this.onSelectCell = onSelectCell;
        this.objects = [];
    }

    render(definition, state) {
        this.clear();
        const zone = SHELL_LAYOUT.game.answers;
        drawPanel(this.scene, this.objects, zone.x, zone.y, zone.width, zone.height);
        addText(this.scene, this.objects, zone.x - zone.width / 2 + 22, zone.y - zone.height / 2 + 22, 'ОТВЕТЫ', {
            fontSize: '12px', fontStyle: 'bold', letterSpacing: 1.7, color: '#93a3bc',
        }, 0, 0.5);

        const rows = buildAnswerRowsViewModel(definition, state);
        const visibleRows = rows.slice(0, 4);
        const rowTop = zone.y - zone.height / 2 + 57;
        const rowHeight = 48;
        visibleRows.forEach((row, rowIndex) => {
            const y = rowTop + rowIndex * rowHeight;
            drawAnswerRow(this.scene, this.objects, row, y, this.onSelectAnswer, this.onSelectCell);
        });
    }

    clear() {
        destroyAll(this.objects);
    }

    destroy() {
        this.clear();
    }
}

function drawAnswerRow(scene, objects, row, y, onSelectAnswer, onSelectCell) {
    const rowGraphics = scene.add.graphics();
    rowGraphics.fillStyle(row.selected ? 0x2a3852 : 0x202b43, row.selected ? 0.96 : 0.78);
    rowGraphics.fillRoundedRect(55, y - 21, 500, 43, 11);
    rowGraphics.lineStyle(row.selected ? 2 : 1, row.selected ? SHELL_COLORS.accent : 0x3a4965, row.selected ? 0.82 : 0.5);
    rowGraphics.strokeRoundedRect(55, y - 21, 500, 43, 11);
    objects.push(rowGraphics);

    const clueText = `${row.order}. ${row.clue}`;
    const clue = scene.add.text(66, y, clueText, {
        fontFamily: 'Arial, sans-serif',
        fontSize: '11px',
        color: row.selected ? '#e6ebf5' : '#aeb9ce',
        wordWrap: { width: 150 },
        maxLines: 2,
    }).setOrigin(0, 0.5);
    objects.push(clue);
    const rowZone = scene.add.zone(137, y, 165, 43).setInteractive({ useHandCursor: true });
    rowZone.on('pointerup', () => onSelectAnswer?.(row.id));
    objects.push(rowZone);

    const gap = 5;
    const cellWidth = row.cells.length > 5 ? 35 : 40;
    const cellGap = row.cells.length > 5 ? 3 : gap;
    const totalWidth = row.cells.length * cellWidth + Math.max(0, row.cells.length - 1) * cellGap;
    const startX = 397 - totalWidth / 2;
    row.cells.forEach((cell, index) => {
        const x = startX + index * (cellWidth + cellGap) + cellWidth / 2;
        drawAnswerCell(scene, objects, cell, x, y, cellWidth, onSelectCell);
    });
}

function drawAnswerCell(scene, objects, cell, x, y, width, onSelectCell) {
    const height = 28;
    let fill = 0x303b53;
    let border = 0x596782;
    let letterColor = '#f6f4ee';
    if (cell.locked) {
        const palette = {
            single: [0x202b3c, 0x8393ad],
            double: [0x29243b, 0xb59be8],
            question: [0x3a3020, 0xf0c96c],
            doubleQuestion: [0x3b2634, 0xf08cb2],
        };
        [fill, border] = palette[cell.lockKind] ?? [0x171f30, 0x718099];
    } else if (cell.wrong) {
        fill = 0x512c38;
        border = 0xf07878;
        letterColor = '#ffe8e8';
    } else if (cell.revealed) {
        fill = 0x5a4a2b;
        border = 0xf2c665;
        letterColor = '#fff2c9';
    } else if (cell.correct) {
        fill = 0x294b53;
        border = 0x73b8a7;
        letterColor = '#e0f6ed';
    }
    if (cell.caret) border = 0xffd46f;

    const graphics = scene.add.graphics();
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(x - width / 2, y - height / 2 - 3, width, height, 7);
    graphics.lineStyle(cell.caret ? 2.5 : 1.5, border, 1);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2 - 3, width, height, 7);
    if (cell.locked) drawLock(graphics, x, y - 3, border, cell.lockKind);
    objects.push(graphics);

    if (!cell.locked && cell.entered !== null) {
        const text = scene.add.text(x, y - 4, cell.entered, {
            fontFamily: 'Arial, sans-serif', fontSize: '19px', fontStyle: 'bold', color: letterColor,
        }).setOrigin(0.5);
        objects.push(text);
    }

    if (cell.symbol !== null) {
        const indexText = scene.add.text(x, y + 16, String(cell.symbol), {
            fontFamily: 'Arial, sans-serif', fontSize: '8px', color: cell.locked ? '#8f9cb1' : '#8491a8',
        }).setOrigin(0.5);
        objects.push(indexText);
    }

    const cellZone = scene.add.zone(x, y, width, 43).setInteractive({ useHandCursor: !cell.locked && !cell.revealed });
    if (!cell.locked && !cell.revealed) {
        cellZone.on('pointerup', () => onSelectCell?.(cell.answerId, cell.letterIndex));
    }
    objects.push(cellZone);
}

function drawLock(graphics, x, y, color, kind) {
    graphics.lineStyle(1.5, color, 0.95);
    if (kind === 'question' || kind === 'doubleQuestion') {
        graphics.strokeCircle(x, y, 7);
        graphics.fillStyle(color, 1);
        graphics.fillRect(x - 1.5, y - 1.5, 3, 3);
        graphics.fillRect(x - 0.8, y - 5, 1.6, 3);
        if (kind === 'doubleQuestion') {
            graphics.strokeRect(x - 8, y + 7, 16, 2);
            graphics.strokeRect(x - 6, y + 10, 12, 2);
        }
        return;
    }
    graphics.strokeRoundedRect(x - 4, y - 2, 8, 7, 2);
    graphics.strokeCircle(x, y - 3, 3);
    if (kind === 'double') {
        graphics.strokeCircle(x - 5, y - 3, 3);
        graphics.strokeCircle(x + 5, y - 3, 3);
    }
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

import Phaser from 'phaser';
import { SHELL_LAYOUT, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { addPill, addText, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';

export class CrosswordGameScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordGameScene' });
        this.transitionStarted = false;
    }

    create() {
        // Phaser reuses this Scene instance; enable the back transition on each entry.
        this.transitionStarted = false;
        configureCrosswordCamera(this);
        drawShellBackground(this);
        this.drawTopBar();
        this.drawReservedZone(SHELL_LAYOUT.game.quote, 'ЦИТАТА', 'Здесь откроется цитата');
        this.drawReservedZone(SHELL_LAYOUT.game.answers, 'ОТВЕТЫ', 'Вопросы и ответы');
        this.drawReservedZone(SHELL_LAYOUT.game.clue, 'ВОПРОС', 'Подсказка к слову');
        this.drawReservedZone(SHELL_LAYOUT.game.keyboard, 'КЛАВИАТУРА', 'Буквы появятся здесь');
        addText(this, SHELL_LAYOUT.game.actions.x, SHELL_LAYOUT.game.actions.y, 'Игровой экран', {
            fontSize: '14px', color: SHELL_COLORS.subtle,
        });
        setShellDiagnostic({ scene: 'CrosswordGameScene' });
    }

    drawTopBar() {
        const { x, y, radius } = SHELL_LAYOUT.game.back;
        const g = this.add.graphics();
        g.fillStyle(SHELL_COLORS.panel, 1);
        g.fillCircle(x, y, radius);
        g.lineStyle(2, SHELL_COLORS.outline, 0.75);
        g.strokeCircle(x, y, radius);
        if (this.textures.exists('BackButtonIcon')) {
            this.add.image(x, y, 'BackButtonIcon').setDisplaySize(29, 29).setAlpha(0.96);
        } else {
            addText(this, x, y - 3, '‹', { fontSize: '44px', fontStyle: 'bold', color: SHELL_COLORS.text });
        }
        const backZone = this.add.zone(x, y, radius * 2 + 14, radius * 2 + 14).setInteractive({ useHandCursor: true });
        backZone.on('pointerup', () => this.returnHome());

        addText(this, SHELL_LAYOUT.game.title.x, SHELL_LAYOUT.game.title.y, 'Первый пазл', {
            fontSize: '23px', fontStyle: 'bold', color: SHELL_COLORS.text,
        });
        addPill(this, SHELL_LAYOUT.game.badge.x, SHELL_LAYOUT.game.badge.y, 'ОБУЧЕНИЕ', {
            width: 130, height: 31, fontSize: '11px', color: '#f6d98d', fill: 0x36445d,
        });
    }

    drawReservedZone(zone, label, hint) {
        const { x, y, width, height } = zone;
        drawPanel(this, x, y, width, height, {
            fill: 0x18233a,
            radius: 24,
            strokeColor: 0x3a4965,
            strokeAlpha: 0.48,
        });
        addText(this, x - width / 2 + 25, y - height / 2 + 25, label, {
            fontSize: '12px', fontStyle: 'bold', letterSpacing: 1.8, color: '#93a3bc',
        }, 0, 0.5);
        const line = this.add.graphics();
        line.fillStyle(0x35425b, 0.65);
        line.fillRoundedRect(x - width / 2 + 25, y - height / 2 + 48, 54, 3, 2);
        addText(this, x, y + 12, hint, {
            fontSize: '17px', color: '#687790', align: 'center',
        });
    }

    returnHome() {
        if (this.transitionStarted) return;
        this.transitionStarted = true;
        this.scene.start('CrosswordHomeScene');
    }
}

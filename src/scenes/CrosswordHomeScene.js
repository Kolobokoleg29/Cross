import Phaser from 'phaser';
import { SHELL_LAYOUT, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { createReadyNotifier, setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { platform } from '../platform/index.js';
import { addPill, addText, drawButton, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';

const notifyReadyOnce = createReadyNotifier(() => platform.notifyReady());

export class CrosswordHomeScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordHomeScene' });
        this.transitionStarted = false;
    }

    create() {
        // Phaser reuses this Scene instance; every entry starts a fresh navigation window.
        this.transitionStarted = false;
        configureCrosswordCamera(this);
        drawShellBackground(this);
        this.drawBrand();
        this.drawHero();
        this.drawTutorialCard();
        this.drawPrimaryAction();
        addText(this, 305, SHELL_LAYOUT.home.footerY, 'Новая история начинается с первого слова', {
            fontSize: '14px', color: SHELL_COLORS.subtle,
        });

        const canvasRect = this.game.canvas.getBoundingClientRect();
        setShellDiagnostic({
            scene: 'CrosswordHomeScene',
            devicePixelRatio: window.devicePixelRatio || 1,
            logicalCanvas: [this.scale.gameSize.width, this.scale.gameSize.height],
            canvasBacking: [this.game.canvas.width, this.game.canvas.height],
            canvasCss: [canvasRect.width, canvasRect.height],
        });
        if (notifyReadyOnce()) {
            setShellDiagnostic({ notifyReadyCount: 1 });
            if (import.meta.env.DEV) console.info('[Word Cross] platform.notifyReady() #1 after Home is ready.');
        }
    }

    drawBrand() {
        const mark = this.add.graphics();
        mark.fillStyle(SHELL_COLORS.accent, 1);
        mark.fillRoundedRect(281, 72, 24, 24, 8);
        mark.fillStyle(SHELL_COLORS.accentDark, 1);
        mark.fillRoundedRect(299, 88, 24, 24, 8);
        mark.fillStyle(SHELL_COLORS.panelSoft, 1);
        mark.fillRoundedRect(290, 80, 24, 24, 8);
        addText(this, 305, SHELL_LAYOUT.home.brandY, 'WORD CROSS', {
            fontSize: '20px', fontStyle: 'bold', letterSpacing: 4, color: '#f4f0e7',
        });
    }

    drawHero() {
        const { eyebrowY, titleY, subtitleY, illustration } = SHELL_LAYOUT.home;
        addPill(this, 305, eyebrowY, 'СЛОВА  ·  СМЫСЛ  ·  ИСТОРИИ', {
            width: 310, height: 38, color: '#d7dfec', fontSize: '12px',
        });
        addText(this, 305, titleY, 'Собери слова.\nОткрой цитату.', {
            fontSize: '49px', fontStyle: 'bold', align: 'center', lineSpacing: 9,
            color: SHELL_COLORS.text, wordWrap: { width: 550 },
        });
        addText(this, 305, subtitleY, 'Найди нужные слова — и раскрой\nфразу шаг за шагом.', {
            fontSize: '21px', color: SHELL_COLORS.muted, align: 'center', lineSpacing: 8,
        });
        this.drawLetterMark(illustration.x, illustration.y, illustration.radius);
    }

    drawLetterMark(cx, cy, radius) {
        const g = this.add.graphics();
        g.fillStyle(0x26334d, 0.72);
        g.fillCircle(cx, cy + 9, radius + 5);
        g.lineStyle(2, 0x3b4b69, 0.78);
        g.strokeCircle(cx, cy, radius);
        g.fillStyle(0x202d46, 0.88);
        g.fillCircle(cx, cy, radius - 12);
        g.lineStyle(1, 0xf6c65b, 0.16);
        g.strokeCircle(cx, cy, radius - 28);

        const tiles = [
            { x: cx - 52, y: cy - 43, size: 62, color: 0xf6c65b, letter: 'W', angle: -0.06 },
            { x: cx + 22, y: cy - 15, size: 58, color: 0xf4eee3, letter: 'C', angle: 0.05 },
            { x: cx - 25, y: cy + 48, size: 54, color: 0x9db6d5, letter: '+', angle: -0.04 },
        ];
        for (const tile of tiles) {
            const tileG = this.add.graphics();
            tileG.fillStyle(0x090e19, 0.28);
            tileG.fillRoundedRect(tile.x - tile.size / 2, tile.y - tile.size / 2 + 5, tile.size, tile.size, 14);
            tileG.fillStyle(tile.color, 1);
            tileG.fillRoundedRect(tile.x - tile.size / 2, tile.y - tile.size / 2, tile.size, tile.size, 14);
            tileG.lineStyle(1, 0xffffff, 0.3);
            tileG.strokeRoundedRect(tile.x - tile.size / 2, tile.y - tile.size / 2, tile.size, tile.size, 14);
            addText(this, tile.x, tile.y - 1, tile.letter, {
                fontSize: `${Math.round(tile.size * 0.48)}px`, fontStyle: 'bold', color: '#182238',
            }).setRotation(tile.angle);
        }
        // Small orbiting dots are decorative only; they carry no game state.
        g.fillStyle(SHELL_COLORS.accent, 0.85);
        g.fillCircle(cx - 122, cy + 34, 4);
        g.fillCircle(cx + 117, cy - 71, 3);
        g.fillStyle(0xa6bddb, 0.72);
        g.fillCircle(cx + 83, cy + 92, 4);
    }

    drawTutorialCard() {
        const { x, y, width, height } = SHELL_LAYOUT.home.tutorialCard;
        drawPanel(this, x, y, width, height, { fill: 0x1b2740, radius: 27, strokeAlpha: 0.7 });
        const icon = this.add.graphics();
        icon.fillStyle(0x2b3a56, 1);
        icon.fillCircle(112, y, 39);
        icon.lineStyle(2, 0x607492, 0.85);
        icon.strokeCircle(112, y, 39);
        addText(this, 112, y, '✦', { fontSize: '32px', color: '#f6c65b' });
        addPill(this, 195, y - 42, 'ОБУЧЕНИЕ', {
            width: 116, height: 30, fontSize: '11px', color: '#f6d98d', fill: 0x36445d,
        });
        addText(this, 195, y + 1, 'Первый пазл', {
            fontSize: '23px', fontStyle: 'bold', color: SHELL_COLORS.text,
        }, 0, 0.5);
        addText(this, 195, y + 43, 'Знакомство с форматом игры', {
            fontSize: '16px', color: SHELL_COLORS.muted,
        }, 0, 0.5);
        addText(this, 526, y, '›', { fontSize: '42px', color: '#91a0b7' });
        this.add.zone(x, y, width, height).setInteractive({ useHandCursor: true })
            .on('pointerup', () => this.openGame());
    }

    drawPrimaryAction() {
        drawButton(this, {
            ...SHELL_LAYOUT.home.primaryButton,
            label: 'Играть',
            onPress: () => this.openGame(),
        });
    }

    openGame() {
        if (this.transitionStarted) return;
        this.transitionStarted = true;
        this.scene.start('CrosswordGameScene');
    }
}

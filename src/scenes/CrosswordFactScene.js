import Phaser from 'phaser';
import { cssFontSize, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { createProgressionModel } from '../game/ProgressionModel.js';
import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';
import { enterCrosswordScene, startCrosswordScene } from './crosswordSceneNavigation.js';
import { getPuzzleById } from '../data/crossword-content.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { addText, drawButton, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';

export class CrosswordFactScene extends Phaser.Scene {
    constructor() { super({ key: 'CrosswordFactScene' }); }
    init(data = {}) { this.routeData = data ?? {}; }

    create() {
        this.transitionStarted = false;
        configureCrosswordCamera(this); drawShellBackground(this);
        this.repository = new CrosswordProgressRepository(); enterCrosswordScene(this);
        const puzzle = getPuzzleById(this.routeData?.puzzleId); const result = this.routeData?.completionResult;
        const profile = this.repository.getProfile();
        if (!puzzle || !profile.completed[puzzle.id]?.rewardClaimed || !result?.ok) {
            this.repository.dispose(); startCrosswordScene(this, 'CrosswordHomeScene'); return;
        }
        this.puzzle = puzzle; const progression = createProgressionModel(profile);
        this.nextPuzzle = progression.getNextPuzzle(puzzle.id);
        this.viewportHeight = this.scale.gameSize.height;
        this.page = 0; this.scrollOffset = 0; this.objects = [];
        const title = addText(this, 305, 48, 'Поздравляем!', { fontSize: '28px', fontStyle: 'bold', color: '#2869ae' });
        addText(this, 305, 94, puzzle.title, { fontSize: '23px', fontStyle: 'bold', color: SHELL_COLORS.text, wordWrap: { width: 510 } });
        addText(this, 305, 128, `${puzzle.topicTitle} · ${result.reward > 0 ? `+${result.reward} монет` : 'Повторное прохождение · без награды'}`, {
            fontSize: cssFontSize(this, 12), fontStyle: 'bold', color: result.reward > 0 ? '#8a5a0b' : SHELL_COLORS.muted,
        });
        if (result.reward > 0 && this.textures.exists('Coin')) this.add.image(112, 128, 'Coin').setDisplaySize(25, 25);
        const bodyTop = 164; const bodyBottom = this.viewportHeight - 119;
        this.bodyBounds = { x: 34, y: bodyTop, width: 542, height: bodyBottom - bodyTop };
        drawPanel(this, 305, (bodyTop + bodyBottom) / 2, 554, bodyBottom - bodyTop, { fill: 0xffffff, radius: 24, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 });
        const breakdown = puzzle.answers.map((answer, index) => `${index + 1}. ${answer.clue}\n   ${answer.answer}`).join('\n\n');
        const body = `ВОПРОСЫ И ОТВЕТЫ\n${breakdown}\n\nРАЗГАДКА\n${puzzle.completionText ?? ''}\n\nИНТЕРЕСНЫЙ ФАКТ · ${puzzle.fact?.title ?? puzzle.title}\n${puzzle.fact?.text ?? ''}`;
        this.bodyText = this.add.text(this.bodyBounds.x + 18, this.bodyBounds.y + 18, body, {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(this, 14), color: '#30445b',
            lineSpacing: 4, wordWrap: { width: this.bodyBounds.width - 36 },
        }).setOrigin(0, 0);
        const mask = this.make.graphics({ x: 0, y: 0, add: false });
        mask.fillStyle(0xffffff); mask.fillRect(this.bodyBounds.x, this.bodyBounds.y, this.bodyBounds.width, this.bodyBounds.height);
        this.bodyMask = mask.createGeometryMask(); this.bodyText.setMask(this.bodyMask); this.bodyMaskGraphics = mask;
        this.scrollZone = this.add.zone(305, (bodyTop + bodyBottom) / 2, 554, bodyBottom - bodyTop).setInteractive();
        this.scrollZone.on('wheel', (_pointer, _deltaX, deltaY) => this.scrollBody(deltaY));
        this.scrollZone.on('pointerdown', (pointer) => { this.dragStartY = pointer.y; this.dragStartOffset = this.scrollOffset; });
        this.scrollZone.on('pointermove', (pointer) => { if (pointer.isDown && this.dragStartY !== undefined) this.setScrollOffset(this.dragStartOffset + (this.dragStartY - pointer.y) / (this.scale.displayScale?.y || 1)); });
        this.scrollZone.on('pointerup', () => { this.dragStartY = undefined; });
        this.scrollZone.setDepth(2);
        addText(this, 305, bodyBottom - 14, 'ПРОКРУТИТЕ, ЧТОБЫ ПРОЧИТАТЬ ВСЁ', {
            fontSize: cssFontSize(this, 12), fontStyle: 'bold', color: SHELL_COLORS.subtle,
        });
        const ctaY = this.viewportHeight - 60;
        const label = !this.nextPuzzle ? 'К списку пазлов' : (this.nextPuzzle.topicId === puzzle.topicId ? 'Далее' : 'Следующая тема');
        drawButton(this, { x: 305, y: ctaY, width: 550, height: 56, label, onPress: () => this.continueProgression() });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.bodyMask?.destroy(); this.bodyMaskGraphics?.destroy(); this.repository?.dispose(); });
        setShellDiagnostic({ scene: 'CrosswordFactScene', puzzleId: puzzle.id, nextPuzzleId: this.nextPuzzle?.id ?? null, factScrollContentHeight: this.bodyText.height });
    }

    scrollBody(delta) { this.setScrollOffset(this.scrollOffset + Number(delta || 0)); }
    setScrollOffset(value) {
        const max = Math.max(0, this.bodyText.height - this.bodyBounds.height + 40);
        this.scrollOffset = Math.max(0, Math.min(max, value));
        this.bodyText.y = this.bodyBounds.y + 18 - this.scrollOffset;
    }

    continueProgression() {
        if (this.transitionStarted) return; this.transitionStarted = true;
        if (this.nextPuzzle) startCrosswordScene(this, 'CrosswordGameScene', { puzzleId: this.nextPuzzle.id });
        else startCrosswordScene(this, 'CrosswordHomeScene');
    }
}

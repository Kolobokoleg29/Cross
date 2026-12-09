import Phaser from 'phaser';
import { cssFontSize, logicalTouchTarget, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { createProgressionModel } from '../game/ProgressionModel.js';
import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';
import { enterCrosswordScene, startCrosswordScene } from './crosswordSceneNavigation.js';
import { getLoadedPuzzleById, loadRuntimePuzzle } from '../data/crossword-runtime-content.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { addText, drawButton, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';
import { maxScrollOffset } from '../game/crosswordLongContent.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';

export class CrosswordFactScene extends Phaser.Scene {
    constructor() { super({ key: 'CrosswordFactScene' }); }
    init(data = {}) { this.routeData = data ?? {}; }

    create() {
        this.transitionStarted = false;
        configureCrosswordCamera(this); drawShellBackground(this);
        this.repository = new CrosswordProgressRepository(); enterCrosswordScene(this);
        const requestedId = this.routeData?.puzzleId;
        const result = this.routeData?.completionResult;
        const supplied = this.routeData?.puzzleDefinition;
        const puzzle = supplied?.id === requestedId
            ? supplied
            : (typeof requestedId === 'string' ? getLoadedPuzzleById(requestedId) : null);
        if (puzzle) {
            this.showFact(puzzle, result);
            return;
        }
        if (typeof requestedId !== 'string' || requestedId.length === 0) {
            this.leaveInvalidFact();
            return;
        }
        // Direct Fact links are allowed, but they fetch the content pack on
        // demand instead of keeping all answers/facts in the boot bundle.
        this.factLoadingText = addText(this, 305, 565, 'Открываем факт…', {
            fontSize: cssFontSize(this, 20), color: SHELL_COLORS.muted,
        });
        let loading;
        try {
            loading = loadRuntimePuzzle({ puzzleId: requestedId, dev: import.meta.env.DEV });
        } catch {
            this.leaveInvalidFact();
            return;
        }
        Promise.resolve(loading).then((loaded) => {
            if (this.transitionStarted) return;
            if (this.sys?.isActive?.() === false) {
                this.repository?.dispose();
                return;
            }
            if (loaded?.puzzle?.id !== requestedId) {
                this.leaveInvalidFact();
                return;
            }
            this.showFact(loaded.puzzle, result);
        }).catch(() => this.leaveInvalidFact());
    }

    leaveInvalidFact() {
        if (this.transitionStarted) return;
        this.transitionStarted = true;
        this.repository?.dispose();
        startCrosswordScene(this, 'CrosswordHomeScene');
    }

    showFact(puzzle, result) {
        this.factLoadingText?.destroy?.();
        this.factLoadingText = null;
        const profile = this.repository.getProfile();
        if (!profile.completed[puzzle.id]?.rewardClaimed || !result?.ok) {
            this.leaveInvalidFact(); return;
        }
        this.puzzle = puzzle; const progression = createProgressionModel(profile);
        this.nextPuzzle = progression.getNextPuzzle(puzzle.id);
        this.viewportHeight = this.scale.gameSize.height;
        this.page = 0;
        this.scrollOffset = 0;
        this.objects = [];
        addText(this, 305, 48, 'Поздравляем!', {
            fontSize: cssFontSize(this, 24), fontStyle: 'bold', color: '#2869ae',
        });
        if (this.textures.exists('trophy')) {
            const trophy = this.add.image(82, 48, 'trophy').setDisplaySize(56, 42);
            trophy.setName?.('fact-trophy');
            this.objects.push(trophy);
        }
        const puzzleTitle = addText(this, 305, 80, puzzle.title, {
            fontSize: cssFontSize(this, 18), fontStyle: 'bold', color: SHELL_COLORS.text,
            wordWrap: { width: 510 },
        }, 0.5, 0);
        puzzleTitle.setName?.('fact-puzzle-title');
        puzzleTitle.setData?.('fullText', puzzle.title);
        puzzleTitle.setMaxLines?.(4);
        const metaValue = `${puzzle.topicTitle} · ${result.reward > 0 ? `+${result.reward} монет` : 'Повторное прохождение · без награды'}`;
        const meta = addText(this, 305, 0, metaValue, {
            fontSize: cssFontSize(this, 12), fontStyle: 'bold', color: result.reward > 0 ? '#8a5a0b' : SHELL_COLORS.muted,
        });
        const metaHeight = Math.max(1, meta.height);
        const metaY = 80 + puzzleTitle.height + 8 + metaHeight / 2;
        meta.setY?.(metaY);
        if (result.reward > 0 && this.textures.exists('Coin')) this.add.image(112, metaY, 'Coin').setDisplaySize(25, 25);
        const bodyTop = Math.max(164, Math.ceil(metaY + metaHeight / 2 + 14));
        const ctaY = this.viewportHeight - 60;
        const ctaHeight = Math.max(56, logicalTouchTarget(this));
        const ctaTop = ctaY - ctaHeight / 2;
        const scrollHint = addText(this, 305, 0, 'ПРОКРУТИТЕ, ЧТОБЫ ПРОЧИТАТЬ ВСЁ', {
            fontSize: cssFontSize(this, 12), fontStyle: 'bold', color: SHELL_COLORS.subtle,
        });
        scrollHint.setName?.('fact-scroll-hint');
        const hintHeight = Math.max(1, scrollHint.height);
        // Reserve a real line for the scroll affordance between the masked
        // body and the fixed CTA instead of hiding it on short screens.
        const bodyBottom = Math.max(bodyTop + 80, Math.min(
            this.viewportHeight - 119,
            ctaTop - hintHeight - 8,
        ));
        this.bodyBounds = { x: 34, y: bodyTop, width: 542, height: bodyBottom - bodyTop };
        const bodyBottomActual = this.bodyBounds.y + this.bodyBounds.height;
        const hintGap = ctaTop - bodyBottomActual;
        scrollHint.setY?.(bodyBottomActual + Math.max(4, (hintGap - hintHeight) / 2) + hintHeight / 2);
        this.scrollHint = scrollHint;
        this.scrollHintFits = hintGap >= hintHeight + 4;
        drawPanel(this, 305, (bodyTop + bodyBottomActual) / 2, 554, bodyBottomActual - bodyTop, {
            fill: 0xffffff, radius: 24, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1,
        });
        const breakdown = puzzle.answers.map((answer, index) => `${index + 1}. ${answer.clue}\n   ${answer.answer}`).join('\n\n');
        const body = `ВОПРОСЫ И ОТВЕТЫ\n${breakdown}\n\nРАЗГАДКА\n${puzzle.completionText ?? ''}\n\nИНТЕРЕСНЫЙ ФАКТ · ${puzzle.fact?.title ?? puzzle.title}\n${puzzle.fact?.text ?? ''}`;
        this.bodyText = this.add.text(this.bodyBounds.x + 18, this.bodyBounds.y + 18, body, {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(this, 14), color: '#30445b',
            lineSpacing: 4, wordWrap: { width: this.bodyBounds.width - 36 },
        }).setOrigin(0, 0);
        this.bodyText.setName?.('fact-body-text');
        const mask = this.make.graphics({ x: 0, y: 0, add: false });
        mask.fillStyle(0xffffff);
        mask.fillRect(this.bodyBounds.x, this.bodyBounds.y, this.bodyBounds.width, this.bodyBounds.height);
        this.bodyMask = mask.createGeometryMask();
        this.bodyText.setMask(this.bodyMask);
        this.bodyMaskGraphics = mask;
        this.scrollZone = this.add.zone(305, (bodyTop + bodyBottomActual) / 2, 554, bodyBottomActual - bodyTop).setInteractive();
        this.scrollZone.setName?.('fact-body-scroll');
        this.scrollZone.on('wheel', (_pointer, _deltaX, deltaY, event) => {
            event?.stopPropagation?.();
            this.scrollBody(deltaY);
        });
        this.scrollZone.on('pointerdown', (pointer) => {
            this.dragStartY = pointer.y;
            this.dragStartOffset = this.scrollOffset;
        });
        this.scrollZone.on('pointermove', (pointer) => {
            if (pointer.isDown && this.dragStartY !== undefined) {
                this.setScrollOffset(this.dragStartOffset + (this.dragStartY - pointer.y) / (this.scale.displayScale?.y || 1));
            }
        });
        this.scrollZone.on('pointerup', () => { this.dragStartY = undefined; });
        this.scrollZone.on('pointerupoutside', () => { this.dragStartY = undefined; });
        this.scrollZone.setDepth(2);
        const label = !this.nextPuzzle ? 'К списку пазлов' : (this.nextPuzzle.topicId === puzzle.topicId ? 'Далее' : 'Следующая тема');
        const cta = drawButton(this, {
            x: 305, y: ctaY, width: 550, height: ctaHeight, label,
            iconKey: 'play', onPress: () => this.continueProgression(),
        });
        cta.zone.setName?.('fact-next');
        if (cta.iconBacking) this.objects.push(cta.iconBacking);
        if (cta.icon) this.objects.push(cta.icon);
        this.setScrollOffset(0);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.bodyMask?.destroy();
            this.bodyMaskGraphics?.destroy();
            this.repository?.dispose();
        });
        setShellDiagnostic({
            scene: 'CrosswordFactScene',
            puzzleId: puzzle.id,
            nextPuzzleId: this.nextPuzzle?.id ?? null,
            factScrollContentHeight: this.bodyText.height,
            factScrollMaxOffset: this.bodyScrollMetrics?.maxOffset ?? 0,
            factBodyBounds: this.bodyBounds,
        });
    }

    scrollBody(delta) { this.setScrollOffset(this.scrollOffset + Number(delta || 0)); }

    setScrollOffset(value) {
        const max = maxScrollOffset(this.bodyText?.height ?? 0, Math.max(1, (this.bodyBounds?.height ?? 1) - 36));
        this.scrollOffset = Math.max(0, Math.min(max, Number(value) || 0));
        if (this.bodyText) this.bodyText.y = this.bodyBounds.y + 18 - this.scrollOffset;
        this.bodyScrollMetrics = {
            contentHeight: this.bodyText?.height ?? 0,
            viewportHeight: Math.max(1, (this.bodyBounds?.height ?? 1) - 36),
            maxOffset: max,
            offset: this.scrollOffset,
            scrollable: max > 0.5,
        };
        if (this.scrollHint) this.scrollHint.setVisible?.(this.scrollHintFits !== false && this.bodyScrollMetrics.scrollable);
        setShellDiagnostic({
            scene: 'CrosswordFactScene',
            factScrollOffset: Math.round(this.scrollOffset),
            factScrollMaxOffset: Math.round(max),
        });
        return this.scrollOffset;
    }

    continueProgression() {
        if (this.transitionStarted) return; this.transitionStarted = true;
        if (this.nextPuzzle) startCrosswordScene(this, 'CrosswordGameScene', { puzzleId: this.nextPuzzle.id });
        else startCrosswordScene(this, 'CrosswordHomeScene');
    }
}

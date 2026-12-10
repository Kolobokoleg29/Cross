import Phaser from 'phaser';
import { loadRuntimePuzzle } from '../data/crossword-runtime-content.js';
import { createProgressionModel } from '../game/ProgressionModel.js';
import { enterCrosswordScene, startCrosswordScene } from './crosswordSceneNavigation.js';
import { QuotePuzzleModel } from '../game/QuotePuzzleModel.js';
import { buildModeTutorialViewModel } from '../game/crosswordModeTutorials.js';
import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';
import { EconomyService } from '../game/EconomyService.js';
import { HelpService } from '../game/HelpService.js';
import { platform as platformManager } from '../platform/PlatformManager.js';
import {
    analyticsMode,
    beginCrosswordAttempt,
    boundedCounter,
    countBucket,
    durationSeconds,
    finishCrosswordAttempt,
    noteCrosswordLevelCompleted,
    nextCrosswordAttemptOperation,
    progressBucket,
    safeAnalyticsToken,
    trackControlledError,
    trackGameRecovered,
} from '../analytics/index.js';
import { cssFontSize, cssFontSizeExact, GAMEPLAY_REFERENCE_METRICS, logicalTouchTarget, SHELL_LAYOUT, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { mapPhysicalKey } from '../game/crosswordUiViewModels.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { addPill, addText, drawPanel, drawShellBackground, fitTextToHeight } from './crosswordShellHelpers.js';
import { QuoteView } from '../components/crossword/QuoteView.js';
import { AnswerRowsView } from '../components/crossword/AnswerRowsView.js';
import { CluePanel } from '../components/crossword/CluePanel.js';
import { CyrillicKeyboard } from '../components/crossword/CyrillicKeyboard.js';
import { ModeTutorialCard } from '../components/crossword/ModeTutorialCard.js';
import { ScrollableTextRegion } from '../components/crossword/ScrollableTextRegion.js';
import { modalTitleCapacity, planModalLayout } from '../game/crosswordModalLayout.js';
import { getCrosswordAudio } from '../game/crosswordAudio.js';
import { DailyLevelService } from '../game/DailyLevelService.js';
import { ActivePlayClock } from '../game/ActivePlayClock.js';

export class CrosswordGameScene extends Phaser.Scene {
    #puzzleDefinition;

    constructor() {
        super({ key: 'CrosswordGameScene' });
        this.transitionStarted = false;
    }

    init(data = {}) { this.routeData = data ?? {}; }

    create() {
        this.transitionStarted = false;
        this.inputEnabled = false;
        this.keyboardVisible = true;
        this.uiInputCount = 0;
        this.modeTutorialCard = null;
        this.analyticsAttemptKey = null;
        this.analyticsAttemptScope = null;
        this.analyticsAttemptTerminal = false;
        this.analyticsCompleted = false;
        this.analyticsResumed = false;
        this.pendingRestoreRecovery = null;
        configureCrosswordCamera(this);
        drawShellBackground(this);
        this.drawReferenceFrame();
        this.drawTopBar();

        const devPuzzleId = import.meta.env.DEV
            ? new URLSearchParams(globalThis.location?.search ?? '').get('devPuzzle') : null;
        const requestedPuzzleId = this.routeData?.puzzleId ?? devPuzzleId ?? null;
        this.isDailyRun = this.routeData?.daily === true;
        this.dailyDateKey = this.routeData?.dailyDateKey ?? null;
        this.progressRepository = new CrosswordProgressRepository();
        enterCrosswordScene(this);
        const progression = createProgressionModel(this.progressRepository.getProfile());
        if (this.isDailyRun) {
            this.dailyLevelService = new DailyLevelService(this.progressRepository);
            const today = this.dailyLevelService.getToday();
            if (!requestedPuzzleId || requestedPuzzleId !== today.puzzleId || this.dailyDateKey !== today.dateKey) {
                this.progressRepository.dispose();
                this.transitionStarted = true;
                startCrosswordScene(this, 'CrosswordHomeScene');
                return;
            }
        } else {
            const requestedProduction = requestedPuzzleId ? progression.getPuzzle(requestedPuzzleId) : progression.firstAvailable;
            const devFixtureRoute = !this.routeData?.puzzleId && Boolean(devPuzzleId && !requestedProduction);
            if (!devFixtureRoute && (!requestedProduction || !requestedProduction.unlocked)) {
                // Deny unknown or locked routes before loading content, creating a model, or touching attempt storage.
                this.progressRepository.dispose();
                this.transitionStarted = true;
                startCrosswordScene(this, 'CrosswordHomeScene');
                return;
            }
        }
        const loaded = loadRuntimePuzzle({ puzzleId: requestedPuzzleId, dev: import.meta.env.DEV });
        if (loaded && typeof loaded.then === 'function') {
            loaded.then((result) => {
                if (!this.transitionStarted) this.initializePuzzle(result);
            }).catch(() => {
                this.trackGameError({
                    code: 'content_load_failed', area: 'content', recoverable: true, fingerprint: 'runtime-load',
                });
                if (!this.transitionStarted) {
                    this.trackGameRecovered({
                        code: 'content_load_failed', area: 'content', action: 'fallback', fingerprint: 'runtime-load',
                    });
                    this.transitionStarted = true;
                    startCrosswordScene(this, 'CrosswordHomeScene');
                }
            });
            return;
        }
        this.initializePuzzle(loaded);
    }

    initializePuzzle(loaded) {
        this.campaignPuzzleId = loaded.puzzle.id;
        this.activePlayClock = new ActivePlayClock({ now: () => this.performanceNow?.() ?? globalThis.performance?.now?.() ?? Date.now() });
        this.isDevFixture = loaded.isDevFixture;
        this.dailyAttemptId = this.isDailyRun ? `daily:${this.dailyDateKey}` : null;
        this.#puzzleDefinition = this.isDailyRun ? { ...loaded.puzzle, id: this.dailyAttemptId } : loaded.puzzle;
        this.gameTitleText?.setText(SHELL_LAYOUT.game.compactTouch
            ? (this.#puzzleDefinition.topicTitle ?? this.#puzzleDefinition.title)
            : this.#puzzleDefinition.title);
        this.gameBadgeText?.setText(this.#puzzleDefinition.topicTitle?.toUpperCase() ?? 'ПАЗЛ');
        this.model = new QuotePuzzleModel(this.#puzzleDefinition);
        this.requiredKeyboardLetters = new Set(
            (this.#puzzleDefinition.answers ?? []).flatMap(({ answer }) => [...String(answer ?? '').toUpperCase()]),
        );
        this.model.selectAnswer(this.#puzzleDefinition.answers[0].id);
        this.economyService = new EconomyService(this.progressRepository);
        this.audioController = getCrosswordAudio(this, this.progressRepository.getSettings());
        this.helpObjects = [];
        this.modalObjects = [];
        this.modalOpen = false;
        this.helpBusy = false;
        this.lastHelpTapAt = 0;
        this.pendingAttemptSave = null;
        this.attemptDirty = false;
        this.completionRecorded = false;
        this.restoreAttemptIfAvailable();
        this.trackPuzzleStart();
        if (this.pendingRestoreRecovery) {
            const recovery = this.pendingRestoreRecovery;
            this.pendingRestoreRecovery = null;
            this.trackGameError(recovery);
            this.trackGameRecovered({ ...recovery, action: 'restore' });
        }
        this.helpService = new HelpService({
            model: this.model,
            repository: this.progressRepository,
            puzzleId: this.#puzzleDefinition.id,
            metadata: {
                topic: this.isDevFixture ? 'dev' : this.#puzzleDefinition.topicId,
                topicId: this.#puzzleDefinition.topicId,
                ...(this.isDailyRun ? { dailyDateKey: this.dailyDateKey } : {}),
            },
        });
        const canPersistModeTutorial = typeof this.progressRepository.hasSeenModeTutorial === 'function';
        const modeTutorialPending = canPersistModeTutorial
            && !this.progressRepository.hasSeenModeTutorial(this.#puzzleDefinition.mode);
        this.inputEnabled = !modeTutorialPending;
        this.createViews();
        this.renderFromModel();
        if (modeTutorialPending) this.showModeTutorial();
        else this.resumeAttemptClock();
        this.attachPhysicalKeyboard();
        this.attachPersistenceLifecycle();
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
        setShellDiagnostic({
            scene: 'CrosswordGameScene',
            puzzleId: this.#puzzleDefinition.id,
            puzzleMode: this.#puzzleDefinition.mode,
            devFixture: this.isDevFixture,
            gameInputCount: 0,
            keyboardVisible: true,
        });
    }

    showModeTutorial() {
        const answer = this.#puzzleDefinition.answers[0];
        const viewModel = buildModeTutorialViewModel(this.#puzzleDefinition.mode, answer?.composeGroups ?? []);
        this.modeTutorialCard = new ModeTutorialCard(this, viewModel, () => this.closeModeTutorial());
    }

    closeModeTutorial() {
        if (!this.modeTutorialCard) return;
        this.progressRepository.markModeTutorialSeen?.(this.#puzzleDefinition.mode);
        this.modeTutorialCard.destroy();
        this.modeTutorialCard = null;
        this.inputEnabled = true;
        this.resumeAttemptClock();
        this.renderFromModel();
    }

    restoreAttemptIfAvailable() {
        const puzzleId = this.#puzzleDefinition.id;
        this.analyticsResumed = false;
        const profile = this.progressRepository.getProfile();
        if (!this.isDailyRun && profile.completed[puzzleId]?.rewardClaimed) {
            this.progressRepository.clearAttempt(puzzleId);
            return;
        }
        const attempt = this.isDailyRun
            ? this.progressRepository.getDailyRecord(this.dailyDateKey)?.attempt
            : this.progressRepository.getAttempt(puzzleId);
        if (!attempt?.snapshot) return;
        this.activePlayClock.restore(attempt.metadata?.activeTimeMs ?? 0);
        const result = this.model.restore(attempt.snapshot);
        // Wrong letters are a valid persisted attempt; only structural snapshot errors reject restore.
        if (result.errors.some(({ code }) => code !== 'WRONG_LETTER')) {
            if (this.isDailyRun) this.progressRepository.clearDailyAttempt(this.dailyDateKey);
            else this.progressRepository.clearAttempt(puzzleId);
            this.model = new QuotePuzzleModel(this.#puzzleDefinition);
            this.model.selectAnswer(this.#puzzleDefinition.answers[0].id);
            this.pendingRestoreRecovery = {
                code: 'saved_attempt_invalid',
                area: 'storage',
                recoverable: true,
                fingerprint: this.isDailyRun ? 'daily-restore' : 'campaign-restore',
            };
            if (import.meta.env.DEV) console.warn('[CrosswordGameScene] Invalid saved tutorial attempt discarded.');
            return;
        }
        this.completionRecorded = false;
        this.analyticsResumed = true;
    }

    attachPersistenceLifecycle() {
        this.pageHideHandler = () => {
            this.trackPuzzleAbandon();
            this.pauseAttemptClock();
            this.attemptDirty = !this.model?.getState().levelComplete;
            this.flushAttemptSave();
        };
        this.visibilityHandler = () => {
            if (globalThis.document?.visibilityState === 'hidden') {
                this.pauseAttemptClock();
                this.attemptDirty = !this.model?.getState().levelComplete;
                this.flushAttemptSave();
            } else if (!this.model?.getState().levelComplete && !this.modeTutorialCard) this.resumeAttemptClock();
        };
        globalThis.window?.addEventListener?.('pagehide', this.pageHideHandler);
        globalThis.document?.addEventListener?.('visibilitychange', this.visibilityHandler);
    }

    resumeAttemptClock() { this.activePlayClock?.resume(); }

    pauseAttemptClock() { this.activePlayClock?.pause(); }

    getActiveTimeMs() { return this.activePlayClock?.elapsedMs() ?? 0; }

    scheduleAttemptSave() {
        if (!this.progressRepository || this.model?.getState().levelComplete) return;
        this.attemptDirty = true;
        if (this.pendingAttemptSave !== null) globalThis.clearTimeout(this.pendingAttemptSave);
        this.pendingAttemptSave = globalThis.setTimeout(() => {
            this.pendingAttemptSave = null;
            this.flushAttemptSave();
        }, 300);
    }

    flushAttemptSave() {
        if (this.pendingAttemptSave !== null) {
            globalThis.clearTimeout(this.pendingAttemptSave);
            this.pendingAttemptSave = null;
        }
        if (!this.attemptDirty || !this.progressRepository || !this.model) return this.progressRepository?.getSaveStatus?.() ?? 'saved';
        this.attemptDirty = false;
        const metadata = {
            topic: this.isDevFixture ? 'dev' : this.#puzzleDefinition.topicId,
            topicId: this.#puzzleDefinition.topicId,
            activeTimeMs: this.getActiveTimeMs(),
            ...(this.isDailyRun ? { dailyDateKey: this.dailyDateKey } : {}),
        };
        if (this.isDailyRun) this.progressRepository.saveDailyAttempt(this.dailyDateKey, this.model.serialize(), metadata);
        else this.progressRepository.saveAttempt(this.#puzzleDefinition.id, this.model.serialize(), metadata);
        return this.progressRepository.flush();
    }

    recordCompletion(state) {
        if (this.completionRecorded) return;
        this.completionRecorded = true;
        this.attemptDirty = false;
        if (this.pendingAttemptSave !== null) {
            globalThis.clearTimeout(this.pendingAttemptSave);
            this.pendingAttemptSave = null;
        }
        if (this.isDevFixture) {
            this.progressRepository.clearAttempt(this.#puzzleDefinition.id);
            return;
        }
        this.pauseAttemptClock();
        const completion = {
            mistakes: state.mistakes,
            timeMs: this.getActiveTimeMs(),
            solvedWords: state.completedAnswers.length,
            hintsUsed: state.hintsUsed,
            reviewsUsed: state.reviewsUsed,
        };
        const completionResult = this.isDailyRun
            ? this.progressRepository.completeDaily(this.dailyDateKey, { ...completion, puzzleId: this.campaignPuzzleId })
            : this.progressRepository.completePuzzle(this.#puzzleDefinition.id, {
                ...completion,
                timeMs: state.elapsedMs,
                statsTimeMs: completion.timeMs,
                reward: this.#puzzleDefinition.reward?.coins ?? 0,
                operationId: `complete:${this.#puzzleDefinition.id}`,
            });
        if (!completionResult.ok || this.transitionStarted) return;
        // Gameplay completion уже подтверждён транзакцией; session counter не
        // зависит от доступности analytics transport.
        noteCrosswordLevelCompleted();
        this.trackPuzzleComplete(completionResult, completion);
        if (this.isDailyRun) {
            this.transitionStarted = true;
            this.inputEnabled = false;
            startCrosswordScene(this, 'CrosswordHomeScene');
            return;
        }
        this.audioController?.play('victory');
        if (completionResult.reward > 0) this.audioController?.play('coin');
        this.transitionStarted = true;
        this.inputEnabled = false;
        startCrosswordScene(this, 'CrosswordFactScene', {
            puzzleId: this.#puzzleDefinition.id,
            puzzleDefinition: this.#puzzleDefinition,
            completionResult,
        });
    }

    createViews() {
        this.quoteView = new QuoteView(this);
        this.answerRowsView = new AnswerRowsView(this, {
            onSelectAnswer: (answerId) => this.selectAnswer(answerId),
            onSelectCell: (answerId, letterIndex) => this.selectCell(answerId, letterIndex),
        });
        this.cluePanel = new CluePanel(this, {
            onChange: () => this.renderFromModel(),
            onSelectCell: (answerId, letterIndex) => this.selectCell(answerId, letterIndex),
        });
        this.keyboard = new CyrillicKeyboard(this, {
            onLetter: (letter) => this.enterLetter(letter),
            onBackspace: () => this.backspace(),
            onEnter: () => this.selectNextAnswer(),
            onToggleVisibility: (visible) => this.toggleKeyboard(visible),
        });
    }

    renderFromModel() {
        if (!this.model || !this.#puzzleDefinition) return;
        const state = this.model.getState();
        const selectedAnswer = this.#puzzleDefinition.answers.find(({ id }) => id === state.selectedAnswerId)
            ?? this.#puzzleDefinition.answers[0];
        this.quoteView?.render(this.#puzzleDefinition, state);
        this.answerRowsView?.render(this.#puzzleDefinition, state);
        this.cluePanel?.render(selectedAnswer, state, this.#puzzleDefinition);
        const selectedAnswerId = state.selectedAnswerId;
        const disabledLetters = this.model.getFiftyFiftyDisabledLetters(selectedAnswerId);
        this.keyboard?.render(state, {
            visible: this.keyboardVisible,
            enabled: this.inputEnabled && !this.modalOpen && !state.levelComplete,
            disabledLetters,
            requiredLetters: this.requiredKeyboardLetters,
        });
        this.statusText?.destroy();
        this.statusText = null;
        this.drawHelpControls();
        setShellDiagnostic({
            scene: 'CrosswordGameScene',
            gameProgress: {
                completedAnswers: [...state.completedAnswers],
                levelComplete: state.levelComplete,
                selectedAnswerId: state.selectedAnswerId,
                selectedLetterIndex: state.selectedLetterIndex,
            },
            gameInputCount: this.uiInputCount,
            keyboardVisible: this.keyboardVisible,
        });
        if (state.levelComplete) this.recordCompletion(state);
    }

    drawHelpControls() {
        for (const object of this.helpObjects.splice(0)) object.destroy?.();
        if (!this.helpService) return;
        const zone = SHELL_LAYOUT.game.help;
        const target = logicalTouchTarget(this);
        const counts = this.helpService.counters();
        const state = this.model.getState();
        const disabled = !this.inputEnabled || this.modalOpen || state.levelComplete || this.helpBusy;
        const controls = [
            { label: `Подсказка · ${counts.hints}`, short: String(counts.hints), action: 'hint', icon: 'Hint' },
            { label: `Проверка · ${counts.reviews}`, short: String(counts.reviews), action: 'review', icon: 'StatisticButtonIcon' },
            { label: `50/50 · ${counts.fiftyFifty}`, short: String(counts.fiftyFifty), action: 'fiftyFifty', icon: 'FiftyFifty' },
        ];
        if (SHELL_LAYOUT.game.compactTouch) {
            controls.forEach((control, index) => {
                const x = zone.centers[index];
                const diameter = zone.diameter;
                const hiddenCenter = index === 1;
                let paint = () => {};
                if (!hiddenCenter) {
                    const buttonSpec = index === 0
                        ? { key: 'ReferenceHelpButtonLeft', metrics: zone.buttons?.left }
                        : { key: 'ReferenceHelpButtonRight', metrics: zone.buttons?.right };
                    if (buttonSpec.metrics && this.textures.exists(buttonSpec.key)) {
                        this.textures.get(buttonSpec.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
                        // Reference buttons are complete raster assets: the
                        // white rim, shaded fill and icon are already composed
                        // on the same pixel grid as the target frame. This
                        // avoids the faint alpha fringe caused by drawing a
                        // small white mask over a saturated orange fill.
                        const button = this.add.image(
                            buttonSpec.metrics.x,
                            buttonSpec.metrics.y,
                            buttonSpec.key,
                        ).setOrigin(0)
                            .setDisplaySize(buttonSpec.metrics.width, buttonSpec.metrics.height)
                            .setDepth(2)
                            .setName(`help-reference:${control.action}`);
                        paint = (pressed = false) => {
                            button.setPosition(
                                buttonSpec.metrics.x,
                                buttonSpec.metrics.y + (pressed ? 1.25 : 0),
                            ).setAlpha(disabled ? 0.55 : 1);
                        };
                        paint();
                        this.helpObjects.push(button);
                    } else {
                        const g = this.add.graphics();
                        const baseFill = index === 0 ? SHELL_COLORS.referenceOrange : SHELL_COLORS.referenceAmber;
                        paint = (pressed = false) => {
                            g.clear();
                            const cy = zone.y + (pressed ? 2 : 0);
                            g.fillStyle(0xffffff, 1);
                            g.fillCircle(x, cy + 1.5, diameter / 2 - 2);
                            g.fillStyle(pressed ? 0xf2a33c : baseFill, 1);
                            g.fillCircle(x, cy + 1, diameter / 2 - 6);
                        };
                        paint();
                        this.helpObjects.push(g);
                        const referenceIcon = index === 0 ? 'ReferenceHelpLeft' : 'ReferenceHelpRight';
                        if (this.textures.exists(referenceIcon)) {
                            this.textures.get(referenceIcon).setFilter(Phaser.Textures.FilterMode.NEAREST);
                            const icon = this.add.image(
                                x + (index === 0 ? 3.75 : 6.85),
                                zone.y - (index === 0 ? 3.1 : 3.75),
                                referenceIcon,
                            ).setDisplaySize(index === 0 ? 46.2 : 39.9, index === 0 ? 44.9 : 43.7)
                                .setDepth(1)
                                .setTintFill(0xffffff)
                                .setAlpha(disabled ? 0.55 : 1);
                            this.helpObjects.push(icon);
                        } else if (this.textures.exists(control.icon)) {
                            const iconSize = index === 2 ? 34 : 42;
                            const icon = this.add.image(x, zone.y - 2, control.icon)
                                .setDisplaySize(iconSize, iconSize)
                                .setTintFill(0xffffff)
                                .setAlpha(disabled ? 0.55 : 1);
                            this.helpObjects.push(icon);
                        }
                    }
                }
                // Keep counters available to diagnostics/accessibility without
                // painting the extra badges absent from the reference frame.
                const count = this.add.text(x, zone.y, control.short, {
                    fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(this, 11), fontStyle: 'bold',
                    color: '#4a6584',
                }).setOrigin(0.5).setName(`help-count:${control.action}`).setVisible(false);
                count.setData?.('fullText', control.label);
                this.helpObjects.push(count);
                const hit = Math.max(target, diameter);
                const buttonZone = this.add.zone(x, zone.y, hit, hit).setInteractive({ useHandCursor: !disabled }).setName(`help:${control.action}`);
                buttonZone.on('pointerdown', () => { if (!disabled) paint(true); });
                buttonZone.on('pointerout', () => paint(false));
                buttonZone.on('pointerup', () => { paint(false); if (!disabled) this.performHelp(control.action); });
                buttonZone.on('pointerupoutside', () => paint(false));
                this.helpObjects.push(buttonZone);
            });
            return;
        }
        const centers = [zone.x - zone.width / 3, zone.x, zone.x + zone.width / 3];
        const buttonWidth = Math.min(184, Math.floor(zone.width / 3) - 6);
        controls.forEach((control, index) => {
            const x = centers[index];
            const g = this.add.graphics();
            const paint = (pressed = false) => {
                g.clear();
                g.fillStyle(disabled ? 0xf1f4f7 : (pressed ? 0xe8f1ff : 0xffffff), 1);
                g.fillRoundedRect(x - buttonWidth / 2, zone.y - target / 2, buttonWidth, target, 16);
                g.lineStyle(1.3, disabled ? 0xdce3eb : (pressed ? 0x78a3d0 : 0xc8d6e5), 1);
                g.strokeRoundedRect(x - buttonWidth / 2, zone.y - target / 2, buttonWidth, target, 16);
            };
            paint();
            this.helpObjects.push(g);
            if (this.textures.exists(control.icon)) this.helpObjects.push(this.add.image(x - 64, zone.y - 16, control.icon).setDisplaySize(25, 25));
            this.helpObjects.push(this.add.text(x, zone.y + 13, control.label, {
                fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(this, 12), fontStyle: 'bold',
                color: disabled ? '#5b6d82' : '#354f6a',
            }).setOrigin(0.5));
            const buttonZone = this.add.zone(x, zone.y, buttonWidth, target).setInteractive({ useHandCursor: !disabled }).setName(`help:${control.action}`);
            buttonZone.on('pointerdown', () => { if (!disabled) paint(true); });
            buttonZone.on('pointerout', () => paint(false));
            buttonZone.on('pointerup', () => { paint(false); if (!disabled) this.performHelp(control.action); });
            buttonZone.on('pointerupoutside', () => paint(false));
            this.helpObjects.push(buttonZone);
        });
    }

    performHelp(action) {
        if (!this.canAcceptInput() || this.modalOpen || this.helpBusy) return;
        const now = Date.now();
        if (now - (this.lastHelpTapAt ?? 0) < 350) return;
        this.lastHelpTapAt = now;
        const result = this.helpService.perform(action);
        if (!result.ok) {
            if (result.code === 'insufficient-items') this.showAcquisitionModal(action);
            else if (result.code === 'review-duplicate') this.showInfoModal('Проверка уже выполнена', 'Сначала измените ответы, затем проверьте уровень снова.');
            else if (action === 'hint') this.showInfoModal('Подсказка недоступна', 'Сейчас нет подходящей открытой клетки.');
            this.renderFromModel();
            return;
        }
        this.trackHelpAnalytics(action, result);
        if (action === 'review' && result.result.errors?.some(({ code }) => code === 'WRONG_LETTER')) this.audioController?.play('error');
        this.renderFromModel();
        if (action === 'review') this.showReviewModal(result.result);
        if (result.result.levelComplete) this.recordCompletion(this.model.getState());
    }

    showReviewModal(result) {
        const wrongCount = result.errors?.filter(({ code }) => code === 'WRONG_LETTER').length ?? 0;
        if (!wrongCount) {
            this.showInfoModal('Проверка завершена', 'Все верно! Так держать!');
            return;
        }
        const countText = formatRussianMistakeCount(wrongCount);
        const text = wrongCount === 1
            ? `В этом уровне есть ${countText}. Проверьте уровень и найдите ошибку.`
            : `В этом уровне есть ${countText}. Проверьте уровень и найдите все ошибки.`;
        this.showInfoModal('Некоторые слова некорректны', text);
    }

    showAcquisitionModal(action) {
        const label = action === 'hint' ? 'подсказки' : (action === 'review' ? 'проверки' : '50/50');
        const title = action === 'hint' ? 'Пополнить подсказки' : (action === 'review' ? 'Пополнить проверки' : 'Пополнить 50/50');
        const adapter = platformManager.adapter;
        const hasNativeSdk = platformManager.platform === 'yandex' ? Boolean(adapter?.manager?.ysdk)
            : platformManager.platform === 'vk' ? Boolean(adapter?.bridge)
                : platformManager.platform === 'ok' ? Boolean(adapter?.fapi) : false;
        const available = platformManager.capabilities?.ads === true && hasNativeSdk;
        this.showModal(title, available
            ? `Запустить рекламный ролик, чтобы получить ${label}? Награда зачислится только после подтверждённого просмотра.`
            : `Реклама недоступна на этой платформе. Предметы можно купить за монеты в магазине на главном экране.`, {
            primary: available ? 'Смотреть ролик' : null,
            onPrimary: () => this.requestRewarded(action),
        });
    }

    requestRewarded(action) {
        if (this.helpBusy) return;
        this.helpBusy = true;
        this.renderFromModel();
        let grantedLabel = null;
        const request = this.helpService.acquireRewarded({
            action,
            platform: platformManager,
            platformManager,
            onGranted: () => { grantedLabel?.setText('Награда зачислена'); },
            onSettled: () => {
                this.helpBusy = false;
                this.closeModal();
                this.renderFromModel();
            },
        });
        if (!request.ok) {
            this.helpBusy = false;
            this.closeModal();
            this.showInfoModal('Награда недоступна', 'Рекламный ролик не запущен. Инвентарь не изменён.');
            return;
        }
        grantedLabel = this.modalObjects.find((object) => object.type === 'Text' && object.text === 'Смотреть ролик') ?? null;
    }

    showInfoModal(title, text) { this.showModal(title, text); }

    showModal(title, text, { primary = null, onPrimary = null } = {}) {
        if (this.modalOpen) this.closeModal();
        this.pauseAttemptClock();
        this.modalRestoreInputEnabled = this.inputEnabled;
        this.modalOpen = true;
        this.inputEnabled = false;
        this.renderFromModel();
        const width = this.scale.gameSize.width;
        const height = this.scale.gameSize.height;
        const cx = width / 2;
        const cy = height / 2;
        const target = logicalTouchTarget(this);
        const overlay = this.add.graphics().setDepth(1000);
        overlay.fillStyle(0x24364c, 0.35);
        overlay.fillRect(0, 0, width, height);
        this.modalObjects.push(overlay);

        const titleWidth = Math.max(240, Math.min(540, width - 32)) - 48;
        const titleText = this.add.text(cx, 0, title, {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: cssFontSize(this, 20),
            fontStyle: 'bold',
            color: SHELL_COLORS.text,
            align: 'center',
            wordWrap: { width: titleWidth },
        }).setOrigin(0.5).setDepth(1002);
        titleText.setData?.('fullText', String(title));
        const titleCapacity = modalTitleCapacity({
            viewportHeight: height,
            target,
            hasPrimary: Boolean(primary),
            maxHeight: 640,
        });
        fitTextToHeight(this, titleText, titleCapacity, { maxCss: 20, minCss: 14 });
        this.modalObjects.push(titleText);

        const bodyRegion = new ScrollableTextRegion(this, {
            x: 0,
            y: 0,
            width: Math.max(240, Math.min(540, width - 32)) - 48,
            height: 80,
            text,
            style: {
                fontSize: cssFontSize(this, 16),
                color: SHELL_COLORS.muted,
                align: 'left',
                lineSpacing: 4,
            },
            depth: 1002,
            name: 'modal-body-scroll',
            onScroll: (metrics) => this.updateModalScrollDiagnostics(metrics),
        });
        const layout = planModalLayout({
            viewportWidth: width,
            viewportHeight: height,
            target,
            titleHeight: titleText.height,
            contentHeight: bodyRegion.contentHeight,
            hasPrimary: Boolean(primary),
            maxWidth: 540,
        });
        const { panel, body, buttons } = layout;
        const panelGraphics = this.add.graphics().setDepth(1001);
        panelGraphics.fillStyle(0xffffff, 1);
        panelGraphics.fillRoundedRect(panel.x, panel.y, panel.width, panel.height, 28);
        panelGraphics.lineStyle(2, SHELL_COLORS.outline, 1);
        panelGraphics.strokeRoundedRect(panel.x, panel.y, panel.width, panel.height, 28);
        this.modalObjects.push(panelGraphics);
        titleText.setPosition?.(layout.title.x, layout.title.y);
        titleText.setWordWrapWidth?.(layout.title.width, true);
        if (layout.titleClipped) titleText.setData?.('truncated', true);
        bodyRegion.setBounds(body);
        this.modalObjects.push({ destroy: () => bodyRegion.destroy() });
        this.updateModalScrollDiagnostics(bodyRegion.metrics);

        if (primary) {
            const primaryButton = buttons[0];
            this.addModalButton(primaryButton.x, primaryButton.y, primary, onPrimary, 1003, primaryButton);
        }
        const closeButton = buttons[primary ? 1 : 0];
        this.addModalButton(closeButton.x, closeButton.y, 'Закрыть', () => {
            if (!this.helpBusy) this.closeModal();
        }, 1003, closeButton);
        const blocker = this.add.zone(cx, cy, width, height).setInteractive().setDepth(999);
        blocker.on('pointerdown', (_pointer, _x, _y, event) => event?.stopPropagation?.());
        blocker.on('pointerup', (_pointer, _x, _y, event) => event?.stopPropagation?.());
        this.modalObjects.push(blocker);
    }

    updateModalScrollDiagnostics(metrics) {
        setShellDiagnostic({
            scene: 'CrosswordGameScene',
            modalBodyScroll: {
                contentHeight: Math.round(metrics.contentHeight),
                viewportHeight: Math.round(metrics.viewportHeight),
                maxOffset: Math.round(metrics.maxOffset),
                offset: Math.round(metrics.offset),
                scrollable: metrics.scrollable,
            },
        });
    }

    addModalButton(x, y, label, callback, depth, size = null) {
        const target = logicalTouchTarget(this);
        const buttonWidth = Math.max(160, size?.width ?? 280);
        const buttonHeight = Math.max(44, size?.height ?? Math.max(72, target));
        const radius = Math.min(20, buttonHeight / 2);
        const g = this.add.graphics().setDepth(depth);
        g.fillStyle(SHELL_COLORS.accent, 1);
        g.fillRoundedRect(x - buttonWidth / 2, y - buttonHeight / 2, buttonWidth, buttonHeight, radius);
        g.lineStyle(1, SHELL_COLORS.accentDark, 1);
        g.strokeRoundedRect(x - buttonWidth / 2, y - buttonHeight / 2, buttonWidth, buttonHeight, radius);
        this.modalObjects.push(g);
        const text = this.add.text(x, y, label, {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: cssFontSize(this, 16),
            fontStyle: 'bold',
            color: '#ffffff',
            align: 'center',
            wordWrap: { width: buttonWidth - 24 },
        }).setOrigin(0.5).setDepth(depth + 1);
        this.modalObjects.push(text);
        const zone = this.add.zone(x, y, buttonWidth, buttonHeight).setInteractive({ useHandCursor: true }).setDepth(depth + 2);
        zone.on('pointerup', (_pointer, _x, _y, event) => {
            event?.stopPropagation?.();
            callback?.();
        });
        this.modalObjects.push(zone);
    }

    closeModal() {
        if (!this.modalOpen) return;
        this.modalOpen = false;
        for (const object of this.modalObjects.splice(0)) object.destroy?.();
        this.inputEnabled = this.modalRestoreInputEnabled;
        if (globalThis.document?.visibilityState !== 'hidden' && !this.model?.getState().levelComplete) this.resumeAttemptClock();
        if (this.keyboard) this.renderFromModel();
    }

    drawReferenceFrame() {
        if (!SHELL_LAYOUT.game.compactTouch) return;
        const scale = this.scale.gameSize.height / GAMEPLAY_REFERENCE_METRICS.logicalHeight;
        const horizontalScale = 610 / GAMEPLAY_REFERENCE_METRICS.frameWidth;
        for (const key of ['ReferenceStatusBar', 'ReferenceFooter']) {
            if (this.textures.exists(key)) this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
        }
        const stripScale = horizontalScale * scale;
        const borderWidth = 3 * horizontalScale;
        if (this.textures.exists('ReferenceStatusBar')) {
            this.add.image(0, 0, 'ReferenceStatusBar')
                .setOrigin(0)
                .setDisplaySize(610, 45 * stripScale)
                .setDepth(5)
                .setName('reference-status-bar');
        }
        if (this.textures.exists('ReferenceFooter')) {
            const height = 60 * stripScale;
            this.add.image(0, this.scale.gameSize.height - height, 'ReferenceFooter')
                .setOrigin(0)
                .setDisplaySize(610, height)
                .setDepth(5)
                .setName('reference-footer');
        }
        const border = this.add.graphics().setDepth(6);
        border.fillStyle(0x000000, 1);
        border.fillRect(610 - borderWidth, 0, borderWidth, this.scale.gameSize.height);
        border.setName?.('reference-frame-border');
    }

    drawTopBar() {
        const { x, y, radius } = SHELL_LAYOUT.game.back;
        const compact = SHELL_LAYOUT.game.compactTouch;
        const g = this.add.graphics();
        if (!compact) {
            g.fillStyle(SHELL_COLORS.panel, 1);
            g.fillCircle(x, y, radius);
            g.lineStyle(2, SHELL_COLORS.outline, 0.75);
            g.strokeCircle(x, y, radius);
        }
        if (compact && this.textures.exists('ReferenceBackIcon')) {
            this.add.image(x, y, 'ReferenceBackIcon').setDisplaySize(30, 32.5).setTintFill(0x4a6584).setAlpha(1);
        } else if (compact && this.textures.exists('ExitGameIcon')) {
            this.add.image(x, y, 'ExitGameIcon').setDisplaySize(30, 34).setTintFill(0x4a6584).setAlpha(1);
        } else if (this.textures.exists('BackButtonIcon')) {
            this.add.image(x, y, 'BackButtonIcon').setDisplaySize(compact ? 44 : 29, compact ? 44 : 29).setAlpha(0.96);
        } else if (!compact) {
            addText(this, x, y - 3, '‹', {
                fontSize: '44px', fontStyle: 'bold', color: SHELL_COLORS.text,
            });
        } else {
            addText(this, x, y - 3, '‹', {
                fontSize: '39px', fontStyle: 'bold', color: SHELL_COLORS.text,
            });
        }
        const backZone = this.add.zone(x, y, radius * 2 + 14, radius * 2 + 14).setInteractive({ useHandCursor: true }).setName('game-back');
        backZone.on('pointerup', () => this.returnHome());

        this.gameTitleText = addText(this, SHELL_LAYOUT.game.title.x, SHELL_LAYOUT.game.title.y, 'Загрузка пазла…', {
            fontFamily: compact ? 'Crossword UI, Crossword Sans, sans-serif' : 'Crossword Sans, sans-serif',
            fontSize: compact ? cssFontSizeExact(this, 19.3) : cssFontSize(this, 18),
            fontStyle: compact ? 'bold' : 'normal',
            color: compact ? '#82a3c9' : SHELL_COLORS.text,
            wordWrap: { width: compact ? 360 : 360 }, align: 'center',
        });
        if (compact) {
            this.gameTitleText.setText(this.#puzzleDefinition?.topicTitle ?? 'Пазл');
        }
        if (compact) {
            // The reference header keeps the topic title and a plain coin
            // balance: no badge plate and no circular coin backing.
            this.gameBadgeText = addText(this, SHELL_LAYOUT.game.badge.x, SHELL_LAYOUT.game.badge.y, 'ПАЗЛ', {
                fontSize: cssFontSize(this, 12), fontStyle: 'bold', color: '#f6d98d',
            }).setVisible(false);
            const coins = Math.max(0, Math.floor(Number(this.progressRepository?.getProfile?.().coins) || 0));
            const coinX = 551.25;
            const coinY = SHELL_LAYOUT.game.title.y - 2.5;
            const coinWidth = 31.2 + Math.max(0, String(coins).length - 1) * 9;
            const coinKey = this.textures.exists('ReferenceCoin') ? 'ReferenceCoin' : 'Coin';
            if (this.textures.exists(coinKey)) {
                this.add.image(coinX, coinY, coinKey).setDisplaySize(coinWidth, 33.7).setTintFill(0x4a6584);
            }
            this.add.text(coinX, coinY, String(coins), {
                fontFamily: 'Crossword UI, Crossword Sans, sans-serif', fontSize: cssFontSize(this, 12),
                fontStyle: 'bold', color: '#ffffff',
            }).setOrigin(0.5).setName('game-coins');
        } else {
            this.gameBadgeText = addPill(this, SHELL_LAYOUT.game.badge.x, SHELL_LAYOUT.game.badge.y, 'ПАЗЛ', {
                width: 150, height: 31, fontSize: cssFontSize(this, 12), color: '#f6d98d', fill: 0x36445d,
            });
        }
    }

    selectAnswer(answerId) {
        if (!this.canAcceptInput()) return;
        this.model.selectAnswer(answerId);
        this.audioController?.play('select');
        this.scheduleAttemptSave();
        this.renderFromModel();
    }

    selectCell(answerId, letterIndex) {
        if (!this.canAcceptInput()) return;
        const result = this.model.selectCell(answerId, letterIndex);
        if (!result.errors.some(({ code }) => code === 'CELL_LOCKED' || code === 'CELL_REVEALED')) {
            this.audioController?.play('select');
            this.recordInput();
        }
        this.scheduleAttemptSave();
        this.renderFromModel();
    }

    enterLetter(letter, { physical = false } = {}) {
        if (!this.canAcceptInput() || this.modalOpen || (!physical && !this.keyboardVisible)) return;
        const normalized = String(letter).toUpperCase().replaceAll('Ё', 'Е');
        if (this.model.getFiftyFiftyDisabledLetters(this.model.getState().selectedAnswerId).includes(normalized)) return;
        const inputResult = this.model.inputLetter(letter);
        if (inputResult.errors?.some(({ code }) => code === 'WRONG_LETTER')) this.audioController?.play('error');
        else if (inputResult.completedAnswers?.length) this.audioController?.play('success');
        else this.audioController?.play('select');
        this.recordInput();
        this.scheduleAttemptSave();
        this.renderFromModel();
    }

    backspace({ physical = false } = {}) {
        if (!this.canAcceptInput() || (!physical && !this.keyboardVisible)) return;
        this.model.backspace();
        this.recordInput();
        this.scheduleAttemptSave();
        this.renderFromModel();
    }

    selectNextAnswer({ physical = false } = {}) {
        if (!this.canAcceptInput() || (!physical && !this.keyboardVisible)) return;
        const state = this.model.getState();
        const completed = new Set(state.completedAnswers);
        const currentIndex = this.#puzzleDefinition.answers.findIndex(({ id }) => id === state.selectedAnswerId);
        for (let step = 1; step <= this.#puzzleDefinition.answers.length; step += 1) {
            const index = (currentIndex + step + this.#puzzleDefinition.answers.length) % this.#puzzleDefinition.answers.length;
            const candidate = this.#puzzleDefinition.answers[index];
            if (!completed.has(candidate.id)) {
                this.model.selectAnswer(candidate.id);
                this.recordInput();
                this.scheduleAttemptSave();
                this.renderFromModel();
                return;
            }
        }
    }

    toggleKeyboard(visible = !this.keyboardVisible) {
        this.keyboardVisible = Boolean(visible);
        this.renderFromModel();
    }

    attachPhysicalKeyboard() {
        const keyboard = this.input?.keyboard;
        if (!keyboard) return;
        this.physicalKeyboard = keyboard;
        this.physicalKeyHandler = (event) => this.handlePhysicalKey(event);
        keyboard.on('keydown', this.physicalKeyHandler);
    }

    handlePhysicalKey(event) {
        if (!this.canAcceptInput()) return;
        const mapped = mapPhysicalKey(event);
        if (!mapped) return;
        const keyEvent = event?.originalEvent ?? event;
        if (mapped.preventDefault) keyEvent?.preventDefault?.();
        if (mapped.type === 'letter') this.enterLetter(mapped.value, { physical: true });
        else if (mapped.type === 'backspace') this.backspace({ physical: true });
        else if (mapped.type === 'enter') this.selectNextAnswer({ physical: true });
        else if (mapped.type === 'escape') this.toggleKeyboard();
    }

    recordInput() {
        this.uiInputCount += 1;
    }

    canAcceptInput() {
        if (!this.inputEnabled || this.modalOpen || this.transitionStarted || !this.model) return false;
        const state = this.model.getState();
        return !state.levelComplete;
    }

    handleShutdown() {
        this.pauseAttemptClock();
        this.trackPuzzleAbandon();
        this.flushAttemptSave();
        globalThis.window?.removeEventListener?.('pagehide', this.pageHideHandler);
        globalThis.document?.removeEventListener?.('visibilitychange', this.visibilityHandler);
        this.progressRepository?.dispose();
        this.physicalKeyboard?.off('keydown', this.physicalKeyHandler);
        this.physicalKeyboard = null;
        this.physicalKeyHandler = null;
        this.quoteView?.destroy();
        this.answerRowsView?.destroy();
        this.cluePanel?.destroy();
        this.keyboard?.destroy();
        this.modeTutorialCard?.destroy();
        this.modeTutorialCard = null;
        this.statusText?.destroy();
    }

    returnHome() {
        if (this.transitionStarted || this.modalOpen) return;
        this.transitionStarted = true;
        this.inputEnabled = false;
        this.pauseAttemptClock();
        this.trackPuzzleAbandon();
        this.attemptDirty = !this.model?.getState().levelComplete;
        this.flushAttemptSave();
        startCrosswordScene(this, 'CrosswordHomeScene');
    }

    analyticsPuzzleId() {
        return this.isDailyRun ? this.campaignPuzzleId : this.#puzzleDefinition?.id;
    }

    analyticsTopicId() {
        return safeAnalyticsToken(this.#puzzleDefinition?.topicId, 'unknown', 64);
    }

    analyticsModeName() {
        return analyticsMode(this.#puzzleDefinition?.mode);
    }

    analyticsScope() {
        if (this.analyticsAttemptScope) return this.analyticsAttemptScope;
        return this.isDailyRun
            ? `daily:${safeAnalyticsToken(this.dailyDateKey, 'unknown', 32)}`
            : `campaign:${safeAnalyticsToken(this.analyticsPuzzleId(), 'unknown', 64)}`;
    }

    trackPuzzleStart() {
        try {
            if (this.isDevFixture || !this.#puzzleDefinition) return;
            const attempt = beginCrosswordAttempt({
                tracker: platformManager,
                puzzleId: this.analyticsPuzzleId(),
                topicId: this.analyticsTopicId(),
                mode: this.analyticsModeName(),
                daily: this.isDailyRun === true,
                dailyDateKey: this.dailyDateKey,
                resumed: this.analyticsResumed === true,
                attemptScope: this.analyticsScope(),
            });
            this.analyticsAttemptKey = attempt.attemptKey;
            this.analyticsAttemptScope = attempt.attemptScope;
            this.analyticsAttemptTerminal = false;
        } catch {
            // Analytics must never block initialization.
        }
    }

    trackPuzzleComplete(completionResult, completion) {
        try {
            if (this.isDevFixture || this.analyticsCompleted || this.analyticsAttemptTerminal) return;
            if (!this.analyticsAttemptKey) this.trackPuzzleStart();
            if (!this.analyticsAttemptKey) return;
            const state = this.model?.getState();
            finishCrosswordAttempt({
                tracker: platformManager,
                attemptKey: this.analyticsAttemptKey,
                attemptScope: this.analyticsScope(),
                outcome: 'complete',
                params: {
                    puzzle_id: safeAnalyticsToken(this.analyticsPuzzleId(), 'unknown', 64),
                    mode: this.analyticsModeName(),
                    daily: this.isDailyRun === true,
                    duration_sec: durationSeconds(completion?.timeMs),
                    mistakes: boundedCounter(state?.mistakes),
                    hints_used: boundedCounter(state?.hintsUsed),
                    reviews_used: boundedCounter(state?.reviewsUsed),
                    reward: boundedCounter(completionResult?.reward, 1000000),
                },
            });
            // Completion transaction уже успешна: даже ошибка sanitizer/transport
            // не должна превращать последующий выход в puzzle_abandon.
            this.analyticsCompleted = true;
            this.analyticsAttemptTerminal = true;
        } catch {
            // Analytics must never block completion/reward.
        }
    }

    trackPuzzleAbandon() {
        try {
            if (this.isDevFixture || this.analyticsCompleted || this.analyticsAttemptTerminal) return;
            if (!this.analyticsAttemptKey || !this.model) return;
            const state = this.model.getState();
            const total = this.#puzzleDefinition?.answers?.length ?? 0;
            finishCrosswordAttempt({
                tracker: platformManager,
                attemptKey: this.analyticsAttemptKey,
                attemptScope: this.analyticsScope(),
                outcome: 'abandon',
                params: {
                    puzzle_id: safeAnalyticsToken(this.analyticsPuzzleId(), 'unknown', 64),
                    mode: this.analyticsModeName(),
                    daily: this.isDailyRun === true,
                    progress_bucket: progressBucket(state.completedAnswers?.length ?? 0, total),
                    duration_sec: durationSeconds(this.getActiveTimeMs()),
                },
            });
            this.analyticsAttemptTerminal = true;
        } catch {
            // Leaving gameplay remains non-blocking.
        }
    }

    trackHelpAnalytics(action, helpResult) {
        try {
            if (this.isDevFixture || this.analyticsCompleted || this.analyticsAttemptTerminal) return;
            if (!this.analyticsAttemptKey) this.trackPuzzleStart();
            if (!this.analyticsAttemptKey || !helpResult?.ok) return;
            const params = {
                puzzle_id: safeAnalyticsToken(this.analyticsPuzzleId(), 'unknown', 64),
                mode: this.analyticsModeName(),
            };
            let name;
            if (action === 'hint') {
                name = 'hint_use';
                params.remaining_bucket = countBucket(helpResult.counters?.hints);
            } else if (action === 'review') {
                name = 'review_use';
                const wrongCount = helpResult.result?.errors?.filter(({ code }) => code === 'WRONG_LETTER').length ?? 0;
                params.wrong_count_bucket = countBucket(wrongCount);
            } else if (action === 'fiftyFifty') {
                name = 'fifty_fifty_use';
            } else {
                return;
            }
            const key = nextCrosswordAttemptOperation(this.analyticsAttemptKey, 'help');
            platformManager.trackEventOnce(name, params, key);
        } catch {
            // Analytics must never block help/inventory transactions.
        }
    }

    trackGameError({ code, area = 'gameplay', recoverable = true, fingerprint = 'default' } = {}) {
        try {
            trackControlledError({
                tracker: platformManager,
                attemptKey: this.analyticsAttemptKey ?? `game:${safeAnalyticsToken(this.analyticsPuzzleId(), 'unknown', 48)}`,
                code,
                area,
                recoverable,
                platform: platformManager.platform,
                fingerprint,
            });
        } catch {
            // Controlled error reporting is best-effort.
        }
    }

    trackGameRecovered({ code, area = 'gameplay', action = 'unknown', fingerprint = 'default' } = {}) {
        try {
            trackGameRecovered({
                tracker: platformManager,
                attemptKey: this.analyticsAttemptKey ?? `game:${safeAnalyticsToken(this.analyticsPuzzleId(), 'unknown', 48)}`,
                code,
                area,
                action,
                fingerprint,
            });
        } catch {
            // Recovery reporting is best-effort.
        }
    }
}

function formatRussianMistakeCount(count) {
    const lastTwo = count % 100;
    if (lastTwo >= 11 && lastTwo <= 14) return `${count} ошибок`;
    const last = count % 10;
    if (last === 1) return `${count} ошибка`;
    if (last >= 2 && last <= 4) return `${count} ошибки`;
    return `${count} ошибок`;
}

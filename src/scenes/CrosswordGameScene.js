import Phaser from 'phaser';
import { getPuzzleById } from '../data/crossword-content.js';
import { QuotePuzzleModel } from '../game/QuotePuzzleModel.js';
import { SHELL_LAYOUT, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { mapPhysicalKey } from '../game/crosswordUiViewModels.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { addPill, addText, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';
import { QuoteView } from '../components/crossword/QuoteView.js';
import { AnswerRowsView } from '../components/crossword/AnswerRowsView.js';
import { CluePanel } from '../components/crossword/CluePanel.js';
import { CyrillicKeyboard } from '../components/crossword/CyrillicKeyboard.js';

export class CrosswordGameScene extends Phaser.Scene {
    #puzzleDefinition;

    constructor() {
        super({ key: 'CrosswordGameScene' });
        this.transitionStarted = false;
    }

    create() {
        this.transitionStarted = false;
        this.inputEnabled = true;
        this.keyboardVisible = true;
        this.uiInputCount = 0;
        configureCrosswordCamera(this);
        drawShellBackground(this);
        this.drawTopBar();

        this.#puzzleDefinition = getPuzzleById('tutorial_ru');
        if (!this.#puzzleDefinition) {
            throw new Error('The embedded tutorial_ru puzzle is unavailable.');
        }
        this.model = new QuotePuzzleModel(this.#puzzleDefinition);
        this.model.selectAnswer(this.#puzzleDefinition.answers[0].id);
        this.createViews();
        this.renderFromModel();
        this.attachPhysicalKeyboard();
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
        setShellDiagnostic({ scene: 'CrosswordGameScene', gameInputCount: 0, keyboardVisible: true });
    }

    createViews() {
        this.quoteView = new QuoteView(this);
        this.answerRowsView = new AnswerRowsView(this, {
            onSelectAnswer: (answerId) => this.selectAnswer(answerId),
            onSelectCell: (answerId, letterIndex) => this.selectCell(answerId, letterIndex),
        });
        this.cluePanel = new CluePanel(this, { onChange: () => this.renderFromModel() });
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
        this.cluePanel?.render(selectedAnswer);
        this.keyboard?.render(state, {
            visible: this.keyboardVisible,
            enabled: this.inputEnabled && !state.levelComplete,
        });
        this.statusText?.destroy();
        const wrongCount = Object.values(state.entries).flat().filter(({ wrong }) => wrong).length;
        const status = state.levelComplete
            ? 'Цитата открыта — пазл пройден'
            : (wrongCount ? 'Исправьте отмеченные буквы' : 'Выберите ответ и откройте цитату');
        this.statusText = addText(this, SHELL_LAYOUT.game.actions.x, SHELL_LAYOUT.game.actions.y, status, {
            fontSize: '13px',
            color: state.levelComplete ? '#9dd3bf' : (wrongCount ? '#f19b9b' : SHELL_COLORS.subtle),
        });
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

    selectAnswer(answerId) {
        if (!this.canAcceptInput()) return;
        this.model.selectAnswer(answerId);
        this.renderFromModel();
    }

    selectCell(answerId, letterIndex) {
        if (!this.canAcceptInput()) return;
        const result = this.model.selectCell(answerId, letterIndex);
        if (!result.errors.some(({ code }) => code === 'CELL_LOCKED' || code === 'CELL_REVEALED')) {
            this.recordInput();
        }
        this.renderFromModel();
    }

    enterLetter(letter, { physical = false } = {}) {
        if (!this.canAcceptInput() || (!physical && !this.keyboardVisible)) return;
        this.model.inputLetter(letter);
        this.recordInput();
        this.renderFromModel();
    }

    backspace({ physical = false } = {}) {
        if (!this.canAcceptInput() || (!physical && !this.keyboardVisible)) return;
        this.model.backspace();
        this.recordInput();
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
        if (!this.inputEnabled || this.transitionStarted || !this.model) return false;
        const state = this.model.getState();
        return !state.levelComplete;
    }

    handleShutdown() {
        this.physicalKeyboard?.off('keydown', this.physicalKeyHandler);
        this.physicalKeyboard = null;
        this.physicalKeyHandler = null;
        this.quoteView?.destroy();
        this.answerRowsView?.destroy();
        this.cluePanel?.destroy();
        this.keyboard?.destroy();
        this.statusText?.destroy();
    }

    returnHome() {
        if (this.transitionStarted) return;
        this.transitionStarted = true;
        this.inputEnabled = false;
        this.scene.start('CrosswordHomeScene');
    }
}

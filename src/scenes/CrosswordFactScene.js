import Phaser from 'phaser';
import { SHELL_COLORS } from '../game/crosswordShellLayout.js';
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
        configureCrosswordCamera(this);
        drawShellBackground(this);
        this.repository = new CrosswordProgressRepository();
        enterCrosswordScene(this);
        const puzzle = getPuzzleById(this.routeData?.puzzleId);
        const result = this.routeData?.completionResult;
        const profile = this.repository.getProfile();
        if (!puzzle || !profile.completed[puzzle.id]?.rewardClaimed || !result?.ok) {
            this.repository.dispose();
            startCrosswordScene(this, 'CrosswordHomeScene');
            return;
        }
        this.puzzle = puzzle;
        const progression = createProgressionModel(profile);
        this.nextPuzzle = progression.getNextPuzzle(puzzle.id);
        addText(this, 305, 88, 'ПАЗЛ РЕШЁН!', { fontSize: '14px', fontStyle: 'bold', letterSpacing: 2, color: '#f6c65b' });
        addText(this, 305, 142, puzzle.title, { fontSize: '27px', fontStyle: 'bold', color: SHELL_COLORS.text, wordWrap: { width: 520 } });
        addText(this, 305, 190, puzzle.topicTitle, { fontSize: '16px', color: SHELL_COLORS.muted });
        drawPanel(this, 305, 260, 280, 66, { fill: 0x283651, radius: 19, strokeAlpha: 0.7 });
        addText(this, 305, 260, `+${result.reward ?? 0} монет`, { fontSize: '20px', fontStyle: 'bold', color: '#f6c65b' });

        drawPanel(this, 305, 464, 530, 310, { fill: 0x1b2740, radius: 24, strokeAlpha: 0.7 });
        addText(this, 305, 337, puzzle.fact?.title ?? puzzle.title, { fontSize: '21px', fontStyle: 'bold', color: '#f6d98d', wordWrap: { width: 480 } });
        addText(this, 305, 442, puzzle.fact?.text ?? '', { fontSize: '19px', color: SHELL_COLORS.text, align: 'center', lineSpacing: 7, wordWrap: { width: 470 } });
        addText(this, 305, 668, puzzle.completionText ?? '', { fontSize: '17px', color: SHELL_COLORS.muted, align: 'center', lineSpacing: 4, wordWrap: { width: 475 } });

        drawPanel(this, 305, 1000, 530, 450, { fill: 0x19243a, radius: 22, strokeAlpha: 0.55 });
        addText(this, 305, 750, 'СЛОВА И ПОДСКАЗКИ', { fontSize: '12px', fontStyle: 'bold', letterSpacing: 1.2, color: SHELL_COLORS.subtle });
        const clues = puzzle.answers.map((answer, index) => `${index + 1}. ${answer.clue} — ${answer.answer}`).join('\n');
        addText(this, 305, 1000, clues, { fontSize: '14px', color: '#d7deeb', align: 'left', lineSpacing: 4, wordWrap: { width: 480 } }, 0.5, 0.5);

        const label = !this.nextPuzzle ? 'К списку пазлов'
            : (this.nextPuzzle.topicId === puzzle.topicId ? 'Далее' : 'Следующая тема');
        drawButton(this, {
            x: 305, y: 1290, width: 520, height: 78, label,
            onPress: () => this.continueProgression(),
        });
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.repository?.dispose());
        setShellDiagnostic({ scene: 'CrosswordFactScene', puzzleId: puzzle.id, nextPuzzleId: this.nextPuzzle?.id ?? null });
    }

    continueProgression() {
        if (this.transitionStarted) return;
        this.transitionStarted = true;
        if (this.nextPuzzle) {
            startCrosswordScene(this, 'CrosswordGameScene', { puzzleId: this.nextPuzzle.id });
        } else startCrosswordScene(this, 'CrosswordHomeScene');
    }
}

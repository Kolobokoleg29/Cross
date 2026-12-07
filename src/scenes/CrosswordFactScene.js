import Phaser from 'phaser';
import { CROSSWORD_CANVAS, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { addText, drawShellBackground } from './crosswordShellHelpers.js';
import { setShellDiagnostic } from '../game/crosswordRuntime.js';

// Registered for the new scene graph; deliberately not entered until T-204/T-208.
export class CrosswordFactScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordFactScene' });
    }

    create() {
        configureCrosswordCamera(this);
        drawShellBackground(this);
        addText(this, CROSSWORD_CANVAS.width / 2, 610, 'WORD CROSS', {
            fontSize: '22px', fontStyle: 'bold', letterSpacing: 4, color: SHELL_COLORS.accent,
        });
        addText(this, CROSSWORD_CANVAS.width / 2, 674, 'Факты появятся после пазла', {
            fontSize: '19px', color: SHELL_COLORS.muted,
        });
        setShellDiagnostic({ scene: 'CrosswordFactScene' });
    }
}

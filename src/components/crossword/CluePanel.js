import { SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildClueViewModel } from '../../game/crosswordUiViewModels.js';

export class CluePanel {
    constructor(scene, { onChange = () => {} } = {}) { this.scene = scene; this.onChange = onChange; this.expanded = false; this.objects = []; this.warnedModes = new Set(); }

    render(answer) {
        this.clear(); const view = buildClueViewModel(answer, this.expanded);
        if (view.usedFallback && import.meta.env.DEV && !this.warnedModes.has(answer?.type ?? answer?.mode)) {
            this.warnedModes.add(answer?.type ?? answer?.mode);
            console.warn(`[Word Cross] Unsupported clue mode "${String(answer?.type ?? answer?.mode)}"; using Вопрос fallback.`);
        }
        const { x, y, width, height } = SHELL_LAYOUT.game.clue;
        const panel = this.scene.add.graphics(); panel.fillStyle(0xffffff, 1); panel.fillRoundedRect(x - width / 2, y - height / 2, width, height, 17);
        panel.lineStyle(1.5, SHELL_COLORS.outline, 1); panel.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 17); this.objects.push(panel);
        this.objects.push(this.scene.add.text(x - width / 2 + 18, y - height / 2 + 18, view.label.replace(':', ''), {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: '16px', fontStyle: 'bold', color: '#3978b5',
        }).setOrigin(0, 0.5));
        if (view.composeText) this.objects.push(this.scene.add.text(x + width / 2 - 18, y - height / 2 + 18, view.composeText, {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: '11px', fontStyle: 'bold', color: '#9a6a12',
        }).setOrigin(1, 0.5));
        const clue = this.scene.add.text(x - width / 2 + 18, y - height / 2 + 37, view.clue, {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: '20px', color: SHELL_COLORS.text,
            wordWrap: { width: width - 38 }, lineSpacing: 2,
        }).setOrigin(0, 0);
        clue.setMaxLines(view.maxLines); this.objects.push(clue);
        if (view.canExpand) {
            const affordance = this.scene.add.text(x + width / 2 - 18, y + height / 2 - 12, this.expanded ? 'Свернуть' : 'Читать дальше', {
                fontFamily: 'Crossword Sans, sans-serif', fontSize: '11px', fontStyle: 'bold', color: '#3978b5',
            }).setOrigin(1, 0.5); this.objects.push(affordance);
            const toggle = this.scene.add.zone(x, y, width, Math.max(height, 48)).setInteractive({ useHandCursor: true });
            toggle.on('pointerup', () => { this.expanded = !this.expanded; this.onChange(); }); this.objects.push(toggle);
        }
    }
    clear() { for (const object of this.objects.splice(0)) object.destroy?.(); }
    destroy() { this.clear(); }
}

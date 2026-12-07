import { SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildClueViewModel } from '../../game/crosswordUiViewModels.js';

export class CluePanel {
    constructor(scene, { onChange = () => {} } = {}) {
        this.scene = scene;
        this.onChange = onChange;
        this.expanded = false;
        this.objects = [];
        this.warnedModes = new Set();
    }

    render(answer) {
        this.clear();
        const view = buildClueViewModel(answer, this.expanded);
        if (view.usedFallback && import.meta.env.DEV && !this.warnedModes.has(answer?.type ?? answer?.mode)) {
            this.warnedModes.add(answer?.type ?? answer?.mode);
            console.warn(`[Word Cross] Unsupported clue mode "${String(answer?.type ?? answer?.mode)}"; using Вопрос fallback.`);
        }
        const zone = SHELL_LAYOUT.game.clue;
        const x = zone.x;
        const y = zone.y;
        const width = zone.width;
        const height = zone.height;
        const panel = this.scene.add.graphics();
        panel.fillStyle(0x18233a, 0.98);
        panel.fillRoundedRect(x - width / 2, y - height / 2, width, height, 22);
        panel.lineStyle(2, 0x3a4965, 0.5);
        panel.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 22);
        this.objects.push(panel);

        const header = this.scene.add.text(x - width / 2 + 22, y - 43, view.label, {
            fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#93a3bc',
        }).setOrigin(0, 0.5);
        this.objects.push(header);

        if (view.composeText) {
            const groups = this.scene.add.text(x + width / 2 - 22, y - 43, view.composeText, {
                fontFamily: 'Arial, sans-serif', fontSize: '12px', fontStyle: 'bold', color: '#f6d98d',
            }).setOrigin(1, 0.5);
            this.objects.push(groups);
        }

        const clue = this.scene.add.text(x - width / 2 + 22, y - 13, view.clue, {
            fontFamily: 'Arial, sans-serif', fontSize: '17px', color: SHELL_COLORS.text,
            wordWrap: { width: width - 46 },
        }).setOrigin(0, 0);
        clue.setMaxLines(view.maxLines);
        this.objects.push(clue);

        if (view.canExpand) {
            const affordance = this.scene.add.text(x + width / 2 - 22, y + height / 2 - 16, this.expanded ? 'Свернуть −' : 'Читать дальше +', {
                fontFamily: 'Arial, sans-serif', fontSize: '11px', fontStyle: 'bold', color: '#f6c65b',
            }).setOrigin(1, 0.5);
            this.objects.push(affordance);
            const toggle = this.scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
            toggle.on('pointerup', () => {
                this.expanded = !this.expanded;
                this.onChange();
            });
            this.objects.push(toggle);
        }
    }

    clear() {
        for (const object of this.objects.splice(0)) object.destroy?.();
    }

    destroy() {
        this.clear();
    }
}

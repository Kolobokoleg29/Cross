import { SHELL_COLORS } from '../../game/crosswordShellLayout.js';

const CANVAS = Object.freeze({ width: 610, height: 1356 });

/** Modal-like first-use mode card; the top-left Back target remains uncovered. */
export class ModeTutorialCard {
    constructor(scene, viewModel, onClose) {
        this.scene = scene;
        this.viewModel = viewModel;
        this.onClose = onClose;
        this.objects = [];
        this.render();
    }

    render() {
        const scene = this.scene;
        const dim = scene.add.graphics();
        dim.fillStyle(0x090f1d, 0.72);
        dim.fillRect(0, 0, CANVAS.width, CANVAS.height);
        this.objects.push(dim);

        // Block game controls below the always-available Back button.
        const blocker = scene.add.zone(305, 747, CANVAS.width, 1214).setInteractive();
        this.objects.push(blocker);

        const cx = 305, cy = 735, width = 530, height = 430;
        const panel = scene.add.graphics();
        panel.fillStyle(SHELL_COLORS.panel, 1);
        panel.fillRoundedRect(cx - width / 2, cy - height / 2, width, height, 26);
        panel.lineStyle(2, SHELL_COLORS.outline, 1);
        panel.strokeRoundedRect(cx - width / 2, cy - height / 2, width, height, 26);
        this.objects.push(panel);

        const title = scene.add.text(cx, cy - 151, this.viewModel.title, {
            fontFamily: 'Arial, sans-serif', fontSize: '23px', fontStyle: 'bold',
            color: SHELL_COLORS.text, align: 'center', wordWrap: { width: width - 52 },
        }).setOrigin(0.5);
        title.setMaxLines(2);
        this.objects.push(title);

        const tipY = this.viewModel.tips.length > 1 ? cy - 73 : cy - 45;
        this.viewModel.tips.forEach((tip, index) => {
            const text = scene.add.text(cx - width / 2 + 28, tipY + index * 91, tip, {
                fontFamily: 'Arial, sans-serif', fontSize: '16px', color: SHELL_COLORS.muted,
                wordWrap: { width: width - 56 }, lineSpacing: 4,
            }).setOrigin(0, 0);
            text.setMaxLines(4);
            this.objects.push(text);
        });

        const buttonY = cy + 150;
        const button = scene.add.graphics();
        button.fillStyle(0xf6c65b, 1);
        button.fillRoundedRect(cx - 105, buttonY - 25, 210, 50, 18);
        button.lineStyle(1, 0xffe19a, 1);
        button.strokeRoundedRect(cx - 105, buttonY - 25, 210, 50, 18);
        this.objects.push(button);
        const label = scene.add.text(cx, buttonY, 'Понятно', {
            fontFamily: 'Arial, sans-serif', fontSize: '17px', fontStyle: 'bold', color: SHELL_COLORS.ink,
        }).setOrigin(0.5);
        this.objects.push(label);
        const close = scene.add.zone(cx, buttonY, 230, 62).setInteractive({ useHandCursor: true });
        close.on('pointerup', () => this.onClose?.());
        this.objects.push(close);
    }

    destroy() {
        for (const object of this.objects.splice(0)) object.destroy?.();
    }
}

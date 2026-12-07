import { logicalTouchTarget, SHELL_COLORS } from '../../game/crosswordShellLayout.js';

export class ModeTutorialCard {
    constructor(scene, viewModel, onClose) { this.scene = scene; this.viewModel = viewModel; this.onClose = onClose; this.objects = []; this.render(); }
    render() {
        const scene = this.scene; const height = scene.scale?.gameSize?.height ?? 1356;
        const dim = scene.add.graphics(); dim.fillStyle(0x25364a, 0.28); dim.fillRect(0, 0, 610, height); this.objects.push(dim);
        const blocker = scene.add.zone(305, height * 0.57, 610, height * 0.86).setInteractive(); this.objects.push(blocker);
        const cx = 305, cy = height * 0.52, width = 530, cardHeight = Math.min(450, height * 0.52);
        const panel = scene.add.graphics(); panel.fillStyle(0xffffff, 1); panel.fillRoundedRect(cx - width / 2, cy - cardHeight / 2, width, cardHeight, 26);
        panel.lineStyle(2, SHELL_COLORS.outline, 1); panel.strokeRoundedRect(cx - width / 2, cy - cardHeight / 2, width, cardHeight, 26); this.objects.push(panel);
        const title = scene.add.text(cx, cy - cardHeight / 2 + 45, this.viewModel.title, {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: '27px', fontStyle: 'bold', color: SHELL_COLORS.text,
            align: 'center', wordWrap: { width: width - 52 },
        }).setOrigin(0.5); title.setMaxLines(2); this.objects.push(title);
        const tipsTop = cy - cardHeight / 2 + 112;
        this.viewModel.tips.forEach((tip, index) => {
            const text = scene.add.text(cx - width / 2 + 28, tipsTop + index * 72, tip, {
                fontFamily: 'Crossword Sans, sans-serif', fontSize: '21px', color: SHELL_COLORS.muted,
                wordWrap: { width: width - 56 }, lineSpacing: 4,
            }).setOrigin(0, 0); text.setMaxLines(4); this.objects.push(text);
        });
        const target = logicalTouchTarget(scene);
        const buttonHeight = Math.max(60, target);
        const buttonY = cy + cardHeight / 2 - buttonHeight / 2 - 12;
        const button = scene.add.graphics(); button.fillStyle(SHELL_COLORS.accent, 1); button.fillRoundedRect(cx - 112, buttonY - buttonHeight / 2, 224, buttonHeight, buttonHeight / 2); this.objects.push(button);
        this.objects.push(scene.add.text(cx, buttonY, 'Понятно', { fontFamily: 'Crossword Sans, sans-serif', fontSize: '17px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5));
        const close = scene.add.zone(cx, buttonY, 240, buttonHeight).setInteractive({ useHandCursor: true });
        close.setName?.('mode-tutorial-close'); close.on('pointerup', () => this.onClose?.()); this.objects.push(close);
    }
    destroy() { for (const object of this.objects.splice(0)) object.destroy?.(); }
}

import { cssFontSize, logicalTouchTarget, SHELL_COLORS } from '../../game/crosswordShellLayout.js';
import { modalTitleCapacity, planModalLayout } from '../../game/crosswordModalLayout.js';
import { fitTextToHeight } from '../../scenes/crosswordShellHelpers.js';
import { ScrollableTextRegion } from './ScrollableTextRegion.js';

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
        const width = scene.scale?.gameSize?.width ?? 610;
        const height = scene.scale?.gameSize?.height ?? 1356;
        const cx = width / 2;
        const cy = height / 2;
        const target = logicalTouchTarget(scene);
        const dim = scene.add.graphics();
        dim.fillStyle(0x25364a, 0.28);
        dim.fillRect(0, 0, width, height);
        this.objects.push(dim);
        const blocker = scene.add.zone(cx, cy, width, height).setInteractive();
        blocker.setName?.('mode-tutorial-blocker');
        this.objects.push(blocker);

        const panelWidth = Math.max(240, Math.min(550, width - 40));
        const title = scene.add.text(cx, 0, this.viewModel.title, {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: cssFontSize(scene, 20),
            fontStyle: 'bold',
            color: SHELL_COLORS.text,
            align: 'center',
            wordWrap: { width: panelWidth - 56 },
        }).setOrigin(0.5).setDepth(2);
        title.setName?.('mode-tutorial-title');
        title.setData?.('fullText', String(this.viewModel.title));
        fitTextToHeight(scene, title, modalTitleCapacity({
            viewportHeight: height,
            target,
            hasPrimary: false,
            maxHeight: 600,
        }), { maxCss: 20, minCss: 14 });
        this.objects.push(title);

        const tips = Array.isArray(this.viewModel.tips) ? this.viewModel.tips : [];
        const bodyRegion = new ScrollableTextRegion(scene, {
            x: 0,
            y: 0,
            width: panelWidth - 48,
            height: 80,
            text: tips.join('\n\n'),
            style: {
                fontSize: cssFontSize(scene, 16),
                color: SHELL_COLORS.muted,
                lineSpacing: 4,
            },
            depth: 2,
            name: 'mode-tutorial-scroll',
        });
        this.bodyRegion = bodyRegion;
        const layout = planModalLayout({
            viewportWidth: width,
            viewportHeight: height,
            target,
            titleHeight: title.height,
            contentHeight: bodyRegion.contentHeight,
            hasPrimary: false,
            maxWidth: 550,
            maxHeight: 600,
        });
        const { panel, buttons } = layout;
        const panelGraphics = scene.add.graphics().setDepth(1);
        panelGraphics.fillStyle(0xffffff, 1);
        panelGraphics.fillRoundedRect(panel.x, panel.y, panel.width, panel.height, 26);
        panelGraphics.lineStyle(2, SHELL_COLORS.outline, 1);
        panelGraphics.strokeRoundedRect(panel.x, panel.y, panel.width, panel.height, 26);
        this.objects.push(panelGraphics);
        title.setPosition?.(layout.title.x, layout.title.y);
        title.setWordWrapWidth?.(layout.title.width, true);
        if (layout.titleClipped) title.setData?.('truncated', true);
        bodyRegion.setBounds(layout.body);
        this.objects.push({ destroy: () => bodyRegion.destroy() });

        const buttonHeight = Math.max(60, buttons[0].height);
        const buttonY = buttons[0].y;
        const button = scene.add.graphics().setDepth(2);
        button.fillStyle(SHELL_COLORS.accent, 1);
        button.fillRoundedRect(cx - 112, buttonY - buttonHeight / 2, 224, buttonHeight, buttonHeight / 2);
        this.objects.push(button);
        const buttonLabel = scene.add.text(cx, buttonY, 'Понятно', {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: cssFontSize(scene, 16),
            fontStyle: 'bold',
            color: '#ffffff',
        }).setOrigin(0.5).setDepth(3);
        this.objects.push(buttonLabel);
        const close = scene.add.zone(cx, buttonY, 240, buttonHeight).setInteractive({ useHandCursor: true }).setDepth(6);
        close.setName?.('mode-tutorial-close');
        close.on('pointerup', () => this.onClose?.());
        this.objects.push(close);
    }

    destroy() {
        for (const object of this.objects.splice(0)) object.destroy?.();
    }
}
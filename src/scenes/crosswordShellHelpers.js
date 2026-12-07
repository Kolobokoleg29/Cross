import { SHELL_COLORS } from '../game/crosswordShellLayout.js';

export function drawShellBackground(scene) {
    scene.cameras.main.setBackgroundColor(SHELL_COLORS.backgroundDeep);
    const graphics = scene.add.graphics();
    graphics.fillGradientStyle(0x18233a, 0x18233a, 0x10182a, 0x10182a, 1);
    graphics.fillRect(0, 0, 610, 1356);
    graphics.fillStyle(0x23304a, 0.2);
    graphics.fillCircle(535, 235, 210);
    graphics.fillStyle(0x26344f, 0.13);
    graphics.fillCircle(60, 1010, 270);
    graphics.setDepth(-10);
    return graphics;
}

export function addText(scene, x, y, text, style = {}, originX = 0.5, originY = 0.5) {
    return scene.add.text(x, y, text, {
        fontFamily: 'Arial, sans-serif',
        color: SHELL_COLORS.text,
        fontSize: '24px',
        ...style,
    }).setOrigin(originX, originY);
}

export function drawPanel(scene, x, y, width, height, options = {}) {
    const graphics = scene.add.graphics();
    graphics.fillStyle(options.fill ?? SHELL_COLORS.panel, options.alpha ?? 1);
    graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, options.radius ?? 28);
    if (options.stroke !== false) {
        graphics.lineStyle(options.lineWidth ?? 2, options.strokeColor ?? SHELL_COLORS.outline, options.strokeAlpha ?? 0.65);
        graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, options.radius ?? 28);
    }
    return graphics;
}

export function drawButton(scene, { x, y, width, height, label, secondary = false, onPress }) {
    const graphics = scene.add.graphics();
    const fill = secondary ? SHELL_COLORS.panelSoft : SHELL_COLORS.accent;
    const textColor = secondary ? SHELL_COLORS.text : SHELL_COLORS.ink;
    const radius = Math.min(28, height / 2);
    const paint = (hovered = false, pressed = false) => {
        graphics.clear();
        graphics.fillStyle(secondary ? SHELL_COLORS.panel : SHELL_COLORS.accentDark, 0.28);
        graphics.fillRoundedRect(x - width / 2, y - height / 2 + 7, width, height, radius);
        graphics.fillStyle(hovered ? (secondary ? 0x2a3854 : 0xffd578) : fill, 1);
        graphics.fillRoundedRect(x - width / 2, y - height / 2 + (pressed ? 5 : 0), width, height, radius);
        if (secondary) {
            graphics.lineStyle(2, SHELL_COLORS.outline, 0.9);
            graphics.strokeRoundedRect(x - width / 2, y - height / 2 + (pressed ? 5 : 0), width, height, radius);
        }
    };
    paint();
    const text = addText(scene, x, y - 1, label, {
        color: textColor,
        fontSize: secondary ? '23px' : '29px',
        fontStyle: 'bold',
    });
    const zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
    let transitioning = false;
    zone.on('pointerover', () => paint(true));
    zone.on('pointerout', () => paint());
    zone.on('pointerdown', () => paint(true, true));
    zone.on('pointerup', () => {
        paint(true);
        if (transitioning) return;
        transitioning = true;
        onPress?.();
    });
    zone.on('pointerupoutside', () => paint());
    return { graphics, text, zone };
}

export function addPill(scene, x, y, label, options = {}) {
    const width = options.width ?? Math.max(100, label.length * 13 + 34);
    const height = options.height ?? 38;
    drawPanel(scene, x, y, width, height, {
        fill: options.fill ?? 0x283651,
        radius: height / 2,
        stroke: options.stroke !== false,
        strokeColor: options.strokeColor ?? SHELL_COLORS.outline,
        strokeAlpha: 0.55,
    });
    return addText(scene, x, y, label, {
        color: options.color ?? SHELL_COLORS.muted,
        fontSize: options.fontSize ?? '14px',
        fontStyle: 'bold',
        letterSpacing: 1.4,
    });
}

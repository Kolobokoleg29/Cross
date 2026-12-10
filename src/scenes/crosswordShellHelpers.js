import { GAMEPLAY_REFERENCE_METRICS, logicalSizeForCss, logicalTouchTarget, SHELL_COLORS, SHELL_LAYOUT } from '../game/crosswordShellLayout.js';

export function drawShellBackground(scene) {
    const height = scene.scale?.gameSize?.height ?? 1356;
    const compact = SHELL_LAYOUT.game.compactTouch;
    scene.cameras.main.setBackgroundColor(compact ? SHELL_COLORS.referenceBlue : SHELL_COLORS.backgroundDeep);
    const graphics = scene.add.graphics();
    if (compact) {
        if (scene.textures?.exists?.('gameplay_background')) {
            graphics.destroy();
            // The captured plate is already authored at the reference frame's
            // native 489x1060 resolution. The logical canvas is 610 units wide,
            // so nearest-neighbour sampling keeps the subsequent 1:1 viewport
            // blit from softening every background pixel.
            scene.textures.get('gameplay_background').setFilter(Phaser.Textures.FilterMode.NEAREST);
            const background = scene.add.image(305, height / 2, 'gameplay_background')
                .setDisplaySize(610, height)
                .setDepth(-10);
            return background;
        }
        const scale = height / GAMEPLAY_REFERENCE_METRICS.logicalHeight;
        const topBand = 287 * scale;
        const keyboardTop = SHELL_LAYOUT.game.keyboard.top ?? height;
        graphics.fillStyle(0xffffff, 1);
        graphics.fillRect(0, 0, 610, topBand);
        graphics.fillStyle(SHELL_COLORS.referenceBlue, 1);
        graphics.fillRect(0, topBand, 610, Math.max(0, keyboardTop - topBand));
        graphics.fillStyle(SHELL_COLORS.referenceKeyboard, 1);
        graphics.fillRect(0, keyboardTop, 610, Math.max(0, height - keyboardTop));
    } else {
        graphics.fillGradientStyle(0xf8fafc, 0xf8fafc, 0xe8eff7, 0xe8eff7, 1);
        graphics.fillRect(0, 0, 610, height);
        graphics.fillStyle(0xdce8f6, 0.42); graphics.fillCircle(535, 190, 220);
        graphics.fillStyle(0xe0eee9, 0.48); graphics.fillCircle(55, height * 0.76, 250);
    }
    graphics.setDepth(-10); return graphics;
}

export function addText(scene, x, y, text, style = {}, originX = 0.5, originY = 0.5) {
    return scene.add.text(x, y, text, {
        fontFamily: 'Crossword Sans, sans-serif', color: SHELL_COLORS.text, fontSize: '24px', ...style,
    }).setOrigin(originX, originY);
}

/**
 * Reduce a Phaser Text object to the requested CSS-pixel range until it fits.
 * Returns false when the minimum size still overflows. The caller decides
 * whether to wrap, ellipsize, or fall back to a shorter label.
 */
export function fitTextToWidth(scene, text, maxWidth, { maxCss = 16, minCss = 12 } = {}) {
    if (!text || typeof text.width !== 'number') return true;
    const minimum = Math.min(maxCss, minCss);
    for (let css = Math.max(maxCss, minCss); css >= minimum; css -= 1) {
        text.setFontSize?.(`${logicalSizeForCss(scene, css)}px`);
        if (text.width <= maxWidth) return true;
    }
    return text.width <= maxWidth;
}

/**
 * Reduce a wrapped text block only until it fits the measured height.
 * Returns false when even the minimum readable size needs more room.
 */
export function fitTextToHeight(scene, text, maxHeight, { maxCss = 20, minCss = 14 } = {}) {
    if (!text) return true;
    const limit = Math.max(1, Number(maxHeight) || 1);
    const minimum = Math.min(maxCss, minCss);
    for (let css = Math.max(maxCss, minCss); css >= minimum; css -= 1) {
        text.setFontSize?.(`${logicalSizeForCss(scene, css)}px`);
        if (text.height <= limit) return true;
    }
    return text.height <= limit;
}

/** Fit first, then trim with an ellipsis only as a last resort. */
export function ellipsizeTextToWidth(scene, text, maxWidth, options = {}) {
    if (fitTextToWidth(scene, text, maxWidth, options)) return true;
    const source = String(text.text);
    let low = 0;
    let high = source.length;
    let best = '…';
    while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        const candidate = `${source.slice(0, middle).trimEnd()}…`;
        text.setText(candidate);
        if (text.width <= maxWidth) {
            best = candidate;
            low = middle + 1;
        } else {
            high = middle - 1;
        }
    }
    text.setText(best);
    return false;
}

/**
 * Add a project-created raster. Wide panels/buttons use 9-slice so their
 * rounded corners keep the same shape at every logical size.
 */
export function addOwnedImage(scene, key, x, y, width, height, { slice = null, tint = null } = {}) {
    if (!scene.textures?.exists?.(key)) return null;
    const object = slice && scene.add.nineslice
        ? scene.add.nineslice(x, y, key, undefined, width, height, ...slice)
        : scene.add.image(x, y, key).setDisplaySize(width, height);
    if (tint !== null) object.setTint?.(tint);
    return object;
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

export function drawButton(scene, { x, y, width, height, label, secondary = false, fontSize = null, iconKey = null, onPress }) {
    const touchTarget = logicalTouchTarget(scene);
    width = Math.max(width, touchTarget);
    height = Math.max(height, touchTarget);
    const graphics = scene.add.graphics();
    const fill = secondary ? 0xffffff : SHELL_COLORS.accent;
    const textColor = secondary ? SHELL_COLORS.text : SHELL_COLORS.ink;
    const radius = Math.min(28, height / 2);
    const spriteKey = secondary ? 'Button_Small_Secondary' : 'Button_Small';
    const sprite = addOwnedImage(scene, spriteKey, x, y, width, height, { slice: [24, 24, 22, 22], tint: fill });
    const iconSize = Math.min(30, Math.max(22, height - 30));
    const iconX = x - width / 2 + Math.max(34, height * 0.5);
    const iconBacking = iconKey && scene.textures?.exists?.(iconKey) ? scene.add.graphics() : null;
    const icon = iconBacking ? scene.add.image(iconX, y, iconKey).setDisplaySize(iconSize, iconSize) : null;
    const paint = (hovered = false, pressed = false) => {
        graphics.clear();
        graphics.fillStyle(secondary ? 0x718096 : SHELL_COLORS.accentDark, secondary ? 0.1 : 0.2);
        graphics.fillRoundedRect(x - width / 2, y - height / 2 + 6, width, height, radius);
        const iconY = y + (pressed ? 3 : 0);
        if (icon) {
            iconBacking.clear();
            iconBacking.fillStyle(0xffffff, 1);
            iconBacking.fillCircle(iconX, iconY, iconSize * 0.72);
            icon.setY(iconY);
        }
        if (sprite) sprite.setTint(hovered && !secondary ? 0x356aa7 : fill).setY(y + (pressed ? 3 : 0));
        else {
            graphics.fillStyle(hovered && !secondary ? 0x356aa7 : fill, 1);
            graphics.fillRoundedRect(x - width / 2, y - height / 2 + (pressed ? 3 : 0), width, height, radius);
            if (secondary) { graphics.lineStyle(2, SHELL_COLORS.outline, 1); graphics.strokeRoundedRect(x - width / 2, y - height / 2 + (pressed ? 3 : 0), width, height, radius); }
        }
    };
    paint();
    const text = addText(scene, x + (icon ? iconSize * 0.35 : 0), y - 1, label, { color: textColor, fontSize: fontSize ?? (secondary ? '23px' : '29px'), fontStyle: 'bold' });
    const zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
    zone.setName?.(`shell-action:${label}`);
    let transitioning = false;
    zone.on('pointerover', () => paint(true)); zone.on('pointerout', () => paint()); zone.on('pointerdown', () => paint(true, true));
    zone.on('pointerup', () => { paint(true); if (transitioning) return; transitioning = true; onPress?.(); });
    zone.on('pointerupoutside', () => paint());
    return { graphics, sprite, iconBacking, icon, text, zone };
}

export function addPill(scene, x, y, label, options = {}) {
    const width = options.width ?? Math.max(100, label.length * 13 + 34); const height = options.height ?? 38;
    drawPanel(scene, x, y, width, height, { fill: options.fill ?? 0xf1f5fa, radius: height / 2, stroke: options.stroke !== false,
        strokeColor: options.strokeColor ?? SHELL_COLORS.outline, strokeAlpha: 1 });
    return addText(scene, x, y, label, { color: options.color ?? SHELL_COLORS.muted, fontSize: options.fontSize ?? '14px', fontStyle: 'bold', letterSpacing: 1.4 });
}

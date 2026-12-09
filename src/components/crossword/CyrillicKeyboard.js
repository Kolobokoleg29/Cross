import { cssFontSize, logicalTouchTarget, SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { CYRILLIC_KEY_ROWS } from '../../game/crosswordUiViewModels.js';
import { addOwnedImage } from '../../scenes/crosswordShellHelpers.js';

export const COMPACT_CYRILLIC_KEY_ROWS = Object.freeze(['ЙЦУКЕНГ', 'ШЩЗХЪФЫ', 'ВАПРОЛД', 'ЖЭЯЧСМИ', 'ТЬБЮ']);

export class CyrillicKeyboard {
    constructor(scene, { onLetter, onBackspace, onEnter, onToggleVisibility }) {
        this.scene = scene;
        this.onLetter = onLetter;
        this.onBackspace = onBackspace;
        this.onEnter = onEnter;
        this.onToggleVisibility = onToggleVisibility;
        this.visible = true;
        this.enabled = true;
        this.objects = [];
    }

    render(state, { visible = this.visible, enabled = this.enabled, keyStates = {}, disabledLetters = [] } = {}) {
        this.clear();
        this.visible = visible;
        this.enabled = enabled;
        const zone = SHELL_LAYOUT.game.keyboard;
        drawPanel(this.scene, this.objects, zone.x, zone.y, zone.width, zone.height);
        const target = logicalTouchTarget(this.scene);
        const compact = SHELL_LAYOUT.game.compactTouch;
        if (!compact) addText(this.scene, this.objects, zone.x - 255, zone.y - zone.height / 2 + 21, 'БУКВЫ', {
            fontSize: '13px', fontStyle: 'bold', color: SHELL_COLORS.subtle,
        }, 0, 0.5);
        if (!visible) {
            addButton(this.scene, this.objects, zone.x, SHELL_LAYOUT.game.actions.y, Math.max(target * 2, 150), target, 'Показать', {
                enabled: true, onPress: () => this.onToggleVisibility?.(true), name: 'keyboard-show',
            });
            return;
        }

        const keyState = collectKeyState(state, keyStates);
        // Exclusion is authoritative even when another answer previously marked this key wrong/correct.
        for (const letter of disabledLetters) keyState.set(letter, 'disabled');
        const keyWidth = Math.max(target, 43);
        const keyHeight = target;
        const keyGap = compact ? 3 : 4;
        if (compact) {
            const { top, rowGap } = SHELL_LAYOUT.game.keyGrid;
            COMPACT_CYRILLIC_KEY_ROWS.forEach((letters, rowIndex) => {
                const totalWidth = letters.length * keyWidth + (letters.length - 1) * keyGap;
                const startX = zone.x - totalWidth / 2 + keyWidth / 2;
                [...letters].forEach((letter, columnIndex) => {
                    const x = startX + columnIndex * (keyWidth + keyGap);
                    const y = top + rowIndex * rowGap;
                    const style = keyState.get(letter) ?? 'normal';
                    addKey(this.scene, this.objects, x, y, keyWidth, keyHeight, letter, style, enabled, () => {
                        if (enabled && style !== 'disabled') this.onLetter?.(letter);
                    });
                });
            });
            const actionWidth = Math.max(130, target * 2);
            const actions = [
                { x: 135, label: 'Удалить', name: 'keyboard-delete', enabled, callback: () => this.onBackspace?.() },
                { x: 305, label: 'Дальше', name: 'keyboard-next', enabled, callback: () => this.onEnter?.() },
                { x: 475, label: 'Скрыть', name: 'keyboard-hide', enabled: true, callback: () => this.onToggleVisibility?.(false) },
            ];
            for (const action of actions) addButton(this.scene, this.objects, action.x, SHELL_LAYOUT.game.actions.y, actionWidth, target, action.label, {
                enabled: action.enabled, onPress: action.callback, name: action.name,
            });
            return;
        }

        // Wide non-touch layouts keep three balanced letter rows. Utility
        // actions share the header so they never sit on top of the last row.
        const headerY = zone.y - zone.height / 2 + target / 2 + 8;
        addButton(this.scene, this.objects, zone.x - 104, headerY, Math.max(118, target * 1.8), target, 'Удалить', {
            enabled, onPress: () => this.onBackspace?.(), name: 'keyboard-delete',
        });
        addButton(this.scene, this.objects, zone.x + 73, headerY, Math.max(128, target * 1.8), target, 'Дальше', {
            enabled, onPress: () => this.onEnter?.(), name: 'keyboard-next',
        });
        addButton(this.scene, this.objects, zone.x + 228, headerY, Math.max(88, target * 1.6), target, 'Скрыть', {
            enabled: true, compact: true, onPress: () => this.onToggleVisibility?.(false), name: 'keyboard-hide',
        });
        const rowTop = headerY + target + 4;
        const rowGap = target + 5;
        const rowY = [rowTop, rowTop + rowGap, rowTop + rowGap * 2];
        const letters = CYRILLIC_KEY_ROWS.flat();
        const perRow = Math.ceil(letters.length / rowY.length);
        const keyRows = rowY.map((_, index) => letters.slice(index * perRow, (index + 1) * perRow));
        keyRows.forEach((row, rowIndex) => {
            const totalWidth = row.length * keyWidth + (row.length - 1) * keyGap;
            const startX = zone.x - totalWidth / 2 + keyWidth / 2;
            row.forEach((letter, columnIndex) => {
                const x = startX + columnIndex * (keyWidth + keyGap);
                const style = keyState.get(letter) ?? 'normal';
                addKey(this.scene, this.objects, x, rowY[rowIndex], keyWidth, keyHeight, letter, style, enabled, () => {
                    if (enabled && style !== 'disabled') this.onLetter?.(letter);
                });
            });
        });
    }

    clear() {
        for (const object of this.objects.splice(0)) object.destroy?.();
    }

    destroy() {
        this.clear();
    }
}

function collectKeyState(state, overrides = {}) {
    const result = new Map();
    for (const entries of Object.values(state?.entries ?? {})) {
        for (const cell of entries) {
            if (!cell.entered) continue;
            const letter = cell.entered.replaceAll('Ё', 'Е');
            if (cell.wrong) result.set(letter, 'wrong');
            else if (cell.correct && result.get(letter) !== 'wrong') result.set(letter, 'correct');
        }
    }
    for (const [letter, status] of Object.entries(overrides)) {
        if (['normal', 'correct', 'wrong', 'locked', 'disabled'].includes(status) && !result.has(letter)) {
            result.set(letter, status);
        }
    }
    return result;
}

function addKey(scene, objects, x, y, width, height, letter, state, enabled, onPress) {
    const colors = {
        normal: [0xffffff, 0xc7d5e3, '#203b58'],
        correct: [0xe4f4ed, 0x65aa8f, '#276c54'],
        wrong: [0xffe9e8, 0xe17a75, '#a63d3d'],
        locked: [0xe8edf3, 0x9aa8b7, '#586b7e'],
        disabled: [0xf1f4f7, 0xd6dfe8, '#5b6d82'],
    };
    const [fill, stroke, color] = colors[state] ?? colors.normal;
    const graphics = scene.add.graphics();
    const spriteKey = letter === 'Й' ? 'keyboard_button_T' : 'keyboard_button_M';
    const sprite = addOwnedImage(scene, spriteKey, x, y, width, height, { slice: [12, 12, 12, 12] });
    const paint = (pressed = false) => {
        graphics.clear();
        const drawY = y + (pressed ? 2 : 0);
        if (!sprite) {
            graphics.fillStyle(enabled ? fill : colors.disabled[0], 1);
            graphics.fillRoundedRect(x - width / 2, drawY - height / 2, width, height, 8);
        } else {
            sprite.setTint(enabled ? fill : colors.disabled[0]).setY(drawY);
        }
        graphics.lineStyle(1.2, enabled ? stroke : colors.disabled[1], 1);
        graphics.strokeRoundedRect(x - width / 2, drawY - height / 2, width, height, 8);
    };
    paint();
    objects.push(graphics);
    if (sprite) objects.push(sprite);
    const text = scene.add.text(x, y - 1, letter, {
        fontFamily: 'Crossword Sans, sans-serif', fontSize: '25px', fontStyle: 'bold',
        color: enabled ? color : colors.disabled[2],
    }).setOrigin(0.5);
    objects.push(text);
    const zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: enabled });
    zone.setName?.(`keyboard-key:${letter}`);
    // pointerdown is visual only; the game operation is invoked exactly once on pointerup.
    zone.on('pointerdown', () => paint(true));
    zone.on('pointerout', () => paint(false));
    zone.on('pointerup', () => {
        paint(false);
        if (enabled) onPress?.();
    });
    objects.push(zone);
}

function addButton(scene, objects, x, y, width, height, label, { enabled, compact = false, onPress, name = `keyboard-action:${label}` }) {
    const graphics = scene.add.graphics();
    const paint = (pressed = false) => {
        graphics.clear();
        graphics.fillStyle(enabled ? (label === 'Удалить' ? 0xf1f5f9 : SHELL_COLORS.accent) : 0xe8edf2, 1);
        graphics.fillRoundedRect(x - width / 2, y - height / 2 + (pressed ? 2 : 0), width, height, height / 2);
        graphics.lineStyle(1.2, enabled ? (label === 'Удалить' ? 0xcbd7e3 : SHELL_COLORS.accentDark) : 0xd4dde6, 1);
        graphics.strokeRoundedRect(x - width / 2, y - height / 2 + (pressed ? 2 : 0), width, height, height / 2);
    };
    paint();
    objects.push(graphics);
    const text = scene.add.text(x, y, label, {
        fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(scene, SHELL_LAYOUT.game.compactTouch ? 12 : 14),
        fontStyle: 'bold', color: enabled ? SHELL_COLORS.text : '#53657b',
    }).setOrigin(0.5);
    objects.push(text);
    const zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: enabled });
    zone.setName?.(name);
    zone.on('pointerdown', () => paint(true));
    zone.on('pointerout', () => paint(false));
    zone.on('pointerup', () => {
        paint(false);
        if (enabled) onPress?.();
    });
    objects.push(zone);
}

function drawPanel(scene, objects, x, y, width, height) {
    const graphics = scene.add.graphics();
    graphics.fillStyle(0xffffff, 1);
    graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 22);
    graphics.lineStyle(1.5, SHELL_COLORS.outline, 1);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 22);
    objects.push(graphics);
}

function addText(scene, objects, x, y, value, style = {}, originX = 0.5, originY = 0.5) {
    const text = scene.add.text(x, y, value, {
        fontFamily: 'Crossword Sans, sans-serif', color: SHELL_COLORS.text, fontSize: '16px', ...style,
    }).setOrigin(originX, originY);
    objects.push(text);
    return text;
}

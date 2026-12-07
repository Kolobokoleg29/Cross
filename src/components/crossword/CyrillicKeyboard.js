import { SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { CYRILLIC_KEY_ROWS } from '../../game/crosswordUiViewModels.js';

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
        drawPanel(this.scene, this.objects, zone.x, zone.y, 570, zone.height);
        addText(this.scene, this.objects, zone.x - 255, zone.y - 91, 'КЛАВИАТУРА', {
            fontSize: '11px', fontStyle: 'bold', letterSpacing: 1.5, color: '#93a3bc',
        }, 0, 0.5);

        if (!visible) {
            addButton(this.scene, this.objects, zone.x, zone.y + 20, 230, 43, 'Показать клавиатуру', {
                enabled: true,
                onPress: () => this.onToggleVisibility?.(true),
            });
            return;
        }

        addButton(this.scene, this.objects, zone.x + 235, zone.y - 91, 74, 27, 'Скрыть', {
            enabled: true,
            compact: true,
            onPress: () => this.onToggleVisibility?.(false),
        });

        const keyState = collectKeyState(state, keyStates);
        // Exclusion is authoritative even when another answer previously marked this key wrong/correct.
        for (const letter of disabledLetters) keyState.set(letter, 'disabled');
        const keyWidth = 41;
        const keyGap = 3;
        const rowY = [zone.y - 56, zone.y - 22, zone.y + 12];
        CYRILLIC_KEY_ROWS.forEach((row, rowIndex) => {
            const totalWidth = row.length * keyWidth + (row.length - 1) * keyGap;
            const startX = zone.x - totalWidth / 2 + keyWidth / 2;
            row.forEach((letter, columnIndex) => {
                const x = startX + columnIndex * (keyWidth + keyGap);
                const style = keyState.get(letter) ?? 'normal';
                addKey(this.scene, this.objects, x, rowY[rowIndex], keyWidth, 30, letter, style, enabled, () => {
                    if (enabled && style !== 'disabled') this.onLetter?.(letter);
                });
            });
        });

        addButton(this.scene, this.objects, zone.x - 104, zone.y + 58, 94, 32, '⌫  Удалить', {
            enabled,
            onPress: () => this.onBackspace?.(),
        });
        addButton(this.scene, this.objects, zone.x + 58, zone.y + 58, 116, 32, 'Дальше  ↵', {
            enabled,
            onPress: () => this.onEnter?.(),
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
        normal: [0x29364f, 0x52627f, '#f2f4f8'],
        correct: [0x28504f, 0x70b3a2, '#e6fbf2'],
        wrong: [0x542d3b, 0xf07878, '#ffe9e9'],
        locked: [0x171f30, 0x718099, '#8290a7'],
        disabled: [0x202a3b, 0x39465e, '#718098'],
    };
    const [fill, stroke, color] = colors[state] ?? colors.normal;
    const graphics = scene.add.graphics();
    const paint = (pressed = false) => {
        graphics.clear();
        graphics.fillStyle(enabled ? fill : colors.disabled[0], 1);
        graphics.fillRoundedRect(x - width / 2, y - height / 2 + (pressed ? 2 : 0), width, height, 7);
        graphics.lineStyle(1.2, enabled ? stroke : colors.disabled[1], 1);
        graphics.strokeRoundedRect(x - width / 2, y - height / 2 + (pressed ? 2 : 0), width, height, 7);
    };
    paint();
    objects.push(graphics);
    const text = scene.add.text(x, y - 1, letter, {
        fontFamily: 'Arial, sans-serif', fontSize: '17px', fontStyle: 'bold',
        color: enabled ? color : colors.disabled[2],
    }).setOrigin(0.5);
    objects.push(text);
    const zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: enabled });
    // pointerdown is visual only; the game operation is invoked exactly once on pointerup.
    zone.on('pointerdown', () => paint(true));
    zone.on('pointerout', () => paint(false));
    zone.on('pointerup', () => {
        paint(false);
        if (enabled) onPress?.();
    });
    objects.push(zone);
}

function addButton(scene, objects, x, y, width, height, label, { enabled, compact = false, onPress }) {
    const graphics = scene.add.graphics();
    const paint = (pressed = false) => {
        graphics.clear();
        graphics.fillStyle(enabled ? 0x303e58 : 0x202a3b, 1);
        graphics.fillRoundedRect(x - width / 2, y - height / 2 + (pressed ? 2 : 0), width, height, height / 2);
        graphics.lineStyle(1.2, enabled ? 0x60718e : 0x39465e, 1);
        graphics.strokeRoundedRect(x - width / 2, y - height / 2 + (pressed ? 2 : 0), width, height, height / 2);
    };
    paint();
    objects.push(graphics);
    const text = scene.add.text(x, y, label, {
        fontFamily: 'Arial, sans-serif', fontSize: compact ? '10px' : '12px',
        fontStyle: 'bold', color: enabled ? SHELL_COLORS.text : '#718098',
    }).setOrigin(0.5);
    objects.push(text);
    const zone = scene.add.zone(x, y, width, height).setInteractive({ useHandCursor: enabled });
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
    graphics.fillStyle(0x18233a, 0.98);
    graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 22);
    graphics.lineStyle(2, 0x3a4965, 0.5);
    graphics.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 22);
    objects.push(graphics);
}

function addText(scene, objects, x, y, value, style = {}, originX = 0.5, originY = 0.5) {
    const text = scene.add.text(x, y, value, {
        fontFamily: 'Arial, sans-serif', color: SHELL_COLORS.text, fontSize: '16px', ...style,
    }).setOrigin(originX, originY);
    objects.push(text);
    return text;
}

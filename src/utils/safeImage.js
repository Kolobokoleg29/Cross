// src/utils/safeImage.js
// ✅ Защита от отсутствующих текстур.
//
// В проекте были обнаружены обращения к add.image(..., key) для ключей, которые НИКОГДА не
// загружались в PreloadScene и для которых нет файлов в public/assets (wheel_node, icon_hand,
// icon_badge, btn_wood — см. CHANGELOG_AUDIT_FIXES.md). Причина, скорее всего, в незавершённом
// рефакторинге (например, комментарий в WordWheel.js: "Спрайтовая нода вместо add.circle" —
// похоже, добавление изображения сделали, а его загрузку в PreloadScene — забыли).
//
// Это НЕ подмена для реальных ассетов — как только команда добавит настоящие файлы и загрузит
// их под теми же ключами в PreloadScene, эта функция начнёт использовать их автоматически
// (fallback срабатывает только если textures.exists(key) === false).
//
// Использование: полностью взаимозаменяемо с this.scene.add.image(x, y, key) —
// возвращает обычный Phaser.GameObjects.Image, поддерживающий setDisplaySize/setTint/
// setInteractive/добавление в контейнер и т.д.

const PLACEHOLDER_PREFIX = '__placeholder_';

/**
 * @param {Phaser.Scene} scene
 * @param {number} x
 * @param {number} y
 * @param {string} key - ожидаемый ключ текстуры
 * @param {Object} [opts]
 * @param {number} [opts.size=64] - размер генерируемой заглушки в px
 * @param {number} [opts.color=0x8899aa] - цвет заливки заглушки
 * @param {'circle'|'rect'} [opts.shape='circle'] - форма заглушки
 */
export function safeImage(scene, x, y, key, opts = {}) {
    if (scene.textures.exists(key)) {
        return scene.add.image(x, y, key);
    }

    console.warn(`⚠️ [safeImage] Текстура "${key}" не загружена — используется заглушка. Добавьте файл в public/assets и load.image('${key}', ...) в PreloadScene.`);

    const { size = 64, color = 0x8899aa, shape = 'circle' } = opts;
    const placeholderKey = `${PLACEHOLDER_PREFIX}${key}`;

    if (!scene.textures.exists(placeholderKey)) {
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        g.fillStyle(color, 1);
        if (shape === 'circle') {
            g.fillCircle(size / 2, size / 2, size / 2);
        } else {
            g.fillRoundedRect(0, 0, size, size, size * 0.15);
        }
        g.generateTexture(placeholderKey, size, size);
        g.destroy();
    }

    return scene.add.image(x, y, placeholderKey);
}

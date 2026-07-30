// src/utils/UIBuilder.js
import Phaser from 'phaser';
import { safeImage } from './safeImage.js';

export class UIBuilder {
    /**
     * Создает деревянную кнопку с текстом и анимацией нажатия
     * @param {Phaser.Scene} scene - текущая сцена
     * @param {number} x - координата X центра кнопки
     * @param {number} y - координата Y центра кнопки
     * @param {string} text - текст на кнопке
     * @param {Function} callback - функция, вызываемая после анимации нажатия
     * @param {string} texture - ключ текстуры (по умолчанию 'btn_wood_long')
     * @param {number} scale - масштаб кнопки (по умолчанию 0.8)
     * @returns {Phaser.GameObjects.Container} контейнер с кнопкой и текстом
     */
    static createWoodenButton(scene, x, y, text, callback, texture = 'btn_wood_long', scale = 0.8) {
        const container = scene.add.container(x, y);

        // ✅ safeImage: подставляет заглушку, если texture не была загружена (защита от
        // повторения ситуации, когда несколько кнопок в проекте ссылались на не загруженные
        // текстуры — см. CHANGELOG_AUDIT_FIXES.md).
        const btnImg = safeImage(scene, 0, 0, texture, { size: 140, shape: 'rect', color: 0x8b5a2b })
            .setScale(scale)
            .setInteractive({ useHandCursor: true });

        const btnText = scene.add.text(0, -2, text, {
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#f39c12',
            stroke: '#2c3e50',
            strokeThickness: 3
        }).setOrigin(0.5);

        container.add([btnImg, btnText]);

        // ✅ ИСПРАВЛЕНО: раньше анимация нажатия (80мс) была ЧИСТО косметической — кнопка
        // оставалась интерактивной весь этот интервал, и быстрый повторный тап запускал
        // ВТОРОЙ параллельный твин и повторный вызов callback. Теперь на время анимации
        // кнопка временно отключается от ввода.
        btnImg.on('pointerdown', () => {
            btnImg.disableInteractive();
            scene.tweens.add({
                targets: container,
                scaleX: scale * 0.95,
                scaleY: scale * 0.95,
                duration: 80,
                yoyo: true,
                onComplete: () => {
                    if (btnImg.active) btnImg.setInteractive({ useHandCursor: true });
                    if (callback) callback();
                }
            });
        });

        return container;
    }

    /**
     * Создает круглую иконку-кнопку (Дом, Настройки, Звук и т.д.)
     * @param {Phaser.Scene} scene - текущая сцена
     * @param {number} x - координата X центра кнопки
     * @param {number} y - координата Y центра кнопки
     * @param {string} iconKey - ключ текстуры иконки
     * @param {Function} callback - функция, вызываемая после анимации нажатия
     * @param {number} scale - масштаб кнопки (по умолчанию 0.5)
     * @returns {Phaser.GameObjects.Image} созданное изображение-кнопка
     */
    static createIconButton(scene, x, y, iconKey, callback, scale = 0.5) {
        const btn = safeImage(scene, x, y, iconKey, { size: 64, shape: 'circle' })
            .setScale(scale)
            .setInteractive({ useHandCursor: true });

        // ✅ ИСПРАВЛЕНО: та же защита от повторного клика во время анимации нажатия, что и в
        // createWoodenButton выше.
        btn.on('pointerdown', () => {
            btn.disableInteractive();
            scene.tweens.add({
                targets: btn,
                scale: scale * 0.85,
                duration: 80,
                yoyo: true,
                onComplete: () => {
                    if (btn.active) btn.setInteractive({ useHandCursor: true });
                    if (callback) callback();
                }
            });
        });

        return btn;
    }
}

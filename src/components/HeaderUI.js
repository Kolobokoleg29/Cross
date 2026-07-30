// src/components/HeaderUI.js
import { UIBuilder } from '../utils/UIBuilder.js';
import { settings } from '../repositories/index.js';

export class HeaderUI {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onHome = options.onHome;
        this.onShuffle = options.onShuffle;
        this.onHint = options.onHint;
        this.onTargetHint = options.onTargetHint;

        this.displayedCoins = 0;
        this.coinTween = null;
        // ✅ ИСПРАВЛЕНО: раньше был один общий this.isProcessing на ВСЕ 5 кнопок шапки —
        // клик по любой из них на 300мс блокировал остальные, включая логически не связанные
        // (например, звук после клика по подсказке). Теперь у каждой кнопки свой флаг.
        this._processing = { home: false, shuffle: false, targetHint: false, sound: false, hint: false };
        this.init();
    }

    _guardedClick(key, delayMs, action) {
        if (this._processing[key]) return;
        this._processing[key] = true;
        if (action) action();
        this.scene.time.delayedCall(delayMs, () => { this._processing[key] = false; });
    }

    init() {
        const width = this.scene.cameras.main.width;
        const btnSize = 44;
        const topY = 35;

        // 1. Кнопка Домой
        this.btnHome = UIBuilder.createIconButton(this.scene, 35, topY, 'btn_home', () => {
            this._guardedClick('home', 300, () => { if (this.onHome) this.onHome(); });
        });
        this.applyFixedSize(this.btnHome, btnSize);

        // 2. Кнопка Перемешать буквы
        this.btnShuffle = UIBuilder.createIconButton(this.scene, 85, topY, 'btn_shuffle', () => {
            this._guardedClick('shuffle', 300, () => { if (this.onShuffle) this.onShuffle(); });
        });
        this.applyFixedSize(this.btnShuffle, btnSize);

        // 3. Кнопка Точечной подсказки / Молоточек
        this.btnTargetHint = UIBuilder.createIconButton(this.scene, 135, topY, 'icon_hammer', () => {
            this._guardedClick('targetHint', 300, () => { if (this.onTargetHint) this.onTargetHint(); });
        });
        this.applyFixedSize(this.btnTargetHint, btnSize);

        // 4. Кнопка Звука – используем settings репозиторий
        const isMuted = settings.isMuted;
        const soundKey = isMuted ? 'btn_sound_off' : 'btn_sound_on';

        this.soundBtn = UIBuilder.createIconButton(this.scene, width - 70, topY, soundKey, () => {
            this._guardedClick('sound', 300, () => { this.toggleSound(); });
        });
        this.applyFixedSize(this.soundBtn, btnSize);

        // 5. Кнопка Обычной подсказки
        this.btnHint = UIBuilder.createIconButton(this.scene, width - 35, topY, 'icon_hint', () => {
            this._guardedClick('hint', 300, () => { if (this.onHint) this.onHint(); });
        });
        this.applyFixedSize(this.btnHint, btnSize);

        // 6. Монетка
        this.iconCoin = this.scene.add.image(width - 105, topY, 'icon_coin')
            .setOrigin(0.5)
            .setDisplaySize(btnSize, btnSize);

        // 7. Баланс
        this.coinsText = this.scene.add.text(width - 133, topY, '0', {
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#f1c40f',
            stroke: '#000000',
            strokeThickness: 3
        }).setOrigin(1, 0.5);

        // Применяем состояние звука
        this.scene.sound.mute = isMuted;
    }

    applyFixedSize(target, size) {
        if (!target) return;
        if (target.setDisplaySize) target.setDisplaySize(size, size);
        if (target.setOrigin) target.setOrigin(0.5);
    }

    updateCoins(amount, animate = true) {
        if (!this.coinsText) return;

        const targetCoins = Math.max(0, amount);

        if (!animate) {
            this.displayedCoins = targetCoins;
            this.coinsText.setText(`${targetCoins}`);
            return;
        }

        if (this.coinTween) this.coinTween.stop();

        const startCoins = this.displayedCoins;

        this.coinTween = this.scene.tweens.addCounter({
            from: startCoins,
            to: targetCoins,
            duration: 400,
            onUpdate: (tween) => {
                const value = Math.floor(tween.getValue());
                this.displayedCoins = value;
                if (this.coinsText) {
                    this.coinsText.setText(`${value}`);
                }
            },
            onComplete: () => {
                this.displayedCoins = targetCoins;
                if (this.coinsText) {
                    this.coinsText.setText(`${targetCoins}`);
                }
            }
        });
    }

    shakeCoins() {
        const targets = [];
        if (this.coinsText) targets.push(this.coinsText);
        if (this.iconCoin) targets.push(this.iconCoin);

        if (targets.length === 0) return;

        const originalX = targets.map(t => t.x);

        this.scene.tweens.add({
            targets: targets,
            x: '+=6',
            duration: 50,
            yoyo: true,
            repeat: 3,
            onComplete: () => {
                targets.forEach((t, i) => {
                    if (t) t.x = originalX[i];
                });
            }
        });
    }

    toggleSound() {
        const newMuted = !this.scene.sound.mute;
        this.scene.sound.mute = newMuted;

        // Сохраняем через settings репозиторий
        settings.setMuted(newMuted);

        // Меняем текстуру кнопки
        if (this.soundBtn && typeof this.soundBtn.setTexture === 'function') {
            this.soundBtn.setTexture(newMuted ? 'btn_sound_off' : 'btn_sound_on');
        }
    }

    destroy() {
        if (this.coinTween) {
            this.coinTween.stop();
            this.coinTween = null;
        }

        const items = [
            this.btnHome,
            this.btnShuffle,
            this.btnTargetHint,
            this.soundBtn,
            this.btnHint,
            this.iconCoin,
            this.coinsText
        ];

        items.forEach(item => {
            if (item && typeof item.destroy === 'function') {
                item.destroy();
            }
        });

        this._processing = { home: false, shuffle: false, targetHint: false, sound: false, hint: false };
    }
}
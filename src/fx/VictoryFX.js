// src/fx/VictoryFX.js
import Phaser from 'phaser';
import { soundManager } from '../utils/SoundManager.js';

export class VictoryFX {
    constructor(scene) {
        this.scene = scene;
    }

    playVictoryJuice(cellMatrix, onCompleteCallback) {
        const allCells = [];
        cellMatrix.forEach((cellObj) => {
            if (cellObj.text.visible) allCells.push(cellObj);
        });

        if (allCells.length === 0) {
            if (onCompleteCallback) onCompleteCallback();
            return;
        }

        allCells.forEach((cell, index) => {
            this.scene.time.delayedCall(index * 60, () => {
                soundManager.playTilePop(this.scene, index);
                this.scene.tweens.add({
                    targets: [cell.bg, cell.text],
                    scale: 1.2,
                    duration: 100,
                    yoyo: true,
                    ease: 'Quad.easeOut'
                });
            });
        });

        const totalDelay = allCells.length * 60 + 200;
        this.scene.time.delayedCall(totalDelay, () => {
            soundManager.playVictory(this.scene);
            this.spawnConfetti();
        });

        this.scene.time.delayedCall(totalDelay + 1000, () => {
            if (onCompleteCallback) onCompleteCallback();
        });
    }

    spawnConfetti() {
        const colors = [0xffd700, 0xff4081, 0x00e676, 0x29b6f6, 0xff6f00, 0x7c4dff];
        const count = 35;
        const { width, height } = this.scene.cameras.main;

        for (let i = 0; i < count; i++) {
            const x = Phaser.Math.Between(50, width - 50);
            const y = Phaser.Math.Between(-30, 0);
            const size = Phaser.Math.Between(6, 10);
            const color = Phaser.Utils.Array.GetRandom(colors);

            const rect = this.scene.add.rectangle(x, y, size, size, color).setDepth(200);

            this.scene.tweens.add({
                targets: rect,
                x: x + Phaser.Math.Between(-150, 150),
                y: height + Phaser.Math.Between(50, 150),
                rotation: Phaser.Math.Between(2, 8) * Math.PI,
                duration: Phaser.Math.Between(1200, 2400),
                ease: 'Quad.easeIn',
                onComplete: () => rect.destroy()
            });
        }
    }

    spawnCoinFlyFX() {
        const { width, height } = this.scene.cameras.main;
        const targetX = width - 90;
        const targetY = 35;

        for (let i = 0; i < 6; i++) {
            const coin = this.scene.add.image(
                width / 2 + Phaser.Math.Between(-30, 30), 
                height / 2 + Phaser.Math.Between(-30, 30), 
                'icon_coin'
            ).setDisplaySize(36, 36).setDepth(500);

            this.scene.tweens.add({
                targets: coin,
                x: targetX,
                y: targetY,
                duration: 600 + i * 80,
                ease: 'Power2',
                onComplete: () => {
                    coin.destroy();
                    if (i === 5) soundManager.playCoin(this.scene);
                }
            });
        }
    }
}
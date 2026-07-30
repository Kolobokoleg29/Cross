// src/components/WordWheel.js
import { soundManager } from '../utils/SoundManager.js';
import { safeImage } from '../utils/safeImage.js';

export class WordWheel {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onWordChange = options.onWordChange || null;
        this.onWordSubmit = options.onWordSubmit || null;

        this.container = null;
        this.graphics = null;
        this.nodes = [];
        this.letters = [];
        this.selectedNodes = [];
        this.isDragging = false;

        this.tutorialHand = null;
        this.tutorialTimeline = null;
        this.tutorialShown = false;
        this.onPointerDownHandler = null;
    }

    create(letters) {
        this.destroy();
        this.letters = [...letters];

        const { width, height } = this.scene.cameras.main;
        const wheelX = width / 2;
        const wheelY = height - 170;
        const radius = 120;

        this.container = this.scene.add.container(0, 0);

        // 1. Текстура подложки диска колеса
        const wheelBgDiameter = (radius + 35) * 2;
        this.wheelBg = this.scene.add.image(wheelX, wheelY, 'wheel_bg')
            .setOrigin(0.5)
            .setDisplaySize(wheelBgDiameter, wheelBgDiameter);
            
        this.container.add(this.wheelBg);

        // 2. Графика для линий соединений
        this.graphics = this.scene.add.graphics();
        this.container.add(this.graphics);

        // 3. Элементы букв (ноды через спрайт wheel_node)
        this.nodes = [];
        const total = this.letters.length;

        for (let i = 0; i < total; i++) {
            const angle = (i / total) * (Math.PI * 2) - (Math.PI / 2);
            const x = wheelX + Math.cos(angle) * radius;
            const y = wheelY + Math.sin(angle) * radius;

            // ✅ safeImage: 'wheel_node' не был загружен в PreloadScene и файла нет в
            // public/assets — раньше это рендерилось как "битая" текстура Phaser по умолчанию
            // на КАЖДОЙ букве колеса. Пока не добавлен реальный ассет, используется заглушка.
            const nodeBg = safeImage(this.scene, x, y, 'wheel_node', { size: 68, color: 0x3d5a80 })
                .setDisplaySize(68, 68)
                .setInteractive({ useHandCursor: true });

            const nodeText = this.scene.add.text(x, y, this.letters[i], {
                fontSize: '30px',
                fontStyle: 'bold',
                color: '#ffffff',
                stroke: '#000000',
                strokeThickness: 3
            }).setOrigin(0.5);

            const node = { x, y, letter: this.letters[i], bg: nodeBg, text: nodeText, index: i };

            nodeBg.on('pointerdown', (pointer) => this.startDrag(node, pointer));

            this.container.add([nodeBg, nodeText]);
            this.nodes.push(node);
        }

        this.scene.input.on('pointermove', this.handlePointerMove, this);
        this.scene.input.on('pointerup', this.handlePointerUp, this);
    }

    startDrag(node, pointer) {
        this.hideSwipeTutorial();
        this.isDragging = true;
        this.selectedNodes = [node];

        this.highlightNode(node, true);
        if (soundManager?.playLetterSelect) soundManager.playLetterSelect();

        this.emitWordChange();
        this.drawTracer(pointer);
    }

    handlePointerMove(pointer) {
        if (!this.isDragging) return;

        const hitNode = this.nodes.find(node => {
            const dist = Phaser.Math.Distance.Between(pointer.x, pointer.y, node.x, node.y);
            return dist <= 35;
        });

        if (hitNode) {
            const lastNode = this.selectedNodes[this.selectedNodes.length - 1];
            const prevNode = this.selectedNodes[this.selectedNodes.length - 2];

            if (prevNode && hitNode === prevNode) {
                const popped = this.selectedNodes.pop();
                this.highlightNode(popped, false);
                if (soundManager?.playLetterDeselect) soundManager.playLetterDeselect();
                this.emitWordChange();
            } else if (!this.selectedNodes.includes(hitNode)) {
                this.selectedNodes.push(hitNode);
                this.highlightNode(hitNode, true);
                if (soundManager?.playLetterSelect) soundManager.playLetterSelect();
                this.emitWordChange();
            }
        }

        this.drawTracer(pointer);
    }

    handlePointerUp() {
        if (!this.isDragging) return;

        this.isDragging = false;

        const finalWord = this.selectedNodes.map(n => n.letter).join('');

        this.resetNodeColors();
        if (this.graphics) this.graphics.clear();

        if (finalWord.length > 0 && this.onWordSubmit) {
            this.onWordSubmit(finalWord);
        }

        this.selectedNodes = [];
        this.emitWordChange();
    }

    drawTracer(pointer) {
        if (!this.graphics) return;
        this.graphics.clear();

        if (this.selectedNodes.length === 0) return;

        this.graphics.lineStyle(10, 0x2ecc71, 0.8);

        this.graphics.beginPath();
        this.graphics.moveTo(this.selectedNodes[0].x, this.selectedNodes[0].y);

        for (let i = 1; i < this.selectedNodes.length; i++) {
            this.graphics.lineTo(this.selectedNodes[i].x, this.selectedNodes[i].y);
        }

        if (this.isDragging && pointer) {
            this.graphics.lineTo(pointer.x, pointer.y);
        }

        this.graphics.strokePath();
    }

    highlightNode(node, isSelected) {
        if (isSelected) {
            node.bg.setTint(0x2ecc71);

            this.scene.tweens.add({
                targets: [node.bg, node.text],
                scaleX: 1.15,
                scaleY: 1.15,
                duration: 100,
                ease: 'Quad.easeOut'
            });
        } else {
            node.bg.clearTint();
            this.scene.tweens.add({
                targets: [node.bg, node.text],
                scaleX: 1,
                scaleY: 1,
                duration: 100,
                ease: 'Quad.easeOut'
            });
        }
    }

    resetNodeColors() {
        this.nodes.forEach(node => {
            node.bg.clearTint();
            node.bg.setScale(1);
            node.text.setScale(1);
        });
    }

    emitWordChange() {
        if (this.onWordChange) {
            const currentWord = this.selectedNodes.map(n => n.letter).join('');
            this.onWordChange(currentWord);
        }
    }

    shuffle() {
        if (!this.nodes || this.nodes.length === 0) return;

        for (let i = this.letters.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.letters[i], this.letters[j]] = [this.letters[j], this.letters[i]];
        }

        this.nodes.forEach((node, i) => {
            node.letter = this.letters[i];
            this.scene.tweens.add({
                targets: [node.bg, node.text],
                scale: 0,
                duration: 120,
                yoyo: true,
                onYoyo: () => {
                    node.text.setText(this.letters[i]);
                }
            });
        });
    }

    showSwipeTutorial(targetNodes) {
        if (this.tutorialShown) return;
        if (!targetNodes || targetNodes.length < 2) return;

        this.tutorialShown = true;

        // Спрайт иконки руки вместо текстового эмодзи 👆
        // ✅ 'icon_hand' не был загружен в PreloadScene и файла нет в public/assets — пока не
        // добавлен реальный ассет, используем исходный эмодзи-вариант как безопасный fallback
        // (он и был здесь до незавершённого рефакторинга на спрайт, судя по комментарию выше).
        if (this.scene.textures.exists('icon_hand')) {
            this.tutorialHand = this.scene.add.image(targetNodes[0].x, targetNodes[0].y, 'icon_hand')
                .setDisplaySize(36, 36)
                .setOrigin(0.2, 0.1)
                .setDepth(100);
        } else {
            this.tutorialHand = this.scene.add.text(targetNodes[0].x, targetNodes[0].y, '👆', {
                fontSize: '36px'
            }).setOrigin(0.2, 0.1).setDepth(100);
        }

        const tweenTargets = [];
        for (let i = 1; i < targetNodes.length; i++) {
            tweenTargets.push({
                targets: this.tutorialHand,
                x: targetNodes[i].x,
                y: targetNodes[i].y,
                duration: 600,
                ease: 'Power2'
            });
        }

        this.tutorialTimeline = this.scene.tweens.chain({
            targets: this.tutorialHand,
            tweens: [
                ...tweenTargets,
                {
                    alpha: 0,
                    duration: 200,
                    onComplete: () => {
                        if (this.tutorialHand) {
                            this.tutorialHand.setPosition(targetNodes[0].x, targetNodes[0].y);
                            this.tutorialHand.alpha = 1;
                        }
                    }
                }
            ],
            loop: -1
        });

        this.onPointerDownHandler = () => this.hideSwipeTutorial();
        this.scene.input.once('pointerdown', this.onPointerDownHandler);
    }

    hideSwipeTutorial() {
        if (this.tutorialTimeline) {
            this.tutorialTimeline.destroy();
            this.tutorialTimeline = null;
        }
        if (this.tutorialHand) {
            this.tutorialHand.destroy();
            this.tutorialHand = null;
        }
        this.tutorialShown = false;

        if (this.onPointerDownHandler && this.scene?.input) {
            this.scene.input.off('pointerdown', this.onPointerDownHandler);
            this.onPointerDownHandler = null;
        }
    }

    destroy() {
        this.hideSwipeTutorial();

        if (this.scene?.input) {
            this.scene.input.off('pointermove', this.handlePointerMove, this);
            this.scene.input.off('pointerup', this.handlePointerUp, this);
        }

        if (this.graphics) {
            this.graphics.destroy();
            this.graphics = null;
        }

        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }

        this.nodes = [];
        this.letters = [];
        this.selectedNodes = [];
    }
}
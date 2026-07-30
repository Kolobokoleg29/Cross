// src/components/StoryModal.js
import { getChapterInfo } from '../data/campaign-chapters.js';
import { UIBuilder } from '../utils/UIBuilder.js';
import { soundManager } from '../utils/SoundManager.js';
import { progress } from '../repositories/index.js';

export class StoryModal {
    constructor(scene) {
        this.scene = scene;
        this.container = null;
        this.isProcessing = false; // ✅ защита от двойных кликов (раньше отсутствовала)
    }

    show(levelIndex, onStart) {
        if (levelIndex % 8 !== 0) {
            if (onStart) onStart();
            return;
        }

        this._renderModal(levelIndex, false, onStart);
    }

    showArtifactView(levelIndex) {
        this._renderModal(levelIndex, true, null);
    }

    _renderModal(levelIndex, isArtifactView, onStart) {
        const chapter = getChapterInfo(levelIndex);
        const stageNum = Math.floor(levelIndex / 8) + 1;
        const currentLevel = progress.getCurrentLevel(); // 1-based
        const isUnlocked = levelIndex < currentLevel;

        const chapterTitle = (chapter && chapter.title) ? chapter.title.toUpperCase() : 'ТАЙНЫЙ СВИТОК';
        const artifact = (chapter && chapter.artifact) ? chapter.artifact : 'Древний Реликт';
        
        let storyText = (chapter && chapter.storyText) 
            ? chapter.storyText 
            : '«Записка из дневника:\n\nМы прибыли на новую локацию. Нужно расшифровать древние символы...»';

        if (isArtifactView && !isUnlocked) {
            storyText = `«Артефакт сокрыт в тайнах главы ${stageNum}.\nЗавершите уровень ${levelIndex + 1}, чтобы разгадать эту историю!»`;
        }

        const { width, height } = this.scene.cameras.main;
        const centerX = width / 2;
        const centerY = height / 2;

        this.destroy();
        this.isProcessing = false;

        this.container = this.scene.add.container(0, 0).setDepth(200);

        const overlay = this.scene.add.rectangle(centerX, centerY, width, height, 0x000000, 0.8)
            .setInteractive();
        overlay.on('pointerdown', () => {
            if (isArtifactView) this.close();
        });
        this.container.add(overlay);

        const contentContainer = this.scene.add.container(centerX, centerY);

        const bg = this.scene.add.image(0, 0, 'panel_scroll')
            .setDisplaySize(380, 460);

        const headerIcon = this.scene.add.image(0, -165, isArtifactView ? 'icon_trophy' : 'icon_scroll')
            .setDisplaySize(36, 36);

        if (isArtifactView && !isUnlocked) {
            headerIcon.setTint(0x7f8c8d);
        }

        const chapterTag = this.scene.add.text(0, -125, `ГЛАВА ${stageNum}: ${chapterTitle}`, {
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#7f8c8d'
        }).setOrigin(0.5);

        const stageTitleText = isArtifactView ? (isUnlocked ? 'АРТЕФАКТ НАЙДЕН' : 'АРТЕФАКТ ЗАБЛОКИРОВАН') : `Этап ${stageNum}`;
        const stageTitle = this.scene.add.text(0, -95, stageTitleText, {
            fontSize: '20px',
            fontStyle: 'bold',
            color: isUnlocked || !isArtifactView ? '#2c3e50' : '#c0392b'
        }).setOrigin(0.5);

        const storyTextDisplay = this.scene.add.text(0, -15, storyText, {
            fontSize: '14px', 
            color: '#34495e', 
            align: 'center', 
            wordWrap: { width: 300 }
        }).setOrigin(0.5);

        let artifactDisplay = null;
        if (artifact) {
            const artifactLabel = isUnlocked || !isArtifactView 
                ? `Артефакт: ${artifact}` 
                : `Неизвестный артефакт`;

            artifactDisplay = this.scene.add.text(0, 75, artifactLabel, {
                fontSize: '14px',
                fontStyle: 'bold',
                color: isUnlocked || !isArtifactView ? '#8e44ad' : '#7f8c8d',
                backgroundColor: '#f8f9fa',
                padding: { x: 10, y: 5 }
            }).setOrigin(0.5);
        }

        const buttonLabel = isArtifactView ? 'ЗАКРЫТЬ' : 'В ПУТЬ!';
        const actionBtn = UIBuilder.createWoodenButton(
            this.scene,
            0,
            140,
            buttonLabel,
            () => {
                // ✅ Защита от двойных кликов — раньше отсутствовала, и быстрый повторный тап
                // мог запустить close() дважды, что могло привести к двойному вызову onStart().
                if (this.isProcessing) return;
                this.isProcessing = true;
                soundManager.playClick?.(this.scene);
                this.close(() => {
                    if (onStart) onStart();
                });
            },
            'btn_wood_medium',
            0.7
        );

        const elements = [bg, headerIcon, chapterTag, stageTitle, storyTextDisplay, actionBtn];
        if (artifactDisplay) elements.push(artifactDisplay);
        contentContainer.add(elements);

        this.container.add(contentContainer);

        contentContainer.setScale(0);
        this.scene.tweens.add({
            targets: contentContainer,
            scaleX: 1,
            scaleY: 1,
            duration: 250,
            ease: 'Back.easeOut'
        });
    }

    close(onComplete) {
        if (!this.container) {
            if (onComplete) onComplete();
            return;
        }
        if (this._closing) return;
        this._closing = true;

        this.scene.tweens.add({
            targets: this.container,
            alpha: 0,
            duration: 200,
            onComplete: () => {
                this._closing = false;
                this.destroy();
                if (onComplete) onComplete();
            }
        });
    }

    destroy() {
        if (this.container) {
            this.container.destroy(true);
            this.container = null;
        }
    }
}
import Phaser from 'phaser';
import { SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { createReadyNotifier, setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { platform } from '../platform/index.js';
import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';
import { enterCrosswordScene, startCrosswordScene } from './crosswordSceneNavigation.js';
import { createProgressionModel } from '../game/ProgressionModel.js';
import { addText, drawButton, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';

const notifyReadyOnce = createReadyNotifier(() => platform.notifyReady());
const rowY = (index) => 340 + index * 56;

export class CrosswordHomeScene extends Phaser.Scene {
    constructor() {
        super({ key: 'CrosswordHomeScene' });
        this.transitionStarted = false;
    }

    create() {
        this.transitionStarted = false;
        configureCrosswordCamera(this);
        drawShellBackground(this);
        this.repository = new CrosswordProgressRepository();
        this.progression = createProgressionModel(this.repository.getProfile());
        this.applyAudioSettings(this.repository.getSettings());
        enterCrosswordScene(this);
        const profile = this.repository.getProfile();
        const currentAttempt = this.progression.current && this.repository.getAttempt(this.progression.current.id)
            ? this.progression.current.id : null;
        const rememberedAttempt = Object.values(profile.currentPuzzleByTopic ?? {}).find((id) => {
            const puzzle = this.progression.getPuzzle(id);
            return puzzle?.unlocked && !puzzle.completed && Boolean(this.repository.getAttempt(id));
        });
        const resumablePuzzleId = currentAttempt ?? rememberedAttempt;
        this.selectedPuzzleId = resumablePuzzleId
            ?? (this.progression.getPuzzle(this.selectedPuzzleId)?.unlocked
                ? this.selectedPuzzleId : (this.progression.current?.id ?? this.progression.firstAvailable?.id));
        this.selectedTopic = 'all';
        this.uiObjects = [];
        this.selectionObjects = [];
        this.drawBrand();
        this.drawHero();
        this.drawTutorialCard();
        this.drawPrimaryAction();
        this.drawPuzzleList();
        this.drawFooter();
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
        const canvasRect = this.game.canvas.getBoundingClientRect();
        setShellDiagnostic({
            scene: 'CrosswordHomeScene', devicePixelRatio: window.devicePixelRatio || 1,
            logicalCanvas: [this.scale.gameSize.width, this.scale.gameSize.height],
            canvasBacking: [this.game.canvas.width, this.game.canvas.height],
            canvasCss: [canvasRect.width, canvasRect.height],
        });
        if (notifyReadyOnce()) {
            setShellDiagnostic({ notifyReadyCount: 1 });
            if (import.meta.env.DEV) console.info('[Word Cross] platform.notifyReady() #1 after Home is ready.');
        }
    }

    drawBrand() {
        addText(this, 305, 76, 'WORD CROSS', { fontSize: '20px', fontStyle: 'bold', letterSpacing: 4, color: '#f4f0e7' });
        addText(this, 485, 76, `◈ ${this.repository.getProfile().coins}`, { fontSize: '17px', fontStyle: 'bold', color: '#f6c65b' });
        const settings = this.add.text(556, 76, '⚙', { fontFamily: 'Arial', fontSize: '27px', color: '#d7deeb' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
        settings.on('pointerup', () => this.openSettings());
    }

    drawHero() {
        this.selectionObjects.push(addText(this, 305, 137, 'Собери слова. Открой историю.', { fontSize: '32px', fontStyle: 'bold', color: SHELL_COLORS.text }));
        this.selectionObjects.push(addText(this, 305, 184, `Решено ${this.progression.solved} из ${this.progression.total}`, { fontSize: '22px', color: SHELL_COLORS.muted }));
        const hints = this.repository.getProfile().inventory;
        this.selectionObjects.push(addText(this, 305, 220, `Подсказки ${hints.hints}   ·   Проверки ${hints.reviews}`, { fontSize: '17px', color: SHELL_COLORS.subtle }));
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        this.selectionObjects.push(addText(this, 305, 267, selected ? `${selected.topicTitle}  ·  ${selected.title}` : 'Все пазлы решены', {
            fontSize: '20px', fontStyle: 'bold', color: '#f6d98d', wordWrap: { width: 520 },
        }));
        const current = this.progression.current;
        this.selectionObjects.push(addText(this, 305, 298, current ? `Открыт следующий: ${current.title}` : 'Поздравляем! Вы прошли все пазлы.', {
            fontSize: '15px', color: SHELL_COLORS.muted,
        }));
    }

    drawTutorialCard() {
        // Retained as a small summary row; the actual selectable progression list is drawn below.
        addText(this, 305, 324, 'ПАЗЛЫ  ·  Нажмите, чтобы выбрать', { fontSize: '12px', fontStyle: 'bold', color: SHELL_COLORS.subtle, letterSpacing: 1.2 });
    }

    drawPuzzleList() {
        const puzzles = this.selectedTopic === 'all' ? this.progression.puzzles
            : (this.progression.topics.find(({ id }) => id === this.selectedTopic)?.puzzles ?? []);
        const start = puzzles.length > 12 ? 0 : Math.max(0, puzzles.length - 12);
        const shown = puzzles.slice(start, start + 13);
        for (let index = 0; index < shown.length; index += 1) {
            const puzzle = shown[index];
            const y = rowY(index);
            const selected = puzzle.id === this.selectedPuzzleId;
            const fill = selected ? 0x344563 : (puzzle.locked ? 0x151e31 : 0x202c42);
            const panel = drawPanel(this, 305, y, 520, 48, { fill, radius: 13, strokeAlpha: selected ? 1 : 0.38, lineWidth: selected ? 2 : 1 });
            const indicator = puzzle.completed ? '✓' : (puzzle.locked ? '🔒' : (puzzle.current ? '●' : '○'));
            const color = puzzle.locked ? '#7c8799' : (puzzle.completed ? '#9dd3bf' : (puzzle.current ? '#f6c65b' : '#d7deeb'));
            const prefix = puzzle.isTutorial ? 'ОБУЧЕНИЕ' : puzzle.topicTitle.toUpperCase();
            const rowTitle = puzzle.title.length > 22 ? `${puzzle.title.slice(0, 21)}…` : puzzle.title;
            const main = this.add.text(80, y - 1, `${indicator}  ${rowTitle}`, {
                fontFamily: 'Arial, sans-serif', fontSize: '19px', fontStyle: selected ? 'bold' : 'normal', color,
            }).setOrigin(0, 0.5);
            const detail = this.add.text(526, y - 1, `${prefix}  ·  ${puzzle.completed ? 'Решён' : (puzzle.locked ? 'Закрыт' : (puzzle.current ? 'Доступен' : 'Открыт'))}`, {
                fontFamily: 'Arial, sans-serif', fontSize: '12px', color: puzzle.locked ? '#7c8799' : '#aeb9ce', align: 'right',
            }).setOrigin(1, 0.5);
            const zone = this.add.zone(305, y, 520, 50).setInteractive({ useHandCursor: !puzzle.locked });
            zone.on('pointerup', () => {
                if (puzzle.locked || this.transitionStarted) return;
                this.selectedPuzzleId = puzzle.id;
                this.refreshHome();
            });
            this.uiObjects.push(panel, main, detail, zone);
        }
    }

    drawPrimaryAction() {
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        const action = selected?.completed ? 'Повторить' : (selected && this.repository.getAttempt(selected.id) ? 'Продолжить' : 'Играть');
        const button = drawButton(this, {
            x: 305, y: 1260, width: 520, height: 82, label: selected ? action : 'Все пазлы пройдены',
            onPress: () => this.openGame(),
        });
        this.selectionObjects.push(button.graphics, button.text, button.zone);
    }

    drawFooter() {
        addText(this, 305, 1330, 'Выбирайте только открытые пазлы · прогресс сохраняется автоматически', { fontSize: '11px', color: SHELL_COLORS.subtle });
    }

    refreshHome() {
        for (const object of this.uiObjects.splice(0)) object.destroy?.();
        for (const object of this.selectionObjects.splice(0)) object.destroy?.();
        this.drawHero();
        this.drawPrimaryAction();
        this.drawPuzzleList();
    }

    openSettings() {
        if (this.modalOpen) return;
        this.modalOpen = true;
        this.modalObjects = [];
        const overlay = this.add.graphics().setDepth(1000);
        overlay.fillStyle(0x080d18, 0.82); overlay.fillRect(0, 0, 610, 1356);
        this.modalObjects.push(overlay);
        const panel = drawPanel(this, 305, 675, 500, 520, { fill: 0x202c47, radius: 26, strokeAlpha: 1 }).setDepth(1001);
        this.modalObjects.push(panel);
        this.modalObjects.push(addText(this, 305, 485, 'Настройки', { fontSize: '27px', fontStyle: 'bold' }).setDepth(1002));
        const settings = this.repository.getSettings();
        const toggles = [
            ['sound', 'Звуковые эффекты'], ['music', 'Музыка'], ['reducedMotion', 'Уменьшить анимацию'],
        ];
        toggles.forEach(([key, label], index) => {
            const y = 585 + index * 88;
            const text = addText(this, 145, y, label, { fontSize: '18px', color: SHELL_COLORS.text }, 0, 0.5).setDepth(1002);
            const state = addText(this, 480, y, settings[key] ? 'ВКЛ' : 'ВЫКЛ', { fontSize: '16px', fontStyle: 'bold', color: settings[key] ? '#9dd3bf' : '#e49a9a' }).setDepth(1002);
            const zone = this.add.zone(305, y, 400, 56).setInteractive({ useHandCursor: true }).setDepth(1003);
            zone.on('pointerup', () => {
                settings[key] = !settings[key];
                this.repository.saveSettings({ [key]: settings[key] });
                this.applyAudioSettings(settings);
                state.setText(settings[key] ? 'ВКЛ' : 'ВЫКЛ').setColor(settings[key] ? '#9dd3bf' : '#e49a9a');
            });
            this.modalObjects.push(text, state, zone);
        });
        const close = drawButton(this, { x: 305, y: 855, width: 250, height: 56, label: 'Закрыть', secondary: true, onPress: () => this.closeSettings() });
        close.graphics.setDepth(1002);
        close.text.setDepth(1003);
        close.zone.setDepth(1004);
        this.modalObjects.push(close.graphics, close.text, close.zone);
        const blocker = this.add.zone(305, 675, 610, 1356).setInteractive().setDepth(-1);
        blocker.on('pointerup', (_pointer, _x, _y, event) => event?.stopPropagation?.());
        this.modalObjects.push(blocker);
    }

    applyAudioSettings(settings) {
        const sounds = this.sound?.sounds;
        if (!Array.isArray(sounds)) return;
        // Phaser exposes individual sound instances, so effects and music are controlled separately.
        this.sound.mute = false;
        for (const audio of sounds) {
            const isMusic = /music|bgm/i.test(String(audio.key ?? ''));
            audio.mute = isMusic ? !settings.music : !settings.sound;
        }
    }

    closeSettings() {
        if (!this.modalOpen) return;
        this.modalOpen = false;
        this.modalObjects?.forEach((object) => object.destroy?.());
        this.modalObjects = [];
    }

    openGame() {
        if (this.transitionStarted) return;
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        if (!selected || !selected.unlocked) return;
        this.transitionStarted = true;
        startCrosswordScene(this, 'CrosswordGameScene', { puzzleId: selected.id });
    }

    handleShutdown() {
        this.repository?.dispose();
        this.modalObjects?.forEach((object) => object.destroy?.());
    }
}

import Phaser from 'phaser';
import { createHomeLayout, logicalTouchTarget, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { createReadyNotifier, setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { platform } from '../platform/index.js';
import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';
import { enterCrosswordScene, startCrosswordScene } from './crosswordSceneNavigation.js';
import { createProgressionModel } from '../game/ProgressionModel.js';
import { addText, drawButton, drawPanel, drawShellBackground } from './crosswordShellHelpers.js';
import { getCrosswordAudio } from '../game/crosswordAudio.js';
import { DailyLevelService } from '../game/DailyLevelService.js';
import { ShopService } from '../game/ShopService.js';
import { PRODUCT_NAME } from '../game/crosswordBrand.js';

const notifyReadyOnce = createReadyNotifier(() => platform.notifyReady());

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
        this.audioController = getCrosswordAudio(this, this.repository.getSettings());
        this.dailyService = new DailyLevelService(this.repository);
        this.shopService = new ShopService(this.repository);
        this.pendingPurchases = new Set();
        this.lastPurchaseTapAt = 0;
        this.operationSequence = 0;
        this.listPage ??= 0;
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
        this.drawDailyTools();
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
            if (import.meta.env.DEV) console.info('[Keyword] platform.notifyReady() #1 after Home is ready.');
        }
    }

    get sceneHeight() { return this.scale?.gameSize?.height ?? 1356; }

    drawBrand() {
        const y = 54;
        this.uiObjects.push(addText(this, 148, y, PRODUCT_NAME, { fontSize: '23px', fontStyle: 'bold', letterSpacing: 0.4, color: '#285b94' }));
        if (this.textures.exists('logo')) this.uiObjects.push(this.add.image(222, y, 'logo').setDisplaySize(32, 28).setTint(0xe0a33b));
        const profile = this.repository.getProfile();
        if (this.textures.exists('Coin')) this.uiObjects.push(this.add.image(428, y, 'Coin').setDisplaySize(27, 27));
        this.uiObjects.push(addText(this, 456, y, String(profile.coins), { fontSize: '18px', fontStyle: 'bold', color: '#9a6a12' }));
        let icon;
        if (this.textures.exists('settings_button_icon')) icon = this.add.image(548, y, 'settings_button_icon').setDisplaySize(34, 34).setTint(0x496780);
        else {
            icon = this.add.graphics(); icon.lineStyle(2, 0x496780, 1); icon.strokeCircle(548, y, 8); icon.strokeCircle(548, y, 3);
            for (let i = 0; i < 8; i += 1) { const a = i * Math.PI / 4; icon.lineBetween(548 + Math.cos(a) * 10, y + Math.sin(a) * 10, 548 + Math.cos(a) * 14, y + Math.sin(a) * 14); }
        }
        this.uiObjects.push(icon);
        const settingsSize = Math.max(76, logicalTouchTarget(this));
        const settingsZone = this.add.zone(548, y, settingsSize, settingsSize).setInteractive({ useHandCursor: true }).setName('home-settings');
        settingsZone.on('pointerup', () => this.openSettings()); this.uiObjects.push(settingsZone);
    }

    drawHero() {
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        this.selectionObjects.push(addText(this, 305, 125, 'Собери слова. Открой историю.', { fontSize: '27px', fontStyle: 'bold', color: SHELL_COLORS.text, wordWrap: { width: 560 } }));
        this.selectionObjects.push(addText(this, 305, 165, `Решено ${this.progression.solved} из ${this.progression.total}`, { fontSize: '18px', color: SHELL_COLORS.muted }));
        const inventory = this.repository.getProfile().inventory;
        this.selectionObjects.push(addText(this, 305, 198, `Подсказки ${inventory.hints}     Проверки ${inventory.reviews}`, { fontSize: '14px', color: SHELL_COLORS.subtle }));
        const card = drawPanel(this, 305, 254, 550, 88, { fill: 0xffffff, radius: 20, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 });
        this.selectionObjects.push(card);
        this.selectionObjects.push(addText(this, 305, 236, selected ? `${selected.topicTitle} · ${selected.title}` : 'Все пазлы решены', {
            fontSize: '20px', fontStyle: 'bold', color: '#315f92', wordWrap: { width: 500 },
        }));
        const attempt = selected ? this.repository.getAttempt(selected.id) : null;
        this.selectionObjects.push(addText(this, 305, 274, selected?.completed ? 'Пазл пройден · можно повторить' : (attempt ? 'Есть сохранённая попытка' : 'Готовы продолжить?'), {
            fontSize: '14px', color: SHELL_COLORS.muted,
        }));
        this.selectionObjects.push(addText(this, 305, 313, this.progression.current ? 'ВЫБЕРИТЕ ОТКРЫТЫЙ ПАЗЛ' : 'ПОЗДРАВЛЯЕМ · ПРОЙДЕНЫ ВСЕ ПАЗЛЫ', {
            fontSize: '12px', fontStyle: 'bold', color: SHELL_COLORS.subtle, letterSpacing: 1,
        }));
    }

    drawDailyTools() {
        const daily = this.dailyService.getToday();
        const controls = [
            { label: daily.completed ? 'ДЕНЬ ✓' : 'ДЕНЬ', name: 'daily', press: () => this.openDaily() },
            { label: 'СТАТИСТИКА', name: 'stats', press: () => this.openStatistics() },
            { label: 'МАГАЗИН', name: 'shop', press: () => this.openShop() },
        ];
        const layout = createHomeLayout(this.sceneHeight, logicalTouchTarget(this), this.progression.puzzles.length, this.listPage ?? 0);
        this.homeLayout = layout;
        controls.forEach(({ label, name, press }, index) => {
            const x = layout.utilityCenters[index], y = layout.utilityY, target = layout.utilityTarget;
            const panel = drawPanel(this, x, y, 168, target, { fill: 0xffffff, radius: 16, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 });
            const text = addText(this, x, y, label, { fontSize: '12px', fontStyle: 'bold', color: '#315f92' });
            const zone = this.add.zone(x, y, 168, target).setInteractive({ useHandCursor: true });
            zone.setName?.(`home-${name}`);
            zone.on('pointerup', press);
            this.selectionObjects.push(panel, text, zone);
        });
    }

    drawTutorialCard() { /* selected-puzzle hero now contains the primary context */ }

    drawPuzzleList() {
        const puzzles = this.selectedTopic === 'all' ? this.progression.puzzles
            : (this.progression.topics.find(({ id }) => id === this.selectedTopic)?.puzzles ?? []);
        const layout = createHomeLayout(this.sceneHeight, logicalTouchTarget(this), puzzles.length, this.listPage ?? 0);
        const visibleCount = layout.visibleCount;
        const maxPage = layout.maxPage;
        this.listPage = layout.page;
        this.homeLayout = layout;
        const pitch = layout.pitch;
        const firstIndex = this.listPage * visibleCount;
        const shown = puzzles.slice(firstIndex, firstIndex + visibleCount);
        for (let index = 0; index < shown.length; index += 1) {
            const puzzle = shown[index];
            const y = layout.listTop + index * pitch;
            const selected = puzzle.id === this.selectedPuzzleId;
            const fill = selected ? 0xe6f1ff : (puzzle.locked ? 0xf1f4f7 : 0xffffff);
            const panel = drawPanel(this, 305, y, 550, pitch - 4, { fill, radius: 13, strokeColor: selected ? 0x78a3d0 : SHELL_COLORS.outline, strokeAlpha: 1, lineWidth: selected ? 2 : 1 });
            const indicator = puzzle.locked ? '' : (puzzle.completed ? '✓' : '●');
            const color = puzzle.locked ? '#9ba8b6' : (puzzle.completed ? '#318366' : (puzzle.current ? '#2869ae' : '#405870'));
            const prefix = puzzle.isTutorial ? 'ОБУЧЕНИЕ' : puzzle.topicTitle.toUpperCase();
            const rowTitle = puzzle.title.length > 24 ? `${puzzle.title.slice(0, 23)}…` : puzzle.title;
            if (puzzle.locked && this.textures.exists('Lock')) this.uiObjects.push(this.add.image(43, y, 'Lock').setDisplaySize(17, 20).setTint(0x9ba8b6));
            else if (puzzle.completed && this.textures.exists('checkmark')) this.uiObjects.push(this.add.image(43, y, 'checkmark').setDisplaySize(18, 18).setTint(0x318366));
            const main = this.add.text(54, y - 1, `${indicator}  ${rowTitle}`, {
                fontFamily: 'Crossword Sans, sans-serif', fontSize: '21px', fontStyle: selected ? 'bold' : 'normal', color,
            }).setOrigin(0, 0.5);
            const detail = this.add.text(558, y - 1, `${prefix} · ${puzzle.completed ? 'Решён' : (puzzle.locked ? 'Закрыт' : (puzzle.current ? 'Доступен' : 'Открыт'))}`, {
                fontFamily: 'Crossword Sans, sans-serif', fontSize: '14px', color: puzzle.locked ? '#9ba8b6' : '#75869a', align: 'right',
            }).setOrigin(1, 0.5);
            const zone = this.add.zone(305, y, 550, layout.rowHeight).setInteractive({ useHandCursor: !puzzle.locked });
            zone.setName?.(`home-level:${puzzle.id}`);
            zone.on('pointerup', () => {
                if (puzzle.locked || this.transitionStarted) return;
                this.selectedPuzzleId = puzzle.id;
                this.refreshHome();
            });
            this.uiObjects.push(panel, main, detail, zone);
        }
        if (puzzles.length > visibleCount) {
            const pagerY = layout.pagerY;
            this.uiObjects.push(addText(this, 305, pagerY + 23, `${firstIndex + 1}–${Math.min(firstIndex + visibleCount, puzzles.length)} из ${puzzles.length}`, { fontSize: '16px', color: SHELL_COLORS.muted }));
            for (const [direction, x] of [['prev', 224], ['next', 386]]) {
                const enabled = direction === 'prev' ? this.listPage > 0 : this.listPage < maxPage;
                const label = direction === 'prev' ? '‹' : '›';
                const button = this.add.graphics(); button.fillStyle(enabled ? 0xe6eef8 : 0xf3f6f9, 1); button.fillRoundedRect(x - 36, pagerY - 36, 72, 72, 16); button.lineStyle(1, SHELL_COLORS.outline, 1); button.strokeRoundedRect(x - 36, pagerY - 36, 72, 72, 16); this.uiObjects.push(button);
                this.uiObjects.push(addText(this, x, pagerY - 1, label, { fontSize: '34px', fontStyle: 'bold', color: enabled ? '#356aa7' : '#bac5d0' }));
                const zone = this.add.zone(x, pagerY, 76, 76).setInteractive({ useHandCursor: enabled }).setName(`home-page-${direction}`);
                zone.on('pointerup', () => { if (enabled) { this.listPage += direction === 'next' ? 1 : -1; this.refreshHome(); } }); this.uiObjects.push(zone);
            }
        }
    }

    drawPrimaryAction() {
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        const action = selected?.completed ? 'Повторить' : (selected && this.repository.getAttempt(selected.id) ? 'Продолжить' : 'Играть');
        const layout = this.homeLayout ?? createHomeLayout(this.sceneHeight, logicalTouchTarget(this), this.progression.puzzles.length, this.listPage ?? 0);
        const button = drawButton(this, {
            ...layout.primary, label: selected ? action : 'Все пазлы пройдены',
            onPress: () => this.openGame(),
        });
        button.zone.setName?.('home-primary');
        this.selectionObjects.push(button.graphics, button.text, button.zone);
        if (button.sprite) this.selectionObjects.push(button.sprite);
    }

    drawFooter() {
        this.uiObjects.push(addText(this, 305, this.sceneHeight - 22, 'Только открытые пазлы · прогресс сохраняется', { fontSize: '10px', color: SHELL_COLORS.subtle }));
    }

    refreshHome() {
        for (const object of this.uiObjects.splice(0)) object.destroy?.();
        for (const object of this.selectionObjects.splice(0)) object.destroy?.();
        this.drawBrand();
        this.drawHero();
        this.drawDailyTools();
        this.drawPrimaryAction();
        this.drawPuzzleList();
        this.drawFooter();
    }

    openSettings() {
        if (this.modalOpen) return;
        this.modalOpen = true; this.modalObjects = [];
        const cx = 305, cy = this.sceneHeight / 2;
        const overlay = this.add.graphics().setDepth(1000);
        overlay.fillStyle(0x1a2b3d, 0.34); overlay.fillRect(0, 0, 610, this.sceneHeight); this.modalObjects.push(overlay);
        const panel = drawPanel(this, cx, cy, 520, 440, { fill: 0xffffff, radius: 28, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 }).setDepth(1001);
        this.modalObjects.push(panel);
        this.modalObjects.push(addText(this, cx, cy - 160, 'Настройки', { fontSize: '27px', fontStyle: 'bold', color: SHELL_COLORS.text }).setDepth(1002));
        const settings = this.repository.getSettings();
        const toggles = [['sound', 'Звуковые эффекты'], ['music', 'Музыка'], ['reducedMotion', 'Уменьшить анимацию']];
        toggles.forEach(([key, label], index) => {
            const y = cy - 82 + index * 82;
            this.modalObjects.push(addText(this, 120, y, label, { fontSize: '20px', color: SHELL_COLORS.text }, 0, 0.5).setDepth(1002));
            const toggle = this.add.zone(492, y, 120, Math.max(72, logicalTouchTarget(this))).setInteractive({ useHandCursor: true }).setDepth(1004);
            toggle.setName?.(`setting:${key}`);
            let switchObjects = [];
            const renderSwitch = () => {
                const g = this.add.graphics().setDepth(1002);
                g.fillStyle(settings[key] ? 0x3b9b7a : 0xe1e7ee, 1); g.fillRoundedRect(445, y - 18, 92, 36, 18);
                g.fillStyle(0xffffff, 1); g.fillCircle(settings[key] ? 517 : 465, y, 14);
                const value = addText(this, 493, y, settings[key] ? 'ВКЛ' : 'ВЫКЛ', { fontSize: '13px', fontStyle: 'bold', color: settings[key] ? '#ffffff' : '#62758b' }).setDepth(1003);
                switchObjects = [g, value]; this.modalObjects.push(...switchObjects);
            };
            renderSwitch();
            toggle.on('pointerup', () => {
                settings[key] = !settings[key]; this.repository.saveSettings({ [key]: settings[key] });
                this.audioController?.setSettings(settings);
                this.modalObjects = this.modalObjects.filter((item) => !switchObjects.includes(item));
                switchObjects.forEach((item) => item.destroy?.());
                renderSwitch();
            });
            this.modalObjects.push(toggle);
        });
        const close = drawButton(this, { x: cx, y: cy + 148, width: 280, height: Math.max(72, logicalTouchTarget(this)), label: 'Закрыть', secondary: true, onPress: () => this.closeSettings() });
        close.graphics.setDepth(1002); close.sprite?.setDepth(1002); close.text.setDepth(1003); close.zone.setDepth(1004);
        this.modalObjects.push(close.graphics, close.text, close.zone); if (close.sprite) this.modalObjects.push(close.sprite);
        const blocker = this.add.zone(cx, cy, 610, this.sceneHeight).setInteractive().setDepth(999);
        blocker.on('pointerup', (_pointer, _x, _y, event) => event?.stopPropagation?.()); this.modalObjects.push(blocker);
    }

    closeSettings() {
        if (!this.modalOpen) return;
        this.modalOpen = false;
        this.modalObjects?.forEach((object) => object.destroy?.());
        this.modalObjects = [];
    }

    openDaily() {
        if (this.transitionStarted) return;
        const daily = this.dailyService.getToday();
        this.transitionStarted = true;
        startCrosswordScene(this, 'CrosswordGameScene', {
            puzzleId: daily.puzzleId, daily: true, dailyDateKey: daily.dateKey,
        });
    }

    openStatistics() {
        if (this.modalOpen) return;
        this.modalOpen = true; this.modalObjects = [];
        const cx = 305, cy = this.sceneHeight / 2, stats = this.repository.getProfile().stats;
        this.modalObjects.push(drawPanel(this, cx, cy, 540, 530, { fill: 0xffffff, radius: 28, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 }));
        this.modalObjects.push(addText(this, cx, cy - 205, 'Статистика', { fontSize: '28px', fontStyle: 'bold', color: SHELL_COLORS.text }));
        const average = stats.levelsCompleted ? Math.round(stats.totalTimeMs / stats.levelsCompleted) : 0;
        const lines = [
            `Пройдено уровней: ${stats.levelsCompleted}`,
            `Решено слов: ${stats.solvedWords}`,
            `Ошибок: ${stats.mistakes}`,
            `Использовано подсказок: ${stats.hintsUsed}`,
            `Использовано проверок: ${stats.reviewsUsed}`,
            `Общее игровое время: ${this.formatDuration(stats.totalTimeMs)}`,
            `Среднее время уровня: ${this.formatDuration(average)}`,
        ];
        lines.forEach((line, index) => this.modalObjects.push(addText(this, 100, cy - 135 + index * 45, line, { fontSize: '18px', color: SHELL_COLORS.text }, 0, 0.5)));
        const close = drawButton(this, { x: cx, y: cy + 210, width: 300, height: logicalTouchTarget(this), label: 'Закрыть', secondary: true, onPress: () => this.closeUtilityModal() });
        close.zone.setName?.('utility-close');
        this.modalObjects.push(close.graphics, close.text, close.zone); if (close.sprite) this.modalObjects.push(close.sprite);
        const blocker = this.add.zone(cx, cy, 610, this.sceneHeight).setInteractive().setDepth(999);
        blocker.on('pointerup', (_pointer, _x, _y, event) => event?.stopPropagation?.()); this.modalObjects.push(blocker);
        this.modalObjects.filter((object) => object !== blocker).forEach((object) => object.setDepth?.(1000));
    }

    formatDuration(milliseconds) {
        const totalSeconds = Math.floor(Math.max(0, milliseconds) / 1000);
        return `${Math.floor(totalSeconds / 60)} мин ${totalSeconds % 60} сек`;
    }

    openShop(message = null) {
        if (this.modalOpen) return;
        this.modalOpen = true; this.modalObjects = [];
        const cx = 305, cy = this.sceneHeight / 2;
        this.modalObjects.push(drawPanel(this, cx, cy, 550, 540, { fill: 0xffffff, radius: 28, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 }));
        this.modalObjects.push(addText(this, cx, cy - 190, 'Магазин за монеты', { fontSize: '27px', fontStyle: 'bold', color: SHELL_COLORS.text }));
        const offers = this.shopService.list();
        offers.forEach((offer, index) => {
            const y = cy - 95 + index * 90;
            this.modalObjects.push(addText(this, 120, y, `${offer.label} · ${offer.unitPrice} монет`, { fontSize: '18px', color: SHELL_COLORS.text }, 0, 0.5));
            const buy = drawButton(this, { x: 475, y, width: 145, height: logicalTouchTarget(this), label: 'Купить', onPress: () => this.buyShopOffer(offer.item) });
            buy.zone.setName?.(`shop-buy:${offer.item}`);
            this.modalObjects.push(buy.graphics, buy.text, buy.zone); if (buy.sprite) this.modalObjects.push(buy.sprite);
        });
        this.modalObjects.push(addText(this, cx, cy + 145, message ?? `Баланс: ${this.repository.getProfile().coins} монет`, {
            fontSize: '16px', color: message ? '#bd4e4e' : '#9a6a12',
        }));
        const close = drawButton(this, { x: cx, y: cy + 210, width: 300, height: logicalTouchTarget(this), label: 'Закрыть', secondary: true, onPress: () => this.closeUtilityModal() });
        close.zone.setName?.('utility-close');
        this.modalObjects.push(close.graphics, close.text, close.zone); if (close.sprite) this.modalObjects.push(close.sprite);
        const blocker = this.add.zone(cx, cy, 610, this.sceneHeight).setInteractive().setDepth(999);
        blocker.on('pointerup', (_pointer, _x, _y, event) => event?.stopPropagation?.()); this.modalObjects.push(blocker);
        this.modalObjects.filter((object) => object !== blocker).forEach((object) => object.setDepth?.(1000));
    }

    buyShopOffer(item) {
        const now = Date.now();
        if (this.pendingPurchases.has(item) || now - (this.lastPurchaseTapAt ?? 0) < 500) return;
        this.lastPurchaseTapAt = now;
        this.pendingPurchases.add(item);
        const operationId = `shop:${now}:${++this.operationSequence}:${item}`;
        const result = this.shopService.buy(item, { operationId });
        this.pendingPurchases.delete(item);
        this.closeUtilityModal();
        if (!result.ok) this.openShop(result.code === 'insufficient-funds' ? 'Недостаточно монет' : 'Покупка не выполнена');
        else this.refreshHome();
    }

    closeUtilityModal() {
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

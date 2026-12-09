import Phaser from 'phaser';
import { createHomeLayout, createHomePrimaryAction, cssFontSize, logicalTouchTarget, SHELL_COLORS } from '../game/crosswordShellLayout.js';
import { createReadyNotifier, setShellDiagnostic } from '../game/crosswordRuntime.js';
import { configureCrosswordCamera } from '../game/crosswordDpi.js';
import { platform } from '../platform/index.js';
import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';
import { enterCrosswordScene, startCrosswordScene } from './crosswordSceneNavigation.js';
import { createProgressionModel } from '../game/ProgressionModel.js';
import { addText, drawButton, drawPanel, drawShellBackground, ellipsizeTextToWidth, fitTextToWidth } from './crosswordShellHelpers.js';
import { getCrosswordAudio } from '../game/crosswordAudio.js';
import { DailyLevelService } from '../game/DailyLevelService.js';
import { ShopService } from '../game/ShopService.js';
import { PRODUCT_NAME } from '../game/crosswordBrand.js';
import { installCrosswordSessionLifecycle, startCrosswordSession } from '../analytics/index.js';
import { wrappedTextLines } from '../game/crosswordLongContent.js';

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
        // BP-05B: session_start после готовности Home; terminal listeners живут
        // на page/window, а не на scene, чтобы переходы Home↔Game их не снимали.
        startCrosswordSession({ tracker: platform, entry: 'home' });
        installCrosswordSessionLifecycle({ tracker: platform });
    }

    get sceneHeight() { return this.scale?.gameSize?.height ?? 1356; }

    homeFont(cssPixels) {
        return cssFontSize(this, cssPixels);
    }

    homeText(x, y, text, cssPixels, style = {}, originX = 0.5, originY = 0.5) {
        return addText(this, x, y, text, { ...style, fontSize: this.homeFont(cssPixels) }, originX, originY);
    }

    drawBrand() {
        const y = 54;
        this.uiObjects.push(this.homeText(148, y, PRODUCT_NAME, 20, { fontStyle: 'bold', letterSpacing: 0.4, color: '#285b94' }));
        if (this.textures.exists('logo')) this.uiObjects.push(this.add.image(230, y, 'logo').setDisplaySize(32, 32));
        const profile = this.repository.getProfile();
        if (this.textures.exists('Coin')) this.uiObjects.push(this.add.image(428, y, 'Coin').setDisplaySize(27, 27));
        this.uiObjects.push(this.homeText(456, y, String(profile.coins), 16, { fontStyle: 'bold', color: '#9a6a12' }));
        let icon;
        if (this.textures.exists('settings_button_icon')) icon = this.add.image(548, y, 'settings_button_icon').setDisplaySize(34, 34);
        else {
            icon = this.add.graphics(); icon.lineStyle(2, 0x496780, 1); icon.strokeCircle(548, y, 8); icon.strokeCircle(548, y, 3);
            for (let i = 0; i < 8; i += 1) { const a = i * Math.PI / 4; icon.lineBetween(548 + Math.cos(a) * 10, y + Math.sin(a) * 10, 548 + Math.cos(a) * 14, y + Math.sin(a) * 14); }
        }
        this.uiObjects.push(icon);
        const settingsSize = Math.max(76, logicalTouchTarget(this));
        const settingsZone = this.add.zone(548, y, settingsSize, settingsSize).setInteractive({ useHandCursor: true }).setName('home-settings');
        settingsZone.on('pointerup', () => this.openSettings()); this.uiObjects.push(settingsZone);
    }

    measureHeroTitle(value) {
        const text = this.add.text(0, 0, value, {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: this.homeFont(18),
            fontStyle: 'bold',
            color: '#315f92',
        });
        const fits = fitTextToWidth(this, text, 500, { maxCss: 18, minCss: 16 });
        if (!fits) text.setWordWrapWidth?.(500);
        const height = Math.max(1, Number(text.height) || 1);
        const lineCount = Math.max(1, wrappedTextLines(text).length);
        const singleLineHeight = Math.max(1, height / lineCount);
        text.destroy?.();
        return {
            height,
            lineCount,
            // Preserve the normal one-line hero geometry. Wrapped titles only
            // add their extra lines plus a small readable gap before status.
            extra: lineCount > 1 ? Math.max(0, Math.ceil(height - singleLineHeight + 8)) : 0,
        };
    }

    drawHero() {
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        const fullTitle = selected ? selected.title : 'Все пазлы решены';
        const measuredTitle = this.measureHeroTitle(fullTitle);
        const layout = createHomeLayout(
            this.sceneHeight,
            logicalTouchTarget(this),
            this.progression.puzzles.length,
            this.listPage ?? 0,
            measuredTitle.extra,
        );
        this.homeLayout = layout;
        this.heroExtraHeight = layout.heroExtraHeight;
        const hero = layout.hero;
        const tagline = this.homeText(305, 118, 'Собери слова. Открой историю.', 22, { fontStyle: 'bold', color: SHELL_COLORS.text });
        fitTextToWidth(this, tagline, 560, { maxCss: 22, minCss: 17 });
        this.selectionObjects.push(tagline);
        this.selectionObjects.push(this.homeText(305, 158, `Решено ${this.progression.solved} из ${this.progression.total}`, 16, { color: SHELL_COLORS.muted }));
        const inventory = this.repository.getProfile().inventory;
        this.selectionObjects.push(this.homeText(305, 188, `Подсказки ${inventory.hints}     Проверки ${inventory.reviews}`, 12, { color: SHELL_COLORS.subtle }));
        const card = drawPanel(this, hero.x, hero.y, hero.width, hero.height, { fill: 0xffffff, radius: 20, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 });
        this.selectionObjects.push(card);
        const topic = selected
            ? (selected.isTutorial ? 'ОБУЧЕНИЕ' : `${selected.topicTitle.toUpperCase()} · УРОВЕНЬ ${selected.order}`)
            : 'КАМПАНИЯ ЗАВЕРШЕНА';
        this.selectionObjects.push(this.homeText(305, hero.topicY, topic, 12, { fontStyle: 'bold', color: SHELL_COLORS.muted, letterSpacing: 0.6 }));
        const title = this.homeText(305, hero.titleTop, fullTitle, 18, {
            fontStyle: 'bold', color: '#315f92',
        }, 0.5, 0);
        title.setName?.('home-hero-title');
        title.setData?.('fullText', fullTitle);
        title.setData?.('lineCount', measuredTitle.lineCount);
        if (!fitTextToWidth(this, title, 500, { maxCss: 18, minCss: 16 })) title.setWordWrapWidth?.(500);
        this.selectionObjects.push(title);
        const attempt = selected ? this.repository.getAttempt(selected.id) : null;
        const status = this.homeText(305, hero.statusY, selected?.completed ? 'Пазл пройден · можно повторить' : (attempt ? 'Есть сохранённая попытка' : 'Готовы продолжить?'), 14, {
            color: SHELL_COLORS.muted,
        });
        status.setName?.('home-hero-status');
        this.selectionObjects.push(status);
        this.selectionObjects.push(this.homeText(305, hero.labelY, this.progression.current ? 'ВЫБЕРИТЕ ОТКРЫТЫЙ ПАЗЛ' : 'ПОЗДРАВЛЯЕМ · ПРОЙДЕНЫ ВСЕ ПАЗЛЫ', 12, {
            fontStyle: 'bold', color: SHELL_COLORS.subtle, letterSpacing: 1,
        }));
    }

    drawDailyTools() {
        const daily = this.dailyService.getToday();
        const controls = [
            { label: daily.completed ? 'ДЕНЬ ✓' : 'ДЕНЬ', name: 'daily', icon: 'daily_card', press: () => this.openDaily() },
            { label: 'СТАТИСТИКА', name: 'stats', icon: 'StatisticButtonIcon', press: () => this.openStatistics() },
            { label: 'МАГАЗИН', name: 'shop', icon: 'shop', press: () => this.openShop() },
        ];
        const layout = this.homeLayout ?? createHomeLayout(
            this.sceneHeight,
            logicalTouchTarget(this),
            this.progression.puzzles.length,
            this.listPage ?? 0,
            this.heroExtraHeight ?? 0,
        );
        controls.forEach(({ label, name, icon: iconKey, press }, index) => {
            const x = layout.utilityCenters[index], y = layout.utilityY, target = layout.utilityTarget;
            const panel = drawPanel(this, x, y, 168, target, { fill: 0xf8fafc, radius: 16, strokeColor: SHELL_COLORS.outline, strokeAlpha: 1 });
            const icon = this.textures.exists(iconKey) ? this.add.image(x - 57, y, iconKey) : null;
            if (icon && name === 'daily') icon.setDisplaySize(38, 29);
            else if (icon) icon.setDisplaySize(30, 30);
            const text = this.homeText(x, y, label, 12, { fontStyle: 'bold', color: '#315f92' });
            if (icon) text.setX?.(x + 10);
            const zone = this.add.zone(x, y, 168, target).setInteractive({ useHandCursor: true });
            zone.setName?.(`home-${name}`);
            zone.on('pointerup', press);
            this.selectionObjects.push(panel, text, zone);
            if (icon) this.selectionObjects.push(icon);
        });
    }

    drawTutorialCard() { /* selected-puzzle hero now contains the primary context */ }

    drawPuzzleList() {
        const puzzles = this.selectedTopic === 'all' ? this.progression.puzzles
            : (this.progression.topics.find(({ id }) => id === this.selectedTopic)?.puzzles ?? []);
        const layout = createHomeLayout(
            this.sceneHeight,
            logicalTouchTarget(this),
            puzzles.length,
            this.listPage ?? 0,
            this.homeLayout?.heroExtraHeight ?? this.heroExtraHeight ?? 0,
        );
        this.homeLayout = layout;
        const visibleCount = layout.visibleCount;
        const maxPage = layout.maxPage;
        this.listPage = layout.page;
        const pitch = layout.pitch;
        const firstIndex = this.listPage * visibleCount;
        const shown = puzzles.slice(firstIndex, firstIndex + visibleCount);
        for (let index = 0; index < shown.length; index += 1) {
            const puzzle = shown[index];
            const y = layout.listTop + index * pitch;
            const selected = puzzle.id === this.selectedPuzzleId;
            const fill = selected ? 0xe6f1ff : (puzzle.locked ? 0xf1f4f7 : 0xffffff);
            const panel = drawPanel(this, 305, y, 550, pitch - 4, {
                fill, radius: 13, strokeColor: selected ? 0x5c86b8 : SHELL_COLORS.outline,
                strokeAlpha: 1, lineWidth: selected ? 3 : 1,
            });
            const color = puzzle.locked ? '#5b6d82' : (puzzle.completed ? '#276754' : (puzzle.current ? '#245fae' : '#405870'));
            const prefix = puzzle.isTutorial ? 'ОБУЧЕНИЕ' : puzzle.topicTitle.toUpperCase();
            const baseState = puzzle.completed ? 'Решён' : (puzzle.locked ? 'Закрыт' : (puzzle.current ? 'Доступен' : 'Открыт'));
            const state = selected ? `${baseState} · Выбран` : baseState;
            const titleY = y - layout.rowHeight * 0.17;
            const detailY = y + layout.rowHeight * 0.24;
            const hasLock = puzzle.locked && this.textures.exists('Lock');
            const hasCheck = !selected && puzzle.completed && this.textures.exists('checkmark');
            if (hasLock) this.uiObjects.push(this.add.image(43, y, 'Lock').setDisplaySize(22, 22));
            else if (hasCheck) this.uiObjects.push(this.add.image(43, y, 'checkmark').setDisplaySize(22, 22));
            else {
                const marker = selected ? '▶' : (puzzle.completed ? '✓' : (puzzle.current ? '●' : (puzzle.locked ? '×' : '○')));
                this.uiObjects.push(this.homeText(43, titleY, marker, 14, { fontStyle: 'bold', color }));
            }
            const main = this.homeText(64, titleY, puzzle.title, 16, {
                fontStyle: selected ? 'bold' : 'normal', color,
            }, 0, 0.5);
            main.setName?.(`home-list-title:${puzzle.id}`);
            ellipsizeTextToWidth(this, main, 500, { maxCss: 16, minCss: 14 });
            const detail = this.homeText(64, detailY, `${prefix} · ${state}`, 12, { color: SHELL_COLORS.subtle }, 0, 0.5);
            detail.setName?.(`home-list-detail:${puzzle.id}`);
            ellipsizeTextToWidth(this, detail, 500, { maxCss: 12, minCss: 12 });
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
            this.uiObjects.push(this.homeText(305, pagerY + 23, `${firstIndex + 1}–${Math.min(firstIndex + visibleCount, puzzles.length)} из ${puzzles.length}`, 12, { color: SHELL_COLORS.muted }));
            for (const [direction, x] of [['prev', 224], ['next', 386]]) {
                const enabled = direction === 'prev' ? this.listPage > 0 : this.listPage < maxPage;
                const label = direction === 'prev' ? '‹' : '›';
                const button = this.add.graphics(); button.fillStyle(enabled ? 0xe6eef8 : 0xf3f6f9, 1); button.fillRoundedRect(x - 36, pagerY - 36, 72, 72, 16); button.lineStyle(1, SHELL_COLORS.outline, 1); button.strokeRoundedRect(x - 36, pagerY - 36, 72, 72, 16); this.uiObjects.push(button);
                this.uiObjects.push(this.homeText(x, pagerY - 1, label, 22, { fontStyle: 'bold', color: enabled ? '#356aa7' : '#718096' }));
                const zone = this.add.zone(x, pagerY, 76, 76).setInteractive({ useHandCursor: enabled }).setName(`home-page-${direction}`);
                zone.on('pointerup', () => { if (enabled) { this.listPage += direction === 'next' ? 1 : -1; this.refreshHome(); } }); this.uiObjects.push(zone);
            }
        }
    }

    drawPrimaryAction() {
        const selected = this.progression.getPuzzle(this.selectedPuzzleId);
        const hasAttempt = Boolean(selected && this.repository.getAttempt(selected.id));
        const action = createHomePrimaryAction(selected, hasAttempt);
        const layout = this.homeLayout ?? createHomeLayout(this.sceneHeight, logicalTouchTarget(this), this.progression.puzzles.length, this.listPage ?? 0);
        const button = drawButton(this, {
            ...layout.primary, label: action.label, fontSize: this.homeFont(18),
            iconKey: 'play', onPress: () => this.openGame(),
        });
        button.text.setName?.('home-cta');
        if (!fitTextToWidth(this, button.text, layout.primary.width - 48, { maxCss: 18, minCss: 16 }) && action.context) {
            button.text.setText(action.action);
            fitTextToWidth(this, button.text, layout.primary.width - 48, { maxCss: 18, minCss: 16 });
        }
        button.zone.setName?.('home-primary');
        this.selectionObjects.push(button.graphics, button.text, button.zone);
        if (button.sprite) this.selectionObjects.push(button.sprite);
        if (button.iconBacking) this.selectionObjects.push(button.iconBacking);
        if (button.icon) this.selectionObjects.push(button.icon);
    }

    drawFooter() {
        this.uiObjects.push(this.homeText(305, this.sceneHeight - 22, 'Только открытые пазлы · прогресс сохраняется', 12, { color: SHELL_COLORS.subtle }));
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
        this.modalObjects.push(this.homeText(cx, cy - 160, 'Настройки', 24, { fontStyle: 'bold', color: SHELL_COLORS.text }).setDepth(1002));
        const settings = this.repository.getSettings();
        const toggles = [['sound', 'Звуковые эффекты'], ['music', 'Музыка'], ['reducedMotion', 'Уменьшить анимацию']];
        toggles.forEach(([key, label], index) => {
            const y = cy - 82 + index * 82;
            this.modalObjects.push(this.homeText(120, y, label, 16, { color: SHELL_COLORS.text }, 0, 0.5).setDepth(1002));
            const toggle = this.add.zone(492, y, 120, Math.max(72, logicalTouchTarget(this))).setInteractive({ useHandCursor: true }).setDepth(1004);
            toggle.setName?.(`setting:${key}`);
            let switchObjects = [];
            const renderSwitch = () => {
                const g = this.add.graphics().setDepth(1002);
                g.fillStyle(settings[key] ? 0x3b9b7a : 0xe1e7ee, 1); g.fillRoundedRect(445, y - 18, 92, 36, 18);
                g.fillStyle(0xffffff, 1); g.fillCircle(settings[key] ? 517 : 465, y, 14);
                const value = this.homeText(493, y, settings[key] ? 'ВКЛ' : 'ВЫКЛ', 12, { fontStyle: 'bold', color: settings[key] ? '#ffffff' : '#62758b' }).setDepth(1003);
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
        const close = drawButton(this, { x: cx, y: cy + 164, width: 280, height: Math.max(72, logicalTouchTarget(this)), label: 'Закрыть', secondary: true, fontSize: this.homeFont(18), onPress: () => this.closeSettings() });
        close.graphics.setDepth(1002); close.sprite?.setDepth(1002); close.text.setDepth(1003); close.zone.setDepth(1004);
        this.modalObjects.push(close.graphics, close.text, close.zone); if (close.sprite) this.modalObjects.push(close.sprite); if (close.iconBacking) this.modalObjects.push(close.iconBacking); if (close.icon) this.modalObjects.push(close.icon);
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
        this.modalObjects.push(this.homeText(cx, cy - 205, 'Статистика', 24, { fontStyle: 'bold', color: SHELL_COLORS.text }));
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
        lines.forEach((line, index) => this.modalObjects.push(this.homeText(100, cy - 135 + index * 45, line, 16, { color: SHELL_COLORS.text }, 0, 0.5)));
        const close = drawButton(this, { x: cx, y: cy + 210, width: 300, height: logicalTouchTarget(this), label: 'Закрыть', secondary: true, fontSize: this.homeFont(18), onPress: () => this.closeUtilityModal() });
        close.zone.setName?.('utility-close');
        this.modalObjects.push(close.graphics, close.text, close.zone); if (close.sprite) this.modalObjects.push(close.sprite); if (close.iconBacking) this.modalObjects.push(close.iconBacking); if (close.icon) this.modalObjects.push(close.icon);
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
        this.modalObjects.push(this.homeText(cx, cy - 190, 'Магазин за монеты', 24, { fontStyle: 'bold', color: SHELL_COLORS.text }));
        const offers = this.shopService.list();
        offers.forEach((offer, index) => {
            const y = cy - 95 + index * 90;
            this.modalObjects.push(this.homeText(120, y, `${offer.label} · ${offer.unitPrice} монет`, 16, { color: SHELL_COLORS.text }, 0, 0.5));
            const buy = drawButton(this, { x: 475, y, width: 145, height: logicalTouchTarget(this), label: 'Купить', fontSize: this.homeFont(16), onPress: () => this.buyShopOffer(offer.item) });
            buy.zone.setName?.(`shop-buy:${offer.item}`);
            this.modalObjects.push(buy.graphics, buy.text, buy.zone); if (buy.sprite) this.modalObjects.push(buy.sprite); if (buy.iconBacking) this.modalObjects.push(buy.iconBacking); if (buy.icon) this.modalObjects.push(buy.icon);
        });
        this.modalObjects.push(this.homeText(cx, cy + 145, message ?? `Баланс: ${this.repository.getProfile().coins} монет`, 14, {
            color: message ? '#bd4e4e' : '#9a6a12',
        }));
        const close = drawButton(this, { x: cx, y: cy + 210, width: 300, height: logicalTouchTarget(this), label: 'Закрыть', secondary: true, fontSize: this.homeFont(18), onPress: () => this.closeUtilityModal() });
        close.zone.setName?.('utility-close');
        this.modalObjects.push(close.graphics, close.text, close.zone); if (close.sprite) this.modalObjects.push(close.sprite); if (close.iconBacking) this.modalObjects.push(close.iconBacking); if (close.icon) this.modalObjects.push(close.icon);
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
        if (this.transitionStarted || this.modalOpen) return;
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

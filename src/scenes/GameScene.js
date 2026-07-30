// src/scenes/GameScene.js
import Phaser from 'phaser';
import { devLog } from '../utils/logger.js';
import { HeaderUI } from '../components/HeaderUI.js';
import { VictoryModal } from '../components/VictoryModal.js';
import { BonusChestModal } from '../components/BonusChestModal.js';
import { StoryModal } from '../components/StoryModal.js';
import { AdRewardModal } from '../components/AdRewardModal.js';
import { DailyQuestsModal } from '../components/DailyQuestsModal.js';
import { SmartRewardedModal } from '../components/SmartRewardedModal.js';
import { CrosswordGrid } from '../components/CrosswordGrid.js';
import { WordWheel } from '../components/WordWheel.js';
import { getChapterInfo } from '../data/campaign-chapters.js';
import { soundManager } from '../utils/SoundManager.js';
import { YandexManager } from '../managers/YandexManager.js';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';
import { DailyQuestsManager } from '../managers/DailyQuestsManager.js';
import { TUTORIAL_LEVELS } from './TutorialLevels.js';
import { InputController } from '../controllers/InputController.js';
import { LevelWorkerManager } from '../controllers/LevelWorkerManager.js';
import { VictoryFX } from '../fx/VictoryFX.js';
import { economy, progress, daily, settings, purchases, eventBus } from '../repositories/index.js';

export class GameScene extends Phaser.Scene {
    constructor() {
        super({ key: 'GameScene' });
        this.isCleanedUp = false;
        this.onCoinsUpdatedHandler = null;
        this.debugPanel = null;
        this.isProcessing = false; // защита от двойных кликов
    }

    init(data) {
        const playerData = this.registry.get('playerData') || {};
        const savedLevelIndex = playerData.currentLevel !== undefined ? playerData.currentLevel - 1 : progress.getCurrentLevel() - 1;

        this.currentLevelIndex = data?.levelIndex ?? savedLevelIndex;
        this.isLevelAlreadyPassed = this.currentLevelIndex < savedLevelIndex;
        this.hintsUsedOnLevel = 0;
        this.comboCount = 0;
        this.isCleanedUp = false;
        this.isProcessing = false;
    }

    create() {
        const { width, height } = this.cameras.main;
        this.levelStartTime = Date.now();

        YandexManager.getInstance().startGameplay();
        AnalyticsManager.logLevelStart(this.currentLevelIndex, this.currentLevelIndex < 2);
        this.events.once('shutdown', this.cleanup, this);
        // ✅ ИСПРАВЛЕНО: notifyReady() уже вызывается один раз в MenuScene.create() (см. комментарий
        // там же). Здесь он вызывался повторно при КАЖДОМ старте/рестарте уровня — избыточно и
        // противоречит собственному комментарию в MenuScene о "единственном месте вызова".
        soundManager.playBackgroundMusic('bgm_theme');

        this.onCoinsUpdatedHandler = (coins) => this.onCoinsUpdated(coins);
        eventBus.on('coinsUpdated', this.onCoinsUpdatedHandler);

        this.events.on('show-smart-rewarded', (reason) => {
            this.showSmartRewardedModal(reason);
        });

        this.add.image(width / 2, height / 2, 'background').setDisplaySize(width, height);

        this.crosswordGrid = new CrosswordGrid(this);
        this.wordWheel = new WordWheel(this, {
            onWordChange: (word) => {},
            onWordSubmit: (word) => this.checkAssembledWord(word)
        });
        this.victoryFX = new VictoryFX(this);

        this.headerUI = new HeaderUI(this, {
            onHome: () => {
                YandexManager.getInstance().stopGameplay();
                this.scene.start('MapScene');
            },
            onShuffle: () => this.wordWheel.shuffle(),
            onHint: () => this.useHint(),
            onTargetHint: () => this.useTargetHint()
        });
        this.updateCoinsUI();

        this.victoryModal = new VictoryModal(this, { 
            onNext: () => {
                devLog('🔄 [GameScene] VictoryModal вызвал onNext, текущий уровень:', this.currentLevelIndex);
                this.loadNextLevel();
            }
        });

        const groupedDict = this.cache.json.get('grouped_dictionary') || {};
        const allWords = [];
        for (const len in groupedDict) {
            if (Array.isArray(groupedDict[len])) {
                allWords.push(...groupedDict[len]);
            }
        }
        this.dictSet = new Set(allWords.map(w => w.toUpperCase()));
        this.dictData = groupedDict;

        this.foundWords = new Set();
        this.bonusWordsSet = new Set(progress.getBonusWords());

        this.bonusChestModal = new BonusChestModal(this);
        this.bonusChestModal.createUI(65, height - 350, this.bonusWordsSet);
        this.createQuestButton(65, height - 280);

        const chapter = getChapterInfo(this.currentLevelIndex);
        const chapterTitle = chapter ? chapter.title : 'Неизвестная глава';
        this.add.text(width / 2, 80, `${chapterTitle} | Уровень ${this.currentLevelIndex + 1}`, {
            fontSize: '18px', fontStyle: 'bold', color: '#f1c40f', stroke: '#1a252f', strokeThickness: 3
        }).setOrigin(0.5);

        this.inputController = new InputController(this, this.wordWheel, (word) => this.checkAssembledWord(word));

        this.workerManager = new LevelWorkerManager(this.dictData, {
            onGenerated: (data) => this.applyLevelData(data),
            onFallback: () => this.applyFallbackLevel()
        });

        if (chapter?.storyText) {
            this.storyModal = new StoryModal(this);
            this.storyModal.show(this.currentLevelIndex, () => { this.storyModal = null; });
            AnalyticsManager.logStoryUnlocked(Math.floor(this.currentLevelIndex / 8) + 1, this.currentLevelIndex, chapter.artifact);
        }

        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            this.loadDebugPanel();
        }

        if (this.currentLevelIndex < TUTORIAL_LEVELS.length) {
            devLog(`🎓 [GameScene] Загрузка обучающего уровня #${this.currentLevelIndex + 1}`);
            this.applyLevelData(TUTORIAL_LEVELS[this.currentLevelIndex]);
        } else {
            this.showLoadingSpinner();
            this.workerManager.requestLevel(this.currentLevelIndex);
        }
    }

    async loadDebugPanel() {
        try {
            const { DebugPanel } = await import('../components/DebugPanel.js');
            this.debugPanel = new DebugPanel(this);
        } catch (error) {
            console.warn('⚠️ [GameScene] Не удалось загрузить DebugPanel:', error);
        }
    }

    createQuestButton(x, y) {
        const btnBg = this.add.circle(x, y, 25, 0x2c3e50).setInteractive({ useHandCursor: true });
        this.add.text(x, y, '📜', { fontSize: '24px' }).setOrigin(0.5);
        this.questBadge = this.add.circle(x + 18, y - 18, 8, 0xe74c3c).setVisible(false);

        btnBg.on('pointerdown', () => {
            soundManager.playClick?.();
            if (!this.dailyQuestsModal) {
                this.dailyQuestsModal = new DailyQuestsModal(this, {
                    onRewardClaimed: (coins) => this.addCoins(coins)
                });
            }
            this.dailyQuestsModal.show();
        });
        this.updateQuestBadge();
    }

    updateQuestBadge() {
        try {
            const quests = DailyQuestsManager.getInstance().getQuests();
            const hasClaimable = quests.some(q => q.progress >= q.maxProgress && !q.claimed);
            if (this.questBadge) this.questBadge.setVisible(hasClaimable);
        } catch (e) {
            if (this.questBadge) this.questBadge.setVisible(false);
        }
    }

    applyLevelData(generated) {
        this.hideLoadingSpinner();
        if (!generated) return this.applyFallbackLevel();

        this.letters = generated.letters || generated.letterPool || ['К', 'О', 'Т'];
        this.isCurrentFallback = Boolean(generated.isFallback);

        if (generated.wordsConfig) {
            this.wordsConfig = generated.wordsConfig.map(w => ({
                word: w.word.toUpperCase(), row: w.startRow !== undefined ? w.startRow : w.row, col: w.startCol !== undefined ? w.startCol : w.col, dir: w.isHorizontal !== undefined ? (w.isHorizontal ? 'H' : 'V') : w.dir
            }));
        } else if (generated.words) {
            this.wordsConfig = generated.words.map(w => ({
                word: w.word.toUpperCase(), row: w.startRow, col: w.startCol, dir: w.direction === 'horizontal' ? 'H' : 'V'
            }));
        }

        this.wordsToFind = this.wordsConfig.map(w => w.word);
        this.masterWord = generated.masterWord || this.wordsToFind[0] || '';
        progress.recordMasterWord(this.masterWord);

        this.crosswordGrid.create(this.wordsConfig);
        this.wordWheel.create(this.letters);
    }

    applyFallbackLevel() {
        this.hideLoadingSpinner();
        this.isCurrentFallback = true;
        this.wordsToFind = ['КОТ', 'ТОК'];
        this.letters = ['К', 'О', 'Т'];
        this.wordsConfig = [{ word: 'КОТ', row: 0, col: 0, dir: 'H' }, { word: 'ТОК', row: 0, col: 2, dir: 'V' }];
        this.masterWord = 'КОТ';
        progress.recordMasterWord(this.masterWord);

        this.crosswordGrid.create(this.wordsConfig);
        this.wordWheel.create(this.letters);
    }

    canBeFormedFromLetters(word, letterPool) {
        if (!letterPool) return false;
        const poolCopy = [...letterPool.map(l => l.toUpperCase())];
        for (const char of word.toUpperCase()) {
            const index = poolCopy.indexOf(char);
            if (index === -1) return false;
            poolCopy.splice(index, 1);
        }
        return true;
    }

    getAllGridCells() {
        if (!this.crosswordGrid?.cellMatrix) return [];
        if (this.crosswordGrid.cellMatrix instanceof Map) return Array.from(this.crosswordGrid.cellMatrix.values());
        if (Array.isArray(this.crosswordGrid.cellMatrix)) return this.crosswordGrid.cellMatrix.flat();
        return [];
    }

    checkAssembledWord(word) {
        if (!word || word.length < 3) return;
        const upperWord = word.toUpperCase();
    
        if (this.foundWords.has(upperWord)) {
            this.showToast('Уже найдено!');
            if (this.inputController) this.inputController.onFail();
            this.resetWordCombo();
            return;
        }
    
        if (this.wordsToFind?.includes(upperWord)) {
            this.foundWords.add(upperWord);
            this.crosswordGrid.revealWord(upperWord, this.time, this.tweens);
            if (this.inputController) this.inputController.onSuccess();
            this.registerWordCombo();
    
            const totalLettersDelay = upperWord.length * 90 + 200;
            this.time.delayedCall(totalLettersDelay, () => {
                if (this.crosswordGrid.isFullySolved()) {
                    this.onLevelComplete();
                }
            });
            return;
        }

        if (this.dictSet?.has(upperWord) && this.canBeFormedFromLetters(upperWord, this.letters)) {
            if (!this.bonusWordsSet.has(upperWord)) {
                this.bonusWordsSet.add(upperWord);
                progress.addBonusWord(upperWord);
                this.showToast(`🌟 Бонусное слово: ${upperWord}!`);
                if (this.bonusChestModal) this.bonusChestModal.updateCount(this.bonusWordsSet.size);
                if (this.inputController) this.inputController.onSuccess();
            } else {
                this.showToast('Бонусное слово уже собрано!');
                if (this.inputController) this.inputController.onFail();
            }
        } else {
            this.showToast('Нет такого слова');
            if (this.inputController) this.inputController.onFail();
            this.resetWordCombo();
        }
    }

    registerWordCombo() { 
        this.comboCount++; 
        if (this.comboCount >= 2) this.playComboEffects(this.comboCount); 
    }
    
    resetWordCombo() { 
        this.comboCount = 0; 
    }

    playComboEffects(combo) {
        const { width, height } = this.cameras.main;
        const comboTitles = { 2: '🔥 ОТЛИЧНО! x2', 3: '⚡ СУПЕР! x3', 4: '🌟 ОГОНЬ! x4', 5: '👑 НЕВЕРОЯТНО! x5' };
        const titleText = comboTitles[Math.min(combo, 5)] || `💥 КОМБО x${combo}!`;
        const color = combo >= 4 ? '#e74c3c' : (combo === 3 ? '#f1c40f' : '#2ecc71');

        const comboText = this.add.text(width / 2, height / 2 - 80, titleText, { fontSize: `${28 + Math.min(combo * 3, 16)}px`, fontStyle: 'bold', color: color, stroke: '#000000', strokeThickness: 5 }).setOrigin(0.5).setDepth(250).setScale(0.2);

        this.tweens.add({
            targets: comboText, scale: 1.2, y: height / 2 - 120, duration: 300, ease: 'Back.out',
            onComplete: () => { this.tweens.add({ targets: comboText, scale: 1.0, alpha: 0, y: height / 2 - 160, duration: 500, delay: 200, ease: 'Power2', onComplete: () => comboText.destroy() }); }
        });

        if (combo >= 3) this.cameras.main.shake(150, 0.005 * Math.min(combo, 5));
        if (soundManager?.playSound) soundManager.playSound('word_success', { rate: 1.0 + Math.min((combo - 1) * 0.15, 0.8) });
    }

    useHint() {
        // ✅ Защита от двойных кликов
        if (this.isProcessing) return;
        this.isProcessing = true;

        const HINT_COST = 10;
        if (this.getCoins() < HINT_COST) {
            this.isProcessing = false;
            return this.showSmartRewardedModal('no_coins');
        }

        const revealedCell = this.crosswordGrid.revealRandomLetter();
        if (!revealedCell) {
            this.isProcessing = false;
            return this.showToast('Все буквы уже открыты!');
        }

        this.spendCoins(HINT_COST);
        this.hintsUsedOnLevel++;

        // ✅ try/finally: аналитика и трекинг квестов не должны иметь возможность оставить
        // isProcessing навсегда заблокированным, если вдруг бросят исключение.
        try {
            AnalyticsManager.logHintUsed('random_letter', this.currentLevelIndex);
            DailyQuestsManager.trackEvent('use_hint');
            this.updateQuestBadge();
        } catch (e) {
            console.warn('[GameScene] Ошибка при трекинге использования подсказки:', e);
        } finally {
            this.isProcessing = false;
        }

        if (this.crosswordGrid.isFullySolved()) {
            this.time.delayedCall(400, () => this.onLevelComplete());
        }
    }

    useTargetHint() {
        // ✅ Защита от двойных кликов
        if (this.isProcessing) return;
        this.isProcessing = true;

        const TARGET_HINT_COST = 20;
        if (this.getCoins() < TARGET_HINT_COST) {
            this.isProcessing = false;
            return this.showSmartRewardedModal('no_coins');
        }

        this.showToast('👆 Нажмите на закрытую ячейку!');
        this.crosswordGrid.enableTargetSelectionMode((selectedCell) => {
            if (!selectedCell) {
                this.isProcessing = false;
                return;
            }

            this.spendCoins(TARGET_HINT_COST);
            this.hintsUsedOnLevel++;

            try {
                AnalyticsManager.logHintUsed('target_letter', this.currentLevelIndex);
                DailyQuestsManager.trackEvent('use_hint');
                this.updateQuestBadge();
            } catch (e) {
                console.warn('[GameScene] Ошибка при трекинге использования подсказки:', e);
            } finally {
                this.isProcessing = false;
            }

            if (this.crosswordGrid.isFullySolved()) {
                this.time.delayedCall(400, () => this.onLevelComplete());
            }
        });
    }

    showSmartRewardedModal(reason = 'fail_streak') {
        if (this.smartRewardedModal) this.smartRewardedModal.destroy();
        this.smartRewardedModal = new SmartRewardedModal(this, { 
            onSuccess: () => { 
                this.smartRewardedModal = null; 
                // ✅ Снимаем блокировку после успешного просмотра
                this.isProcessing = false;
            }, 
            onClose: () => { 
                this.smartRewardedModal = null; 
                // ✅ Снимаем блокировку при закрытии
                this.isProcessing = false;
            } 
        });
        this.smartRewardedModal.show(reason);
    }

    async onLevelComplete() {
        this.input.enabled = false;
        const durationSec = Math.round((Date.now() - (this.levelStartTime || Date.now())) / 1000);
        const reward = this.isLevelAlreadyPassed ? 0 : 25;

        DailyQuestsManager.trackEvent('level_complete');
        this.updateQuestBadge();

        if (reward > 0) {
            this.addCoins(reward);
            this.victoryFX.spawnCoinFlyFX();
            AnalyticsManager.logCoinTransaction('earned', reward, 'level_complete');
        }

        const playerData = this.registry.get('playerData') || {};
        if (this.currentLevelIndex >= (playerData.currentLevel ? playerData.currentLevel - 1 : 0)) {
            playerData.currentLevel = this.currentLevelIndex + 1;
        }
        this.registry.set('playerData', playerData);
        progress.completeLevel(this.currentLevelIndex);

        const yandexManager = YandexManager.getInstance();
        await yandexManager.saveData();
        
        devLog(`🏆 [GameScene] Отправка счета ${playerData.currentLevel} в лидерборд level_score`);
        yandexManager.setLeaderboardScore('level_score', playerData.currentLevel);

        AnalyticsManager.logLevelComplete(this.currentLevelIndex, durationSec, this.hintsUsedOnLevel, this.isCurrentFallback);
        // ✅ Событие для трекинга количества пройденных уровней за сессию (используется в
        // main.js для корректного вызова AnalyticsManager.logSessionEnd(duration, levelsCompleted))
        eventBus.emit('levelCompleted', { levelIndex: this.currentLevelIndex });
        yandexManager.stopGameplay();

        this.victoryFX.playVictoryJuice(this.getAllGridCells(), () => {
            this.input.enabled = true;
            if (this.victoryModal) this.victoryModal.show(this.currentLevelIndex, reward);
        });
    }

    getCoins() { return economy.getCoins(); }
    addCoins(amount) { economy.addCoins(amount); }
    // ✅ ИСПРАВЛЕНО: economy.addCoins() намеренно отклоняет amount <= 0 (это защита от порчи
    // данных), поэтому списание стоимости подсказок должно идти через spendCoins(), а не через
    // addCoins(-cost). Раньше вызовы addCoins(-HINT_COST) молча ничего не списывали — подсказки
    // фактически были бесплатными.
    spendCoins(amount) { return economy.spendCoins(amount); }

    onCoinsUpdated(coins) {
        const playerData = this.registry.get('playerData') || {};
        playerData.coins = coins;
        this.registry.set('playerData', playerData);
        this.updateCoinsUI();
    }

    updateCoinsUI() { if (this.headerUI) this.headerUI.updateCoins(this.getCoins()); }

    loadNextLevel() {
        const nextLevelIndex = this.currentLevelIndex + 1;
        if (this.currentLevelIndex < TUTORIAL_LEVELS.length) {
            this.scene.restart({ levelIndex: nextLevelIndex });
            return;
        }
        this.scene.pause();
        YandexManager.getInstance().showFullscreenAd(() => {
            this.scene.resume();
            this.scene.restart({ levelIndex: nextLevelIndex });
        });
    }

    showToast(message) {
        const { width } = this.cameras.main;
        const toast = this.add.text(width / 2, 120, message, { fontSize: '16px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#2c3e50', padding: { x: 16, y: 8 } }).setOrigin(0.5).setDepth(200);
        this.tweens.add({ targets: toast, y: 95, alpha: 0, duration: 1200, ease: 'Power2', onComplete: () => toast.destroy() });
    }

    showLoadingSpinner() {
        if (!this.loadingText) {
            const { width, height } = this.cameras.main;
            this.loadingText = this.add.text(width / 2, height / 2 - 50, 'Загрузка уровня...', { fontSize: '20px', fontStyle: 'bold', color: '#f1c40f' }).setOrigin(0.5).setDepth(300);
        }
        this.loadingText.setVisible(true);
    }

    hideLoadingSpinner() { if (this.loadingText) this.loadingText.setVisible(false); }

    cleanup() {
        if (this.isCleanedUp) return;
        this.isCleanedUp = true;

        // Отписываемся от событий
        if (this.onCoinsUpdatedHandler) {
            eventBus.off('coinsUpdated', this.onCoinsUpdatedHandler);
            this.onCoinsUpdatedHandler = null;
        }
        this.events.off('show-smart-rewarded');

        // Отключаем интерактивность
        if (this.crosswordGrid) {
            this.crosswordGrid.disableTargetSelectionMode();
        }

        // Убиваем все твины и таймеры
        this.tweens.killAll();
        this.time.removeAllEvents();

        // Уничтожаем менеджеры
        if (this.workerManager) { 
            this.workerManager.destroy(); 
            this.workerManager = null; 
        }
        if (this.inputController) { 
            this.inputController.destroy(); 
            this.inputController = null; 
        }

        // Уничтожаем компоненты через destroySafe
        const destroySafe = (item) => { 
            if (!item) return; 
            if (typeof item.destroy === 'function') {
                item.destroy(); 
            } else if (typeof item.close === 'function') {
                item.close(); 
            } else if (typeof item.closeModal === 'function') {
                item.closeModal(); 
            } else if (typeof item.hide === 'function') {
                item.hide(); 
            }
        };

        destroySafe(this.victoryModal);
        this.victoryModal = null;

        destroySafe(this.bonusChestModal);
        this.bonusChestModal = null;

        destroySafe(this.dailyQuestsModal);
        this.dailyQuestsModal = null;

        destroySafe(this.adRewardModal);
        this.adRewardModal = null;

        destroySafe(this.smartRewardedModal);
        this.smartRewardedModal = null;

        destroySafe(this.storyModal);
        this.storyModal = null;

        destroySafe(this.debugPanel);
        this.debugPanel = null;

        destroySafe(this.crosswordGrid);
        this.crosswordGrid = null;

        destroySafe(this.wordWheel);
        this.wordWheel = null;

        // Очищаем ссылки на UI
        this.headerUI = null;

        // Отписываемся от shutdown
        this.events.off('shutdown', this.cleanup, this);
    }
}
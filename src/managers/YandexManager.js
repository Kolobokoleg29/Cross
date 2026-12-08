// src/managers/YandexManager.js
import { AnalyticsManager } from './AnalyticsManager.js';
import { eventBus } from '../repositories/EventBus.js';
import { devLog } from '../utils/logger.js';
import { productInviteText, productShareText } from '../game/crosswordBrand.js';

export class YandexManager {
    static instance = null;

    static PRODUCT_COINS = {
        'coin_pack_small': 100,
        'coin_pack_medium': 300,
        'coin_pack_large': 1000
    };

    // ===== Внедряемые зависимости =====
    _economy = null;
    _progress = null;
    _daily = null;
    _settings = null;
    _purchases = null;
    _cloudRepo = null;
    _quests = null;

    constructor() {
        if (YandexManager.instance) {
            return YandexManager.instance;
        }
        YandexManager.instance = this;

        this.ysdk = null;
        this.player = null;
        this.payments = null;
        this.isInitialized = false;
        this.lastAdTime = 0;
        this.AD_COOLDOWN_MS = 120000;

        this.needsCloudSync = false;
        this._restoreInProgress = false; // защита от повторного восстановления покупок
        this._adInProgress = false;      // защита от одновременного показа рекламы

        this.setupLocalErrorFilter();
    }

    static getInstance() {
        if (!YandexManager.instance) {
            YandexManager.instance = new YandexManager();
        }
        return YandexManager.instance;
    }

    /**
     * Внедрить репозитории и облачный сервис
     */
    setRepositories(economy, progress, daily, settings, purchases, cloudRepo, quests) {
        this._economy = economy;
        this._progress = progress;
        this._daily = daily;
        this._settings = settings;
        this._purchases = purchases;
        this._cloudRepo = cloudRepo;
        this._quests = quests;
    }

    get isLocalhost() {
        return typeof window !== 'undefined' && (
            window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        );
    }

    setupLocalErrorFilter() {
        if (typeof window === 'undefined') return;

        if (this.isLocalhost) {
            window.addEventListener('unhandledrejection', (event) => {
                const reason = event.reason ? String(event.reason) : '';
                if (reason.includes('No parent to post message') || reason.includes('PostMessage')) {
                    event.preventDefault();
                }
            });
            window.addEventListener('error', (event) => {
                const message = event.message ? String(event.message) : '';
                if (message.includes('No parent to post message')) {
                    event.preventDefault();
                }
            });
        }
    }

    async _withTimeout(promise, timeoutMs = 5000, fallback = null) {
        let timer;
        try {
            return await Promise.race([
                Promise.resolve(promise),
                new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), timeoutMs); }),
            ]);
        } finally {
            clearTimeout(timer);
        }
    }

    async init() {
        if (this.isInitialized) return;

        eventBus.on('coinsUpdated', (coins) => {
            if (this.isInitialized) {
                this.setLeaderboardScore('coins_total', coins);
            }
        });

        if (this.isLocalhost && window.self === window.top) {
            devLog('💻 [YandexManager] Локальная разработка: Использование LocalStorage Mock');
            this.isInitialized = true;
            return;
        }

        if (typeof window !== 'undefined' && typeof window.YaGames !== 'undefined') {
            try {
                this.ysdk = await window.YaGames.init();
                if (this.ysdk) {
                    devLog('✅ [YandexManager] Yandex Games SDK успешно инициализирован');
                    try {
                        this.player = await this.ysdk.getPlayer({ scopes: false });
                        window.ysdkPlayer = this.player;
                        if (this._cloudRepo) {
                            this._cloudRepo.setPlayer(this.player);
                            // ✅ Если BootScene уже "сдался" по таймауту до того, как player стал
                            // доступен (needsSync уже true), повторяем синхронизацию сейчас —
                            // не дожидаясь события 'online', которого может и не быть.
                            if (this._cloudRepo.needsSync) {
                                this._cloudRepo.retrySync().catch((err) => {
                                    console.warn('[YandexManager] Ошибка отложенной синхронизации:', err);
                                });
                            }
                        }
                    } catch (e) {
                        console.warn('⚠️ [YandexManager] Игрок в режиме гостя:', e);
                    }
                    await this.initializePayments();
                    await this.restorePurchases();
                }
            } catch (error) {
                console.warn('⚠️ [YandexManager] Ошибка инициализации SDK:', error);
            }
        }

        this.isInitialized = true;
    }

    // ==========================================
    // ВОССТАНОВЛЕНИЕ ПОКУПОК (IAP)
    // ==========================================

    async restorePurchases() {
        // ✅ Защита от повторного вызова во время выполнения
        if (this._restoreInProgress) {
            devLog('ℹ️ [YandexManager] Восстановление покупок уже выполняется');
            return;
        }

        if (this.isLocalhost || !this.payments) {
            devLog('💻 [YandexManager] Восстановление покупок пропущено (локальный режим)');
            return;
        }

        if (!this._purchases) {
            console.warn('[YandexManager] PurchasesRepository не внедрён');
            return;
        }

        this._restoreInProgress = true;

        try {
            const purchases = await this._withTimeout(
                this.getPurchasedProducts(),
                5000,
                []
            );
            if (!purchases || purchases.length === 0) {
                devLog('ℹ️ [YandexManager] Нет покупок для восстановления');
                return;
            }

            devLog(`🔄 [YandexManager] Найдено ${purchases.length} покупок для восстановления`);
            let restoredCount = 0;

            for (const purchase of purchases) {
                const productId = purchase.productID;
                const purchaseToken = purchase.purchaseToken;

                if (productId === 'remove_ads') {
                    if (!this._purchases.adsRemoved) {
                        this._purchases.setAdsRemoved(true);
                        devLog('✅ [YandexManager] Восстановлено: Отключение рекламы');
                        restoredCount++;
                    }
                    continue;
                }

                if (productId === 'starter_pack') {
                    if (!this._purchases.starterPackBought) {
                        this._purchases.setStarterPackBought(true);
                        if (this._economy) {
                            this._economy.addCoins(250);
                        }
                        devLog('✅ [YandexManager] Восстановлено: Стартовый набор (+250 монет)');
                        restoredCount++;
                    }
                    continue;
                }

                const coins = YandexManager.PRODUCT_COINS[productId];
                if (coins) {
                    try {
                        // ✅ ИСПРАВЛЕНО: раньше результат consumePurchase() игнорировался, и
                        // монеты начислялись даже если потребление покупки не удалось — покупка
                        // оставалась непотреблённой на стороне Yandex и могла быть засчитана
                        // повторно при следующем restorePurchases().
                        const consumed = await this._withTimeout(this.consumePurchase(purchaseToken), 5000, false);
                        if (!consumed) {
                            console.warn(`⚠️ [YandexManager] consumePurchase не подтвердил потребление ${productId}, монеты не начислены (будет повторная попытка позже)`);
                            continue;
                        }
                        if (this._economy) {
                            this._economy.addCoins(coins);
                        }
                        devLog(`✅ [YandexManager] Восстановлено: ${coins} монет (пак ${productId})`);
                        restoredCount++;
                    } catch (consumeError) {
                        console.warn(`⚠️ [YandexManager] Не удалось потребить покупку ${productId}:`, consumeError);
                    }
                    continue;
                }

                console.warn(`⚠️ [YandexManager] Неизвестный товар в восстановлении: ${productId}`);
            }

            if (restoredCount > 0) {
                devLog(`🎉 [YandexManager] Восстановлено ${restoredCount} покупок`);
                AnalyticsManager.logEvent('purchases_restored', { count: restoredCount });
            } else {
                devLog('ℹ️ [YandexManager] Все покупки уже были обработаны');
            }
        } catch (error) {
            console.error('❌ [YandexManager] Ошибка восстановления покупок:', error);
        } finally {
            this._restoreInProgress = false;
        }
    }

    // ==========================================
    // ОБЛАЧНАЯ СИНХРОНИЗАЦИЯ
    // ==========================================

    async loadData() {
        if (this.isLocalhost || !this.player) {
            devLog('💻 [YandexManager] Локальный режим: возвращаем данные из репозиториев');
            return this._exportData();
        }

        if (!navigator.onLine) {
            console.warn('🌐 [YandexManager] Нет интернета, используем локальные данные');
            this.needsCloudSync = true;
            return this._exportData();
        }

        if (!this._cloudRepo) {
            console.warn('[YandexManager] CloudRepository не внедрён');
            return this._exportData();
        }

        try {
            const loaded = await this._cloudRepo.load();
            if (loaded) {
                devLog('☁️ [YandexManager] Данные из облака получены и синхронизированы');
                this.needsCloudSync = false;
            } else {
                devLog('☁️ [YandexManager] Облако пустое, используем локальный прогресс');
            }
            return this._exportData();
        } catch (error) {
            console.warn('⚠️ [YandexManager] Ошибка загрузки из облака:', error);
            this.needsCloudSync = true;
            return this._exportData();
        }
    }

    async saveData(gameData) {
        if (this.isLocalhost || !this.player) {
            devLog('💻 [YandexManager] Локальный режим: сохранение пропущено');
            return;
        }

        if (!navigator.onLine) {
            console.warn('🌐 [YandexManager] Нет интернета, пропускаем облачное сохранение');
            this.needsCloudSync = true;
            return;
        }

        if (!this._cloudRepo) {
            console.warn('[YandexManager] CloudRepository не внедрён');
            return;
        }

        try {
            await this._cloudRepo.save();
            devLog('☁️ [YandexManager] Прогресс синхронизирован с облаком');
            this.needsCloudSync = false;
        } catch (error) {
            console.warn('⚠️ [YandexManager] Ошибка сохранения в облако:', error);
            this.needsCloudSync = true;
        }
    }

    async retryCloudSync() {
        if (!this.needsCloudSync) return;
        if (!this._cloudRepo) return;
        devLog('🔄 [YandexManager] Повторная попытка облачной синхронизации...');
        await this._cloudRepo.retrySync();
    }

    // ==========================================
    // ЭКСПОРТ ДАННЫХ (для отладки и локального режима)
    // ==========================================

    _exportData() {
        const defaultData = {
            coins: 0,
            currentLevel: 1,
            masterHistory: [],
            bonusWords: [],
            dailyStreak: 0,
            lastClaimDate: null,
            isMuted: false,
            isMusicMuted: false,
            isSfxMuted: false,
            adsRemoved: false,
            starterPackBought: false,
            quests: [],
            questsLastDate: null
        };

        if (!this._economy || !this._progress || !this._daily || !this._settings || !this._purchases || !this._quests) {
            console.warn('[YandexManager] Не все репозитории внедрены, возвращаем заглушки');
            return defaultData;
        }

        return {
            coins: this._economy.getCoins(),
            currentLevel: this._progress.getCurrentLevel(),
            masterHistory: this._progress.getMasterHistory(),
            bonusWords: this._progress.getBonusWords(),
            dailyStreak: this._daily.getStreak(),
            lastClaimDate: this._daily.getLastClaimDate(),
            isMuted: this._settings.isMuted,
            isMusicMuted: this._settings.isMusicMuted,
            isSfxMuted: this._settings.isSfxMuted,
            adsRemoved: this._purchases.adsRemoved,
            starterPackBought: this._purchases.starterPackBought,
            quests: this._quests.getQuests(),
            questsLastDate: this._quests.getLastDate()
        };
    }

    // ==========================================
    // ЛИДЕРБОРДЫ
    // ==========================================

    async setLeaderboardScore(leaderboardName, score) {
        if (this.isLocalhost || !this.ysdk) {
            devLog(`🏆 [Mock] Рекорд ${score} отправлен в ${leaderboardName}`);
            return;
        }
        try {
            const lb = await this._withTimeout(
                this.ysdk.getLeaderboards(),
                5000,
                null
            );
            if (lb) {
                await this._withTimeout(
                    lb.setLeaderboardScore(leaderboardName, score),
                    5000,
                    null
                );
            }
        } catch (e) {
            console.warn(`⚠️ [YandexManager] Ошибка отправки счета в ${leaderboardName}:`, e);
        }
    }

    async getLeaderboardEntries(leaderboardName) {
        if (this.isLocalhost || !this.ysdk) {
            devLog(`🏆 [Mock] Запрос данных лидерборда: ${leaderboardName}`);
            return {
                userRank: 15,
                entries: Array.from({ length: 20 }, (_, i) => ({
                    rank: i + 1,
                    score: Math.max(100 - i * 5, 10),
                    player: { publicName: `Игрок ${i + 1}` }
                }))
            };
        }
        try {
            const lb = await this._withTimeout(
                this.ysdk.getLeaderboards(),
                5000,
                null
            );
            if (!lb) return null;
            const res = await this._withTimeout(
                lb.getLeaderboardEntries(leaderboardName, { includeUser: true, quantity: 20 }),
                5000,
                null
            );
            return res;
        } catch (e) {
            console.warn(`⚠️ [YandexManager] Ошибка получения лидерборда ${leaderboardName}:`, e);
            return null;
        }
    }

    async shareResult(levelNumber) {
        if (this.isLocalhost || !this.ysdk) {
            devLog(`📤 [Mock] Шеринг результата: Уровень ${levelNumber}`);
            return false;
        }
        try {
            await this._withTimeout(
                this.ysdk.social.share({
                    text: productShareText(levelNumber)
                }),
                5000,
                null
            );
            return true;
        } catch (e) {
            console.warn('⚠️ [YandexManager] Ошибка шаринга:', e);
            return false;
        }
    }

    async inviteFriend() {
        if (this.isLocalhost || !this.ysdk) {
            devLog(`🤝 [Mock] Приглашение друга отправлено!`);
            return true;
        }
        try {
            const canInvite = await this._withTimeout(
                this.ysdk.social.canInvitePlayers(),
                5000,
                { value: false }
            );
            if (canInvite && canInvite.value) {
                await this._withTimeout(
                    this.ysdk.social.invitePlayers({ message: productInviteText() }),
                    5000,
                    null
                );
                return true;
            }
            return false;
        } catch (e) {
            console.warn('⚠️ [YandexManager] Ошибка приглашения:', e);
            return false;
        }
    }

    // ==========================================
    // ПЛАТЕЖИ (IAP)
    // ==========================================

    async initializePayments() {
        if (this.isLocalhost) {
            this.payments = 'mock';
            return;
        }
        // ✅ Проверка наличия ysdk
        if (!this.ysdk) {
            console.warn('[YandexManager] ysdk не инициализирован, пропускаем инициализацию платежей');
            return;
        }
        try {
            this.payments = await this._withTimeout(
                this.ysdk.getPayments({ signed: true }),
                5000,
                null
            );
        } catch (e) {
            console.warn('⚠️ [YandexManager] Ошибка инициализации Payments API:', e);
        }
    }

    async purchaseProduct(productId) {
        if (this.isLocalhost) {
            return { purchaseToken: `mock_token_${Date.now()}`, productId };
        }
        if (!this.payments) throw new Error('Payments SDK не доступен');
        return await this._withTimeout(
            this.payments.purchase({ id: productId }),
            5000,
            null
        );
    }

    async getPurchasedProducts() {
        if (this.payments === 'mock' || !this.payments) return [];
        try {
            return await this._withTimeout(this.payments.getPurchases(), 5000, []);
        } catch (e) {
            return [];
        }
    }

    async consumePurchase(purchaseToken) {
        if (this.payments === 'mock') return true;
        if (!this.payments) return false;
        try {
            await this._withTimeout(this.payments.consumePurchase(purchaseToken), 5000, null);
            return true;
        } catch (e) {
            return false;
        }
    }

    async checkNonConsumable(productId) {
        const purchases = await this.getPurchasedProducts();
        return purchases.some(p => p.productID === productId);
    }

    // ==========================================
    // РЕКЛАМА
    // ==========================================

    notifyReady() {
        // ✅ Защита от повторного вызова (должен вызываться один раз за сессию)
        if (this._readyNotified) return;
        this._readyNotified = true;
        if (this.ysdk?.features?.LoadingAPI) {
            try { this.ysdk.features.LoadingAPI.ready(); } catch (e) {}
        }
    }

    startGameplay() {
        if (this.ysdk?.features?.GameplayAPI) {
            try { this.ysdk.features.GameplayAPI.start(); } catch (e) {}
        }
    }

    stopGameplay() {
        if (this.ysdk?.features?.GameplayAPI) {
            try { this.ysdk.features.GameplayAPI.stop(); } catch (e) {}
        }
    }

    muteGameSound(isMuted) {
        if (window.Phaser?.GAMES?.[0]) {
            window.Phaser.GAMES[0].sound.mute = isMuted;
        }
    }

    showFullscreenAd(onCloseCallback) {
        // ✅ Защита от одновременного показа
        if (this._adInProgress) {
            console.warn('[YandexManager] Реклама уже показывается');
            if (onCloseCallback) onCloseCallback();
            return;
        }

        if (this._purchases && this._purchases.adsRemoved) {
            if (onCloseCallback) onCloseCallback();
            return;
        }

        const now = Date.now();
        if (now - this.lastAdTime < this.AD_COOLDOWN_MS) {
            if (onCloseCallback) onCloseCallback();
            return;
        }
        if (!this.ysdk) {
            this.lastAdTime = Date.now();
            if (onCloseCallback) onCloseCallback();
            return;
        }

        this._adInProgress = true;
        AnalyticsManager.logAdImpression('interstitial', 'requested');

        // ✅ Флаг "settled" гарантирует, что колбэк закрытия/сброс состояния выполнится РОВНО
        // ОДИН раз — либо через реальный SDK-колбэк, либо через аварийный таймаут-фолбэк,
        // но никогда через оба сразу (раньше при показе рекламы дольше 5с таймаут срабатывал
        // первым, "закрывал" рекламу в глазах игры, а затем настоящий onClose/onError SDK
        // всё равно срабатывал повторно).
        let settled = false;
        const finishOnce = (fn) => {
            if (settled) return;
            settled = true;
            fn();
        };

        const adPromise = new Promise((resolve) => {
            this.ysdk.adv.showFullscreenAdv({
                callbacks: {
                    onOpen: () => {
                        this.lastAdTime = Date.now();
                        this.stopGameplay();
                        this.muteGameSound(true);
                        AnalyticsManager.logAdImpression('interstitial', 'started');
                        resolve('opened');
                    },
                    onClose: (wasShown) => {
                        finishOnce(() => {
                            this.lastAdTime = Date.now();
                            this.muteGameSound(false);
                            this.startGameplay();
                            AnalyticsManager.logAdImpression('interstitial', wasShown ? 'completed' : 'dismissed');
                            this._adInProgress = false;
                            if (onCloseCallback) onCloseCallback();
                        });
                        resolve('closed');
                    },
                    onError: (error) => {
                        finishOnce(() => {
                            this.lastAdTime = Date.now();
                            this.muteGameSound(false);
                            this.startGameplay();
                            AnalyticsManager.logAdImpression('interstitial', 'failed');
                            this._adInProgress = false;
                            if (onCloseCallback) onCloseCallback();
                        });
                        resolve('error');
                    }
                }
            });
        });

        // 60с — реалистичный запас на загрузку + просмотр интерстишла; это исключительно
        // защита от полного зависания SDK, а не ожидаемая длительность показа.
        this._withTimeout(adPromise, 60000, 'timeout').then((result) => {
            if (result === 'timeout') {
                console.warn('⏱ [YandexManager] Таймаут показа полноэкранной рекламы (SDK не ответил за 60с)');
                finishOnce(() => {
                    this.muteGameSound(false);
                    this.startGameplay();
                    this._adInProgress = false;
                    if (onCloseCallback) onCloseCallback();
                });
            }
        });
    }

    showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback) {
        // ✅ Защита от одновременного показа
        if (this._adInProgress) {
            console.warn('[YandexManager] Реклама уже показывается');
            if (onErrorCallback) onErrorCallback(new Error('Ad already in progress'));
            if (onCloseCallback) onCloseCallback();
            return;
        }

        if (!this.ysdk) {
            // SDK absence is not a confirmed ad view and must never grant a reward.
            if (onErrorCallback) onErrorCallback(new Error('Rewarded ads are unavailable.'));
            if (onCloseCallback) onCloseCallback();
            return;
        }

        this._adInProgress = true;
        AnalyticsManager.logAdImpression('rewarded', 'requested');

        // ✅ "settled" отмечает терминальное состояние показа (close/error/timeout — они
        // взаимоисключающие и идемпотентны через finishOnce). onRewarded НЕ считается
        // терминальным сам по себе (после награды почти всегда следует onClose), но если
        // к моменту его срабатывания реклама уже была признана "провалившейся" по таймауту,
        // мы не отдаём награду повторно и не дёргаем колбэк на уже отработавший UI.
        let settled = false;
        let rewardDelivered = false;
        const finishOnce = (fn) => {
            if (settled) return;
            settled = true;
            fn();
        };

        const adPromise = new Promise((resolve) => {
            this.ysdk.adv.showRewardedVideo({
                callbacks: {
                    onOpen: () => {
                        this.stopGameplay();
                        this.muteGameSound(true);
                        AnalyticsManager.logAdImpression('rewarded', 'started');
                        resolve('opened');
                    },
                    onRewarded: () => {
                        if (settled || rewardDelivered) {
                            console.warn('[YandexManager] Повторный или поздний onRewarded проигнорирован');
                            return;
                        }
                        rewardDelivered = true;
                        AnalyticsManager.logAdImpression('rewarded', 'completed');
                        if (onRewardCallback) onRewardCallback();
                        resolve('rewarded');
                    },
                    onClose: () => {
                        finishOnce(() => {
                            this.muteGameSound(false);
                            this.startGameplay();
                            this._adInProgress = false;
                            if (onCloseCallback) onCloseCallback();
                        });
                        resolve('closed');
                    },
                    onError: (error) => {
                        finishOnce(() => {
                            this.muteGameSound(false);
                            this.startGameplay();
                            this._adInProgress = false;
                            AnalyticsManager.logAdImpression('rewarded', 'failed');
                            if (onErrorCallback) onErrorCallback(error);
                            if (onCloseCallback) onCloseCallback();
                        });
                        resolve('error');
                    }
                }
            });
        });

        // 60с — реалистичный запас на загрузку + просмотр rewarded-ролика (обычно 15-30с).
        // Это исключительно защита от полного зависания SDK, а не ожидаемая длительность показа —
        // раньше здесь стояло 5с, из-за чего почти КАЖДЫЙ показ считался "зависшим".
        this._withTimeout(adPromise, 60000, 'timeout').then((result) => {
            if (result === 'timeout') {
                console.warn('⏱ [YandexManager] Таймаут показа рекламы с вознаграждением (SDK не ответил за 60с)');
                finishOnce(() => {
                    this.muteGameSound(false);
                    this.startGameplay();
                    this._adInProgress = false;
                    if (onErrorCallback) onErrorCallback(new Error('Timeout'));
                    if (onCloseCallback) onCloseCallback();
                });
            }
        });
    }

    onNetworkOnline() {
        if (this.needsCloudSync) {
            devLog('🌐 [YandexManager] Сеть восстановлена, выполняем повторную синхронизацию');
            this.retryCloudSync();
        }
    }
}
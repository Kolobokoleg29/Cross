// src/platform/adapters/BasePlatformAdapter.js
// Общая часть адаптеров: репозитории, экспорт данных, защита от зависших SDK.

import { AnalyticsManager } from '../../managers/AnalyticsManager.js';
import { PLATFORM_CAPABILITIES } from '../config.js';
import { PLATFORM } from '../config.js';

export class BasePlatformAdapter {
    constructor() {
        this.isInitialized = false;
        this.lastAdTime = 0;
        this.AD_COOLDOWN_MS = 120000;
        this.needsCloudSync = false;
        this._adInProgress = false;
        this._readyNotified = false;
        this._repos = {};
    }

    get platform() {
        return PLATFORM;
    }

    get capabilities() {
        return PLATFORM_CAPABILITIES[PLATFORM];
    }

    setRepositories(economy, progress, daily, settings, purchases, cloudRepo, quests) {
        this._repos = { economy, progress, daily, settings, purchases, cloudRepo, quests };
        this.economy = economy;
        this.progress = progress;
        this.daily = daily;
        this.settings = settings;
        this.purchases = purchases;
        this.cloudRepo = cloudRepo;
        this.quests = quests;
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
            questsLastDate: null,
        };

        if (!this.economy || !this.progress || !this.daily || !this.settings || !this.purchases || !this.quests) {
            return defaultData;
        }

        return {
            coins: this.economy.getCoins(),
            currentLevel: this.progress.getCurrentLevel(),
            masterHistory: this.progress.getMasterHistory(),
            bonusWords: this.progress.getBonusWords(),
            dailyStreak: this.daily.getStreak(),
            lastClaimDate: this.daily.getLastClaimDate(),
            isMuted: this.settings.isMuted,
            isMusicMuted: this.settings.isMusicMuted,
            isSfxMuted: this.settings.isSfxMuted,
            adsRemoved: this.purchases.adsRemoved,
            starterPackBought: this.purchases.starterPackBought,
            quests: this.quests.getQuests(),
            questsLastDate: this.quests.getLastDate(),
        };
    }

    async loadData() {
        return this._exportData();
    }

    async saveData() {}

    async retryCloudSync() {}

    async restorePurchases() {}

    async setLeaderboardScore() {}

    async getLeaderboardEntries() {
        return null;
    }

    async shareResult() {
        return false;
    }

    async inviteFriend() {
        return false;
    }

    async initializePayments() {}

    async purchaseProduct() {
        throw new Error('Покупки на этой платформе пока не настроены');
    }

    async getPurchasedProducts() {
        return [];
    }

    async consumePurchase() {
        return false;
    }

    async checkNonConsumable() {
        return false;
    }

    notifyReady() {
        this._readyNotified = true;
    }

    startGameplay() {}

    stopGameplay() {}

    muteGameSound(isMuted) {
        if (typeof window !== 'undefined' && window.Phaser?.GAMES?.[0]) {
            window.Phaser.GAMES[0].sound.mute = isMuted;
        }
    }

    showFullscreenAd(onCloseCallback) {
        if (onCloseCallback) onCloseCallback();
    }

    showRewardedVideo(_onRewardCallback, onCloseCallback, onErrorCallback) {
        // Base adapters cannot confirm an ad view; absence of a native implementation is failure.
        if (onErrorCallback) onErrorCallback(new Error('Rewarded ads are unavailable on this platform.'));
        if (onCloseCallback) onCloseCallback();
    }

    onNetworkOnline() {}

    _logAd(status, placement = 'default', type = 'interstitial') {
        AnalyticsManager.logAdImpression(type, status, placement);
    }

    /**
     * Platform boundary для безопасного catalog tracker. Live VK/OK transport
     * здесь намеренно не реализуется (BP-05B/BLOCKED).
     */
    trackEvent(eventName, params = {}, options = {}) {
        return AnalyticsManager.trackEvent(eventName, params, options);
    }

    trackEventOnce(eventName, params = {}, idempotencyKey, options = {}) {
        return AnalyticsManager.trackEventOnce(eventName, params, idempotencyKey, options);
    }
}

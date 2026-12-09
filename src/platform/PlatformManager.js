// src/platform/PlatformManager.js
// Единая точка входа для игрового кода. Внутри — адаптер текущей платформы.

import { PLATFORM, PLATFORM_TITLES } from './config.js';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';
import { WebAdapter } from './adapters/WebAdapter.js';
import { YandexAdapter } from './adapters/YandexAdapter.js';
import { VkAdapter } from './adapters/VkAdapter.js';
import { OkAdapter } from './adapters/OkAdapter.js';

function createAdapter() {
    switch (PLATFORM) {
        case 'yandex':
            return new YandexAdapter();
        case 'vk':
            return new VkAdapter();
        case 'ok':
            return new OkAdapter();
        case 'web':
        default:
            return new WebAdapter();
    }
}

export class PlatformManager {
    constructor() {
        this.adapter = createAdapter();
    }

    get platform() {
        return PLATFORM;
    }

    get platformTitle() {
        return PLATFORM_TITLES[PLATFORM];
    }

    get capabilities() {
        return this.adapter.capabilities;
    }

    get isInitialized() {
        return Boolean(this.adapter?.isInitialized);
    }

    setRepositories(...args) {
        this.adapter.setRepositories(...args);
    }

    init() {
        if (!this.initPromise) {
            this.initPromise = Promise.resolve().then(() => this.adapter.init()).catch((error) => {
                this.initPromise = null;
                throw error;
            });
        }
        return this.initPromise;
    }

    async loadData() {
        return this.adapter.loadData();
    }

    async saveData(gameData) {
        return this.adapter.saveData(gameData);
    }

    async retryCloudSync() {
        return this.adapter.retryCloudSync();
    }

    async restorePurchases() {
        return this.adapter.restorePurchases();
    }

    async setLeaderboardScore(name, score) {
        return this.adapter.setLeaderboardScore(name, score);
    }

    async getLeaderboardEntries(name) {
        return this.adapter.getLeaderboardEntries(name);
    }

    async shareResult(levelNumber) {
        return this.adapter.shareResult(levelNumber);
    }

    async inviteFriend() {
        return this.adapter.inviteFriend();
    }

    async initializePayments() {
        return this.adapter.initializePayments();
    }

    async purchaseProduct(productId) {
        return this.adapter.purchaseProduct(productId);
    }

    async getPurchasedProducts() {
        return this.adapter.getPurchasedProducts();
    }

    async consumePurchase(token) {
        return this.adapter.consumePurchase(token);
    }

    async checkNonConsumable(productId) {
        return this.adapter.checkNonConsumable(productId);
    }

    notifyReady() {
        this.adapter.notifyReady();
    }

    startGameplay() {
        this.adapter.startGameplay();
    }

    stopGameplay() {
        this.adapter.stopGameplay();
    }

    muteGameSound(isMuted) {
        this.adapter.muteGameSound(isMuted);
    }

    showFullscreenAd(onCloseCallback) {
        this.adapter.showFullscreenAd(onCloseCallback);
    }

    showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback) {
        this.adapter.showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback);
    }

    onNetworkOnline() {
        this.adapter.onNetworkOnline();
    }

    /**
     * Единая non-blocking граница catalog-аналитики. Adapter/transport failure
     * не должен попадать в игровой flow или создавать unhandled rejection.
     */
    trackEvent(eventName, params = {}, options = {}) {
        try {
            if (typeof this.adapter?.trackEvent === 'function') {
                // Adapter владеет доставкой. Даже undefined означает, что boundary
                // обработан: fallback здесь мог бы создать дубль.
                const result = this.adapter.trackEvent(eventName, params, options);
                if (result && (typeof result === 'object' || typeof result === 'function') && typeof result.then === 'function') {
                    Promise.resolve(result).catch(() => {});
                }
                return result;
            }
            return AnalyticsManager.trackEvent(eventName, params, options);
        } catch {
            return Object.freeze({
                ok: false,
                accepted: false,
                duplicate: false,
                reason: 'analytics_boundary_error',
                event_id: null,
            });
        }
    }

    trackEventOnce(eventName, params = {}, idempotencyKey, options = {}) {
        return this.trackEvent(eventName, params, {
            ...(options && typeof options === 'object' ? options : {}),
            idempotencyKey,
        });
    }

    getAnalyticsEvents() {
        return AnalyticsManager.getAnalyticsEvents();
    }

    clearAnalyticsEvents() {
        AnalyticsManager.clearAnalyticsEvents();
    }

    setAnalyticsTransport(transport) {
        if (typeof this.adapter?.setAnalyticsTransport === 'function') {
            return this.adapter.setAnalyticsTransport(transport);
        }
        return AnalyticsManager.setAnalyticsTransport(transport);
    }

    getAnalyticsTransportStatus() {
        if (typeof this.adapter?.getAnalyticsTransportStatus === 'function') {
            return this.adapter.getAnalyticsTransportStatus();
        }
        return AnalyticsManager.getAnalyticsPlatformStatus();
    }
}

export const platform = new PlatformManager();

export function getPlatformManager() {
    return platform;
}

export default platform;

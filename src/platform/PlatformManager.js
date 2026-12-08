// src/platform/PlatformManager.js
// Единая точка входа для игрового кода. Внутри — адаптер текущей платформы.

import { PLATFORM, PLATFORM_TITLES } from './config.js';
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
}

export const platform = new PlatformManager();

export function getPlatformManager() {
    return platform;
}

export default platform;
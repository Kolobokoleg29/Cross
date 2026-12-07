// src/platform/adapters/YandexAdapter.js
// Обёртка над существующим YandexManager — его логика не дублируется.

import { YandexManager } from '../../managers/YandexManager.js';
import { loadPlatformSdk } from '../sdkLoader.js';

export class YandexAdapter {
    constructor() {
        this.manager = YandexManager.getInstance();
    }

    get platform() {
        return 'yandex';
    }

    get capabilities() {
        return { ads: true, purchases: true, cloud: true, leaderboards: true, invite: true };
    }

    get isInitialized() {
        return this.manager.isInitialized;
    }

    setRepositories(...args) {
        this.manager.setRepositories(...args);
    }

    async init() {
        await loadPlatformSdk();
        return this.manager.init();
    }

    async loadData() {
        return this.manager.loadData();
    }

    async saveData(gameData) {
        return this.manager.saveData(gameData);
    }

    async retryCloudSync() {
        return this.manager.retryCloudSync();
    }

    async restorePurchases() {
        return this.manager.restorePurchases();
    }

    async setLeaderboardScore(name, score) {
        return this.manager.setLeaderboardScore(name, score);
    }

    async getLeaderboardEntries(name) {
        return this.manager.getLeaderboardEntries(name);
    }

    async shareResult(levelNumber) {
        return this.manager.shareResult(levelNumber);
    }

    async inviteFriend() {
        return this.manager.inviteFriend();
    }

    async initializePayments() {
        return this.manager.initializePayments();
    }

    async purchaseProduct(productId) {
        return this.manager.purchaseProduct(productId);
    }

    async getPurchasedProducts() {
        return this.manager.getPurchasedProducts();
    }

    async consumePurchase(purchaseToken) {
        return this.manager.consumePurchase(purchaseToken);
    }

    async checkNonConsumable(productId) {
        return this.manager.checkNonConsumable(productId);
    }

    notifyReady() {
        this.manager.notifyReady();
    }

    startGameplay() {
        this.manager.startGameplay();
    }

    stopGameplay() {
        this.manager.stopGameplay();
    }

    muteGameSound(isMuted) {
        this.manager.muteGameSound(isMuted);
    }

    showFullscreenAd(onCloseCallback) {
        this.manager.showFullscreenAd(onCloseCallback);
    }

    showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback) {
        this.manager.showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback);
    }

    onNetworkOnline() {
        this.manager.onNetworkOnline();
    }
}
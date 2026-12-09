// src/platform/adapters/WebAdapter.js
// Локальная разработка и обычный HTTPS-хостинг. Игра должна работать без SDK.

import { BasePlatformAdapter } from './BasePlatformAdapter.js';
import { devLog } from '../../utils/logger.js';
import { isLocalhost } from '../config.js';
import { PRODUCT_SHARE_TITLE, productShareText } from '../../game/crosswordBrand.js';
import { analyticsTransportStatus, dispatchWebAnalyticsEvent } from '../../analytics/platform-transports.js';

export class WebAdapter extends BasePlatformAdapter {
    constructor() {
        super();
        this.isLocalMode = isLocalhost();
    }

    get capabilities() {
        return { ...super.capabilities, purchases: this.isLocalMode };
    }

    async init() {
        devLog('💻 [Platform:web] Запуск без платформенного SDK');
        this.isInitialized = true;
    }

    async restorePurchases() {}

    async getLeaderboardEntries(leaderboardName) {
        devLog(`🏆 [Platform:web] Mock лидерборд: ${leaderboardName}`);
        return {
            userRank: 1,
            entries: Array.from({ length: 10 }, (_, i) => ({
                rank: i + 1,
                score: Math.max(100 - i * 10, 10),
                player: { publicName: `Игрок ${i + 1}` },
            })),
        };
    }

    async shareResult(levelNumber) {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title: PRODUCT_SHARE_TITLE,
                    text: productShareText(levelNumber),
                    url: window.location.href,
                });
                return true;
            } catch (error) {
                return false;
            }
        }
        return false;
    }

    async inviteFriend() {
        if (!this.isLocalMode) return false;
        devLog('🤝 [Platform:web] Mock приглашение друга');
        return true;
    }

    async initializePayments() {
        if (this.isLocalMode) this.payments = 'mock';
    }

    async purchaseProduct(productId) {
        if (!this.isLocalMode) {
            throw new Error('Покупки доступны только внутри VK/OK/Yandex');
        }
        return { purchaseToken: `web_mock_${Date.now()}`, productId };
    }

    async getPurchasedProducts() {
        return [];
    }

    async consumePurchase() {
        return this.isLocalMode;
    }

    async checkNonConsumable() {
        return false;
    }

    getAnalyticsTransportStatus() {
        return analyticsTransportStatus('web', null, { web: true });
    }

    trackEvent(eventName, params = {}, options = {}) {
        const result = super.trackEvent(eventName, params, options);
        // In-memory buffer остаётся каноническим; CustomEvent лишь даёт
        // локальному/Web evidence наблюдаемый sanitized envelope.
        if (result?.accepted && result.event) dispatchWebAnalyticsEvent(result.event);
        return result;
    }

    notifyReady() {
        this._readyNotified = true;
        devLog('✅ [Platform:web] Игра готова');
    }

    showFullscreenAd(onCloseCallback) {
        if (this.purchases?.adsRemoved) {
            if (onCloseCallback) onCloseCallback();
            return;
        }
        // В web-режиме нет рекламного SDK — сразу продолжаем игру.
        if (onCloseCallback) onCloseCallback();
    }

    showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback) {
        // Web does not offer rewarded ads. Never treat this adapter as a completed view.
        onErrorCallback?.(new Error('Rewarded ads are unavailable on Web.'));
        onCloseCallback?.();
    }
}
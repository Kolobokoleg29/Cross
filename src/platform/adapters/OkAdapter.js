// src/platform/adapters/OkAdapter.js
// Одноклассники (mobile HTML / iframe): FAPI SDK.
// Init, interstitial/rewarded ads, invite. Платежи и облако — отдельный этап (T-103).

import { BasePlatformAdapter } from './BasePlatformAdapter.js';
import { devLog } from '../../utils/logger.js';
import { AnalyticsManager } from '../../managers/AnalyticsManager.js';
import { loadPlatformSdk } from '../sdkLoader.js';

export class OkAdapter extends BasePlatformAdapter {
    constructor() {
        super();
        this.fapi = null;
        this._activeAd = null;
        this._adTimeout = null;
        this._previousApiCallback = null;
        this._apiCallbackInstalled = false;
    }

    get platform() {
        return 'ok';
    }

    async init() {
        this._installApiCallback();
        await loadPlatformSdk();

        if (typeof window === 'undefined' || !window.FAPI) {
            console.warn('[OkAdapter] FAPI SDK не загрузился, работаем в web-режиме');
            this.isInitialized = true;
            return;
        }

        this.fapi = window.FAPI;

        try {
            const params = this.fapi.Util?.getRequestParameters?.() || {};
            if (!params.api_server) {
                throw new Error('FAPI.Util.getRequestParameters() не вернул api_server');
            }

            await new Promise((resolve) => {
                let settled = false;
                const done = () => {
                    if (settled) return;
                    settled = true;
                    resolve();
                };

                this.fapi.init(
                    params.api_server,
                    params.apiconnection,
                    () => {
                        devLog('✅ [OkAdapter] FAPI инициализирован');
                        done();
                    },
                    (error) => {
                        console.warn('[OkAdapter] Ошибка FAPI.init:', error);
                        done();
                    }
                );

                setTimeout(done, 5000);
            });
        } catch (error) {
            console.warn('[OkAdapter] Не удалось инициализировать FAPI:', error);
        }

        this.isInitialized = true;
    }

    _installApiCallback() {
        if (typeof window === 'undefined') return;
        if (this._apiCallbackInstalled) return;
        this._apiCallbackInstalled = true;

        this._previousApiCallback = typeof window.API_callback === 'function'
            ? window.API_callback
            : null;

        // FAPI.UI.* не принимают callback — результат приходит в глобальную API_callback.
        window.API_callback = (method, result, data) => {
            try {
                this._handleApiCallback(method, result, data);
            } catch (error) {
                console.warn('[OkAdapter] Ошибка обработки API_callback:', error);
            }

            if (this._previousApiCallback) {
                try {
                    this._previousApiCallback(method, result, data);
                } catch (error) {
                    console.warn('[OkAdapter] Ошибка предыдущего API_callback:', error);
                }
            }
        };
    }

    _handleApiCallback(method, result, data) {
        if (method === 'showAd') {
            if (!this._activeAd || this._activeAd.kind !== 'interstitial') return;
            if (result === 'ok' && data === 'ad_shown') {
                this._finishAd({ shown: true });
            } else if (result === 'error' || result === 'cancel') {
                this._finishAd({ shown: false, error: new Error(data || 'Interstitial error') });
            }
            return;
        }

        if (method === 'loadAd') {
            if (!this._activeAd || this._activeAd.kind !== 'rewarded') return;
            if (result === 'ok' && (data === 'ready' || data === 'ad_prepared')) {
                this._activeAd.phase = 'showing';
                this._restartAdTimeout();
                this.fapi.UI.showLoadedAd();
            } else {
                this._finishAd({ shown: false, rewarded: false, error: new Error(data || 'Rewarded load error') });
            }
            return;
        }

        if (method === 'showLoadedAd') {
            if (!this._activeAd || this._activeAd.kind !== 'rewarded') return;
            // На вебе/мобильном вебе награда — complete; в мобильных клиентах OK
            // успешный показ может завершаться событием ad_shown.
            if (result === 'ok' && (data === 'complete' || data === 'ad_shown')) {
                this._finishAd({ shown: true, rewarded: true });
            } else if (result === 'ok' && data === 'ad_prepared') {
                return; // промежуточное событие
            } else {
                this._finishAd({ shown: false, rewarded: false, error: new Error(data || 'Rewarded not completed') });
            }
        }
    }

    _restartAdTimeout() {
        if (this._adTimeout) clearTimeout(this._adTimeout);
        this._adTimeout = setTimeout(() => {
            if (!this._activeAd) return;
            const kind = this._activeAd.kind;
            this._finishAd({
                shown: false,
                rewarded: false,
                error: new Error(`OK ${kind} ad timeout`),
            });
        }, 60000);
    }

    _finishAd({ shown, rewarded = false, error = null }) {
        const active = this._activeAd;
        if (!active) return;

        this._activeAd = null;
        if (this._adTimeout) {
            clearTimeout(this._adTimeout);
            this._adTimeout = null;
        }
        this._adInProgress = false;
        this.lastAdTime = Date.now();
        this.muteGameSound(false);

        if (active.kind === 'interstitial') {
            AnalyticsManager.logAdImpression('interstitial', shown ? 'completed' : 'failed');
            if (active.onClose) active.onClose();
            return;
        }

        if (rewarded) {
            AnalyticsManager.logAdImpression('rewarded', 'completed');
            if (active.onReward) active.onReward();
        } else {
            AnalyticsManager.logAdImpression('rewarded', shown ? 'dismissed' : 'failed');
            if (active.onError) active.onError(error || new Error('Rewarded ad not completed'));
        }
        if (active.onClose) active.onClose();
    }

    async restorePurchases() {}

    async getLeaderboardEntries() {
        return null;
    }

    async shareResult() {
        // postMediatopic требует настройки медиа-топика — реализуем в T-104.
        return false;
    }

    async inviteFriend() {
        if (!this.fapi) return false;
        try {
            this.fapi.UI.showInvite();
            return true;
        } catch (error) {
            console.warn('[OkAdapter] Ошибка приглашения:', error);
            return false;
        }
    }

    notifyReady() {
        this._readyNotified = true;
    }

    startGameplay() {}

    stopGameplay() {}

    showFullscreenAd(onCloseCallback) {
        if (this._adInProgress || !this.fapi) {
            if (onCloseCallback) onCloseCallback();
            return;
        }
        if (this.purchases?.adsRemoved) {
            if (onCloseCallback) onCloseCallback();
            return;
        }
        if (Date.now() - this.lastAdTime < this.AD_COOLDOWN_MS) {
            if (onCloseCallback) onCloseCallback();
            return;
        }

        this._adInProgress = true;
        this._activeAd = { kind: 'interstitial', onClose: onCloseCallback };
        AnalyticsManager.logAdImpression('interstitial', 'requested');
        this.muteGameSound(true);
        this._restartAdTimeout();

        try {
            this.fapi.UI.showAd();
        } catch (error) {
            this._finishAd({ shown: false, error });
        }
    }

    showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback) {
        if (this._adInProgress) {
            if (onErrorCallback) onErrorCallback(new Error('Ad already in progress'));
            if (onCloseCallback) onCloseCallback();
            return;
        }
        if (!this.fapi) {
            if (onErrorCallback) onErrorCallback(new Error('OK FAPI недоступен'));
            if (onCloseCallback) onCloseCallback();
            return;
        }

        this._adInProgress = true;
        this._activeAd = {
            kind: 'rewarded',
            phase: 'loading',
            onReward: onRewardCallback,
            onClose: onCloseCallback,
            onError: onErrorCallback,
        };
        AnalyticsManager.logAdImpression('rewarded', 'requested');
        this.muteGameSound(true);
        this._restartAdTimeout();

        try {
            this.fapi.UI.loadAd();
        } catch (error) {
            this._finishAd({ shown: false, rewarded: false, error });
        }
    }
}
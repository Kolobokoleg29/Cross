// src/platform/adapters/VkAdapter.js
// VK Mini Apps / Direct Games: @vkontakte/vk-bridge.
// Init, VK Storage, Native Ads, share/invite. Покупки — после серверного биллинга (T-103).

import { BasePlatformAdapter } from './BasePlatformAdapter.js';
import { devLog } from '../../utils/logger.js';
import { AnalyticsManager } from '../../managers/AnalyticsManager.js';

const VK_SAVE_KEY = 'rebus_save_v1';
let bridgePromise = null;

function loadVkBridge() {
    if (!bridgePromise) {
        bridgePromise = import('@vkontakte/vk-bridge')
            .then((module) => module.default || module)
            .catch((error) => {
                console.warn('[VkAdapter] Не удалось загрузить @vkontakte/vk-bridge:', error);
                return null;
            });
    }
    return bridgePromise;
}

export class VkAdapter extends BasePlatformAdapter {
    constructor() {
        super();
        this.bridge = null;
        this.player = null;
    }

    get platform() {
        return 'vk';
    }

    async init() {
        this.bridge = await loadVkBridge();

        if (!this.bridge) {
            this.isInitialized = true;
            return;
        }

        try {
            await this._withTimeout(this.bridge.send('VKWebAppInit'), 5000, null);
            this.player = this._createCloudPlayer();

            if (this.cloudRepo) {
                this.cloudRepo.setPlayer(this.player);
                if (this.cloudRepo.needsSync) {
                    this.cloudRepo.retrySync().catch(() => {});
                }
            }

            // Нативные события VK: глушим звук при сворачивании.
            this.bridge.subscribe((event) => {
                const type = event?.detail?.type;
                if (type === 'VKWebAppViewHide') this.muteGameSound(true);
                if (type === 'VKWebAppViewRestore') this.muteGameSound(false);
            });

            devLog('✅ [VkAdapter] VK Bridge инициализирован');
        } catch (error) {
            console.warn('⚠️ [VkAdapter] Ошибка инициализации VK Bridge:', error);
        }

        this.isInitialized = true;
    }

    _createCloudPlayer() {
        const bridge = this.bridge;

        return {
            getData: async () => {
                const response = await bridge.send('VKWebAppStorageGet', { keys: [VK_SAVE_KEY] });
                const item = response?.keys?.find((entry) => entry.key === VK_SAVE_KEY);
                if (!item?.value) return {};
                try {
                    return JSON.parse(item.value);
                } catch (error) {
                    console.warn('[VkAdapter] Повреждённое облачное сохранение VK:', error);
                    return {};
                }
            },
            setData: async (data) => {
                const value = JSON.stringify(data);
                // VK ограничивает длину значения (4096 байт) — не отправляем заведомо лишнее.
                if (value.length > 4000) {
                    throw new Error('Размер сохранения VK превышает 4000 символов');
                }
                await bridge.send('VKWebAppStorageSet', { key: VK_SAVE_KEY, value });
            },
        };
    }

    async loadData() {
        if (!this.player || !this.cloudRepo || !navigator.onLine) {
            if (!navigator.onLine) this.needsCloudSync = true;
            return this._exportData();
        }

        try {
            const loaded = await this.cloudRepo.load();
            this.needsCloudSync = false;
            devLog(loaded ? '☁️ [VkAdapter] Прогресс загружен из VK Storage' : '☁️ [VkAdapter] VK Storage пустое');
        } catch (error) {
            console.warn('[VkAdapter] Ошибка загрузки VK Storage:', error);
            this.needsCloudSync = true;
        }

        return this._exportData();
    }

    async saveData() {
        if (!this.player || !this.cloudRepo) return;
        if (!navigator.onLine) {
            this.needsCloudSync = true;
            return;
        }

        try {
            await this.cloudRepo.save();
            this.needsCloudSync = false;
            devLog('☁️ [VkAdapter] Прогресс сохранён в VK Storage');
        } catch (error) {
            console.warn('[VkAdapter] Ошибка сохранения VK Storage:', error);
            this.needsCloudSync = true;
        }
    }

    async retryCloudSync() {
        if (!this.needsCloudSync || !this.cloudRepo) return;
        await this.cloudRepo.retrySync();
    }

    async restorePurchases() {
        // Покупки VK подтверждает серверный биллинг — реализация в T-103.
    }

    async setLeaderboardScore(leaderboardName, score) {
        // VK leaderboard показывается нативно и требует настройки в кабинете.
        // До T-103 не дёргаем VKWebAppShowLeaderBoardBox на каждое изменение монет.
        devLog(`🏆 [VkAdapter] Счёт ${score} (${leaderboardName}) — лидерборд VK настраивается отдельно`);
    }

    async getLeaderboardEntries() {
        return null;
    }

    async shareResult(levelNumber) {
        if (!this.bridge) return false;
        try {
            await this._withTimeout(
                this.bridge.send('VKWebAppShare', { link: window.location.href }),
                5000,
                null
            );
            return true;
        } catch (error) {
            console.warn('[VkAdapter] Ошибка шаринга:', error);
            return false;
        }
    }

    async inviteFriend() {
        if (!this.bridge) return false;
        try {
            const result = await this._withTimeout(
                this.bridge.send('VKWebAppShowInviteBox'),
                10000,
                null
            );
            return Boolean(result?.success);
        } catch (error) {
            console.warn('[VkAdapter] Приглашение отклонено или недоступно:', error);
            return false;
        }
    }

    notifyReady() {
        // VKWebAppInit уже отправлен в init().
        this._readyNotified = true;
    }

    startGameplay() {}

    stopGameplay() {}

    showFullscreenAd(onCloseCallback) {
        if (this._adInProgress) {
            if (onCloseCallback) onCloseCallback();
            return;
        }
        if (this.purchases?.adsRemoved || !this.bridge) {
            if (onCloseCallback) onCloseCallback();
            return;
        }

        const now = Date.now();
        if (now - this.lastAdTime < this.AD_COOLDOWN_MS) {
            if (onCloseCallback) onCloseCallback();
            return;
        }

        this._adInProgress = true;
        AnalyticsManager.logAdImpression('interstitial', 'requested');

        let finished = false;
        const finish = (shown) => {
            if (finished) return;
            finished = true;
            this.lastAdTime = Date.now();
            this._adInProgress = false;
            this.muteGameSound(false);
            AnalyticsManager.logAdImpression('interstitial', shown ? 'completed' : 'dismissed');
            if (onCloseCallback) onCloseCallback();
        };

        this.muteGameSound(true);
        this._withTimeout(
            this.bridge.send('VKWebAppShowNativeAds', { ad_format: 'interstitial' }),
            60000,
            null
        ).then((response) => {
            if (response?.result === true) {
                AnalyticsManager.logAdImpression('interstitial', 'started');
                finish(true);
            } else {
                AnalyticsManager.logAdImpression('interstitial', 'failed');
                finish(false);
            }
        }).catch(() => {
            AnalyticsManager.logAdImpression('interstitial', 'failed');
            finish(false);
        });
    }

    showRewardedVideo(onRewardCallback, onCloseCallback, onErrorCallback) {
        if (this._adInProgress) {
            const error = new Error('Ad already in progress');
            if (onErrorCallback) onErrorCallback(error);
            if (onCloseCallback) onCloseCallback();
            return;
        }
        if (!this.bridge) {
            const error = new Error('VK Bridge недоступен');
            if (onErrorCallback) onErrorCallback(error);
            if (onCloseCallback) onCloseCallback();
            return;
        }

        this._adInProgress = true;
        AnalyticsManager.logAdImpression('rewarded', 'requested');

        let finished = false;
        const finish = ({ shown, rewarded, error }) => {
            if (finished) return;
            finished = true;
            this._adInProgress = false;
            this.muteGameSound(false);

            if (rewarded) {
                // VK: награда только при result === true.
                AnalyticsManager.logAdImpression('rewarded', 'completed');
                if (onRewardCallback) onRewardCallback();
            } else {
                AnalyticsManager.logAdImpression('rewarded', shown ? 'dismissed' : 'failed');
                if (onErrorCallback) onErrorCallback(error || new Error('Rewarded ad not completed'));
            }
            if (onCloseCallback) onCloseCallback();
        };

        this.muteGameSound(true);
        this._withTimeout(
            this.bridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' }),
            60000,
            null
        ).then((response) => {
            if (response?.result === true) {
                AnalyticsManager.logAdImpression('rewarded', 'started');
                finish({ shown: true, rewarded: true });
            } else {
                finish({ shown: false, rewarded: false, error: new Error('VK rewarded ad not shown') });
            }
        }).catch((error) => {
            finish({ shown: false, rewarded: false, error });
        });
    }

    onNetworkOnline() {
        if (this.needsCloudSync) {
            this.retryCloudSync().catch(() => {});
        }
    }
}
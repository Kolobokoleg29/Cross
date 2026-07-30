// src/repositories/CloudRepository.js
import { eventBus } from './EventBus';
import { devLog } from '../utils/logger.js';

export class CloudRepository {
    /**
     * @param {Object} player - объект player из Яндекс SDK
     * @param {EconomyRepository} economyRepo
     * @param {ProgressRepository} progressRepo
     * @param {DailyRepository} dailyRepo
     * @param {SettingsRepository} settingsRepo
     * @param {PurchasesRepository} purchasesRepo
     * @param {CloudMetaRepository} metaRepo
     * @param {QuestsRepository} questsRepo
     */
    constructor(player, economyRepo, progressRepo, dailyRepo, settingsRepo, purchasesRepo, metaRepo, questsRepo) {
        this.player = player;
        this.economy = economyRepo;
        this.progress = progressRepo;
        this.daily = dailyRepo;
        this.settings = settingsRepo;
        this.purchases = purchasesRepo;
        this.meta = metaRepo;
        this.quests = questsRepo;
        this.needsSync = false;
    }

    setPlayer(player) {
        this.player = player;
    }

    /**
     * Загрузить данные из облака и синхронизировать с локальными репозиториями
     * @returns {Promise<boolean>} true если загрузка и синхронизация прошли успешно
     */
    async load() {
        if (!this.player) {
            console.warn('[CloudRepository] Player не инициализирован, пропускаем загрузку');
            // ✅ Отмечаем, что синхронизация потребуется позже (когда player станет доступен,
            // например после восстановления сети) — иначе автоматический retry по событию
            // 'online' никогда не сработает, так как needsSync останется false.
            this.needsSync = true;
            return false;
        }

        try {
            const cloudData = await this.player.getData();
            if (!cloudData || Object.keys(cloudData).length === 0) {
                devLog('[CloudRepository] Облако пустое');
                return false;
            }

            const localTime = this.meta.lastSaveTime;
            const cloudTime = cloudData.lastSaveTime || 0;

            if (cloudTime > localTime) {
                devLog('[CloudRepository] Данные из облака новее, обновляем локальные репозитории');
                this._applyCloudData(cloudData);
                this.meta.lastSaveTime = cloudTime;
                // ✅ Сбрасываем флаг синхронизации после успешного применения
                this.needsSync = false;
                eventBus.emit('cloudSynced', cloudData);
                return true;
            } else {
                devLog('[CloudRepository] Локальные данные новее или равны, отправляем в облако');
                await this.save();
                // После сохранения needsSync уже сброшен в save()
                return false;
            }
        } catch (error) {
            console.warn('[CloudRepository] Ошибка загрузки из облака:', error);
            this.needsSync = true;
            return false;
        }
    }

    /**
     * Сохранить текущее состояние репозиториев в облако
     * @returns {Promise<boolean>}
     */
    async save() {
        if (!this.player) {
            console.warn('[CloudRepository] Player не инициализирован, пропускаем сохранение');
            this.needsSync = true;
            return false;
        }

        try {
            const data = this._collectData();
            data.lastSaveTime = Date.now();
            await this.player.setData(data);
            this.meta.lastSaveTime = data.lastSaveTime;
            devLog('[CloudRepository] Данные успешно сохранены в облако');
            this.needsSync = false;
            return true;
        } catch (error) {
            console.warn('[CloudRepository] Ошибка сохранения в облако:', error);
            this.needsSync = true;
            return false;
        }
    }

    async retrySync() {
        if (!this.needsSync) return;
        devLog('[CloudRepository] Повторная синхронизация');
        await this.save();
        await this.load();
    }

    /**
     * Безопасно применить данные из облака с валидацией всех полей
     * @param {Object} cloudData
     * @private
     */
    _applyCloudData(cloudData) {
        // ─── Экономика (монеты) ────────────────────────────
        if (cloudData.coins !== undefined) {
            const coins = Number(cloudData.coins);
            if (!isNaN(coins) && coins >= 0) {
                this.economy.setCoins(coins);
            } else {
                console.warn('[CloudRepository] Некорректное значение coins, пропущено:', cloudData.coins);
            }
        }

        // ─── Прогресс ──────────────────────────────────────
        if (cloudData.currentLevel !== undefined) {
            const level = Number(cloudData.currentLevel);
            if (!isNaN(level) && level >= 1) {
                this.progress.setCurrentLevel(level);
            } else {
                console.warn('[CloudRepository] Некорректное значение currentLevel, пропущено:', cloudData.currentLevel);
            }
        }

        // masterHistory – только массив строк
        if (cloudData.masterHistory !== undefined) {
            if (Array.isArray(cloudData.masterHistory)) {
                const filtered = cloudData.masterHistory.filter(item => typeof item === 'string');
                if (filtered.length > 0) {
                    this.progress._masterHistory = filtered;
                    this.progress._persist();
                } else {
                    console.warn('[CloudRepository] masterHistory пуст или содержит не-строки, пропущено');
                }
            } else {
                console.warn('[CloudRepository] masterHistory не массив, пропущено');
            }
        }

        // bonusWords – только массив строк
        if (cloudData.bonusWords !== undefined) {
            if (Array.isArray(cloudData.bonusWords)) {
                const filtered = cloudData.bonusWords.filter(item => typeof item === 'string');
                if (filtered.length > 0) {
                    this.progress._bonusWords = filtered;
                    this.progress._persist();
                } else {
                    console.warn('[CloudRepository] bonusWords пуст или содержит не-строки, пропущено');
                }
            } else {
                console.warn('[CloudRepository] bonusWords не массив, пропущено');
            }
        }

        // ─── Ежедневные награды ──────────────────────────
        if (cloudData.dailyStreak !== undefined) {
            const streak = Number(cloudData.dailyStreak);
            if (!isNaN(streak) && streak >= 0) {
                this.daily._dailyStreak = streak;
            } else {
                console.warn('[CloudRepository] Некорректное значение dailyStreak, пропущено:', cloudData.dailyStreak);
            }
        }

        if (cloudData.lastClaimDate !== undefined) {
            if (typeof cloudData.lastClaimDate === 'string' || cloudData.lastClaimDate === null) {
                this.daily._lastClaimDate = cloudData.lastClaimDate;
            } else {
                console.warn('[CloudRepository] Некорректное значение lastClaimDate, пропущено:', cloudData.lastClaimDate);
            }
        }
        // Сохраняем ежедневные изменения (если что-то изменилось)
        this.daily._persist();

        // ─── Настройки звука ──────────────────────────────
        if (cloudData.isMuted !== undefined) {
            if (typeof cloudData.isMuted === 'boolean') {
                this.settings.setMuted(cloudData.isMuted);
            } else {
                console.warn('[CloudRepository] Некорректное значение isMuted, пропущено:', cloudData.isMuted);
            }
        }

        if (cloudData.isMusicMuted !== undefined) {
            if (typeof cloudData.isMusicMuted === 'boolean') {
                this.settings.setMusicMuted(cloudData.isMusicMuted);
            } else {
                console.warn('[CloudRepository] Некорректное значение isMusicMuted, пропущено:', cloudData.isMusicMuted);
            }
        }

        if (cloudData.isSfxMuted !== undefined) {
            if (typeof cloudData.isSfxMuted === 'boolean') {
                this.settings.setSfxMuted(cloudData.isSfxMuted);
            } else {
                console.warn('[CloudRepository] Некорректное значение isSfxMuted, пропущено:', cloudData.isSfxMuted);
            }
        }

        // ─── Покупки ──────────────────────────────────────
        if (cloudData.adsRemoved !== undefined) {
            if (typeof cloudData.adsRemoved === 'boolean') {
                this.purchases.setAdsRemoved(cloudData.adsRemoved);
            } else {
                console.warn('[CloudRepository] Некорректное значение adsRemoved, пропущено:', cloudData.adsRemoved);
            }
        }

        if (cloudData.starterPackBought !== undefined) {
            if (typeof cloudData.starterPackBought === 'boolean') {
                this.purchases.setStarterPackBought(cloudData.starterPackBought);
            } else {
                console.warn('[CloudRepository] Некорректное значение starterPackBought, пропущено:', cloudData.starterPackBought);
            }
        }

        // ─── Квесты ──────────────────────────────────────
        if (cloudData.quests !== undefined && cloudData.questsLastDate !== undefined) {
            if (Array.isArray(cloudData.quests) && typeof cloudData.questsLastDate === 'string') {
                // Дополнительно можно проверить структуру каждого квеста, но оставляем на усмотрение репозитория
                this.quests.setQuests(cloudData.quests, cloudData.questsLastDate);
            } else {
                console.warn('[CloudRepository] Некорректные данные квестов, пропущено');
            }
        }
    }

    /**
     * Собрать данные из репозиториев для отправки в облако
     * @returns {Object}
     * @private
     */
    _collectData() {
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
            lastSaveTime: Date.now()
        };
    }
}
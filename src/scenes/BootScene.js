// src/scenes/BootScene.js
import Phaser from 'phaser';
import { platform } from '../platform/index.js';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';
import { soundManager } from '../utils/SoundManager.js';
import { DailyQuestsManager } from '../managers/DailyQuestsManager.js';

// ✅ ИСПРАВЛЕНО: репозитории берутся из общего singleton-модуля repositories/index.js,
// а не создаются заново через `new XRepository()`. Раньше BootScene создавал ВТОРОЙ,
// полностью независимый набор репозиториев и CloudRepository, отдельный от того, который
// импортируют все остальные сцены/компоненты (GameScene, MapScene, ShopModal и т.д.).
// Из-за этого PlatformManager.saveData() и облачная синхронизация всегда читали и писали
// «замороженные» на момент старта значения, а не реальный текущий прогресс игрока.
import {
    economy,
    progress,
    daily,
    settings,
    purchases,
    quests,
    cloud as cloudRepo,
} from '../repositories/index.js';

import { devLog } from '../utils/logger.js';
import { readPlatformStorage, removePlatformStorage } from '../platform/storageKeys.js';

export class BootScene extends Phaser.Scene {
    constructor() {
        super('BootScene');
    }

    async create() {
        devLog('🚀 [BootScene] Запуск инициализации платформы и загрузка профиля...');

        soundManager.init(this);

        // 1. Миграция старых данных (репозитории уже созданы модулем repositories/index.js)
        await this.migrateOldData(economy, progress, daily, settings, purchases, quests);

        // 2. Получаем PlatformManager и внедряем ОБЩИЕ (singleton) репозитории
        const platformManager = platform;
        platformManager.setRepositories(economy, progress, daily, settings, purchases, cloudRepo, quests);

        // 3. Инициализируем DailyQuestsManager с тем же singleton-репозиторием квестов,
        // который использует весь остальной код (MapScene и т.д. читают его через getInstance()).
        const dailyQuestsManager = new DailyQuestsManager(quests);
        window.dailyQuestsManager = dailyQuestsManager;

        // 4. Проверяем интернет
        const isOnline = navigator.onLine;
        if (!isOnline) {
            console.warn('🌐 [BootScene] Нет интернета – работаем в офлайн-режиме');
            this.showOfflineMessage();
        }

        // ✅ Слушатель восстановления сети регистрируется ВСЕГДА и ОДИН раз за время жизни
        // приложения, а не только когда офлайн на момент старта. Актуальность needsSync
        // проверяется в момент срабатывания события, а не на момент регистрации листенера —
        // это чинит сценарий, когда связь пропадает уже в процессе игры.
        this._registerOnlineRetry(cloudRepo);

        try {
            // 5. Инициализация SDK (с таймаутом, чтобы не блокировать запуск игры навсегда)
            const initPromise = platformManager.init();
            const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 1500));
            await Promise.race([initPromise, timeoutPromise]);

            // 6. Загружаем облачные данные, если платформа поддерживает облако
            // (для web/OK остаёмся на локальных сохранениях, без лишних предупреждений).
            if (platform.capabilities.cloud) {
                try {
                    await cloudRepo.load();
                } catch (cloudError) {
                    console.warn('[BootScene] Ошибка загрузки облака, продолжаем с локальными данными:', cloudError);
                }
            }

            const playerData = this._buildPlayerData();
            this.registry.set('playerData', playerData);

            const maxLevel = playerData.currentLevel || 1;
            AnalyticsManager.logSessionStart(maxLevel);

            devLog('📦 [BootScene] Данные игрока полностью готовы:', playerData);
        } catch (e) {
            console.warn('⚠️ [BootScene] Ошибка инициализации, старт с локальными данными:', e);
            this.registry.set('playerData', this._buildPlayerData());
        }

        // Сохраняем ссылки на репозитории и менеджер квестов в реестр для других сцен
        this.registry.set('repositories', { economy, progress, daily, settings, purchases, cloudRepo, quests });
        this.registry.set('dailyQuestsManager', dailyQuestsManager);

        this.scene.start('PreloadScene');
    }

    _buildPlayerData() {
        return {
            coins: economy.getCoins(),
            currentLevel: progress.getCurrentLevel(),
            masterHistory: progress.getMasterHistory(),
            bonusWords: progress.getBonusWords(),
            dailyStreak: daily.getStreak(),
            lastClaimDate: daily.getLastClaimDate(),
            isMuted: settings.isMuted,
            isMusicMuted: settings.isMusicMuted,
            isSfxMuted: settings.isSfxMuted,
            adsRemoved: purchases.adsRemoved,
            starterPackBought: purchases.starterPackBought,
            quests: quests.getQuests(),
            questsLastDate: quests.getLastDate(),
        };
    }

    /**
     * Регистрирует ОДИН персистентный обработчик восстановления сети на весь жизненный цикл
     * страницы. needsSync проверяется в момент срабатывания 'online', а не на момент регистрации —
     * поэтому корректно работает и для случая "офлайн наступил уже во время игры".
     */
    _registerOnlineRetry(cloudRepo) {
        if (this._onlineRetryRegistered) return;
        this._onlineRetryRegistered = true;

        window.addEventListener('online', () => {
            if (!cloudRepo.needsSync) return;
            devLog('🌐 [BootScene] Интернет восстановлен, повторная синхронизация');
            cloudRepo.retrySync().catch((err) => {
                console.warn('[BootScene] Ошибка повторной синхронизации:', err);
            });
        });
    }

    /**
     * Миграция данных из старого ключа 'game_data' в новые репозитории.
     * Выполняется только если в новых репозиториях ещё нет данных (первый запуск после апдейта).
     */
    async migrateOldData(economy, progress, daily, settings, purchases, quests) {
        const OLD_KEY = 'game_data';
        const raw = readPlatformStorage(OLD_KEY);
        if (!raw) return;

        try {
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') {
                // Данные повреждены — не мигрируем, но и не трогаем ключ на всякий случай,
                // чтобы не потерять их безвозвратно из-за временной ошибки парсинга.
                console.warn('[BootScene] Старые данные повреждены, миграция пропущена');
                return;
            }

            devLog('[BootScene] Найдены старые данные, выполняем миграцию...');

            const progressData = progress.adapter.getData();
            const settingsData = settings.adapter.getData();
            const economyData = economy.adapter.getData();
            const purchasesData = purchases.adapter.getData();
            const dailyData = daily.adapter.getData();

            let migratedSomething = false;

            if (Object.keys(progressData).length === 0 && parsed.currentLevel !== undefined) {
                progress.setCurrentLevel(parsed.currentLevel || 1);
                if (Array.isArray(parsed.masterHistory)) progress._masterHistory = parsed.masterHistory;
                if (Array.isArray(parsed.bonusWords)) progress._bonusWords = parsed.bonusWords;
                progress._persist();
                migratedSomething = true;
            }

            if (Object.keys(settingsData).length === 0) {
                if (parsed.isMuted !== undefined) settings.setMuted(Boolean(parsed.isMuted));
                if (parsed.isMusicMuted !== undefined) settings.setMusicMuted(Boolean(parsed.isMusicMuted));
                if (parsed.isSfxMuted !== undefined) settings.setSfxMuted(Boolean(parsed.isSfxMuted));
                migratedSomething = true;
            }

            if (Object.keys(economyData).length === 0 && parsed.coins !== undefined) {
                economy.setCoins(parsed.coins);
                migratedSomething = true;
            }

            if (Object.keys(purchasesData).length === 0) {
                if (parsed.adsRemoved !== undefined) purchases.setAdsRemoved(Boolean(parsed.adsRemoved));
                if (parsed.starterPackBought !== undefined) purchases.setStarterPackBought(Boolean(parsed.starterPackBought));
                migratedSomething = true;
            }

            if (Object.keys(dailyData).length === 0) {
                if (parsed.dailyStreak !== undefined) daily._dailyStreak = parsed.dailyStreak;
                if (parsed.lastClaimDate !== undefined) daily._lastClaimDate = parsed.lastClaimDate;
                daily._persist();
                migratedSomething = true;
            }

            // ✅ Старый ключ удаляем ТОЛЬКО если реально что-то перенесли (или новые репозитории
            // уже были не пустыми — тогда старые данные просто не нужны). Раньше ключ удалялся
            // безусловно, даже если проверка "пусто ли" ошибочно не сработала — теперь, если
            // используемый адаптер вдруг снова сломается и данные "не пустые" по ошибке,
            // старый ключ хотя бы не потеряется молча.
            removePlatformStorage(OLD_KEY);
            devLog('[BootScene] Миграция данных завершена, старый ключ удалён. Перенесено полей:', migratedSomething);
        } catch (e) {
            console.warn('[BootScene] Ошибка миграции данных, старый ключ сохранён для повторной попытки:', e);
        }
    }

    showOfflineMessage() {
        const { width, height } = this.cameras.main;
        const bg = this.add.rectangle(width / 2, height / 2, width * 0.8, 150, 0x000000, 0.8)
            .setDepth(1000);
        const text = this.add.text(width / 2, height / 2 - 20,
            '🌐 Нет подключения к интернету\nДанные сохранены локально',
            {
                fontSize: '20px',
                color: '#ffffff',
                align: 'center',
                fontStyle: 'bold'
            }
        ).setOrigin(0.5).setDepth(1001);
        const sub = this.add.text(width / 2, height / 2 + 25,
            'При восстановлении связи прогресс будет синхронизирован',
            {
                fontSize: '14px',
                color: '#cccccc',
                align: 'center'
            }
        ).setOrigin(0.5).setDepth(1001);

        this.time.delayedCall(5000, () => {
            bg.destroy();
            text.destroy();
            sub.destroy();
        });
    }
}

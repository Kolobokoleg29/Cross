// src/managers/DailyQuestsManager.js
export class DailyQuestsManager {
    static instance = null;

    /**
     * @param {QuestsRepository} questsRepo - репозиторий квестов (внедряется)
     */
    constructor(questsRepo) {
        if (DailyQuestsManager.instance) {
            return DailyQuestsManager.instance;
        }

        if (!questsRepo) {
            throw new Error('[DailyQuestsManager] QuestsRepository не передан');
        }

        this.questsRepo = questsRepo;
        this._ensureDailyQuests();

        DailyQuestsManager.instance = this;
    }

    static getInstance() {
        if (!DailyQuestsManager.instance) {
            throw new Error('[DailyQuestsManager] Сначала вызовите constructor с репозиторием');
        }
        return DailyQuestsManager.instance;
    }

    /**
     * Статический метод для трекинга событий
     */
    static trackEvent(type, amount = 1) {
        const manager = DailyQuestsManager.getInstance();
        manager._trackEvent(type, amount);
    }

    _trackEvent(type, amount = 1) {
        this._ensureDailyQuests();

        switch (type) {
            case 'level_complete':
            case 'level_win':
            case 'levels_completed':
                this.questsRepo.updateProgress('levels_completed', amount);
                break;
            case 'use_hint':
            case 'use_hints':
                this.questsRepo.updateProgress('use_hints', amount);
                break;
            case 'watch_ad':
                this.questsRepo.updateProgress('watch_ad', amount);
                break;
            default:
                this.questsRepo.updateProgress(type, amount);
                break;
        }
    }

    /**
     * Проверяет, не наступил ли новый день. Если да – генерирует новые квесты.
     */
    _ensureDailyQuests() {
        const today = new Date().toDateString();
        const lastDate = this.questsRepo.getLastDate();

        if (lastDate !== today) {
            this._generateDailyQuests(today);
        }
    }

    _generateDailyQuests(todayDate) {
        const newQuests = [
            {
                id: 'levels_completed',
                title: 'Пройти 3 уровня',
                progress: 0,
                maxProgress: 3,
                reward: 50,
                claimed: false
            },
            {
                id: 'use_hints',
                title: 'Использовать 2 подсказки',
                progress: 0,
                maxProgress: 2,
                reward: 30,
                claimed: false
            },
            {
                id: 'watch_ad',
                title: 'Посмотреть 1 рекламу',
                progress: 0,
                maxProgress: 1,
                reward: 40,
                claimed: false
            }
        ];
        this.questsRepo.setQuests(newQuests, todayDate);
    }

    getQuests() {
        this._ensureDailyQuests();
        return this.questsRepo.getQuests();
    }

    hasUnclaimedQuests() {
        this._ensureDailyQuests();
        return this.questsRepo.hasUnclaimedQuests();
    }

    claimReward(questId) {
        this._ensureDailyQuests();
        return this.questsRepo.claimReward(questId);
    }
}
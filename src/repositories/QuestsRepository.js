// src/repositories/QuestsRepository.js
import { StorageAdapter } from './StorageAdapter';
import { eventBus } from './EventBus';

export class QuestsRepository {
    constructor() {
        this.adapter = new StorageAdapter('game_quests');
        const data = this.adapter.getData();
        this._quests = data.quests || [];
        this._lastDate = data.lastDate || null;
    }

    getQuests() {
        return this._quests.map(q => ({ ...q }));
    }

    getLastDate() {
        return this._lastDate;
    }

    setQuests(quests, lastDate) {
        this._quests = quests.map(q => ({ ...q }));
        this._lastDate = lastDate;
        this._persist();
        eventBus.emit('questsUpdated', this._quests);
    }

    updateProgress(questId, amount = 1) {
        const quest = this._quests.find(q => q.id === questId && !q.claimed && q.progress < q.maxProgress);
        if (quest) {
            quest.progress = Math.min(quest.progress + amount, quest.maxProgress);
            this._persist();
            eventBus.emit('questProgressUpdated', { questId, progress: quest.progress });
            return true;
        }
        return false;
    }

    claimReward(questId) {
        const quest = this._quests.find(q => q.id === questId);
        if (quest && quest.progress >= quest.maxProgress && !quest.claimed) {
            quest.claimed = true;
            this._persist();
            eventBus.emit('questClaimed', { questId, reward: quest.reward });
            return quest.reward;
        }
        return 0;
    }

    hasUnclaimedQuests() {
        return this._quests.some(q => q.progress >= q.maxProgress && !q.claimed);
    }

    // Для проверки смены дня
    isNewDay(todayDate) {
        return this._lastDate !== todayDate;
    }

    _persist() {
        const data = this.adapter.getData();
        data.quests = this._quests;
        data.lastDate = this._lastDate;
        this.adapter.save();
    }

    reset() {
        this._quests = [];
        this._lastDate = null;
        this._persist();
    }
}
// src/repositories/DailyRepository.js
import { StorageAdapter } from './StorageAdapter';
import { eventBus } from './EventBus';

export class DailyRepository {
    constructor() {
        this.adapter = new StorageAdapter('game_daily');
        const data = this.adapter.getData();
        this._dailyStreak = data.dailyStreak || 0;
        this._lastClaimDate = data.lastClaimDate || null;
    }

    getStreak() {
        return this._dailyStreak;
    }

    getLastClaimDate() {
        return this._lastClaimDate;
    }

    getStreakInfo() {
        const today = new Date().toDateString();
        const canClaim = this._lastClaimDate !== today;
        return {
            streak: this._dailyStreak,
            canClaim: canClaim,
            lastClaimDate: this._lastClaimDate
        };
    }

    calculateRewardForStreak(streak) {
        // Базовая награда: 10 + 5 * (streak - 1), но не более 100
        return Math.min(10 + (streak - 1) * 5, 100);
    }

    claimReward() {
        const today = new Date().toDateString();
        if (this._lastClaimDate === today) {
            return null; // уже получал сегодня
        }

        const yesterday = new Date(Date.now() - 86400000).toDateString();
        if (this._lastClaimDate === yesterday) {
            this._dailyStreak += 1;
        } else {
            this._dailyStreak = 1;
        }
        this._lastClaimDate = today;
        this._persist();
        const rewardAmount = this.calculateRewardForStreak(this._dailyStreak);
        // ✅ ИСПРАВЛЕНО: поле называлось "reward" в событии, но "rewardAmount" в возвращаемом
        // значении — несогласованность имён для одного и того же значения.
        eventBus.emit('dailyClaimed', { streak: this._dailyStreak, rewardAmount });
        return { streak: this._dailyStreak, rewardAmount };
    }

    resetStreak() {
        this._dailyStreak = 0;
        this._lastClaimDate = null;
        this._persist();
        eventBus.emit('dailyReset');
    }

    _persist() {
        const data = this.adapter.getData();
        data.dailyStreak = this._dailyStreak;
        data.lastClaimDate = this._lastClaimDate;
        this.adapter.save();
    }
}
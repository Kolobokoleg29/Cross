// src/managers/DailyRewardManager.js
import { daily } from '../repositories/index.js';

export class DailyRewardManager {
    isAvailable() {
        const info = daily.getStreakInfo();
        return Boolean(info && info.canClaim);
    }

    claimReward() {
        return daily.claimReward();
    }

    getStreakInfo() {
        return daily.getStreakInfo();
    }

    getStreak() {
        const info = daily.getStreakInfo();
        return info ? info.streak : 0;
    }
}

export const dailyRewardManager = new DailyRewardManager();
export default dailyRewardManager;
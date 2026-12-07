// src/managers/AnalyticsManager.js
import { devLog } from '../utils/logger.js';
import { PLATFORM } from '../platform/config.js';

export class AnalyticsManager {
    static METRIKA_ID = Number(import.meta.env.VITE_METRIKA_ID || 111028773);
    static PLATFORM = PLATFORM;

    /**
     * Отправка события в аналитику текущей платформы.
     * На VK/OK события не теряются: они остаются в devLog и могут быть
     * перенаправлены в платформенную аналитику адаптером.
     * @param {string} eventName - название события
     * @param {Object} params - параметры события
     */
    static sendEvent(eventName, params = {}) {
        const enrichedParams = { platform: this.PLATFORM, ...params };

        if (this.PLATFORM === 'yandex' && typeof window.ym === 'function') {
            try {
                window.ym(this.METRIKA_ID, 'params', { [eventName]: enrichedParams });
                window.ym(this.METRIKA_ID, 'reachGoal', eventName, enrichedParams);
                devLog(`📊 [Analytics] Event: ${eventName}`, enrichedParams);
            } catch (e) {
                console.warn('⚠️ [Analytics] Ошибка Метрики:', e);
            }
        } else {
            devLog(`📡 [Analytics:${this.PLATFORM}] ${eventName}:`, enrichedParams);
        }
    }

    /**
     * Алиас для sendEvent (для обратной совместимости с вызовами logEvent)
     */
    static logEvent(eventName, params = {}) {
        this.sendEvent(eventName, params);
    }

    static logLevelStart(levelIndex, isPreset = false) {
        this.sendEvent('level_start', { level_number: levelIndex + 1, is_preset: isPreset });
    }

    static logLevelComplete(levelIndex, durationSec, hintsCount = 0, isFallback = false) {
        this.sendEvent('level_complete', { level_number: levelIndex + 1, duration_sec: durationSec, hints_used: hintsCount, is_fallback: isFallback });
    }

    static logGeneratorPerf(levelIndex, executionTimeMs, isFallback = false, failureReason = null) {
        this.sendEvent('generator_perf', { level_number: levelIndex + 1, time_ms: parseFloat(executionTimeMs), is_fallback: isFallback, reason: failureReason || 'success' });
    }

    static logStoryUnlocked(chapterNumber, levelIndex, artifactName = null) {
        this.sendEvent('story_unlocked', { chapter_number: chapterNumber, level_number: levelIndex + 1, artifact: artifactName || 'none' });
    }

    static logCoinTransaction(actionType, amount, sourceOrItem) {
        this.sendEvent(`coins_${actionType}`, { amount, details: sourceOrItem });
    }

    static logHintUsed(hintType, levelIndex) {
        this.sendEvent('hint_used', { type: hintType, level_number: levelIndex + 1 });
    }

    static logAdImpression(adType, status, placement = 'default') {
        this.sendEvent('ad_impression', { type: adType, status, placement });
    }

    static logSessionStart(maxLevelReached) {
        this.sendEvent('session_start', { max_level_reached: maxLevelReached });
    }

    static logSessionEnd(sessionDurationSec, levelsCompleted) {
        this.sendEvent('session_end', { duration_sec: sessionDurationSec, levels_completed: levelsCompleted });
    }
}
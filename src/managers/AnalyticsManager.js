// src/managers/AnalyticsManager.js
import { devLog } from '../utils/logger.js';
import { PLATFORM } from '../platform/config.js';
import { AnalyticsTracker } from '../analytics/crossword-analytics.js';
import { ANALYTICS_PLATFORM_MAPPING } from '../analytics/crossword-event-catalog.js';

const LEGACY_EVENT_NAME = /^[a-z][a-z0-9_]{0,63}$/u;
const LEGACY_FORBIDDEN_KEY = /(?:^|_)(?:answer|answers|clue|clues|quote|quotes|text|title|save|snapshot|state|history|entries|fixed|letters|token|secret|password|email|phone|url|uri|query|user|profile|player|device|error|message|stack|cookie|session)(?:$|_)/iu;
const LEGACY_UNSAFE_VALUE = /(?:https?:)?\/\/|[@?#=\/\\%+]|^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.|[\u0000-\u001f\u007f]/iu;

function sanitizeLegacyParams(params) {
    if (!params || typeof params !== 'object' || Array.isArray(params)) return {};
    const safe = {};
    for (const key of Object.keys(params).slice(0, 24)) {
        const normalizedKey = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
        if (LEGACY_FORBIDDEN_KEY.test(normalizedKey)) continue;
        const value = params[key];
        if (typeof value === 'boolean') {
            safe[key] = value;
        } else if (typeof value === 'number' && Number.isFinite(value)) {
            safe[key] = value;
        } else if (typeof value === 'string' && value.length > 0 && value.length <= 128 && !LEGACY_UNSAFE_VALUE.test(value)) {
            // Старые события могут содержать короткие русские названия артефактов,
            // поэтому здесь сохранён ограниченный legacy-формат. URL/query/PII,
            // control chars и чувствительные ключи отсекаются. Новые события обязаны
            // идти через строгий token-only trackEvent(name, params).
            safe[key] = value;
        }
    }
    return safe;
}

export class AnalyticsManager {
    static METRIKA_ID = Number(import.meta.env.VITE_METRIKA_ID || 111028773);
    static PLATFORM = PLATFORM;
    static _tracker = new AnalyticsTracker({ platform: PLATFORM });

    /**
     * Новый безопасный catalog boundary. Возвращает результат синхронно,
     * но не ждёт transport и никогда не бросает ошибку в игровой код.
     * @param {string} eventName - имя из CROSSWORD_EVENT_CATALOG
     * @param {Object} params - только allowlisted примитивы каталога
     * @param {{idempotencyKey?: string, eventId?: string}|string} options - operation/attempt key
     */
    static trackEvent(eventName, params = {}, options = {}) {
        try {
            const result = this._tracker.trackEvent(eventName, params, options);
            // Даже кастомный adapter/tracker не должен оставлять unhandled rejection.
            if (result && (typeof result === 'object' || typeof result === 'function') && typeof result.then === 'function') {
                Promise.resolve(result).catch(() => {});
            }
            return result;
        } catch {
            return Object.freeze({
                ok: false,
                accepted: false,
                duplicate: false,
                reason: 'analytics_internal_error',
                event_id: null,
            });
        }
    }

    static trackEventOnce(eventName, params = {}, idempotencyKey, options = {}) {
        const normalizedOptions = options && typeof options === 'object' ? options : {};
        return this.trackEvent(eventName, params, { ...normalizedOptions, idempotencyKey });
    }

    static getAnalyticsTracker() {
        return this._tracker;
    }

    static setAnalyticsTracker(tracker) {
        if (tracker && typeof tracker.trackEvent === 'function') this._tracker = tracker;
        return this._tracker;
    }

    static setAnalyticsTransport(transport) {
        return this._tracker.setTransport(transport);
    }

    static getAnalyticsTransport() {
        return this._tracker.transport;
    }

    static getAnalyticsEvents() {
        return this._tracker.getEvents();
    }

    static clearAnalyticsEvents() {
        this._tracker.clear();
    }

    static getAnalyticsPlatformStatus() {
        return ANALYTICS_PLATFORM_MAPPING[this.PLATFORM] ?? Object.freeze({ transport: 'none', live: false, status: 'BLOCKED' });
    }

    /**
     * Legacy compatibility transport для старых вызовов вне crossword catalog.
     * Новые события воронки используют только trackEvent().
     * @param {string} eventName - название события
     * @param {Object} params - параметры события
     */
    static sendEvent(eventName, params = {}) {
        if (typeof eventName !== 'string' || !LEGACY_EVENT_NAME.test(eventName)) {
            return { ok: false, accepted: false, legacy: true, reason: 'invalid_event_name' };
        }
        let safeParams;
        try {
            safeParams = sanitizeLegacyParams(params);
        } catch {
            safeParams = {};
        }
        const enrichedParams = { ...safeParams, platform: this.PLATFORM };

        if (this.PLATFORM === 'yandex' && typeof window !== 'undefined' && typeof window.ym === 'function') {
            try {
                window.ym(this.METRIKA_ID, 'params', { [eventName]: enrichedParams });
                window.ym(this.METRIKA_ID, 'reachGoal', eventName, enrichedParams);
                devLog(`📊 [Analytics] Event: ${eventName}`, enrichedParams);
                return { ok: true, accepted: true, legacy: true };
            } catch (e) {
                console.warn('⚠️ [Analytics] Ошибка Метрики:', e);
                return { ok: false, accepted: false, legacy: true, reason: 'transport_failed' };
            }
        }

        devLog(`📡 [Analytics:${this.PLATFORM}] ${eventName}:`, enrichedParams);
        return { ok: true, accepted: true, legacy: true };
    }

    /**
     * Алиас для sendEvent (для обратной совместимости с вызовами logEvent)
     */
    static logEvent(eventName, params = {}) {
        return this.sendEvent(eventName, params);
    }

    static logLevelStart(levelIndex, isPreset = false) {
        return this.sendEvent('level_start', { level_number: levelIndex + 1, is_preset: isPreset });
    }

    static logLevelComplete(levelIndex, durationSec, hintsCount = 0, isFallback = false) {
        return this.sendEvent('level_complete', { level_number: levelIndex + 1, duration_sec: durationSec, hints_used: hintsCount, is_fallback: isFallback });
    }

    static logGeneratorPerf(levelIndex, executionTimeMs, isFallback = false, failureReason = null) {
        return this.sendEvent('generator_perf', { level_number: levelIndex + 1, time_ms: parseFloat(executionTimeMs), is_fallback: isFallback, reason: failureReason || 'success' });
    }

    static logStoryUnlocked(chapterNumber, levelIndex, artifactName = null) {
        return this.sendEvent('story_unlocked', { chapter_number: chapterNumber, level_number: levelIndex + 1, artifact: artifactName || 'none' });
    }

    static logCoinTransaction(actionType, amount, sourceOrItem) {
        return this.sendEvent(`coins_${actionType}`, { amount, details: sourceOrItem });
    }

    static logHintUsed(hintType, levelIndex) {
        return this.sendEvent('hint_used', { type: hintType, level_number: levelIndex + 1 });
    }

    static logAdImpression(adType, status, placement = 'default') {
        return this.sendEvent('ad_impression', { type: adType, status, placement });
    }

    static logSessionStart(maxLevelReached) {
        return this.sendEvent('session_start', { max_level_reached: maxLevelReached });
    }

    static logSessionEnd(sessionDurationSec, levelsCompleted) {
        return this.sendEvent('session_end', { duration_sec: sessionDurationSec, levels_completed: levelsCompleted });
    }
}

// src/analytics/crossword-funnel.js
// BP-05B: безопасное инструментирование воронки Crossword.
// Здесь нет SDK/transport: только session/attempt state, coarse buckets и
// идемпотентные вызовы переданного PlatformManager/AnalyticsTracker.

import { createIdempotencyKey } from './crossword-analytics.js';

const MODE_VALUES = new Set(['definition', 'synonym', 'antonym', 'compose', 'unknown']);
const AREA_VALUES = new Set(['boot', 'platform', 'assets', 'storage', 'content', 'gameplay', 'analytics', 'unknown']);
const RECOVERY_ACTIONS = new Set(['retry', 'fallback', 'restore', 'reload', 'continue', 'unknown']);
const SESSION_END_REASONS = new Set(['pagehide', 'visibility_hidden', 'shutdown', 'navigation', 'unknown']);
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/u;

const session = {
    startedAt: null,
    levelsCompleted: 0,
    tracker: null,
    startResult: null,
    endResult: null,
};
const activeAttempts = new Map();
let lifecycle = null;
let attemptSequence = 0;
let operationSequence = 0;

function nowValue(now) {
    try {
        const value = typeof now === 'function' ? now() : Date.now();
        return Number.isFinite(value) ? value : Date.now();
    } catch {
        return Date.now();
    }
}

function trackerAvailable(tracker) {
    return Boolean(tracker && (typeof tracker.trackEvent === 'function' || typeof tracker.trackEventOnce === 'function'));
}

function unavailableResult() {
    return Object.freeze({ ok: false, accepted: false, duplicate: false, event_id: null, reason: 'tracker_unavailable' });
}

function trackOnce(tracker, name, params, idempotencyKey) {
    if (!trackerAvailable(tracker)) return unavailableResult();
    try {
        if (typeof tracker.trackEventOnce === 'function') {
            return tracker.trackEventOnce(name, params, idempotencyKey);
        }
        return tracker.trackEvent(name, params, { idempotencyKey });
    } catch {
        return Object.freeze({ ok: false, accepted: false, duplicate: false, event_id: null, reason: 'tracker_error' });
    }
}

export function safeAnalyticsToken(value, fallback = 'unknown', maxLength = 64) {
    if (typeof value !== 'string' || value.length === 0 || value.length > maxLength || !SAFE_TOKEN.test(value)) {
        return fallback;
    }
    return value;
}

export function analyticsMode(value) {
    return MODE_VALUES.has(value) ? value : 'unknown';
}

export function countBucket(value, { zero = '0', oneTwo = '1_2', threeFive = '3_5', sixPlus = '6_plus' } = {}) {
    const count = Number.isSafeInteger(value) && value > 0 ? value : 0;
    if (count === 0) return zero;
    if (count <= 2) return oneTwo;
    if (count <= 5) return threeFive;
    return sixPlus;
}

export function progressBucket(completed, total) {
    const safeTotal = Number.isSafeInteger(total) && total > 0 ? total : 0;
    const safeCompleted = Number.isSafeInteger(completed) && completed > 0 ? Math.min(completed, safeTotal) : 0;
    if (safeTotal === 0 || safeCompleted === 0) return '0';
    const percent = (safeCompleted / safeTotal) * 100;
    if (percent <= 25) return '1_25';
    if (percent <= 50) return '26_50';
    if (percent <= 75) return '51_75';
    if (percent < 100) return '76_99';
    return '100';
}

export function durationSeconds(milliseconds) {
    const value = Number.isFinite(milliseconds) && milliseconds > 0 ? Math.floor(milliseconds / 1000) : 0;
    return Math.max(0, Math.min(604800, value));
}

export function boundedCounter(value, max = 10000) {
    return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, max) : 0;
}

function createAttemptKey() {
    attemptSequence += 1;
    return `attempt_${Date.now().toString(36)}_${attemptSequence.toString(36)}`;
}

function attemptScopeFor(puzzleId, daily, dailyDateKey) {
    return daily
        ? `daily:${safeAnalyticsToken(dailyDateKey, 'unknown', 32)}`
        : `campaign:${safeAnalyticsToken(puzzleId, 'unknown', 64)}`;
}

function operationKey(...parts) {
    // Все части — внутренние короткие tokens; ключ никогда не попадает в payload.
    return createIdempotencyKey(...parts).slice(0, 128);
}

export function startCrosswordSession({ tracker, entry = 'home', now = () => Date.now() } = {}) {
    const timestamp = nowValue(now);
    if (session.startedAt === null) session.startedAt = timestamp;

    const safeEntry = ['direct', 'home', 'deeplink', 'share', 'notification', 'unknown'].includes(entry)
        ? entry : 'unknown';
    const sameTracker = session.tracker === tracker;
    if (!sameTracker || !session.startResult || session.startResult.reason === 'tracker_unavailable') {
        session.tracker = tracker;
        session.startResult = trackOnce(tracker, 'session_start', { entry: safeEntry }, 'session:start');
    }
    return session.startResult;
}

export function noteCrosswordLevelCompleted() {
    session.levelsCompleted = Math.min(10000, session.levelsCompleted + 1);
    return session.levelsCompleted;
}

export function endCrosswordSession({ tracker = session.tracker, reason = 'unknown', now = () => Date.now() } = {}) {
    const safeReason = SESSION_END_REASONS.has(reason) ? reason : 'unknown';
    if (session.endResult && session.tracker === tracker && session.endResult.reason !== 'tracker_unavailable') {
        return session.endResult;
    }
    const timestamp = nowValue(now);
    if (session.startedAt === null) session.startedAt = timestamp;
    const params = {
        duration_sec: durationSeconds(timestamp - session.startedAt),
        levels_completed: boundedCounter(session.levelsCompleted),
        reason: safeReason,
    };
    session.tracker = tracker;
    session.endResult = trackOnce(tracker, 'session_end', params, 'session:end');
    return session.endResult;
}

export function installCrosswordSessionLifecycle({
    tracker,
    windowTarget = globalThis.window,
    documentTarget = globalThis.document,
    now = () => Date.now(),
} = {}) {
    lifecycle?.cleanup?.();
    const onPageHide = () => { endCrosswordSession({ tracker, reason: 'pagehide', now }); };
    const onVisibility = () => {
        if (documentTarget?.visibilityState === 'hidden') {
            endCrosswordSession({ tracker, reason: 'visibility_hidden', now });
        }
    };
    windowTarget?.addEventListener?.('pagehide', onPageHide);
    documentTarget?.addEventListener?.('visibilitychange', onVisibility);
    const cleanup = () => {
        windowTarget?.removeEventListener?.('pagehide', onPageHide);
        documentTarget?.removeEventListener?.('visibilitychange', onVisibility);
        if (lifecycle?.cleanup === cleanup) lifecycle = null;
    };
    lifecycle = { cleanup, tracker, windowTarget, documentTarget };
    return cleanup;
}

export function beginCrosswordAttempt({
    tracker,
    puzzleId,
    topicId,
    mode,
    daily = false,
    dailyDateKey = null,
    resumed = false,
    attemptScope = null,
} = {}) {
    const scope = attemptScope ?? attemptScopeFor(puzzleId, daily, dailyDateKey);
    let attempt = activeAttempts.get(scope);
    if (!attempt || attempt.terminal) {
        attempt = { key: createAttemptKey(), scope, startTracked: false, terminal: false };
        activeAttempts.set(scope, attempt);
    }

    let startResult = null;
    const alreadyStarted = attempt.startTracked;
    if (!attempt.startTracked) {
        startResult = trackOnce(tracker, 'puzzle_start', {
            puzzle_id: safeAnalyticsToken(puzzleId, 'unknown', 64),
            topic_id: safeAnalyticsToken(topicId, 'unknown', 64),
            mode: analyticsMode(mode),
            daily: daily === true,
            resumed: resumed === true,
        }, operationKey(attempt.key, 'start'));
        // При отсутствии tracker не блокируем будущую попытку: событие можно
        // отправить при следующем initialize, когда platform boundary готова.
        if (trackerAvailable(tracker)) attempt.startTracked = true;
    }

    return Object.freeze({
        attemptKey: attempt.key,
        attemptScope: scope,
        alreadyStarted,
        startResult,
    });
}

export function finishCrosswordAttempt({
    tracker,
    attemptKey,
    attemptScope,
    outcome,
    params = {},
} = {}) {
    if (outcome !== 'complete' && outcome !== 'abandon') {
        return Object.freeze({ ok: false, accepted: false, duplicate: false, event_id: null, reason: 'invalid_outcome' });
    }
    const name = outcome === 'complete' ? 'puzzle_complete' : 'puzzle_abandon';
    const result = trackOnce(tracker, name, params, operationKey(attemptKey, outcome));
    const current = activeAttempts.get(attemptScope);
    if (current?.key === attemptKey) {
        current.terminal = true;
        activeAttempts.delete(attemptScope);
    }
    return result;
}

/**
 * Уникальный operation key для успешных действий внутри attempt.
 * Счётчик живёт только в памяти и не сбрасывается при пересоздании сцены:
 * restore того же attempt не должен превращать новый hint/review в duplicate.
 */
export function nextCrosswordAttemptOperation(attemptKey, category = 'operation') {
    operationSequence += 1;
    const safeAttempt = safeAnalyticsToken(attemptKey, 'attempt', 80);
    const safeCategory = safeAnalyticsToken(category, 'operation', 24);
    return operationKey(safeAttempt, safeCategory, operationSequence);
}

function errorFingerprint(value) {
    return safeAnalyticsToken(String(value ?? 'default'), 'default', 32);
}
export function trackControlledError({
    tracker,
    attemptKey = 'session',
    code,
    area = 'unknown',
    recoverable = true,
    platform = 'web',
    fingerprint = 'default',
} = {}) {
    const safeArea = AREA_VALUES.has(area) ? area : 'unknown';
    const safeCode = safeAnalyticsToken(code, 'unknown_error', 64);
    const safePlatform = ['web', 'vk', 'ok', 'yandex'].includes(platform) ? platform : 'web';
    const key = operationKey(attemptKey, 'error', safeArea, safeCode, errorFingerprint(fingerprint));
    return trackOnce(tracker, 'game_error', {
        code: safeCode,
        area: safeArea,
        recoverable: recoverable === true,
        platform: safePlatform,
    }, key);
}

export function trackGameRecovered({
    tracker,
    attemptKey = 'session',
    code,
    area = 'unknown',
    action = 'unknown',
    fingerprint = 'default',
} = {}) {
    const safeArea = AREA_VALUES.has(area) ? area : 'unknown';
    const safeCode = safeAnalyticsToken(code, 'unknown_error', 64);
    const safeAction = RECOVERY_ACTIONS.has(action) ? action : 'unknown';
    const key = operationKey(attemptKey, 'recovered', safeArea, safeCode, errorFingerprint(fingerprint));
    return trackOnce(tracker, 'game_recovered', {
        code: safeCode,
        area: safeArea,
        action: safeAction,
    }, key);
}

export function getCrosswordFunnelState() {
    return Object.freeze({
        session: Object.freeze({
            startedAt: session.startedAt,
            levelsCompleted: session.levelsCompleted,
            started: Boolean(session.startResult),
            ended: Boolean(session.endResult),
        }),
        activeAttempts: Object.freeze([...activeAttempts.entries()].map(([scope, attempt]) => Object.freeze({
            scope,
            attemptKey: attempt.key,
            startTracked: attempt.startTracked,
            terminal: attempt.terminal,
        }))),
    });
}

/** Только для изолированных unit/evidence runs; production code не вызывает. */
export function resetCrosswordFunnelForTests() {
    lifecycle?.cleanup?.();
    lifecycle = null;
    session.startedAt = null;
    session.levelsCompleted = 0;
    session.tracker = null;
    session.startResult = null;
    session.endResult = null;
    activeAttempts.clear();
    attemptSequence = 0;
    operationSequence = 0;
}
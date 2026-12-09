// src/analytics/index.js
// Публичный API безопасной аналитики. Сцены используют PlatformManager.trackEvent,
// а не импортируют platform SDK/transport напрямую.

export {
    ANALYTICS_APP_VERSION,
    ANALYTICS_CATALOG_VERSION,
    ANALYTICS_EVENTS,
    ANALYTICS_LIMITS,
    ANALYTICS_PLATFORM_MAPPING,
    CROSSWORD_EVENT_CATALOG,
    CROSSWORD_EVENT_NAMES,
    EVENT_CATALOG,
    getAnalyticsEventDefinition,
    inspectAnalyticsEvent,
    isAnalyticsEventName,
    sanitizeAnalyticsEvent,
    sanitizeAnalyticsParams,
    sanitizeEventParams,
} from './crossword-event-catalog.js';

export {
    AnalyticsTracker,
    analyticsTracker,
    clearAnalyticsEvents,
    createAnalyticsTracker,
    createEventId,
    createIdempotencyKey,
    getAnalyticsEvents,
    trackEvent,
    trackEventOnce,
} from './crossword-analytics.js';

export {
    analyticsMode,
    beginCrosswordAttempt,
    boundedCounter,
    countBucket,
    durationSeconds,
    endCrosswordSession,
    finishCrosswordAttempt,
    getCrosswordFunnelState,
    installCrosswordSessionLifecycle,
    noteCrosswordLevelCompleted,
    nextCrosswordAttemptOperation,
    progressBucket,
    resetCrosswordFunnelForTests,
    safeAnalyticsToken,
    startCrosswordSession,
    trackControlledError,
    trackGameRecovered,
} from './crossword-funnel.js';

export {
    WEB_ANALYTICS_EVENT_NAME,
    analyticsTransportStatus,
    dispatchWebAnalyticsEvent,
    isAnalyticsTransport,
} from './platform-transports.js';
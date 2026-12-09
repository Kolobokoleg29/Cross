// src/analytics/platform-transports.js
// BP-05B: только local/Web CustomEvent и явно инжектируемые mock transports.
// Официальные live VK/OK analytics API здесь не вызываются.

export const WEB_ANALYTICS_EVENT_NAME = 'keyword:analytics';

/**
 * Dispatch a sanitized envelope to the page for local inspection.
 * Absence of CustomEvent/DOM is not a gameplay error: the in-memory buffer
 * remains the canonical local transport.
 */
export function dispatchWebAnalyticsEvent(event, {
    target = globalThis.window,
    eventName = WEB_ANALYTICS_EVENT_NAME,
} = {}) {
    try {
        if (!event || typeof target?.dispatchEvent !== 'function') return false;
        const CustomEventConstructor = target.CustomEvent ?? globalThis.CustomEvent;
        if (typeof CustomEventConstructor !== 'function') return false;
        target.dispatchEvent(new CustomEventConstructor(eventName, { detail: event }));
        return true;
    } catch {
        return false;
    }
}

/**
 * A mock transport is intentionally explicit. It receives only the sanitized
 * frozen envelope from AnalyticsTracker and is never treated as live success.
 */
export function isAnalyticsTransport(value) {
    return typeof value === 'function'
        || Boolean(value && typeof value === 'object'
            && (typeof value.trackEvent === 'function' || typeof value.track === 'function'));
}

export function analyticsTransportStatus(platform, transport = null, { web = false } = {}) {
    if (web) {
        return Object.freeze({
            platform: 'web',
            transport: 'memory_custom_event',
            live: false,
            status: 'LOCAL_ONLY',
            customEvent: WEB_ANALYTICS_EVENT_NAME,
        });
    }
    return Object.freeze({
        platform,
        transport: isAnalyticsTransport(transport) ? 'mock' : 'none',
        live: false,
        status: 'BLOCKED',
    });
}
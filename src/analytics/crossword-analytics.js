// src/analytics/crossword-analytics.js
// Неблокирующее безопасное ядро событийной аналитики.
// Transport подключается отдельно и никогда не awaited игровым кодом.

import {
    ANALYTICS_APP_VERSION,
    ANALYTICS_CATALOG_VERSION,
    ANALYTICS_LIMITS,
    getAnalyticsEventDefinition,
    inspectAnalyticsEvent,
} from './crossword-event-catalog.js';

const EVENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/u;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/u;

function stableSerialize(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(',')}}`;
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

export function createEventId() {
    try {
        if (typeof globalThis.crypto?.randomUUID === 'function') {
            return `evt_${globalThis.crypto.randomUUID()}`;
        }
        if (typeof globalThis.crypto?.getRandomValues === 'function') {
            const bytes = new Uint8Array(16);
            globalThis.crypto.getRandomValues(bytes);
            return `evt_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
        }
    } catch {
        // Fall through to the in-memory random fallback.
    }
    return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function isThenable(value) {
    return value !== null && (typeof value === 'object' || typeof value === 'function') && typeof value.then === 'function';
}

function normalizeOptions(options) {
    if (typeof options === 'string') return { idempotencyKey: options };
    if (options && typeof options === 'object' && !Array.isArray(options)) return options;
    return {};
}

function readIdempotencyKey(options) {
    return options.idempotencyKey ?? options.idempotency_key ?? options.onceKey
        ?? options.operationId ?? options.operation_id ?? options.dedupeKey ?? null;
}

function readEventId(options) {
    return options.eventId ?? options.event_id ?? null;
}

export class AnalyticsTracker {
    constructor({
        platform = 'web',
        transport = null,
        now = () => Date.now(),
        maxBufferedEvents = ANALYTICS_LIMITS.maxBufferedEvents,
        maxIdempotencyEntries = ANALYTICS_LIMITS.maxIdempotencyEntries,
    } = {}) {
        this.platform = platform;
        this.transport = transport;
        this.now = now;
        this.maxBufferedEvents = Math.max(1, maxBufferedEvents);
        this.maxIdempotencyEntries = Math.max(1, maxIdempotencyEntries);
        this.events = [];
        this.idempotency = new Map();
        this.eventSequence = 0;
        this.droppedTransportFailures = 0;
    }

    setTransport(transport) {
        const previous = this.transport;
        this.transport = typeof transport === 'function' || (transport && typeof transport === 'object') ? transport : null;
        return previous;
    }

    getEvents() {
        return clone(this.events);
    }

    getBufferedEvents() {
        return this.getEvents();
    }

    clear() {
        this.events.length = 0;
        this.idempotency.clear();
        this.eventSequence = 0;
        this.droppedTransportFailures = 0;
    }

    _rememberIdempotency(key, value) {
        this.idempotency.set(key, value);
        while (this.idempotency.size > this.maxIdempotencyEntries) {
            const oldest = this.idempotency.keys().next().value;
            this.idempotency.delete(oldest);
        }
    }

    _rememberEvent(event) {
        this.events.push(event);
        while (this.events.length > this.maxBufferedEvents) this.events.shift();
    }

    _deliver(event) {
        if (!this.transport) return { delivered: true, pending: false, transport: 'memory' };
        try {
            const transport = this.transport;
            const result = typeof transport === 'function'
                ? transport(event)
                : typeof transport.trackEvent === 'function'
                    ? transport.trackEvent(event)
                    : typeof transport.track === 'function'
                        ? transport.track(event)
                        : true;
            if (isThenable(result)) {
                // Намеренно не возвращаем promise наружу: игровой код не ждёт сеть.
                Promise.resolve(result).catch(() => {
                    this.droppedTransportFailures += 1;
                });
                return { delivered: true, pending: true, transport: 'async' };
            }
            if (result === false) {
                this.droppedTransportFailures += 1;
                return { delivered: false, pending: false, transport: 'sync', reason: 'transport_rejected' };
            }
            return { delivered: true, pending: false, transport: 'sync' };
        } catch {
            this.droppedTransportFailures += 1;
            return { delivered: false, pending: false, transport: 'sync', reason: 'transport_threw' };
        }
    }

    trackEvent(name, inputParams = {}, optionsInput = {}) {
        const options = normalizeOptions(optionsInput);
        const definition = getAnalyticsEventDefinition(name);
        if (!definition) {
            return Object.freeze({
                ok: false,
                accepted: false,
                duplicate: false,
                reason: 'unknown_event',
                event_id: null,
            });
        }

        const paramsInput = inputParams === null ? {} : inputParams;
        const enriched = paramsInput && typeof paramsInput === 'object' && !Array.isArray(paramsInput)
            ? { ...paramsInput }
            : paramsInput;

        if (enriched && typeof enriched === 'object' && !Array.isArray(enriched)) {
            if (Object.hasOwn(definition.params, 'platform')) {
                enriched.platform = this.platform;
            }
            if (Object.hasOwn(definition.params, 'app_version')) {
                enriched.app_version = ANALYTICS_APP_VERSION;
            }
        }

        const inspection = inspectAnalyticsEvent(name, enriched);
        if (!inspection.valid) {
            return Object.freeze({
                ok: false,
                accepted: false,
                duplicate: false,
                reason: 'invalid_params',
                errors: inspection.errors,
                dropped: inspection.dropped,
                event_id: null,
            });
        }

        const suppliedEventId = readEventId(options);
        if (suppliedEventId !== null && (typeof suppliedEventId !== 'string'
            || suppliedEventId.length > ANALYTICS_LIMITS.maxEventIdLength
            || !EVENT_ID_PATTERN.test(suppliedEventId))) {
            return Object.freeze({
                ok: false,
                accepted: false,
                duplicate: false,
                reason: 'invalid_event_id',
                event_id: null,
            });
        }

        const suppliedKey = readIdempotencyKey(options);
        if (suppliedKey !== null && (typeof suppliedKey !== 'string'
            || suppliedKey.length > ANALYTICS_LIMITS.maxIdempotencyKeyLength
            || !IDEMPOTENCY_KEY_PATTERN.test(suppliedKey))) {
            return Object.freeze({
                ok: false,
                accepted: false,
                duplicate: false,
                reason: 'invalid_idempotency_key',
                event_id: null,
            });
        }

        // session_start/session_end имеют встроенный page-session guard. Остальные
        // события требуют operation/attempt key, потому что одинаковые params могут
        // описывать два legitimate hint/replay.
        const implicitKey = definition.once === 'page_session' || definition.once === 'page_session_terminal'
            ? `session:${name}`
            : null;
        // Для session-событий page-session guard абсолютен: caller-supplied key
        // не может обойти once semantics. Для остальных событий key задаёт caller.
        const rawKey = implicitKey ?? suppliedKey;
        const internalKey = rawKey ? `op:${name}:${rawKey}` : null;
        const fingerprint = stableSerialize({ name, params: inspection.params });

        if (internalKey && this.idempotency.has(internalKey)) {
            const previous = this.idempotency.get(internalKey);
            if (previous.fingerprint !== fingerprint && !implicitKey) {
                return Object.freeze({
                    ok: false,
                    accepted: false,
                    duplicate: true,
                    conflict: true,
                    reason: 'idempotency_conflict',
                    event_id: previous.eventId,
                });
            }
            // Для page-session событий первый terminal/start остаётся каноническим,
            // даже если поздний lifecycle callback прислал другой reason/duration.
            return Object.freeze({
                ok: true,
                accepted: false,
                duplicate: true,
                conflict: false,
                reason: 'duplicate',
                event_id: previous.eventId,
            });
        }

        const eventKey = suppliedEventId ? `eid:${suppliedEventId}` : null;
        if (eventKey && this.idempotency.has(eventKey)) {
            const previous = this.idempotency.get(eventKey);
            return Object.freeze({
                ok: previous.fingerprint === fingerprint,
                accepted: false,
                duplicate: true,
                conflict: previous.fingerprint !== fingerprint,
                reason: previous.fingerprint === fingerprint ? 'duplicate' : 'idempotency_conflict',
                event_id: suppliedEventId,
            });
        }

        let eventId = suppliedEventId;
        if (!eventId) {
            eventId = createEventId();
            while (this.idempotency.has(`eid:${eventId}`)) {
                // Bounded collision handling: даже детерминированный/stubbed RNG
                // не должен создавать бесконечный цикл.
                this.eventSequence += 1;
                eventId = `${createEventId()}_${this.eventSequence}`;
            }
        }

        const occurredAt = new Date(this.now()).toISOString();
        const event = Object.freeze({
            schema_version: ANALYTICS_CATALOG_VERSION,
            event_id: eventId,
            name,
            occurred_at: occurredAt,
            params: Object.freeze({ ...inspection.params }),
        });

        if (internalKey) this._rememberIdempotency(internalKey, { eventId, fingerprint });
        this._rememberIdempotency(`eid:${eventId}`, { eventId, fingerprint });
        this._rememberEvent(event);
        const delivery = this._deliver(event);

        return Object.freeze({
            ok: true,
            accepted: true,
            duplicate: false,
            conflict: false,
            event_id: eventId,
            event,
            delivered: delivery.delivered,
            pending: delivery.pending,
            transport: delivery.transport,
            ...(delivery.reason ? { reason: delivery.reason } : {}),
        });
    }

    trackEventOnce(name, params = {}, idempotencyKey, options = {}) {
        return this.trackEvent(name, params, { ...normalizeOptions(options), idempotencyKey });
    }

    trackOnce(name, params = {}, idempotencyKey, options = {}) {
        return this.trackEventOnce(name, params, idempotencyKey, options);
    }

    once(name, params = {}, idempotencyKey, options = {}) {
        return this.trackEventOnce(name, params, idempotencyKey, options);
    }

    track(name, params = {}, options = {}) {
        return this.trackEvent(name, params, options);
    }
}

export function createAnalyticsTracker(options = {}) {
    return new AnalyticsTracker(options);
}

export function createIdempotencyKey(...parts) {
    return parts.map((part) => String(part)).join(':');
}

export const analyticsTracker = new AnalyticsTracker();

export function trackEvent(name, params = {}, options = {}) {
    return analyticsTracker.trackEvent(name, params, options);
}

export function trackEventOnce(name, params = {}, idempotencyKey, options = {}) {
    return analyticsTracker.trackEventOnce(name, params, idempotencyKey, options);
}

export function getAnalyticsEvents() {
    return analyticsTracker.getEvents();
}

export function clearAnalyticsEvents() {
    analyticsTracker.clear();
}

export { ANALYTICS_CATALOG_VERSION, stableSerialize };
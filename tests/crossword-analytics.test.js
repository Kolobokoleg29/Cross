import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
    ANALYTICS_CATALOG_VERSION,
    ANALYTICS_PLATFORM_MAPPING,
    CROSSWORD_EVENT_CATALOG,
    CROSSWORD_EVENT_NAMES,
    AnalyticsTracker,
    createAnalyticsTracker,
    createIdempotencyKey,
    inspectAnalyticsEvent,
    sanitizeAnalyticsParams,
} from '../src/analytics/index.js';
import { AnalyticsManager } from '../src/managers/AnalyticsManager.js';
import { PlatformManager } from '../src/platform/PlatformManager.js';
import { BasePlatformAdapter } from '../src/platform/adapters/BasePlatformAdapter.js';

const root = path.resolve(import.meta.dirname, '..');

const completeParams = {
    puzzle_id: 'nature-definition-01',
    mode: 'definition',
    daily: false,
    duration_sec: 42,
    mistakes: 1,
    hints_used: 1,
    reviews_used: 0,
    reward: 20,
};

const startParams = {
    puzzle_id: 'nature-definition-01',
    topic_id: 'nature',
    mode: 'definition',
    daily: false,
    resumed: false,
};

function makeTracker(transport = null, platform = 'web') {
    return createAnalyticsTracker({
        platform,
        transport,
        now: () => Date.parse('2026-12-08T12:00:00.000Z'),
    });
}

afterEach(() => {
    vi.restoreAllMocks();
    AnalyticsManager.setAnalyticsTracker(new AnalyticsTracker({ platform: AnalyticsManager.PLATFORM }));
});

describe('BP-05A versioned safe analytics catalog', () => {
    it('contains the ten required events with version, trigger, once semantics and safe params', () => {
        expect(ANALYTICS_CATALOG_VERSION).toBe(1);
        expect(CROSSWORD_EVENT_NAMES).toEqual([
            'session_start', 'session_end', 'puzzle_start', 'puzzle_complete', 'puzzle_abandon',
            'hint_use', 'review_use', 'fifty_fifty_use', 'game_error', 'game_recovered',
        ]);
        for (const name of CROSSWORD_EVENT_NAMES) {
            const definition = CROSSWORD_EVENT_CATALOG[name];
            expect(definition.version).toBe(1);
            expect(definition.trigger.length).toBeGreaterThan(10);
            expect(definition.once.length).toBeGreaterThan(3);
            expect(Object.keys(definition.params).length).toBeGreaterThan(0);
            expect(() => JSON.stringify(definition)).not.toThrow();
        }
        expect(ANALYTICS_PLATFORM_MAPPING.web).toMatchObject({ transport: 'memory', live: false });
        expect(ANALYTICS_PLATFORM_MAPPING.vk).toMatchObject({ live: false, status: 'BLOCKED' });
        expect(ANALYTICS_PLATFORM_MAPPING.ok).toMatchObject({ live: false, status: 'BLOCKED' });
        expect(ANALYTICS_PLATFORM_MAPPING.yandex.live).toBe(false);
    });

    it('keeps the human-readable catalog in sync with the executable schema', () => {
        const doc = fs.readFileSync(path.join(root, 'docs/polish/evidence/analytics-events.md'), 'utf8');
        for (const name of CROSSWORD_EVENT_NAMES) expect(doc).toContain(`\`${name}\``);
        expect(doc).toContain('BLOCKED');
        expect(doc).toContain('idempotency');
    });
});

describe('BP-05A sanitizer allowlist and sensitive-data rejection', () => {
    it('keeps only allowlisted primitive params and drops unknown benign metadata', () => {
        const input = {
            puzzle_id: 'nature-definition-01',
            mode: 'definition',
            daily: false,
            duration_sec: 42,
            mistakes: 1,
            hints_used: 1,
            reviews_used: 0,
            reward: 20,
            debug_note: 'not part of the catalog',
        };
        const snapshot = { ...input };
        const inspection = inspectAnalyticsEvent('puzzle_complete', input);
        expect(inspection.valid).toBe(true);
        expect(inspection.params).toEqual(completeParams);
        expect(inspection.dropped).toContain('debug_note');
        expect(input).toEqual(snapshot);
        expect(Object.isFrozen(inspection.params)).toBe(true);
    });

    it.each([
        ['answer', 'МОСКВА'],
        ['quote', 'Длинная цитата'],
        ['clue', 'Текст вопроса'],
        ['save', { attempts: {} }],
        ['snapshot', { entries: {} }],
        ['token', 'secret-token'],
        ['url', 'https://example.test/?q=answer'],
        ['email', 'person@example.test'],
    ])('rejects forbidden key %s even when the value looks harmless', (key, value) => {
        const inspection = inspectAnalyticsEvent('session_start', {
            platform: 'web', entry: 'home', app_version: '1.0.0', [key]: value,
        });
        expect(inspection.valid).toBe(false);
        expect(inspection.params[key]).toBeUndefined();
        expect(inspection.errors.some((error) => error.param === key && error.reason === 'forbidden_key')).toBe(true);
    });

    it('rejects answers, URLs, PII, tokens, nested payloads and overlong values in allowed fields', () => {
        const unsafeValues = [
            'МОСКВА',
            'https://example.test/path',
            'user@example.test',
            '?access_token=secret',
            'a'.repeat(65),
            'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature',
        ];
        for (const puzzle_id of unsafeValues) {
            const inspection = inspectAnalyticsEvent('puzzle_start', { ...startParams, puzzle_id });
            expect(inspection.valid).toBe(false);
            expect(inspection.params.puzzle_id).toBeUndefined();
        }
        expect(inspectAnalyticsEvent('puzzle_start', { ...startParams, mode: 'other' }).valid).toBe(false);
        expect(inspectAnalyticsEvent('puzzle_complete', { ...completeParams, mistakes: -1 }).valid).toBe(false);
        expect(inspectAnalyticsEvent('puzzle_complete', { ...completeParams, daily: 'false' }).valid).toBe(false);
        expect(inspectAnalyticsEvent('puzzle_complete', { ...completeParams, duration_sec: 1.5 }).valid).toBe(false);
        expect(inspectAnalyticsEvent('puzzle_complete', { ...completeParams, reward: 1000001 }).valid).toBe(false);
    });

    it('requires catalog-defined safe params and returns a plain allowlisted object', () => {
        const missing = inspectAnalyticsEvent('puzzle_start', { puzzle_id: 'nature-definition-01' });
        expect(missing.valid).toBe(false);
        expect(missing.errors.some((error) => error.reason === 'required_missing' && error.param === 'mode')).toBe(true);
        expect(sanitizeAnalyticsParams('session_start', {
            platform: 'vk', entry: 'direct', app_version: '2.0.0', surprise: 'x',
        })).toEqual({ platform: 'vk', entry: 'direct', app_version: '2.0.0' });
    });
});

describe('BP-05A non-blocking idempotent tracker', () => {
    it('adds a random in-memory event_id and exposes sanitized inspectable events', () => {
        const transport = vi.fn();
        const tracker = makeTracker(transport);
        const first = tracker.trackEvent('session_start', { entry: 'home', app_version: '1.0.0' });
        const second = tracker.trackEvent('puzzle_start', startParams);

        expect(first).toMatchObject({ ok: true, accepted: true, duplicate: false, delivered: true });
        expect(first.event_id).toMatch(/^evt_/u);
        expect(second.event_id).toMatch(/^evt_/u);
        expect(second.event_id).not.toBe(first.event_id);
        expect(first.event).toMatchObject({
            schema_version: 1,
            name: 'session_start',
            occurred_at: '2026-12-08T12:00:00.000Z',
            params: { platform: 'web', entry: 'home', app_version: '1.0.0' },
        });
        expect(transport).toHaveBeenCalledTimes(2);
        expect(tracker.getEvents()).toHaveLength(2);
        expect(JSON.stringify(tracker.getEvents())).not.toMatch(/answer|quote|clue|token|https?:/iu);
    });

    it('does not deliver unknown, invalid or answer-bearing events', () => {
        const transport = vi.fn();
        const tracker = makeTracker(transport);
        expect(tracker.trackEvent('not_in_catalog', {}).ok).toBe(false);
        expect(tracker.trackEvent('puzzle_complete', { puzzle_id: 'only-id' }).reason).toBe('invalid_params');
        expect(tracker.trackEvent('puzzle_complete', { ...completeParams, answer: 'МОСКВА' }).reason).toBe('invalid_params');
        expect(transport).not.toHaveBeenCalled();
        expect(tracker.getEvents()).toEqual([]);
    });

    it('dedupes an explicit operation key and returns the same event_id without a second delivery', () => {
        const transport = vi.fn();
        const tracker = makeTracker(transport);
        const key = createIdempotencyKey('hint', 'nature-definition-01', 7);
        const params = { puzzle_id: 'nature-definition-01', mode: 'definition', remaining_bucket: '3_5' };
        const first = tracker.trackEvent('hint_use', params, { idempotencyKey: key });
        const retry = tracker.trackEvent('hint_use', params, { idempotencyKey: key });

        expect(retry).toMatchObject({ ok: true, accepted: false, duplicate: true, conflict: false, event_id: first.event_id });
        expect(transport).toHaveBeenCalledOnce();
        expect(tracker.getEvents()).toHaveLength(1);

        const conflict = tracker.trackEvent('hint_use', { ...params, remaining_bucket: '1_2' }, { idempotencyKey: key });
        expect(conflict).toMatchObject({ ok: false, accepted: false, duplicate: true, conflict: true, reason: 'idempotency_conflict' });
        expect(transport).toHaveBeenCalledOnce();
    });

    it('supports once() and dedupes a caller-supplied event_id independently', () => {
        const transport = vi.fn();
        const tracker = makeTracker(transport);
        const params = { puzzle_id: 'nature-definition-01', mode: 'definition' };
        const first = tracker.once('fifty_fifty_use', params, 'fifty:attempt:3');
        const second = tracker.trackEvent('fifty_fifty_use', params, { onceKey: 'fifty:attempt:3' });
        expect(second.event_id).toBe(first.event_id);
        expect(second.duplicate).toBe(true);

        const eventOne = tracker.trackEvent('fifty_fifty_use', params, { eventId: 'evt_test_retry_1' });
        const eventRetry = tracker.trackEvent('fifty_fifty_use', params, { eventId: 'evt_test_retry_1' });
        expect(eventOne.accepted).toBe(true);
        expect(eventRetry).toMatchObject({ accepted: false, duplicate: true, event_id: 'evt_test_retry_1' });
        expect(transport).toHaveBeenCalledTimes(2);
    });

    it('keeps repeated legitimate help operations distinct without an operation key', () => {
        const transport = vi.fn();
        const tracker = makeTracker(transport);
        const params = { puzzle_id: 'nature-definition-01', mode: 'definition', remaining_bucket: '3_5' };
        expect(tracker.trackEvent('hint_use', params).accepted).toBe(true);
        expect(tracker.trackEvent('hint_use', params).accepted).toBe(true);
        expect(transport).toHaveBeenCalledTimes(2);
    });

    it('enforces one session_start and one terminal session_end per page-session tracker', () => {
        const transport = vi.fn();
        const tracker = makeTracker(transport);
        const firstStart = tracker.trackEvent('session_start', { entry: 'direct', app_version: '1.0.0' });
        const repeatedStart = tracker.trackEvent('session_start', { entry: 'direct', app_version: '1.0.0' });
        const endParams = { duration_sec: 42, levels_completed: 1, reason: 'pagehide' };
        const firstEnd = tracker.trackEvent('session_end', endParams);
        const repeatedEnd = tracker.trackEvent('session_end', endParams);

        expect(repeatedStart).toMatchObject({ accepted: false, duplicate: true, event_id: firstStart.event_id });
        expect(repeatedEnd).toMatchObject({ accepted: false, duplicate: true, event_id: firstEnd.event_id });
        expect(transport).toHaveBeenCalledTimes(2);
    });

    it('contains sync throws and async rejections from transport without unhandled rejection', async () => {
        const syncTracker = makeTracker(() => { throw new Error('sync transport failure'); });
        const syncResult = syncTracker.trackEvent('session_start', { entry: 'home', app_version: '1.0.0' });
        expect(syncResult).toMatchObject({ ok: true, accepted: true, delivered: false, reason: 'transport_threw' });

        const asyncTracker = makeTracker(() => Promise.reject(new Error('offline')));
        const asyncResult = asyncTracker.trackEvent('session_start', { entry: 'home', app_version: '1.0.0' });
        expect(asyncResult).toMatchObject({ ok: true, accepted: true, delivered: true, pending: true });
        await vi.waitFor(() => expect(asyncTracker.droppedTransportFailures).toBe(1));
        expect(asyncTracker.getEvents()).toHaveLength(1);
    });

    it('clears only in-memory state and never writes persistent identifiers', () => {
        const tracker = makeTracker();
        tracker.trackEvent('session_start', { entry: 'home', app_version: '1.0.0' });
        expect(tracker.getEvents()).toHaveLength(1);
        tracker.clear();
        expect(tracker.getEvents()).toHaveLength(0);
        const source = fs.readFileSync(path.join(root, 'src/analytics/crossword-analytics.js'), 'utf8');
        expect(source).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|sendBeacon|fetch\(|XMLHttpRequest/u);
    });
});

describe('BP-05A AnalyticsManager and PlatformManager boundaries', () => {
    it('enriches platform/app version and keeps the static tracker inspectable', () => {
        const transport = vi.fn();
        AnalyticsManager.setAnalyticsTracker(makeTracker(transport, AnalyticsManager.PLATFORM));
        const result = AnalyticsManager.trackEvent('session_start', { entry: 'home' });
        expect(result.accepted).toBe(true);
        expect(result.event.params).toEqual({
            platform: AnalyticsManager.PLATFORM,
            entry: 'home',
            app_version: '1.0.0',
        });
        expect(AnalyticsManager.getAnalyticsEvents()).toHaveLength(1);
        expect(AnalyticsManager.getAnalyticsPlatformStatus().live).toBe(false);
        AnalyticsManager.clearAnalyticsEvents();
        expect(AnalyticsManager.getAnalyticsEvents()).toHaveLength(0);
    });

    it('delegates through PlatformManager and BasePlatformAdapter without waiting', () => {
        const transport = vi.fn();
        AnalyticsManager.setAnalyticsTracker(makeTracker(transport, 'web'));
        const manager = new PlatformManager();
        manager.adapter = new BasePlatformAdapter();
        const result = manager.trackEvent('session_start', { entry: 'direct', app_version: '1.0.0' });
        expect(result.accepted).toBe(true);
        expect(transport).toHaveBeenCalledOnce();

        const once = manager.trackEventOnce('session_start', { entry: 'direct', app_version: '1.0.0' }, 'home-ready');
        expect(once.duplicate).toBe(true);
        expect(transport).toHaveBeenCalledOnce();
    });

    it('contains adapter failure at PlatformManager.trackEvent', () => {
        const manager = new PlatformManager();
        manager.adapter = { trackEvent: () => { throw new Error('adapter failed'); } };
        expect(() => manager.trackEvent('session_start', {})).not.toThrow();
        expect(manager.trackEvent('session_start', {})).toMatchObject({
            ok: false,
            accepted: false,
            reason: 'analytics_boundary_error',
        });
    });

    it('sanitizes the legacy path and no longer throws when window is absent', () => {
        const savedWindow = globalThis.window;
        delete globalThis.window;
        try {
            expect(() => AnalyticsManager.sendEvent('purchase_failed', {
                product_id: 'pack',
                error: 'https://example.test/?token=secret',
            })).not.toThrow();
            expect(AnalyticsManager.sendEvent('bad-name', {})).toMatchObject({ ok: false, reason: 'invalid_event_name' });
        } finally {
            if (savedWindow !== undefined) globalThis.window = savedWindow;
        }
    });

    it('keeps direct VK/OK/FAPI/Metrika SDK access out of crossword scenes', () => {
        const sceneDir = path.join(root, 'src/scenes');
        const sceneFiles = fs.readdirSync(sceneDir).filter((file) => /^Crossword.*\.js$/u.test(file));
        for (const file of sceneFiles) {
            const source = fs.readFileSync(path.join(sceneDir, file), 'utf8');
            expect(source, file).not.toMatch(/from\s+['"]@vkontakte|window\.FAPI|window\.ym|VKWebApp/iu);
        }
    });
});
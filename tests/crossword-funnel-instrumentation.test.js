import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    AnalyticsTracker,
    beginCrosswordAttempt,
    countBucket,
    createAnalyticsTracker,
    durationSeconds,
    endCrosswordSession,
    finishCrosswordAttempt,
    getCrosswordFunnelState,
    installCrosswordSessionLifecycle,
    noteCrosswordLevelCompleted,
    nextCrosswordAttemptOperation,
    progressBucket,
    resetCrosswordFunnelForTests,
    startCrosswordSession,
    trackControlledError,
    trackGameRecovered,
} from '../src/analytics/index.js';
import { AnalyticsManager } from '../src/managers/AnalyticsManager.js';
import { BasePlatformAdapter } from '../src/platform/adapters/BasePlatformAdapter.js';
import { VkAdapter } from '../src/platform/adapters/VkAdapter.js';
import { OkAdapter } from '../src/platform/adapters/OkAdapter.js';
import { WebAdapter } from '../src/platform/adapters/WebAdapter.js';
import { WEB_ANALYTICS_EVENT_NAME } from '../src/analytics/index.js';

function makeTracker(platform = 'web', transport = null) {
    return createAnalyticsTracker({ platform, transport, now: () => Date.parse('2026-12-08T12:00:00.000Z') });
}

afterEach(() => {
    resetCrosswordFunnelForTests();
    AnalyticsManager.setAnalyticsTracker(new AnalyticsTracker({ platform: AnalyticsManager.PLATFORM }));
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('BP-05B coarse funnel primitives', () => {
    it('buckets counts/progress and clamps durations without exposing raw state', () => {
        expect([0, 1, 2, 3, 5, 6, 100].map((value) => countBucket(value))).toEqual([
            '0', '1_2', '1_2', '3_5', '3_5', '6_plus', '6_plus',
        ]);
        expect([0, 1, 2, 3, 4].map((completed) => progressBucket(completed, 4))).toEqual([
            '0', '1_25', '26_50', '51_75', '100',
        ]);
        expect(progressBucket(7, 8)).toBe('76_99');
        expect(progressBucket(0, 0)).toBe('0');
        expect(durationSeconds(42_999)).toBe(42);
        expect(durationSeconds(-1)).toBe(0);
        expect(durationSeconds(999_999_999_999)).toBe(604800);
    });
});

describe('BP-05B page session lifecycle', () => {
    it('emits one start and one terminal end with duration and completed level count', () => {
        let now = 1_000;
        const clock = () => now;
        const tracker = makeTracker();
        const started = startCrosswordSession({ tracker, entry: 'home', now: clock });
        const repeatedStart = startCrosswordSession({ tracker, entry: 'direct', now: clock });
        now = 43_000;
        noteCrosswordLevelCompleted();
        noteCrosswordLevelCompleted();
        const ended = endCrosswordSession({ tracker, reason: 'pagehide', now: clock });
        const repeatedEnd = endCrosswordSession({ tracker, reason: 'visibility_hidden', now: clock });

        expect(started.accepted).toBe(true);
        expect(repeatedStart.event_id).toBe(started.event_id);
        expect(ended.accepted).toBe(true);
        expect(ended.event.params).toMatchObject({ duration_sec: 42, levels_completed: 2, reason: 'pagehide' });
        expect(repeatedEnd.event_id).toBe(ended.event_id);
        expect(tracker.getEvents().map(({ name }) => name)).toEqual(['session_start', 'session_end']);
        expect(getCrosswordFunnelState().session.levelsCompleted).toBe(2);
    });

    it('installs pagehide/visibility terminal listeners once and does not wait for transport', () => {
        const listeners = new Map();
        const windowTarget = {
            addEventListener: vi.fn((type, handler) => listeners.set(`window:${type}`, handler)),
            removeEventListener: vi.fn(),
        };
        const documentTarget = {
            visibilityState: 'visible',
            addEventListener: vi.fn((type, handler) => listeners.set(`document:${type}`, handler)),
            removeEventListener: vi.fn(),
        };
        const tracker = makeTracker();
        startCrosswordSession({ tracker, entry: 'home', now: () => 0 });
        const cleanup = installCrosswordSessionLifecycle({
            tracker, windowTarget, documentTarget, now: () => 5_000,
        });
        expect(windowTarget.addEventListener).toHaveBeenCalledWith('pagehide', expect.any(Function));
        documentTarget.visibilityState = 'hidden';
        listeners.get('document:visibilitychange')();
        listeners.get('window:pagehide')();
        expect(tracker.getEvents().filter(({ name }) => name === 'session_end')).toHaveLength(1);
        expect(tracker.getEvents().find(({ name }) => name === 'session_end').params.reason).toBe('visibility_hidden');
        cleanup();
        expect(windowTarget.removeEventListener).toHaveBeenCalledWith('pagehide', expect.any(Function));
    });
});

describe('BP-05B attempt idempotency and error/recovery', () => {
    it('restores an existing attempt without a second start and starts a new attempt after abandon', () => {
        const tracker = makeTracker();
        const first = beginCrosswordAttempt({
            tracker, puzzleId: 'nature-definition-01', topicId: 'nature', mode: 'definition', resumed: false,
        });
        const restored = beginCrosswordAttempt({
            tracker, puzzleId: 'nature-definition-01', topicId: 'nature', mode: 'definition', resumed: true,
        });
        expect(first.startResult.accepted).toBe(true);
        expect(restored.alreadyStarted).toBe(true);
        expect(restored.attemptKey).toBe(first.attemptKey);
        expect(tracker.getEvents().filter(({ name }) => name === 'puzzle_start')).toHaveLength(1);

        finishCrosswordAttempt({
            tracker,
            attemptKey: first.attemptKey,
            attemptScope: first.attemptScope,
            outcome: 'abandon',
            params: {
                puzzle_id: 'nature-definition-01', mode: 'definition', daily: false,
                progress_bucket: '1_25', duration_sec: 10,
            },
        });
        const next = beginCrosswordAttempt({
            tracker, puzzleId: 'nature-definition-01', topicId: 'nature', mode: 'definition', resumed: true,
        });
        expect(next.attemptKey).not.toBe(first.attemptKey);
        expect(next.startResult.accepted).toBe(true);
        expect(next.startResult.event.params.resumed).toBe(true);
        expect(tracker.getEvents().filter(({ name }) => name === 'puzzle_start')).toHaveLength(2);
    });

    it('allocates help operation keys monotonically across scene/restore boundaries', () => {
        const first = nextCrosswordAttemptOperation('attempt_restore', 'help');
        const second = nextCrosswordAttemptOperation('attempt_restore', 'help');
        expect(first).not.toBe(second);
        expect(first).toMatch(/^attempt_restore:help:\d+$/u);
        expect(second).toMatch(/^attempt_restore:help:\d+$/u);
        expect(first).not.toMatch(/[а-яё]|https?:|token/iu);
    });

    it('dedupes error/recovery fingerprints and emits only sanitized catalog fields', () => {
        const delivered = [];
        const tracker = makeTracker('vk', (event) => delivered.push(event));
        const error = {
            tracker, attemptKey: 'attempt_test', code: 'asset_missing', area: 'assets',
            recoverable: true, platform: 'vk', fingerprint: 'Hint',
        };
        const first = trackControlledError(error);
        const retry = trackControlledError(error);
        const recovered = trackGameRecovered({
            tracker, attemptKey: 'attempt_test', code: 'asset_missing', area: 'assets',
            action: 'fallback', fingerprint: 'Hint',
        });
        expect(first.accepted).toBe(true);
        expect(retry).toMatchObject({ accepted: false, duplicate: true, event_id: first.event_id });
        expect(recovered.accepted).toBe(true);
        expect(delivered).toHaveLength(2);
        expect(delivered[0].params).toEqual({
            code: 'asset_missing', area: 'assets', recoverable: true, platform: 'vk',
        });
        expect(JSON.stringify(delivered)).not.toMatch(/answer|quote|clue|https?:|token/iu);
    });
});

describe('BP-05B platform transport boundaries', () => {
    it('uses an injected mock transport for Base/VK/OK without claiming live delivery', () => {
        for (const adapter of [new BasePlatformAdapter(), new VkAdapter(), new OkAdapter()]) {
            const delivered = [];
            const previous = adapter.setAnalyticsTransport((event) => delivered.push(event));
            expect(previous).toBeNull();
            expect(adapter.getAnalyticsTransportStatus()).toMatchObject({ live: false, status: 'BLOCKED' });
            const first = adapter.trackEvent('fifty_fifty_use', { puzzle_id: 'nature-definition-01', mode: 'definition' }, { idempotencyKey: `mock:${adapter.platform}` });
            const retry = adapter.trackEvent('fifty_fifty_use', { puzzle_id: 'nature-definition-01', mode: 'definition' }, { idempotencyKey: `mock:${adapter.platform}` });
            expect(first.accepted).toBe(true);
            expect(retry).toMatchObject({ accepted: false, duplicate: true, event_id: first.event_id });
            expect(delivered).toHaveLength(1);
            expect(delivered[0]).toMatchObject({ name: 'fifty_fifty_use', schema_version: 1 });
            expect(adapter.getAnalyticsTransportStatus().transport).toBe('mock');
        }
    });

    it('contains mock transport sync throw and async rejection', async () => {
        const syncAdapter = new VkAdapter();
        syncAdapter.setAnalyticsTransport(() => { throw new Error('offline'); });
        expect(() => syncAdapter.trackEvent('fifty_fifty_use', {
            puzzle_id: 'nature-definition-01', mode: 'definition',
        })).not.toThrow();
        expect(syncAdapter.trackEvent('fifty_fifty_use', {
            puzzle_id: 'nature-definition-01', mode: 'definition',
        })).toMatchObject({ accepted: true, delivered: false });

        const asyncAdapter = new OkAdapter();
        asyncAdapter.setAnalyticsTransport(() => Promise.reject(new Error('network abort')));
        const failuresBefore = AnalyticsManager.getAnalyticsTracker().droppedTransportFailures;
        const result = asyncAdapter.trackEvent('fifty_fifty_use', {
            puzzle_id: 'nature-definition-01', mode: 'definition',
        });
        expect(result).toMatchObject({ accepted: true, pending: true });
        await vi.waitFor(() => expect(AnalyticsManager.getAnalyticsTracker().droppedTransportFailures).toBe(failuresBefore + 1));
    });

    it('Web adapter keeps memory buffer and emits a sanitized local CustomEvent without network', () => {
        const dispatched = [];
        class MockCustomEvent {
            constructor(type, options) { this.type = type; this.detail = options.detail; }
        }
        vi.stubGlobal('window', {
            location: { hostname: 'localhost' },
            dispatchEvent: (event) => dispatched.push(event),
            CustomEvent: MockCustomEvent,
        });
        const adapter = new WebAdapter();
        const result = adapter.trackEvent('fifty_fifty_use', {
            puzzle_id: 'nature-definition-01', mode: 'definition',
        });
        expect(result.accepted).toBe(true);
        expect(dispatched).toHaveLength(1);
        expect(dispatched[0].type).toBe(WEB_ANALYTICS_EVENT_NAME);
        expect(dispatched[0].detail).toMatchObject({ name: 'fifty_fifty_use' });
        expect(adapter.getAnalyticsTransportStatus()).toMatchObject({ status: 'LOCAL_ONLY', live: false });
        expect(AnalyticsManager.getAnalyticsEvents().at(-1)).toMatchObject({ name: 'fifty_fifty_use' });
    });
});
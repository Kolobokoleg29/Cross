// scripts/polish-bp05b-evidence.mjs
// BP-05B: воспроизводимые Web/local + VK/OK mock funnel payloads,
// duplicate/retry/network abort/offline probes. Live VK/OK остаётся BLOCKED.
// Запуск: npx vite-node --mode web scripts/polish-bp05b-evidence.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    ANALYTICS_CATALOG_VERSION,
    ANALYTICS_PLATFORM_MAPPING,
    CROSSWORD_EVENT_NAMES,
    AnalyticsTracker,
    WEB_ANALYTICS_EVENT_NAME,
    beginCrosswordAttempt,
    endCrosswordSession,
    finishCrosswordAttempt,
    noteCrosswordLevelCompleted,
    resetCrosswordFunnelForTests,
    startCrosswordSession,
    trackControlledError,
    trackGameRecovered,
} from '../src/analytics/index.js';
import { AnalyticsManager } from '../src/managers/AnalyticsManager.js';
import { WebAdapter } from '../src/platform/adapters/WebAdapter.js';
import { VkAdapter } from '../src/platform/adapters/VkAdapter.js';
import { OkAdapter } from '../src/platform/adapters/OkAdapter.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'docs/polish/evidence/analytics-events.json');
const fixedNow = () => Date.parse('2026-12-08T12:00:00.000Z');
const originalWindow = globalThis.window;
const originalCustomEvent = globalThis.CustomEvent;

function summary(result) {
    return {
        ok: result?.ok ?? false,
        accepted: result?.accepted ?? false,
        duplicate: result?.duplicate ?? false,
        conflict: result?.conflict ?? false,
        event_id: result?.event_id ?? null,
        reason: result?.reason ?? null,
        delivered: result?.delivered ?? null,
        pending: result?.pending ?? null,
    };
}

function runFunnel({ label, tracker, adapter, platform, customEvents = null }) {
    resetCrosswordFunnelForTests();
    const results = {};
    results.session_start = summary(startCrosswordSession({ tracker: adapter, entry: 'home', now: fixedNow }));
    const first = beginCrosswordAttempt({
        tracker: adapter,
        puzzleId: 'nature-definition-01',
        topicId: 'nature',
        mode: 'definition',
        daily: false,
        resumed: false,
    });
    results.puzzle_start = summary(first.startResult);
    const helpKey = `${first.attemptKey}:help:1`;
    results.hint_use = summary(adapter.trackEventOnce('hint_use', {
        puzzle_id: 'nature-definition-01', mode: 'definition', remaining_bucket: '3_5',
    }, helpKey));
    results.review_use = summary(adapter.trackEventOnce('review_use', {
        puzzle_id: 'nature-definition-01', mode: 'definition', wrong_count_bucket: '1_2',
    }, `${first.attemptKey}:help:2`));
    results.fifty_fifty_use = summary(adapter.trackEventOnce('fifty_fifty_use', {
        puzzle_id: 'nature-definition-01', mode: 'definition',
    }, `${first.attemptKey}:help:3`));
    results.puzzle_abandon = summary(finishCrosswordAttempt({
        tracker: adapter,
        attemptKey: first.attemptKey,
        attemptScope: first.attemptScope,
        outcome: 'abandon',
        params: {
            puzzle_id: 'nature-definition-01', mode: 'definition', daily: false,
            progress_bucket: '26_50', duration_sec: 31,
        },
    }));

    const restored = beginCrosswordAttempt({
        tracker: adapter,
        puzzleId: 'nature-definition-01',
        topicId: 'nature',
        mode: 'definition',
        daily: false,
        resumed: true,
    });
    results.puzzle_start_resumed = summary(restored.startResult);
    const completeParams = {
        puzzle_id: 'nature-definition-01', mode: 'definition', daily: false,
        duration_sec: 42, mistakes: 1, hints_used: 1, reviews_used: 1, reward: 20,
    };
    results.puzzle_complete = summary(finishCrosswordAttempt({
        tracker: adapter,
        attemptKey: restored.attemptKey,
        attemptScope: restored.attemptScope,
        outcome: 'complete',
        params: completeParams,
    }));
    const retryComplete = finishCrosswordAttempt({
        tracker: adapter,
        attemptKey: restored.attemptKey,
        attemptScope: restored.attemptScope,
        outcome: 'complete',
        params: completeParams,
    });
    noteCrosswordLevelCompleted();

    results.game_error = summary(trackControlledError({
        tracker: adapter,
        attemptKey: restored.attemptKey,
        code: 'asset_missing',
        area: 'assets',
        recoverable: true,
        platform,
        fingerprint: 'Hint',
    }));
    results.game_recovered = summary(trackGameRecovered({
        tracker: adapter,
        attemptKey: restored.attemptKey,
        code: 'asset_missing',
        area: 'assets',
        action: 'fallback',
        fingerprint: 'Hint',
    }));
    results.session_end = summary(endCrosswordSession({
        tracker: adapter,
        reason: 'pagehide',
        now: () => Date.parse('2026-12-08T12:02:00.000Z'),
    }));

    return {
        label,
        results,
        retryComplete: summary(retryComplete),
        events: tracker.getEvents(),
        transportDeliveryCount: customEvents?.length ?? tracker.getEvents().length,
        customEventCount: customEvents?.length ?? 0,
    };
}

// Web/local: in-memory buffer + inspectable CustomEvent, без network.
const customEvents = [];
class LocalCustomEvent {
    constructor(type, options) { this.type = type; this.detail = options.detail; }
}
globalThis.window = {
    location: { hostname: 'localhost' },
    dispatchEvent: (event) => customEvents.push(event),
    CustomEvent: LocalCustomEvent,
};
globalThis.CustomEvent = LocalCustomEvent;
const webTracker = new AnalyticsTracker({ platform: 'web', now: fixedNow });
AnalyticsManager.setAnalyticsTracker(webTracker);
const webAdapter = new WebAdapter();
const localWeb = runFunnel({
    label: 'web-local', tracker: webTracker, adapter: webAdapter, platform: 'web', customEvents,
});
const customEventEnvelopes = customEvents.map(({ type, detail }) => ({ type, event: detail }));

// VK mock: только injected transport; adapter/live status остаётся BLOCKED.
const vkDeliveries = [];
const vkTracker = new AnalyticsTracker({ platform: 'vk', now: fixedNow });
AnalyticsManager.setAnalyticsTracker(vkTracker);
const vkAdapter = new VkAdapter();
vkAdapter.setAnalyticsTransport((event) => vkDeliveries.push(event));
const vkMock = runFunnel({
    label: 'vk-mock', tracker: vkTracker, adapter: vkAdapter, platform: 'vk', customEvents: vkDeliveries,
});
const vkStatus = vkAdapter.getAnalyticsTransportStatus();

// OK mock: та же граница, официальный FAPI analytics API не вызывается.
const okDeliveries = [];
const okTracker = new AnalyticsTracker({ platform: 'ok', now: fixedNow });
AnalyticsManager.setAnalyticsTracker(okTracker);
const okAdapter = new OkAdapter();
okAdapter.setAnalyticsTransport((event) => okDeliveries.push(event));
const okMock = runFunnel({
    label: 'ok-mock', tracker: okTracker, adapter: okAdapter, platform: 'ok', customEvents: okDeliveries,
});
const okStatus = okAdapter.getAnalyticsTransportStatus();

// Network abort/offline: transport rejection contained, memory buffer remains.
const abortTracker = new AnalyticsTracker({
    platform: 'web',
    now: fixedNow,
    transport: () => Promise.reject(new Error('simulated network abort')),
});
const abortResult = abortTracker.trackEvent('session_start', { entry: 'direct' });
await new Promise((resolve) => setTimeout(resolve, 0));
const networkAbort = {
    result: summary(abortResult),
    droppedTransportFailures: abortTracker.droppedTransportFailures,
    bufferedEvents: abortTracker.getEvents().length,
};

delete globalThis.window;
delete globalThis.CustomEvent;
const offlineTracker = new AnalyticsTracker({ platform: 'web', now: fixedNow });
AnalyticsManager.setAnalyticsTracker(offlineTracker);
const offlineAdapter = new WebAdapter();
const offlineStart = offlineAdapter.trackEvent('session_start', { entry: 'home' });
const offlineBoot = {
    result: summary(offlineStart),
    bufferedEvents: offlineTracker.getEvents().length,
    networkRequired: false,
};

// Negative probes: no answer/quote/clue/save/PII/URL/tokens in accepted payload.
const sanitizerCases = [
    { name: 'answer', input: { name: 'session_start', params: { entry: 'home', answer: 'SECRET' } } },
    { name: 'quote', input: { name: 'session_start', params: { entry: 'home', quote: 'SECRET' } } },
    { name: 'url', input: { name: 'session_start', params: { entry: 'home', url: 'https://example.invalid/?token=x' } } },
    { name: 'pii', input: { name: 'session_start', params: { entry: 'home', email: 'user@example.invalid' } } },
].map(({ name, input }) => {
    const result = offlineTracker.trackEvent(input.name, input.params);
    return { name, ok: result.ok, accepted: result.accepted, reason: result.reason };
});

const allEvents = [...localWeb.events, ...vkMock.events, ...okMock.events];
const serialized = JSON.stringify(allEvents);
const forbiddenPayload = /"(?:answer|answers|clue|quote|save|snapshot|token|url|email|phone|title)"|https?:\/\/|SECRET|user@example/iu.test(serialized);
const catalogCoverage = Object.fromEntries(CROSSWORD_EVENT_NAMES.map((name) => [
    name,
    allEvents.some((event) => event.name === name),
]));

const report = {
    schemaVersion: 1,
    task: 'BP-05B',
    generatedAt: new Date().toISOString(),
    baselineCommit: '9b3d80a',
    catalogVersion: ANALYTICS_CATALOG_VERSION,
    scope: {
        catalog: true,
        sanitizer: true,
        idempotencyCore: true,
        nonBlockingBoundary: true,
        funnelInstrumentation: true,
        webLocalTransport: true,
        vkOkMockTransport: true,
        liveTransport: false,
    },
    platformMapping: ANALYTICS_PLATFORM_MAPPING,
    localWeb: {
        platform: 'web',
        transport: 'memory_custom_event',
        customEventName: WEB_ANALYTICS_EVENT_NAME,
        networkRequired: false,
        ...localWeb,
        customEventEnvelopes,
    },
    vkMock: {
        platform: 'vk',
        status: vkStatus,
        liveClaim: 'BLOCKED',
        ...vkMock,
        mockDeliveries: vkDeliveries,
    },
    okMock: {
        platform: 'ok',
        status: okStatus,
        liveClaim: 'BLOCKED',
        ...okMock,
        mockDeliveries: okDeliveries,
    },
    idempotency: {
        retryComplete: localWeb.retryComplete,
        duplicateDeliveredOnce: localWeb.retryComplete.duplicate === true,
        vkRetry: vkMock.retryComplete,
        okRetry: okMock.retryComplete,
    },
    networkAbort,
    offlineBoot,
    sanitizerCases,
    checks: {
        allCatalogEventsExercised: Object.values(catalogCoverage).every(Boolean),
        localWebEventsPresent: localWeb.events.length >= 11,
        customEventMatchesMemory: customEvents.length === localWeb.events.length,
        vkMockEventsPresent: vkMock.events.length >= 11 && vkDeliveries.length === vkMock.events.length,
        okMockEventsPresent: okMock.events.length >= 11 && okDeliveries.length === okMock.events.length,
        duplicateDeliveredOnce: localWeb.retryComplete.duplicate === true
            && vkMock.retryComplete.duplicate === true && okMock.retryComplete.duplicate === true,
        networkAbortContained: networkAbort.result.accepted === true && networkAbort.droppedTransportFailures === 1,
        offlineBootPass: offlineBoot.result.accepted === true && offlineBoot.bufferedEvents === 1,
        forbiddenPayloadAbsent: !forbiddenPayload,
        sanitizerRejectedSensitiveCases: sanitizerCases.every(({ accepted }) => accepted === false),
        liveVkOkBlocked: vkStatus.live === false && vkStatus.status === 'BLOCKED'
            && okStatus.live === false && okStatus.status === 'BLOCKED',
        noLiveTransportClaim: vkStatus.transport === 'mock' && okStatus.transport === 'mock',
    },
    catalogCoverage,
};

const failedChecks = Object.entries(report.checks).filter(([, value]) => value !== true);
if (failedChecks.length) {
    throw new Error(`BP-05B evidence checks failed: ${failedChecks.map(([key]) => key).join(', ')}`);
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);

if (originalWindow === undefined) delete globalThis.window;
else globalThis.window = originalWindow;
if (originalCustomEvent === undefined) delete globalThis.CustomEvent;
else globalThis.CustomEvent = originalCustomEvent;
AnalyticsManager.setAnalyticsTracker(new AnalyticsTracker({ platform: AnalyticsManager.PLATFORM }));
resetCrosswordFunnelForTests();

console.log(JSON.stringify({
    result: 'PASS',
    output: path.relative(root, outputPath),
    catalogEvents: CROSSWORD_EVENT_NAMES.length,
    localWebEvents: localWeb.events.length,
    customEventCount: customEvents.length,
    vkMockEvents: vkMock.events.length,
    okMockEvents: okMock.events.length,
    checks: report.checks,
}, null, 2));
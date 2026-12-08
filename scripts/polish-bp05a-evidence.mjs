// scripts/polish-bp05a-evidence.mjs
// Воспроизводимые local/Web payload и failure probes для BP-05A.
// Запуск: npx vite-node --mode web scripts/polish-bp05a-evidence.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    ANALYTICS_CATALOG_VERSION,
    ANALYTICS_PLATFORM_MAPPING,
    CROSSWORD_EVENT_NAMES,
    AnalyticsTracker,
    createIdempotencyKey,
    inspectAnalyticsEvent,
} from '../src/analytics/index.js';
import { AnalyticsManager } from '../src/managers/AnalyticsManager.js';
import { PlatformManager } from '../src/platform/PlatformManager.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(root, 'docs/polish/evidence/analytics-events.json');
const fixedNow = () => Date.parse('2026-12-08T12:00:00.000Z');
const transportDeliveries = [];
const tracker = new AnalyticsTracker({
    platform: 'web',
    now: fixedNow,
    transport: (event) => { transportDeliveries.push(event); },
});

const results = {};
function record(label, result) {
    results[label] = {
        ok: result.ok,
        accepted: result.accepted,
        duplicate: result.duplicate,
        conflict: result.conflict ?? false,
        event_id: result.event_id,
        reason: result.reason ?? null,
        delivered: result.delivered ?? null,
        pending: result.pending ?? null,
    };
    return result;
}

const sessionStart = record('session_start', tracker.trackEvent('session_start', { entry: 'home' }));
const attemptOneStart = record('puzzle_start', tracker.trackEvent('puzzle_start', {
    puzzle_id: 'nature-definition-01', topic_id: 'nature', mode: 'definition', daily: false, resumed: false,
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0001', 'start') }));
record('hint_use', tracker.trackEvent('hint_use', {
    puzzle_id: 'nature-definition-01', mode: 'definition', remaining_bucket: '3_5',
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0001', 'hint', 1) }));
record('review_use', tracker.trackEvent('review_use', {
    puzzle_id: 'nature-definition-01', mode: 'definition', wrong_count_bucket: '1_2',
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0001', 'review', 1) }));
record('fifty_fifty_use', tracker.trackEvent('fifty_fifty_use', {
    puzzle_id: 'nature-definition-01', mode: 'definition',
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0001', 'fifty', 1) }));
record('puzzle_abandon', tracker.trackEvent('puzzle_abandon', {
    puzzle_id: 'nature-definition-01', mode: 'definition', daily: false, progress_bucket: '26_50', duration_sec: 31,
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0001', 'abandon') }));
record('puzzle_start_resumed', tracker.trackEvent('puzzle_start', {
    puzzle_id: 'nature-definition-01', topic_id: 'nature', mode: 'definition', daily: false, resumed: true,
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0002', 'start') }));
record('puzzle_complete', tracker.trackEvent('puzzle_complete', {
    puzzle_id: 'nature-definition-01', mode: 'definition', daily: false, duration_sec: 42,
    mistakes: 1, hints_used: 1, reviews_used: 1, reward: 20,
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0002', 'complete') }));
record('game_error', tracker.trackEvent('game_error', {
    code: 'asset_missing', area: 'assets', recoverable: true, platform: 'web',
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0002', 'error', 'asset_missing') }));
record('game_recovered', tracker.trackEvent('game_recovered', {
    code: 'asset_missing', area: 'assets', action: 'fallback',
}, { idempotencyKey: createIdempotencyKey('attempt', 'local-0002', 'recovered', 'asset_missing') }));
record('session_end', tracker.trackEvent('session_end', {
    duration_sec: 120, levels_completed: 1, reason: 'pagehide',
}, { idempotencyKey: 'page-session-terminal' }));

if (!sessionStart.accepted || !attemptOneStart.accepted) throw new Error('BP-05A baseline samples were not accepted');
const eventNames = new Set(tracker.getEvents().map(({ name }) => name));
for (const name of CROSSWORD_EVENT_NAMES) {
    if (!eventNames.has(name)) throw new Error(`Catalog event not exercised: ${name}`);
}

// Отдельный tracker: проверка idempotency без влияния на payload catalog.
const idempotencyDeliveries = [];
const idempotencyTracker = new AnalyticsTracker({
    platform: 'web', now: fixedNow, transport: (event) => idempotencyDeliveries.push(event),
});
const helpParams = { puzzle_id: 'nature-definition-01', mode: 'definition', remaining_bucket: '3_5' };
const operationKey = createIdempotencyKey('attempt', 'local-0001', 'hint', 1);
const first = idempotencyTracker.trackEvent('hint_use', helpParams, { idempotencyKey: operationKey });
const retry = idempotencyTracker.trackEvent('hint_use', helpParams, { idempotencyKey: operationKey });
const conflict = idempotencyTracker.trackEvent('hint_use', { ...helpParams, remaining_bucket: '1_2' }, { idempotencyKey: operationKey });
const explicitEventFirst = idempotencyTracker.trackEvent('fifty_fifty_use', {
    puzzle_id: 'nature-definition-01', mode: 'definition',
}, { eventId: 'evt_local_retry_0001' });
const explicitEventRetry = idempotencyTracker.trackEvent('fifty_fifty_use', {
    puzzle_id: 'nature-definition-01', mode: 'definition',
}, { eventId: 'evt_local_retry_0001' });

// Sanitizer negative/allowlist probes. Здесь нет production ответов/цитат.
const sanitizerCases = [
    { name: 'unknown_event', input: { name: 'unknown_event', params: {} } },
    { name: 'missing_required', input: { name: 'puzzle_start', params: { puzzle_id: 'nature-definition-01' } } },
    { name: 'forbidden_answer', input: { name: 'session_start', params: { platform: 'web', entry: 'home', app_version: '1.0.0', answer: 'SECRET' } } },
    { name: 'forbidden_url', input: { name: 'session_start', params: { platform: 'web', entry: 'home', app_version: '1.0.0', url: 'https://example.invalid/?q=secret' } } },
    { name: 'answer_in_safe_field', input: { name: 'puzzle_start', params: { puzzle_id: 'МОСКВА', topic_id: 'nature', mode: 'definition', daily: false, resumed: false } } },
    { name: 'url_in_safe_field', input: { name: 'puzzle_start', params: { puzzle_id: 'https://example.invalid/path', topic_id: 'nature', mode: 'definition', daily: false, resumed: false } } },
    { name: 'nested_save', input: { name: 'puzzle_complete', params: { puzzle_id: 'nature-definition-01', mode: 'definition', daily: false, duration_sec: 1, mistakes: 0, hints_used: 0, reviews_used: 0, reward: 0, save: { attempts: {} } } } },
    { name: 'wrong_type', input: { name: 'puzzle_complete', params: { puzzle_id: 'nature-definition-01', mode: 'definition', daily: 'false', duration_sec: 1, mistakes: 0, hints_used: 0, reviews_used: 0, reward: 0 } } },
    { name: 'unknown_benign_dropped', input: { name: 'fifty_fifty_use', params: { puzzle_id: 'nature-definition-01', mode: 'definition', debug_note: 'local only' } } },
].map(({ name, input }) => {
    const inspection = inspectAnalyticsEvent(input.name, input.params);
    return {
        name,
        valid: inspection.valid,
        params: inspection.params,
        errors: inspection.errors,
        dropped: inspection.dropped,
    };
});

const syncFailureTracker = new AnalyticsTracker({
    platform: 'web', now: fixedNow, transport: () => { throw new Error('simulated offline transport'); },
});
const syncFailure = syncFailureTracker.trackEvent('session_start', { entry: 'direct' });

let asyncRejectionObserved = false;
const asyncFailureTracker = new AnalyticsTracker({
    platform: 'web', now: fixedNow, transport: () => Promise.reject(new Error('simulated network abort')),
});
const asyncFailure = asyncFailureTracker.trackEvent('session_start', { entry: 'direct' });
await new Promise((resolve) => setTimeout(resolve, 0));
asyncRejectionObserved = asyncFailureTracker.droppedTransportFailures === 1;

const boundaryDeliveries = [];
AnalyticsManager.setAnalyticsTracker(new AnalyticsTracker({
    platform: 'web', now: fixedNow, transport: (event) => boundaryDeliveries.push(event),
}));
const platformManager = new PlatformManager();
const platformBoundary = platformManager.trackEvent('session_start', { entry: 'direct' });
const platformBoundaryRetry = platformManager.trackEventOnce('session_start', { entry: 'direct' }, 'ignored-by-page-session-guard');
AnalyticsManager.setAnalyticsTracker(new AnalyticsTracker({ platform: AnalyticsManager.PLATFORM }));

const serializedEvents = JSON.stringify(tracker.getEvents());
const forbiddenPayload = /"(?:answer|answers|clue|quote|save|snapshot|token|url|email|phone|title)"|https?:\/\/|МОСКВА|SECRET/iu.test(serializedEvents);

const report = {
    schemaVersion: 1,
    task: 'BP-05A',
    generatedAt: new Date().toISOString(),
    baselineCommit: 'b932963',
    catalogVersion: ANALYTICS_CATALOG_VERSION,
    scope: {
        catalog: true,
        sanitizer: true,
        idempotencyCore: true,
        nonBlockingBoundary: true,
        funnelInstrumentation: false,
        liveTransport: false,
    },
    platformMapping: ANALYTICS_PLATFORM_MAPPING,
    localWeb: {
        platform: 'web',
        transport: 'in-memory',
        networkRequired: false,
        results,
        events: tracker.getEvents(),
        transportDeliveryCount: transportDeliveries.length,
    },
    platformBoundary: {
        result: {
            ok: platformBoundary.ok,
            accepted: platformBoundary.accepted,
            event_id: platformBoundary.event_id,
        },
        retry: {
            ok: platformBoundaryRetry.ok,
            accepted: platformBoundaryRetry.accepted,
            duplicate: platformBoundaryRetry.duplicate,
            event_id: platformBoundaryRetry.event_id,
        },
        deliveryCount: boundaryDeliveries.length,
        event: boundaryDeliveries[0] ?? null,
    },
    idempotency: {
        first: { accepted: first.accepted, event_id: first.event_id },
        retry: { accepted: retry.accepted, duplicate: retry.duplicate, event_id: retry.event_id },
        conflict: { ok: conflict.ok, accepted: conflict.accepted, conflict: conflict.conflict, reason: conflict.reason },
        explicitEventId: {
            first: { accepted: explicitEventFirst.accepted, event_id: explicitEventFirst.event_id },
            retry: { accepted: explicitEventRetry.accepted, duplicate: explicitEventRetry.duplicate, event_id: explicitEventRetry.event_id },
        },
        deliveryCount: idempotencyDeliveries.length,
    },
    sanitizerCases,
    failures: {
        syncThrow: {
            ok: syncFailure.ok,
            accepted: syncFailure.accepted,
            delivered: syncFailure.delivered,
            reason: syncFailure.reason,
            bufferedEvents: syncFailureTracker.getEvents().length,
        },
        asyncReject: {
            ok: asyncFailure.ok,
            accepted: asyncFailure.accepted,
            pending: asyncFailure.pending,
            rejectionObserved: asyncRejectionObserved,
            droppedTransportFailures: asyncFailureTracker.droppedTransportFailures,
            bufferedEvents: asyncFailureTracker.getEvents().length,
        },
    },
    checks: {
        allCatalogEventsExercised: CROSSWORD_EVENT_NAMES.every((name) => eventNames.has(name)),
        duplicateDeliveredOnce: retry.duplicate === true && idempotencyDeliveries.length === 2,
        conflictNotDelivered: conflict.ok === false && conflict.accepted === false && idempotencyDeliveries.length === 2,
        explicitEventRetryDeliveredOnce: explicitEventRetry.duplicate === true && idempotencyDeliveries.length === 2,
        forbiddenPayloadAbsent: !forbiddenPayload,
        sanitizerRejectedSensitiveCases: sanitizerCases.filter(({ name }) => name !== 'unknown_benign_dropped').every(({ valid }) => valid === false),
        unknownBenignFieldDropped: sanitizerCases.at(-1).valid === true && !Object.hasOwn(sanitizerCases.at(-1).params, 'debug_note'),
        asyncRejectionContained: asyncRejectionObserved,
        platformBoundaryDeduped: platformBoundary.accepted === true && platformBoundaryRetry.duplicate === true && boundaryDeliveries.length === 1,
        liveVkOkBlocked: ANALYTICS_PLATFORM_MAPPING.vk.status === 'BLOCKED' && ANALYTICS_PLATFORM_MAPPING.ok.status === 'BLOCKED',
    },
};

const failedChecks = Object.entries(report.checks).filter(([, value]) => value !== true);
if (failedChecks.length) throw new Error(`BP-05A evidence checks failed: ${failedChecks.map(([key]) => key).join(', ')}`);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
    result: 'PASS',
    output: path.relative(root, outputPath),
    catalogEvents: CROSSWORD_EVENT_NAMES.length,
    localWebEvents: report.localWeb.events.length,
    transportDeliveries: report.localWeb.transportDeliveryCount,
    checks: report.checks,
}, null, 2));
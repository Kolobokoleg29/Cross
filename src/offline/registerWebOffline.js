import { PLATFORM } from '../platform/config.js';

const CACHEABLE_RESOURCE = /\.(?:js|mjs|css|html|png|jpe?g|webp|svg|ico|ttf|woff2?|wav|ogg)(?:\?|$)/iu;
let registrationPromise = null;

function collectSameOriginStaticUrls() {
    const origin = globalThis.location?.origin;
    if (!origin || !globalThis.performance?.getEntriesByType) return [];
    return [...new Set(performance.getEntriesByType('resource')
        .map(({ name }) => name)
        .filter((name) => {
            try { return new URL(name).origin === origin && CACHEABLE_RESOURCE.test(new URL(name).pathname); }
            catch { return false; }
        }))];
}

export function registerWebOfflineWorker({ navigatorObject = globalThis.navigator, locationObject = globalThis.location } = {}) {
    if (PLATFORM !== 'web' || !navigatorObject?.serviceWorker || !locationObject) return Promise.resolve(null);
    if (locationObject.protocol !== 'https:' && locationObject.hostname !== 'localhost' && locationObject.hostname !== '127.0.0.1') return Promise.resolve(null);
    if (registrationPromise) return registrationPromise;

    const base = import.meta.env.BASE_URL || './';
    const workerUrl = new URL(`${base.endsWith('/') ? base : `${base}/`}sw.js`, locationObject.href);
    const scopeUrl = new URL(base, locationObject.href);
    registrationPromise = navigatorObject.serviceWorker.register(workerUrl.href, { scope: scopeUrl.pathname })
        .then(async (registration) => {
            const sendWarmList = () => {
                const urls = collectSameOriginStaticUrls();
                if (urls.length) navigatorObject.serviceWorker.controller?.postMessage({ type: 'CACHE_STATIC_URLS', urls });
            };
            navigatorObject.serviceWorker.addEventListener?.('controllerchange', sendWarmList, { once: true });
            globalThis.addEventListener?.('load', sendWarmList, { once: true });
            // Phaser scene resources may finish loading after window.load. Sweep the
            // same-origin performance list again once those asynchronous requests settle.
            setTimeout(sendWarmList, 2000);
            setTimeout(sendWarmList, 6000);
            navigatorObject.serviceWorker.ready?.then(sendWarmList).catch(() => {});
            registration.update().catch(() => {});
            return registration;
        })
        .catch((error) => {
            registrationPromise = null;
            if (import.meta.env.DEV) console.warn('[Word Cross] Offline app-shell cache unavailable:', error?.message ?? error);
            return null;
        });
    return registrationPromise;
}

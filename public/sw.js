/* Кейворд: кроссворды и цитаты — Web app-shell cache. Bump CACHE_NAME when policy changes. */
const CACHE_NAME = 'word-cross-web-shell-v2';
const SCOPE_URL = new URL('./', self.registration.scope);
const SHELL_URL = SCOPE_URL.href;
const STATIC_EXTENSION = /\.(?:js|mjs|css|html|png|jpe?g|webp|svg|ico|ttf|woff2?|wav|ogg)$/iu;
const EXCLUDED_PATH = /(?:^|\/)(?:api|sdk|ads?|cloud|payments?)(?:\/|$)/iu;

function cacheable(url) {
    return url.origin === self.location.origin
        && url.href.startsWith(SCOPE_URL.href)
        && STATIC_EXTENSION.test(url.pathname)
        && !EXCLUDED_PATH.test(url.pathname);
}

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        try { await cache.add(new Request(SHELL_URL, { cache: 'reload' })); } catch { /* first install remains usable online */ }
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key.startsWith('word-cross-web-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => {
    if (event.data?.type !== 'CACHE_STATIC_URLS' || !Array.isArray(event.data.urls)) return;
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await Promise.all(event.data.urls.map(async (href) => {
            try {
                const url = new URL(href, SCOPE_URL);
                if (!cacheable(url)) return;
                const response = await fetch(new Request(url.href, { credentials: 'same-origin' }));
                if (response.ok && response.type === 'basic') await cache.put(url.href, response);
            } catch { /* optional media/cache warmup failure must not block play */ }
        }));
    })());
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE_URL.href)) return;

    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const response = await fetch(request);
                if (response.ok) {
                    const cache = await caches.open(CACHE_NAME);
                    await cache.put(SHELL_URL, response.clone());
                }
                return response;
            } catch {
                const cached = await caches.match(SHELL_URL);
                return cached || new Response('Кейворд ещё не сохранён для офлайн-игры. Подключитесь к сети и откройте игру ещё раз.', {
                    status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                });
            }
        })());
        return;
    }

    if (!cacheable(url)) return;
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        // These same-origin, allowlisted static URLs are representation-invariant.
        // Ignore response Vary metadata (notably Vite preview's Vary: Origin) so a
        // warm fetch and a module request with an Origin header share the same entry.
        // This branch is reached only after cacheable(url) rejects SDK/API/ad paths.
        const cached = await cache.match(request, { ignoreVary: true });
        if (cached) {
            event.waitUntil(fetch(request).then((response) => {
                if (response.ok && response.type === 'basic') return cache.put(request, response);
                return undefined;
            }).catch(() => {}));
            return cached;
        }
        try {
            const response = await fetch(request);
            if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
            return response;
        } catch {
            return new Response('Этот файл ещё не сохранён. Подключитесь к сети, чтобы обновить игру.', { status: 503 });
        }
    })());
});

// src/platform/config.js
// Единый источник правды о текущей платформе.
// VITE_PLATFORM задаётся сборкой: yandex | vk | ok | web.
// В dev по умолчанию запускаем web-режим, чтобы не тянуть чужой SDK.

export const PLATFORMS = Object.freeze({
    YANDEX: 'yandex',
    VK: 'vk',
    OK: 'ok',
    WEB: 'web',
});
// Важно: оставляем выражение прямым, чтобы Vite/Rollup подставлял VITE_PLATFORM
// на этапе сборки и вырезал адаптеры чужих платформ из бандла.
// .env.development/.env.production задают web/yandex по умолчанию.
export const PLATFORM = import.meta.env.VITE_PLATFORM || 'yandex';

export const PLATFORM_TITLES = Object.freeze({
    [PLATFORMS.YANDEX]: 'Яндекс Игры',
    [PLATFORMS.VK]: 'VK',
    [PLATFORMS.OK]: 'Одноклассники',
    [PLATFORMS.WEB]: 'Web',
});

export const PLATFORM_CAPABILITIES = Object.freeze({
    [PLATFORMS.YANDEX]: { ads: true, purchases: true, cloud: true, leaderboards: true, invite: true },
    [PLATFORMS.VK]: { ads: true, purchases: false, cloud: true, leaderboards: false, invite: true },
    [PLATFORMS.OK]: { ads: true, purchases: false, cloud: false, leaderboards: false, invite: true },
    [PLATFORMS.WEB]: { ads: false, purchases: false, cloud: false, leaderboards: false, invite: false },
});

export const isPlatform = (platform) => PLATFORM === platform;
export const isLocalhost = () =>
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export default PLATFORM;
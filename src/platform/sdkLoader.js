// src/platform/sdkLoader.js
// Динамическая загрузка SDK только для текущей платформы.
// index.html больше не содержит безусловных Yandex/OK/VK скриптов.

import { PLATFORM } from './config.js';
import { devLog } from '../utils/logger.js';

const SDK_LOAD_TIMEOUT_MS = 8000;
let sdkPromise = null;

function loadScript(src, id, timeoutMs = SDK_LOAD_TIMEOUT_MS) {
    return new Promise((resolve) => {
        if (typeof document === 'undefined') {
            resolve(false);
            return;
        }

        const existing = document.getElementById(id);
        if (existing) {
            resolve(true);
            return;
        }

        const script = document.createElement('script');
        let settled = false;
        const finish = (loaded) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(loaded);
        };

        const timer = setTimeout(() => {
            console.warn(`[sdkLoader] Таймаут загрузки ${src}`);
            finish(false);
        }, timeoutMs);

        script.id = id;
        script.src = src;
        script.async = true;
        script.onload = () => finish(true);
        script.onerror = () => {
            console.warn(`[sdkLoader] Не удалось загрузить ${src}`);
            finish(false);
        };

        document.head.appendChild(script);
    });
}

function loadYandexMetrika() {
    const counterId = import.meta.env.VITE_METRIKA_ID || '111028773';
    if (!counterId || document.getElementById('yandex-metrika')) return;

    window.ym = window.ym || function () {
        (window.ym.a = window.ym.a || []).push(arguments);
    };
    window.ym.l = 1 * new Date();

    const script = document.createElement('script');
    script.id = 'yandex-metrika';
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(script);

    try {
        window.ym(Number(counterId), 'init', {
            clickmap: true,
            trackLinks: true,
            accurateTrackBounce: true,
            webvisor: true,
        });
    } catch (error) {
        console.warn('[sdkLoader] Ошибка инициализации Метрики:', error);
    }
}

/**
 * Загружает SDK текущей платформы.
 * Никогда не бросает исключение: при ошибке игра продолжит работать в web-режиме.
 * @returns {Promise<boolean>} true, если SDK загружен (или не требуется)
 */
export function loadPlatformSdk() {
    if (sdkPromise) return sdkPromise;

    if (PLATFORM === 'yandex') {
        sdkPromise = loadScript('https://yandex.ru/games/sdk/v2', 'yandex-games-sdk')
            .then((loaded) => {
                if (loaded) {
                    loadYandexMetrika();
                } else {
                    console.warn('[sdkLoader] Yandex SDK недоступен — игра запустится без него');
                }
                return loaded;
            });
    } else if (PLATFORM === 'ok') {
        sdkPromise = loadScript('https://api.ok.ru/js/fapi5.js', 'ok-fapi-sdk')
            .then((loaded) => {
                if (!loaded) console.warn('[sdkLoader] OK FAPI недоступен — игра запустится без него');
                return loaded;
            });
    } else {
        // VK Bridge подключается через npm внутри VkAdapter; web SDK не требует.
        sdkPromise = Promise.resolve(true);
    }

    return sdkPromise;
}

/** Сбрасывает кэш загрузки — только для тестов. */
export function resetSdkLoaderForTests() {
    sdkPromise = null;
}

export { loadScript, loadYandexMetrika, devLog };
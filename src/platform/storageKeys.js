// src/platform/storageKeys.js
// Изоляция сохранений между платформами.
// Старые ключи (game_progress, game_economy, ...) автоматически мигрируют
// в namespace текущей платформы при первом запуске — прогресс не теряется.

import { PLATFORM } from './config.js';

const STORAGE_PREFIX = `${PLATFORM}:`;

/** Возвращает ключ localStorage для текущей платформы. */
export function getPlatformStorageKey(baseKey) {
    return `${STORAGE_PREFIX}${baseKey}`;
}

/** Исходный (до миграции) ключ — используется только для совместимости. */
export function getLegacyStorageKey(baseKey) {
    return baseKey.startsWith(STORAGE_PREFIX)
        ? baseKey.slice(STORAGE_PREFIX.length)
        : baseKey;
}

/**
 * Читает значение по уже вычисленному ключу namespace.
 * Если значения ещё нет — мигрирует legacy-ключ.
 * @returns {string|null}
 */
export function readStorageKey(key) {
    let raw = null;

    try {
        raw = localStorage.getItem(key);
        if (raw !== null) return raw;

        const legacyKey = getLegacyStorageKey(key);
        if (legacyKey === key) return null;

        const legacyRaw = localStorage.getItem(legacyKey);
        if (legacyRaw !== null) {
            localStorage.setItem(key, legacyRaw);
            return legacyRaw;
        }
    } catch (error) {
        console.warn(`[storageKeys] Не удалось прочитать "${key}":`, error);
    }

    return null;
}

/**
 * Читает значение с учётом нового namespace.
 * Если значения в namespace ещё нет — копирует старое значение (одноразовая миграция).
 * @returns {string|null}
 */
export function readPlatformStorage(baseKey) {
    return readStorageKey(getPlatformStorageKey(baseKey));
}

/** Записывает значение в namespace текущей платформы. */
export function writePlatformStorage(baseKey, value) {
    try {
        localStorage.setItem(getPlatformStorageKey(baseKey), value);
    } catch (error) {
        console.warn(`[storageKeys] Не удалось записать "${baseKey}":`, error);
    }
}

/** Удаляет значение и его legacy-копию. */
export function removePlatformStorage(baseKey) {
    try {
        const key = getPlatformStorageKey(baseKey);
        localStorage.removeItem(key);
        localStorage.removeItem(getLegacyStorageKey(key));
    } catch (error) {
        console.warn(`[storageKeys] Не удалось удалить "${baseKey}":`, error);
    }
}
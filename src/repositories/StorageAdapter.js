// src/repositories/StorageAdapter.js
// ЕДИНСТВЕННАЯ каноническая реализация StorageAdapter в проекте.
// Используется всеми репозиториями (Economy, Progress, Daily, Settings, Purchases, Quests, CloudMeta).
// ВАЖНО: каждый инстанс изолирован по storageKey — не удалять этот параметр из конструктора
// и не создавать больше дублирующих копий этого файла в других папках (см. аудит: было 3 версии).

import {
    getPlatformStorageKey,
    readStorageKey,
    getLegacyStorageKey,
} from '../platform/storageKeys.js';

/**
 * Адаптер для безопасного хранения данных в localStorage
 * Каждый экземпляр использует свой ключ и соль для хэширования
 * Поддерживает fallback в оперативную память при ошибках localStorage (QuotaExceededError и др.)
 */
export class StorageAdapter {
    /**
     * @param {string} storageKey - уникальный ключ для localStorage (например, 'game_progress')
     * @param {string} salt - соль для хэширования (по умолчанию из переменной окружения)
     */
    constructor(storageKey, salt = import.meta.env.VITE_STORAGE_SALT || 'YOUR_UNIQUE_SALT') {
        this.storageKey = getPlatformStorageKey(storageKey);
        this.legacyStorageKey = getLegacyStorageKey(this.storageKey);
        this._inMemoryFallback = {}; // fallback при ошибках localStorage

        // Если соль не задана, используем дефолтную (но лучше задать в .env)
        if (!salt) {
            salt = 'ExpeditionRebus2026!DefaultSalt';
            console.warn(
                `[StorageAdapter] VITE_STORAGE_SALT не задана в .env, используется дефолтная соль. ` +
                `Рекомендуется задать уникальную соль для безопасности.`
            );
        }

        // Проверка на дефолтную соль в продакшене
        if (salt === 'YOUR_UNIQUE_SALT' && import.meta.env.PROD) {
            console.warn(
                `[StorageAdapter] В продакшене используется стандартная соль 'YOUR_UNIQUE_SALT'! ` +
                `Это небезопасно. Задайте уникальную соль в .env (VITE_STORAGE_SALT).`
            );
        }

        this.salt = salt;
        this.data = this._load();
    }

    /**
     * Загружает данные из localStorage или из in-memory fallback.
     * Если данные отсутствуют или повреждены – возвращает пустой объект.
     * @returns {Object}
     */
    _load() {
        // 1. Сначала пытаемся загрузить из in-memory fallback
        if (this._inMemoryFallback && this._inMemoryFallback[this.storageKey]) {
            console.log(`[StorageAdapter] Загрузка из in-memory fallback для ключа "${this.storageKey}"`);
            try {
                const raw = this._inMemoryFallback[this.storageKey];
                const parsed = JSON.parse(raw);
                const { hash, ...data } = parsed;
                const computedHash = this._computeHash(data);
                if (hash === computedHash) {
                    return data;
                } else {
                    console.warn(`[StorageAdapter] Хэш не совпадает в fallback для "${this.storageKey}", сброс.`);
                    return {};
                }
            } catch (e) {
                console.warn(`[StorageAdapter] Ошибка парсинга fallback для "${this.storageKey}":`, e);
                return {};
            }
        }

        // 2. Если fallback пуст – загружаем из localStorage (с одноразовой миграцией
        // старого ключа без платформенного префикса)
        try {
            const raw = readStorageKey(this.storageKey);
            if (!raw) return {};

            const parsed = JSON.parse(raw);
            const { hash, ...data } = parsed;

            const computedHash = this._computeHash(data);
            if (hash !== computedHash) {
                console.warn(
                    `[StorageAdapter] Хэш не совпадает для ключа "${this.storageKey}", данные повреждены. Сброс.`
                );
                return {};
            }

            // Сохраняем в fallback для согласованности
            this._inMemoryFallback[this.storageKey] = raw;

            return data;
        } catch (e) {
            console.warn(`[StorageAdapter] Ошибка загрузки для ключа "${this.storageKey}":`, e);
            return {};
        }
    }

    /**
     * Возвращает текущие данные (ссылка на объект).
     * @returns {Object}
     */
    getData() {
        return this.data;
    }

    /**
     * Санитайзинг объекта: удаляет все поля со значением undefined,
     * чтобы они не терялись при JSON.stringify.
     * @param {Object} obj
     * @returns {Object} новый объект без undefined-полей
     */
    _sanitizeData(obj) {
        if (obj === null || typeof obj !== 'object') return obj;
        if (Array.isArray(obj)) {
            return obj.map(item => this._sanitizeData(item));
        }
        const result = {};
        for (const [key, value] of Object.entries(obj)) {
            if (value === undefined) continue; // пропускаем undefined
            result[key] = this._sanitizeData(value);
        }
        return result;
    }

    /**
     * Сохраняет текущие данные в localStorage и in-memory fallback.
     * При ошибке localStorage (QuotaExceededError) данные сохраняются только в памяти.
     */
    save() {
        try {
            // Санитайзинг данных перед сохранением
            const sanitizedData = this._sanitizeData(this.data);
            const hash = this._computeHash(sanitizedData);
            const payload = {
                ...sanitizedData,
                hash,
            };
            const jsonString = JSON.stringify(payload);

            // Сохраняем в localStorage
            try {
                localStorage.setItem(this.storageKey, jsonString);
                // Если успешно, обновляем fallback
                this._inMemoryFallback[this.storageKey] = jsonString;
            } catch (storageError) {
                // Обработка ошибок localStorage (QuotaExceededError, SecurityError, и т.д.)
                console.error(
                    `[StorageAdapter] Ошибка записи в localStorage для ключа "${this.storageKey}":`,
                    storageError
                );
                // Сохраняем только в памяти
                this._inMemoryFallback[this.storageKey] = jsonString;
                // Если это QuotaExceededError – дополнительное предупреждение
                if (storageError.name === 'QuotaExceededError' || storageError.code === 22) {
                    console.warn(
                        `[StorageAdapter] Превышен лимит localStorage для "${this.storageKey}". ` +
                        `Данные сохранены только в оперативной памяти и будут потеряны при перезагрузке страницы.`
                    );
                }
            }
        } catch (e) {
            console.error(`[StorageAdapter] Ошибка сохранения для ключа "${this.storageKey}":`, e);
            // В крайнем случае сохраняем в память
            try {
                const fallbackPayload = JSON.stringify(this.data);
                this._inMemoryFallback[this.storageKey] = fallbackPayload;
            } catch (fallbackError) {
                console.error(`[StorageAdapter] Не удалось сохранить даже в fallback:`, fallbackError);
            }
        }
    }

    /**
     * Вычисляет хэш (32-битный XOR) для объекта с солью.
     * @param {Object} data
     * @returns {string} шестнадцатеричная строка
     */
    _computeHash(data) {
        const sanitized = this._sanitizeData(data);
        const str = JSON.stringify(sanitized) + this.salt;
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = (hash << 5) - hash + str.charCodeAt(i);
            hash |= 0; // преобразуем в 32-битное целое
        }
        return hash.toString(16);
    }

    /**
     * Полностью очищает данные по этому ключу (удаляет из localStorage и сбрасывает внутреннее состояние).
     */
    clear() {
        localStorage.removeItem(this.storageKey);
        if (this.legacyStorageKey !== this.storageKey) {
            localStorage.removeItem(this.legacyStorageKey);
        }
        delete this._inMemoryFallback[this.storageKey];
        this.data = {};
        this.save(); // сохранит пустые данные
    }

    /**
     * Проверяет, существует ли запись в localStorage для этого ключа.
     * @returns {boolean}
     */
    exists() {
        return readStorageKey(this.storageKey) !== null;
    }

    /**
     * Возвращает сырые данные (без проверки хэша) – для отладки.
     * @returns {Object|null}
     */
    getRaw() {
        try {
            const raw = readStorageKey(this.storageKey);
            if (!raw) return null;
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }
}
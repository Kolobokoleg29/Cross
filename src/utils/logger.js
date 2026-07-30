// src/utils/logger.js
// ✅ Небольшая утилита для гейтинга шумных отладочных логов в продакшене.
// console.warn/console.error НЕ гейтятся — они полезны и в проде для диагностики.
// Использование: import { devLog } from '../utils/logger.js'; devLog('что-то', data);

const isDev = Boolean(import.meta.env && import.meta.env.DEV);

export function devLog(...args) {
    if (isDev) console.log(...args);
}

export { isDev };

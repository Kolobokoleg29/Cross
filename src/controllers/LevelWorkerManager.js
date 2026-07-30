// src/controllers/LevelWorkerManager.js
import LevelWorker from '../workers/levelWorker.js?worker';
import { AnalyticsManager } from '../managers/AnalyticsManager.js';
import { devLog } from '../utils/logger.js';
import { progress } from '../repositories/index.js';

export class LevelWorkerManager {
    constructor(dictData, callbacks) {
        this.dictData = dictData;
        this.callbacks = callbacks;
        this.levelWorker = null;
        this.workerTimeout = null;
        this.generationStartTime = 0;
        this.currentRequestId = 0;

        this.initWorker();
    }

    initWorker() {
        if (this.levelWorker) {
            this.levelWorker.terminate();
        }

        try {
            this.levelWorker = new LevelWorker();

            const hasData = this.dictData && typeof this.dictData === 'object' && Object.keys(this.dictData).length > 0;
            if (hasData) {
                this.levelWorker.postMessage({
                    type: 'INIT_DICTIONARY',
                    dictionary: this.dictData
                });
            }

            this.levelWorker.onmessage = (event) => {
                const { type, levelIndex, data, error, requestId } = event.data;

                if (type === 'DICTIONARY_READY') {
                    devLog('✅ [WorkerManager] Словарь успешно инициализирован в воркере');
                    return;
                }

                if (requestId && requestId !== this.currentRequestId) {
                    devLog(`⏳ [WorkerManager] Игнорируем устаревший ответ #${requestId}`);
                    return;
                }

                this.clearTimeout();

                const generationTimeMs = this.generationStartTime ?
                    Math.round(performance.now() - this.generationStartTime) :
                    0;

                if (type === 'LEVEL_GENERATED') {
                    AnalyticsManager.logGeneratorPerf(
                        levelIndex,
                        generationTimeMs,
                        Boolean(data?.isFallback),
                        data?.debugDetails?.reason || 'success'
                    );
                    if (this.callbacks.onGenerated) {
                        this.callbacks.onGenerated(data, generationTimeMs);
                    }
                } else if (type === 'GENERATION_FAILED') {
                    if (this.callbacks.onFallback) this.callbacks.onFallback();
                } else {
                    if (this.callbacks.onFallback) this.callbacks.onFallback();
                }
            };

            this.levelWorker.onerror = () => {
                this.clearTimeout();
                if (this.callbacks.onFallback) this.callbacks.onFallback();
            };
        } catch (e) {
            if (this.callbacks.onFallback) this.callbacks.onFallback();
        }
    }

    requestLevel(levelIndex) {
        if (!this.levelWorker) this.initWorker();

        // ✅ ИСПРАВЛЕНО: если создание воркера не удалось (например, окружение блокирует
        // Web Workers), initWorker() уже вызвал onFallback() внутри своего catch, но
        // this.levelWorker остаётся null. Раньше выполнение продолжалось и падало на
        // this.levelWorker.postMessage(...) с необработанным исключением. Теперь просто
        // выходим — fallback уже отработал.
        if (!this.levelWorker) {
            console.warn('⚠️ [WorkerManager] Воркер недоступен, генерация уровня невозможна (fallback уже вызван)');
            return;
        }

        const requestId = ++this.currentRequestId;
        this.generationStartTime = performance.now();

        this.clearTimeout();
        this.workerTimeout = setTimeout(() => {
            console.warn('⚠️ [WorkerManager] Таймаут воркера (2.5с), перезапуск');
            this.initWorker();
            AnalyticsManager.logGeneratorPerf(levelIndex, 2500, true, 'timeout');
            if (this.callbacks.onFallback) this.callbacks.onFallback();
        }, 2500);

        // Используем ProgressRepository вместо Storage
        const recentMasterWords = progress.getMasterHistory().slice(-20);

        try {
            this.levelWorker.postMessage({
                type: 'GENERATE_LEVEL',
                requestId: requestId,
                levelIndex: levelIndex,
                history: recentMasterWords || []
            });
        } catch (e) {
            // ✅ Доп. защита: postMessage теоретически может бросить (например, структурированные
            // данные не клонируются), не должно уронить сцену.
            console.warn('⚠️ [WorkerManager] Ошибка отправки сообщения воркеру:', e);
            this.clearTimeout();
            if (this.callbacks.onFallback) this.callbacks.onFallback();
        }
    }

    clearTimeout() {
        if (this.workerTimeout) {
            clearTimeout(this.workerTimeout);
            this.workerTimeout = null;
        }
    }

    destroy() {
        this.clearTimeout();
        if (this.levelWorker) {
            this.levelWorker.onmessage = null;
            this.levelWorker.onerror = null;
            this.levelWorker.terminate();
            this.levelWorker = null;
        }
    }
}
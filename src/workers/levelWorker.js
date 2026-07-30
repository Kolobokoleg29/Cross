// src/workers/levelWorker.js
import { EndlessLevelGenerator } from '../levelgen/endless-generator.mjs';
import { getLevelData } from '../data/campaign-chapters.js';

let generator = null;

self.onmessage = async (event) => {
    const { type, levelIndex, history, dictionary, requestId } = event.data;

    // 1. Единоразовая инициализация словаря
    if (type === 'INIT_DICTIONARY') {
        if (dictionary && (Array.isArray(dictionary) || typeof dictionary === 'object')) {
            try {
                generator = new EndlessLevelGenerator(dictionary);
                self.postMessage({ type: 'DICTIONARY_READY' });
                console.log('✅ [levelWorker] Словарь по длинам успешно инициализирован в воркере!');
            } catch (err) {
                console.error('❌ [levelWorker] Ошибка инициализации словаря:', err);
            }
        }
        return;
    }

    if (type !== 'GENERATE_LEVEL') return;

    const startTime = performance.now();

    try {
        // 2. Пресеты для первых 2 уровней (levelIndex 0 и 1)
        const chapterData = getLevelData(levelIndex);
        if (levelIndex < 2 && chapterData && chapterData.wordsConfig && chapterData.wordsConfig.length > 0) {
            self.postMessage({
                type: 'LEVEL_GENERATED',
                levelIndex,
                data: chapterData,
                isPreset: true,
                executionTimeMs: (performance.now() - startTime).toFixed(2),
                requestId
            });
            return;
        }

        // 3. Если словарь пришел впервые прямо в запросе генерации (фоллбэк-инициализация)
        if (!generator && dictionary) {
            generator = new EndlessLevelGenerator(dictionary);
        }

        // 4. Процедурная генерация
        let generatedData = null;
        let failureReason = null;

        if (generator) {
            try {
                generatedData = generator.generate(levelIndex, history || []);
            } catch (e) {
                failureReason = e.message || String(e);
            }
        } else {
            failureReason = 'Словарь не был инициализирован в воркере';
        }

        // 5. Резервный уровень (Fallback при ошибке)
        if (!generatedData || !generatedData.words || generatedData.words.length === 0) {
            console.warn(`⚠️ [levelWorker] Применяем Fallback для уровня #${levelIndex + 1}. Причина:`, failureReason);

            generatedData = {
                letterPool: ['К', 'О', 'Т', 'С'],
                words: [
                    { word: 'КОТ', startRow: 0, startCol: 0, direction: 'horizontal' },
                    { word: 'ТОК', startRow: 0, startCol: 2, direction: 'vertical' },
                    { word: 'СОК', startRow: 2, startCol: 0, direction: 'horizontal' }
                ],
                masterWord: 'СКОТ',
                isFallback: true,
                debugDetails: { reason: failureReason || 'empty_result' }
            };
        }

        // 6. Нормализация данных
        if (generatedData && generatedData.words) {
            generatedData.words = generatedData.words.map(w => ({
                ...w,
                isHorizontal: w.isHorizontal !== undefined ? w.isHorizontal : (w.direction === 'horizontal')
            }));
        }

        const finalLevelData = {
            ...chapterData,
            ...generatedData
        };

        // 7. Отправка результата
        self.postMessage({
            type: 'LEVEL_GENERATED',
            levelIndex,
            data: finalLevelData,
            isPreset: false,
            executionTimeMs: (performance.now() - startTime).toFixed(2),
            requestId
        });

    } catch (error) {
        console.error(`❌ [levelWorker] Ошибка на уровне #${levelIndex + 1}:`, error);

        self.postMessage({
            type: 'GENERATION_FAILED',
            levelIndex,
            error: error.message || 'Ошибка генерации в воркере',
            requestId
        });
    }
};
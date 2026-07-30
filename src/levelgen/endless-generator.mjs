// src/levelgen/endless-generator.mjs
import { tryBuildLevel } from './level-builder.mjs';
import { difficultyForIndex, pickInRange } from './difficulty.mjs';

// --- Вспомогательная математика и RNG ---

function createRng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function() {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };
}

function shuffleArray(array, rng) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function extractWordString(item) {
    if (!item) return '';
    if (typeof item === 'string') return item.trim().toUpperCase();
    if (typeof item.word === 'string') return item.word.trim().toUpperCase();
    return String(item).trim().toUpperCase();
}

// --- Класс Генератора ---

export class EndlessLevelGenerator {
    constructor(dictionaryData) {
        this.byLength = {};
        this.allWordsList = [];

        this._parseDictionary(dictionaryData);
    }

    /**
     * Нормализует входной словарь: поддерживает как сгруппированный объект по длинам
     * {3: [...], 4: [...]}, так и старый плоский массив слов.
     */
    _parseDictionary(data) {
        const setOfAll = new Set();

        if (data && typeof data === 'object' && !Array.isArray(data)) {
            for (const key of Object.keys(data)) {
                const len = parseInt(key, 10);
                if (isNaN(len)) continue;
                if (!Array.isArray(data[key])) continue;

                if (!this.byLength[len]) this.byLength[len] = [];

                for (const rawWord of data[key]) {
                    const w = extractWordString(rawWord);
                    if (w.length >= 3) {
                        this.byLength[len].push(w);
                        setOfAll.add(w);
                    }
                }
            }
        } else if (Array.isArray(data)) {
            for (const item of data) {
                const w = extractWordString(item);
                if (w.length >= 3) {
                    const len = w.length;
                    if (!this.byLength[len]) this.byLength[len] = [];
                    this.byLength[len].push(w);
                    setOfAll.add(w);
                }
            }
        }

        this.allWordsList = Array.from(setOfAll);
    }

    /**
     * Получить список кандидатов мастер-слов заданной длины из диапазона [minLen, maxLen]
     */
    _getWordCandidates(minLen, maxLen, recentWordsSet) {
        const candidates = [];
        for (let len = minLen; len <= maxLen; len++) {
            const list = this.byLength[len];
            if (!list) continue;
            for (let i = 0; i < list.length; i++) {
                const w = list[i];
                if (!recentWordsSet.has(w)) {
                    candidates.push(w);
                }
            }
        }
        return candidates;
    }

    generate(levelIndex, recentMasterWordsInput = []) {
        // 1. Быстрый Set недавних слов (в верхнем регистре)
        const recentWords = new Set(
            (Array.isArray(recentMasterWordsInput) ? recentMasterWordsInput : Array.from(recentMasterWordsInput))
                .map(w => String(w).toUpperCase())
        );

        const diff = difficultyForIndex(levelIndex);
        const rng = createRng(levelIndex * 9301 + 49297);

        const targetWordCount = pickInRange(diff.targetWordCount, rng);
        const decoyLetters = pickInRange(diff.decoyLetters, rng);
        const [minLen, maxLen] = diff.masterLen;

        // 2. Отбор мастер-слов по диапазону длин для текущего уровня
        let candidates = this._getWordCandidates(minLen, maxLen, recentWords);

        // Расширение диапазона длин, если слов не хватает
        if (candidates.length < 5) {
            candidates = this._getWordCandidates(Math.max(3, minLen - 1), Math.min(8, maxLen + 1), recentWords);
        }

        // Полный фолбэк: любые доступные слова без учета недавней истории
        if (candidates.length === 0) {
            candidates = this.allWordsList.filter(w => !recentWords.has(w));
        }

        if (candidates.length === 0) return null;

        const shuffled = shuffleArray(candidates, rng);

        // 3. Исключаем недавние слова из словаря пересечений сетки
        const fullFilteredDict = this.allWordsList.filter(w => !recentWords.has(w));
        const minAcceptedWordCount = levelIndex < 10 ? 2 : Math.max(2, targetWordCount - 1);

        for (let i = 0; i < Math.min(30, shuffled.length); i++) {
            const master = shuffled[i];

            // Строим сетку из доступного словаря
            const built = tryBuildLevel(master, fullFilteredDict, {
                targetWordCount,
                minAcceptedWordCount,
                decoyLetters,
                rng,
            });

            if (built && built.words && built.words.length >= minAcceptedWordCount) {
                return built;
            }
        }

        return null;
    }
}
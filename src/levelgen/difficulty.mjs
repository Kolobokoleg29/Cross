// src/data/difficulty.mjs

const TIERS = [
    // Уровни 1-2: Обучение и самые простые слова (3 буквы, без декоев, 2-3 слова)
    { max: 2,        masterLen: [3, 3], decoyLetters: [0, 0], targetWordCount: [2, 3] },

    // Уровни 3-5: Плавный ввод 4-буквенных слов (3-4 буквы в базе, БЕЗ декоев, 3 слова)
    { max: 5,        masterLen: [3, 4], decoyLetters: [0, 0], targetWordCount: [3, 3] },

    // Уровни 6-10: Ввод первой декой-буквы (3-4 буквы в базе, 0-1 декой, 3-4 слова)
    { max: 10,       masterLen: [3, 4], decoyLetters: [0, 1], targetWordCount: [3, 4] },

    // Уровни 11-25: Полноценные 4-5 буквенные сетки (4-5 букв + 1 декой, 4-5 слов)
    { max: 25,       masterLen: [4, 5], decoyLetters: [1, 1], targetWordCount: [4, 5] },

    // Уровни 26-50: Средняя сложность (5-6 букв + 1-2 декоя, 5-6 слов)
    { max: 50,       masterLen: [5, 6], decoyLetters: [1, 2], targetWordCount: [5, 6] },

    // Уровни 51-100: Продвинутый уровень (6-7 букв + 2-3 декоя, 6-8 слов)
    { max: 100,      masterLen: [6, 7], decoyLetters: [2, 3], targetWordCount: [6, 8] },

    // Уровни 101-200: Высокая сложность (7-8 букв + 3-4 декоя, 7-9 слов)
    { max: 200,      masterLen: [7, 8], decoyLetters: [3, 4], targetWordCount: [7, 9] },

    // Уровни 201-500: Мастер (8 букв + 4-5 декоев, 8-10 слов)
    { max: 500,      masterLen: [8, 8], decoyLetters: [4, 5], targetWordCount: [8, 10] },

    // Уровни 501+: Грандмастер (8 букв + 5-6 декоев, 9-12 слов)
    { max: Infinity, masterLen: [8, 8], decoyLetters: [5, 6], targetWordCount: [9, 12] }
];

export function difficultyForIndex(levelIndex) {
    const levelNumber = levelIndex + 1;
    return TIERS.find(t => levelNumber <= t.max) || TIERS[TIERS.length - 1];
}

export function pickInRange(range, rng) {
    if (!Array.isArray(range)) return range;
    if (range.length === 1) return range[0];
    const min = range[0];
    const max = range[1];
    return Math.floor(rng() * (max - min + 1)) + min;
}
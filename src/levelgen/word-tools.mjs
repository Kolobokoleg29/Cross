// src/levelgen/word-tools.mjs

/**
 * Подсчитывает количество каждой буквы в слове с учётом регистра
 */
export function letterCounts(word) {
    const counts = {};
    const str = typeof word === 'string' ? word : (word && word.word ? word.word : '');
    for (const ch of str.toUpperCase()) {
        counts[ch] = (counts[ch] || 0) + 1;
    }
    return counts;
}

/**
 * Проверяет, можно ли составить candidateWord из букв, находящихся в masterCounts
 */
function canBeFormed(candidateWord, masterCounts) {
    const needed = letterCounts(candidateWord);
    for (const letter in needed) {
        if ((masterCounts[letter] || 0) < needed[letter]) {
            return false;
        }
    }
    return true;
}

/**
 * Находит все слова из словаря, которые можно собрать из букв masterWord
 */
export function findSubwords(masterWord, dictionary, options = {}) {
    const { minLen = 3 } = options;
    const normalizedMaster = (typeof masterWord === 'string' ? masterWord : '').toUpperCase();
    if (!normalizedMaster) return [];

    const masterCounts = letterCounts(normalizedMaster);
    const result = [];

    const rawDict = Array.isArray(dictionary) ? dictionary : [];

    for (const entry of rawDict) {
        const wordStr = typeof entry === 'string' ? entry : (entry && entry.word ? entry.word : '');
        const upper = wordStr.toUpperCase();

        if (upper.length < minLen) continue;
        if (upper.length > normalizedMaster.length) continue;

        if (canBeFormed(upper, masterCounts)) {
            result.push(upper);
        }
    }

    return result;
}
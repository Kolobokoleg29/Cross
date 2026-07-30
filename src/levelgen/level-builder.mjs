// src/levelgen/level-builder.mjs
import { findSubwords, letterCounts } from './word-tools.mjs';
import { buildCrossword, wordCells } from './grid-builder.mjs';

function shuffle(array, rng) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function extractString(item) {
    if (!item) return '';
    if (typeof item === 'string') return item;
    if (typeof item.word === 'string') return item.word;
    return String(item);
}

// ---- НОВОЕ: проверка связности набора размещённых слов ----
function cellKeysOf(placement) {
    return wordCells(placement).map(c => `${c.row},${c.col}`);
}

function isConnected(placements) {
    if (placements.length <= 1) return true;
    const cellSets = placements.map(cellKeysOf);
    const n = placements.length;
    const visited = new Array(n).fill(false);
    const stack = [0];
    visited[0] = true;
    let count = 1;
    while (stack.length) {
        const i = stack.pop();
        for (let j = 0; j < n; j++) {
            if (visited[j]) continue;
            if (cellSets[i].some(c => cellSets[j].includes(c))) {
                visited[j] = true;
                count++;
                stack.push(j);
            }
        }
    }
    return count === n;
}

// ---- НОВОЕ: обрезка до targetWordCount с сохранением связности сетки ----
function trimKeepingConnectivity(placed, masterWord, targetWordCount) {
    if (placed.length <= targetWordCount) return placed;

    let current = [...placed];

    // Кандидаты на удаление: master не трогаем, остальные — от самых
    // коротких к самым длинным
    const removalOrder = current
        .filter(p => extractString(p.word) !== masterWord)
        .sort((a, b) => extractString(a.word).length - extractString(b.word).length);

    for (const candidate of removalOrder) {
        if (current.length <= targetWordCount) break;

        const without = current.filter(p => p !== candidate);

        // Удаляем слово, только если сетка остаётся цельной без него
        // (т.е. кандидат не был единственным "мостом" для другого слова)
        if (isConnected(without)) {
            current = without;
        }
    }

    return current;
}

export function tryBuildLevel(masterWord, dictionary, options = {}) {
    const {
        targetWordCount = 5,
        minAcceptedWordCount = 3,
        decoyLetters = 0,
        rng = Math.random
    } = options;

    if (!masterWord) return null;

    const normalizedMaster = extractString(masterWord).toUpperCase();
    if (!normalizedMaster) return null;

    const subwords = findSubwords(normalizedMaster, dictionary, { minLen: 3 });
    if (!subwords || subwords.length === 0) return null;

    const hasMaster = subwords.some(w => extractString(w).toUpperCase() === normalizedMaster);
    if (!hasMaster) {
        subwords.push(normalizedMaster);
    }

    const validCandidateStrings = subwords
        .map(extractString)
        .filter(Boolean)
        .map(w => w.toUpperCase());

    const uniqueCandidates = [...new Set(validCandidateStrings)];

    if (uniqueCandidates.length < minAcceptedWordCount) {
        return null;
    }

    const gridResult = buildCrossword(uniqueCandidates, { maxBranchPerWord: 2 });
    if (!gridResult || !gridResult.placed || gridResult.placed.length < minAcceptedWordCount) {
        return null;
    }

    // Ограничиваем количество слов, НЕ ломая связность сетки
    const finalPlaced = trimKeepingConnectivity(gridResult.placed, normalizedMaster, targetWordCount);

    // Доп. защита на случай, если связность всё же не удалось сохранить —
    // просто отбраковываем уровень, generate() попробует другое опорное слово
    if (!isConnected(finalPlaced)) {
        return null;
    }

    const letterPool = normalizedMaster.split('');

    if (decoyLetters > 0) {
        const ALL_LETTERS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ';
        const masterLetters = new Set(letterPool);
        const availableDecoys = ALL_LETTERS.split('').filter(l => !masterLetters.has(l));

        for (let i = 0; i < decoyLetters; i++) {
            if (availableDecoys.length > 0) {
                const randomIndex = Math.floor(rng() * availableDecoys.length);
                letterPool.push(availableDecoys[randomIndex]);
                availableDecoys.splice(randomIndex, 1);
            }
        }
    }

    const shuffledPool = shuffle(letterPool, rng);

    const words = finalPlaced.map(p => ({
        word: extractString(p.word).toUpperCase(),
        startRow: p.startRow,
        startCol: p.startCol,
        direction: p.direction
    }));

    return {
        masterWord: normalizedMaster,
        letterPool: shuffledPool,
        words
    };
}
// src/levelgen/grid-builder.mjs

// Вспомогательная функция: гарантирует получение чистой строки без падений на undefined/object
function extractString(val) {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val.word === 'string') return val.word;
    return String(val);
}

function findIntersections(rawWord, placement) {
    const word = extractString(rawWord);
    const placedStr = extractString(placement ? placement.word : '');
    
    if (!word || !placedStr) return [];
    
    const candidates = [];
    for (let p = 0; p < placedStr.length; p++) {
        for (let q = 0; q < word.length; q++) {
            if (placedStr[p] !== word[q]) continue;

            let startRow, startCol, direction;
            if (placement.direction === 'horizontal') {
                const row = placement.startRow;
                const col = placement.startCol + p;
                direction = 'vertical';
                startRow = row - q;
                startCol = col;
            } else {
                const row = placement.startRow + p;
                const col = placement.startCol;
                direction = 'horizontal';
                startRow = row;
                startCol = col - q;
            }
            candidates.push({ startRow, startCol, direction });
        }
    }
    return candidates;
}

export function wordCells(placement) {
    const word = extractString(placement ? placement.word : '');
    const cells = [];
    for (let i = 0; i < word.length; i++) {
        const row = placement.direction === 'horizontal' ? placement.startRow : placement.startRow + i;
        const col = placement.direction === 'horizontal' ? placement.startCol + i : placement.startCol;
        cells.push({ row, col, letter: word[i] });
    }
    return cells;
}

function checkAdjacentConflicts(cells, isHorizontal, ownCellKeys, occupied) {
    for (const { row, col } of cells) {
        const key = `${row},${col}`;
        const isIntersectionPoint = occupied.has(key);

        const sideDeltas = isHorizontal
            ? [[-1, 0], [1, 0]]
            : [[0, -1], [0, 1]];

        for (const [dr, dc] of sideDeltas) {
            const neighborKey = `${row + dr},${col + dc}`;
            
            if (ownCellKeys.has(neighborKey)) continue;

            if (occupied.has(neighborKey)) {
                if (!isIntersectionPoint) {
                    return true;
                }
            }
        }
    }
    return false;
}

function validateAndScore(placement, occupied) {
    const word = extractString(placement ? placement.word : '');
    if (!word) return null;

    const cells = wordCells(placement);
    const ownCellKeys = new Set(cells.map(c => `${c.row},${c.col}`));
    const isHorizontal = placement.direction === 'horizontal';

    let beforeKey, afterKey;
    if (isHorizontal) {
        beforeKey = `${placement.startRow},${placement.startCol - 1}`;
        afterKey = `${placement.startRow},${placement.startCol + word.length}`;
    } else {
        beforeKey = `${placement.startRow - 1},${placement.startCol}`;
        afterKey = `${placement.startRow + word.length},${placement.startCol}`;
    }

    if (occupied.has(beforeKey) || occupied.has(afterKey)) {
        return null;
    }

    let intersections = 0;
    const connectedIds = new Set();
    for (const { row, col, letter } of cells) {
        const key = `${row},${col}`;
        const existing = occupied.get(key);
        if (existing !== undefined) {
            if (existing.letter !== letter) return null;
            intersections++;
            for (const id of existing.owners) connectedIds.add(id);
        }
    }

    if (intersections === 0) return null;

    if (checkAdjacentConflicts(cells, isHorizontal, ownCellKeys, occupied)) {
        return null;
    }

    return { intersections, connectedIds };
}

function boundingBoxGrowth(placement, bbox) {
    const cells = wordCells(placement);
    let minRow = bbox.minRow, maxRow = bbox.maxRow, minCol = bbox.minCol, maxCol = bbox.maxCol;
    for (const c of cells) {
        minRow = Math.min(minRow, c.row);
        maxRow = Math.max(maxRow, c.row);
        minCol = Math.min(minCol, c.col);
        maxCol = Math.max(maxCol, c.col);
    }
    const oldArea = (bbox.maxRow - bbox.minRow + 1) * (bbox.maxCol - bbox.minCol + 1);
    const newArea = (maxRow - minRow + 1) * (maxCol - minCol + 1);
    return newArea - oldArea;
}

export function buildCrossword(words, options = {}) {
    const { maxBranchPerWord = 2, maxWords = Infinity } = options;
    
    const rawList = Array.isArray(words) ? words : [];
    const uniqueWords = [...new Set(rawList.map(extractString).filter(Boolean))];

    if (uniqueWords.length === 0) {
        return { placed: [], dropped: [] };
    }

    const queue = uniqueWords.slice().sort((a, b) => b.length - a.length);

    const placed = [];
    const occupied = new Map();
    const wordIntersectionsCount = [];
    let bbox = null;

    function commitPlacement(placement) {
        const wordId = placed.length;
        placed.push(placement);
        wordIntersectionsCount.push(0);

        wordCells(placement).forEach(c => {
            const key = `${c.row},${c.col}`;
            const existing = occupied.get(key);
            if (existing) {
                existing.owners.add(wordId);
                for (const ownerId of existing.owners) {
                    wordIntersectionsCount[ownerId] = (wordIntersectionsCount[ownerId] || 0) + 1;
                }
            } else {
                occupied.set(key, { letter: c.letter, owners: new Set([wordId]) });
            }
        });
        return wordId;
    }

    const first = queue.shift();
    const firstPlacement = { word: first, startRow: 0, startCol: 0, direction: 'horizontal' };
    commitPlacement(firstPlacement);
    bbox = { minRow: 0, maxRow: 0, minCol: 0, maxCol: first.length - 1 };

    const pending = queue;
    const dropped = [];

    let progress = true;
    while (pending.length > 0 && progress) {
        progress = false;
        for (let i = 0; i < pending.length; i++) {
            // 🆕 Если мы уже разместили максимальное количество слов — выходим из цикла
            if (placed.length >= maxWords) {
                break;
            }

            const word = pending[i];
            let best = null;

            for (let placedIdx = 0; placedIdx < placed.length; placedIdx++) {
                if (wordIntersectionsCount[placedIdx] >= maxBranchPerWord) {
                    continue;
                }

                const placedWord = placed[placedIdx];
                for (const candidate of findIntersections(word, placedWord)) {
                    const placement = { word, ...candidate };
                    const result = validateAndScore(placement, occupied);
                    if (result === null) continue;

                    const growth = boundingBoxGrowth(placement, bbox);
                    const rank = result.intersections * 1000 - growth;
                    if (!best || rank > best.rank) best = { placement, rank };
                }
            }

            if (best) {
                commitPlacement(best.placement);
                const cells = wordCells(best.placement);
                bbox = {
                    minRow: Math.min(bbox.minRow, ...cells.map(c => c.row)),
                    maxRow: Math.max(bbox.maxRow, ...cells.map(c => c.row)),
                    minCol: Math.min(bbox.minCol, ...cells.map(c => c.col)),
                    maxCol: Math.max(bbox.maxCol, ...cells.map(c => c.col)),
                };
                pending.splice(i, 1);
                i--;
                progress = true;
            }
        }
        // Если достигнуто максимальное количество слов — прерываем внешний цикл
        if (placed.length >= maxWords) break;
    }
    dropped.push(...pending);

    const minRow = Math.min(...placed.map(p => p.startRow));
    const minCol = Math.min(...placed.map(p => p.startCol));
    const normalized = placed.map(p => ({
        ...p,
        word: extractString(p.word),
        startRow: p.startRow - minRow,
        startCol: p.startCol - minCol,
    }));

    return { placed: normalized, dropped };
}
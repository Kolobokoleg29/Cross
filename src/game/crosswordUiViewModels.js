const DEFAULT_QUOTE_WRAP = 12;

export function quotePresentationRowWidth(cells, { cellWidth = 28, punctuationWidth = 13, spaceWidth = 8, gap = 3 } = {}) {
    const measure = (cell) => cell.fixed
        ? (String(cell.fixedValue ?? '').trim() ? punctuationWidth : spaceWidth)
        : cellWidth;
    return (cells ?? []).reduce((sum, cell) => sum + measure(cell), 0) + Math.max(0, (cells?.length ?? 0) - 1) * gap;
}

export function wrapQuoteRowsForWidth(rows, maxWidth, metrics = {}) {
    const widthOf = (cells) => quotePresentationRowWidth(cells, metrics);
    const visualRows = [];
    for (const row of rows ?? []) {
        const words = [];
        let word = [];
        const lineRows = [];
        const pushLine = (cells) => {
            if (!cells.length) return;
            visualRows.push({
                line: row.line,
                visualLine: visualRows.length,
                lineVisual: lineRows.length,
                cells,
            });
            lineRows.push(cells);
        };
        for (const cell of row.cells ?? []) {
            word.push(cell);
            if (cell.fixed && !String(cell.fixedValue ?? '').trim()) {
                words.push(word);
                word = [];
            }
        }
        if (word.length) words.push(word);
        let lineCells = [];
        const flush = () => {
            if (lineCells.length) pushLine(lineCells);
            lineCells = [];
        };
        for (const token of words) {
            if (widthOf(token) > maxWidth) {
                flush();
                let chunk = [];
                for (const cell of token) {
                    if (chunk.length && widthOf([...chunk, cell]) > maxWidth) { pushLine(chunk); chunk = []; }
                    chunk.push(cell);
                }
                lineCells = chunk;
                continue;
            }
            if (lineCells.length && widthOf([...lineCells, ...token]) > maxWidth) flush();
            lineCells.push(...token);
        }
        flush();
    }
    return visualRows;
}

export function paginateAnswerRows(rows, selectedAnswerId, pageSize = 4, requestedPage = 0, preferSelected = true) {
    const size = Math.max(1, Math.floor(pageSize));
    const totalPages = Math.max(1, Math.ceil((rows?.length ?? 0) / size));
    const selectedIndex = (rows ?? []).findIndex(({ id }) => id === selectedAnswerId);
    const selectedPage = selectedIndex >= 0 ? Math.floor(selectedIndex / size) : 0;
    const page = preferSelected && selectedIndex >= 0 ? selectedPage : Math.max(0, Math.min(totalPages - 1, Math.floor(requestedPage)));
    const start = page * size;
    return { page, pageSize: size, totalPages, start, end: Math.min(rows?.length ?? 0, start + size), rows: (rows ?? []).slice(start, start + size) };
}

/** Combine quote presentation metadata with model-owned reveal state only. */
export function buildQuoteRows(definition, state, maxCellsPerRow = DEFAULT_QUOTE_WRAP) {
    const runtimeQuote = new Map((state?.quoteCells ?? []).map((cell) => [cell.index, cell]));
    const cells = (definition?.quoteCells ?? []).map((meta, index) => {
        const runtime = runtimeQuote.get(index) ?? {};
        const fixed = Object.hasOwn(meta ?? {}, 'fixed');
        const revealed = fixed || runtime.revealed === true;
        return {
            index,
            line: Number.isInteger(meta?.line) ? meta.line : null,
            fixed,
            fixedValue: fixed ? meta.fixed : null,
            symbol: fixed ? null : meta.symbol,
            value: fixed ? meta.fixed : (revealed ? runtime.value ?? null : null),
            revealed,
            hinted: !fixed && runtime.hinted === true,
            locked: fixed ? false : runtime.locked !== false,
        };
    });

    const hasExplicitLines = cells.length > 0 && cells.every((cell) => Number.isInteger(cell.line));
    if (hasExplicitLines) {
        const byLine = new Map();
        for (const cell of cells) {
            if (!byLine.has(cell.line)) byLine.set(cell.line, []);
            byLine.get(cell.line).push(cell);
        }
        return [...byLine.entries()].sort(([a], [b]) => a - b).map(([line, rowCells]) => ({ line, cells: rowCells }));
    }

    const capacity = Math.max(1, Math.floor(maxCellsPerRow));
    const rows = [];
    for (let offset = 0; offset < cells.length; offset += capacity) {
        rows.push({ line: null, cells: cells.slice(offset, offset + capacity) });
    }
    return rows;
}

/** Build a UI-safe answer view; expected answer text is intentionally excluded. */
export function buildAnswerRowsViewModel(definition, state) {
    const entries = state?.entries ?? {};
    const selectedAnswerId = state?.selectedAnswerId ?? null;
    const selectedLetterIndex = state?.selectedLetterIndex ?? null;
    const completed = new Set(state?.completedAnswers ?? []);

    return (definition?.answers ?? []).map((answer, answerIndex) => ({
        id: answer.id,
        order: answerIndex + 1,
        clue: typeof answer.clue === 'string' ? answer.clue : '',
        selected: answer.id === selectedAnswerId,
        complete: completed.has(answer.id),
        cells: (answer.symbols ?? []).map((symbol, letterIndex) => {
            const runtime = entries[answer.id]?.[letterIndex] ?? {};
            const questionLock = runtime.locked && (runtime.lockKind === 'question' || runtime.lockKind === 'doubleQuestion');
            return {
                answerId: answer.id,
                letterIndex,
                symbol: questionLock ? null : symbol,
                entered: runtime.entered ?? null,
                correct: runtime.correct === true,
                wrong: runtime.wrong === true,
                revealed: runtime.revealed === true,
                locked: runtime.locked === true,
                lockKind: runtime.lockKind ?? null,
                caret: answer.id === selectedAnswerId && letterIndex === selectedLetterIndex,
            };
        }),
    }));
}

export function buildClueViewModel(answer, expanded = false) {
    const mode = answer?.type ?? answer?.mode ?? 'definition';
    const supported = new Set(['definition', 'synonym', 'antonym', 'compose']);
    const safeMode = supported.has(mode) ? mode : 'definition';
    const composeGroups = safeMode === 'compose' && Array.isArray(answer?.composeGroups)
        ? answer.composeGroups.filter((group) => typeof group === 'string')
        : [];
    return {
        mode: safeMode,
        label: safeMode === 'compose' ? 'Загадка:' : 'Вопрос:',
        clue: typeof answer?.clue === 'string' ? answer.clue : '',
        composeGroups,
        composeText: composeGroups.join('  +  '),
        expanded: Boolean(expanded),
        maxLines: expanded ? 5 : 2,
        canExpand: (answer?.clue?.length ?? 0) > 80,
        usedFallback: !supported.has(mode),
    };
}

export const CYRILLIC_KEY_ROWS = Object.freeze([
    Object.freeze([...`ЙЦУКЕНГШЩЗХЪ`]),
    Object.freeze([...`ФЫВАПРОЛДЖЭ`]),
    Object.freeze([...`ЯЧСМИТЬБЮ`]),
]);

export function mapPhysicalKey(event) {
    const keyEvent = event?.originalEvent ?? event ?? {};
    if (keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.altKey || keyEvent.isComposing || keyEvent.repeat) return null;
    const key = typeof keyEvent.key === 'string' ? keyEvent.key : '';
    if (key === 'Backspace') return { type: 'backspace', preventDefault: true };
    if (key === 'Enter') return { type: 'enter', preventDefault: true };
    if (key === 'Escape') return { type: 'escape', preventDefault: true };
    const upper = key.toLocaleUpperCase('ru-RU');
    if (/^[А-ЯЁ]$/u.test(upper)) return { type: 'letter', value: upper, preventDefault: false };
    return null;
}

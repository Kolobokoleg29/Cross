const SNAPSHOT_VERSION = 1;
const RUSSIAN_ALPHABET = [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'];
const LOCK_KINDS = new Set(['single', 'double', 'question', 'doubleQuestion']);
const ANSWER_PATTERN = /^[А-Я]+$/u;

export class QuotePuzzleModelError extends Error {
    constructor(message, code = 'INVALID_PUZZLE') {
        super(message);
        this.name = 'QuotePuzzleModelError';
        this.code = code;
    }
}

/** Pure, deterministic model for a quote-decoding puzzle. */
export class QuotePuzzleModel {
    #puzzleId;
    #answers;
    #answerOrder;
    #codeToLetter;
    #entries;
    #quoteCells;
    #selectedAnswerId = null;
    #selectedLetterIndex = null;
    #mistakes = 0;
    #hintsUsed = 0;
    #reviewsUsed = 0;
    #fieldRevision = 0;
    #lastReviewedRevision = null;
    #fiftyFiftyAppliedByAnswer;
    #elapsedMs;

    constructor(puzzle, { elapsedMs = 0 } = {}) {
        if (!puzzle || typeof puzzle !== 'object' || Array.isArray(puzzle)) {
            throw new QuotePuzzleModelError('Puzzle definition must be an object.');
        }
        if (typeof puzzle.id !== 'string' || puzzle.id.trim() === '') {
            throw new QuotePuzzleModelError('Puzzle id must be a non-empty string.', 'INVALID_PUZZLE_ID');
        }
        if (!Array.isArray(puzzle.answers) || puzzle.answers.length === 0) {
            throw new QuotePuzzleModelError('Puzzle must contain at least one answer.', 'INVALID_ANSWERS');
        }
        if (!Array.isArray(puzzle.quoteCells) || puzzle.quoteCells.length === 0) {
            throw new QuotePuzzleModelError('Puzzle must contain quote cells.', 'INVALID_QUOTE');
        }
        this.#assertCounter(elapsedMs, 'elapsedMs');
        this.#puzzleId = puzzle.id;
        this.#answers = new Map();
        this.#answerOrder = [];
        this.#codeToLetter = new Map();
        this.#entries = new Map();
        this.#fiftyFiftyAppliedByAnswer = new Map();
        this.#elapsedMs = elapsedMs;

        for (const [answerIndex, source] of puzzle.answers.entries()) {
            if (!source || typeof source !== 'object' || Array.isArray(source)) {
                throw new QuotePuzzleModelError(`Answer at index ${answerIndex} must be an object.`, 'INVALID_ANSWER');
            }
            const { id } = source;
            if (typeof id !== 'string' || id.trim() === '' || this.#answers.has(id)) {
                throw new QuotePuzzleModelError(`Answer id at index ${answerIndex} must be unique and non-empty.`, 'INVALID_ANSWER_ID');
            }
            const answer = normalizeLetterString(source.answer);
            if (!ANSWER_PATTERN.test(answer)) {
                throw new QuotePuzzleModelError(`Answer "${id}" must contain only Russian letters.`, 'INVALID_ANSWER_TEXT');
            }
            if (!Array.isArray(source.symbols) || source.symbols.length !== answer.length) {
                throw new QuotePuzzleModelError(`Answer "${id}" symbols must match its normalized length.`, 'INVALID_SYMBOLS');
            }

            if (source.locks !== undefined && !Array.isArray(source.locks)) {
                throw new QuotePuzzleModelError(`Answer "${id}" locks must be an array.`, 'INVALID_LOCK');
            }
            const locks = new Map();
            for (const lock of source.locks ?? []) {
                if (!lock || !Number.isInteger(lock.letterIndex) || !LOCK_KINDS.has(lock.kind)) {
                    throw new QuotePuzzleModelError(`Answer "${id}" contains an invalid lock.`, 'INVALID_LOCK');
                }
                if (lock.letterIndex < 0 || lock.letterIndex >= answer.length || locks.has(lock.letterIndex)) {
                    throw new QuotePuzzleModelError(`Answer "${id}" contains an out-of-range or duplicate lock.`, 'INVALID_LOCK');
                }
                if ((lock.kind === 'double' || lock.kind === 'doubleQuestion')
                    && (lock.letterIndex === 0 || lock.letterIndex === answer.length - 1)) {
                    throw new QuotePuzzleModelError(`Double lock in answer "${id}" must have neighbors on both sides.`, 'INVALID_LOCK');
                }
                locks.set(lock.letterIndex, lock.kind);
            }

            const cells = [...answer].map((expected, letterIndex) => {
                const symbol = source.symbols[letterIndex];
                if (!Number.isInteger(symbol) || symbol <= 0) {
                    throw new QuotePuzzleModelError(`Answer "${id}" has an invalid symbol at ${letterIndex}.`, 'INVALID_SYMBOL');
                }
                const previousLetter = this.#codeToLetter.get(symbol);
                if (previousLetter !== undefined && previousLetter !== expected) {
                    throw new QuotePuzzleModelError(
                        `Symbol ${symbol} maps to both «${previousLetter}» and «${expected}».`,
                        'CODE_LETTER_CONFLICT',
                    );
                }
                const previousCode = [...this.#codeToLetter.entries()].find(([, letter]) => letter === expected)?.[0];
                if (previousCode !== undefined && previousCode !== symbol) {
                    throw new QuotePuzzleModelError(
                        `Letter «${expected}» maps to both symbol ${previousCode} and ${symbol}.`,
                        'LETTER_CODE_CONFLICT',
                    );
                }
                this.#codeToLetter.set(symbol, expected);
                return {
                    expected,
                    entered: null,
                    revealed: false,
                    locked: locks.has(letterIndex),
                    lockKind: locks.get(letterIndex) ?? null,
                };
            });

            this.#answers.set(id, { id, answer, symbols: [...source.symbols], locks });
            this.#answerOrder.push(id);
            this.#entries.set(id, cells);
            this.#fiftyFiftyAppliedByAnswer.set(id, false);
        }

        this.#quoteCells = puzzle.quoteCells.map((source, index) => {
            if (!source || typeof source !== 'object' || Array.isArray(source)) {
                throw new QuotePuzzleModelError(`Quote cell ${index} must be an object.`, 'INVALID_QUOTE_CELL');
            }
            const hasSymbol = Object.hasOwn(source, 'symbol');
            const hasFixed = Object.hasOwn(source, 'fixed');
            if (hasSymbol === hasFixed) {
                throw new QuotePuzzleModelError(`Quote cell ${index} must contain exactly one of symbol or fixed.`, 'INVALID_QUOTE_CELL');
            }
            if (hasFixed) {
                if (typeof source.fixed !== 'string' || source.fixed.length === 0) {
                    throw new QuotePuzzleModelError(`Quote cell ${index} has an invalid fixed value.`, 'INVALID_QUOTE_CELL');
                }
                return { index, symbol: null, fixedValue: source.fixed, value: source.fixed, fixed: true, revealed: true, hinted: false, locked: false };
            }
            if (!Number.isInteger(source.symbol) || !this.#codeToLetter.has(source.symbol)) {
                throw new QuotePuzzleModelError(`Quote cell ${index} references an unknown symbol.`, 'UNKNOWN_QUOTE_SYMBOL');
            }
            return { index, symbol: source.symbol, fixedValue: null, value: null, fixed: false, revealed: false, hinted: false, locked: true };
        });
        this.#refreshQuoteCells();
    }

    selectAnswer(answerId) {
        const before = this.#capture();
        if (!this.#answers.has(answerId)) {
            return this.#finish(before, [{ code: 'UNKNOWN_ANSWER', message: `Unknown answer: ${String(answerId)}.` }]);
        }
        this.#selectedAnswerId = answerId;
        const cells = this.#entries.get(answerId);
        this.#selectedLetterIndex = this.#findFirstEditable(answerId, 0, true);
        if (this.#selectedLetterIndex === null) {
            this.#selectedLetterIndex = cells.findIndex((cell) => this.#isEditable(cell) && this.#isWrong(cell));
            if (this.#selectedLetterIndex < 0) this.#selectedLetterIndex = null;
        }
        return this.#finish(before);
    }

    selectCell(answerId, letterIndex) {
        const before = this.#capture();
        const cells = this.#entries.get(answerId);
        if (!cells) {
            return this.#finish(before, [{ code: 'UNKNOWN_ANSWER', message: `Unknown answer: ${String(answerId)}.` }]);
        }
        if (!Number.isInteger(letterIndex) || letterIndex < 0 || letterIndex >= cells.length) {
            return this.#finish(before, [{ code: 'CELL_OUT_OF_RANGE', message: 'Letter index is outside the answer.' }]);
        }
        if (!this.#isEditable(cells[letterIndex])) {
            return this.#finish(before, [{
                code: cells[letterIndex].locked ? 'CELL_LOCKED' : 'CELL_REVEALED',
                message: 'Locked or revealed cells cannot be selected for editing.',
                answerId,
                letterIndex,
            }]);
        }
        this.#selectedAnswerId = answerId;
        this.#selectedLetterIndex = letterIndex;
        return this.#finish(before);
    }

    inputLetter(letter) {
        const before = this.#capture();
        const normalized = normalizeLetterString(letter);
        if (!/^[А-Я]$/u.test(normalized)) {
            return this.#finish(before, [{ code: 'INVALID_LETTER', message: 'Input must normalize to one Russian letter.' }]);
        }
        const cell = this.#getSelectedEditableCell();
        if (!cell) {
            return this.#finish(before, [{ code: 'NO_EDITABLE_SELECTION', message: 'Select an editable answer cell first.' }]);
        }
        const { answerId, letterIndex, state } = cell;
        if (state.entered !== normalized) {
            state.entered = normalized;
            this.#fieldRevision += 1;
            if (normalized !== state.expected) this.#mistakes += 1;
        }
        this.#refreshQuoteCells();
        this.#updateUnlocks();
        this.#moveCaretAfterInput(answerId, letterIndex);
        return this.#finish(before);
    }

    backspace() {
        const before = this.#capture();
        const cell = this.#getSelectedEditableCell();
        if (!cell) {
            return this.#finish(before, [{ code: 'NO_EDITABLE_SELECTION', message: 'Select an editable answer cell first.' }]);
        }
        const { answerId, letterIndex, state } = cell;
        if (state.entered !== null) {
            state.entered = null;
            this.#fieldRevision += 1;
            this.#selectedLetterIndex = letterIndex;
        } else {
            const cells = this.#entries.get(answerId);
            let previousIndex = letterIndex - 1;
            while (previousIndex >= 0 && !this.#isEditable(cells[previousIndex])) previousIndex -= 1;
            if (previousIndex < 0) return this.#finish(before);
            if (cells[previousIndex].entered !== null) {
                cells[previousIndex].entered = null;
                this.#fieldRevision += 1;
            }
            this.#selectedLetterIndex = previousIndex;
        }
        this.#refreshQuoteCells();
        this.#updateUnlocks();
        return this.#finish(before);
    }

    revealSelectedCell() {
        const before = this.#capture();
        const answerId = this.#selectedAnswerId;
        if (answerId === null) {
            return this.#finish(before, [{ code: 'NO_EDITABLE_SELECTION', message: 'Select an answer first.' }]);
        }
        const selectedIndex = this.#selectedLetterIndex;
        const selectedCell = selectedIndex === null ? null : this.#entries.get(answerId)[selectedIndex];
        const targetIndex = selectedCell && this.#isEditable(selectedCell) && !this.#isCorrect(selectedCell)
            ? selectedIndex
            : this.#findHintCandidate(answerId);
        if (targetIndex === null) {
            return this.#finish(before, [{ code: 'NO_HINT_CANDIDATE', message: 'This answer has no unrevealed editable letters.' }]);
        }
        return this.#revealCell(before, answerId, targetIndex, this.#entries.get(answerId)[targetIndex]);
    }

    revealCell(answerId, letterIndex) {
        const before = this.#capture();
        const cells = this.#entries.get(answerId);
        if (!cells) {
            return this.#finish(before, [{ code: 'UNKNOWN_ANSWER', message: `Unknown answer: ${String(answerId)}.` }]);
        }
        if (!Number.isInteger(letterIndex) || letterIndex < 0 || letterIndex >= cells.length) {
            return this.#finish(before, [{ code: 'CELL_OUT_OF_RANGE', message: 'Letter index is outside the answer.' }]);
        }
        return this.#revealCell(before, answerId, letterIndex, cells[letterIndex]);
    }

    review() {
        const before = this.#capture();
        if (this.#fieldRevision === this.#lastReviewedRevision) {
            return this.#finish(before, [], { reviewStatus: this.#wrongCells().length ? 'errors' : 'clean', reviewDuplicate: true });
        }
        this.#reviewsUsed += 1;
        this.#lastReviewedRevision = this.#fieldRevision;
        return this.#finish(before, [], { reviewStatus: this.#wrongCells().length ? 'errors' : 'clean', reviewDuplicate: false });
    }

    applyFiftyFifty(answerId) {
        const before = this.#capture();
        if (!this.#answers.has(answerId)) {
            return this.#finish(before, [{ code: 'UNKNOWN_ANSWER', message: `Unknown answer: ${String(answerId)}.` }]);
        }
        if (this.#fiftyFiftyAppliedByAnswer.get(answerId)) {
            return this.#finish(before, [{ code: 'FIFTY_FIFTY_ALREADY_APPLIED', message: '50/50 was already applied to this answer.', answerId }]);
        }
        this.#fiftyFiftyAppliedByAnswer.set(answerId, true);
        const required = new Set(this.#answers.get(answerId).answer);
        const disabledLetters = RUSSIAN_ALPHABET.filter((candidate) => !required.has(candidate));
        return this.#finish(before, [], { disabledLetters });
    }

    serialize() {
        return {
            schemaVersion: SNAPSHOT_VERSION,
            puzzleId: this.#puzzleId,
            entries: Object.fromEntries(this.#answerOrder.map((answerId) => [
                answerId,
                this.#entries.get(answerId).map(({ entered, revealed, locked }) => ({ entered, revealed, locked })),
            ])),
            quoteCells: this.#quoteCells.map(({ revealed, locked }) => ({ revealed, locked })),
            selectedAnswerId: this.#selectedAnswerId,
            selectedLetterIndex: this.#selectedLetterIndex,
            mistakes: this.#mistakes,
            hintsUsed: this.#hintsUsed,
            reviewsUsed: this.#reviewsUsed,
            fieldRevision: this.#fieldRevision,
            lastReviewedRevision: this.#lastReviewedRevision,
            fiftyFiftyAppliedByAnswer: Object.fromEntries(this.#fiftyFiftyAppliedByAnswer),
            completedAnswers: this.#completedAnswerIds(),
            levelComplete: this.#isLevelComplete(),
            elapsedMs: this.#elapsedMs,
        };
    }

    restore(snapshot) {
        const before = this.#capture();
        try {
            this.#restoreSnapshot(snapshot);
        } catch (error) {
            return this.#finish(before, [{
                code: error.code ?? 'INVALID_SNAPSHOT',
                message: error.message || 'Snapshot is invalid.',
            }]);
        }
        return this.#finish(before);
    }

    getState() {
        return {
            puzzleId: this.#puzzleId,
            entries: Object.fromEntries(this.#answerOrder.map((answerId) => [
                answerId,
                this.#entries.get(answerId).map((cell, letterIndex) => this.#publicEntry(answerId, letterIndex, cell)),
            ])),
            quoteCells: this.#quoteCells.map((cell) => this.#publicQuoteCell(cell)),
            selectedAnswerId: this.#selectedAnswerId,
            selectedLetterIndex: this.#selectedLetterIndex,
            mistakes: this.#mistakes,
            hintsUsed: this.#hintsUsed,
            reviewsUsed: this.#reviewsUsed,
            fieldRevision: this.#fieldRevision,
            fiftyFiftyAppliedByAnswer: Object.fromEntries(this.#fiftyFiftyAppliedByAnswer),
            completedAnswers: this.#completedAnswerIds(),
            levelComplete: this.#isLevelComplete(),
            elapsedMs: this.#elapsedMs,
        };
    }

    getFiftyFiftyDisabledLetters(answerId) {
        if (!this.#answers.has(answerId) || !this.#fiftyFiftyAppliedByAnswer.get(answerId)) return [];
        const required = new Set(this.#answers.get(answerId).answer);
        return RUSSIAN_ALPHABET.filter((candidate) => !required.has(candidate));
    }

    #revealCell(before, answerId, letterIndex, state) {
        if (state.locked) {
            return this.#finish(before, [{ code: 'CELL_LOCKED', message: 'A locked cell cannot be revealed.', answerId, letterIndex }]);
        }
        if (state.revealed || state.entered === state.expected) {
            return this.#finish(before, [{ code: 'CELL_ALREADY_CORRECT', message: 'This cell is already correct.', answerId, letterIndex }]);
        }
        state.entered = state.expected;
        state.revealed = true;
        this.#fieldRevision += 1;
        this.#hintsUsed += 1;
        this.#selectedAnswerId = answerId;
        this.#selectedLetterIndex = this.#findFirstEditable(answerId, letterIndex + 1, true);
        this.#refreshQuoteCells();
        this.#updateUnlocks();
        this.#moveCaretAfterInput(answerId, letterIndex);
        return this.#finish(before);
    }

    #restoreSnapshot(snapshot) {
        if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
            throw new QuotePuzzleModelError('Snapshot must be an object.', 'INVALID_SNAPSHOT');
        }
        if (snapshot.schemaVersion !== SNAPSHOT_VERSION || snapshot.puzzleId !== this.#puzzleId) {
            throw new QuotePuzzleModelError('Snapshot version or puzzle id does not match.', 'SNAPSHOT_MISMATCH');
        }
        this.#assertCounter(snapshot.mistakes, 'mistakes');
        this.#assertCounter(snapshot.hintsUsed, 'hintsUsed');
        this.#assertCounter(snapshot.reviewsUsed, 'reviewsUsed');
        this.#assertCounter(snapshot.fieldRevision, 'fieldRevision');
        this.#assertCounter(snapshot.elapsedMs, 'elapsedMs');
        if (snapshot.lastReviewedRevision !== null
            && (!Number.isInteger(snapshot.lastReviewedRevision)
                || snapshot.lastReviewedRevision < 0
                || snapshot.lastReviewedRevision > snapshot.fieldRevision)) {
            throw new QuotePuzzleModelError('lastReviewedRevision must be null or a valid field revision.', 'INVALID_SNAPSHOT');
        }
        if (!snapshot.entries || typeof snapshot.entries !== 'object' || Array.isArray(snapshot.entries)) {
            throw new QuotePuzzleModelError('Snapshot entries are missing.', 'INVALID_SNAPSHOT');
        }
        const answerIds = Object.keys(snapshot.entries);
        if (answerIds.length !== this.#answerOrder.length || this.#answerOrder.some((id) => !Object.hasOwn(snapshot.entries, id))) {
            throw new QuotePuzzleModelError('Snapshot answers do not match the puzzle.', 'INVALID_SNAPSHOT');
        }

        const restored = new Map();
        for (const answerId of this.#answerOrder) {
            const rows = snapshot.entries[answerId];
            if (!Array.isArray(rows) || rows.length !== this.#entries.get(answerId).length) {
                throw new QuotePuzzleModelError(`Snapshot cells do not match answer "${answerId}".`, 'INVALID_SNAPSHOT');
            }
            restored.set(answerId, rows.map((value, letterIndex) => {
                const original = this.#entries.get(answerId)[letterIndex];
                if (!value || typeof value !== 'object' || Array.isArray(value)
                    || typeof value.revealed !== 'boolean' || typeof value.locked !== 'boolean'
                    || !(value.entered === null || (typeof value.entered === 'string' && /^[А-Я]$/u.test(value.entered)))) {
                    throw new QuotePuzzleModelError(`Snapshot cell ${answerId}[${letterIndex}] is invalid.`, 'INVALID_SNAPSHOT');
                }
                if (value.revealed && value.entered !== original.expected) {
                    throw new QuotePuzzleModelError(`Revealed cell ${answerId}[${letterIndex}] must contain its visible letter.`, 'INVALID_SNAPSHOT');
                }
                if (!original.lockKind && value.locked) {
                    throw new QuotePuzzleModelError(`Cell ${answerId}[${letterIndex}] cannot be locked by this puzzle.`, 'INVALID_SNAPSHOT');
                }
                if (value.locked && value.entered !== null) {
                    throw new QuotePuzzleModelError(`Locked cell ${answerId}[${letterIndex}] cannot contain input.`, 'INVALID_SNAPSHOT');
                }
                return { ...original, entered: value.entered, revealed: value.revealed, locked: value.locked };
            }));
        }

        for (const answerId of this.#answerOrder) {
            const cells = restored.get(answerId);
            for (let index = 0; index < cells.length; index += 1) {
                const cell = cells[index];
                if (!cell.locked) continue;
                const left = index > 0 && isCellCorrect(cells[index - 1]);
                const right = index + 1 < cells.length && isCellCorrect(cells[index + 1]);
                const shouldUnlock = cell.lockKind === 'double' || cell.lockKind === 'doubleQuestion'
                    ? left && right
                    : left || right;
                if (shouldUnlock) {
                    throw new QuotePuzzleModelError(`Locked cell ${answerId}[${index}] has satisfied neighbors.`, 'INVALID_SNAPSHOT');
                }
            }
        }

        const fifty = snapshot.fiftyFiftyAppliedByAnswer;
        if (!fifty || typeof fifty !== 'object' || Array.isArray(fifty)
            || Object.keys(fifty).length !== this.#answerOrder.length
            || this.#answerOrder.some((id) => typeof fifty[id] !== 'boolean')) {
            throw new QuotePuzzleModelError('Snapshot 50/50 state does not match the puzzle.', 'INVALID_SNAPSHOT');
        }
        if (snapshot.quoteCells !== undefined) {
            if (!Array.isArray(snapshot.quoteCells) || snapshot.quoteCells.length !== this.#quoteCells.length
                || snapshot.quoteCells.some((cell) => !cell || typeof cell.revealed !== 'boolean' || typeof cell.locked !== 'boolean')) {
                throw new QuotePuzzleModelError('Snapshot quote cells are invalid.', 'INVALID_SNAPSHOT');
            }
        }
        const selectionIsNull = snapshot.selectedAnswerId === null && snapshot.selectedLetterIndex === null;
        const selectionIsValid = typeof snapshot.selectedAnswerId === 'string'
            && this.#entries.has(snapshot.selectedAnswerId)
            && (snapshot.selectedLetterIndex === null
                || (Number.isInteger(snapshot.selectedLetterIndex)
                    && snapshot.selectedLetterIndex >= 0
                    && snapshot.selectedLetterIndex < this.#entries.get(snapshot.selectedAnswerId).length
                    && this.#isEditable(restored.get(snapshot.selectedAnswerId)[snapshot.selectedLetterIndex])));
        if (!selectionIsNull && !selectionIsValid) {
            throw new QuotePuzzleModelError('Snapshot selection is invalid.', 'INVALID_SNAPSHOT');
        }

        const oldEntries = this.#entries;
        const oldQuote = this.#quoteCells;
        this.#entries = restored;
        this.#quoteCells = this.#quoteCells.map((cell) => ({ ...cell }));
        this.#refreshQuoteCells();
        if (snapshot.quoteCells && snapshot.quoteCells.some((cell, index) => (
            cell.revealed !== this.#quoteCells[index].revealed || cell.locked !== this.#quoteCells[index].locked
        ))) {
            this.#entries = oldEntries;
            this.#quoteCells = oldQuote;
            throw new QuotePuzzleModelError('Snapshot quote state conflicts with answer cells.', 'INVALID_SNAPSHOT');
        }
        const actualCompleted = this.#completedAnswerIds();
        if (!Array.isArray(snapshot.completedAnswers)
            || JSON.stringify(snapshot.completedAnswers) !== JSON.stringify(actualCompleted)
            || snapshot.levelComplete !== this.#isLevelComplete()) {
            this.#entries = oldEntries;
            this.#quoteCells = oldQuote;
            throw new QuotePuzzleModelError('Snapshot completion state conflicts with its cells.', 'INVALID_SNAPSHOT');
        }

        this.#selectedAnswerId = snapshot.selectedAnswerId;
        this.#selectedLetterIndex = snapshot.selectedLetterIndex;
        this.#mistakes = snapshot.mistakes;
        this.#hintsUsed = snapshot.hintsUsed;
        this.#reviewsUsed = snapshot.reviewsUsed;
        this.#fieldRevision = snapshot.fieldRevision;
        this.#lastReviewedRevision = snapshot.lastReviewedRevision;
        this.#elapsedMs = snapshot.elapsedMs;
        this.#fiftyFiftyAppliedByAnswer = new Map(this.#answerOrder.map((id) => [id, fifty[id]]));
    }

    #assertCounter(value, label) {
        if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
            throw new QuotePuzzleModelError(`${label} must be a non-negative integer.`, 'INVALID_COUNTER');
        }
    }

    #capture() {
        return {
            entries: new Map(this.#answerOrder.map((id) => [id, this.#entries.get(id).map((cell, index) => this.#publicEntry(id, index, cell))])),
            quoteCells: this.#quoteCells.map((cell) => this.#publicQuoteCell(cell)),
            completedAnswers: new Set(this.#completedAnswerIds()),
        };
    }

    #finish(before, operationErrors = [], extras = {}) {
        const changedCells = [];
        for (const answerId of this.#answerOrder) {
            this.#entries.get(answerId).forEach((cell, letterIndex) => {
                const current = this.#publicEntry(answerId, letterIndex, cell);
                const previous = before.entries.get(answerId)[letterIndex];
                if (JSON.stringify(current) !== JSON.stringify(previous)) changedCells.push(current);
            });
        }
        const changedQuoteCells = this.#quoteCells
            .map((cell) => this.#publicQuoteCell(cell))
            .filter((cell, index) => JSON.stringify(cell) !== JSON.stringify(before.quoteCells[index]));
        const completedAnswers = this.#completedAnswerIds().filter((id) => !before.completedAnswers.has(id));
        return {
            changedCells,
            changedQuoteCells,
            completedAnswers,
            levelComplete: this.#isLevelComplete(),
            errors: [...this.#wrongCells(), ...operationErrors],
            lockedCells: this.#lockedCells(),
            selectedAnswerId: this.#selectedAnswerId,
            selectedLetterIndex: this.#selectedLetterIndex,
            ...extras,
        };
    }

    #publicEntry(answerId, letterIndex, cell) {
        return {
            answerId,
            letterIndex,
            entered: cell.entered,
            revealed: cell.revealed,
            locked: cell.locked,
            correct: this.#isCorrect(cell),
            wrong: this.#isWrong(cell),
            lockKind: cell.lockKind,
        };
    }

    #publicQuoteCell(cell) {
        return {
            index: cell.index,
            symbol: cell.symbol,
            fixedValue: cell.fixedValue,
            value: cell.value,
            fixed: cell.fixed,
            revealed: cell.revealed,
            hinted: cell.hinted === true,
            locked: cell.locked,
        };
    }

    #isCorrect(cell) {
        return cell.revealed || (cell.entered !== null && cell.entered === cell.expected);
    }

    #isWrong(cell) {
        return cell.entered !== null && cell.entered !== cell.expected && !cell.revealed;
    }

    #isEditable(cell) {
        return !cell.locked && !cell.revealed;
    }

    #getSelectedEditableCell() {
        if (this.#selectedAnswerId === null || this.#selectedLetterIndex === null) return null;
        const state = this.#entries.get(this.#selectedAnswerId)?.[this.#selectedLetterIndex];
        if (!state || !this.#isEditable(state)) return null;
        return { answerId: this.#selectedAnswerId, letterIndex: this.#selectedLetterIndex, state };
    }

    #findFirstEditable(answerId, startIndex = 0, emptyOnly = false) {
        const cells = this.#entries.get(answerId);
        for (let index = Math.max(0, startIndex); index < cells.length; index += 1) {
            if (this.#isEditable(cells[index]) && (!emptyOnly || cells[index].entered === null)) return index;
        }
        return null;
    }

    #findHintCandidate(answerId) {
        const cells = this.#entries.get(answerId);
        const index = cells.findIndex((cell) => this.#isEditable(cell) && !this.#isCorrect(cell));
        return index < 0 ? null : index;
    }

    #findCaretTarget(answerId) {
        const empty = this.#findFirstEditable(answerId, 0, true);
        if (empty !== null) return empty;
        const cells = this.#entries.get(answerId);
        const wrong = cells.findIndex((cell) => this.#isEditable(cell) && this.#isWrong(cell));
        return wrong >= 0 ? wrong : this.#findFirstEditable(answerId);
    }

    #moveCaretAfterInput(answerId, letterIndex) {
        const next = this.#findFirstEditable(answerId, letterIndex + 1, true);
        if (next !== null) {
            this.#selectedAnswerId = answerId;
            this.#selectedLetterIndex = next;
            return;
        }
        const start = this.#answerOrder.indexOf(answerId) + 1;
        for (let offset = 0; offset < this.#answerOrder.length; offset += 1) {
            const nextAnswerId = this.#answerOrder[(start + offset) % this.#answerOrder.length];
            if (nextAnswerId === answerId || this.#isAnswerComplete(nextAnswerId)) continue;
            const nextCell = this.#findCaretTarget(nextAnswerId);
            this.#selectedAnswerId = nextAnswerId;
            this.#selectedLetterIndex = nextCell;
            return;
        }
        const wrongIndex = this.#entries.get(answerId).findIndex((cell) => this.#isEditable(cell) && this.#isWrong(cell));
        this.#selectedAnswerId = answerId;
        this.#selectedLetterIndex = wrongIndex >= 0 ? wrongIndex : null;
    }

    #refreshQuoteCells() {
        for (const quoteCell of this.#quoteCells) {
            if (quoteCell.fixed) continue;
            let revealed = false;
            let hinted = false;
            for (const answerId of this.#answerOrder) {
                const answer = this.#answers.get(answerId);
                answer.symbols.forEach((symbol, index) => {
                    if (symbol !== quoteCell.symbol) return;
                    const cell = this.#entries.get(answerId)[index];
                    if (this.#isCorrect(cell)) revealed = true;
                    if (cell.revealed) hinted = true;
                });
            }
            quoteCell.revealed = revealed;
            quoteCell.hinted = hinted;
            quoteCell.locked = !revealed;
            quoteCell.value = revealed ? this.#codeToLetter.get(quoteCell.symbol) : null;
        }
    }

    #updateUnlocks() {
        for (const answerId of this.#answerOrder) {
            const cells = this.#entries.get(answerId);
            for (let index = 0; index < cells.length; index += 1) {
                const cell = cells[index];
                if (!cell.locked) continue;
                const kind = cell.lockKind;
                const leftCorrect = index > 0 && this.#isCorrect(cells[index - 1]);
                const rightCorrect = index + 1 < cells.length && this.#isCorrect(cells[index + 1]);
                const unlock = kind === 'double' || kind === 'doubleQuestion'
                    ? leftCorrect && rightCorrect
                    : leftCorrect || rightCorrect;
                if (unlock) cell.locked = false;
            }
        }
    }

    #wrongCells() {
        const errors = [];
        for (const answerId of this.#answerOrder) {
            this.#entries.get(answerId).forEach((cell, letterIndex) => {
                if (this.#isWrong(cell)) errors.push({
                    code: 'WRONG_LETTER',
                    message: `Incorrect letter at ${answerId}[${letterIndex}].`,
                    answerId,
                    letterIndex,
                });
            });
        }
        return errors;
    }

    #lockedCells() {
        const cells = [];
        for (const answerId of this.#answerOrder) {
            this.#entries.get(answerId).forEach((cell, letterIndex) => {
                if (cell.locked) cells.push({ answerId, letterIndex, kind: cell.lockKind });
            });
        }
        return cells;
    }

    #isAnswerComplete(answerId) {
        return this.#entries.get(answerId).every((cell) => this.#isCorrect(cell));
    }

    #completedAnswerIds() {
        return this.#answerOrder.filter((answerId) => this.#isAnswerComplete(answerId));
    }

    #isLevelComplete() {
        return this.#completedAnswerIds().length === this.#answerOrder.length
            && this.#quoteCells.every((cell) => cell.revealed);
    }

}

function isCellCorrect(cell) {
    return cell.revealed || (cell.entered !== null && cell.entered === cell.expected);
}

function normalizeLetterString(value) {
    return typeof value === 'string'
        ? value.normalize('NFKC').trim().toUpperCase().replaceAll('Ё', 'Е')
        : '';
}

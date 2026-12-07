const ALLOWED_MODES = new Set(['definition', 'synonym', 'antonym', 'compose']);
const ALLOWED_LOCKS = new Set(['single', 'double', 'question', 'doubleQuestion']);
const RUSSIAN_LETTERS = /^[А-Я]+$/u;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)/iu;
const FORBIDDEN_KEY_PATTERN = /(?:debug|solution|plaintext|correctanswer|expectedanswer|script|callback|executable)/iu;

export function normalizeAnswer(value) {
    if (typeof value !== 'string') return '';
    return value.normalize('NFKC').toUpperCase().replaceAll('Ё', 'Е');
}

function issue(path, code, message) {
    return { path, code, message };
}

export class ContentValidationError extends Error {
    constructor(issues) {
        const list = Array.isArray(issues) ? issues : [issues];
        super(list.map((entry) => `${entry.path}: ${entry.message}`).join('; '));
        this.name = 'ContentValidationError';
        this.issues = list;
    }
}

function getPuzzlePrefix() {
    return 'puzzle';
}

/** Build and validate the bidirectional cipher map from answer strings and codes. */
export function buildSymbolMap(puzzle) {
    const errors = [];
    const codeToLetter = Object.create(null);
    const letterToCode = Object.create(null);
    const answers = Array.isArray(puzzle?.answers) ? puzzle.answers : [];

    for (let answerIndex = 0; answerIndex < answers.length; answerIndex += 1) {
        const answer = answers[answerIndex];
        const path = `${getPuzzlePrefix(puzzle)}.answers[${answerIndex}]`;
        const normalized = normalizeAnswer(answer?.answer);
        const symbols = answer?.symbols;

        if (!Array.isArray(symbols) || symbols.length !== normalized.length) continue;

        for (let letterIndex = 0; letterIndex < normalized.length; letterIndex += 1) {
            const letter = normalized[letterIndex];
            const code = symbols[letterIndex];
            if (!Number.isInteger(code) || code <= 0) continue;

            const existingLetter = codeToLetter[code];
            if (existingLetter !== undefined && existingLetter !== letter) {
                errors.push(issue(
                    `${path}.symbols[${letterIndex}]`,
                    'CODE_LETTER_CONFLICT',
                    `Код ${code} уже связан с буквой «${existingLetter}», а не «${letter}».`,
                ));
            } else {
                codeToLetter[code] = letter;
            }

            const existingCode = letterToCode[letter];
            if (existingCode !== undefined && existingCode !== code) {
                errors.push(issue(
                    `${path}.symbols[${letterIndex}]`,
                    'LETTER_CODE_CONFLICT',
                    `Буква «${letter}» уже связана с кодом ${existingCode}, а не ${code}.`,
                ));
            } else {
                letterToCode[letter] = code;
            }
        }
    }

    if (errors.length) throw new ContentValidationError(errors);
    return {
        codeToLetter: { ...codeToLetter },
        letterToCode: { ...letterToCode },
    };
}

function collectUnsafeFields(value, path, errors) {
    if (Array.isArray(value)) {
        value.forEach((item, index) => collectUnsafeFields(item, `${path}[${index}]`, errors));
        return;
    }
    if (!value || typeof value !== 'object') {
        if (typeof value === 'string' && URL_PATTERN.test(value)) {
            errors.push(issue(path, 'EXTERNAL_URL', 'В runtime-контенте не допускаются внешние URL.'));
        }
        return;
    }

    for (const [key, child] of Object.entries(value)) {
        if (FORBIDDEN_KEY_PATTERN.test(key)) {
            errors.push(issue(`${path}.${key}`, 'FORBIDDEN_FIELD', `Поле «${key}» не допускается в runtime-контенте.`));
        }
        collectUnsafeFields(child, `${path}.${key}`, errors);
    }
}

function normalizedMode(value, path, warnings, errors) {
    if (value === 'standard') {
        warnings.push(issue(path, 'MODE_NORMALIZED', 'Режим standard нормализован в definition.'));
        return 'definition';
    }
    if (!ALLOWED_MODES.has(value)) {
        errors.push(issue(path, 'INVALID_MODE', `Неизвестный режим «${String(value)}».`));
        return null;
    }
    return value;
}

function validateQuoteCells(puzzle, prefix, errors) {
    const quoteCells = puzzle.quoteCells;
    if (!Array.isArray(quoteCells) || quoteCells.length === 0) {
        errors.push(issue(`${prefix}.quoteCells`, 'QUOTE_REQUIRED', 'Нужен непустой массив quoteCells.'));
        return { symbols: new Set(), codes: [] };
    }

    const symbols = new Set();
    const codes = [];
    let previousLine = -1;

    quoteCells.forEach((cell, index) => {
        const path = `${prefix}.quoteCells[${index}]`;
        if (!cell || typeof cell !== 'object' || Array.isArray(cell)) {
            errors.push(issue(path, 'INVALID_QUOTE_CELL', 'Ячейка цитаты должна быть объектом.'));
            return;
        }

        const hasSymbol = Object.hasOwn(cell, 'symbol');
        const hasFixed = Object.hasOwn(cell, 'fixed');
        if (hasSymbol === hasFixed) {
            errors.push(issue(path, 'INVALID_QUOTE_CELL', 'Нужно указать ровно одно поле: symbol или fixed.'));
        }
        for (const key of Object.keys(cell)) {
            if (!['symbol', 'fixed', 'line'].includes(key)) {
                errors.push(issue(`${path}.${key}`, 'UNKNOWN_QUOTE_CELL_FIELD', `Неизвестное поле «${key}».`));
            }
        }

        if (hasSymbol) {
            if (!Number.isInteger(cell.symbol) || cell.symbol <= 0) {
                errors.push(issue(`${path}.symbol`, 'INVALID_SYMBOL', 'Код символа должен быть положительным целым числом.'));
            } else {
                symbols.add(cell.symbol);
                codes.push(cell.symbol);
            }
        }
        if (hasFixed && (typeof cell.fixed !== 'string' || cell.fixed.length === 0)) {
            errors.push(issue(`${path}.fixed`, 'INVALID_FIXED_CELL', 'fixed должен быть непустой строкой.'));
        }
        if (Object.hasOwn(cell, 'line')) {
            if (!Number.isInteger(cell.line) || cell.line < 0) {
                errors.push(issue(`${path}.line`, 'INVALID_LINE', 'line должен быть целым неотрицательным индексом.'));
            } else {
                if (cell.line < previousLine) {
                    errors.push(issue(`${path}.line`, 'LINE_ORDER', 'Индексы line не должны убывать.'));
                }
                previousLine = cell.line;
            }
        }
    });

    return { symbols, codes };
}

function validateTutorialSource(puzzle, source, symbolAudit, prefix, errors) {
    if (!source) return;
    if (puzzle.id !== 'tutorial_ru') return;

    let tutorialMap = { codeToLetter: {} };
    try {
        tutorialMap = buildSymbolMap(puzzle);
    } catch (error) {
        if (error instanceof ContentValidationError) errors.push(...error.issues);
        else throw error;
    }
    const actualQuote = puzzle.quoteCells
        .map((cell) => Object.hasOwn(cell ?? {}, 'fixed') ? cell.fixed : tutorialMap.codeToLetter[cell?.symbol] ?? '?')
        .join('');
    const expectedQuote = normalizePhrase(source.quote);
    if (normalizePhrase(actualQuote) !== expectedQuote) {
        errors.push(issue(`${prefix}.quoteCells`, 'TUTORIAL_QUOTE_MISMATCH', 'Цитата tutorial не совпадает с embedded источником после нормализации.'));
    }

    if (puzzle.completionText !== source.completion) {
        errors.push(issue(`${prefix}.completionText`, 'TUTORIAL_COMPLETION_MISMATCH', 'completionText должен точно совпадать с embedded completion.'));
    }
    if (puzzle.fact?.text !== source.completion) {
        errors.push(issue(`${prefix}.fact.text`, 'TUTORIAL_FACT_MISMATCH', 'Текст tutorial fact должен совпадать с embedded completion.'));
    }
    if (puzzle.fact?.source !== 'embedded tutorial') {
        errors.push(issue(`${prefix}.fact.source`, 'TUTORIAL_SOURCE_MISMATCH', 'Для tutorial source должен быть embedded tutorial.'));
    }
    if (puzzle.reward?.coins !== 0) {
        errors.push(issue(`${prefix}.reward.coins`, 'TUTORIAL_REWARD', 'Награда tutorial должна быть равна 0.'));
    }

    const actualQuestions = (puzzle.answers ?? []).map(({ clue, answer }) => ({
        clue: String(clue ?? '').trim(),
        answer: normalizeAnswer(answer),
    }));
    const expectedQuestions = (source.questions ?? []).map(({ clue, answer }) => ({
        clue: String(clue ?? '').trim(),
        answer: normalizeAnswer(answer),
    }));
    if (JSON.stringify(actualQuestions) !== JSON.stringify(expectedQuestions)) {
        errors.push(issue(`${prefix}.answers`, 'TUTORIAL_ANSWERS_MISMATCH', 'Вопросы и ответы tutorial должны совпадать с embedded источником.'));
    }

    if (symbolAudit) {
        try {
            const map = buildSymbolMap(puzzle);
            if (JSON.stringify(sortObject(map.letterToCode)) !== JSON.stringify(sortObject(symbolAudit.letterToCode))) {
                errors.push(issue(`${prefix}.answers`, 'TUTORIAL_SYMBOL_MAP_MISMATCH', 'Symbol map не совпадает с tutorial-symbol-audit.json.'));
            }
            if (JSON.stringify(map.codeToLetter) !== JSON.stringify(symbolAudit.codeToLetter)) {
                errors.push(issue(`${prefix}.answers`, 'TUTORIAL_SYMBOL_MAP_MISMATCH', 'Обратный symbol map не совпадает с tutorial-symbol-audit.json.'));
            }
            const actualCodes = puzzle.quoteCells.filter((cell) => Object.hasOwn(cell, 'symbol')).map((cell) => cell.symbol);
            if (JSON.stringify(actualCodes) !== JSON.stringify(symbolAudit.quoteCodes)) {
                errors.push(issue(`${prefix}.quoteCells`, 'TUTORIAL_QUOTE_CODES_MISMATCH', 'Коды quote не совпадают с tutorial-symbol-audit.json.'));
            }
        } catch (error) {
            if (error instanceof ContentValidationError) errors.push(...error.issues);
            else throw error;
        }
    }
}

function normalizePhrase(value) {
    return typeof value === 'string'
        ? value.normalize('NFKC').toUpperCase().replaceAll('Ё', 'Е').replace(/\s+/gu, ' ').trim()
        : '';
}

function sortObject(object) {
    return Object.fromEntries(Object.entries(object ?? {}).sort(([a], [b]) => a.localeCompare(b)));
}

export function autoSolvePuzzle(puzzle) {
    const errors = [];
    let codeToLetter = {};
    try {
        ({ codeToLetter } = buildSymbolMap(puzzle));
    } catch (error) {
        if (error instanceof ContentValidationError) errors.push(...error.issues);
        else throw error;
    }

    const quote = (puzzle?.quoteCells ?? []).map((cell, index) => {
        if (Object.hasOwn(cell ?? {}, 'fixed')) return cell.fixed;
        const letter = codeToLetter[cell?.symbol];
        if (letter === undefined) {
            errors.push(issue(`puzzle.quoteCells[${index}].symbol`, 'UNKNOWN_QUOTE_SYMBOL', `Код ${String(cell?.symbol)} не найден в ответах.`));
            return '?';
        }
        return letter;
    }).join('');

    return {
        completed: errors.length === 0 && Array.isArray(puzzle?.answers) && puzzle.answers.length > 0,
        quote,
        errors,
    };
}

export function validatePuzzle(puzzle, options = {}) {
    const errors = [];
    const warnings = [];
    const prefix = getPuzzlePrefix(puzzle);

    if (!puzzle || typeof puzzle !== 'object' || Array.isArray(puzzle)) {
        return { ok: false, errors: [issue('puzzle', 'INVALID_PUZZLE', 'Пазл должен быть объектом.')], warnings, stats: emptyStats() };
    }

    collectUnsafeFields(puzzle, prefix, errors);
    if (puzzle.schemaVersion !== 1) errors.push(issue(`${prefix}.schemaVersion`, 'SCHEMA_VERSION', 'schemaVersion должен быть равен 1.'));
    for (const field of ['id', 'topicId', 'topicTitle', 'title']) {
        if (typeof puzzle[field] !== 'string' || puzzle[field].trim() === '') {
            errors.push(issue(`${prefix}.${field}`, 'REQUIRED_FIELD', `Поле ${field} обязательно.`));
        }
    }
    if (!Number.isInteger(puzzle.order) || puzzle.order < 0) errors.push(issue(`${prefix}.order`, 'INVALID_ORDER', 'order должен быть целым неотрицательным числом.'));
    if (puzzle.devOnly && !options.allowDevFixtures) errors.push(issue(`${prefix}.devOnly`, 'DEV_FIXTURE_NOT_ALLOWED', 'Dev-only fixture нельзя включать в production content.'));

    const mode = normalizedMode(puzzle.mode, `${prefix}.mode`, warnings, errors);
    if (!Array.isArray(puzzle.answers) || puzzle.answers.length === 0) {
        errors.push(issue(`${prefix}.answers`, 'ANSWERS_REQUIRED', 'Нужен хотя бы один ответ.'));
    }

    const answerIds = new Set();
    (Array.isArray(puzzle.answers) ? puzzle.answers : []).forEach((answer, answerIndex) => {
        const path = `${prefix}.answers[${answerIndex}]`;
        if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
            errors.push(issue(path, 'INVALID_ANSWER', 'Ответ должен быть объектом.'));
            return;
        }
        if (typeof answer.id !== 'string' || answer.id.trim() === '') {
            errors.push(issue(`${path}.id`, 'REQUIRED_FIELD', 'id ответа обязателен.'));
        } else if (answerIds.has(answer.id)) {
            errors.push(issue(`${path}.id`, 'DUPLICATE_ANSWER_ID', `Дублируется id ответа «${answer.id}».`));
        } else {
            answerIds.add(answer.id);
        }
        if (typeof answer.clue !== 'string' || answer.clue.trim() === '') errors.push(issue(`${path}.clue`, 'REQUIRED_FIELD', 'clue ответа обязателен.'));

        const answerType = normalizedMode(answer.type, `${path}.type`, warnings, errors);
        if (mode && answerType && answerType !== mode) {
            errors.push(issue(`${path}.type`, 'ANSWER_MODE_MISMATCH', 'type ответа должен совпадать с mode пазла.'));
        }
        const normalized = normalizeAnswer(answer.answer);
        if (!normalized) errors.push(issue(`${path}.answer`, 'EMPTY_ANSWER', 'Ответ не может быть пустым.'));
        else if (!RUSSIAN_LETTERS.test(normalized)) errors.push(issue(`${path}.answer`, 'INVALID_ANSWER_CHARACTERS', 'Ответ должен содержать только русские буквы А–Я после нормализации Ё → Е.'));
        if (!Array.isArray(answer.symbols)) {
            errors.push(issue(`${path}.symbols`, 'SYMBOLS_REQUIRED', 'symbols должен быть массивом положительных кодов.'));
        } else {
            if (answer.symbols.length !== normalized.length) errors.push(issue(`${path}.symbols`, 'ANSWER_SYMBOL_LENGTH', 'Количество codes должно совпадать с длиной нормализованного ответа.'));
            answer.symbols.forEach((code, codeIndex) => {
                if (!Number.isInteger(code) || code <= 0) errors.push(issue(`${path}.symbols[${codeIndex}]`, 'INVALID_SYMBOL', 'Код должен быть положительным целым числом.'));
            });
        }
        if (answer.locks !== undefined) validateLocks(answer.locks, normalized.length, path, errors);
        if (mode === 'compose') validateComposeGroups(answer.composeGroups, normalized, path, errors);
        else if (answer.composeGroups !== undefined) errors.push(issue(`${path}.composeGroups`, 'UNEXPECTED_COMPOSE_GROUPS', 'composeGroups допустимы только для compose.'));
    });

    let map = { codeToLetter: {}, letterToCode: {} };
    try {
        map = buildSymbolMap(puzzle);
    } catch (error) {
        if (error instanceof ContentValidationError) errors.push(...error.issues);
        else throw error;
    }

    const quote = validateQuoteCells(puzzle, prefix, errors);
    for (const code of quote.symbols) {
        if (map.codeToLetter[code] === undefined) {
            errors.push(issue(`${prefix}.quoteCells`, 'UNKNOWN_QUOTE_SYMBOL', `Код цитаты ${code} отсутствует в ответах.`));
        }
    }

    const quoteCodes = quote.symbols;
    const unusedAnswerCodes = Object.keys(map.codeToLetter).map(Number).filter((code) => !quoteCodes.has(code));
    if (puzzle.allowUnusedSymbols !== undefined && puzzle.allowUnusedSymbols !== true) {
        errors.push(issue(`${prefix}.allowUnusedSymbols`, 'INVALID_DEV_FLAG', 'allowUnusedSymbols может быть только true и только у dev-only fixture.'));
    }
    if (puzzle.allowUnusedSymbols === true && (!puzzle.devOnly || !options.allowDevFixtures)) {
        errors.push(issue(`${prefix}.allowUnusedSymbols`, 'DEV_FLAG_NOT_ALLOWED', 'allowUnusedSymbols разрешён только при проверке явно dev-only fixture.'));
    }
    if (unusedAnswerCodes.length && puzzle.allowUnusedSymbols !== true) {
        errors.push(issue(`${prefix}.answers`, 'UNUSED_ANSWER_SYMBOL', `Коды ответа не встречаются в цитате: ${unusedAnswerCodes.join(', ')}.`));
    } else if (unusedAnswerCodes.length && puzzle.allowUnusedSymbols === true) {
        warnings.push(issue(`${prefix}.answers`, 'UNUSED_DEV_SYMBOL', `Dev-only fixture содержит неиспользуемые коды: ${unusedAnswerCodes.join(', ')}.`));
    }

    if (!puzzle.fact || typeof puzzle.fact !== 'object') {
        if (!puzzle.devOnly) errors.push(issue(`${prefix}.fact`, 'FACT_REQUIRED', 'Для production puzzle требуется fact.'));
    } else {
        if (!puzzle.devOnly && (typeof puzzle.fact.source !== 'string' || puzzle.fact.source.trim() === '')) {
            errors.push(issue(`${prefix}.fact.source`, 'FACT_SOURCE_REQUIRED', 'Для production fact требуется source.'));
        }
    }
    if (!puzzle.reward || !Number.isInteger(puzzle.reward.coins) || puzzle.reward.coins < 0) {
        errors.push(issue(`${prefix}.reward.coins`, 'INVALID_REWARD', 'reward.coins должен быть целым неотрицательным числом.'));
    }

    if (puzzle.id === 'tutorial_ru') {
        if (puzzle.devOnly === true) errors.push(issue(`${prefix}.devOnly`, 'TUTORIAL_MUST_BE_PRODUCTION', 'tutorial_ru должен оставаться в production content.'));
        validateTutorialSource(puzzle, options.tutorialSource, options.symbolAudit, prefix, errors);
    }

    const autoSolved = autoSolvePuzzle(puzzle);
    if (!autoSolved.completed) errors.push(...autoSolved.errors.map((entry) => ({ ...entry, path: entry.path.replace(/^puzzle/u, prefix) })));

    const uniqueSymbols = new Set(Object.keys(map.codeToLetter));
    const stats = {
        puzzles: 1,
        answers: Array.isArray(puzzle.answers) ? puzzle.answers.length : 0,
        symbols: uniqueSymbols.size,
        byMode: mode ? { [mode]: 1 } : {},
        byTopic: puzzle.topicId ? { [puzzle.topicId]: 1 } : {},
    };
    return { ok: errors.length === 0, errors: dedupeIssues(errors), warnings, stats };
}

function validateLocks(locks, answerLength, path, errors) {
    if (!Array.isArray(locks)) {
        errors.push(issue(`${path}.locks`, 'INVALID_LOCKS', 'locks должен быть массивом.'));
        return;
    }
    const seen = new Set();
    locks.forEach((lock, index) => {
        const lockPath = `${path}.locks[${index}]`;
        if (!lock || typeof lock !== 'object' || Array.isArray(lock)) {
            errors.push(issue(lockPath, 'INVALID_LOCK', 'Lock должен быть объектом.'));
            return;
        }
        const { letterIndex, kind } = lock;
        if (!Number.isInteger(letterIndex) || letterIndex < 0 || letterIndex >= answerLength) {
            errors.push(issue(`${lockPath}.letterIndex`, 'INVALID_LOCK_INDEX', 'letterIndex должен указывать на букву ответа.'));
            return;
        }
        if (seen.has(letterIndex)) errors.push(issue(`${lockPath}.letterIndex`, 'DUPLICATE_LOCK_INDEX', 'На одной букве нельзя задавать два lock.'));
        seen.add(letterIndex);
        if (!ALLOWED_LOCKS.has(kind)) errors.push(issue(`${lockPath}.kind`, 'INVALID_LOCK_KIND', `Неизвестный kind «${String(kind)}».`));
        if ((kind === 'double' || kind === 'doubleQuestion') && (letterIndex === 0 || letterIndex === answerLength - 1)) {
            errors.push(issue(`${lockPath}.letterIndex`, 'DOUBLE_LOCK_EDGE', 'Double lock должен иметь соседние буквы с обеих сторон.'));
        }
        for (const key of Object.keys(lock)) {
            if (!['letterIndex', 'kind'].includes(key)) errors.push(issue(`${lockPath}.${key}`, 'UNKNOWN_LOCK_FIELD', `Неизвестное поле «${key}».`));
        }
    });
}

function validateComposeGroups(groups, normalizedAnswer, path, errors) {
    if (!Array.isArray(groups) || groups.length < 2 || groups.some((group) => typeof group !== 'string' || !normalizeAnswer(group) || !RUSSIAN_LETTERS.test(normalizeAnswer(group)))) {
        errors.push(issue(`${path}.composeGroups`, 'COMPOSE_GROUPS_REQUIRED', 'Для compose требуются минимум две непустые группы русских букв.'));
        return;
    }
    const letters = groups.map(normalizeAnswer).join('');
    const sortLetters = (value) => [...value].sort((a, b) => a.localeCompare(b, 'ru')).join('');
    if (sortLetters(letters) !== sortLetters(normalizedAnswer)) {
        errors.push(issue(`${path}.composeGroups`, 'COMPOSE_MULTISET_MISMATCH', 'Буквы composeGroups должны совпадать с answer как мультимножество.'));
    }
}

function emptyStats() {
    return { puzzles: 0, answers: 0, symbols: 0, byMode: {}, byTopic: {} };
}

function dedupeIssues(errors) {
    const seen = new Set();
    return errors.filter((entry) => {
        const key = `${entry.path}|${entry.code}|${entry.message}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

export function getContentStats(content) {
    const stats = emptyStats();
    for (const puzzle of content?.puzzles ?? []) {
        stats.puzzles += 1;
        stats.answers += Array.isArray(puzzle.answers) ? puzzle.answers.length : 0;
        const symbols = new Set((puzzle.answers ?? []).flatMap((answer) => answer.symbols ?? []));
        stats.symbols += symbols.size;
        const mode = puzzle.mode === 'standard' ? 'definition' : puzzle.mode;
        if (mode) stats.byMode[mode] = (stats.byMode[mode] ?? 0) + 1;
        if (puzzle.topicId) stats.byTopic[puzzle.topicId] = (stats.byTopic[puzzle.topicId] ?? 0) + 1;
    }
    return stats;
}

export function validateContent(content, options = {}) {
    const errors = [];
    const warnings = [];
    if (!content || typeof content !== 'object' || Array.isArray(content)) {
        return { ok: false, errors: [issue('content', 'INVALID_CONTENT', 'Content должен быть объектом.')], warnings, stats: emptyStats(), puzzles: [] };
    }
    if (content.schemaVersion !== 1) errors.push(issue('schemaVersion', 'SCHEMA_VERSION', 'schemaVersion должен быть равен 1.'));
    if (!Array.isArray(content.puzzles) || content.puzzles.length === 0) {
        errors.push(issue('puzzles', 'PUZZLES_REQUIRED', 'Нужен непустой массив puzzles.'));
        return { ok: false, errors, warnings, stats: emptyStats(), puzzles: [] };
    }

    const ids = new Set();
    const results = [];
    content.puzzles.forEach((puzzle, index) => {
        if (puzzle?.id && ids.has(puzzle.id)) errors.push(issue(`puzzles[${index}].id`, 'DUPLICATE_PUZZLE_ID', `Дублируется puzzle id «${puzzle.id}».`));
        if (puzzle?.id) ids.add(puzzle.id);
        if (puzzle?.devOnly && !options.allowDevFixtures) {
            errors.push(issue(`puzzles[${index}].devOnly`, 'DEV_FIXTURE_IN_PRODUCTION', 'Production content не должен содержать dev-only puzzles.'));
        }
        const result = validatePuzzle(puzzle, options);
        results.push(result);
        errors.push(...result.errors.map((entry) => ({ ...entry, path: entry.path.replace(/^puzzle/u, `puzzles[${index}]`) })));
        warnings.push(...result.warnings);
    });

    return {
        ok: errors.length === 0,
        errors: dedupeIssues(errors),
        warnings,
        stats: getContentStats(content),
        puzzles: results,
    };
}

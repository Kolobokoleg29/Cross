// Test-only BP-07 stress content. This module is imported by Vitest only and
// must never be imported from src/ or shipped in a production bundle.
export const LONG_CLUE = 'Очень длинная подсказка для проверки полного текста. '.repeat(6)
    + 'ФИНАЛЬНЫЙ_МАРКЕР_ПОДСКАЗКИ';
export const LONG_MODAL_TEXT = 'Длинный текст модального окна для проверки прокрутки. '.repeat(18)
    + 'ФИНАЛЬНАЯ_СТРОКА_МОДАЛЬНОГО_ОКНА';
export const LONG_HOME_TITLE = 'Очень длинное название пазла для проверки переноса строк без потери текста и наложений даже на узком экране';
export const LONG_MODAL_TITLE = 'Длинный заголовок модального окна '.repeat(4).trim();
export const LONG_FACT_TEXT = 'Длинный текст Факта для проверки маски и полной прокрутки. '.repeat(45)
    + 'ФИНАЛЬНЫЙ_МАРКЕР_ФАКТА';

export const longContentDefinition = {
    id: 'stress-long-content',
    title: LONG_HOME_TITLE,
    mode: 'compose',
    answers: [
        {
            id: 'stress-a1',
            type: 'compose',
            clue: LONG_CLUE,
            composeGroups: ['ДЛИННАЯГРУППА', 'ВТОРАЯГРУППА'],
            answer: 'ДЛИННЫЙОТВЕТ',
            symbols: Array.from({ length: 12 }, (_, index) => index + 1),
            locks: [],
        },
        {
            id: 'stress-a2',
            type: 'definition',
            clue: 'Короткая подсказка',
            answer: 'КОТ',
            symbols: [13, 14, 15],
            locks: [],
        },
    ],
    quoteCells: Array.from({ length: 6 }, (_, line) => [
        { symbol: line * 3 + 1, line },
        { symbol: line * 3 + 2, line },
        { fixed: ' ', line },
        { symbol: line * 3 + 3, line },
    ]).flat(),
};

export function longContentState(selectedLetterIndex = 11) {
    const entries = {};
    for (const answer of longContentDefinition.answers) {
        entries[answer.id] = answer.symbols.map((_, letterIndex) => ({
            entered: null,
            correct: false,
            wrong: false,
            revealed: false,
            locked: false,
            lockKind: null,
            selected: answer.id === 'stress-a1' && letterIndex === selectedLetterIndex,
        }));
    }
    return {
        selectedAnswerId: 'stress-a1',
        selectedLetterIndex,
        completedAnswers: [],
        entries,
        quoteCells: longContentDefinition.quoteCells.map((cell, index) => ({
            index,
            symbol: cell.symbol,
            value: null,
            revealed: false,
            locked: true,
            fixed: Object.hasOwn(cell, 'fixed'),
        })),
    };
}
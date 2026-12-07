import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import tutorialContent from '../src/data/crossword-content.json';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';
import {
    buildAnswerRowsViewModel,
    buildClueViewModel,
    buildQuoteRows,
    CYRILLIC_KEY_ROWS,
    mapPhysicalKey,
} from '../src/game/crosswordUiViewModels.js';

const tutorialDefinition = {
    answers: [
        { id: 'q1', clue: 'Раздел книги', answer: 'ГЛАВА', symbols: [1, 2, 3, 4, 3], locks: [] },
        { id: 'q2', clue: 'Сложная длинная подсказка для проверки раскрытия панели по нажатию', answer: 'ПИЛА', symbols: [5, 6, 2, 3], type: 'compose', composeGroups: ['ПИ', 'ЛА'] },
    ],
    quoteCells: [
        { symbol: 1, line: 0 }, { symbol: 2, line: 0 }, { fixed: ' ', line: 0 },
        { symbol: 3, line: 1 }, { fixed: ',', line: 1 }, { symbol: 4, line: 1 },
    ],
};

const state = {
    selectedAnswerId: 'q1',
    selectedLetterIndex: 1,
    completedAnswers: [],
    entries: {
        q1: [
            { entered: 'Г', correct: true, wrong: false, revealed: false, locked: false, lockKind: null },
            { entered: null, correct: false, wrong: false, revealed: false, locked: true, lockKind: 'question' },
            { entered: 'В', correct: false, wrong: true, revealed: false, locked: false, lockKind: null },
            { entered: null, correct: false, wrong: false, revealed: false, locked: false, lockKind: null },
            { entered: null, correct: false, wrong: false, revealed: false, locked: false, lockKind: null },
        ],
    },
    quoteCells: [
        { index: 0, symbol: 1, value: 'Г', revealed: true, locked: false },
        { index: 1, symbol: 2, value: null, revealed: false, locked: true },
        { index: 2, fixed: true, value: ' ', revealed: true, locked: false },
        { index: 3, symbol: 3, value: null, revealed: false, locked: true },
        { index: 4, fixed: true, value: ',', revealed: true, locked: false },
        { index: 5, symbol: 4, value: null, revealed: false, locked: true },
    ],
};

describe('T-204 safe UI view models', () => {
    it('groups quote cells by explicit line and preserves fixed punctuation without exposing hidden letters', () => {
        const rows = buildQuoteRows(tutorialDefinition, state);
        expect(rows.map(({ line }) => line)).toEqual([0, 1]);
        expect(rows[0].cells.map(({ value, symbol, fixed }) => ({ value, symbol, fixed }))).toEqual([
            { value: 'Г', symbol: 1, fixed: false },
            { value: null, symbol: 2, fixed: false },
            { value: ' ', symbol: null, fixed: true },
        ]);
        expect(rows[1].cells[1]).toMatchObject({ fixed: true, value: ',' });
        expect(JSON.stringify(rows)).not.toContain('ГЛАВА');
    });

    it('wraps quote cells with missing line metadata using deterministic row capacity', () => {
        const rows = buildQuoteRows({ quoteCells: Array.from({ length: 7 }, (_, symbol) => ({ symbol: symbol + 1 })) }, {
            quoteCells: Array.from({ length: 7 }, (_, index) => ({ index, symbol: index + 1, revealed: false, locked: true })),
        }, 3);
        expect(rows.map(({ cells }) => cells.length)).toEqual([3, 3, 1]);
    });

    it('renders entered state, lock indices, caret and status but never expected answers', () => {
        const rows = buildAnswerRowsViewModel(tutorialDefinition, state);
        expect(rows[0].cells[0]).toMatchObject({ entered: 'Г', correct: true, caret: false, symbol: 1 });
        expect(rows[0].cells[1]).toMatchObject({ entered: null, locked: true, symbol: null, caret: true });
        const doubleQuestionState = structuredClone(state);
        doubleQuestionState.entries.q1[1].lockKind = 'doubleQuestion';
        expect(buildAnswerRowsViewModel(tutorialDefinition, doubleQuestionState)[0].cells[1].symbol).toBeNull();
        expect(rows[0].cells[2]).toMatchObject({ entered: 'В', wrong: true, symbol: 3 });
        expect(JSON.stringify(rows)).not.toContain('ГЛАВА');
        expect(rows[1]).toMatchObject({ clue: tutorialDefinition.answers[1].clue, selected: false });
    });

    it('uses question labels and composeGroups, expands long clues, and safely falls back for unknown modes', () => {
        expect(buildClueViewModel(tutorialDefinition.answers[0])).toMatchObject({ label: 'Вопрос:', mode: 'definition' });
        expect(buildClueViewModel({ type: 'synonym', clue: 'Похоже' }).label).toBe('Вопрос:');
        expect(buildClueViewModel({ type: 'antonym', clue: 'Обратное' }).label).toBe('Вопрос:');
        const compose = buildClueViewModel(tutorialDefinition.answers[1], true);
        expect(compose).toMatchObject({ label: 'Загадка:', composeText: 'ПИ  +  ЛА', expanded: true, maxLines: 5 });
        expect(buildClueViewModel({ type: 'mystery', clue: 'Fallback' })).toMatchObject({
            label: 'Вопрос:', mode: 'definition', usedFallback: true, clue: 'Fallback',
        });
    });

    it('flows the embedded tutorial through model-backed views from correction to completion', () => {
        const definition = tutorialContent.puzzles.find(({ id }) => id === 'tutorial_ru');
        const model = new QuotePuzzleModel(definition);
        model.selectAnswer(definition.answers[0].id);
        model.selectCell('q1', 0);
        model.inputLetter('Я');
        expect(buildAnswerRowsViewModel(definition, model.getState())[0].cells[0].wrong).toBe(true);
        expect(buildQuoteRows(definition, model.getState()).flatMap(({ cells }) => cells)
            .filter(({ symbol }) => symbol === 1).every(({ revealed }) => !revealed)).toBe(true);

        model.selectCell('q1', 0);
        model.inputLetter('Г');
        expect(buildAnswerRowsViewModel(definition, model.getState())[0].cells[0]).toMatchObject({ correct: true, wrong: false });
        expect(buildQuoteRows(definition, model.getState()).flatMap(({ cells }) => cells)
            .filter(({ symbol }) => symbol === 1).every(({ value, revealed }) => value === 'Г' && revealed)).toBe(true);

        for (const answer of definition.answers) {
            for (const [letterIndex, letter] of [...answer.answer].entries()) {
                model.selectCell(answer.id, letterIndex);
                model.inputLetter(letter);
            }
        }
        const finalState = model.getState();
        expect(finalState.levelComplete).toBe(true);
        expect(buildAnswerRowsViewModel(definition, finalState).every(({ complete }) => complete)).toBe(true);
        expect(buildQuoteRows(definition, finalState).flatMap(({ cells }) => cells)
            .filter(({ fixed }) => !fixed).every(({ revealed }) => revealed)).toBe(true);
    });

    it('keeps the frozen model pure and keeps T-204 UI away from legacy storage/economy boundaries', async () => {
        const files = [
            '../src/game/QuotePuzzleModel.js',
            '../src/scenes/CrosswordGameScene.js',
            '../src/components/crossword/QuoteView.js',
            '../src/components/crossword/AnswerRowsView.js',
            '../src/components/crossword/CluePanel.js',
            '../src/components/crossword/CyrillicKeyboard.js',
            '../src/game/crosswordUiViewModels.js',
        ];
        const sources = await Promise.all(files.map((file) => readFile(new URL(file, import.meta.url), 'utf8')));
        const modelImports = [...sources[0].matchAll(/^\s*import\s+.*?from\s+['"]([^'"]+)['"]/gmu)];
        expect(modelImports).toHaveLength(0);
        const uiSource = sources.slice(1).join('\n');
        const sceneAllowedPersistenceImports = uiSource
            .replace("import { CrosswordProgressRepository } from '../repositories/CrosswordProgressRepository.js';", '')
            .replace("import { EconomyService } from '../game/EconomyService.js';", '');
        expect(sceneAllowedPersistenceImports).not.toMatch(/from ['"][^'"]*(?:WordWheel|GameScene|MapScene|VictoryModal|(?:Economy|Progress|Daily|Settings|Purchases|Quests|Cloud|Storage)Repository|platform|analytics)[^'"]*['"]/iu);
        expect(uiSource).not.toMatch(/\b(?:localStorage|sessionStorage|fetch|XMLHttpRequest|oncePerPuzzle)\b/u);
        expect(uiSource).not.toContain('answer.answer');
    });

    it('provides all ЙЦУКЕН letters and maps only unmodified, non-repeat physical keys', () => {
        const letters = CYRILLIC_KEY_ROWS.flat();
        expect(new Set(letters).size).toBe(32);
        expect(letters).toContain('Й');
        expect(letters).toContain('Я');
        expect(letters).not.toContain('Ё');
        expect(mapPhysicalKey({ key: 'ф' })).toMatchObject({ type: 'letter', value: 'Ф' });
        expect(mapPhysicalKey({ key: 'ё' })).toMatchObject({ type: 'letter', value: 'Ё' });
        expect(mapPhysicalKey({ key: 'Backspace' })).toMatchObject({ type: 'backspace', preventDefault: true });
        expect(mapPhysicalKey({ key: 'Enter' })).toMatchObject({ type: 'enter', preventDefault: true });
        expect(mapPhysicalKey({ key: 'Escape' })).toMatchObject({ type: 'escape' });
        expect(mapPhysicalKey({ key: 'a' })).toBeNull();
        expect(mapPhysicalKey({ key: 'Ф', repeat: true })).toBeNull();
        expect(mapPhysicalKey({ key: 'Ф', isComposing: true })).toBeNull();
        expect(mapPhysicalKey({ key: 'Ф', ctrlKey: true })).toBeNull();
        expect(mapPhysicalKey({ key: 'Ф', metaKey: true })).toBeNull();
        expect(mapPhysicalKey({ key: 'Ф', altKey: true })).toBeNull();
    });
});

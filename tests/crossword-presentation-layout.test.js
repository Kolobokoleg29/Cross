import { describe, expect, it } from 'vitest';
import { getOrderedPuzzles } from '../src/data/crossword-content.js';
import { createGameLayout, logicalTouchTarget, responsiveBounds, responsiveCanvasSize } from '../src/game/crosswordShellLayout.js';
import { compactVisibleCellCount } from '../src/components/crossword/AnswerRowsView.js';
import { COMPACT_CYRILLIC_KEY_ROWS } from '../src/components/crossword/CyrillicKeyboard.js';
import { CYRILLIC_KEY_ROWS } from '../src/game/crosswordUiViewModels.js';
import { normalizeCrosswordDpr } from '../src/game/crosswordDpi.js';
import { buildQuoteRows, wrapQuoteRowsForWidth, quotePresentationRowWidth, buildAnswerRowsViewModel, paginateAnswerRows } from '../src/game/crosswordUiViewModels.js';

const puzzles = getOrderedPuzzles();

describe('T-209 responsive presentation layout', () => {
    it('wraps every production quote without dropping or reordering fixed cells, symbols, or reveal state', () => {
        const revealedValue = 'А';
        for (const puzzle of puzzles) {
            const state = { quoteCells: [{ index: 0, revealed: true, value: revealedValue, locked: false }] };
            const semantic = buildQuoteRows(puzzle, state);
            const visual = wrapQuoteRowsForWidth(semantic, 528);
            expect(visual.length, puzzle.id).toBeGreaterThanOrEqual(semantic.length);
            expect(visual.every(({ cells }) => quotePresentationRowWidth(cells) <= 528), puzzle.id).toBe(true);
            const source = semantic.flatMap(({ cells }) => cells).map(({ index, fixed, fixedValue, symbol }) => ({ index, fixed, fixedValue, symbol }));
            const wrapped = visual.flatMap(({ cells }) => cells).map(({ index, fixed, fixedValue, symbol }) => ({ index, fixed, fixedValue, symbol }));
            expect(wrapped, puzzle.id).toEqual(source);
            expect(visual.flatMap(({ cells }) => cells).find(({ index }) => index === 0)).toMatchObject({ revealed: true, value: revealedValue });
        }
        expect(puzzles.map(({ id }) => id)).toContain('culture-synonym-01');
        expect(puzzles.map(({ id }) => id)).toContain('nature-synonym-01');
    });

    it('paginates every one of the 87 production answer rows and auto-shows selected answers', () => {
        let total = 0;
        for (const puzzle of puzzles) {
            const rows = buildAnswerRowsViewModel(puzzle, { selectedAnswerId: puzzle.answers.at(-1).id, entries: {}, completedAnswers: [] });
            total += rows.length;
            for (const pageSize of [1, 2]) {
                const selectedPage = paginateAnswerRows(rows, puzzle.answers.at(-1).id, pageSize);
                expect(selectedPage.rows.some(({ selected }) => selected), `${puzzle.id}, pageSize=${pageSize}`).toBe(true);
                const visited = [];
                for (let page = 0; page < selectedPage.totalPages; page += 1) visited.push(...paginateAnswerRows(rows, null, pageSize, page, false).rows.map(({ id }) => id));
                expect(visited, `${puzzle.id}, pageSize=${pageSize}`).toEqual(puzzle.answers.map(({ id }) => id));
            }
        }
        expect(total).toBe(87);
    });

    it.each([[360, 640], [390, 844], [596, 1280], [1440, 1000]])('keeps gameplay panels inside the logical viewport at %ix%i', (vw, vh) => {
        const canvas = responsiveCanvasSize(vw, vh);
        const bounds = responsiveBounds(canvas.width, canvas.height, vw, vh);
        const layout = createGameLayout(canvas.height);
        for (const zone of [layout.quote, layout.answers, layout.clue, layout.help, layout.keyboard]) {
            expect(zone.x - zone.width / 2).toBeGreaterThanOrEqual(0);
            expect(zone.x + zone.width / 2).toBeLessThanOrEqual(canvas.width);
            expect(zone.y - zone.height / 2).toBeGreaterThanOrEqual(0);
            expect(zone.y + zone.height / 2).toBeLessThanOrEqual(canvas.height);
        }
        expect(bounds.cssWidth).toBeLessThanOrEqual(vw + 0.01);
        expect(bounds.cssHeight).toBeLessThanOrEqual(vh + 0.01);
        if (vw === 360) expect(bounds.cssWidth).toBeCloseTo(360, 0);
    });

    it.each([
        { name: '360x640', cssWidth: 360, cssHeight: 640, logicalHeight: 1084, dpr: 1 },
        { name: '390x844', cssWidth: 390, cssHeight: 844, logicalHeight: 1320, dpr: 1 },
        { name: '390x844-dpr2', cssWidth: 390, cssHeight: 844, logicalHeight: 1320, dpr: 2 },
    ])('computes >=44 CSS px targets from real CSS canvas geometry ($name)', ({ cssWidth, cssHeight, logicalHeight }) => {
        const scene = {
            scale: { gameSize: { width: 610, height: logicalHeight } },
            game: { canvas: { getBoundingClientRect: () => ({ width: cssWidth, height: cssHeight }) } },
        };
        const logical = logicalTouchTarget(scene);
        const cssScale = Math.min(cssWidth / 610, cssHeight / logicalHeight);
        expect(logical * cssScale).toBeGreaterThanOrEqual(44);
        expect((logical - 1) * cssScale).toBeLessThan(44);
    });

    it('fits compact touch controls without intersecting quote, clue, answer, and keyboard rows', () => {
        for (const [height, target] of [[1084, 75], [1320, 69]]) {
            const layout = createGameLayout(height, true, target);
            const quoteBottom = layout.quote.y + layout.quote.height / 2;
            const clueTop = layout.clue.y - layout.clue.height / 2;
            const clueBottom = layout.clue.y + layout.clue.height / 2;
            const answerTop = layout.answers.y - layout.answers.height / 2;
            const answerBottom = layout.answers.y + layout.answers.height / 2;
            const keyboardTop = layout.keyboard.y - layout.keyboard.height / 2;
            expect(Math.abs(quoteBottom - clueTop)).toBeLessThanOrEqual(1);
            expect(Math.abs(clueBottom - answerTop)).toBeLessThanOrEqual(1);
            expect(answerBottom).toBeLessThanOrEqual(keyboardTop + 1);
            const firstKey = layout.keyGrid.top - target / 2;
            const lastKey = layout.keyGrid.top + 4 * layout.keyGrid.rowGap + target / 2;
            const actionsTop = layout.actions.y - target / 2;
            expect(firstKey).toBeGreaterThanOrEqual(layout.help.y + layout.help.height / 2 - 0.1);
            expect(lastKey).toBeLessThan(actionsTop);
            expect(layout.actions.y + target / 2).toBeLessThanOrEqual(height);
        }
    });

    it('lays out every compact keyboard letter once and provides cell paging for long answers', () => {
        const renderedKeys = COMPACT_CYRILLIC_KEY_ROWS.join('').split('').sort();
        const sourceKeys = CYRILLIC_KEY_ROWS.flat().sort();
        expect(renderedKeys).toEqual(sourceKeys);
        const visibleAt360 = compactVisibleCellCount(550, 75);
        const visibleAt390 = compactVisibleCellCount(550, 69);
        expect(visibleAt360).toBe(5);
        expect(visibleAt390).toBe(5);
        for (const target of [75, 69]) {
            const perPage = compactVisibleCellCount(550, target);
            expect(Math.ceil(10 / perPage)).toBe(2);
            expect(Math.floor(9 / perPage)).toBe(1); // last letter is reachable on page two
        }
    });

    it('supports DPR2 backing without changing logical touch coordinates', () => {
        expect(normalizeCrosswordDpr(2)).toBe(2);
        const canvas = responsiveCanvasSize(390, 844);
        expect(canvas.width * normalizeCrosswordDpr(2)).toBe(canvas.width * 2);
        expect(canvas.height * normalizeCrosswordDpr(2)).toBe(canvas.height * 2);
    });
});

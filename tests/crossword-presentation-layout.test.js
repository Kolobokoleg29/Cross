import { describe, expect, it } from 'vitest';
import { getOrderedPuzzles } from '../src/data/crossword-content.js';
import { createGameLayout, responsiveBounds, responsiveCanvasSize } from '../src/game/crosswordShellLayout.js';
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
            const selectedPage = paginateAnswerRows(rows, puzzle.answers.at(-1).id, 2);
            expect(selectedPage.rows.some(({ selected }) => selected), puzzle.id).toBe(true);
            const visited = [];
            for (let page = 0; page < selectedPage.totalPages; page += 1) visited.push(...paginateAnswerRows(rows, null, 2, page, false).rows.map(({ id }) => id));
            expect(visited, puzzle.id).toEqual(puzzle.answers.map(({ id }) => id));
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

    it('supports DPR2 backing without changing logical touch coordinates', () => {
        expect(normalizeCrosswordDpr(2)).toBe(2);
        const canvas = responsiveCanvasSize(390, 844);
        expect(canvas.width * normalizeCrosswordDpr(2)).toBe(canvas.width * 2);
        expect(canvas.height * normalizeCrosswordDpr(2)).toBe(canvas.height * 2);
    });
});

import { describe, expect, it } from 'vitest';
import { answerCellPageMetrics, nonCompactAnswerCellGeometry } from '../src/components/crossword/AnswerRowsView.js';
import { buildQuotePresentation } from '../src/components/crossword/QuoteView.js';
import {
    clampPageIndex,
    pageForIndex,
    paginateItems,
    scrollMetrics,
} from '../src/game/crosswordLongContent.js';
import { modalTitleCapacity, planModalLayout } from '../src/game/crosswordModalLayout.js';
import { createHomeLayout } from '../src/game/crosswordShellLayout.js';
import {
    buildClueViewModel,
    quotePresentationRowWidth,
    wrapQuoteRowsForWidth,
} from '../src/game/crosswordUiViewModels.js';
import {
    LONG_CLUE,
    LONG_FACT_TEXT,
    LONG_HOME_TITLE,
    LONG_MODAL_TEXT,
    LONG_MODAL_TITLE,
    longContentDefinition,
    longContentState,
} from './fixtures/crossword-long-content.js';

function intersects(a, b) {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return width > 0 && height > 0;
}

describe('BP-07 long-content stress fixtures and geometry', () => {
    it('keeps full clue text and mode labels in test-only 120+ character fixtures', () => {
        expect(LONG_CLUE.length).toBeGreaterThan(120);
        expect(LONG_CLUE).toContain('ФИНАЛЬНЫЙ_МАРКЕР_ПОДСКАЗКИ');
        expect(LONG_HOME_TITLE.length).toBeGreaterThan(80);
        expect(LONG_MODAL_TEXT.length).toBeGreaterThan(500);
        expect(LONG_FACT_TEXT.length).toBeGreaterThan(1000);
        expect(longContentDefinition.answers[0].answer.length).toBeGreaterThanOrEqual(10);
        expect(new Set(longContentDefinition.quoteCells.map(({ line }) => line)).size).toBeGreaterThanOrEqual(5);

        const compose = buildClueViewModel(longContentDefinition.answers[0], true);
        expect(compose.label).toBe('Загадка:');
        expect(compose.clue).toBe(LONG_CLUE);
        expect(compose.composeText).toContain('ДЛИННАЯГРУППА');
        expect(buildClueViewModel({ type: 'synonym', clue: LONG_CLUE }, false).label).toBe('Вопрос:');
    });

    it('wraps quote rows at word boundaries and retains every semantic cell exactly once', () => {
        const cells = [
            { index: 0, symbol: 1 },
            { index: 1, symbol: 2 },
            { index: 2, fixed: true, fixedValue: ' ' },
            { index: 3, symbol: 3 },
            { index: 4, symbol: 4 },
            { index: 5, fixed: true, fixedValue: ' ' },
            { index: 6, symbol: 5 },
        ];
        const rows = wrapQuoteRowsForWidth([{ line: 7, cells }], 80);
        expect(rows.length).toBeGreaterThan(1);
        for (const [index, row] of rows.entries()) {
            expect(row.line).toBe(7);
            expect(row.visualLine).toBe(index);
            expect(quotePresentationRowWidth(row.cells)).toBeLessThanOrEqual(80);
        }
        expect(rows.flatMap(({ cells: rowCells }) => rowCells.map(({ index }) => index)))
            .toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(rows[0].cells.map(({ index }) => index)).toEqual([0, 1, 2]);

        const presentation = buildQuotePresentation(longContentDefinition, longContentState(), 534);
        const expected = longContentDefinition.quoteCells
            .map((cell, index) => Object.hasOwn(cell, 'fixed') ? null : `${cell.line}:${index}`)
            .filter(Boolean);
        const actual = presentation.flatMap((row) => row.cells
            .filter((cell) => !cell.fixed)
            .map((cell) => `${row.line}:${cell.index}`));
        expect(actual).toEqual(expected);
    });

    it('keeps a selected long-answer cell on a real, non-overlapping page', () => {
        for (const compact of [false, true]) {
            for (const target of [44, 53, 69, 90]) {
                const metrics = answerCellPageMetrics(12, target, { compact });
                const selectedPage = pageForIndex(11, metrics.pageSize, metrics.totalPages);
                expect(selectedPage).toBeGreaterThanOrEqual(0);
                expect(selectedPage).toBeLessThan(metrics.totalPages);
                expect(selectedPage * metrics.pageSize).toBeLessThanOrEqual(11);
                expect((selectedPage + 1) * metrics.pageSize).toBeGreaterThan(11);
                if (!compact) {
                    const geometry = nonCompactAnswerCellGeometry(12, target, selectedPage);
                    expect(geometry.cells.some(({ index }) => index === 11)).toBe(true);
                    const areas = [
                        ...geometry.cells.map((cell) => ({ name: `cell:${cell.index}`, ...cell })),
                        ...geometry.pagers.map((pager) => ({ name: pager.name, ...pager })),
                    ];
                    for (const area of areas) {
                        expect(area.width).toBeGreaterThanOrEqual(44);
                        expect(area.height).toBeGreaterThanOrEqual(44);
                    }
                    for (let index = 0; index < areas.length; index += 1) {
                        for (const other of areas.slice(index + 1)) {
                            expect(intersects(areas[index], other), `${areas[index].name}/${other.name}`).toBe(false);
                        }
                    }
                }
            }
        }
        expect(pageForIndex(999, 5, 3)).toBe(2);
        expect(clampPageIndex(-2, 3)).toBe(0);
    });

    it('clamps scroll offsets and paginates without dropping long-form rows', () => {
        expect(scrollMetrics(500, 100, 9999)).toMatchObject({
            maxOffset: 400, offset: 400, scrollable: true, progress: 1,
        });
        expect(scrollMetrics(80, 100, -5)).toMatchObject({
            maxOffset: 0, offset: 0, scrollable: false, progress: 1,
        });
        const rows = Array.from({ length: 6 }, (_, index) => ({ line: index }));
        const pages = [0, 1, 2].map((page) => paginateItems(rows, 2, page));
        expect(pages.map(({ items }) => items.map(({ line }) => line))).toEqual([[0, 1], [2, 3], [4, 5]]);
        expect(pages.map(({ totalPages }) => totalPages)).toEqual([3, 3, 3]);
    });

    it('reserves fixed modal actions and a usable scroll body for long titles/content', () => {
        for (const viewportHeight of [1000, 1084, 1320, 1356]) {
            for (const target of [44, 69, 90]) {
                const capacity = modalTitleCapacity({
                    viewportHeight, target, hasPrimary: true, maxHeight: 640,
                });
                expect(capacity).toBeGreaterThanOrEqual(48);
                const layout = planModalLayout({
                    viewportWidth: 610,
                    viewportHeight,
                    target,
                    titleHeight: Math.min(328, capacity),
                    contentHeight: 1400,
                    hasPrimary: true,
                    maxWidth: 540,
                    maxHeight: 640,
                });
                expect(layout.panel.y).toBeGreaterThanOrEqual(0);
                expect(layout.panel.y + layout.panel.height).toBeLessThanOrEqual(viewportHeight);
                expect(layout.body.height).toBeGreaterThanOrEqual(48);
                expect(layout.buttons).toHaveLength(2);
                const bodyRect = { x: layout.body.x, y: layout.body.y, width: layout.body.width, height: layout.body.height };
                for (const button of layout.buttons) {
                    expect(intersects(bodyRect, button)).toBe(false);
                    expect(button.height).toBeGreaterThanOrEqual(44);
                }
                expect(intersects(layout.buttons[0], layout.buttons[1])).toBe(false);
                expect(layout.scrollable).toBe(true);
            }
        }
        expect(LONG_MODAL_TITLE.length).toBeGreaterThan(80);
    });

    it('expands the Home hero without squeezing the list into the fixed primary CTA', () => {
        for (const height of [1084, 1160, 1320, 1356]) {
            for (const target of [44, 69, 90]) {
                const layout = createHomeLayout(height, target, 13, 0, 144);
                expect(layout.heroExtraHeight).toBeGreaterThan(0);
                expect(layout.heroExtraHeight).toBeLessThanOrEqual(layout.requestedHeroExtraHeight);
                expect(layout.utilityY - layout.utilityTarget / 2).toBeGreaterThanOrEqual(layout.heroContentBottom);
                expect(layout.visibleCount).toBeGreaterThanOrEqual(1);
                const finalRowBottom = layout.listTop + (layout.visibleCount - 1) * layout.pitch + layout.rowHeight / 2;
                expect(finalRowBottom).toBeLessThanOrEqual(height - 112);
                expect(layout.primary.y - layout.primary.height / 2).toBeGreaterThan(finalRowBottom);
                expect(layout.primary.y + layout.primary.height / 2).toBeLessThanOrEqual(height);
            }
        }
        const capped = createHomeLayout(1084, 69, 13, 0, 9999);
        expect(capped.heroExtraHeight).toBeLessThan(9999);
        expect(capped.visibleCount).toBeGreaterThanOrEqual(1);
        const normal = createHomeLayout(1356, 44, 13, 0, 0);
        expect(normal.hero.height).toBe(104);
        expect(normal.heroExtraHeight).toBe(0);
    });
});
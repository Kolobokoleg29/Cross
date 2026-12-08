#!/usr/bin/env node
// Evidence-only derivation of current UI metrics from source constants.
// Baseline: 7282f33. Does not import Phaser or change runtime code.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildQuoteRows, wrapQuoteRowsForWidth } from '../../../src/game/crosswordUiViewModels.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const pack = JSON.parse(readFileSync(join(root, 'src/data/crossword-content.json'), 'utf8'));

const quoteRows = {};
let maxVisualRows = 0;
for (const puzzle of pack.puzzles) {
    const semantic = buildQuoteRows(puzzle, {}, 12);
    const visual = wrapQuoteRowsForWidth(semantic, 534);
    quoteRows[puzzle.id] = { semantic: semantic.length, visual: visual.length };
    maxVisualRows = Math.max(maxVisualRows, visual.length);
}

const profiles = [
    { name: '360x640', viewport: [360, 640], logicalHeight: 1084, compact: true },
    { name: '390x844', viewport: [390, 844], logicalHeight: 1320, compact: true },
    { name: '430x932', viewport: [430, 932], logicalHeight: 1322, compact: false },
    { name: '596x1280', viewport: [596, 1280], logicalHeight: 1310, compact: false },
    { name: '1440x1000', viewport: [1440, 1000], logicalHeight: 1084, compact: false },
];

const result = {
    schemaVersion: 2,
    baseline: '7282f33',
    method: 'Derived from source constants and all 13 puzzles; not a screenshot assertion. CSS scale assumes aspect-fit canvas and centered letterboxing. Quote visual rows include wrapQuoteRowsForWidth at maxWidth 534. Touch zones reflect Math.max helpers in rendering code, not merely requested dimensions.',
    sources: [
        'src/game/crosswordShellLayout.js',
        'src/game/crosswordUiViewModels.js',
        'src/components/crossword/QuoteView.js',
        'src/components/crossword/AnswerRowsView.js',
        'src/components/crossword/CluePanel.js',
        'src/scenes/CrosswordFactScene.js',
        'src/scenes/CrosswordGameScene.js',
        'src/scenes/CrosswordHomeScene.js',
        'src/scenes/crosswordShellHelpers.js',
    ],
    maxVisualQuoteRows: maxVisualRows,
    quoteRows,
    profiles: profiles.map((profile) => {
        const [viewportWidth, viewportHeight] = profile.viewport;
        const h = profile.logicalHeight;
        const cssScale = Math.min(viewportWidth / 610, viewportHeight / h);
        const touchTargetLogical = profile.compact
            ? Math.ceil(44 * h / viewportHeight)
            : Math.ceil(44 / cssScale);
        const compactScale = h / 1084;
        const quoteZoneHeight = profile.compact ? Math.round(180 * compactScale) : Math.round(h * 0.22);
        const available = Math.max(1, quoteZoneHeight - 31 - 18);
        const pitch = Math.min(39, available / Math.max(1, maxVisualRows));
        const cellHeight = profile.compact
            ? Math.max(12, Math.min(35, pitch - 3))
            : Math.max(22, Math.min(35, pitch - 3));
        const quoteCompactFont = cellHeight < 20;
        const symbolLogical = quoteCompactFont ? Math.max(7, Math.round(cellHeight * 0.58)) : 11;
        const revealedLogical = quoteCompactFont ? Math.max(8, Math.round(cellHeight * 0.72)) : 18;
        const clueHeight = profile.compact ? Math.round(64 * compactScale) : Math.round(h * 0.09);
        const clueFontLogical = profile.compact ? 15 : 20;
        const answerZone = { x: 305, width: 570, height: profile.compact ? Math.round(186 * compactScale) : Math.round(h * 0.205) };
        const nonCompactRowHeight = Math.min(82, Math.max(68, (answerZone.height - 78) / 2));
        const nonCompactCellHeight = Math.max(31, nonCompactRowHeight - 9);
        const answerVariants = [25, 28, 33].map((sourceWidth) => {
            const zoneWidth = Math.max(31, sourceWidth);
            const centerPitch = sourceWidth + 3;
            const overlap = Math.max(0, zoneWidth - centerPitch);
            return {
                sourceWidth,
                zoneLogicalWidth: zoneWidth,
                zoneCssWidth: zoneWidth * cssScale,
                zoneLogicalHeight: Math.max(44, nonCompactCellHeight),
                zoneCssHeight: Math.max(44, nonCompactCellHeight) * cssScale,
                adjacentZoneOverlapLogical: overlap,
                adjacentZoneOverlapCss: overlap * cssScale,
            };
        });
        return {
            name: profile.name,
            viewport: profile.viewport,
            logical: { width: 610, height: h },
            cssScale,
            canvasCss: { width: 610 * cssScale, height: h * cssScale },
            compact: profile.compact,
            touchTargetLogical,
            touchTargetCss: touchTargetLogical * cssScale,
            quote: {
                rowsEvaluated: maxVisualRows,
                zoneHeightLogical: quoteZoneHeight,
                availableLogical: available,
                pitchLogical: pitch,
                cellHeightLogical: cellHeight,
                cellHeightCss: cellHeight * cssScale,
                symbolFontLogical: symbolLogical,
                symbolFontCss: symbolLogical * cssScale,
                revealedFontLogical: revealedLogical,
                revealedFontCss: revealedLogical * cssScale,
                punctuationFontCss: 19 * cssScale,
                headerFontCss: 13 * cssScale,
            },
            clue: {
                zoneHeightLogical: clueHeight,
                zoneCssHeight: clueHeight * cssScale,
                fontLogical: clueFontLogical,
                fontCss: clueFontLogical * cssScale,
                toggleZoneCssHeight: clueHeight * cssScale,
                expandAffordanceFontCss: 11 * cssScale,
                compactExpandedMaxLines: 3,
                nonCompactExpandedMaxLines: 5,
                clueTopOffsetLogical: profile.compact ? 23 : 37,
                colonRendered: false,
            },
            answers: {
                zoneHeightLogical: answerZone.height,
                symbolFontCss: 8 * cssScale,
                enteredLetterFontCss: 21 * cssScale,
                rowClueFontCss: 17 * cssScale,
                compactZoneCssWidth: profile.compact ? touchTargetLogical * cssScale : null,
                compactZoneCssHeight: profile.compact ? touchTargetLogical * cssScale : null,
                nonCompactRowHeightLogical: profile.compact ? null : nonCompactRowHeight,
                nonCompactCellHeightLogical: profile.compact ? null : nonCompactCellHeight,
                nonCompactVariants: profile.compact ? [] : answerVariants,
            },
            help: {
                labelFontCss: 14 * cssScale,
                zoneLogicalHeight: touchTargetLogical,
                zoneCssHeight: touchTargetLogical * cssScale,
            },
            fact: {
                requestedCtaLogicalHeight: 56,
                ctaZoneLogicalHeight: Math.max(56, touchTargetLogical),
                ctaZoneCssHeight: Math.max(56, touchTargetLogical) * cssScale,
                ctaLabelFontCss: 29 * cssScale,
                bodyFontCss: 20 * cssScale,
                scrollHintFontCss: 10 * cssScale,
            },
            home: {
                heroTitleFontCss: 27 * cssScale,
                selectedTitleFontCss: 20 * cssScale,
                secondaryFontCss: 14 * cssScale,
                listTitleFontCss: 21 * cssScale,
                listDetailFontCss: 14 * cssScale,
                utilityLabelFontCss: 12 * cssScale,
                primaryLabelFontCss: 29 * cssScale,
                footerFontCss: 10 * cssScale,
                listRowCssHeight: Math.max(h < 1160 ? 76 : 68, touchTargetLogical) * cssScale,
            },
        };
    }),
};

writeFileSync(join(here, 'current/layout-derived-metrics.json'), `${JSON.stringify(result, null, 2)}\n`);
console.log(`Wrote metrics for ${result.profiles.length} profiles; max visual quote rows=${maxVisualRows}.`);
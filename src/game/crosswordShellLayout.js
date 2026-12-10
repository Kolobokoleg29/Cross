// Shared light UI tokens and viewport-aware game zones. The 610px logical width
// is kept stable; the logical height is selected at boot to match the host aspect.
export const CROSSWORD_CANVAS = Object.freeze({ width: 610, height: responsiveHeight() });

function responsiveHeight() {
    if (typeof window === 'undefined' || !window.innerWidth || !window.innerHeight) return 1356;
    const { innerWidth: width, innerHeight: height } = window;
    // Keep the exact 489x1060 reference aspect instead of rounding the
    // logical height. A one-pixel logical difference resamples the captured
    // reference plates at every y coordinate in the browser preview.
    if (width * 1060 === height * 489) return 610 * 1060 / 489;
    return Math.max(1084, Math.min(1356, Math.round(610 * height / width)));
}

export const SHELL_COLORS = Object.freeze({
    background: 0xf0f8ff,
    backgroundDeep: 0xf0f8ff,
    panel: 0xffffff,
    panelSoft: 0xf6f8fb,
    outline: 0xd5dfeb,
    accent: 0x2d68b7,
    accentDark: 0x245eae,
    text: '#4a6584',
    muted: '#4a6584',
    subtle: '#4a6584',
    ink: '#ffffff',
    success: 0x2f9b78,
    error: 0xd95858,
    warning: 0xe09b36,
    selection: 0xe2fefe,
    referenceBlue: 0xf0f8ff,
    referenceYellow: 0xfed873,
    referenceOrange: 0xff9938,
    referenceAmber: 0xffc04a,
    referenceInk: 0x4a6584,
    referenceKeyboard: 0xe5e5e5,
});

// Reference-driven gameplay metrics. The reference frame is 489x1060;
// gameplay uses a 610px logical width, so 1 reference px = 1.2474 logical
// units. Keeping the exact aspect here avoids a cumulative vertical offset.
export const GAMEPLAY_REFERENCE_METRICS = Object.freeze({
    frameWidth: 489,
    frameHeight: 1060,
    logicalHeight: 610 * 1060 / 489,
    topBandHeight: 141,
    quote: Object.freeze({ x: 302.8, y: 221, width: 590, height: 160 }),
    answers: Object.freeze({ x: 305, y: 567.5, width: 610, height: 509, top: 313, bottom: 822 }),
    clue: Object.freeze({ x: 305, y: 772, width: 600, height: 97 }),
    helps: Object.freeze({ y: 931, diameter: 80, centers: Object.freeze([65, 305, 541]) }),
    // Full circular help buttons captured from the reference frame, including
    // their white rim, shaded fill and icon. Coordinates are logical 610px
    // units at the reference aspect; the crop origin is (19, 714) reference px.
    helpButtons: Object.freeze({
        left: Object.freeze({ x: 23.7014, y: 890.6748, width: 83.5787, height: 83.5787 }),
        right: Object.freeze({ x: 500.2249, y: 890.6748, width: 83.5787, height: 83.5787 }),
    }),
    keyboard: Object.freeze({ top: 986, firstKeyY: 1033, rowGap: 81, keyWidth: 47.5, keyHeight: 65, keyGap: 7 }),
    answerRowTops: Object.freeze([313, 418, 519, 622, 722]),
    // Cell centres are measured independently from the row dividers: the
    // reference's lower four rows place their letter/number stack 1.25
    // logical units higher than the divider midpoint.
    answerCellCenters: Object.freeze([366.5, 466.75, 568.75, 670.75, 771.75]),
    answerClueOffsets: Object.freeze([0.25, -3.5, -2.5, -4.75, -4]),
    answerClueFontSizes: Object.freeze([20, 21, 21, 20, 20]),
    answerRowBottom: 823,
    answerCell: Object.freeze({ firstX: 315, pitch: 35.6, width: 31, height: 60 }),
});

export function createGameLayout(height = 1356, compactTouch = false, compactTouchTarget = undefined) {
    const h = Math.max(1000, Number(height) || 1356);
    const viewportTarget = Number.isFinite(compactTouchTarget) ? compactTouchTarget
        : (typeof window !== 'undefined' && window.innerHeight ? Math.ceil(44 * h / window.innerHeight) : 44);
    const useCompactLayout = compactTouch || (compactTouchTarget === undefined && viewportTarget > 48);
    const back = Object.freeze({ x: 59, y: 63, radius: 34 });
    if (!useCompactLayout) {
        // Wide layouts retain the original spacious desktop treatment.
        return Object.freeze({
            compactTouch: false, back,
            title: Object.freeze({ x: 305, y: 61 }),
            badge: Object.freeze({ x: 305, y: 108 }),
            quote: Object.freeze({ x: 305, y: Math.round(h * 0.255), width: 570, height: Math.round(h * 0.22) }),
            answers: Object.freeze({ x: 305, y: Math.round(h * 0.49), width: 570, height: Math.round(h * 0.205) }),
            clue: Object.freeze({ x: 305, y: Math.round(h * 0.675), width: 570, height: Math.round(h * 0.09) }),
            help: Object.freeze({ x: 305, y: Math.round(h * 0.75), width: 570, height: 74 }),
            keyboard: Object.freeze({ x: 305, y: Math.round(h * 0.895), width: 570, height: Math.round(h * 0.205) }),
            actions: Object.freeze({ x: 305, y: h - 2 }),
            keyGrid: Object.freeze({ top: Math.round(h * 0.83), rowGap: 69 }),
        });
    }

    if (compactTouch && Number.isFinite(compactTouchTarget)) {
        // Explicit-target callers keep the original generic touch-first stack.
        // The runtime reference layout below is selected by the actual host
        // viewport; this branch keeps deterministic sizing for embedders that
        // supply their own target instead of a browser viewport.
        const scale = h / 1084;
        const keyboardHeight = Math.round(522 * scale);
        const touchTarget = Math.max(44, Math.ceil(viewportTarget));
        const keyboard = Object.freeze({ x: 305, y: h - keyboardHeight / 2, width: 570, height: keyboardHeight });
        const quoteTop = Math.round(130 * scale);
        const quoteHeight = Math.round(150 * scale);
        const clueHeight = Math.max(Math.round(120 * scale), touchTarget);
        const clueTop = quoteTop + quoteHeight;
        const answersTop = clueTop + clueHeight;
        const keyboardTop = keyboard.y - keyboard.height / 2;
        const helpCenter = keyboardTop + Math.round(30 * scale);
        const helpHeight = Math.max(touchTarget, Math.round(60 * scale));
        const answersBottom = helpCenter - helpHeight / 2;
        const answersHeight = Math.max(1, answersBottom - answersTop);
        return Object.freeze({
            compactTouch: true, back, title: Object.freeze({ x: 305, y: 61 }),
            badge: Object.freeze({ x: 305, y: 108 }),
            quote: Object.freeze({ x: 305, y: quoteTop + quoteHeight / 2, width: 570, height: quoteHeight }),
            clue: Object.freeze({ x: 305, y: clueTop + clueHeight / 2, width: 570, height: clueHeight }),
            answers: Object.freeze({ x: 305, y: answersTop + answersHeight / 2, width: 570, height: answersHeight }),
            keyboard,
            help: Object.freeze({ x: 305, y: helpCenter, width: 570, height: helpHeight }),
            actions: Object.freeze({ x: 305, y: h - touchTarget / 2 }),
            keyGrid: Object.freeze({ top: keyboard.y - keyboard.height / 2 + Math.round(105 * scale), rowGap: Math.round(76 * scale) }),
        });
    }

    // Phone reference: white header -> phrase card -> four answer rows ->
    // selected clue card -> circular help controls -> native-style keyboard.
    // Vertical metrics are scaled only when the host aspect changes; the
    // reference aspect (489x1060) lands on the measured coordinates exactly.
    const scale = h / GAMEPLAY_REFERENCE_METRICS.logicalHeight;
    const scaled = (value) => Math.round(value * scale * 100) / 100;
    const quote = Object.freeze({
        x: GAMEPLAY_REFERENCE_METRICS.quote.x,
        y: scaled(GAMEPLAY_REFERENCE_METRICS.quote.y),
        width: GAMEPLAY_REFERENCE_METRICS.quote.width,
        height: scaled(GAMEPLAY_REFERENCE_METRICS.quote.height),
    });
    const answersTop = scaled(GAMEPLAY_REFERENCE_METRICS.answers.top);
    const answersBottom = scaled(GAMEPLAY_REFERENCE_METRICS.answers.bottom);
    const answerRowTops = Object.freeze(GAMEPLAY_REFERENCE_METRICS.answerRowTops.map(scaled));
    const answers = Object.freeze({
        x: 305, y: scaled(GAMEPLAY_REFERENCE_METRICS.answers.y), width: 610, height: scaled(GAMEPLAY_REFERENCE_METRICS.answers.height),
        top: answersTop, bottom: answersBottom, rowTops: answerRowTops,
    });
    const clue = Object.freeze({
        x: 305,
        y: scaled(GAMEPLAY_REFERENCE_METRICS.clue.y),
        width: GAMEPLAY_REFERENCE_METRICS.clue.width,
        height: scaled(GAMEPLAY_REFERENCE_METRICS.clue.height),
    });
    const keyboardTop = scaled(GAMEPLAY_REFERENCE_METRICS.keyboard.top);
    const keyboard = Object.freeze({ x: 305, y: (keyboardTop + h) / 2, width: 610, height: h - keyboardTop, top: keyboardTop });
    const helpY = scaled(GAMEPLAY_REFERENCE_METRICS.helps.y);
    const help = Object.freeze({
        x: 305, y: helpY, width: 610, height: scaled(96),
        diameter: scaled(GAMEPLAY_REFERENCE_METRICS.helps.diameter),
        centers: Object.freeze(GAMEPLAY_REFERENCE_METRICS.helps.centers.map((value) => Math.round(value))),
        buttons: Object.freeze(Object.fromEntries(
            Object.entries(GAMEPLAY_REFERENCE_METRICS.helpButtons).map(([key, button]) => [
                key,
                Object.freeze({
                    x: scaled(button.x), y: scaled(button.y),
                    width: scaled(button.width), height: scaled(button.height),
                }),
            ]),
        )),
    });
    const touchTarget = Math.max(44, Math.ceil(viewportTarget));
    return Object.freeze({
        compactTouch: true,
        back: Object.freeze({ x: scaled(54.5), y: scaled(96), radius: scaled(29) }),
        title: Object.freeze({ x: 305, y: scaled(97) }),
        badge: Object.freeze({ x: 305, y: scaled(99) }),
        quote,
        answers,
        clue,
        keyboard,
        help,
        actions: Object.freeze({ x: 305, y: h - touchTarget / 2 - 12 }),
        keyGrid: Object.freeze({
            top: scaled(GAMEPLAY_REFERENCE_METRICS.keyboard.firstKeyY),
            rowGap: scaled(GAMEPLAY_REFERENCE_METRICS.keyboard.rowGap),
            keyWidth: scaled(GAMEPLAY_REFERENCE_METRICS.keyboard.keyWidth) + 0.6 * scale,
            keyHeight: scaled(GAMEPLAY_REFERENCE_METRICS.keyboard.keyHeight),
            keyGap: scaled(GAMEPLAY_REFERENCE_METRICS.keyboard.keyGap),
            firstX: scaled(30.1),
            pitch: scaled(54.6),
            touchTarget,
        }),
    });
}

export function isCompactTouchViewport() {
    return typeof window !== 'undefined' && window.innerWidth <= 600;
}

function sceneCssScale(scene) {
    const width = scene?.scale?.gameSize?.width ?? 610;
    const height = scene?.scale?.gameSize?.height ?? 1356;
    const rect = (scene?.game?.canvas ?? scene?.sys?.game?.canvas)?.getBoundingClientRect?.();
    const scaleX = rect?.width ? rect.width / width : (scene?.scale?.displayScale?.x || 1);
    const scaleY = rect?.height ? rect.height / height : (scene?.scale?.displayScale?.y || scaleX);
    return Math.min(scaleX, scaleY);
}

/** Logical size that maps to at least cssPixels on the actual CSS canvas. */
export function logicalSizeForCss(scene, cssPixels = 1) {
    const requested = Math.max(1, Number(cssPixels) || 1);
    return Math.ceil(requested / Math.max(0.01, sceneCssScale(scene)));
}

/** Logical square target that maps to at least minCssPixels on the actual CSS canvas. */
export function logicalTouchTarget(scene, minCssPixels = 44) {
    return logicalSizeForCss(scene, minCssPixels);
}

/** Phaser text size token: pass the desired CSS-pixel size, not a logical size. */
export function cssFontSize(scene, cssPixels = 12) {
    return `${logicalSizeForCss(scene, cssPixels)}px`;
}

/** Fractional variant for reference-matched typography (no touch-target rounding). */
export function cssFontSizeExact(scene, cssPixels = 12) {
    const requested = Math.max(1, Number(cssPixels) || 1);
    return `${requested / Math.max(0.01, sceneCssScale(scene))}px`;
}

function colorChannels(color) {
    const value = typeof color === 'number' ? color : Number.parseInt(String(color).replace('#', ''), 16);
    if (!Number.isFinite(value)) return null;
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function relativeLuminance(color) {
    const channels = colorChannels(color);
    if (!channels) return 0;
    const [r, g, b] = channels.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio for two #rrggbb/0xrrggbb colors. */
export function contrastRatio(foreground, background) {
    const a = relativeLuminance(foreground);
    const b = relativeLuminance(background);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}


export const SHELL_LAYOUT = Object.freeze({
    safe: Object.freeze({ left: 24, right: 586, top: 24, bottom: CROSSWORD_CANVAS.height - 24 }),
    home: Object.freeze({ brandY: 58, heroY: 155, selectedY: 255, listTop: 350, primaryY: CROSSWORD_CANVAS.height - 112, footerY: CROSSWORD_CANVAS.height - 25 }),
    game: createGameLayout(CROSSWORD_CANVAS.height, isCompactTouchViewport()),
});

export function responsiveCanvasSize(width, height) {
    const safeWidth = Math.max(1, width);
    const exactReferenceAspect = width * 1060 === height * 489;
    const logicalHeight = exactReferenceAspect
        ? 610 * 1060 / 489
        : Math.max(1084, Math.min(1356, Math.round(610 * height / safeWidth)));
    return { width: 610, height: logicalHeight };
}

/** Contextual primary Home action. Presentation only: unlock/attempt rules stay in the scene/model. */
export function createHomePrimaryAction(puzzle, hasAttempt = false) {
    if (!puzzle) return Object.freeze({ action: 'Все пазлы пройдены', context: null, label: 'Все пазлы пройдены' });
    const action = puzzle.completed ? 'Повторить' : (hasAttempt ? 'Продолжить' : 'Играть');
    const context = puzzle.isTutorial ? 'Обучение' : `Уровень ${puzzle.order}`;
    return Object.freeze({ action, context, label: `${action} · ${context}` });
}

export function createHomeLayout(height = 1356, utilityTarget = 44, puzzleCount = 13, page = 0, heroExtraHeight = 0) {
    const h = Math.max(1000, Number(height) || 1356);
    const target = Math.max(44, Math.ceil(Number(utilityTarget) || 44));
    const compact = h < 1160;
    const rowHeight = Math.max(compact ? 76 : 68, target);
    const pitch = Math.max(compact ? 78 : 70, rowHeight + 6);
    const baseHero = Object.freeze({
        x: 305, y: 254, width: 550, height: 104,
        topicY: 218, titleY: 253, statusY: 287, labelY: 323,
        contentBottom: 336,
    });
    const baseToolsY = Math.ceil(baseHero.contentBottom + 8 + target / 2);
    const baseListTop = Math.ceil(baseToolsY + target / 2 + rowHeight / 2 + 12);
    // Long titles expand the hero, but never squeeze the list into the fixed
    // primary action. One row/pager slot remains reserved at the bottom.
    const maxHeroExtra = Math.max(0, h - 184 - pitch - baseListTop);
    const extra = Math.min(Math.max(0, Number(heroExtraHeight) || 0), maxHeroExtra);
    const hero = Object.freeze({
        x: 305,
        y: 254 + extra / 2,
        width: 550,
        height: 104 + extra,
        topicY: 218,
        titleY: 253 + extra / 2,
        titleTop: 232,
        statusY: 287 + extra,
        labelY: 323 + extra,
        contentBottom: 336 + extra,
        extraHeight: extra,
    });
    // Secondary tools start below the hero copy, never over it. Their real
    // target height is reserved so larger touch targets push the list down.
    const toolsY = Math.ceil(hero.contentBottom + 8 + target / 2);
    const listTop = Math.ceil(toolsY + target / 2 + rowHeight / 2 + 12);
    const desiredCount = compact ? 5 : 9;
    const maxFit = Math.max(1, Math.floor((h - listTop - 184) / pitch));
    const visibleCount = Math.min(Math.max(1, puzzleCount), desiredCount, maxFit);
    const maxPage = Math.max(0, Math.ceil(Math.max(1, puzzleCount) / visibleCount) - 1);
    const activePage = Math.max(0, Math.min(Math.floor(page) || 0, maxPage));
    const pagerY = puzzleCount > visibleCount ? listTop + visibleCount * pitch + 20 : null;
    return Object.freeze({
        utilityTarget: target,
        utilityCenters: Object.freeze([115, 305, 495]),
        utilityY: toolsY,
        hero,
        heroExtraHeight: extra,
        requestedHeroExtraHeight: Math.max(0, Number(heroExtraHeight) || 0),
        heroContentBottom: hero.contentBottom,
        listTop,
        pitch,
        rowHeight,
        visibleCount,
        maxPage,
        page: activePage,
        pagerY,
        primary: Object.freeze({ x: 305, y: h - 78, width: 550, height: 76 }),
    });
}

export function responsiveBounds(width, height, viewportWidth, viewportHeight) {
    const sx = viewportWidth / width;
    const sy = viewportHeight / height;
    const scale = Math.min(sx, sy);
    return { left: 0, top: 0, right: width, bottom: height, cssScale: scale,
        cssWidth: width * scale, cssHeight: height * scale,
        marginX: (viewportWidth - width * scale) / 2, marginY: (viewportHeight - height * scale) / 2 };
}

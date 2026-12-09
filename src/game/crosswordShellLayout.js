// Shared light UI tokens and viewport-aware game zones. The 610px logical width
// is kept stable; the logical height is selected at boot to match the host aspect.
export const CROSSWORD_CANVAS = Object.freeze({ width: 610, height: responsiveHeight() });

function responsiveHeight() {
    if (typeof window === 'undefined' || !window.innerWidth || !window.innerHeight) return 1356;
    return Math.max(1084, Math.min(1356, Math.round(610 * window.innerHeight / window.innerWidth)));
}

export const SHELL_COLORS = Object.freeze({
    background: 0xf3f6fa,
    backgroundDeep: 0xeaf0f7,
    panel: 0xffffff,
    panelSoft: 0xf6f8fb,
    outline: 0xd5dfeb,
    accent: 0x2d68b7,
    accentDark: 0x245eae,
    text: '#172538',
    muted: '#53657b',
    subtle: '#5b6d82',
    ink: '#ffffff',
    success: 0x2f9b78,
    error: 0xd95858,
    warning: 0xe09b36,
    selection: 0xe8f1ff,
});

export function createGameLayout(height = 1356, compactTouch = false, compactTouchTarget = undefined) {
    const h = Math.max(1000, Number(height) || 1356);
    const back = Object.freeze({ x: 58, y: 63, radius: 34 });
    const title = Object.freeze({ x: 305, y: 61 });
    const badge = Object.freeze({ x: 305, y: 108 });
    const viewportTarget = Number.isFinite(compactTouchTarget) ? compactTouchTarget
        : (typeof window !== 'undefined' && window.innerHeight ? Math.ceil(44 * h / window.innerHeight) : 44);
    // Wide/short hosts can need touch targets as large as a phone. Keep the
    // touch-first stack there instead of forcing a wide keyboard to overflow.
    const useCompactLayout = compactTouch || (compactTouchTarget === undefined && viewportTarget > 48);
    if (useCompactLayout) {
        // Mobile touch-first stacking: quote → clue → one answer card → keyboard drawer.
        // The 522-unit drawer is sized for five 44 CSS px key rows plus help/actions.
        const scale = h / 1084;
        const keyboardHeight = Math.round(522 * scale);
        const touchTarget = Math.max(44, Math.ceil(viewportTarget));
        const keyboard = Object.freeze({ x: 305, y: h - keyboardHeight / 2, width: 570, height: keyboardHeight });
        // Quote and clue use larger CSS-aware type in compact mode. Keep their
        // shared edges exact and give the clue three readable body lines.
        const quoteTop = Math.round(130 * scale);
        const quoteHeight = Math.round(150 * scale);
        const clueHeight = Math.max(Math.round(120 * scale), touchTarget);
        const clueTop = quoteTop + quoteHeight;
        const answersTop = clueTop + clueHeight;
        const keyboardTop = keyboard.y - keyboard.height / 2;
        const helpCenter = keyboardTop + Math.round(30 * scale);
        const helpHeight = Math.max(touchTarget, Math.round(60 * scale));
        // Help targets can be taller than their visual pill. Reserve their real
        // hit-area footprint so answer controls never sit underneath them.
        const answersBottom = helpCenter - helpHeight / 2;
        const answersHeight = Math.max(1, answersBottom - answersTop);
        return Object.freeze({
            compactTouch: true, back, title, badge,
            quote: Object.freeze({ x: 305, y: quoteTop + quoteHeight / 2, width: 570, height: quoteHeight }),
            clue: Object.freeze({ x: 305, y: clueTop + clueHeight / 2, width: 570, height: clueHeight }),
            answers: Object.freeze({ x: 305, y: answersTop + answersHeight / 2, width: 570, height: answersHeight }),
            keyboard,
            help: Object.freeze({ x: 305, y: helpCenter, width: 570, height: helpHeight }),
            actions: Object.freeze({ x: 305, y: h - touchTarget / 2 }),
            keyGrid: Object.freeze({ top: keyboard.y - keyboard.height / 2 + Math.round(105 * scale), rowGap: Math.round(76 * scale) }),
        });
    }
    return Object.freeze({
        compactTouch: false, back, title, badge,
        quote: Object.freeze({ x: 305, y: Math.round(h * 0.255), width: 570, height: Math.round(h * 0.22) }),
        answers: Object.freeze({ x: 305, y: Math.round(h * 0.49), width: 570, height: Math.round(h * 0.205) }),
        clue: Object.freeze({ x: 305, y: Math.round(h * 0.675), width: 570, height: Math.round(h * 0.09) }),
        help: Object.freeze({ x: 305, y: Math.round(h * 0.75), width: 570, height: 74 }),
        keyboard: Object.freeze({ x: 305, y: Math.round(h * 0.895), width: 570, height: Math.round(h * 0.205) }),
        actions: Object.freeze({ x: 305, y: h - 2 }),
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
    const logicalHeight = Math.max(1084, Math.min(1356, Math.round(610 * height / Math.max(1, width))));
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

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
    accent: 0x3978d4,
    accentDark: 0x245eae,
    text: '#172538',
    muted: '#53657b',
    subtle: '#75869a',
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
    if (compactTouch) {
        // Mobile touch-first stacking: quote → clue → one answer card → keyboard drawer.
        // The 522-unit drawer is sized for five 44 CSS px key rows plus help/actions.
        const scale = h / 1084;
        const keyboardHeight = Math.round(522 * scale);
        const touchTarget = Number.isFinite(compactTouchTarget) ? compactTouchTarget
            : (typeof window !== 'undefined' && window.innerHeight ? Math.ceil(44 * h / window.innerHeight) : 75);
        const keyboard = Object.freeze({ x: 305, y: h - keyboardHeight / 2, width: 570, height: keyboardHeight });
        return Object.freeze({
            compactTouch: true, back, title, badge,
            quote: Object.freeze({ x: 305, y: Math.round(220 * scale), width: 570, height: Math.round(180 * scale) }),
            clue: Object.freeze({ x: 305, y: Math.round(342 * scale), width: 570, height: Math.round(64 * scale) }),
            answers: Object.freeze({ x: 305, y: Math.round(467 * scale), width: 570, height: Math.round(186 * scale) }),
            keyboard,
            help: Object.freeze({ x: 305, y: keyboard.y - keyboard.height / 2 + Math.round(30 * scale), width: 570, height: touchTarget }),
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
    return typeof window !== 'undefined' && window.innerWidth <= 420;
}

/** Logical square target that maps to at least minCssPixels on the actual CSS canvas. */
export function logicalTouchTarget(scene, minCssPixels = 44) {
    const width = scene?.scale?.gameSize?.width ?? 610;
    const height = scene?.scale?.gameSize?.height ?? 1356;
    const rect = (scene?.game?.canvas ?? scene?.sys?.game?.canvas)?.getBoundingClientRect?.();
    const scaleX = rect?.width ? rect.width / width : (scene?.scale?.displayScale?.x || 1);
    const scaleY = rect?.height ? rect.height / height : (scene?.scale?.displayScale?.y || scaleX);
    const cssScale = Math.min(scaleX, scaleY);
    return Math.ceil(minCssPixels / Math.max(0.01, cssScale));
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

export function createHomeLayout(height = 1356, utilityTarget = 44, puzzleCount = 13, page = 0) {
    const h = Math.max(1000, Number(height) || 1356);
    const target = Math.max(44, Math.ceil(Number(utilityTarget) || 44));
    const compact = h < 1160;
    const rowHeight = Math.max(compact ? 76 : 68, target);
    const pitch = Math.max(compact ? 78 : 70, rowHeight + 6);
    const toolsY = Math.ceil(319 + target / 2 + 5);
    const listTop = Math.ceil(Math.max(365, toolsY + target / 2 + rowHeight / 2 + 12));
    const desiredCount = compact ? 5 : 9;
    const maxFit = Math.max(1, Math.floor((h - listTop - 186) / pitch));
    const visibleCount = Math.min(Math.max(1, puzzleCount), desiredCount, maxFit);
    const maxPage = Math.max(0, Math.ceil(Math.max(1, puzzleCount) / visibleCount) - 1);
    const activePage = Math.max(0, Math.min(Math.floor(page) || 0, maxPage));
    const pagerY = puzzleCount > visibleCount ? listTop + visibleCount * pitch + 20 : null;
    return Object.freeze({
        utilityTarget: target,
        utilityCenters: Object.freeze([115, 305, 495]),
        utilityY: toolsY,
        heroContentBottom: 319,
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

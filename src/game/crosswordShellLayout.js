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

export function createGameLayout(height = 1356) {
    const h = Math.max(1000, Number(height) || 1356);
    return Object.freeze({
        back: Object.freeze({ x: 58, y: 63, radius: 34 }),
        title: Object.freeze({ x: 305, y: 61 }),
        badge: Object.freeze({ x: 305, y: 108 }),
        quote: Object.freeze({ x: 305, y: Math.round(h * 0.255), width: 570, height: Math.round(h * 0.22) }),
        answers: Object.freeze({ x: 305, y: Math.round(h * 0.49), width: 570, height: Math.round(h * 0.205) }),
        clue: Object.freeze({ x: 305, y: Math.round(h * 0.675), width: 570, height: Math.round(h * 0.09) }),
        help: Object.freeze({ x: 305, y: Math.round(h * 0.75), width: 570, height: 74 }),
        keyboard: Object.freeze({ x: 305, y: Math.round(h * 0.895), width: 570, height: Math.round(h * 0.205) }),
        actions: Object.freeze({ x: 305, y: h - 2 }),
    });
}

export const SHELL_LAYOUT = Object.freeze({
    safe: Object.freeze({ left: 24, right: 586, top: 24, bottom: CROSSWORD_CANVAS.height - 24 }),
    home: Object.freeze({ brandY: 58, heroY: 155, selectedY: 255, listTop: 350, primaryY: CROSSWORD_CANVAS.height - 112, footerY: CROSSWORD_CANVAS.height - 25 }),
    game: createGameLayout(CROSSWORD_CANVAS.height),
});

export function responsiveCanvasSize(width, height) {
    const logicalHeight = Math.max(1084, Math.min(1356, Math.round(610 * height / Math.max(1, width))));
    return { width: 610, height: logicalHeight };
}

export function responsiveBounds(width, height, viewportWidth, viewportHeight) {
    const sx = viewportWidth / width;
    const sy = viewportHeight / height;
    const scale = Math.min(sx, sy);
    return { left: 0, top: 0, right: width, bottom: height, cssScale: scale,
        cssWidth: width * scale, cssHeight: height * scale,
        marginX: (viewportWidth - width * scale) / 2, marginY: (viewportHeight - height * scale) / 2 };
}

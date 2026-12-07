// Logical layout for the T-202 portrait shell (610 × 1356).
// T-204 will replace the reserved GameScene zones with gameplay views.
export const CROSSWORD_CANVAS = Object.freeze({ width: 610, height: 1356 });

export const SHELL_LAYOUT = Object.freeze({
    safe: Object.freeze({ left: 34, right: 576, top: 54, bottom: 1302 }),
    home: Object.freeze({
        brandY: 151,
        eyebrowY: 276,
        titleY: 376,
        subtitleY: 510,
        illustration: Object.freeze({ x: 305, y: 694, radius: 142 }),
        tutorialCard: Object.freeze({ x: 305, y: 930, width: 518, height: 176 }),
        primaryButton: Object.freeze({ x: 305, y: 1162, width: 518, height: 112 }),
        footerY: 1285,
    }),
    game: Object.freeze({
        back: Object.freeze({ x: 76, y: 84, radius: 38 }),
        title: Object.freeze({ x: 305, y: 91 }),
        badge: Object.freeze({ x: 305, y: 160 }),
        quote: Object.freeze({ x: 305, y: 350, width: 530, height: 220 }),
        answers: Object.freeze({ x: 305, y: 620, width: 530, height: 258 }),
        clue: Object.freeze({ x: 305, y: 927, width: 530, height: 132 }),
        keyboard: Object.freeze({ x: 305, y: 1166, width: 530, height: 214 }),
        actions: Object.freeze({ x: 305, y: 1294 }),
    }),
});

export const SHELL_COLORS = Object.freeze({
    background: 0x11182b,
    backgroundDeep: 0x0c1222,
    panel: 0x1c2740,
    panelSoft: 0x202c47,
    outline: 0x344361,
    accent: 0xf6c65b,
    accentDark: 0xd69e34,
    text: '#f8f5ed',
    muted: '#aeb9ce',
    subtle: '#77849c',
    ink: '#11182b',
});

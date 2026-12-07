export const MAX_CROSSWORD_DPR = 2;

export function normalizeCrosswordDpr(value = 1) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) return 1;
    return Math.max(1, Math.min(MAX_CROSSWORD_DPR, numeric));
}

/**
 * Give Phaser a physical backing store while keeping ScaleManager.gameSize at
 * the 610x1356 logical size. `refresh()` propagates the new baseSize to the
 * renderer, cameras, scale transforms, and input coordinate conversion.
 */
export function applyHighDpiBackingStore(game, devicePixelRatio = 1) {
    const scale = game.scale;
    const dpr = normalizeCrosswordDpr(devicePixelRatio);
    const logicalWidth = scale.gameSize.width;
    const logicalHeight = scale.gameSize.height;
    const backingWidth = Math.round(logicalWidth * dpr);
    const backingHeight = Math.round(logicalHeight * dpr);

    const canvas = game.canvas;
    const needsResize = scale.baseSize.width !== backingWidth || scale.baseSize.height !== backingHeight
        || (canvas && (canvas.width !== backingWidth || canvas.height !== backingHeight));
    if (needsResize) {
        scale.baseSize.setSize(backingWidth, backingHeight);
        if (canvas) {
            canvas.width = backingWidth;
            canvas.height = backingHeight;
            scale.refresh();
        }
    }

    return {
        dpr,
        logicalWidth,
        logicalHeight,
        backingWidth: canvas?.width ?? backingWidth,
        backingHeight: canvas?.height ?? backingHeight,
    };
}

/** Scale the scene camera in physical pixels but leave world coordinates logical. */
export function configureCrosswordCamera(scene) {
    const { gameSize, baseSize } = scene.scale;
    const dpr = normalizeCrosswordDpr(baseSize.width / gameSize.width);
    if (dpr === 1) return dpr;
    scene.cameras.main
        .setViewport(0, 0, baseSize.width, baseSize.height)
        .setZoom(dpr)
        .setScroll(-gameSize.width / 2, -gameSize.height / 2);
    return dpr;
}

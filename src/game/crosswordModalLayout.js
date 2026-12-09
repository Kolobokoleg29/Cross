// Shared geometry for Game/help modals and the first-run mode card. The body
// gets the remaining measured space; actions always stay outside its mask.

const MODAL_METRICS = Object.freeze({
    outerTop: 26,
    titleGap: 16,
    bodyButtonGap: 16,
    outerBottom: 24,
    horizontalPadding: 24,
    buttonSpacing: 12,
    minBodyHeight: 48,
});

function panelMaxHeightFor(width, height, maxHeight) {
    return Math.max(240, Math.min(Math.max(240, maxHeight), height - 64));
}

/** Maximum title height that still leaves a usable body and fixed actions. */
export function modalTitleCapacity({
    viewportHeight = 1000,
    target = 44,
    hasPrimary = false,
    maxHeight = 640,
} = {}) {
    const height = Math.max(1, Number(viewportHeight) || 1000);
    const panelMaxHeight = panelMaxHeightFor(610, height, maxHeight);
    const buttonHeight = Math.max(64, Math.ceil(Number(target) || 44));
    const buttonCount = hasPrimary ? 2 : 1;
    const buttonsHeight = buttonCount * buttonHeight + (buttonCount - 1) * MODAL_METRICS.buttonSpacing;
    const fixed = MODAL_METRICS.outerTop + MODAL_METRICS.titleGap + MODAL_METRICS.bodyButtonGap
        + buttonsHeight + MODAL_METRICS.outerBottom;
    return Math.max(48, panelMaxHeight - fixed - MODAL_METRICS.minBodyHeight);
}

export function planModalLayout({
    viewportWidth = 610,
    viewportHeight = 1000,
    target = 44,
    titleHeight = 32,
    contentHeight = 80,
    hasPrimary = false,
    maxWidth = 540,
    maxHeight = 640,
} = {}) {
    const width = Math.max(1, Number(viewportWidth) || 610);
    const height = Math.max(1, Number(viewportHeight) || 1000);
    const panelWidth = Math.max(240, Math.min(Math.max(240, maxWidth), width - 32));
    const panelMaxHeight = panelMaxHeightFor(width, height, maxHeight);
    const { outerTop, titleGap, bodyButtonGap, outerBottom, horizontalPadding, buttonSpacing, minBodyHeight } = MODAL_METRICS;
    const buttonHeight = Math.max(64, Math.ceil(Number(target) || 44));
    const buttonCount = hasPrimary ? 2 : 1;
    const buttonsHeight = buttonCount * buttonHeight + (buttonCount - 1) * buttonSpacing;
    // Keep the title fully measurable whenever possible. Only the body yields
    // space for an unusually tall title; the primary/close actions never do.
    const fixedWithoutTitle = outerTop + titleGap + bodyButtonGap + buttonsHeight + outerBottom;
    const titleLimit = Math.max(minBodyHeight, panelMaxHeight - fixedWithoutTitle - minBodyHeight);
    const measuredTitle = Math.max(1, Number(titleHeight) || 1);
    const safeTitleHeight = Math.min(measuredTitle, titleLimit);
    const fixedHeight = outerTop + safeTitleHeight + titleGap + bodyButtonGap + buttonsHeight + outerBottom;
    const maxBodyHeight = Math.max(minBodyHeight, panelMaxHeight - fixedHeight);
    const measuredContent = Math.max(1, Number(contentHeight) || 1);
    const bodyHeight = Math.max(Math.min(minBodyHeight, maxBodyHeight), Math.min(measuredContent, maxBodyHeight));
    const panelHeight = Math.min(panelMaxHeight, fixedHeight + bodyHeight);
    const panelX = (width - panelWidth) / 2;
    const panelY = Math.max(32, (height - panelHeight) / 2);
    const body = Object.freeze({
        x: panelX + horizontalPadding,
        y: panelY + outerTop + safeTitleHeight + titleGap,
        width: panelWidth - horizontalPadding * 2,
        height: bodyHeight,
    });
    const buttonWidth = Math.min(320, panelWidth - horizontalPadding * 2);
    const firstButtonY = body.y + body.height + bodyButtonGap + buttonHeight / 2;
    const buttons = Array.from({ length: buttonCount }, (_, index) => Object.freeze({
        x: width / 2,
        y: firstButtonY + index * (buttonHeight + buttonSpacing),
        width: buttonWidth,
        height: buttonHeight,
    }));
    return Object.freeze({
        panel: Object.freeze({ x: panelX, y: panelY, width: panelWidth, height: panelHeight }),
        title: Object.freeze({
            x: width / 2,
            y: panelY + outerTop + safeTitleHeight / 2,
            width: panelWidth - horizontalPadding * 2,
            height: safeTitleHeight,
        }),
        body,
        buttons: Object.freeze(buttons),
        buttonHeight,
        maxBodyHeight,
        titleClipped: measuredTitle > safeTitleHeight + 0.5,
        scrollable: measuredContent > maxBodyHeight + 0.5,
    });
}
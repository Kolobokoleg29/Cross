import { SHELL_COLORS } from '../../game/crosswordShellLayout.js';
import { scrollMetrics } from '../../game/crosswordLongContent.js';

/**
 * Masked, non-blocking text viewport used by long modal/tutorial copy.
 * It never owns game state and keeps all actions outside its scroll area.
 */
export class ScrollableTextRegion {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.name = options.name ?? 'scrollable-text';
        this.padding = Math.max(0, Number(options.padding) || 0);
        this.barWidth = Math.max(3, Number(options.barWidth) || 5);
        this.barGap = Math.max(2, Number(options.barGap) || 4);
        this.depth = Number(options.depth) || 0;
        this.onScroll = options.onScroll ?? (() => {});
        this.offset = 0;
        this.dragStartY = undefined;
        this.dragStartOffset = 0;
        const bounds = {
            x: Number(options.x) || 0,
            y: Number(options.y) || 0,
            width: Math.max(24, Number(options.width) || 24),
            height: Math.max(24, Number(options.height) || 24),
        };
        this.bounds = bounds;
        const { wordWrap: _wordWrap, ...textStyle } = options.style ?? {};
        this.text = scene.add.text(bounds.x + this.padding, bounds.y + this.padding, options.text ?? '', {
            fontFamily: 'Crossword Sans, sans-serif',
            ...textStyle,
            wordWrap: { width: this.textWidth() },
        });
        this.text.setOrigin?.(0, 0);
        this.text.setDepth?.(this.depth + 1);
        this.text.setName?.(`${this.name}-text`);
        this.text.setData?.('fullText', String(options.text ?? ''));
        this.maskGraphics = scene.make?.graphics?.({ x: 0, y: 0, add: false }) ?? null;
        this.mask = null;
        if (this.maskGraphics) {
            this.maskGraphics.fillStyle(0xffffff, 1);
            this.maskGraphics.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
            this.mask = this.maskGraphics.createGeometryMask();
            this.text.setMask?.(this.mask);
        }
        this.scrollbar = scene.add.graphics();
        this.scrollbar.setDepth?.(this.depth + 2);
        this.scrollbar.setName?.(`${this.name}-scrollbar`);
        this.zone = scene.add.zone(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, bounds.width, bounds.height)
            .setInteractive({ useHandCursor: false });
        this.zone.setDepth?.(this.depth + 3);
        this.zone.setName?.(this.name);
        this.zone.on('wheel', (_pointer, _deltaX, deltaY, event) => {
            event?.stopPropagation?.();
            if (this.metrics.scrollable) this.scrollBy(deltaY);
        });
        this.zone.on('pointerdown', (pointer) => {
            this.dragStartY = pointer?.y;
            this.dragStartOffset = this.offset;
        });
        this.zone.on('pointermove', (pointer) => {
            if (!pointer?.isDown || this.dragStartY === undefined || !this.metrics.scrollable) return;
            const scale = this.scene.scale?.displayScale?.y || 1;
            this.setOffset(this.dragStartOffset + (this.dragStartY - pointer.y) / scale);
        });
        const endDrag = () => { this.dragStartY = undefined; };
        this.zone.on('pointerup', endDrag);
        this.zone.on('pointerupoutside', endDrag);
        this.zone.on('pointerout', (pointer) => { if (!pointer?.isDown) endDrag(); });
        this.refresh();
    }

    textWidth() {
        return Math.max(24, this.bounds.width - this.padding * 2 - this.barWidth - this.barGap);
    }

    get contentHeight() {
        return Math.max(0, Number(this.text?.height) || 0);
    }

    get viewportHeight() {
        return Math.max(1, this.bounds.height - this.padding * 2);
    }

    get metrics() {
        return scrollMetrics(this.contentHeight, this.viewportHeight, this.offset);
    }

    refresh() {
        this.offset = this.setOffset(this.offset);
        return this.metrics;
    }

    setOffset(value) {
        const metrics = scrollMetrics(this.contentHeight, this.viewportHeight, value);
        this.offset = metrics.offset;
        if (this.text) this.text.y = this.bounds.y + this.padding - this.offset;
        this.drawScrollbar(metrics);
        this.onScroll(metrics);
        return this.offset;
    }

    scrollBy(delta) {
        return this.setOffset(this.offset + (Number(delta) || 0));
    }

    setBounds(nextBounds) {
        if (!nextBounds) return;
        const width = Math.max(24, Number(nextBounds.width) || this.bounds.width);
        const height = Math.max(24, Number(nextBounds.height) || this.bounds.height);
        this.bounds = {
            x: Number(nextBounds.x) || 0,
            y: Number(nextBounds.y) || 0,
            width,
            height,
        };
        this.text.setWordWrapWidth?.(this.textWidth(), true);
        if (this.maskGraphics) {
            this.maskGraphics.clear();
            this.maskGraphics.fillStyle(0xffffff, 1);
            this.maskGraphics.fillRect(this.bounds.x, this.bounds.y, width, height);
        }
        this.zone.setPosition?.(this.bounds.x + width / 2, this.bounds.y + height / 2);
        this.zone.setSize?.(width, height);
        this.refresh();
    }

    drawScrollbar(metrics = this.metrics) {
        const graphics = this.scrollbar;
        if (!graphics) return;
        graphics.clear();
        if (!metrics.scrollable) return;
        const trackX = this.bounds.x + this.bounds.width - this.barWidth - 2;
        const trackY = this.bounds.y + this.padding;
        const trackHeight = Math.max(1, this.bounds.height - this.padding * 2);
        const thumbHeight = Math.max(24, Math.min(trackHeight, trackHeight * this.viewportHeight / Math.max(1, metrics.contentHeight)));
        const thumbY = trackY + (trackHeight - thumbHeight) * metrics.progress;
        graphics.fillStyle(SHELL_COLORS.outline, 0.55);
        graphics.fillRoundedRect(trackX, trackY, this.barWidth, trackHeight, this.barWidth / 2);
        graphics.fillStyle(0x718096, 0.9);
        graphics.fillRoundedRect(trackX, thumbY, this.barWidth, thumbHeight, this.barWidth / 2);
    }

    destroy() {
        this.text?.destroy?.();
        this.scrollbar?.destroy?.();
        this.zone?.destroy?.();
        this.mask?.destroy?.();
        this.maskGraphics?.destroy?.();
    }
}
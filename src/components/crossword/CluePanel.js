import { GAMEPLAY_REFERENCE_METRICS, cssFontSize, logicalSizeForCss, logicalTouchTarget, SHELL_COLORS, SHELL_LAYOUT } from '../../game/crosswordShellLayout.js';
import { buildAnswerRowsViewModel, buildClueViewModel } from '../../game/crosswordUiViewModels.js';
import { drawReferenceAnswerCell, selectedAnswerSymbol } from './AnswerRowsView.js';
import { measuredLineHeight, scrollMetrics, wrappedTextLines } from '../../game/crosswordLongContent.js';

export class CluePanel {
    constructor(scene, { onChange = () => {}, onSelectCell = () => {} } = {}) {
        this.scene = scene;
        this.onChange = onChange;
        this.onSelectCell = onSelectCell;
        this.expanded = false;
        this.objects = [];
        this.warnedModes = new Set();
        this.scrollOffset = 0;
        this.lastAnswerId = null;
        this.scrollMetrics = scrollMetrics(0, 1, 0);
        this.dragStartY = undefined;
        this.dragStartOffset = 0;
        this.dragMoved = false;
    }

    render(answer, state = null, definition = null) {
        this.clear();
        // The reference phone layout keeps the clue and answer cells together
        // in each answer row. A second standalone clue card would duplicate the
        // selected row and shift the keyboard away from the reference geometry.
        if (SHELL_LAYOUT.game.compactTouch) {
            this.lastAnswerId = answer?.id ?? null;
            return;
        }
        const answerId = answer?.id ?? null;
        if (answerId !== this.lastAnswerId) {
            this.scrollOffset = 0;
            this.lastAnswerId = answerId;
        }
        const view = buildClueViewModel(answer, this.expanded);
        if (view.usedFallback && import.meta.env.DEV && !this.warnedModes.has(answer?.type ?? answer?.mode)) {
            this.warnedModes.add(answer?.type ?? answer?.mode);
            console.warn(`[Keyword] Unsupported clue mode "${String(answer?.type ?? answer?.mode)}"; using Вопрос fallback.`);
        }
        const { x, y, width, height } = SHELL_LAYOUT.game.clue;
        const panel = this.scene.add.graphics();
        panel.fillStyle(0xffffff, 1);
        panel.fillRoundedRect(x - width / 2, y - height / 2, width, height, 17);
        const compact = SHELL_LAYOUT.game.compactTouch;
        if (!compact) {
            panel.lineStyle(1.5, SHELL_COLORS.outline, 1);
            panel.strokeRoundedRect(x - width / 2, y - height / 2, width, height, 17);
        }
        this.objects.push(panel);
        const target = logicalTouchTarget(this.scene);
        const top = y - height / 2;
        const labelY = top + (compact ? 12 : 18);
        const clueY = top + (compact ? 22 : 37);
        const bodyX = compact ? 25 : x - width / 2 + 18;
        const bodyBottom = y + height / 2 - (compact ? 9 : 8);
        const bodyHeight = Math.max(1, bodyBottom - clueY);
        const gutter = 12;
        const bodyWidth = compact ? 250 : Math.max(40, width - 36 - gutter);
        this.objects.push(this.scene.add.text(bodyX, labelY, compact ? '' : view.label, {
            fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(this.scene, 12),
            fontStyle: 'bold', color: '#2f6697',
        }).setOrigin(0, 0.5));

        const compose = view.composeText ? this.scene.add.text(bodyX, clueY, view.composeText, {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: cssFontSize(this.scene, 12),
            fontStyle: 'bold',
            color: '#8a5a0b',
            wordWrap: { width: bodyWidth },
            lineSpacing: compact ? 0 : 2,
        }).setOrigin(0, 0) : null;
        if (compose) {
            compose.setName?.('clue-compose');
            compose.setData?.('fullText', view.composeText);
            this.objects.push(compose);
        }
        const clue = this.scene.add.text(bodyX, clueY, view.clue, {
            fontFamily: 'Crossword Sans, sans-serif',
            fontSize: compact ? cssFontSize(this.scene, 16) : `${Math.max(20, logicalSizeForCss(this.scene, 14))}px`,
            color: SHELL_COLORS.text,
            wordWrap: { width: bodyWidth },
            lineSpacing: compact ? 0 : 2,
        }).setOrigin(0, 0);
        clue.setName?.('clue-body');
        clue.setData?.('fullText', view.clue);
        this.objects.push(clue);

        const composeLines = compose ? wrappedTextLines(compose) : [];
        const clueLines = wrappedTextLines(clue);
        const fallbackLineHeight = compact ? logicalSizeForCss(this.scene, 16) : Math.max(20, logicalSizeForCss(this.scene, 14));
        const lineHeight = measuredLineHeight(clue, fallbackLineHeight);
        const measuredCapacity = Math.max(1, Math.floor(bodyHeight / Math.max(1, lineHeight)));
        // The collapsed panel is a measured preview. Expanded mode keeps the
        // complete text in a masked scroll viewport instead of relying on a
        // fixed maxLines value that could silently discard long copy.
        let remaining = measuredCapacity;
        const composePreview = composeLines.slice(0, Math.min(composeLines.length, remaining));
        remaining -= composePreview.length;
        const cluePreview = clueLines.slice(0, Math.max(0, remaining));
        const canExpand = view.canExpand || composeLines.length > composePreview.length || clueLines.length > cluePreview.length;

        if (this.expanded && canExpand) {
            this.layoutExpanded({ compose, clue, composeLines, clueLines, clueY, bodyHeight, bodyX, width, gutter });
        } else {
            this.expanded = false;
            this.layoutPreview({ compose, clue, composePreview, cluePreview, clueY, bodyHeight });
        }

        if (canExpand) {
            const affordance = this.scene.add.text(compact ? bodyX + bodyWidth : x + width / 2 - 18, labelY, this.expanded ? 'Свернуть' : 'Читать дальше', {
                fontFamily: 'Crossword Sans, sans-serif', fontSize: cssFontSize(this.scene, 12),
                fontStyle: 'bold', color: '#2f6697',
            }).setOrigin(1, 0.5);
            affordance.setName?.('clue-affordance');
            this.objects.push(affordance);
            const toggle = this.scene.add.zone(x, y, width, Math.max(height, target)).setInteractive({ useHandCursor: true });
            toggle.setName?.('clue-expand');
            toggle.on('pointerdown', (pointer) => {
                this.dragStartY = pointer?.y;
                this.dragStartOffset = this.scrollOffset;
                this.dragMoved = false;
            });
            toggle.on('pointermove', (pointer) => {
                if (!this.expanded || !pointer?.isDown || this.dragStartY === undefined || !this.scrollMetrics.scrollable) return;
                const scale = this.scene.scale?.displayScale?.y || 1;
                const delta = (this.dragStartY - pointer.y) / scale;
                if (Math.abs(delta) > 6) this.dragMoved = true;
                this.setScrollOffset(this.dragStartOffset + delta);
            });
            toggle.on('pointerup', () => {
                if (this.expanded && this.dragMoved) {
                    this.dragMoved = false;
                    this.dragStartY = undefined;
                    return;
                }
                this.dragStartY = undefined;
                this.expanded = !this.expanded;
                this.onChange();
            });
            toggle.on('pointerupoutside', () => { this.dragStartY = undefined; this.dragMoved = false; });
            toggle.on('wheel', (_pointer, _deltaX, deltaY, event) => {
                if (!this.expanded || !this.scrollMetrics.scrollable) return;
                event?.stopPropagation?.();
                this.setScrollOffset(this.scrollOffset + (Number(deltaY) || 0));
            });
            this.objects.push(toggle);
        } else {
            this.scrollOffset = 0;
            this.scrollMetrics = scrollMetrics(0, bodyHeight, 0);
        }
        if (compact && definition && state) this.renderReferenceCells(answer, state, definition, SHELL_LAYOUT.game.clue);
    }

    renderReferenceCells(answer, state, definition, zone) {
        const scale = zone.height / GAMEPLAY_REFERENCE_METRICS.clue.height;
        const row = buildAnswerRowsViewModel(definition, state).find(({ id }) => id === answer?.id);
        if (!row) return;
        const selectedSymbol = selectedAnswerSymbol(definition, state);
        const pageSize = Math.max(1, Math.floor((548 - GAMEPLAY_REFERENCE_METRICS.answerCell.firstX)
            / GAMEPLAY_REFERENCE_METRICS.answerCell.pitch) + 1);
        const page = Math.max(0, Math.min(Math.ceil(row.cells.length / pageSize) - 1,
            Math.floor((state.selectedLetterIndex ?? 0) / pageSize)));
        const first = page * pageSize;
        const cellHeight = 70 * scale;
        const cellY = zone.y - 3 * scale;
        row.cells.slice(first, first + pageSize).forEach((cell, index) => {
            const x = GAMEPLAY_REFERENCE_METRICS.answerCell.firstX + index * GAMEPLAY_REFERENCE_METRICS.answerCell.pitch;
            drawReferenceAnswerCell(this.scene, this.objects, cell, x, cellY, 31, cellHeight,
                selectedSymbol, this.onSelectCell, `clue-cell:${row.id}:${first + index}`);
        });
    }

    layoutPreview({ compose, clue, composePreview, cluePreview, clueY, bodyHeight }) {
        if (compose) compose.setText?.(composePreview.join('\n'));
        clue.setText?.(cluePreview.join('\n'));
        const gap = compose && composePreview.length ? 4 : 0;
        if (compose) compose.y = clueY;
        // A conservative guard for unusual font metrics: drop preview lines
        // until the measured block really fits. Full copy remains in `fullText`.
        let guard = 0;
        const previewHeight = () => (compose ? compose.height : 0) + gap + clue.height;
        clue.y = clueY + (compose ? compose.height : 0) + gap;
        while (previewHeight() > bodyHeight && guard < 12) {
            const lines = String(clue.text ?? '').split('\n');
            if (lines.length > 1) clue.setText?.(lines.slice(0, -1).join('\n'));
            else if (compose && String(compose.text ?? '').includes('\n')) {
                const composeTextLines = String(compose.text).split('\n');
                compose.setText?.(composeTextLines.slice(0, -1).join('\n'));
            } else break;
            clue.y = clueY + (compose ? compose.height : 0) + gap;
            guard += 1;
        }
        this.scrollMetrics = scrollMetrics(previewHeight(), bodyHeight, 0);
        this.scrollOffset = 0;
    }

    layoutExpanded({ compose, clue, composeLines, clueLines, clueY, bodyHeight, bodyX, width, gutter }) {
        if (compose) compose.setText?.(composeLines.join('\n'));
        clue.setText?.(clueLines.join('\n'));
        const gap = compose ? 4 : 0;
        const contentHeight = (compose ? compose.height : 0) + gap + clue.height;
        const metrics = scrollMetrics(contentHeight, bodyHeight, this.scrollOffset);
        this.scrollOffset = metrics.offset;
        this.scrollMetrics = metrics;
        const maskGraphics = this.scene.make?.graphics?.({ x: 0, y: 0, add: false }) ?? null;
        if (maskGraphics) {
            maskGraphics.fillStyle(0xffffff, 1);
            maskGraphics.fillRect(bodyX - 2, clueY, width - 32, bodyHeight);
            const mask = maskGraphics.createGeometryMask();
            compose?.setMask?.(mask);
            clue.setMask?.(mask);
            this.mask = mask;
            this.maskGraphics = maskGraphics;
            this.objects.push(maskGraphics);
        }
        if (metrics.scrollable) {
            const trackX = bodyX + width - 36 - gutter + 3;
            const thumbHeight = Math.max(22, Math.min(bodyHeight, bodyHeight * bodyHeight / Math.max(1, contentHeight)));
            this.scrollbar = this.scene.add.graphics();
            this.scrollbarGeometry = { trackX, trackY: clueY, trackHeight: bodyHeight, thumbHeight };
            this.objects.push(this.scrollbar);
            this.drawScrollbar();
        }
        this.clueContentTop = clueY;
        this.positionExpandedText(compose, clue, clueY, gap);
    }

    positionExpandedText(compose, clue, clueY, gap) {
        const composeHeight = compose ? compose.height : 0;
        if (compose) compose.y = clueY - this.scrollOffset;
        clue.y = clueY + composeHeight + gap - this.scrollOffset;
    }

    setScrollOffset(value) {
        const next = scrollMetrics(this.scrollMetrics.contentHeight, this.scrollMetrics.viewportHeight, value);
        this.scrollOffset = next.offset;
        this.scrollMetrics = next;
        const compose = this.objects.find((object) => object.name === 'clue-compose');
        const clue = this.objects.find((object) => object.name === 'clue-body');
        if (clue) this.positionExpandedText(compose, clue, this.clueContentTop ?? clue.y + this.scrollOffset, compose ? 4 : 0);
        this.drawScrollbar();
        return this.scrollOffset;
    }

    drawScrollbar() {
        const bar = this.scrollbar;
        const geometry = this.scrollbarGeometry;
        if (!bar || !geometry) return;
        const thumbY = geometry.trackY + (geometry.trackHeight - geometry.thumbHeight) * this.scrollMetrics.progress;
        bar.clear();
        bar.fillStyle(SHELL_COLORS.outline, 0.55);
        bar.fillRoundedRect(geometry.trackX, geometry.trackY, 4, geometry.trackHeight, 2);
        bar.fillStyle(0x718096, 0.9);
        bar.fillRoundedRect(geometry.trackX, thumbY, 4, geometry.thumbHeight, 2);
    }

    clear() {
        for (const object of this.objects.splice(0)) object.destroy?.();
        this.mask?.destroy?.();
        this.maskGraphics = null;
        this.mask = null;
        this.scrollbar = null;
        this.scrollbarGeometry = null;
    }

    destroy() { this.clear(); }
}
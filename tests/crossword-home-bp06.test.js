import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { createHomeLayout, createHomePrimaryAction, logicalTouchTarget, responsiveCanvasSize } from '../src/game/crosswordShellLayout.js';
import { ellipsizeTextToWidth, fitTextToWidth } from '../src/scenes/crosswordShellHelpers.js';

const profiles = [
    { name: '360x640', width: 360, height: 640 },
    { name: '390x844', width: 390, height: 844 },
    { name: '430x932', width: 430, height: 932 },
    { name: '596x1280', width: 596, height: 1280 },
    { name: '1440x1000', width: 1440, height: 1000 },
];

function fakeText(value) {
    const text = {
        text: value,
        width: 0,
        fontPx: 16,
        setFontSize(size) {
            this.fontPx = Number.parseFloat(size);
            this.width = [...String(this.text)].length * this.fontPx * 0.55;
        },
        setText(next) {
            this.text = next;
            this.setFontSize(this.fontPx);
        },
    };
    text.setFontSize(16);
    return text;
}

function intersects(a, b) {
    const x = Math.min(a.x + a.width / 2, b.x + b.width / 2) - Math.max(a.x - a.width / 2, b.x - b.width / 2);
    const y = Math.min(a.y + a.height / 2, b.y + b.height / 2) - Math.max(a.y - a.height / 2, b.y - b.height / 2);
    return x > 0 && y > 0;
}

describe('BP-06 Home hierarchy and contextual CTA', () => {
    it('adds action context without changing resume/replay meaning', () => {
        expect(createHomePrimaryAction({ order: 0, isTutorial: true, completed: false }, false)).toMatchObject({
            action: 'Играть', context: 'Обучение', label: 'Играть · Обучение',
        });
        expect(createHomePrimaryAction({ order: 0, isTutorial: true, completed: false }, true)).toMatchObject({
            action: 'Продолжить', context: 'Обучение', label: 'Продолжить · Обучение',
        });
        expect(createHomePrimaryAction({ order: 0, isTutorial: true, completed: true }, true)).toMatchObject({
            action: 'Повторить', context: 'Обучение', label: 'Повторить · Обучение',
        });
        expect(createHomePrimaryAction({ order: 8, isTutorial: false, completed: false }, false)).toMatchObject({
            action: 'Играть', context: 'Уровень 8', label: 'Играть · Уровень 8',
        });
        expect(createHomePrimaryAction(null).label).toBe('Все пазлы пройдены');
    });

    it.each(profiles)('keeps hero, utility, list, pager, and primary zones separated at $name', ({ width, height }) => {
        const canvas = responsiveCanvasSize(width, height);
        const scene = {
            scale: { gameSize: { width: 610, height: canvas.height } },
            game: { canvas: { getBoundingClientRect: () => ({ width, height }) } },
        };
        const target = logicalTouchTarget(scene);
        const layout = createHomeLayout(canvas.height, target, 13, 0);
        expect(layout.utilityY - layout.utilityTarget / 2).toBeGreaterThanOrEqual(layout.heroContentBottom);
        const zones = [
            ...layout.utilityCenters.map((x, index) => ({ name: `utility-${index}`, x, y: layout.utilityY, width: 168, height: layout.utilityTarget })),
            ...Array.from({ length: layout.visibleCount }, (_, index) => ({
                name: `level-${index}`, x: 305, y: layout.listTop + index * layout.pitch, width: 550, height: layout.rowHeight,
            })),
            ...(layout.pagerY === null ? [] : [224, 386].map((x, index) => ({
                name: `pager-${index}`, x, y: layout.pagerY, width: 76, height: 76,
            }))),
            { name: 'primary', ...layout.primary },
        ];
        for (const zone of zones) {
            expect(zone.x - zone.width / 2, zone.name).toBeGreaterThanOrEqual(0);
            expect(zone.x + zone.width / 2, zone.name).toBeLessThanOrEqual(610);
            expect(zone.y - zone.height / 2, zone.name).toBeGreaterThanOrEqual(0);
            expect(zone.y + zone.height / 2, zone.name).toBeLessThanOrEqual(canvas.height);
        }
        for (let index = 0; index < zones.length; index += 1) {
            for (const other of zones.slice(index + 1)) {
                expect(intersects(zones[index], other), `${zones[index].name} overlaps ${other.name}`).toBe(false);
            }
        }
    });

    it('fits text first and ellipsizes only after the minimum readable size', () => {
        const scene = {
            scale: { gameSize: { width: 610, height: 1084 } },
            game: { canvas: { getBoundingClientRect: () => ({ width: 360, height: 640 }) } },
        };
        const normal = fakeText('Противоположности природы');
        expect(fitTextToWidth(scene, normal, 500, { maxCss: 16, minCss: 14 })).toBe(true);
        expect(normal.text).toBe('Противоположности природы');
        expect(normal.fontPx).toBeGreaterThanOrEqual(14);
        expect(normal.width).toBeLessThanOrEqual(500);

        const long = fakeText('Очень длинное название пазла, которое не помещается в одну строку даже при минимальном размере');
        expect(ellipsizeTextToWidth(scene, long, 500, { maxCss: 16, minCss: 14 })).toBe(false);
        expect(long.text.endsWith('…')).toBe(true);
        expect(long.width).toBeLessThanOrEqual(500);
        expect(long.fontPx).toBeGreaterThanOrEqual(14);
    });

    it('keeps CTA/list names, CSS-aware typography, modal blocker, and resume guards in the scene', async () => {
        const source = await readFile(new URL('../src/scenes/CrosswordHomeScene.js', import.meta.url), 'utf8');
        expect(source).toContain('createHomePrimaryAction');
        expect(source).toContain("setName?.('home-cta')");
        expect(source).toContain('home-list-title:${puzzle.id}');
        expect(source).toContain('home-list-detail:${puzzle.id}');
        expect(source).toContain('homeText(305, this.sceneHeight - 22');
        expect(source).toContain('homeText(x, y, label, 12');
        expect(source).toContain('монет`, 14, {');
        expect(source).toContain('this.homeFont(16)');
        expect(source).toContain('if (this.transitionStarted || this.modalOpen) return;');
        expect(source).not.toMatch(/fontSize: '\d+px'/);
        expect(source).toContain('y: cy + 164');
    });
});
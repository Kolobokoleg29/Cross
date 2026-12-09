import { describe, expect, it, vi } from 'vitest';
import { AnswerRowsView, answerCellPageMetrics, nonCompactAnswerCellGeometry } from '../src/components/crossword/AnswerRowsView.js';
import { CluePanel } from '../src/components/crossword/CluePanel.js';
import { CyrillicKeyboard } from '../src/components/crossword/CyrillicKeyboard.js';
import { ModeTutorialCard } from '../src/components/crossword/ModeTutorialCard.js';
import { ScrollableTextRegion } from '../src/components/crossword/ScrollableTextRegion.js';

class MockDisplayObject {
    constructor(kind, x = 0, y = 0, width = 0, height = 0, text = '', style = {}) {
        Object.assign(this, { kind, x, y, width, height, text, style, name: '', handlers: {}, destroyed: false, depth: 0, visible: true });
    }
    fillStyle() { return this; }
    fillRoundedRect() { return this; }
    fillRect() { return this; }
    strokeRoundedRect() { return this; }
    lineStyle() { return this; }
    clear() { return this; }
    strokeRect() { return this; }
    strokeCircle() { return this; }
    setOrigin() { return this; }
    setMaxLines(value) { this.maxLines = value; return this; }
    setDepth(value) { this.depth = value; return this; }
    setPosition(x, y) { this.x = x; this.y = y; return this; }
    setSize(width, height) { this.width = width; this.height = height; return this; }
    setVisible(value) { this.visible = value; return this; }
    setWordWrapWidth() { return this; }
    setFontSize(value) { this.style.fontSize = value; return this; }
    setText(value) { this.text = value; return this; }
    getWrappedText() { return String(this.text ?? '').split('\n'); }
    setMask() { return this; }
    setData(key, value) { (this.data ??= {})[key] = value; return this; }
    getData(key) { return this.data?.[key]; }
    setInteractive(options) { this.interactiveOptions = options; return this; }
    setName(name) { this.name = name; return this; }
    on(name, handler) { this.handlers[name] = handler; return this; }
    emit(name, ...args) { this.handlers[name]?.(...args); }
    destroy() { this.destroyed = true; }
}

function createMockScene() {
    const scene = { graphics: [], texts: [], zones: [] };
    scene.add = {
        graphics: () => {
            const object = new MockDisplayObject('graphics');
            scene.graphics.push(object);
            return object;
        },
        text: (x, y, text, style = {}) => {
            const object = new MockDisplayObject('text', x, y, 0, 0, text, style);
            scene.texts.push(object);
            return object;
        },
        zone: (x, y, width, height) => {
            const object = new MockDisplayObject('zone', x, y, width, height);
            scene.zones.push(object);
            return object;
        },
    };
    return scene;
}

const definition = {
    answers: [{ id: 'a1', clue: 'Короткая подсказка', answer: 'КОТ', symbols: [1, 2, 3], locks: [] }],
    quoteCells: [{ symbol: 1 }, { fixed: ' ' }, { symbol: 2 }],
};
const modelState = {
    selectedAnswerId: 'a1',
    selectedLetterIndex: 0,
    completedAnswers: [],
    entries: {
        a1: [
            { entered: null, correct: false, wrong: false, revealed: false, locked: false, lockKind: null },
            { entered: null, correct: false, wrong: false, revealed: false, locked: true, lockKind: 'question' },
            { entered: null, correct: false, wrong: false, revealed: false, locked: false, lockKind: null },
        ],
    },
    quoteCells: [
        { index: 0, symbol: 1, value: null, revealed: false, locked: true },
        { index: 1, fixed: true, value: ' ', revealed: true, locked: false },
        { index: 2, symbol: 2, value: null, revealed: false, locked: true },
    ],
};

describe('T-204 Phaser UI components', () => {
    it('mode tutorial card exposes one close action and destroys its overlay objects', () => {
        const scene = createMockScene();
        const onClose = vi.fn();
        const card = new ModeTutorialCard(scene, {
            mode: 'compose', title: 'Составьте: Четыре + Четыре = Один',
            tips: ['Найдите ответ из букв.'],
        }, onClose);
        expect(scene.texts.some(({ text }) => text === 'Понятно')).toBe(true);
        const close = scene.zones.find(({ width }) => width === 240);
        close.emit('pointerdown');
        expect(onClose).not.toHaveBeenCalled();
        close.emit('pointerup');
        expect(onClose).toHaveBeenCalledTimes(1);
        card.destroy();
        expect([...scene.graphics, ...scene.texts, ...scene.zones].every(({ destroyed }) => destroyed)).toBe(true);
    });

    it('keeps a long mode tutorial title and every tip above the panel and scrollable', () => {
        const scene = createMockScene();
        const title = 'Составьте длинное название режима, которое переносится на несколько строк';
        const tips = [
            'Найдите ответ из букв и не потеряйте ни одной подсказки.',
            'Второй совет остаётся доступен через прокрутку, даже если текст очень длинный. '.repeat(4),
            'Последний совет тоже доступен.',
        ];
        const card = new ModeTutorialCard(scene, { mode: 'compose', title, tips }, vi.fn());
        const titleObject = scene.texts.find(({ name }) => name === 'mode-tutorial-title');
        const body = scene.texts.find(({ name }) => name === 'mode-tutorial-scroll-text');
        const panel = scene.graphics.find(({ depth }) => depth === 1);
        expect(titleObject.text).toBe(title);
        expect(titleObject.getData('fullText')).toBe(title);
        expect(titleObject.depth).toBeGreaterThan(panel.depth);
        expect(body.getData('fullText')).toBe(tips.join('\n\n'));
        expect(body.depth).toBeGreaterThan(panel.depth);
        expect(scene.zones.find(({ name }) => name === 'mode-tutorial-scroll')).toBeDefined();
        expect(scene.zones.find(({ name }) => name === 'mode-tutorial-close').depth)
            .toBeGreaterThan(scene.zones.find(({ name }) => name === 'mode-tutorial-scroll').depth);
        card.destroy();
        expect(body.destroyed).toBe(true);
        expect(scene.zones.find(({ name }) => name === 'mode-tutorial-scroll').destroyed).toBe(true);
    });

    it('scrolls masked text regions to both ends without moving their fixed actions', () => {
        const scene = createMockScene();
        const region = new ScrollableTextRegion(scene, {
            x: 20, y: 40, width: 240, height: 100,
            text: 'Полный длинный текст', name: 'stress-scroll',
        });
        region.text.height = 500;
        expect(region.setOffset(9999)).toBe(400);
        expect(region.text.y).toBe(40 - 400);
        expect(region.metrics).toMatchObject({ maxOffset: 400, offset: 400, scrollable: true, progress: 1 });
        expect(region.setOffset(-10)).toBe(0);
        expect(region.text.y).toBe(40);
        region.setBounds({ x: 10, y: 20, width: 220, height: 120 });
        expect(region.offset).toBe(0);
        expect(region.metrics).toMatchObject({ viewportHeight: 120, maxOffset: 380 });
        region.scrollBy(500);
        expect(region.offset).toBe(380);
        expect(region.text.y).toBe(20 - 380);
        expect(region.zone.width).toBe(220);
        expect(region.zone.height).toBe(120);
        region.destroy();
        expect(region.text.destroyed).toBe(true);
        expect(region.zone.destroyed).toBe(true);
    });

    it('a keyboard tap invokes one letter callback on pointerup, not pointerdown', () => {
        const scene = createMockScene();
        const onLetter = vi.fn();
        const keyboard = new CyrillicKeyboard(scene, {
            onLetter,
            onBackspace: vi.fn(),
            onEnter: vi.fn(),
            onToggleVisibility: vi.fn(),
        });
        keyboard.render(modelState);
        const firstKey = scene.zones.find(({ name }) => name === 'keyboard-key:Й');
        expect(firstKey).toBeDefined();
        firstKey.emit('pointerdown');
        expect(onLetter).not.toHaveBeenCalled();
        firstKey.emit('pointerup');
        expect(onLetter).toHaveBeenCalledTimes(1);
        expect(onLetter).toHaveBeenCalledWith('Й');
    });

    it('overrides prior wrong/correct key status with disabled styling and blocks callbacks', () => {
        const scene = createMockScene();
        const onLetter = vi.fn();
        const keyboard = new CyrillicKeyboard(scene, { onLetter, onBackspace: vi.fn(), onEnter: vi.fn(), onToggleVisibility: vi.fn() });
        keyboard.render(modelState, { disabledLetters: ['В', 'Г'] });
        const zones = scene.zones.filter(({ name }) => name.startsWith('keyboard-key:'));
        const zoneFor = (letter) => zones.find(({ name }) => name === `keyboard-key:${letter}`);
        for (const letter of ['В', 'Г']) {
            expect(scene.texts.find(({ text }) => text === letter)?.style.color).toBe('#5b6d82');
            zoneFor(letter).emit('pointerup');
        }
        expect(onLetter).not.toHaveBeenCalled();
        zoneFor('Ц').emit('pointerup');
        expect(onLetter).toHaveBeenCalledOnce();
        expect(onLetter).toHaveBeenCalledWith('Ц');
    });

    it('keyboard hide/show and backspace/enter controls have one pointerup action each', () => {
        const scene = createMockScene();
        const onBackspace = vi.fn();
        const onEnter = vi.fn();
        const onToggleVisibility = vi.fn();
        const keyboard = new CyrillicKeyboard(scene, {
            onLetter: vi.fn(), onBackspace, onEnter, onToggleVisibility,
        });
        keyboard.render(modelState);
        scene.zones.find(({ name }) => name === 'keyboard-hide').emit('pointerup');
        expect(onToggleVisibility).toHaveBeenCalledWith(false);
        scene.zones.find(({ name }) => name === 'keyboard-delete').emit('pointerup');
        scene.zones.find(({ name }) => name === 'keyboard-next').emit('pointerup');
        expect(onBackspace).toHaveBeenCalledTimes(1);
        expect(onEnter).toHaveBeenCalledTimes(1);

        const keyZoneCountBeforeHide = scene.zones.filter(({ name }) => name.startsWith('keyboard-key:')).length;
        keyboard.render(modelState, { visible: false, enabled: true });
        const show = scene.zones.find(({ name }) => name === 'keyboard-show');
        show.emit('pointerup');
        expect(onToggleVisibility).toHaveBeenCalledTimes(2);
        expect(onToggleVisibility).toHaveBeenCalledWith(true);
        expect(scene.zones.filter(({ name }) => name.startsWith('keyboard-key:'))).toHaveLength(keyZoneCountBeforeHide);
    });

    it('non-compact keyboard keys and utility actions have no intersecting hit areas', () => {
        const scene = createMockScene();
        const keyboard = new CyrillicKeyboard(scene, {
            onLetter: vi.fn(), onBackspace: vi.fn(), onEnter: vi.fn(), onToggleVisibility: vi.fn(),
        });
        keyboard.render(modelState);
        const zones = scene.zones;
        expect(zones.filter(({ name }) => name.startsWith('keyboard-key:'))).toHaveLength(32);
        expect(new Set(zones.filter(({ name }) => name.startsWith('keyboard-key:')).map(({ name }) => name)).size).toBe(32);
        for (const zone of zones) {
            expect(zone.width, zone.name).toBeGreaterThanOrEqual(44);
            expect(zone.height, zone.name).toBeGreaterThanOrEqual(44);
        }
        for (let index = 0; index < zones.length; index += 1) {
            const a = zones[index];
            for (const b of zones.slice(index + 1)) {
                const overlapWidth = Math.min(a.x + a.width / 2, b.x + b.width / 2)
                    - Math.max(a.x - a.width / 2, b.x - b.width / 2);
                const overlapHeight = Math.min(a.y + a.height / 2, b.y + b.height / 2)
                    - Math.max(a.y - a.height / 2, b.y - b.height / 2);
                expect(overlapWidth > 0 && overlapHeight > 0, `${a.name} overlaps ${b.name}`).toBe(false);
            }
        }
    });

    it('editable answer cells select once while locked cells have no input callback', () => {
        const scene = createMockScene();
        const onSelectAnswer = vi.fn();
        const onSelectCell = vi.fn();
        const rows = new AnswerRowsView(scene, { onSelectAnswer, onSelectCell });
        rows.render(definition, modelState);
        const clueZone = scene.zones.find(({ width }) => width === 182);
        clueZone.emit('pointerup');
        expect(onSelectAnswer).toHaveBeenCalledTimes(1);
        expect(onSelectAnswer).toHaveBeenCalledWith('a1');

        const firstCell = scene.zones.find(({ name }) => name === 'answer-cell:a1:0');
        const lockedCell = scene.zones.find(({ name }) => name === 'answer-cell:a1:1');
        firstCell.emit('pointerup');
        lockedCell.emit('pointerup');
        expect(firstCell.width).toBeGreaterThanOrEqual(44);
        expect(firstCell.height).toBeGreaterThanOrEqual(44);
        expect(onSelectCell).toHaveBeenCalledTimes(1);
        expect(onSelectCell).toHaveBeenCalledWith('a1', 0);
    });

    it('long clue panel toggles expand/collapse with one tap and can be destroyed cleanly', () => {
        const scene = createMockScene();
        const onChange = vi.fn();
        const cluePanel = new CluePanel(scene, { onChange });
        const longAnswer = { type: 'definition', clue: 'Очень длинная подсказка. '.repeat(6) };
        cluePanel.render(longAnswer);
        expect(cluePanel.expanded).toBe(false);
        const toggle = scene.zones.find(({ name }) => name === 'clue-expand');
        expect(toggle).toBeDefined();
        expect(toggle.width).toBeGreaterThanOrEqual(44);
        expect(toggle.height).toBeGreaterThanOrEqual(44);
        toggle.emit('pointerup');
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(cluePanel.expanded).toBe(true);
        cluePanel.render(longAnswer);
        expect(scene.texts.find(({ text }) => text === 'Свернуть')).toBeDefined();
        const clue = scene.texts.find(({ name }) => name === 'clue-body');
        expect(clue.getData('fullText')).toBe(longAnswer.clue);
        cluePanel.destroy();
        expect(cluePanel.objects).toHaveLength(0);
    });

    it('answer cell and pager hit areas stay at least 44px with zero intersection', () => {
        for (const target of [44, 53, 63, 75, 90]) {
            const geometry = nonCompactAnswerCellGeometry(10, target, 0);
            const hitAreas = [
                ...geometry.cells.map((cell) => ({ name: `cell:${cell.index}`, ...cell })),
                ...geometry.pagers.map((pager) => ({ name: pager.name, ...pager })),
            ];
            expect(geometry.paged).toBe(true);
            expect(geometry.cells.length).toBeGreaterThan(0);
            for (const area of hitAreas) {
                expect(area.width, `${target}px ${area.name} width`).toBeGreaterThanOrEqual(44);
                expect(area.height, `${target}px ${area.name} height`).toBeGreaterThanOrEqual(44);
            }
            for (let index = 0; index < hitAreas.length; index += 1) {
                const a = hitAreas[index];
                for (const b of hitAreas.slice(index + 1)) {
                    const overlapWidth = Math.min(a.x + a.width / 2, b.x + b.width / 2)
                        - Math.max(a.x - a.width / 2, b.x - b.width / 2);
                    const overlapHeight = Math.min(a.y + a.height / 2, b.y + b.height / 2)
                        - Math.max(a.y - a.height / 2, b.y - b.height / 2);
                    expect(overlapWidth > 0 && overlapHeight > 0, `${a.name} overlaps ${b.name}`).toBe(false);
                }
            }
            const compact = answerCellPageMetrics(10, target, { compact: true });
            expect(compact.pageSize).toBeGreaterThan(0);
            const rowWidth = compact.pageSize * target + (compact.pageSize - 1) * 3;
            expect(rowWidth).toBeLessThanOrEqual(compact.paged ? 550 - target - 86 : 550);
        }
    });
});

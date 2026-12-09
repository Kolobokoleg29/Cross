import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };
import { answerCellPageMetrics } from '../src/components/crossword/AnswerRowsView.js';
import {
    LONG_CLUE,
    LONG_FACT_TEXT,
    LONG_HOME_TITLE,
    LONG_MODAL_TEXT,
    LONG_MODAL_TITLE,
    longContentDefinition,
    longContentState,
} from '../tests/fixtures/crossword-long-content.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDir = path.join(root, 'docs/polish/evidence/bp07');
const baseUrl = process.env.BP07_BASE_URL ?? 'http://127.0.0.1:3008';
const implementationSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
await fs.mkdir(evidenceDir, { recursive: true });

let launchOptions = { headless: true };
try {
    const { default: lambdaChromium } = await import('@sparticuz/chromium');
    launchOptions = {
        headless: true,
        args: lambdaChromium.args,
        executablePath: process.env.CHROMIUM_EXECUTABLE_PATH ?? await lambdaChromium.executablePath(),
    };
} catch {
    if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
}
const browser = await chromium.launch(launchOptions);
const pageErrors = [];
const consoleErrors = [];
const failedRequests = [];
const externalRequests = [];
const profileResults = [];
const productionResults = [];
const checks = [];

function check(condition, message) {
    if (!condition) throw new Error(message);
}

function track(page, name) {
    page.on('pageerror', (error) => pageErrors.push(`${name}: ${error.message}`));
    page.on('console', (message) => {
        if (message.type() === 'error') consoleErrors.push(`${name}: ${message.text()}`);
    });
    page.on('requestfailed', (request) => failedRequests.push(`${name}: ${request.url()} ${request.failure()?.errorText ?? ''}`));
    page.on('request', (request) => {
        try {
            if (new URL(request.url()).origin !== new URL(baseUrl).origin) externalRequests.push(`${name}: ${request.url()}`);
        } catch { /* data/blob URLs */ }
    });
}

const waitScene = (page, scene) => page.waitForFunction(
    (expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected,
    scene,
    { timeout: 20000 },
);
const waitPuzzle = (page, id) => page.waitForFunction(
    (expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene'
        && window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId === expected,
    id,
    { timeout: 20000 },
);
const screenshot = (page, name) => {
    // DPR 2 under software GL can exceed Playwright's capture budget; the
    // DPR 1 profiles carry the visual artifacts, while DPR 2 still executes
    // every geometry/input assertion.
    if (name.includes('-dpr2')) return Promise.resolve();
    return page.screenshot({ path: path.join(evidenceDir, name), fullPage: false, timeout: 60000 });
};

async function namedHit(page, name, sceneKey = 'CrosswordGameScene') {
    return page.evaluate(({ targetName, targetScene }) => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene(targetScene);
        const object = scene?.children.list.find((candidate) => candidate.type === 'Zone' && candidate.input && candidate.name === targetName);
        if (!object) return null;
        const bounds = object.getBounds();
        const canvas = game.canvas.getBoundingClientRect();
        const logicalWidth = scene.scale.gameSize.width;
        const logicalHeight = scene.scale.gameSize.height;
        return {
            css: {
                x: canvas.left + (bounds.x + bounds.width / 2) * canvas.width / logicalWidth,
                y: canvas.top + (bounds.y + bounds.height / 2) * canvas.height / logicalHeight,
                width: bounds.width * canvas.width / logicalWidth,
                height: bounds.height * canvas.height / logicalHeight,
            },
            logical: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        };
    }, { targetName: name, targetScene: sceneKey });
}

async function tapNamed(page, name, sceneKey = 'CrosswordGameScene') {
    const hit = await namedHit(page, name, sceneKey);
    check(hit, `Interactive target not found: ${sceneKey}/${name}`);
    check(hit.css.width >= 44 && hit.css.height >= 44, `Touch target below 44 CSS px: ${name} ${JSON.stringify(hit.css)}`);
    await page.mouse.move(hit.css.x, hit.css.y);
    await page.mouse.down();
    await page.waitForTimeout(50);
    await page.mouse.up();
    await page.waitForTimeout(90);
    return hit;
}

async function clickPoint(page, point) {
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.waitForTimeout(50);
    await page.mouse.up();
    await page.waitForTimeout(90);
}

async function dispatchPhysicalKey(page, key, code, windowsVirtualKeyCode) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        code,
        windowsVirtualKeyCode,
        nativeVirtualKeyCode: windowsVirtualKeyCode,
        text: key.length === 1 ? key : undefined,
        unmodifiedText: key.length === 1 ? key : undefined,
    });
    await session.send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key,
        code,
        windowsVirtualKeyCode,
        nativeVirtualKeyCode: windowsVirtualKeyCode,
    });
    await session.detach();
    await page.waitForTimeout(60);
}

async function seedProfile(page, targetOrder = 0) {
    await page.evaluate(({ puzzles, order }) => {
        const game = window.__WORD_CROSS_GAME__;
        const home = game.scene.getScene('CrosswordHomeScene');
        const activeGame = game.scene.getScene('CrosswordGameScene');
        const repository = activeGame?.progressRepository ?? home.repository;
        for (const puzzle of [...puzzles].sort((a, b) => a.order - b.order)) {
            if (puzzle.order >= order) break;
            repository.completePuzzle(puzzle.id, { operationId: `bp07-seed:${puzzle.id}` });
        }
        for (const mode of ['definition', 'synonym', 'antonym', 'compose']) repository.markModeTutorialSeen(mode);
        repository.flush();
    }, { puzzles: content.puzzles, order: targetOrder });
}

async function startPuzzle(page, puzzleId) {
    await page.evaluate((id) => {
        const game = window.__WORD_CROSS_GAME__;
        for (const key of ['CrosswordFactScene', 'CrosswordGameScene', 'CrosswordHomeScene']) {
            if (game.scene.isActive(key) || game.scene.isSleeping(key)) game.scene.stop(key);
        }
        game.scene.start('CrosswordGameScene', { puzzleId: id });
    }, puzzleId);
    await waitPuzzle(page, puzzleId);
    await page.waitForTimeout(100);
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene?.modeTutorialCard) scene.closeModeTutorial();
    });
    await page.waitForTimeout(60);
}

function overlap(a, b) {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return width > 0.2 && height > 0.2;
}

function auditHomeLayout(layout, logicalHeight) {
    const zones = [
        ...layout.utilityCenters.map((x, index) => ({
            name: `utility-${index}`, x, y: layout.utilityY, width: 168, height: layout.utilityTarget,
        })),
        ...Array.from({ length: layout.visibleCount }, (_, index) => ({
            name: `level-${index}`, x: 305, y: layout.listTop + index * layout.pitch,
            width: 550, height: layout.rowHeight,
        })),
        ...(layout.pagerY === null ? [] : [224, 386].map((x, index) => ({
            name: `pager-${index}`, x, y: layout.pagerY, width: 76, height: 76,
        }))),
        { name: 'primary', ...layout.primary },
    ];
    for (const zone of zones) {
        check(zone.y - zone.height / 2 >= 0 && zone.y + zone.height / 2 <= logicalHeight,
            `Home zone outside viewport: ${zone.name}`);
    }
    for (let index = 0; index < zones.length; index += 1) {
        for (const other of zones.slice(index + 1)) {
            check(!overlap({
                x: zones[index].x - zones[index].width / 2,
                y: zones[index].y - zones[index].height / 2,
                width: zones[index].width,
                height: zones[index].height,
            }, {
                x: other.x - other.width / 2,
                y: other.y - other.height / 2,
                width: other.width,
                height: other.height,
            }), `Home zones overlap: ${zones[index].name}/${other.name}`);
        }
    }
    check(layout.utilityY - layout.utilityTarget / 2 >= layout.heroContentBottom,
        'Home utilities overlap expanded hero');
    check(layout.visibleCount >= 1, 'Long Home title left no visible puzzle rows');
}

async function runStressProfile(spec) {
    const context = await browser.newContext({
        viewport: { width: spec.width, height: spec.height },
        deviceScaleFactor: spec.dpr ?? 1,
        hasTouch: true,
    });
    const page = await context.newPage();
    track(page, spec.name);
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');

    const home = await page.evaluate(({ title }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        const base = scene.progression;
        const original = base.getPuzzle(scene.selectedPuzzleId);
        scene.progression = {
            ...base,
            getPuzzle: (id) => id === scene.selectedPuzzleId
                ? { ...original, title }
                : base.getPuzzle(id),
        };
        scene.refreshHome();
        const titleObject = scene.children.list.find((object) => object.name === 'home-hero-title');
        const status = scene.children.list.find((object) => object.name === 'home-hero-status');
        return {
            title: titleObject.text,
            fullText: titleObject.getData('fullText'),
            lines: titleObject.getWrappedText(),
            titleBounds: titleObject.getBounds(),
            statusBounds: status.getBounds(),
            layout: scene.homeLayout,
            logicalHeight: scene.scale.gameSize.height,
        };
    }, { title: LONG_HOME_TITLE });
    check(home.title === LONG_HOME_TITLE && home.fullText === LONG_HOME_TITLE, `${spec.name}: long Home title was not preserved`);
    check(home.lines.length >= 2, `${spec.name}: long Home title did not wrap`);
    check(home.statusBounds.y - (home.titleBounds.y + home.titleBounds.height) >= 4,
        `${spec.name}: long Home title overlaps status`);
    auditHomeLayout(home.layout, home.logicalHeight);
    await screenshot(page, `home-long-title-${spec.name}.png`);

    await seedProfile(page, 0);
    await startPuzzle(page, 'tutorial_ru');

    const clue = await page.evaluate(({ answer }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.cluePanel.expanded = false;
        scene.cluePanel.render(answer);
        const preview = scene.cluePanel.objects.find((object) => object.name === 'clue-body');
        const previewText = preview?.text ?? '';
        const previewFullText = preview?.getData('fullText') ?? '';
        const toggle = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'clue-expand');
        scene.cluePanel.expanded = true;
        scene.cluePanel.render(answer);
        const body = scene.cluePanel.objects.find((object) => object.name === 'clue-body');
        const bottom = scene.cluePanel.setScrollOffset(99999);
        return {
            previewText,
            previewFullText,
            fullText: body?.getData('fullText') ?? '',
            renderedText: body?.text ?? '',
            expanded: scene.cluePanel.expanded,
            metrics: scene.cluePanel.scrollMetrics,
            bottom,
            bodyBottom: (body?.y ?? 0) + (body?.height ?? 0),
            maskBottom: (scene.cluePanel.clueContentTop ?? 0) + scene.cluePanel.scrollMetrics.viewportHeight,
            toggle: toggle ? { logical: toggle.getBounds() } : null,
        };
    }, { answer: longContentDefinition.answers[0] });
    check(clue.previewFullText === LONG_CLUE, `${spec.name}: clue preview lost fullText`);
    check(!clue.previewText.includes('ФИНАЛЬНЫЙ_МАРКЕР_ПОДСКАЗКИ'), `${spec.name}: collapsed clue unexpectedly shows the tail`);
    check(clue.expanded && clue.fullText === LONG_CLUE && clue.renderedText.includes('ФИНАЛЬНЫЙ_МАРКЕР_ПОДСКАЗКИ'),
        `${spec.name}: expanded clue lost text`);
    check(clue.metrics.scrollable && clue.metrics.maxOffset > 0, `${spec.name}: long clue is not scrollable`);
    check(clue.bottom === clue.metrics.maxOffset && Math.abs(clue.bodyBottom - clue.maskBottom) <= 1,
        `${spec.name}: clue bottom is not reachable inside mask`);
    check(clue.toggle, `${spec.name}: long clue has no expand target`);

    const clueHit = await namedHit(page, 'clue-expand');
    check(clueHit && clueHit.css.width >= 44 && clueHit.css.height >= 44, `${spec.name}: clue toggle below 44 CSS px`);
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.cluePanel.setScrollOffset(0);
    });
    await page.mouse.move(clueHit.css.x, clueHit.css.y);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(100);
    const wheelOffset = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').cluePanel.scrollOffset);
    check(wheelOffset > 0, `${spec.name}: real wheel did not scroll expanded clue`);

    const dragStart = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.cluePanel.setScrollOffset(Math.max(1, scene.cluePanel.scrollMetrics.maxOffset / 2));
        return scene.cluePanel.scrollOffset;
    });
    await page.mouse.move(clueHit.css.x, clueHit.css.y);
    await page.mouse.down();
    await page.mouse.move(clueHit.css.x, clueHit.css.y - 60, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const dragState = await page.evaluate(() => ({
        expanded: window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').cluePanel.expanded,
        offset: window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').cluePanel.scrollOffset,
    }));
    check(dragState.expanded && dragState.offset > dragStart, `${spec.name}: touch drag did not scroll clue without toggling`);

    const physicalDebug = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.model.selectAnswer('q1');
        scene.model.selectCell('q1', 0);
        scene.renderFromModel();
        window.__BP07_KEY_LOG__ = [];
        window.addEventListener('keydown', (event) => window.__BP07_KEY_LOG__.push({ key: event.key, code: event.code }), true);
        scene.game.canvas.focus?.();
        return {
            cell: scene.model.getState().entries.q1[0],
            keyboardEnabled: scene.input.keyboard?.enabled,
            listeners: scene.input.keyboard?.listeners?.('keydown')?.length,
            canvasTabindex: scene.game.canvas.tabIndex,
            activeTag: document.activeElement?.tagName,
        };
    });
    await dispatchPhysicalKey(page, 'й', 'KeyQ', 81);
    physicalDebug.keyLog = await page.evaluate(() => window.__BP07_KEY_LOG__);
    const typedState = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return {
            typed: scene.model.getState().entries.q1[0].entered,
            canAcceptInput: scene.canAcceptInput(),
            inputEnabled: scene.inputEnabled,
            modalOpen: scene.modalOpen,
            transitionStarted: scene.transitionStarted,
            tutorial: Boolean(scene.modeTutorialCard),
            selectedAnswerId: scene.model.getState().selectedAnswerId,
            selectedLetterIndex: scene.model.getState().selectedLetterIndex,
            levelComplete: scene.model.getState().levelComplete,
        };
    });
    check(typedState.typed === 'Й', `${spec.name}: physical keyboard input failed while clue was scrolled (${JSON.stringify({ typedState, physicalDebug })})`);
    await dispatchPhysicalKey(page, 'Backspace', 'Backspace', 8);

    const quotePages = await page.evaluate(({ definition, state }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.quoteView.page = 0;
        scene.quoteView.render(definition, state);
        const indicator = scene.quoteView.objects.find((object) => object.name === 'quote-page-indicator');
        return { totalPages: indicator ? Number(indicator.text.split('/')[1]) : 1, indicator: indicator?.text ?? null };
    }, { definition: longContentDefinition, state: longContentState() });
    await page.waitForTimeout(150);
    const quoteCells = new Set();
    const quoteCellBounds = [];
    const quotePageHistory = [];
    for (let pageIndex = 0; pageIndex < quotePages.totalPages; pageIndex += 1) {
        const pageData = await page.evaluate(() => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
            return {
                page: scene.quoteView.page,
                definitionId: scene.quoteView.currentDefinition?.id,
                indicator: scene.quoteView.objects.find((object) => object.name === 'quote-page-indicator')?.text ?? null,
                cells: scene.quoteView.objects
                    .filter((object) => object.name?.startsWith('quote-cell:'))
                    .map((object) => ({ name: object.name, bounds: object.getBounds() })),
            };
        });
        quotePageHistory.push({ page: pageData.page, indicator: pageData.indicator, definitionId: pageData.definitionId, cells: pageData.cells.map(({ name }) => name) });
        for (const cell of pageData.cells) {
            quoteCells.add(cell.name);
            quoteCellBounds.push(cell.bounds);
        }
        if (pageIndex + 1 < quotePages.totalPages) {
            let advanced = false;
            for (let attempt = 0; attempt < 3; attempt += 1) {
                const hit = await namedHit(page, 'quote-page-next');
                check(hit && hit.css.width >= 44 && hit.css.height >= 44, `${spec.name}: quote pager below 44 CSS px`);
                await page.mouse.move(hit.css.x, hit.css.y);
                await page.mouse.down();
                await page.waitForTimeout(50);
                await page.mouse.up();
                await page.waitForTimeout(120);
                const currentPage = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').quoteView.page);
                if (currentPage > pageData.page) { advanced = true; break; }
            }
            check(advanced, `${spec.name}: quote pager did not advance after real pointer taps`);
        }
    }
    const expectedQuoteCells = longContentDefinition.quoteCells
        .map((cell, index) => Object.hasOwn(cell, 'fixed') ? null : `quote-cell:${index}:line-${cell.line}`)
        .filter(Boolean);
    check(quoteCells.size === expectedQuoteCells.length && expectedQuoteCells.every((name) => quoteCells.has(name)),
        `${spec.name}: quote pagination lost or duplicated cells (expected ${JSON.stringify(expectedQuoteCells)}, got ${JSON.stringify([...quoteCells])}, pages ${JSON.stringify(quotePages)}, history ${JSON.stringify(quotePageHistory)})`);
    check(quoteCellBounds.every((bounds) => bounds.x >= 0 && bounds.x + bounds.width <= 610 && bounds.y >= 0), `${spec.name}: quote cell outside canvas`);
    await screenshot(page, `quote-long-${spec.name}.png`);

    const answer = await page.evaluate(({ definition, state }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.answerRowsView.cellPageByAnswer.clear();
        scene.answerRowsView.lastSelectedAnswerId = null;
        scene.answerRowsView.lastSelectedCellIndex = null;
        scene.answerRowsView.render(definition, state);
        const zones = scene.children.list.filter((object) => object.type === 'Zone' && object.input && /^answer-/.test(object.name));
        const clue = scene.answerRowsView.objects.find((object) => object.name === 'answer-clue:stress-a1');
        return {
            page: scene.answerRowsView.cellPageByAnswer.get('stress-a1'),
            selected: scene.answerRowsView.objects.some((object) => object.name === 'answer-cell:stress-a1:11'),
            selectedZone: zones.some((object) => object.name === 'answer-cell:stress-a1:11'),
            clueFound: Boolean(clue),
            clueFullText: clue?.getData('fullText') ?? '',
            target: scene.children.list.find((object) => object.type === 'Zone' && object.name === 'answer-page-next')?.width ?? 44,
            zones: zones.map((object) => ({ name: object.name, ...object.getBounds() })),
        };
    }, { definition: longContentDefinition, state: longContentState(11) });
    const expectedCellPage = Math.floor(11 / answerCellPageMetrics(12, answer.target, { compact: spec.width <= 596 }).pageSize);
    check(answer.page === expectedCellPage, `${spec.name}: restored selected answer cell page mismatch`);
    check(answer.selected && answer.selectedZone, `${spec.name}: selected long-answer cell is not visible`);
    if (answer.clueFound) check(answer.clueFullText === LONG_CLUE, `${spec.name}: answer row lost full clue metadata`);
    for (let index = 0; index < answer.zones.length; index += 1) {
        for (const other of answer.zones.slice(index + 1)) {
            check(!overlap(answer.zones[index], other), `${spec.name}: answer zones overlap ${answer.zones[index].name}/${other.name}`);
        }
    }
    const lastCellHit = await namedHit(page, 'answer-cell:stress-a1:11');
    check(lastCellHit && lastCellHit.css.width >= 44 && lastCellHit.css.height >= 44,
        `${spec.name}: long-answer selected cell below 44 CSS px`);
    await screenshot(page, `answer-long-${spec.name}.png`);

    const modal = await page.evaluate(({ title, text }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.showModal(title, text, { primary: 'Смотреть ролик', onPrimary: () => {} });
        const titleObject = scene.children.list.find((object) => object.type === 'Text' && object.getData('fullText') === title);
        const body = scene.children.list.find((object) => object.name === 'modal-body-scroll-text');
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'modal-body-scroll');
        const close = scene.children.list.find((object) => object.type === 'Text' && object.text === 'Закрыть');
        const closeBounds = close?.getBounds() ?? null;
        const closeZone = scene.children.list.find((object) => object.type === 'Zone' && object.input && object.depth > 1000
            && closeBounds
            && object.getBounds().contains?.(closeBounds.centerX, closeBounds.centerY));
        return {
            title: titleObject?.text ?? '',
            titleTruncated: titleObject?.getData('truncated') === true,
            titleBounds: titleObject?.getBounds() ?? null,
            bodyFullText: body?.getData('fullText') ?? '',
            bodyBounds: body?.getBounds() ?? null,
            zoneBounds: zone?.getBounds() ?? null,
            closeBounds,
            closeZone: closeZone?.getBounds() ?? null,
            inputEnabled: scene.inputEnabled,
            modalOpen: scene.modalOpen,
            metrics: window.__WORD_CROSS_DIAGNOSTICS__?.modalBodyScroll ?? null,
        };
    }, { title: LONG_MODAL_TITLE, text: LONG_MODAL_TEXT });
    check(modal.title === LONG_MODAL_TITLE && !modal.titleTruncated, `${spec.name}: long modal title was truncated`);
    check(modal.bodyFullText === LONG_MODAL_TEXT, `${spec.name}: modal body lost fullText`);
    check(modal.metrics?.scrollable && modal.metrics.maxOffset > 0, `${spec.name}: modal body is not scrollable`);
    check(modal.inputEnabled === false && modal.modalOpen === true, `${spec.name}: modal did not suppress input`);
    check(modal.zoneBounds && modal.closeBounds && modal.closeZone, `${spec.name}: modal geometry missing`);
    check(modal.zoneBounds.y + modal.zoneBounds.height <= modal.closeBounds.y - modal.closeBounds.height / 2 - 8,
        `${spec.name}: modal body overlaps close action`);
    check(modal.titleBounds.y + modal.titleBounds.height <= modal.zoneBounds.y, `${spec.name}: modal title overlaps body`);
    const bodyHit = await namedHit(page, 'modal-body-scroll');
    check(bodyHit, `${spec.name}: modal scroll target missing`);
    await screenshot(page, `modal-long-${spec.name}.png`);
    await page.mouse.move(bodyHit.css.x, bodyHit.css.y);
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(100);
    const modalWheel = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__?.modalBodyScroll ?? null);
    check(modalWheel && modalWheel.offset > 0, `${spec.name}: real wheel did not scroll modal body`);
    const modalBottom = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'modal-body-scroll');
        zone.emit('wheel', null, 0, 99999);
        const body = scene.children.list.find((object) => object.name === 'modal-body-scroll-text');
        const diagnostics = window.__WORD_CROSS_DIAGNOSTICS__?.modalBodyScroll ?? null;
        return {
            diagnostics,
            bodyBottom: body.y + body.height,
            zoneBottom: zone.getBounds().y + zone.getBounds().height,
        };
    });
    check(modalBottom.diagnostics?.offset === modalBottom.diagnostics?.maxOffset
        && Math.abs(modalBottom.bodyBottom - modalBottom.zoneBottom) <= 1,
    `${spec.name}: modal bottom marker is not reachable`);
    const beforeBlockedInput = await page.evaluate(() => JSON.stringify(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').model.getState()));
    await dispatchPhysicalKey(page, 'ф', 'KeyA', 65);
    const keyboardZone = await namedHit(page, 'keyboard-key:Й');
    if (keyboardZone) await clickPoint(page, keyboardZone.css);
    const afterBlockedInput = await page.evaluate(() => JSON.stringify(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').model.getState()));
    check(beforeBlockedInput === afterBlockedInput, `${spec.name}: keyboard/pointer input leaked through modal blocker`);
    const closeZone = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const close = scene.children.list.find((object) => object.type === 'Text' && object.text === 'Закрыть');
        const bounds = close.getBounds();
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.input && object.depth > 1000
            && object.getBounds().contains(bounds.centerX, bounds.centerY));
        const canvas = scene.game.canvas.getBoundingClientRect();
        const b = zone.getBounds();
        return {
            x: canvas.left + (b.x + b.width / 2) * canvas.width / scene.scale.gameSize.width,
            y: canvas.top + (b.y + b.height / 2) * canvas.height / scene.scale.gameSize.height,
        };
    });
    await clickPoint(page, closeZone);
    const modalClosed = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return {
            modalOpen: scene.modalOpen,
            inputEnabled: scene.inputEnabled,
            modalObjects: scene.modalObjects.length,
            bodyZones: scene.children.list.filter((object) => object.type === 'Zone' && object.name === 'modal-body-scroll').length,
        };
    });
    check(!modalClosed.modalOpen && modalClosed.inputEnabled && modalClosed.modalObjects === 0 && modalClosed.bodyZones === 0,
        `${spec.name}: closing modal left input or interactive layers behind`);

    // Production longest Fact plus a synthetic body beyond the current pack.
    const factTarget = content.puzzles.find(({ id }) => id === 'culture-synonym-01');
    await seedProfile(page, factTarget.order);
    await startPuzzle(page, factTarget.id);
    await page.evaluate((answers) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
        for (let pass = 0; pass < 5; pass += 1) {
            let changed = false;
            for (const answer of answers) {
                scene.model.selectAnswer(answer.id);
                const word = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                for (let index = 0; index < word.length; index += 1) {
                    const cell = scene.model.getState().entries[answer.id][index];
                    if (cell.locked || cell.revealed || cell.correct) continue;
                    scene.model.selectCell(answer.id, index);
                    scene.model.inputLetter(word[index]);
                    changed = true;
                }
            }
            if (!changed) break;
        }
        scene.renderFromModel();
    }, factTarget.answers.map(({ id, answer }) => ({ id, answer })));
    await waitScene(page, 'CrosswordFactScene');
    const fact = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
        const cta = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'fact-next');
        return {
            puzzleId: scene.puzzle.id,
            bodyBounds: scene.bodyBounds,
            metrics: scene.bodyScrollMetrics,
            hintVisible: scene.scrollHint?.visible ?? false,
            hintBounds: scene.scrollHint?.getBounds() ?? null,
            ctaBounds: cta?.getBounds() ?? null,
            ctaY: cta?.y ?? null,
        };
    });
    check(fact.puzzleId === 'culture-synonym-01', `${spec.name}: long production Fact did not open`);
    if (fact.metrics.scrollable) {
        check(fact.metrics.maxOffset > 0 && fact.hintVisible, `${spec.name}: scrollable Fact lost offset/hint`);
    }
    const factHit = await namedHit(page, 'fact-body-scroll', 'CrosswordFactScene');
    const factCtaHit = await namedHit(page, 'fact-next', 'CrosswordFactScene');
    check(factHit && factCtaHit, `${spec.name}: Fact scroll/CTA targets missing`);
    check(factCtaHit.css.width >= 44 && factCtaHit.css.height >= 44, `${spec.name}: Fact CTA below 44 CSS px`);
    let factWheel = 0;
    if (fact.metrics.scrollable) {
        await page.mouse.move(factHit.css.x, factHit.css.y);
        await page.mouse.wheel(0, 600);
        await page.waitForTimeout(100);
        factWheel = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__?.factScrollOffset ?? 0);
        check(factWheel > 0, `${spec.name}: real wheel did not scroll Fact`);
    }
    const syntheticFact = await page.evaluate(({ text }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
        const cta = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'fact-next');
        const before = cta.y;
        scene.bodyText.setText(text);
        scene.setScrollOffset(0);
        const maxOffset = scene.bodyScrollMetrics.maxOffset;
        scene.setScrollOffset(99999);
        return {
            maxOffset,
            offset: scene.scrollOffset,
            contentHeight: scene.bodyText.height,
            bodyBottom: scene.bodyText.y + scene.bodyText.height,
            boundsBottom: scene.bodyBounds.y + scene.bodyBounds.height,
            ctaY: cta.y,
            ctaUnchanged: before === cta.y,
            hintVisible: scene.scrollHint?.visible ?? false,
            finalMarker: scene.bodyText.text.includes('ФИНАЛЬНЫЙ_МАРКЕР_ФАКТА'),
        };
    }, { text: LONG_FACT_TEXT });
    check(syntheticFact.maxOffset > 0 && syntheticFact.offset === syntheticFact.maxOffset,
        `${spec.name}: synthetic Fact cannot reach bottom`);
    check(syntheticFact.finalMarker && Math.abs(syntheticFact.bodyBottom - (syntheticFact.boundsBottom - 18)) <= 1,
        `${spec.name}: synthetic Fact tail is outside the masked viewport`);
    check(syntheticFact.ctaUnchanged && syntheticFact.hintVisible, `${spec.name}: Fact CTA/hint moved or disappeared`);
    await screenshot(page, `fact-long-${spec.name}.png`);

    profileResults.push({
        profile: spec,
        home: {
            lines: home.lines.length,
            extraHeight: home.layout.heroExtraHeight,
            visibleCount: home.layout.visibleCount,
            titleBottom: home.titleBounds.y + home.titleBounds.height,
            statusTop: home.statusBounds.y,
        },
        clue: {
            previewCharacters: clue.previewText.length,
            fullCharacters: clue.fullText.length,
            maxOffset: clue.metrics.maxOffset,
            wheelOffset,
            dragOffset: dragState.offset,
            toggleCss: clueHit.css,
        },
        quote: { totalPages: quotePages.totalPages, uniqueCells: quoteCells.size },
        answer: { cellPage: answer.page, selectedCellVisible: answer.selectedZone, zones: answer.zones.length },
        modal: {
            maxOffset: modal.metrics.maxOffset,
            wheelOffset: modalWheel.offset,
            titleHeight: modal.titleBounds.height,
            bodyViewport: modal.metrics.viewportHeight,
            closeCss: modal.closeZone,
        },
        fact: {
            productionMaxOffset: fact.metrics.maxOffset,
            wheelOffset: factWheel,
            syntheticMaxOffset: syntheticFact.maxOffset,
            ctaY: syntheticFact.ctaY,
        },
        result: 'PASS',
    });
    checks.push(`${spec.name}: Home/clue/quote/answer/modal/Fact stress`);
    await context.close();
}

async function runProductionAutoplay() {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    const page = await context.newPage();
    track(page, 'production-all-13');
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');
    await page.evaluate(({ puzzles }) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        for (const puzzle of puzzles) home.repository.completePuzzle(puzzle.id, { operationId: `bp07-all:${puzzle.id}` });
        for (const mode of ['definition', 'synonym', 'antonym', 'compose']) home.repository.markModeTutorialSeen(mode);
        home.repository.flush();
    }, { puzzles: content.puzzles });

    const seenModes = new Set();
    for (const puzzle of [...content.puzzles].sort((a, b) => a.order - b.order)) {
        await startPuzzle(page, puzzle.id);
        seenModes.add(puzzle.mode);
        const audit = await page.evaluate(({ definition }) => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
            const labels = [];
            const fullClues = [];
            for (const answer of definition.answers) {
                scene.cluePanel.expanded = false;
                scene.cluePanel.render(answer);
                const label = scene.cluePanel.objects.find((object) => object.text === 'Вопрос:' || object.text === 'Загадка:');
                const body = scene.cluePanel.objects.find((object) => object.name === 'clue-body');
                labels.push(label?.text ?? null);
                fullClues.push(body?.getData('fullText') ?? null);
                const toggle = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'clue-expand');
                if (toggle) {
                    scene.cluePanel.expanded = true;
                    scene.cluePanel.render(answer);
                    const expandedBody = scene.cluePanel.objects.find((object) => object.name === 'clue-body');
                    if (expandedBody?.getData('fullText') !== answer.clue) fullClues.push(`expanded-mismatch:${answer.id}`);
                }
            }
            scene.renderFromModel();
            const renderedText = scene.children.list.filter((object) => object.type === 'Text').map((object) => String(object.text));
            const diagnostics = JSON.stringify(window.__WORD_CROSS_DIAGNOSTICS__ ?? {});
            const leakedAnswers = definition.answers
                .map(({ answer }) => answer.toUpperCase().replaceAll('Ё', 'Е'))
                .filter((answer) => renderedText.includes(answer) || diagnostics.includes(answer));
            return {
                labels,
                fullClues,
                leakedAnswers,
                mode: definition.mode,
                answerCount: definition.answers.length,
                quoteCells: scene.quoteView.objects.filter((object) => object.name?.startsWith('quote-cell:')).length,
            };
        }, { definition: puzzle });
        const expectedLabels = puzzle.answers.map((answer) => answer.type === 'compose' ? 'Загадка:' : 'Вопрос:');
        check(JSON.stringify(audit.labels) === JSON.stringify(expectedLabels), `${puzzle.id}: mode labels/colon mismatch`);
        check(audit.fullClues.every((clue, index) => clue === puzzle.answers[index].clue), `${puzzle.id}: clue full text missing`);
        check(audit.leakedAnswers.length === 0, `${puzzle.id}: expected answer exposed before completion: ${audit.leakedAnswers.join(',')}`);

        if (puzzle.id === 'science-definition-01') {
            await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                scene.selectAnswer('a5');
            });
            let guard = 0;
            const pagerHistory = [];
            while (!await namedHit(page, 'answer-cell:a5:9')) {
                const tap = await tapNamed(page, 'answer-cell-next:a5');
                guard += 1;
                pagerHistory.push(await page.evaluate(() => {
                    const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                    return {
                        cellPage: scene.answerRowsView.cellPageByAnswer.get('a5'),
                        selected: scene.model.getState().selectedAnswerId,
                        index: scene.model.getState().selectedLetterIndex,
                        cells: scene.children.list.filter((object) => object.name?.startsWith('answer-cell:a5:')).map((object) => object.name),
                        zoneExists: scene.children.list.some((object) => object.name === 'answer-cell-next:a5'),
                        inputEnabled: scene.inputEnabled,
                        modalOpen: scene.modalOpen,
                        tutorial: Boolean(scene.modeTutorialCard),
                        activeScenes: scene.game.scene.getScenes(true).map((active) => active.scene.key),
                        hitsAtPager: (() => {
                            const zone = scene.children.list.find((object) => object.name === 'answer-cell-next:a5');
                            if (!zone) return [];
                            const bounds = zone.getBounds();
                            return scene.game.scene.getScenes(true).flatMap((active) => active.children.list
                                .filter((object) => object.input && object.getBounds?.().contains(bounds.centerX, bounds.centerY))
                                .map((object) => ({ scene: active.scene.key, name: object.name, depth: object.depth })));
                        })(),
                    };
                }));
                pagerHistory[pagerHistory.length - 1].tap = tap.css;
                check(guard <= 5, `science-definition-01 cell pager did not reach last cell: ${JSON.stringify(pagerHistory)}`);
            }
            const cellHit = await tapNamed(page, 'answer-cell:a5:9');
            const selected = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').model.getState().selectedLetterIndex);
            check(selected === 9, 'science-definition-01 last cell tap did not select index 9');
            checks.push(`science-definition-01: 10-letter answer pager via real pointer, cell hit ${cellHit.css.width.toFixed(1)}x${cellHit.css.height.toFixed(1)} CSS px`);
        }

        await page.evaluate((answers) => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
            if (scene.modeTutorialCard) scene.closeModeTutorial();
            for (let pass = 0; pass < 5; pass += 1) {
                let changed = false;
                for (const answer of answers) {
                    scene.model.selectAnswer(answer.id);
                    const word = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                    for (let index = 0; index < word.length; index += 1) {
                        const cell = scene.model.getState().entries[answer.id][index];
                        if (cell.locked || cell.revealed || cell.correct) continue;
                        scene.model.selectCell(answer.id, index);
                        scene.model.inputLetter(word[index]);
                        changed = true;
                    }
                }
                if (!changed) break;
            }
            scene.renderFromModel();
        }, puzzle.answers.map(({ id, answer }) => ({ id, answer })));
        await waitScene(page, 'CrosswordFactScene');
        const fact = await page.evaluate(() => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
            return {
                puzzleId: scene.puzzle.id,
                bodyText: scene.bodyText.text,
                maxOffset: scene.bodyScrollMetrics.maxOffset,
                ctaExists: scene.children.list.some((object) => object.type === 'Zone' && object.name === 'fact-next'),
            };
        });
        check(fact.puzzleId === puzzle.id && fact.ctaExists && fact.bodyText.includes('ИНТЕРЕСНЫЙ ФАКТ'),
            `${puzzle.id}: completion did not reach a valid Fact`);
        productionResults.push({
            id: puzzle.id,
            mode: puzzle.mode,
            answers: puzzle.answers.length,
            quoteCells: audit.quoteCells,
            factMaxOffset: fact.maxOffset,
            result: 'PASS',
        });
        checks.push(`${puzzle.id}: ${puzzle.mode} autoplay/Fact/no answer leak`);
    }
    check(productionResults.length === content.puzzles.length && new Set(productionResults.map(({ id }) => id)).size === content.puzzles.length,
        `Not all ${content.puzzles.length} production puzzles completed`);
    check(seenModes.size === 4, `Not all four modes exercised: ${[...seenModes].join(',')}`);
    await screenshot(page, `production-all-${content.puzzles.length}-final-fact-390x844.png`);
    await context.close();
}

try {
    const profiles = [
        { name: '360x640', width: 360, height: 640, dpr: 1 },
        { name: '390x844', width: 390, height: 844, dpr: 1 },
        { name: '390x844-dpr2', width: 390, height: 844, dpr: 2 },
        { name: '430x932', width: 430, height: 932, dpr: 1 },
        { name: '596x1280', width: 596, height: 1280, dpr: 1 },
        { name: '1440x1000', width: 1440, height: 1000, dpr: 1 },
    ];
    if (process.env.BP07_PRODUCTION_ONLY !== '1') {
        for (const profile of profiles) await runStressProfile(profile);
    }
    await runProductionAutoplay();
    const result = {
        generatedAt: new Date().toISOString(),
        implementationSha,
        sourceHead: implementationSha,
        sourceState: 'working tree at evidence run',
        baseUrl,
        result: 'PASS',
        profiles: profileResults,
        production: {
            puzzles: productionResults,
            modes: [...new Set(productionResults.map(({ mode }) => mode))],
            totalAnswers: productionResults.reduce((sum, puzzle) => sum + puzzle.answers, 0),
        },
        checks,
        errors: { pageErrors, consoleErrors, failedRequests, externalRequests },
    };
    check(pageErrors.length === 0, `Browser page errors: ${pageErrors.join(' | ')}`);
    check(consoleErrors.length === 0, `Browser console errors: ${consoleErrors.join(' | ')}`);
    check(failedRequests.length === 0, `Failed requests: ${failedRequests.join(' | ')}`);
    check(externalRequests.length === 0, `External requests: ${externalRequests.join(' | ')}`);
    await fs.writeFile(path.join(evidenceDir, 'browser-matrix.json'), `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify({
        result: result.result,
        profiles: profileResults.map(({ profile, result: status }) => ({ name: profile.name, result: status })),
        productionPuzzles: productionResults.length,
        answers: result.production.totalAnswers,
        checks: checks.length,
        errors: result.errors,
    }, null, 2));
} catch (error) {
    const failure = {
        generatedAt: new Date().toISOString(),
        implementationSha,
        sourceHead: implementationSha,
        sourceState: 'working tree at evidence run',
        baseUrl,
        result: 'FAIL',
        error: error?.stack ?? String(error),
        profiles: profileResults,
        production: productionResults,
        checks,
        errors: { pageErrors, consoleErrors, failedRequests, externalRequests },
    };
    await fs.writeFile(path.join(evidenceDir, 'browser-matrix.json'), `${JSON.stringify(failure, null, 2)}\n`);
    console.error(error);
    process.exitCode = 1;
} finally {
    await browser.close();
}

#!/usr/bin/env node
// Read-only visual/asset audit. Captures rendered surfaces and inventories
// raster objects and text in the actual Phaser display list.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'docs/polish/evidence/visual-audit');
const baseUrl = process.env.VISUAL_AUDIT_BASE_URL ?? 'http://127.0.0.1:3010';
await fs.mkdir(output, { recursive: true });
const puzzles = [...content.puzzles].sort((a, b) => a.order - b.order);
const profiles = [
    { name: '360x640', width: 360, height: 640, touch: true },
    { name: '390x844', width: 390, height: 844, touch: true },
    { name: '430x932', width: 430, height: 932, touch: true },
    { name: '596x1280', width: 596, height: 1280, touch: true },
    { name: '1440x1000', width: 1440, height: 1000, touch: false },
];
const errors = [];
const captures = [];
const inventories = [];
const usage = new Map();
const notes = [];

function watch(page, label) {
    page.on('pageerror', (error) => errors.push(`${label}: pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`${label}: console: ${message.text()}`); });
    page.on('requestfailed', (request) => errors.push(`${label}: requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`));
}
async function waitScene(page, scene) {
    await page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected, scene, { timeout: 20000 });
}
async function waitPuzzle(page, id) {
    await page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene'
        && window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId === expected, id, { timeout: 20000 });
}
async function seedThrough(page, targetOrder, completeAll = false) {
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');
    await page.evaluate(({ targetOrder, completeAll: all }) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        for (const puzzle of home.progression.puzzles) {
            if (!all && puzzle.order >= targetOrder) break;
            home.repository.completePuzzle(puzzle.id, {
                mistakes: 0, timeMs: 1000, statsTimeMs: 1000,
                solvedWords: 0, reward: 0,
                operationId: `visual-audit-seed:${puzzle.id}`,
            });
        }
        for (const mode of ['definition', 'synonym', 'antonym', 'compose']) home.repository.markModeTutorialSeen(mode);
        home.repository.flush();
    }, { targetOrder, completeAll });
    await page.reload({ waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');
}
async function openPuzzle(page, id) {
    await page.evaluate((puzzleId) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        home.scene.start('CrosswordGameScene', { puzzleId });
    }, id);
    await waitPuzzle(page, id);
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
    });
    await page.waitForTimeout(80);
}
async function openFact(page, id, reward = 0) {
    const target = puzzles.find((puzzle) => puzzle.id === id);
    await seedThrough(page, target.order);
    const result = await page.evaluate(({ puzzleId, reward: grantedReward }) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        return home.repository.completePuzzle(puzzleId, { reward: grantedReward, operationId: `visual-audit-fact:${puzzleId}` });
    }, { puzzleId: id, reward });
    await page.evaluate(({ puzzleId, result: completionResult }) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        home.scene.start('CrosswordFactScene', { puzzleId, completionResult });
    }, { puzzleId: id, result });
    await waitScene(page, 'CrosswordFactScene');
    await page.waitForTimeout(80);
}
async function collect(page, label, { screenshot = true } = {}) {
    const data = await page.evaluate((captureLabel) => {
        const game = window.__WORD_CROSS_GAME__;
        const active = game.scene.getScenes(true);
        const canvas = game.canvas.getBoundingClientRect();
        return {
            label: captureLabel,
            diagnostics: { ...window.__WORD_CROSS_DIAGNOSTICS__ },
            canvas: { left: canvas.left, top: canvas.top, width: canvas.width, height: canvas.height },
            textures: game.textures.getTextureKeys().filter((key) => !key.startsWith('__')),
            scenes: active.map((scene) => {
                const logicalWidth = scene.scale.gameSize.width;
                const logicalHeight = scene.scale.gameSize.height;
                const scaleX = canvas.width / logicalWidth;
                const scaleY = canvas.height / logicalHeight;
                const cssScale = Math.min(scaleX, scaleY);
                const objects = scene.children.list.map((object, index) => {
                    const bounds = object.getBounds?.();
                    const base = {
                        index, type: object.type, name: object.name || '', depth: object.depth,
                        visible: object.visible !== false, x: object.x, y: object.y,
                        originX: object.originX, originY: object.originY,
                        displayWidth: object.displayWidth, displayHeight: object.displayHeight,
                        alpha: object.alpha,
                        bounds: bounds ? { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height } : null,
                        css: bounds ? { x: canvas.left + bounds.x * scaleX, y: canvas.top + bounds.y * scaleY,
                            width: bounds.width * scaleX, height: bounds.height * scaleY } : null,
                    };
                    if (object.type === 'Image') {
                        return { ...base, texture: object.texture?.key ?? null,
                            frameWidth: object.frame?.width ?? null, frameHeight: object.frame?.height ?? null,
                            tint: object.isTinted ? object.tintTopLeft : null,
                            scaleX: object.scaleX, scaleY: object.scaleY };
                    }
                    if (object.type === 'Text') {
                        return { ...base, text: String(object.text),
                            font: object.style?.fontSize ?? null, fontFamily: object.style?.fontFamily ?? null,
                            color: object.style?.color ?? null, fontStyle: object.style?.fontStyle ?? null,
                            cssFontPx: (Number.parseFloat(object.style?.fontSize) || 0) * cssScale };
                    }
                    if (object.type === 'Zone') {
                        return { ...base, inputEnabled: Boolean(object.input?.enabled), interactive: Boolean(object.input) };
                    }
                    return base;
                });
                return { key: scene.scene.key, logicalWidth, logicalHeight, cssScale, objects };
            }),
        };
    }, label);
    inventories.push(data);
    const suffix = data.scenes[0]?.key?.replace('Crossword', '').replace('Scene', '').toLowerCase() ?? 'scene';
    if (screenshot) {
        const file = `${label}.png`;
        await page.screenshot({ path: path.join(output, file), fullPage: false });
        captures.push({ label, file, scene: suffix });
    }
    for (const scene of data.scenes) {
        for (const object of scene.objects) {
            if (object.type !== 'Image' || !object.visible || !object.texture) continue;
            if (!usage.has(object.texture)) usage.set(object.texture, []);
            usage.get(object.texture).push({
                surface: label, scene: scene.key, source: [object.frameWidth, object.frameHeight],
                display: [Number(object.displayWidth?.toFixed?.(2)), Number(object.displayHeight?.toFixed?.(2))],
                position: [Number(object.x?.toFixed?.(2)), Number(object.y?.toFixed?.(2))],
                tint: object.tint, alpha: object.alpha,
            });
        }
    }
    return data;
}
function summarizeInventory(data) {
    return data.scenes.map((scene) => ({
        key: scene.key,
        canvas: [scene.logicalWidth, scene.logicalHeight],
        cssScale: scene.cssScale,
        images: scene.objects.filter((o) => o.type === 'Image' && o.visible).map((o) => ({
            key: o.texture, source: [o.frameWidth, o.frameHeight],
            display: [o.displayWidth, o.displayHeight], x: o.x, y: o.y, tint: o.tint,
        })),
        texts: scene.objects.filter((o) => o.type === 'Text' && o.visible).map((o) => ({
            name: o.name, text: o.text, font: o.font, cssFontPx: o.cssFontPx, color: o.color,
            x: o.x, y: o.y, width: o.displayWidth, height: o.displayHeight,
            bounds: o.bounds, css: o.css,
        })),
        zones: scene.objects.filter((o) => o.type === 'Zone' && o.visible && o.name).map((o) => ({
            name: o.name, logical: o.bounds, css: o.css, depth: o.depth,
        })),
    }));
}
const summaries = [];
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH ?? '/tmp/chromium' });
try {
    for (const profile of profiles) {
        const context = await browser.newContext({
            viewport: { width: profile.width, height: profile.height },
            deviceScaleFactor: 1,
            hasTouch: profile.touch,
            isMobile: profile.touch,
        });
        const page = await context.newPage();
        watch(page, profile.name);
        await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await waitScene(page, 'CrosswordHomeScene');
        let data = await collect(page, `home-initial-${profile.name}`, { screenshot: profile.name === '390x844' });
        summaries.push({ surface: `home-initial-${profile.name}`, scenes: summarizeInventory(data) });

        // Home's actual completed/locked/current presentation and utility surfaces.
        if (profile.name === '390x844') {
            await seedThrough(page, 5);
            data = await collect(page, 'home-completed-390x844');
            summaries.push({ surface: 'home-completed-390x844', scenes: summarizeInventory(data) });
            for (const [method, name] of [['openSettings', 'settings'], ['openStatistics', 'statistics'], ['openShop', 'shop']]) {
                await page.evaluate((method) => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene')[method](), method);
                await page.waitForTimeout(80);
                data = await collect(page, `home-${name}-390x844`);
                summaries.push({ surface: `home-${name}-390x844`, scenes: summarizeInventory(data) });
                await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').closeUtilityModal());
            }
        }

        // All production modes and lock variants in their normal rendered state.
        if (profile.name === '390x844') {
            // Representative raster states: base, question, double and
            // double-question locks. Other puzzles reuse these constructions.
            const representatives = ['tutorial_ru', 'history-definition-01', 'science-definition-01', 'science-definition-02'];
            for (const puzzleId of representatives) {
                const puzzle = puzzles.find(({ id }) => id === puzzleId);
                await seedThrough(page, puzzle.order);
                await openPuzzle(page, puzzle.id);
                data = await collect(page, `game-${puzzle.id}-390x844`, { screenshot: true });
                summaries.push({ surface: `game-${puzzle.id}-390x844`, scenes: summarizeInventory(data) });
            }

            // Composite state sheet: correct, wrong, hint-revealed, and 50/50.
            await seedThrough(page, 3);
            await openPuzzle(page, 'science-definition-01');
            const statePuzzle = puzzles.find(({ id }) => id === 'science-definition-01');
            const stateAnswer = statePuzzle.answers.find(({ id }) => id === 'a2').answer;
            await page.evaluate(({ expected }) => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                // A wrong editable cell, a normally correct cell, and a
                // hint-revealed cell exercise distinct fills, borders, markers,
                // quote cells, and keyboard states.
                scene.model.selectCell('a2', 0);
                scene.model.inputLetter('А');
                scene.model.selectCell('a2', 1);
                scene.model.inputLetter(expected[1]);
                scene.model.revealCell('a2', 2);
                scene.model.applyFiftyFifty('a2');
                scene.renderFromModel();
            }, { expected: stateAnswer });
            await page.waitForTimeout(80);
            data = await collect(page, 'game-states-390x844');
            summaries.push({ surface: 'game-states-390x844', scenes: summarizeInventory(data) });

            await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                scene.showInfoModal('Визуальный аудит', 'Проверка модальной панели, прокрутки и состояния кнопок.');
            });
            await page.waitForTimeout(80);
            data = await collect(page, 'game-modal-390x844');
            summaries.push({ surface: 'game-modal-390x844', scenes: summarizeInventory(data) });
            await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').closeModal());
        }

        if (profile.name === '1440x1000') {
            await seedThrough(page, 1);
            await openPuzzle(page, 'nature-definition-01');
            data = await collect(page, 'game-desktop-1440x1000');
            summaries.push({ surface: 'game-desktop-1440x1000', scenes: summarizeInventory(data) });
            await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').toggleKeyboard(false));
            await page.waitForTimeout(80);
            data = await collect(page, 'game-keyboard-hidden-desktop-1440x1000');
            summaries.push({ surface: 'game-keyboard-hidden-desktop-1440x1000', scenes: summarizeInventory(data) });
        }

        // Compact geometry on each profile; screenshots retained for the two extremes.
        if (profile.name !== '390x844') {
            await seedThrough(page, 1);
            await openPuzzle(page, 'nature-definition-01');
            data = await collect(page, `game-${profile.name}`, { screenshot: ['360x640', '1440x1000'].includes(profile.name) });
            summaries.push({ surface: `game-${profile.name}`, scenes: summarizeInventory(data) });
        }

        if (['360x640', '390x844'].includes(profile.name)) {
            await openFact(page, 'culture-synonym-01', profile.name === '390x844' ? 10 : 0);
            data = await collect(page, `fact-${profile.name}`);
            summaries.push({ surface: `fact-${profile.name}`, scenes: summarizeInventory(data) });
        }
        await context.close();
    }
} finally {
    await browser.close();
}

const usageObject = Object.fromEntries([...usage.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => [key, {
    useCount: values.length,
    surfaces: [...new Set(values.map((value) => value.surface))],
    variants: values.filter((value, index, all) => all.findIndex((candidate) => JSON.stringify([
        candidate.source, candidate.display, candidate.tint,
    ]) === JSON.stringify([value.source, value.display, value.tint])) === index),
}]));
const report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    baseUrl,
    profiles,
    result: errors.length ? 'FAIL' : 'PASS',
    errors,
    captures,
    rasterUsage: usageObject,
    summaries,
    notes,
};
await fs.writeFile(path.join(output, 'runtime-inventory.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ result: report.result, errors, captures: captures.length,
    rasterKeysUsed: Object.keys(usageObject), output: path.relative(root, output) }, null, 2));
if (errors.length) process.exitCode = 1;

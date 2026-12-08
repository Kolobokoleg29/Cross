#!/usr/bin/env node
// Focused before/after evidence for BP-01/BP-02/BP-03. Presentation probes only.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const phase = process.env.POLISH_PHASE === 'after' ? 'after' : 'before';
const baseUrl = process.env.POLISH_BASE_URL ?? 'http://127.0.0.1:3006';
const runName = process.env.POLISH_RUN_NAME ?? '';
const output = path.join(root, 'docs/polish/evidence/before-after', phase, runName);
await fs.mkdir(output, { recursive: true });

const profiles = [
    { name: '360x640', width: 360, height: 640, dpr: 1 },
    { name: '390x844', width: 390, height: 844, dpr: 1 },
    { name: '390x844-dpr2', width: 390, height: 844, dpr: 2 },
    { name: '430x932', width: 430, height: 932, dpr: 1 },
    { name: '596x1280', width: 596, height: 1280, dpr: 1 },
    { name: '1440x1000', width: 1440, height: 1000, dpr: 1 },
].filter((profile) => !process.env.POLISH_PROFILES || process.env.POLISH_PROFILES.split(',').includes(profile.name));
const puzzles = [...content.puzzles].sort((a, b) => a.order - b.order);
const targetCulture = puzzles.find(({ id }) => id === 'culture-synonym-01');
const targetLongAnswer = puzzles.find(({ id }) => id === 'science-definition-01');
const longestClueAnswer = puzzles.flatMap((puzzle) => puzzle.answers.map((answer) => ({ puzzle, answer })))
    .sort((a, b) => b.answer.clue.length - a.answer.clue.length)[0];

const errors = [];
const screenshots = [];
const zoneReports = [];
const fontReports = [];
const interactionReports = [];
const answerLeakReports = [];

function watch(page, label) {
    page.on('pageerror', (error) => errors.push(`${label}: pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`${label}: console: ${message.text()}`); });
    page.on('requestfailed', (request) => errors.push(`${label}: requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`));
}
async function waitScene(page, scene) {
    await page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected, scene, { timeout: 20000 });
}
async function waitPuzzle(page, id) {
    try {
        await page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene'
            && window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId === expected, id, { timeout: 20000 });
    } catch (error) {
        console.error('waitPuzzle debug', id, await page.evaluate(() => ({
            diagnostics: window.__WORD_CROSS_DIAGNOSTICS__,
            scenes: window.__WORD_CROSS_GAME__?.scene?.getScenes(true).map((scene) => scene.scene.key),
            home: (() => { const home = window.__WORD_CROSS_GAME__?.scene?.getScene('CrosswordHomeScene');
                return home?.progression?.puzzles?.map(({ id, order, unlocked, completed }) => ({ id, order, unlocked, completed })); })(),
        })));
        throw error;
    }
}
async function seedThrough(page, targetId) {
    const target = puzzles.find(({ id }) => id === targetId);
    const seedDebug = await page.evaluate(({ targetOrder }) => {
        const game = window.__WORD_CROSS_GAME__;
        const activeScenes = game.scene.getScenes(true);
        const repositories = new Set();
        for (const scene of activeScenes) {
            if (scene.repository) repositories.add(scene.repository);
            if (scene.progressRepository) repositories.add(scene.progressRepository);
        }
        if (!repositories.size) throw new Error(`No active repository on ${activeScenes.map((scene) => scene.scene.key).join(',')}`);
        const results = [];
        for (const puzzle of [...game.scene.getScene('CrosswordHomeScene').progression.puzzles]) {
            if (puzzle.order >= targetOrder) break;
            for (const repository of repositories) {
                results.push([puzzle.id, repository.completePuzzle(puzzle.id, { operationId: `polish-seed:${puzzle.id}` })]);
            }
        }
        for (const mode of ['definition', 'synonym', 'antonym', 'compose']) {
            for (const repository of repositories) repository.markModeTutorialSeen(mode);
        }
        for (const repository of repositories) repository.flush();
        return { activeScenes: activeScenes.map((scene) => scene.scene.key), results, keys: Object.keys(localStorage), raw: localStorage.getItem('web:cross:save:v1')?.slice(0, 160) };
    }, { targetOrder: target.order });
    if (process.env.POLISH_DEBUG) console.log('seed debug', JSON.stringify(seedDebug));
    await page.reload({ waitUntil: 'networkidle' });
    await waitScene(page, 'CrosswordHomeScene');
    if (process.env.POLISH_DEBUG) console.log('after reload raw', await page.evaluate(() => ({ keys: Object.keys(localStorage), raw: localStorage.getItem('web:cross:save:v1')?.slice(0, 240), backup: localStorage.getItem('web:cross:save:v1:corrupt-backup')?.slice(0, 240) })));
}
async function openPuzzle(page, id) {
    await page.evaluate((puzzleId) => window.__WORD_CROSS_GAME__.scene.start('CrosswordGameScene', { puzzleId }), id);
    await waitPuzzle(page, id);
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
    });
    await page.waitForTimeout(120);
}
async function openFact(page, id) {
    const target = puzzles.find((puzzle) => puzzle.id === id);
    await seedThrough(page, id);
    const completionResult = await page.evaluate((puzzleId) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        return home.repository.completePuzzle(puzzleId, { operationId: `polish-fact:${puzzleId}` });
    }, id);
    await page.evaluate(({ puzzleId, completionResult: result }) => {
        window.__WORD_CROSS_GAME__.scene.start('CrosswordFactScene', { puzzleId, completionResult: result });
    }, { puzzleId: id, completionResult });
    await waitScene(page, 'CrosswordFactScene');
    await page.waitForTimeout(120);
    if (!target) throw new Error(`Unknown Fact puzzle ${id}`);
}

async function zoneCenterCss(page, name) {
    return page.evaluate((zoneName) => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene('CrosswordGameScene');
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === zoneName);
        if (!zone) return null;
        const bounds = zone.getBounds();
        const canvas = game.canvas.getBoundingClientRect();
        const scaleX = canvas.width / scene.scale.gameSize.width;
        const scaleY = canvas.height / scene.scale.gameSize.height;
        return {
            x: canvas.left + (bounds.x + bounds.width / 2) * scaleX,
            y: canvas.top + (bounds.y + bounds.height / 2) * scaleY,
        };
    }, name);
}

async function installCellTapProbe(page) {
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.__polishCellTapProbe) return;
        scene.__polishCellTapProbe = [];
        const original = scene.selectCell.bind(scene);
        scene.selectCell = (...args) => {
            scene.__polishCellTapProbe.push(args);
            return original(...args);
        };
    });
}

async function tapAnswerZone(page, name) {
    const center = await zoneCenterCss(page, name);
    if (!center) return { name, found: false };
    const before = await page.evaluate((zoneName) => {
        const [, answerId, letterIndex] = zoneName.match(/^answer-cell:([^:]+):(\d+)$/) ?? [];
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const cell = answerId ? scene.model?.getState?.().entries?.[answerId]?.[Number(letterIndex)] : null;
        return { editable: cell ? !cell.locked && !cell.revealed : null };
    }, name);
    const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
    if (touch) {
        await page.touchscreen.tap(center.x, center.y);
    } else {
        // Move first, let Phaser refresh its hit test, then press/release.
        await page.mouse.move(center.x, center.y);
        await page.waitForTimeout(40);
        await page.mouse.down();
        await page.waitForTimeout(40);
        await page.mouse.up();
    }
    await page.waitForTimeout(90);
    const result = await page.evaluate((zoneName) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const calls = scene.__polishCellTapProbe?.splice(0) ?? [];
        const state = scene.model?.getState?.();
        return { name: zoneName, found: true, calls, selectedAnswerId: state?.selectedAnswerId ?? null,
            selectedLetterIndex: state?.selectedLetterIndex ?? null };
    }, name);
    return { ...result, editable: before.editable };
}

async function probeAnswerCells(page, label) {
    await installCellTapProbe(page);
    const records = [];
    const names = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return scene.children.list.filter((object) => object.type === 'Zone' && /^answer-cell:[^:]+:\d+$/.test(object.name))
            .map((object) => object.name);
    });
    for (const name of names) records.push(await tapAnswerZone(page, name));
    const nextName = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return scene.children.list.find((object) => object.type === 'Zone' && /^answer-cell-next:/.test(object.name))?.name ?? null;
    });
    if (nextName) {
        records.push(await tapAnswerZone(page, nextName));
        const nextPageNames = await page.evaluate(() => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
            return scene.children.list.filter((object) => object.type === 'Zone' && /^answer-cell:[^:]+:\d+$/.test(object.name))
                .map((object) => object.name);
        });
        for (const name of nextPageNames) records.push(await tapAnswerZone(page, name));
    }
    interactionReports.push({ label, records });
}


async function scanAnswerLeaks(page, puzzle, label) {
    const expectedAnswers = puzzle.answers.map(({ answer }) => answer);
    const leaks = await page.evaluate((answers) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const visible = scene.children.list.filter((object) => object.type === 'Text' && object.visible !== false)
            .map((object) => String(object.text));
        const found = [];
        const visit = (value, path, answer) => {
            if (typeof value === 'string' && value.toLocaleUpperCase('ru-RU') === answer) {
                found.push({ answer, path });
            } else if (value && typeof value === 'object') {
                for (const [key, child] of Object.entries(value)) visit(child, `${path}.${key}`, answer);
            }
        };
        for (const answerValue of answers) {
            const answer = String(answerValue).toLocaleUpperCase('ru-RU');
            for (const [index, text] of visible.entries()) {
                if (text.toLocaleUpperCase('ru-RU') === answer) found.push({ answer, text, index });
            }
            visit(window.__WORD_CROSS_DIAGNOSTICS__ ?? {}, 'diagnostics', answer);
        }
        return found;
    }, expectedAnswers);
    answerLeakReports.push({ label, puzzleId: puzzle.id, leaks });
    if (leaks.length) errors.push(`${label}: expected answer text exposed: ${JSON.stringify(leaks)}`);
}

async function screenshot(page, name, metadata = {}) {
    await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: false });
    screenshots.push({ file: `${name}.png`, ...metadata });
}
async function collect(page, name, metadata = {}) {
    const report = await page.evaluate(() => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene(window.__WORD_CROSS_DIAGNOSTICS__.scene);
        const canvas = game.canvas.getBoundingClientRect();
        const logicalWidth = scene.scale.gameSize.width;
        const logicalHeight = scene.scale.gameSize.height;
        const scaleX = canvas.width / logicalWidth;
        const scaleY = canvas.height / logicalHeight;
        const zones = scene.children.list.filter((object) => object.type === 'Zone' && object.input).map((object) => {
            const b = object.getBounds();
            return {
                name: object.name || '(anonymous)',
                logical: { x: +b.x.toFixed(2), y: +b.y.toFixed(2), width: +b.width.toFixed(2), height: +b.height.toFixed(2) },
                css: { x: +(canvas.left + b.x * scaleX).toFixed(2), y: +(canvas.top + b.y * scaleY).toFixed(2),
                    width: +(b.width * scaleX).toFixed(2), height: +(b.height * scaleY).toFixed(2) },
            };
        });
        const fonts = scene.children.list.filter((object) => object.type === 'Text').map((object) => {
            const raw = String(object.style?.fontSize ?? '');
            const logical = Number.parseFloat(raw) || 0;
            return { text: object.text, logicalFontPx: logical, cssFontPx: +(logical * Math.min(scaleX, scaleY)).toFixed(2),
                x: +object.x.toFixed(2), y: +object.y.toFixed(2), visible: object.visible !== false };
        });
        return { scene: scene.scene.key, canvas: { width: canvas.width, height: canvas.height, logicalWidth, logicalHeight }, zones, fonts };
    });
    zoneReports.push({ name, ...metadata, canvas: report.canvas, zones: report.zones });
    fontReports.push({ name, ...metadata, scene: report.scene, fonts: report.fonts });
}

let launchOptions = { headless: true };
try {
    const { default: lambdaChromium } = await import('@sparticuz/chromium');
    launchOptions = { headless: true, args: lambdaChromium.args, executablePath: await lambdaChromium.executablePath() };
} catch {
    if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
}
const browser = await chromium.launch(launchOptions);
try {
    for (const profile of profiles) {
        const context = await browser.newContext({
            viewport: { width: profile.width, height: profile.height },
            deviceScaleFactor: profile.dpr,
            hasTouch: profile.width <= 600,
        });
        const page = await context.newPage();
        watch(page, profile.name);
        await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await waitScene(page, 'CrosswordHomeScene');
        await screenshot(page, `home-${profile.name}`, { profile, state: 'Home' });
        await openPuzzle(page, 'tutorial_ru');
        await screenshot(page, `game-tutorial-${profile.name}`, { profile, puzzleId: 'tutorial_ru', state: 'Game tutorial' });
        await collect(page, `game-tutorial-${profile.name}`, { profile, puzzleId: 'tutorial_ru', state: 'Game tutorial' });
        await probeAnswerCells(page, `tutorial-${profile.name}`);
        await scanAnswerLeaks(page, puzzles.find(({ id }) => id === 'tutorial_ru'), `tutorial-${profile.name}`);

        if (['360x640', '430x932', '596x1280'].includes(profile.name)) {
            await seedThrough(page, targetCulture.id);
            await openPuzzle(page, targetCulture.id);
            await screenshot(page, `game-culture-synonym-${profile.name}`, { profile, puzzleId: targetCulture.id, state: 'max-row quote' });
            await collect(page, `game-culture-synonym-${profile.name}`, { profile, puzzleId: targetCulture.id, state: 'max-row quote' });
            await scanAnswerLeaks(page, targetCulture, `culture-synonym-${profile.name}`);
        }

        if (['430x932', '596x1280'].includes(profile.name)) {
            await seedThrough(page, targetLongAnswer.id);
            await openPuzzle(page, targetLongAnswer.id);
            const longest = targetLongAnswer.answers.map((answer) => ({ id: answer.id, length: answer.answer.length }))
                .sort((a, b) => b.length - a.length)[0];
            await page.evaluate((answerId) => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                scene.selectAnswer(answerId);
            }, longest.id);
            await page.waitForTimeout(100);
            await screenshot(page, `game-long-answer-${profile.name}`, { profile, puzzleId: targetLongAnswer.id, answerId: longest.id, state: 'long answer' });
            await collect(page, `game-long-answer-${profile.name}`, { profile, puzzleId: targetLongAnswer.id, answerId: longest.id, state: 'long answer' });
            await probeAnswerCells(page, `long-answer-${profile.name}`);
            await scanAnswerLeaks(page, targetLongAnswer, `long-answer-${profile.name}`);
        }

        if (['360x640', '430x932'].includes(profile.name)) {
            await seedThrough(page, longestClueAnswer.puzzle.id);
            await openPuzzle(page, longestClueAnswer.puzzle.id);
            await page.evaluate((answerId) => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                scene.selectAnswer(answerId);
            }, longestClueAnswer.answer.id);
            await page.waitForTimeout(100);
            const hasToggle = await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'clue-expand');
                if (!zone) return false;
                zone.emit('pointerup');
                return true;
            });
            await page.waitForTimeout(100);
            await screenshot(page, `game-expanded-clue-${profile.name}`, { profile, puzzleId: longestClueAnswer.puzzle.id,
                answerId: longestClueAnswer.answer.id, clueLength: longestClueAnswer.answer.clue.length, expanded: hasToggle });
            await collect(page, `game-expanded-clue-${profile.name}`, { profile, puzzleId: longestClueAnswer.puzzle.id,
                answerId: longestClueAnswer.answer.id, expanded: hasToggle });
        }

        if (['360x640', '390x844', '430x932'].includes(profile.name)) {
            await openFact(page, targetCulture.id);
            await screenshot(page, `fact-long-${profile.name}`, { profile, puzzleId: targetCulture.id, state: 'Fact long content' });
            await collect(page, `fact-long-${profile.name}`, { profile, puzzleId: targetCulture.id, state: 'Fact long content' });
        }
        await context.close();
    }
} finally {
    await browser.close();
}

const report = {
    schemaVersion: 1,
    phase,
    baseUrl,
    result: errors.length ? 'FAIL' : 'PASS',
    longestClue: { puzzleId: longestClueAnswer.puzzle.id, answerId: longestClueAnswer.answer.id, length: longestClueAnswer.answer.clue.length },
    screenshots,
    zoneReports: zoneReports.map((entry) => ({ file: `zones-${entry.name}.json`, profile: entry.profile, puzzleId: entry.puzzleId ?? null, state: entry.state })),
    fontReports: fontReports.map((entry) => ({ file: `fonts-${entry.name}.json`, profile: entry.profile, puzzleId: entry.puzzleId ?? null, state: entry.state })),
    interactionReports: interactionReports.map((entry) => ({ file: `interactions-${entry.label}.json`, label: entry.label, taps: entry.records.length })),
    answerLeakReports: answerLeakReports.map((entry) => ({ file: `answer-leaks-${entry.label}.json`, label: entry.label, leaks: entry.leaks.length })),
    errors,
};
for (const entry of answerLeakReports) {
    await fs.writeFile(path.join(output, `answer-leaks-${entry.label}.json`), `${JSON.stringify(entry, null, 2)}\n`);
}
for (const entry of interactionReports) {
    await fs.writeFile(path.join(output, `interactions-${entry.label}.json`), `${JSON.stringify(entry, null, 2)}\n`);
}
for (const entry of zoneReports) {
    await fs.writeFile(path.join(output, `zones-${entry.name}.json`), `${JSON.stringify(entry, null, 2)}\n`);
}
for (const entry of fontReports) {
    await fs.writeFile(path.join(output, `fonts-${entry.name}.json`), `${JSON.stringify(entry, null, 2)}\n`);
}
await fs.writeFile(path.join(output, 'capture-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ result: report.result, phase, output, screenshots: screenshots.length, zoneReports: zoneReports.length, errors }, null, 2));
if (errors.length) process.exitCode = 1;
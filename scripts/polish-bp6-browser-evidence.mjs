#!/usr/bin/env node
// BP-06 Home hierarchy, contextual CTA, touch targets, modal blockers, persistence.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const phase = process.env.POLISH_PHASE === 'after' ? 'after' : 'before';
const strict = phase === 'after';
const baseUrl = process.env.POLISH_BASE_URL ?? 'http://127.0.0.1:3009';
const output = path.join(root, 'docs/polish/evidence/bp06', phase);
await fs.mkdir(output, { recursive: true });
const puzzles = [...content.puzzles].sort((a, b) => a.order - b.order);
const profiles = [
    { name: '360x640', width: 360, height: 640, dpr: 1 },
    { name: '390x844', width: 390, height: 844, dpr: 1 },
    { name: '390x844-dpr2', width: 390, height: 844, dpr: 2 },
    { name: '430x932', width: 430, height: 932, dpr: 1 },
    { name: '596x1280', width: 596, height: 1280, dpr: 1 },
    { name: '1440x1000', width: 1440, height: 1000, dpr: 1 },
].filter((profile) => !process.env.POLISH_PROFILES || process.env.POLISH_PROFILES.split(',').includes(profile.name));
const errors = [];
const states = [];
const audits = [];
const zoneReports = [];
const fontReports = [];

function watch(page, label) {
    page.on('pageerror', (error) => errors.push(`${label}: pageerror: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`${label}: console: ${message.text()}`); });
    page.on('requestfailed', (request) => errors.push(`${label}: requestfailed: ${request.url()} ${request.failure()?.errorText ?? ''}`));
}
async function waitHome(page) {
    await page.waitForFunction(() => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordHomeScene', null, { timeout: 30000 });
}
async function screenshot(page, name) {
    await page.screenshot({ path: path.join(output, `${name}.png`), fullPage: false });
}
async function collect(page, name) {
    const report = await page.evaluate(() => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene('CrosswordHomeScene');
        const canvas = game.canvas.getBoundingClientRect();
        const logicalWidth = scene.scale.gameSize.width;
        const logicalHeight = scene.scale.gameSize.height;
        const scaleX = canvas.width / logicalWidth;
        const scaleY = canvas.height / logicalHeight;
        const cssScale = Math.min(scaleX, scaleY);
        const zones = scene.children.list.filter((object) => object.type === 'Zone' && object.input).map((object) => {
            const b = object.getBounds();
            return {
                name: object.name || '(anonymous)', depth: object.depth,
                logical: { x: +b.x.toFixed(2), y: +b.y.toFixed(2), width: +b.width.toFixed(2), height: +b.height.toFixed(2) },
                css: { x: +(canvas.left + b.x * scaleX).toFixed(2), y: +(canvas.top + b.y * scaleY).toFixed(2),
                    width: +(b.width * scaleX).toFixed(2), height: +(b.height * scaleY).toFixed(2) },
            };
        });
        const fonts = scene.children.list.filter((object) => object.type === 'Text').map((object) => {
            const logicalFontPx = Number.parseFloat(String(object.style?.fontSize ?? '')) || 0;
            const b = object.getBounds();
            return {
                name: object.name || '', text: String(object.text), depth: object.depth,
                logicalFontPx, cssFontPx: +(logicalFontPx * cssScale).toFixed(2),
                logicalWidth: +object.width.toFixed(2), logicalHeight: +object.height.toFixed(2),
                x: +object.x.toFixed(2), y: +object.y.toFixed(2), visible: object.visible !== false,
                css: { x: +(canvas.left + b.x * scaleX).toFixed(2), y: +(canvas.top + b.y * scaleY).toFixed(2),
                    width: +(b.width * scaleX).toFixed(2), height: +(b.height * scaleY).toFixed(2) },
            };
        });
        return { logicalWidth, logicalHeight, canvas: { width: canvas.width, height: canvas.height }, zones, fonts };
    });
    zoneReports.push({ name, zones: report.zones });
    fontReports.push({ name, fonts: report.fonts });
    return report;
}
function intersection(a, b) {
    const x = Math.min(a.css.x + a.css.width, b.css.x + b.css.width) - Math.max(a.css.x, b.css.x);
    const y = Math.min(a.css.y + a.css.height, b.css.y + b.css.height) - Math.max(a.css.y, b.css.y);
    return x > 0.2 && y > 0.2 ? { x: +x.toFixed(2), y: +y.toFixed(2), area: +(x * y).toFixed(2) } : null;
}
function audit(name, report, scope = 'home') {
    const inScope = (object) => scope === 'modal' ? object.depth >= 1000 : object.depth < 1000;
    const named = report.zones.filter((zone) => inScope(zone) && zone.name !== '(anonymous)');
    const undersized = named.filter(({ css }) => css.width < 43.9 || css.height < 43.9);
    const overlaps = [];
    for (let index = 0; index < named.length; index += 1) {
        for (const other of named.slice(index + 1)) {
            const hit = intersection(named[index], other);
            if (hit) overlaps.push({ a: named[index].name, b: other.name, ...hit });
        }
    }
    const visibleFonts = report.fonts.filter((font) => inScope(font) && font.visible);
    const smallFonts = visibleFonts.filter(({ cssFontPx }) => cssFontPx > 0 && cssFontPx < 11.9);
    const textOverlaps = [];
    const textBoxes = visibleFonts.filter(({ text, css }) => String(text).trim() && css.width > 0 && css.height > 0);
    for (let index = 0; index < textBoxes.length; index += 1) {
        for (const other of textBoxes.slice(index + 1)) {
            const hit = intersection(textBoxes[index], other);
            if (hit) textOverlaps.push({ a: textBoxes[index].name || textBoxes[index].text, b: other.name || other.text, ...hit });
        }
    }
    const listViolations = scope === 'home' ? visibleFonts.filter(({ name: fontName, cssFontPx }) =>
        (fontName.startsWith('home-list-title:') && cssFontPx < 13.9)
        || (fontName.startsWith('home-list-detail:') && cssFontPx < 11.9)) : [];
    const cta = visibleFonts.find(({ name: fontName }) => fontName === 'home-cta');
    const ctaViolation = cta && cta.cssFontPx < 15.9 ? [cta] : [];
    const blockerCount = scope === 'modal' ? report.zones.filter((zone) => zone.depth >= 900 && zone.depth < 1000).length : 0;
    const result = { name, scope, zones: named.length, blockerCount, undersized, overlaps, smallFonts, listViolations, ctaViolation, textOverlaps };
    if (strict) {
        for (const zone of undersized) errors.push(`${name}: undersized ${zone.name} ${zone.css.width}x${zone.css.height}`);
        for (const overlap of overlaps) errors.push(`${name}: overlap ${overlap.a}/${overlap.b}`);
        for (const overlap of textOverlaps) errors.push(`${name}: text overlap ${overlap.a}/${overlap.b} ${overlap.x}x${overlap.y}`);
        for (const font of smallFonts) errors.push(`${name}: small font ${font.cssFontPx} ${font.text}`);
        for (const font of listViolations) errors.push(`${name}: list font ${font.cssFontPx} ${font.text}`);
        for (const font of ctaViolation) errors.push(`${name}: CTA font ${font.cssFontPx}`);
        if (scope === 'modal' && blockerCount === 0) errors.push(`${name}: modal blocker missing`);
    }
    audits.push(result);
    return result;
}
async function resetHome(page) {
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await waitHome(page);
}
async function saveTutorialAttempt(page) {
    await page.evaluate(async () => {
        const [{ QuotePuzzleModel }, { getPuzzleById }] = await Promise.all([
            import('/src/game/QuotePuzzleModel.js'), import('/src/data/crossword-content.js'),
        ]);
        const model = new QuotePuzzleModel(getPuzzleById('tutorial_ru'));
        model.selectCell('q1', 0);
        model.inputLetter('А');
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        scene.repository.saveAttempt('tutorial_ru', model.serialize(), { topic: 'tutorial', topicId: 'tutorial' });
        scene.repository.flush();
    });
    await page.reload({ waitUntil: 'networkidle' });
    await waitHome(page);
}
async function completePuzzles(page, count) {
    await page.evaluate((limit) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        for (const puzzle of scene.progression.puzzles) {
            if (puzzle.order >= limit) break;
            scene.repository.completePuzzle(puzzle.id, {
                mistakes: 0, timeMs: 1000, statsTimeMs: 1000, solvedWords: puzzle.answers.length,
                reward: 0, operationId: `bp06-seed:${puzzle.id}`,
            });
        }
        scene.repository.flush();
    }, count);
    await page.reload({ waitUntil: 'networkidle' });
    await waitHome(page);
}
async function rowPoint(page, puzzleId) {
    return page.evaluate((id) => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene('CrosswordHomeScene');
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === `home-level:${id}`);
        if (!zone) return null;
        const b = zone.getBounds();
        const canvas = game.canvas.getBoundingClientRect();
        return {
            x: canvas.left + (b.x + b.width / 2) * canvas.width / scene.scale.gameSize.width,
            y: canvas.top + (b.y + b.height / 2) * canvas.height / scene.scale.gameSize.height,
        };
    }, puzzleId);
}
async function tapRow(page, puzzleId) {
    const point = await rowPoint(page, puzzleId);
    if (!point) return false;
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForTimeout(150);
    return true;
}
async function tapNamed(page, name) {
    return page.evaluate((zoneName) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === zoneName);
        if (!zone) return false;
        zone.emit('pointerup');
        return true;
    }, name);
}
async function ctaLabel(page) {
    return page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        return scene.children.list.find((object) => object.type === 'Text' && object.name === 'home-cta')?.text
            ?? scene.children.list.filter((object) => object.type === 'Text')
                .map((object) => String(object.text)).find((text) => /^(Играть|Продолжить|Повторить|Все пазлы пройдены)( · .+)?$/u.test(text)) ?? null;
    });
}
async function tapPrimaryBehindModal(page) {
    const point = await page.evaluate(() => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene('CrosswordHomeScene');
        const zone = scene.children.list.find((object) => object.type === 'Zone' && object.name === 'home-primary');
        if (!zone) return null;
        const b = zone.getBounds();
        const canvas = game.canvas.getBoundingClientRect();
        return {
            x: canvas.left + (b.x + b.width / 2) * canvas.width / scene.scale.gameSize.width,
            y: canvas.top + (b.y + b.height / 2) * canvas.height / scene.scale.gameSize.height,
        };
    });
    if (!point) return null;
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForTimeout(200);
    return page.evaluate(() => ({
        scene: window.__WORD_CROSS_DIAGNOSTICS__?.scene,
        modalOpen: Boolean(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').modalOpen),
    }));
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
        await waitHome(page);
        await screenshot(page, `home-${profile.name}`);
        const initial = await collect(page, `home-${profile.name}`);
        audit(`home-${profile.name}`, initial);
        const initialLabel = await ctaLabel(page);
        states.push({ profile: profile.name, state: 'initial', label: initialLabel });
        if (strict && initialLabel !== 'Играть · Обучение') errors.push(`${profile.name}: initial CTA ${initialLabel}`);

        if (profile.name === '390x844') {
            await saveTutorialAttempt(page);
            const continueLabel = await ctaLabel(page);
            states.push({ profile: profile.name, state: 'saved-attempt', label: continueLabel });
            if (strict && continueLabel !== 'Продолжить · Обучение') errors.push(`Continue CTA: ${continueLabel}`);
            await screenshot(page, 'home-continue-390x844');

            await resetHome(page);
            await completePuzzles(page, 1);
            const replaySelected = await tapRow(page, 'tutorial_ru');
            const replayLabel = await ctaLabel(page);
            states.push({ profile: profile.name, state: 'completed-selected', selected: replaySelected, label: replayLabel });
            if (strict && (!replaySelected || replayLabel !== 'Повторить · Обучение')) errors.push(`Replay CTA: ${replayLabel}`);
            await screenshot(page, 'home-replay-390x844');

            await resetHome(page);
            const longPuzzle = puzzles.find(({ id }) => id === 'nature-antonym-01');
            await completePuzzles(page, longPuzzle.order);
            const longSelected = await tapRow(page, longPuzzle.id);
            const longState = await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                const texts = scene.children.list.filter((object) => object.type === 'Text');
                return {
                    selectedId: scene.selectedPuzzleId,
                    heroTitle: texts.find((object) => object.name === 'home-hero-title')?.text ?? null,
                    cta: texts.find((object) => object.name === 'home-cta')?.text ?? null,
                };
            });
            states.push({ profile: profile.name, state: 'long-title', selected: longSelected, ...longState });
            if (strict && (!longSelected || longState.heroTitle !== longPuzzle.title
                || longState.cta !== `Играть · Уровень ${longPuzzle.order}`)) {
                errors.push(`Long-title/CTA: ${JSON.stringify(longState)}`);
            }
            await screenshot(page, 'home-long-title-390x844');
            audit('home-long-title-390x844', await collect(page, 'home-long-title-390x844'));

            // Page and selected row survive refreshHome() after a real touch.
            await resetHome(page);
            await completePuzzles(page, puzzles.length);
            const paged = await tapNamed(page, 'home-page-next');
            await page.waitForTimeout(120);
            const beforeRow = await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                const row = scene.children.list.find((object) => object.type === 'Zone' && object.name.startsWith('home-level:'));
                return { page: scene.listPage, selected: scene.selectedPuzzleId, firstRow: row?.name ?? null };
            });
            const rowId = beforeRow.firstRow?.replace('home-level:', '');
            const rowTapped = rowId ? await tapRow(page, rowId) : false;
            const afterRow = await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                return { page: scene.listPage, selected: scene.selectedPuzzleId };
            });
            states.push({ profile: profile.name, state: 'pagination', paged, beforeRow, rowTapped, afterRow });
            if (strict && (!paged || !rowTapped || afterRow.page !== 1 || afterRow.selected !== rowId)) {
                errors.push(`Pagination/selection: ${JSON.stringify({ paged, beforeRow, rowTapped, afterRow })}`);
            }

            for (const [modal, open, close] of [
                ['statistics', 'openStatistics', 'closeUtilityModal'],
                ['shop', 'openShop', 'closeUtilityModal'],
                ['settings', 'openSettings', 'closeSettings'],
            ]) {
                await page.evaluate(({ open: method }) => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene')[method](), { open });
                await page.waitForTimeout(120);
                const report = await collect(page, `home-${modal}-390x844`);
                audit(`home-${modal}-390x844`, report, 'modal');
                await screenshot(page, `home-${modal}-390x844`);
                const blocked = await tapPrimaryBehindModal(page);
                states.push({ profile: profile.name, state: `${modal}-blocker`, ...blocked });
                if (strict && (!blocked || blocked.scene !== 'CrosswordHomeScene' || !blocked.modalOpen)) {
                    errors.push(`${modal} blocker: ${JSON.stringify(blocked)}`);
                }
                await page.evaluate(({ close: method }) => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene')[method](), { close });
                await page.waitForTimeout(100);
            }
        }
        await context.close();
    }
} finally {
    await browser.close();
}
for (const report of zoneReports) await fs.writeFile(path.join(output, `zones-${report.name}.json`), `${JSON.stringify(report, null, 2)}\n`);
for (const report of fontReports) await fs.writeFile(path.join(output, `fonts-${report.name}.json`), `${JSON.stringify(report, null, 2)}\n`);
const summary = { schemaVersion: 1, task: 'BP-06', phase, generatedAt: new Date().toISOString(),
    result: errors.length ? 'FAIL' : 'PASS', states, audits, errors };
await fs.writeFile(path.join(output, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ result: summary.result, phase, output, states: states.length, audits: audits.length, errors }, null, 2));
if (errors.length) process.exitCode = 1;

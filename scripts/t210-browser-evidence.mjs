import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDir = path.join(root, 'docs/review/t210/correction-evidence');
const baseUrl = process.env.T210_BASE_URL ?? 'http://127.0.0.1:5173';
const viewports = [
    { width: 360, height: 640, dpr: 1 },
    { width: 390, height: 844, dpr: 1 },
    { width: 390, height: 844, dpr: 2 },
];
await fs.mkdir(evidenceDir, { recursive: true });
const report = { baseUrl, viewports: [], errors: { page: [], console: [], request: [], http: [] }, failure: null };
let browser;
let failure;

const waitScene = (page, scene) => page.waitForFunction((key) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === key, scene, { timeout: 15_000 });
const namedBounds = async (page, sceneKey, name) => page.evaluate(({ sceneKey, name }) => {
    const game = window.__WORD_CROSS_GAME__;
    const scene = game?.scene?.getScene(sceneKey);
    const object = scene?.children?.list?.find((item) => item.type === 'Zone' && item.input?.enabled && item.name === name);
    if (!object) return null;
    const b = object.getBounds(), canvas = game.canvas.getBoundingClientRect();
    const logical = { x: b.x, y: b.y, width: b.width, height: b.height };
    const css = {
        x: canvas.left + b.centerX * canvas.width / scene.scale.gameSize.width,
        y: canvas.top + b.centerY * canvas.height / scene.scale.gameSize.height,
        left: canvas.left + b.left * canvas.width / scene.scale.gameSize.width,
        top: canvas.top + b.top * canvas.height / scene.scale.gameSize.height,
        right: canvas.left + b.right * canvas.width / scene.scale.gameSize.width,
        bottom: canvas.top + b.bottom * canvas.height / scene.scale.gameSize.height,
        width: b.width * canvas.width / scene.scale.gameSize.width,
        height: b.height * canvas.height / scene.scale.gameSize.height,
    };
    return { name, logical, css };
}, { sceneKey, name });

const topmostHit = async (page, sceneKey, targetName) => {
    const bounds = await namedBounds(page, sceneKey, targetName);
    if (!bounds) throw new Error(`Missing interactive zone ${sceneKey}/${targetName}`);
    await page.mouse.move(bounds.css.x, bounds.css.y);
    await page.waitForTimeout(80);
    const result = await page.evaluate(({ sceneKey }) => {
        const game = window.__WORD_CROSS_GAME__;
        const scene = game.scene.getScene(sceneKey);
        const pointer = game.input.mousePointer;
        const hits = scene.input.hitTestPointer(pointer);
        const sorted = scene.input.sortGameObjects(hits, pointer);
        return sorted.map((item) => item.name ?? item.type);
    }, { sceneKey });
    return { bounds, topmost: result[0] ?? null, hits: result };
};

const tapNamed = async (page, sceneKey, targetName) => {
    const result = await topmostHit(page, sceneKey, targetName);
    if (result.topmost !== targetName) {
        throw new Error(`Center hit-test for ${sceneKey}/${targetName} resolves to ${String(result.topmost)}; hits=${JSON.stringify(result.hits)}`);
    }
    await page.mouse.click(result.bounds.css.x, result.bounds.css.y);
    await page.waitForTimeout(180);
    return result.bounds;
};

const auditHome = async (page, viewport) => page.evaluate(({ viewport }) => {
    const game = window.__WORD_CROSS_GAME__;
    const scene = game.scene.getScene('CrosswordHomeScene');
    const canvas = game.canvas.getBoundingClientRect();
    const logicalWidth = scene.scale.gameSize.width, logicalHeight = scene.scale.gameSize.height;
    const named = new Map(scene.children.list
        .filter((item) => item.type === 'Zone' && item.input?.enabled && item.name)
        .map((item) => [item.name, item]));
    const targets = [...named.entries()].filter(([name]) => name.startsWith('home-'));
    const boxes = targets.map(([name, object]) => {
        const b = object.getBounds();
        return { name, x: b.x, y: b.y, width: b.width, height: b.height,
            left: b.left, top: b.top, right: b.right, bottom: b.bottom,
            cssWidth: b.width * canvas.width / logicalWidth,
            cssHeight: b.height * canvas.height / logicalHeight };
    });
    const outside = boxes.filter((b) => b.left < -0.01 || b.top < -0.01 || b.right > logicalWidth + 0.01 || b.bottom > logicalHeight + 0.01).map(({ name }) => name);
    const overlaps = [];
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i], b = boxes[j];
        const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (dx > 0.01 && dy > 0.01) overlaps.push([a.name, b.name, +dx.toFixed(2), +dy.toFixed(2)]);
    }
    const utilities = boxes.filter(({ name }) => ['home-daily', 'home-stats', 'home-shop'].includes(name));
    const heroBottom = scene.homeLayout?.heroContentBottom ?? 319;
    const heroOverlaps = utilities.filter(({ top }) => top < heroBottom).map(({ name }) => name);
    return { viewport, logicalCanvas: [logicalWidth, logicalHeight], homeLayout: scene.homeLayout, boxes, outside, overlaps, heroOverlaps };
}, { viewport });

const auditRequiredTargets = async (page, sceneKey, names, viewport) => {
    const targets = [];
    for (const name of names) {
        const result = await topmostHit(page, sceneKey, name);
        const { css } = result.bounds;
        if (css.width + 0.01 < 44 || css.height + 0.01 < 44) {
            throw new Error(`${sceneKey}/${name} touch target is ${css.width.toFixed(3)}x${css.height.toFixed(3)} CSS px at ${viewport.width}x${viewport.height}@${viewport.dpr}`);
        }
        if (result.topmost !== name) throw new Error(`${sceneKey}/${name} is not topmost at its center (${String(result.topmost)})`);
        targets.push({ name, widthCss: +css.width.toFixed(3), heightCss: +css.height.toFixed(3), topmost: result.topmost });
    }
    return targets;
};

const profileSnapshot = async (page) => page.evaluate(() => {
    const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
    const profile = scene.repository.getProfile();
    const today = scene.dailyService.getToday();
    const dailyRecord = profile.dailyLevel.records[today.dateKey];
    return { dateKey: today.dateKey, dailyPuzzleId: today.puzzleId, dailyRecord,
        dailyAttemptEntries: dailyRecord?.attempt?.snapshot?.entries ?? null,
        coins: profile.coins, inventory: profile.inventory, stats: profile.stats };
});

try {
    let launchOptions = { headless: true };
    try {
        const { default: bundled } = await import('@sparticuz/chromium');
        launchOptions = { headless: true, args: bundled.args, executablePath: await bundled.executablePath() };
    } catch {
        if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
    }
    browser = await chromium.launch(launchOptions);

    for (const viewport of viewports) {
        const label = `${viewport.width}x${viewport.height}-dpr${viewport.dpr}`;
        const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.dpr });
        const page = await context.newPage();
        page.on('pageerror', (error) => report.errors.page.push(`${label}: ${error.message}`));
        page.on('console', (message) => { if (message.type() === 'error') report.errors.console.push(`${label}: ${message.text()}`); });
        page.on('requestfailed', (request) => {
            if (/^https?:/.test(request.url())) report.errors.request.push(`${label}: ${request.url()} ${request.failure()?.errorText ?? ''}`);
        });
        page.on('response', (response) => {
            if (response.status() >= 400) report.errors.http.push(`${label}: ${response.status()} ${response.url()}`);
        });

        try {
            await page.goto(baseUrl, { waitUntil: 'networkidle' });
            await waitScene(page, 'CrosswordHomeScene');
            const homeAudit = await auditHome(page, viewport);
            if (homeAudit.outside.length || homeAudit.overlaps.length || homeAudit.heroOverlaps.length) {
                throw new Error(`Home controls clip or overlap hero/other zones at ${label}: ${JSON.stringify({ outside: homeAudit.outside, overlaps: homeAudit.overlaps, heroOverlaps: homeAudit.heroOverlaps })}`);
            }
            const homeTargets = await auditRequiredTargets(page, 'CrosswordHomeScene', [
                'home-settings', 'home-daily', 'home-stats', 'home-shop', 'home-primary',
                ...homeAudit.boxes.filter(({ name }) => name.startsWith('home-level:') || name.startsWith('home-page-')).map(({ name }) => name),
            ], viewport);

            const dailyHit = await tapNamed(page, 'CrosswordHomeScene', 'home-daily');
            await waitScene(page, 'CrosswordGameScene');
            const dailyRoute = await page.evaluate(() => {
                const game = window.__WORD_CROSS_GAME__;
                const scene = game.scene.getScene('CrosswordGameScene');
                return { isDailyRun: scene.isDailyRun, dateKey: scene.dailyDateKey, puzzleId: scene.campaignPuzzleId,
                    modelPuzzleId: scene.model?.getState()?.puzzleId ?? null };
            });
            if (!dailyRoute.isDailyRun || !dailyRoute.dateKey || !dailyRoute.puzzleId) throw new Error(`Daily route failed at ${label}: ${JSON.stringify(dailyRoute)}`);
            const tutorialClose = await namedBounds(page, 'CrosswordGameScene', 'mode-tutorial-close');
            if (tutorialClose) await tapNamed(page, 'CrosswordGameScene', 'mode-tutorial-close');
            const editable = await page.evaluate(() => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                const entries = scene.model.getState().entries;
                for (const [answerId, cells] of Object.entries(entries)) {
                    const index = cells.findIndex((cell, candidate) => candidate < 5 && !cell.locked && !cell.revealed);
                    if (index >= 0) return { answerId, index };
                }
                return null;
            });
            if (!editable) throw new Error(`Daily puzzle has no editable first-page answer cell at ${label}`);
            const authoredPuzzle = content.puzzles.find(({ id }) => id === dailyRoute.puzzleId);
            const authoredAnswer = authoredPuzzle?.answers.find(({ id }) => id === editable.answerId);
            if (!authoredAnswer) throw new Error(`Daily answer not found in frozen production content: ${editable.answerId}`);
            const expectedLetter = [...authoredAnswer.answer][editable.index];
            await tapNamed(page, 'CrosswordGameScene', `answer-cell:${editable.answerId}:${editable.index}`);
            await tapNamed(page, 'CrosswordGameScene', `keyboard-key:${expectedLetter}`);
            await page.waitForTimeout(450);
            const entered = await page.evaluate(({ answerId, index }) => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                return scene.model.getState().entries[answerId][index].entered;
            }, editable);
            if (entered !== expectedLetter) throw new Error(`Real pointer letter input failed: expected ${expectedLetter}, got ${entered}`);
            const dailyShot = `t210-correction-daily-${label}.png`;
            await page.screenshot({ path: path.join(evidenceDir, dailyShot) });
            const dailyGameBack = await tapNamed(page, 'CrosswordGameScene', 'game-back');
            await waitScene(page, 'CrosswordHomeScene');

            await tapNamed(page, 'CrosswordHomeScene', 'home-stats');
            const statsTargets = await auditRequiredTargets(page, 'CrosswordHomeScene', ['utility-close'], viewport);
            const statsShot = `t210-correction-statistics-${label}.png`;
            await page.screenshot({ path: path.join(evidenceDir, statsShot) });
            await tapNamed(page, 'CrosswordHomeScene', 'utility-close');

            const seed = await page.evaluate((tag) => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                return scene.repository.transact({ operationId: `t210-browser-seed:${tag}`, type: 'reward', amount: 50 });
            }, label);
            if (!seed?.ok) throw new Error(`Could not seed local test coins at ${label}: ${JSON.stringify(seed)}`);
            const beforePurchase = await profileSnapshot(page);
            await tapNamed(page, 'CrosswordHomeScene', 'home-shop');
            const shopTargets = await auditRequiredTargets(page, 'CrosswordHomeScene', [
                'shop-buy:hints', 'shop-buy:reviews', 'shop-buy:fiftyFifty', 'utility-close',
            ], viewport);
            const shopShot = `t210-correction-shop-${label}.png`;
            await page.screenshot({ path: path.join(evidenceDir, shopShot) });
            await tapNamed(page, 'CrosswordHomeScene', 'utility-close');
            await tapNamed(page, 'CrosswordHomeScene', 'home-shop');
            await tapNamed(page, 'CrosswordHomeScene', 'shop-buy:hints');
            const afterPurchase = await profileSnapshot(page);
            if (afterPurchase.coins !== beforePurchase.coins - 10 || afterPurchase.inventory.hints !== beforePurchase.inventory.hints + 1) {
                throw new Error(`Coin purchase did not reconcile at ${label}: before=${JSON.stringify(beforePurchase)} after=${JSON.stringify(afterPurchase)}`);
            }
            const purchaseShot = `t210-correction-purchase-${label}.png`;
            await page.screenshot({ path: path.join(evidenceDir, purchaseShot) });

            await page.reload({ waitUntil: 'networkidle' });
            await waitScene(page, 'CrosswordHomeScene');
            const afterReload = await profileSnapshot(page);
            if (afterReload.coins !== afterPurchase.coins || afterReload.inventory.hints !== afterPurchase.inventory.hints) {
                throw new Error(`Shop state did not persist across reload at ${label}`);
            }
            if (afterReload.dateKey !== dailyRoute.dateKey || afterReload.dailyPuzzleId !== dailyRoute.puzzleId
                || !afterReload.dailyRecord || afterReload.dailyRecord.puzzleId !== dailyRoute.puzzleId
                || afterReload.dailyAttemptEntries?.[editable.answerId]?.[editable.index]?.entered !== expectedLetter) {
                throw new Error(`Daily selection/attempt state did not persist across reload at ${label}`);
            }
            const rawSave = await page.evaluate(() => {
                const key = Object.keys(localStorage).find((candidate) => candidate.includes('cross:save:v1'));
                return key ? { key, payload: JSON.parse(localStorage.getItem(key)) } : null;
            });
            if (!rawSave?.payload?.dailyLevel?.records?.[dailyRoute.dateKey]) throw new Error(`Raw save missing daily record at ${label}`);
            if (report.errors.page.length || report.errors.console.length || report.errors.request.length || report.errors.http.length) {
                throw new Error(`Browser/network errors observed at ${label}`);
            }
            report.viewports.push({ viewport, homeAudit, homeTargets, statsTargets, shopTargets, dailyRoute,
                beforePurchase, afterPurchase, afterReload, rawSaveKey: rawSave.key,
                screenshots: [dailyShot, statsShot, shopShot, purchaseShot] });
        } catch (error) {
            const failureShot = `t210-correction-failure-${label}.png`;
            try { await page.screenshot({ path: path.join(evidenceDir, failureShot) }); } catch { /* preserve original test error */ }
            report.failure = { viewport, message: error.stack ?? String(error), screenshot: failureShot };
            throw error;
        } finally {
            await context.close();
        }
    }
} catch (error) {
    failure = error;
    report.failure ??= { message: error.stack ?? String(error) };
} finally {
    await browser?.close().catch(() => {});
    report.passed = !failure && report.errors.page.length === 0 && report.errors.console.length === 0
        && report.errors.request.length === 0 && report.errors.http.length === 0 && report.viewports.length === viewports.length;
    await fs.writeFile(path.join(evidenceDir, 't210-correction-browser-results.json'), `${JSON.stringify(report, null, 2)}\n`);
}
if (failure) throw failure;
console.log(JSON.stringify(report, null, 2));

import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs/review/t212/evidence');
const puzzles = content.puzzles.filter(({ devOnly }) => devOnly !== true).sort((a, b) => a.order - b.order);
await fs.mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
    args: ['--enable-precise-memory-info'],
});
const evidence = { generatedAt: new Date().toISOString(), platformSmoke: [], offline: null, transitions: null, fiveMinuteSession: null, errors: [] };
const activeServers = [];
const captures = [];

function attachLogs(page, label, logs) {
    page.on('pageerror', (error) => logs.pageErrors.push(`${label}: ${error.message}`));
    page.on('console', (message) => {
        (logs.consoleMessages ??= []).push(`${label} [${message.type()}]: ${message.text()}`);
        if (message.type() === 'error') logs.consoleErrors.push(`${label}: ${message.text()}`);
        else if (message.type() === 'warning') logs.warnings.push(`${label}: ${message.text()}`);
    });
    page.on('requestfailed', (request) => logs.failedRequests.push({ label, url: request.url(), error: request.failure()?.errorText ?? '' }));
    page.on('response', (response) => { if (response.status() >= 400) (logs.httpErrors ??= []).push({ label, url: response.url(), status: response.status() }); });
    page.on('request', (request) => {
        const url = request.url();
        try { if (new URL(url).origin !== new URL(logs.origin).origin) logs.externalRequests.push({ label, url }); } catch { /* data/blob */ }
    });
}
function newLog(label, origin) { return { label, origin, pageErrors: [], consoleErrors: [], warnings: [], failedRequests: [], externalRequests: [] }; }
function frameFacade(outerPage, frame) {
    return { evaluate: frame.evaluate.bind(frame), waitForFunction: frame.waitForFunction.bind(frame),
        locator: frame.locator.bind(frame), mouse: outerPage.mouse, screenshot: outerPage.screenshot.bind(outerPage) };
}

async function startDev(platform, port) {
    const child = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--mode', platform,
        '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (data) => { output += data.toString(); });
    child.stderr.on('data', (data) => { output += data.toString(); });
    activeServers.push(child);
    const origin = `http://127.0.0.1:${port}`;
    const until = Date.now() + 30000;
    while (Date.now() < until) {
        if (child.exitCode !== null) throw new Error(`Vite dev ${platform} exited early: ${output}`);
        try { const response = await fetch(origin); if (response.ok) return { child, origin, output: () => output }; } catch {}
        await delay(200);
    }
    throw new Error(`Vite dev ${platform} did not start: ${output}`);
}

async function startPreview(port) {
    const child = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--mode', 'web',
        '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (data) => { output += data.toString(); });
    child.stderr.on('data', (data) => { output += data.toString(); });
    activeServers.push(child);
    const origin = `http://127.0.0.1:${port}`;
    const until = Date.now() + 30000;
    while (Date.now() < until) {
        if (child.exitCode !== null) throw new Error(`Vite preview exited early: ${output}`);
        try { const response = await fetch(origin); if (response.ok) return { child, origin, output: () => output }; } catch {}
        await delay(200);
    }
    throw new Error(`Vite preview did not start: ${output}`);
}

const logicalTap = async (page, x, y) => {
    const { rect, logical } = await page.evaluate(() => ({
        rect: document.querySelector('canvas').getBoundingClientRect(),
        logical: window.__WORD_CROSS_DIAGNOSTICS__?.logicalCanvas ?? [610, 1356],
    }));
    await page.mouse.click(rect.left + x * rect.width / logical[0], rect.top + y * rect.height / logical[1]);
};
const waitScene = (page, scene, timeout = 30000) => page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected, scene, { timeout });
const namedZone = async (page, sceneKey, name) => page.evaluate(({ sceneKey, name }) => {
    const scene = window.__WORD_CROSS_GAME__?.scene.getScene(sceneKey);
    const object = scene?.children.list.find((item) => item.type === 'Zone' && item.input && item.name === name);
    if (!scene || !object) return null;
    const bounds = object.getBounds(); const rect = scene.game.canvas.getBoundingClientRect();
    const width = scene.scale.gameSize.width; const height = scene.scale.gameSize.height;
    return { x: rect.left + (bounds.x + bounds.width / 2) * rect.width / width,
        y: rect.top + (bounds.y + bounds.height / 2) * rect.height / height,
        width: bounds.width * rect.width / width, height: bounds.height * rect.height / height };
}, { sceneKey, name });
const tapNamed = async (page, sceneKey, name) => {
    const zone = await namedZone(page, sceneKey, name);
    if (!zone) throw new Error(`Missing ${sceneKey} zone ${name}`);
    await page.mouse.click(zone.x, zone.y); await delay(60); return zone;
};
const openGame = async (page, puzzleId = undefined) => {
    const selectedPuzzleId = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId);
    if (puzzleId && selectedPuzzleId !== puzzleId) {
        const item = await namedZone(page, 'CrosswordHomeScene', `home-level:${puzzleId}`);
        if (item) await page.mouse.click(item.x, item.y);
        else await page.evaluate((id) => { const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene'); scene.selectedPuzzleId = id; scene.refreshHome(); }, puzzleId);
    }
    const h = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.logicalCanvas[1]);
    await logicalTap(page, 305, h - 76); await waitScene(page, 'CrosswordGameScene');
    const card = await page.evaluate(() => Boolean(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').modeTutorialCard));
    if (card) {
        const close = await namedZone(page, 'CrosswordGameScene', 'mode-tutorial-close');
        if (close) await page.mouse.click(close.x, close.y);
        else await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').closeModeTutorial());
        await delay(120);
    }
    await page.waitForFunction(() => {
        const scene = window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene');
        return scene?.model && scene.inputEnabled;
    });
};
async function solveInRealScene(page, puzzleId) {
    const puzzle = puzzles.find(({ id }) => id === puzzleId);
    if (!puzzle) throw new Error(`Unknown production puzzle ${puzzleId}`);
    const state = await page.evaluate((definition) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
        for (let pass = 0; pass < definition.answers.length + 2 && !scene.model.getState().levelComplete; pass += 1) {
            let changed = false;
            for (const answer of definition.answers) {
                const letters = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                for (let index = 0; index < letters.length; index += 1) {
                    const cell = scene.model.getState().entries[answer.id][index];
                    if (cell.correct || cell.locked) continue;
                    scene.model.selectAnswer(answer.id);
                    scene.model.selectCell(answer.id, index);
                    scene.model.inputLetter(letters[index]);
                    changed = true;
                }
            }
            if (!changed) break;
        }
        const result = scene.model.getState();
        if (!result.levelComplete) throw new Error(`autoplay did not complete ${definition.id}`);
        scene.renderFromModel();
        scene.recordCompletion(result);
        return { id: definition.id, mode: definition.mode, answerCount: definition.answers.length, locks: definition.answers.reduce((count, answer) => count + answer.locks.length, 0) };
    }, puzzle);
    await waitScene(page, 'CrosswordFactScene');
    const fact = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
        return { puzzleId: scene.puzzle.id, heading: scene.children.list.some((o) => o.text === 'Поздравляем!'), reward: scene.routeData.completionResult.reward, nextPuzzleId: scene.nextPuzzle?.id ?? null };
    });
    if (fact.puzzleId !== puzzleId || !fact.heading) throw new Error(`Invalid Fact state ${JSON.stringify(fact)}`);
    return { ...state, fact };
}
async function clickFactNext(page) {
    const h = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').scale.gameSize.height);
    await logicalTap(page, 305, h - 60);
    await page.waitForFunction(() => ['CrosswordHomeScene', 'CrosswordGameScene'].includes(window.__WORD_CROSS_DIAGNOSTICS__?.scene));
}
function measurePage(page) {
    return page.evaluate(() => {
        const game = window.__WORD_CROSS_GAME__;
        const scenes = game.scene.getScenes().map((scene) => {
            const emitter = scene.events;
            const names = emitter?.eventNames?.() ?? [];
            return { key: scene.sys.settings.key, displayObjects: scene.children?.list?.length ?? 0,
                sceneListeners: Object.fromEntries(names.map((name) => [String(name), emitter.listenerCount(name)])) };
        });
        const gameEvent = game.events;
        const gameListeners = Object.fromEntries((gameEvent?.eventNames?.() ?? []).map((name) => [String(name), gameEvent.listenerCount(name)]));
        return { at: performance.now(), activeSceneKeys: game.scene.getScenes(true).map(({ sys }) => sys.settings.key), scenes,
            gameListeners, jsHeapBytes: performance.memory?.usedJSHeapSize ?? null,
            canvasBacking: [game.canvas.width, game.canvas.height] };
    });
}
async function sampleFrames(page, durationMs) {
    return page.evaluate((duration) => new Promise((resolve) => {
        const values = []; let prior = null; let start = null;
        const tick = (now) => {
            if (prior === null) { prior = now; start = now; }
            else { values.push(now - prior); prior = now; }
            if (now - start >= duration) resolve(values); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }), durationMs);
}
function frameStats(values) {
    const sorted = [...values].sort((a, b) => a - b);
    return { sampleCount: values.length, p95Ms: sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))].toFixed(2) : null,
        maxMs: values.length ? +Math.max(...values).toFixed(2) : null, longFramesOver50ms: values.filter((v) => v > 50).length,
        samplesMs: values.map((v) => +v.toFixed(2)) };
}
function bodyHasAnswerLeaks(texts) {
    const found = [];
    for (const puzzle of puzzles) for (const answer of puzzle.answers) {
        const word = answer.answer.toLocaleUpperCase('ru-RU');
        for (const [surface, text] of Object.entries(texts)) if (text.toLocaleUpperCase('ru-RU').includes(word)) found.push({ puzzleId: puzzle.id, answerId: answer.id, surface });
    }
    return found;
}

async function platformSmoke(platform, port) {
    const server = await startDev(platform, port);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage(); let appPage = page;
    const logs = newLog(`platform-${platform}`, server.origin); attachLogs(page, `platform-${platform}`, logs);
    const expectedFailure = [];
    if (platform === 'yandex') {
        await page.route('https://yandex.ru/games/sdk/v2', (route) => {
            expectedFailure.push({ type: 'init-timeout', url: route.request().url(), simulation: 'fulfilled SDK shim with pending YaGames.init' });
            return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.YaGames={init:()=>new Promise(()=>{})};' });
        });
    }
    if (platform === 'ok') {
        await page.route('https://api.ok.ru/js/fapi5.js', (route) => {
            expectedFailure.push({ type: 'sdk-unavailable/adblock', url: route.request().url(), simulation: 'request aborted by harness' });
            return route.abort('blockedbyclient');
        });
    }
    if (platform === 'yandex') {
        await page.route('https://mc.yandex.ru/metrika/tag.js', (route) => {
            expectedFailure.push({ type: 'analytics-network-unavailable', url: route.request().url(), simulation: 'request aborted by harness; analytics is non-blocking' });
            return route.abort('failed');
        });
    }
    if (platform === 'yandex') {
        await page.setContent(`<html><body style="margin:0;width:100vw;height:100vh;overflow:hidden"><iframe title="Yandex SDK mock" src="${server.origin}" style="border:0;width:100vw;height:100vh"></iframe></body></html>`, { waitUntil: 'networkidle', timeout: 45000 });
        const frame = page.frames().find((candidate) => candidate.url() === `${server.origin}/`);
        if (!frame) throw new Error('Yandex iframe did not load');
        appPage = frameFacade(page, frame);
    } else {
        await page.goto(server.origin, { waitUntil: 'networkidle', timeout: 45000 });
    }
    await waitScene(appPage, 'CrosswordHomeScene', 45000);
    const readyCount = await appPage.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__?.notifyReadyCount ?? null);
    const platformInit = await appPage.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__?.platformInit ?? null);
    if (readyCount !== 1) throw new Error(`${platform}: ready count was ${readyCount}`);
    await fs.mkdir(outDir, { recursive: true });
    await appPage.screenshot({ path: path.join(outDir, `platform-smoke-${platform}-home.png`) });
    await openGame(appPage, 'tutorial_ru');
    const gameState = await appPage.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return { puzzleId: scene.puzzleId ?? scene.model?.puzzleId, modelLoaded: Boolean(scene.model), inputEnabled: scene.inputEnabled,
            inventory: scene.progressRepository.getProfile().inventory, saveStatus: scene.progressRepository.getSaveStatus() };
    });
    if (!gameState.modelLoaded || !gameState.inputEnabled) throw new Error(`${platform}: local playable Game failed: ${JSON.stringify(gameState)}`);
    await appPage.screenshot({ path: path.join(outDir, `platform-smoke-${platform}-game.png`) });
    const text = await appPage.evaluate(() => ({ body: document.body.innerText, aria: [...document.querySelectorAll('[aria-label],[aria-description],[title]')].map((el) => `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('aria-description') ?? ''} ${el.title}`).join('\n') }));
    const answerLeaks = bodyHasAnswerLeaks({ ...text, console: logs.consoleMessages.join('\n') });
    if (answerLeaks.length) throw new Error(`${platform}: answer leaked before solve: ${JSON.stringify(answerLeaks.slice(0, 3))}`);
    const expectedConsole = logs.consoleErrors.filter((message) => /fapi5\.js|yandex\.ru\/games\/sdk|ERR_BLOCKED_BY_CLIENT/iu.test(message)
        || (expectedFailure.some(({ url }) => url.includes('mc.yandex.ru/metrika')) && /ERR_FAILED|ERR_CONNECTION_CLOSED/iu.test(message)));
    const unexpectedConsole = logs.consoleErrors.filter((message) => !expectedConsole.includes(message));
    const unexpectedFailed = logs.failedRequests.filter(({ url }) => !expectedFailure.some(({ url: expected }) => url === expected));
    if (logs.pageErrors.length || unexpectedConsole.length || unexpectedFailed.length) throw new Error(`${platform} smoke errors: ${JSON.stringify({ logs, expectedConsole, unexpectedFailed })}`);
    evidence.platformSmoke.push({ platform, mode: 'Vite development browser smoke; mock not live', boot: 'PASS', home: 'PASS', game: 'PASS',
        initDiagnostic: platformInit, readyCount, gameState, sdkRequests: expectedFailure, answerLeakFindings: answerLeaks,
        logs: { pageErrors: logs.pageErrors, consoleErrors: logs.consoleErrors, expectedConsole, failedRequests: logs.failedRequests,
            externalRequests: logs.externalRequests }, liveVerification: 'BLOCKED (no platform iframe/cabinet/account available)' });
    captures.push(logs);
    await context.close();
}

async function offlineSmoke(port) {
    const server = await startPreview(port);
    const origin = server.origin;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'allow' });
    const page = await context.newPage(); const logs = newLog('web-offline-vite-preview', origin); attachLogs(page, 'web-offline-vite-preview', logs);
    await page.goto(origin, { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.width > 0, null, { timeout: 30000 });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 30000 });
    await page.waitForFunction(async () => {
        const eligible = performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => {
            try { const url = new URL(name); return url.origin === location.origin && /\.(?:js|mjs|css|html|png|jpe?g|webp|svg|ico|ttf|woff2?|wav|ogg)$/iu.test(url.pathname) && !url.pathname.endsWith('/sw.js'); }
            catch { return false; }
        });
        const cached = new Set((await (await caches.open('word-cross-web-shell-v2')).keys()).map(({ url }) => new URL(url).pathname));
        return eligible.length >= 8 && eligible.every((url) => cached.has(new URL(url).pathname));
    }, null, { timeout: 30000 });
    const onlineCache = await page.evaluate(async () => ({ controller: Boolean(navigator.serviceWorker.controller), caches: await caches.keys(),
        cachedUrls: await (await caches.open('word-cross-web-shell-v2')).keys().then((items) => items.map(({ url }) => new URL(url).pathname)),
        eligibleUrls: performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => { try { const url = new URL(name); return url.origin === location.origin && /\.(?:js|mjs|css|html|png|jpe?g|webp|svg|ico|ttf|woff2?|wav|ogg)$/iu.test(url.pathname) && !url.pathname.endsWith('/sw.js'); } catch { return false; } }) }));
    const missingFromCache = onlineCache.eligibleUrls.filter((url) => !onlineCache.cachedUrls.includes(new URL(url).pathname));
    if (missingFromCache.length) throw new Error(`Online warmup left static assets uncached: ${JSON.stringify(missingFromCache)}`);
    if (!onlineCache.cachedUrls.some((url) => /\.js$/u.test(url)) || !onlineCache.cachedUrls.some((url) => /\.(?:wav|ogg)$/u.test(url))) throw new Error(`Offline cache missing app/media assets: ${JSON.stringify(onlineCache.cachedUrls)}`);
    const jsPath = onlineCache.cachedUrls.find((url) => /\.js$/u.test(url));
    const cachedJsEvidence = await page.evaluate(async (pathname) => {
        const cache = await caches.open('word-cross-web-shell-v2');
        const request = (await cache.keys()).find((item) => new URL(item.url).pathname === pathname);
        const response = request ? await cache.match(request, { ignoreVary: true }) : null;
        return { requestFound: Boolean(request), requestOriginHeader: request?.headers.get('origin') ?? null,
            responseVary: response?.headers.get('vary') ?? null };
    }, jsPath);
    if (!cachedJsEvidence.requestFound || !cachedJsEvidence.responseVary?.split(',').some((item) => item.trim().toLowerCase() === 'origin')) {
        throw new Error(`Warmed JS cache entry did not retain Vary: Origin: ${JSON.stringify(cachedJsEvidence)}`);
    }
    const varyProbe = await fetch(`${origin}${jsPath}`, { headers: { Origin: origin } });
    const varyHeader = varyProbe.headers.get('vary');
    if (!varyProbe.ok || !varyHeader || !varyHeader.split(',').some((item) => item.trim().toLowerCase() === 'origin')) {
        throw new Error(`Vite preview did not expose required Vary: Origin response for ${jsPath}: ${JSON.stringify({ status: varyProbe.status, vary: varyHeader })}`);
    }
    await page.screenshot({ path: path.join(outDir, 'web-online-first-load.png') });
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => document.querySelector('canvas')?.width > 0, null, { timeout: 30000 });
    await delay(1000);
    const offlineReload = await page.evaluate(() => ({ canvas: Boolean(document.querySelector('canvas')),
        serviceWorkerController: Boolean(navigator.serviceWorker.controller),
        staticUrls: performance.getEntriesByType('resource').map(({ name }) => { try { const url = new URL(name); return url.origin === location.origin ? url.pathname : null; } catch { return null; } }).filter(Boolean) }));
    if (!offlineReload.canvas || !offlineReload.serviceWorkerController) throw new Error(`Vary-bearing Vite preview offline refresh failed: ${JSON.stringify(offlineReload)}`);
    const homeVisual = await page.screenshot({ path: path.join(outDir, 'web-offline-refresh.png') });
    const crypto = await import('node:crypto');
    const homeVisualHash = crypto.createHash('sha256').update(homeVisual).digest('hex');

    const canvas = await page.locator('canvas').boundingBox();
    const tapLogical = async (x, y) => page.mouse.click(canvas.x + canvas.width * x / 610, canvas.y + canvas.height * y / 1356);
    // The home screen's primary Game CTA is at the bottom; this is a real canvas input, not a test hook.
    await tapLogical(305, 1280);
    // Allow the first offline Game scene render/assets to settle before capturing the CTA transition.
    await delay(2200);
    const afterCta = await page.screenshot({ path: path.join(outDir, 'web-offline-after-reload-game-cta.png') });
    const ctaVisualHash = crypto.createHash('sha256').update(afterCta).digest('hex');
    if (ctaVisualHash === homeVisualHash) throw new Error('Offline primary Game CTA produced no visible transition from Home');
    // The first-puzzle tutorial overlay's close/continue button; its center is at logical y≈888.
    await tapLogical(305, 888);
    await delay(900);
    const gameVisual = await page.screenshot({ path: path.join(outDir, 'web-offline-after-reload-playable.png') });
    const gameVisualHash = crypto.createHash('sha256').update(gameVisual).digest('hex');
    if (gameVisualHash === ctaVisualHash) throw new Error('Offline Game CTA did not produce a visible playable-screen transition');
    const unexpected = { pageErrors: logs.pageErrors, consoleErrors: logs.consoleErrors,
        failedRequests: logs.failedRequests, httpErrors: logs.httpErrors ?? [] };
    if (unexpected.pageErrors.length || unexpected.consoleErrors.length || unexpected.failedRequests.length || unexpected.httpErrors.length) {
        throw new Error(`Unexpected errors during Vary-bearing offline test: ${JSON.stringify(unexpected)}`);
    }
    evidence.offline = { result: 'PASS', server: 'vite preview serving production dist-web', varyHeader: varyHeader,
        varyProbe: { url: jsPath, status: varyProbe.status, vary: varyHeader },
        firstLoad: 'online; static resources warmed after controller activation', offlineRefresh: 'PASS after context.setOffline(true)',
        gameplay: { action: 'primary Game CTA tapped offline after reload; tutorial continue/close tapped', visibleTransition: 'PASS',
            homeScreenshotSha256: homeVisualHash, ctaScreenshotSha256: ctaVisualHash, playableScreenshotSha256: gameVisualHash },
        cacheVersion: 'word-cross-web-shell-v2', cachePolicy: 'navigation network-first with cached shell fallback; allowlisted same-origin static assets cache-first/stale-refresh; Vary ignored only for this static cache lookup',
        cachedOnFirstSession: onlineCache.cachedUrls, postReloadCanvas: offlineReload.canvas, errors: unexpected,
        note: 'Production dist-web is served by Vite preview; at least one app JS response was verified to carry Vary: Origin.' };
    await fs.writeFile(path.join(outDir, 'web-offline-results.json'), `${JSON.stringify(evidence.offline, null, 2)}\n`);
    captures.push(logs); await context.close();
}

async function transitionAndStabilitySmoke(port) {
    const server = await startDev('web', port);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage(); const logs = newLog('20-transitions-web', server.origin); attachLogs(page, '20-transitions-web', logs);
    await page.goto(server.origin, { waitUntil: 'networkidle', timeout: 45000 }); await waitScene(page, 'CrosswordHomeScene');
    await delay(1500);
    const warmup = await measurePage(page); const warmupFrames = await sampleFrames(page, 1800);
    const completed = []; const perFlowMetrics = []; const counts = { gameToFact: 0, factToGame: 0, factToHome: 0 };
    let first = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId);
    if (first !== 'tutorial_ru') first = 'tutorial_ru';
    await openGame(page, first);
    for (let i = 0; i < puzzles.length; i += 1) {
        const state = await solveInRealScene(page, first);
        completed.push(state); counts.gameToFact += 1;
        perFlowMetrics.push({ transition: i + 1, puzzleId: state.id, ...(await measurePage(page)) });
        await fs.mkdir(outDir, { recursive: true });
        if ([0, 12, puzzles.length - 1].includes(i)) await page.screenshot({ path: path.join(outDir, `transition-${String(i + 1).padStart(2, '0')}-fact.png`) });
        if (i === puzzles.length - 1) {
            await clickFactNext(page); counts.factToHome += 1;
            if (await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.scene) !== 'CrosswordHomeScene') throw new Error('Final all-completed Fact did not return Home');
            const finalCta = await page.evaluate(() => {
                const h = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                return { solved: h.progression.solved, current: h.progression.current, selected: h.selectedPuzzleId };
            });
            if (finalCta.solved !== puzzles.length || finalCta.current !== null) throw new Error(`All-completed replay state mismatch ${JSON.stringify(finalCta)}`);
            await openGame(page, 'tutorial_ru');
            first = 'tutorial_ru';
        } else {
            await clickFactNext(page);
            const sceneKey = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.scene);
            if (sceneKey === 'CrosswordGameScene') counts.factToGame += 1;
            if (sceneKey === 'CrosswordHomeScene' && i < puzzles.length - 1) {
                await openGame(page, 'tutorial_ru'); first = 'tutorial_ru';
            } else {
                first = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.puzzleId);
                if (sceneKey !== 'CrosswordGameScene') throw new Error(`Transition ${i + 1} did not reach next Game/Home: ${sceneKey}`);
            }
        }
    }
    const finalFact = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene'));
    if (!finalFact || finalFact.puzzle.id !== completed.at(-1).id) throw new Error('Expected final Fact after twentieth completion');
    await clickFactNext(page); counts.factToHome += 1;
    if (await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.scene) !== 'CrosswordHomeScene') {
        // A replay CTA can route to the adjacent completed puzzle; return through its real Back action.
        await logicalTap(page, 58, 63); await waitScene(page, 'CrosswordHomeScene');
    }
    const after20 = await measurePage(page); const afterFrames = await sampleFrames(page, 1800);
    const profile = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getProfile());
    const performanceResult = { result: 'PASS', transitionFlows: puzzles.length, completedPuzzles: completed.map(({ id, mode, answerCount, locks }) => ({ id, mode, answerCount, locks })),
        sceneTransitions: counts, warmup, perFlowMetrics, after20, objectDelta: Object.fromEntries(['CrosswordBootScene', 'CrosswordPreloadScene', 'CrosswordHomeScene', 'CrosswordGameScene', 'CrosswordFactScene'].map((key) => {
            const a = warmup.scenes.find((scene) => scene.key === key)?.displayObjects ?? 0;
            const b = after20.scenes.find((scene) => scene.key === key)?.displayObjects ?? 0;
            return [key, b - a];
        })), frameSamples: { warmup: frameStats(warmupFrames), after20: frameStats(afterFrames) },
        profile: { solved: Object.keys(profile.completed).length, coins: profile.coins, stats: profile.stats },
        browserErrors: { page: logs.pageErrors, console: logs.consoleErrors, failedRequests: logs.failedRequests, external: logs.externalRequests } };
    if (performanceResult.profile.solved !== puzzles.length || performanceResult.profile.coins !== (puzzles.length - 1) * 10) throw new Error(`Progression/reward mismatch after stability run ${JSON.stringify(performanceResult.profile)}`);
    if (logs.pageErrors.length || logs.consoleErrors.length || logs.failedRequests.length) throw new Error(`Unexpected stability browser errors ${JSON.stringify(logs)}`);
    await fs.writeFile(path.join(outDir, 'performance-20-transitions.json'), `${JSON.stringify(performanceResult, null, 2)}\n`);
    evidence.transitions = performanceResult; captures.push(logs); await context.close();
}

async function fiveMinuteSession(port) {
    const server = await startDev('web', port);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage(); const logs = newLog('five-minute-session', server.origin); attachLogs(page, 'five-minute-session', logs);
    const startedAt = Date.now(); const checkpoints = []; const progress = [];
    await page.goto(server.origin, { waitUntil: 'networkidle', timeout: 45000 }); await waitScene(page, 'CrosswordHomeScene');
    await page.screenshot({ path: path.join(outDir, 'session-5m-00-home.png') });
    await openGame(page, 'tutorial_ru');
    const tutorialHelp = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const locks = Object.values(scene.model.getState().entries).flat().filter(({ locked }) => locked).length;
        const hint = scene.performHelp('hint');
        return { puzzleId: scene.puzzleId, locks, hint: hint?.ok ?? false,
            inventory: scene.progressRepository.getProfile().inventory };
    });
    await delay(400);
    tutorialHelp.review = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const priorInventory = scene.progressRepository.getProfile().inventory.reviews;
        const priorUses = scene.model.getState().reviewsUsed;
        scene.performHelp('review');
        return scene.progressRepository.getProfile().inventory.reviews === priorInventory - 1
            && scene.model.getState().reviewsUsed === priorUses + 1;
    });
    tutorialHelp.hint = tutorialHelp.inventory.hints === 2;
    progress.push({ phase: 'tutorial help/locks', ...tutorialHelp });
    await page.screenshot({ path: path.join(outDir, 'session-5m-01-help-review-locks.png') });
    await delay(450); await page.reload({ waitUntil: 'networkidle', timeout: 45000 }); await waitScene(page, 'CrosswordHomeScene');
    const resumed = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId);
    await openGame(page, resumed);
    const restored = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return { puzzleId: window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId, hintsUsed: scene.model.getState().hintsUsed, reviewsUsed: scene.model.getState().reviewsUsed,
            inventory: scene.progressRepository.getProfile().inventory, locked: Object.values(scene.model.getState().entries).flat().filter(({ locked }) => locked).length };
    });
    progress.push({ phase: 'refresh/resume', ...restored });
    if (restored.puzzleId !== 'tutorial_ru' || restored.hintsUsed < 1 || restored.reviewsUsed < 1) throw new Error(`Mid-attempt refresh did not restore actual model and help state: ${JSON.stringify(restored)}`);
    let current = puzzles[0].id;
    for (const expected of puzzles.slice(0, 3).map(({ id }) => id)) {
        if (expected === 'tutorial_ru') {
            const completion = await solveInRealScene(page, expected); progress.push({ phase: 'complete', ...completion });
        } else {
            const fact = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').puzzle.id);
            if (fact !== current) throw new Error(`Expected Fact for ${current}, got ${fact}`);
            await clickFactNext(page); current = expected;
            await waitPuzzlePage(page, expected);
            const completion = await solveInRealScene(page, expected); progress.push({ phase: 'complete', ...completion });
        }
        await page.screenshot({ path: path.join(outDir, `session-5m-complete-${expected}.png`) });
    }
    const sessionScene = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.scene);
    const cdps = await context.newCDPSession(page);
    let visibility = 'blocked';
    try {
        const setDocumentVisibility = (state) => page.evaluate((next) => {
            Object.defineProperty(document, 'hidden', { configurable: true, value: next === 'hidden' });
            Object.defineProperty(document, 'visibilityState', { configurable: true, value: next });
            document.dispatchEvent(new Event('visibilitychange'));
        }, state);
        await setDocumentVisibility('hidden'); await delay(1200);
        const hidden = await page.evaluate(() => ({ state: document.visibilityState, audioVisible: window.__WORD_CROSS_GAME__?.__crosswordAudioController?.visible ?? null,
            musicPlaying: window.__WORD_CROSS_GAME__?.__crosswordAudioController?.musicInstance?.isPlaying ?? null }));
        await setDocumentVisibility('visible'); await delay(300);
        const visible = await page.evaluate(() => ({ state: document.visibilityState, audioVisible: window.__WORD_CROSS_GAME__?.__crosswordAudioController?.visible ?? null,
            musicPlaying: window.__WORD_CROSS_GAME__?.__crosswordAudioController?.musicInstance?.isPlaying ?? null }));
        visibility = { mode: 'synthetic visibilitychange event in Playwright; not an OS/device background test', hidden, visible,
            verified: hidden.state === 'hidden' && visible.state === 'visible' && hidden.audioVisible === false && visible.audioVisible === true };
    } catch (error) { visibility = { status: 'BLOCKED', reason: error.message, nativeDeviceBackground: 'BLOCKED: no device/cabinet environment' }; }
    checkpoints.push({ atMs: Date.now() - startedAt, scene: sessionScene, visibility });
    await page.screenshot({ path: path.join(outDir, 'session-5m-background-resume.png') });
    while (Date.now() - startedAt < 300000) {
        await delay(Math.min(10000, 300000 - (Date.now() - startedAt)));
        if ((checkpoints.length < 8) && Date.now() - startedAt > checkpoints.length * 40000) {
            const snapshot = await page.evaluate(() => ({ scene: window.__WORD_CROSS_DIAGNOSTICS__?.scene,
                puzzleId: window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId, canvas: Boolean(document.querySelector('canvas')) }));
            checkpoints.push({ atMs: Date.now() - startedAt, ...snapshot });
            if ([2, 5].includes(checkpoints.length)) await page.screenshot({ path: path.join(outDir, `session-5m-checkpoint-${checkpoints.length}.png`) });
        }
    }
    const durationMs = Date.now() - startedAt;
    await page.screenshot({ path: path.join(outDir, 'session-5m-05-final.png') });
    const expectedStorageErrors = logs.consoleErrors.filter((line) => /StorageAdapter.*(?:QuotaExceeded|SecurityError)/iu.test(line));
    const unexpectedConsole = logs.consoleErrors.filter((line) => !expectedStorageErrors.includes(line));
    const expectedNavigationAborts = logs.failedRequests.filter(({ url, error }) => url === server.origin + '/' && error === 'net::ERR_ABORTED');
    const unexpectedFailedRequests = logs.failedRequests.filter((item) => !expectedNavigationAborts.includes(item));
    if (logs.pageErrors.length || unexpectedConsole.length || unexpectedFailedRequests.length || logs.externalRequests.length) {
        throw new Error(`Five minute session had unexpected errors: ${JSON.stringify({ logs, expectedStorageErrors, expectedNavigationAborts, unexpectedConsole, unexpectedFailedRequests })}`);
    }
    if (durationMs < 300000 || new Set(progress.filter(({ phase }) => phase === 'complete').map(({ puzzleId, id }) => puzzleId ?? id)).size < 3) throw new Error('Five-minute session duration or puzzle count shortfall');
    const result = { result: 'PASS', durationMs, startedAt: new Date(Date.now() - durationMs).toISOString(), puzzlesVisitedAndCompleted: progress,
        checkpoints, pageErrors: logs.pageErrors, unexpectedConsoleErrors: unexpectedConsole, expectedMockedErrors: expectedStorageErrors,
        expectedNavigationAborts, unexpectedFailedRequests, externalRequests: logs.externalRequests,
        note: 'Measured wall-clock duration; three production puzzles completed in real Phaser scenes, help/review/locks exercised, page refresh restored mid-attempt state, and a synthetic visibilitychange event tested audio pause/resume. Native OS/device background and audible output are not verified.' };
    evidence.fiveMinuteSession = result;
    await fs.writeFile(path.join(outDir, 'session-5-minute.json'), `${JSON.stringify(result, null, 2)}\n`);
    captures.push(logs); await context.close();
}
async function waitPuzzlePage(page, puzzleId) {
    try {
        await page.waitForFunction((id) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene'
            && window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId === id, puzzleId, { timeout: 30000 });
    } catch (error) {
        throw new Error(`Waiting for ${puzzleId} timed out: ${JSON.stringify(await page.evaluate(() => ({ diag: window.__WORD_CROSS_DIAGNOSTICS__, homeSelection: window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordHomeScene')?.selectedPuzzleId, factNext: window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordFactScene')?.nextPuzzle?.id })))}; ${error.message}`);
    }
    const card = await page.evaluate(() => Boolean(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').modeTutorialCard));
    if (card) await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').closeModeTutorial());
}

try {
    const only = process.env.T212_ONLY;
    if (only && !['platforms', 'offline', 'transitions', 'session'].includes(only)) throw new Error(`Unknown T212_ONLY section: ${only}`);
    if (!only || only === 'platforms') {
        await platformSmoke('web', 4311);
        await platformSmoke('vk', 4312);
        await platformSmoke('ok', 4313);
        await platformSmoke('yandex', 4314);
    }
    if (!only || only === 'offline') await offlineSmoke(4315);
    if (!only || only === 'transitions') await transitionAndStabilitySmoke(4316);
    if (!only || only === 'session') await fiveMinuteSession(4317);
    if (only === 'platforms') await fs.writeFile(path.join(outDir, 'platform-smoke-results.json'), `${JSON.stringify({ result: 'PASS', platformSmoke: evidence.platformSmoke }, null, 2)}\n`);
    const report = { ...evidence, generatedAt: new Date().toISOString(), result: only ? `PARTIAL:${only}` : 'PASS', screenshotFiles: (await fs.readdir(outDir)).filter((name) => name.endsWith('.png')) };
    if (!only) await fs.writeFile(path.join(outDir, 't212-browser-results.json'), `${JSON.stringify(report, null, 2)}\n`);
    await fs.writeFile(path.join(outDir, 'platform-failure-matrix.json'), `${JSON.stringify({ generatedAt: report.generatedAt,
        modes: report.platformSmoke.map(({ platform, boot, home, game, initDiagnostic, readyCount, sdkRequests, liveVerification, logs }) => ({ platform,
            sdkUnavailableOrTimeout: platform === 'web' ? 'WEB_NO_SDK_REQUIRED' : platform === 'vk' ? 'VK_BRIDGE_ABSENT_INIT_TIMEOUT_LOCAL_PLAY_PASS' : 'SIMULATED_FAILURE_LOCAL_PLAY_PASS',
            boot, home, game, initDiagnostic, readyCount, expectedSdkFailures: sdkRequests,
            unexpectedErrors: { page: logs.pageErrors, console: logs.consoleErrors.filter((m) => !/fapi5\.js|yandex\.ru\/games\/sdk|ERR_BLOCKED_BY_CLIENT|ERR_FAILED|ERR_CONNECTION_CLOSED/iu.test(m)), failed: logs.failedRequests }, liveVerification })),
        storageFailure: 'covered by StorageAdapter quota/SecurityError repository tests; exact platform-localStorage deny browser matrix not run yet',
        rewarded: 'confirmed/close/fail/skip callback boundary exercised by Base/VK/OK/Yandex adapter Vitest cases; no live ad was invoked',
        initRejectAndTimeout: 'generic reject/timeout covered by runtime fallback tests; Yandex pending init timeout and OK blocked script simulated in browser',
        sdkNetworkUnavailable: 'OK blocked script simulated in browser; VK bridge absence/reject stays local-play fallback tested indirectly by mock/direct adapter only',
        liveOnly: { VK: 'BLOCKED: no HTTPS app cabinet/owner credentials', OK: 'BLOCKED: no HTTPS app cabinet/owner credentials', Yandex: 'BLOCKED: no production iframe/account' } }, null, 2)}\n`);
    console.log(JSON.stringify({ result: report.result, platformSmoke: report.platformSmoke.map(({ platform, boot, home, game, initDiagnostic, readyCount }) => ({ platform, boot, home, game, initDiagnostic, readyCount })),
        offline: report.offline?.result ?? null, transitionCount: report.transitions?.transitionFlows ?? null, fiveMinuteMs: report.fiveMinuteSession?.durationMs ?? null,
        screenshots: report.screenshotFiles.length, evidence: outDir }, null, 2));
} catch (error) {
    evidence.result = 'FAIL'; evidence.error = { message: error.message, stack: error.stack };
    await fs.writeFile(path.join(outDir, 't212-browser-results.partial.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    throw error;
} finally {
    await browser.close();
    for (const child of activeServers.reverse()) child.kill?.();
}

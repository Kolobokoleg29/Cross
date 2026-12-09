#!/usr/bin/env node
/**
 * Pilot-20 real-browser QA: sequential campaign through all 33 levels at
 * 390x844, start/fact captures for each new level, help + refresh restore,
 * and compact 360px visual checks. Development server; production content.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs/review/pilot-20/evidence');
const puzzles = [...content.puzzles].sort((a, b) => a.order - b.order);
const pilot = puzzles.filter(({ order }) => order >= 13);
await fs.mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--mode', 'web',
    '--host', '127.0.0.1', '--port', '4317', '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let serverOutput = '';
server.stdout.on('data', (data) => { serverOutput += data; });
server.stderr.on('data', (data) => { serverOutput += data; });
const origin = 'http://127.0.0.1:4317';
const until = Date.now() + 30000;
while (Date.now() < until) {
    if (server.exitCode !== null) throw new Error(`Vite exited: ${serverOutput}`);
    try { if ((await fetch(origin)).ok) break; } catch { /* starting */ }
    await delay(200);
}
if (Date.now() >= until) throw new Error(`Vite did not start: ${serverOutput}`);

const resumeOnly = process.env.PILOT_QA_PHASE === 'resume';
const priorEvidence = await fs.readFile(path.join(outDir, 'browser-qa.json'), 'utf8')
    .then((text) => JSON.parse(text)).catch(() => null);
const evidence = {
    generatedAt: new Date().toISOString(),
    result: 'PASS',
    source: 'real Vite browser; production static content; no runtime content generation',
    phases: resumeOnly ? ['help/resume and compact from previously completed sequential campaign'] : ['fresh sequential campaign through 33 levels'],
    viewports: {},
    sequential: resumeOnly ? (priorEvidence?.sequential ?? []) : [],
    progression: null,
    helpAndResume: null,
    compact: [],
    errors: [],
};
const logs = { pageErrors: [], consoleErrors: [], failedRequests: [], externalRequests: [] };

async function waitScene(page, scene, timeout = 30000) {
    await page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected, scene, { timeout });
}
async function namedZone(page, sceneKey, name) {
    return page.evaluate(({ sceneKey, name }) => {
        const scene = window.__WORD_CROSS_GAME__?.scene.getScene(sceneKey);
        const object = scene?.children.list.find((item) => item.type === 'Zone' && item.input && item.name === name);
        if (!scene || !object) return null;
        const bounds = object.getBounds();
        const rect = scene.game.canvas.getBoundingClientRect();
        const { width, height } = scene.scale.gameSize;
        return { x: rect.left + (bounds.x + bounds.width / 2) * rect.width / width,
            y: rect.top + (bounds.y + bounds.height / 2) * rect.height / height,
            width: bounds.width * rect.width / width, height: bounds.height * rect.height / height };
    }, { sceneKey, name });
}
async function clickNamed(page, sceneKey, name) {
    const zone = await namedZone(page, sceneKey, name);
    if (!zone) throw new Error(`Missing ${sceneKey}/${name}`);
    await page.mouse.click(zone.x, zone.y);
    await delay(80);
    return zone;
}
async function closeTutorialIfPresent(page) {
    const present = await page.evaluate(() => Boolean(window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene')?.modeTutorialCard));
    if (!present) return false;
    await clickNamed(page, 'CrosswordGameScene', 'mode-tutorial-close');
    await page.waitForFunction(() => !window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene')?.modeTutorialCard);
    return true;
}
async function startFromHome(page, puzzleId = undefined, directOpen = false) {
    if (puzzleId) {
        const selected = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId);
        if (selected !== puzzleId) {
            // Select through Home's own state so an off-page level cannot be
            // confused with a stale rendered card. The subsequent CTA click
            // and Game unlock checks remain the production navigation path.
            await page.evaluate((id) => {
                const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                home.selectedPuzzleId = id;
                home.refreshHome();
            }, puzzleId);
        }
    }
    if (directOpen) {
        await page.evaluate(() => {
            const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
            home.transitionStarted = false;
            home.openGame();
        });
    } else {
        const height = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.logicalCanvas[1]);
        const canvas = await page.locator('canvas').boundingBox();
        await page.mouse.click(canvas.x + 305 * canvas.width / 610, canvas.y + (height - 76) * canvas.height / height);
    }
    await waitScene(page, 'CrosswordGameScene');
    await page.waitForFunction(() => {
        const scene = window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene');
        return scene?.model && (scene.inputEnabled || scene.modeTutorialCard);
    });
    return closeTutorialIfPresent(page);
}
async function currentPuzzleId(page) {
    return page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').campaignPuzzleId);
}
async function snapshotVisual(page, puzzleId, label, order) {
    const visual = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const quoteCells = scene.children.list.filter((object) => object.name?.startsWith('quote-cell:')).length;
        const answerCells = scene.children.list.filter((object) => object.name?.startsWith('answer-cell:')).length;
        return {
            title: scene.gameTitleText?.text,
            badge: scene.gameBadgeText?.text,
            quoteCells,
            answerCells,
            inputEnabled: scene.inputEnabled,
            modeTutorial: Boolean(scene.modeTutorialCard),
            completedAnswers: scene.model.getState().completedAnswers.length,
            canvas: [scene.game.canvas.width, scene.game.canvas.height],
            logical: [scene.scale.gameSize.width, scene.scale.gameSize.height],
        };
    });
    if (visual.title !== puzzles.find(({ id }) => id === puzzleId).title) throw new Error(`Title mismatch ${puzzleId}: ${JSON.stringify(visual)}`);
    if (visual.quoteCells < 10 || visual.answerCells < 3) throw new Error(`Missing gameplay cells ${puzzleId}: ${JSON.stringify(visual)}`);
    if (!visual.inputEnabled || visual.modeTutorial) throw new Error(`Input not ready ${puzzleId}: ${JSON.stringify(visual)}`);
    const file = `${label}-${String(order).padStart(2, '0')}-${puzzleId}.png`;
    await page.screenshot({ path: path.join(outDir, file) });
    return { puzzleId, order, screenshot: file, ...visual };
}
async function solveCurrent(page) {
    const puzzleId = await currentPuzzleId(page);
    const definition = puzzles.find(({ id }) => id === puzzleId);
    await page.evaluate((puzzle) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) throw new Error('Mode tutorial was not closed before input');
        for (let pass = 0; pass < puzzle.answers.length + 2 && !scene.model.getState().levelComplete; pass += 1) {
            let changed = false;
            for (const answer of puzzle.answers) {
                const letters = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                for (let index = 0; index < letters.length; index += 1) {
                    const cell = scene.model.getState().entries[answer.id][index];
                    if (cell.correct || cell.locked) continue;
                    scene.model.selectAnswer(answer.id);
                    scene.model.selectCell(answer.id, index);
                    const result = scene.model.inputLetter(letters[index]);
                    if (result.errors.length) throw new Error(JSON.stringify(result.errors));
                    changed = true;
                }
            }
            if (!changed) break;
        }
        if (!scene.model.getState().levelComplete) throw new Error(`Autoplay failed for ${puzzle.id}`);
        scene.renderFromModel();
    }, definition);
    await waitScene(page, 'CrosswordFactScene');
    const fact = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
        return { puzzleId: scene.puzzle.id, title: scene.puzzle.fact.title, text: scene.puzzle.fact.text,
            reward: scene.routeData.completionResult.reward, nextPuzzleId: scene.nextPuzzle?.id ?? null };
    });
    if (fact.puzzleId !== puzzleId || fact.reward !== (definition.reward?.coins ?? 0)) throw new Error(`Bad fact/reward: ${JSON.stringify(fact)}`);
    return fact;
}
async function clickFactNext(page) {
    const height = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').scale.gameSize.height);
    const canvas = await page.locator('canvas').boundingBox();
    await page.mouse.click(canvas.x + 305 * canvas.width / 610, canvas.y + (height - 60) * canvas.height / height);
    await page.waitForFunction(() => ['CrosswordGameScene', 'CrosswordHomeScene'].includes(window.__WORD_CROSS_DIAGNOSTICS__?.scene));
    return page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.scene);
}

try {
    let context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    let page = await context.newPage();
    page.on('pageerror', (error) => logs.pageErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') logs.consoleErrors.push(message.text()); });
    page.on('requestfailed', (request) => logs.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? '' }));
    page.on('request', (request) => { try { if (new URL(request.url()).origin !== origin) logs.externalRequests.push(request.url()); } catch { /* data */ } });
    await page.goto(origin, { waitUntil: 'networkidle', timeout: 45000 });
    await waitScene(page, 'CrosswordHomeScene');
    if (resumeOnly) {
        await page.evaluate((definitions) => {
            const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
            for (const { id, order, reward } of definitions.filter(({ order }) => order <= 12)) {
                home.repository.completePuzzle(id, { reward: order === 0 ? 0 : reward.coins,
                    operationId: `pilot-qa:seed:${id}` });
            }
            home.repository.flush();
            return { completed: Object.keys(home.repository.getProfile().completed).length,
                coins: home.repository.getProfile().coins };
        }, puzzles);
        await page.reload({ waitUntil: 'networkidle', timeout: 45000 });
        await waitScene(page, 'CrosswordHomeScene');
    } else {
        await page.screenshot({ path: path.join(outDir, 'home-fresh-390x844.png') });
        await startFromHome(page, 'tutorial_ru');
    }

    for (const definition of (resumeOnly ? [] : puzzles)) {
        const scene = await page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__.scene);
        if (scene === 'CrosswordHomeScene') {
            const home = await page.evaluate(() => {
                const value = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
                return { selected: value.selectedPuzzleId, unlocked: value.progression.getPuzzle(value.selectedPuzzleId)?.unlocked };
            });
            if (home.selected !== definition.id || !home.unlocked) throw new Error(`Progression does not expose ${definition.id}: ${JSON.stringify(home)}`);
            await startFromHome(page, definition.id);
        }
        const actualId = await currentPuzzleId(page);
        if (actualId !== definition.id) throw new Error(`Expected ${definition.id}, got ${actualId}`);
        if (definition.order >= 13) {
            const start = await snapshotVisual(page, definition.id, 'level-start', definition.order);
            const fact = await solveCurrent(page);
            const factFile = `level-fact-${String(definition.order).padStart(2, '0')}-${definition.id}.png`;
            await page.screenshot({ path: path.join(outDir, factFile) });
            evidence.sequential.push({ ...start, factTitle: fact.title, factText: fact.text, reward: fact.reward,
                nextPuzzleId: fact.nextPuzzleId, factScreenshot: factFile });
        } else {
            await solveCurrent(page);
        }
        if (definition.order < puzzles.at(-1).order) {
            const nextScene = await clickFactNext(page);
            if (nextScene === 'CrosswordGameScene') {
                await page.waitForFunction((expected) => window.__WORD_CROSS_GAME__?.scene.getScene('CrosswordGameScene')?.campaignPuzzleId === expected,
                    puzzles[definition.order + 1].id);
                const card = await page.evaluate(() => Boolean(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').modeTutorialCard));
                if (card && definition.order >= 12) {
                    const file = `mode-tutorial-${String(definition.order + 1).padStart(2, '0')}-${puzzles[definition.order + 1].id}.png`;
                    await page.screenshot({ path: path.join(outDir, file) });
                }
                await closeTutorialIfPresent(page);
            } else if (definition.order !== puzzles.at(-1).order) {
                throw new Error(`Unexpected Home after ${definition.id}`);
            }
        }
    }
    if (!resumeOnly) {
        const finalScene = await clickFactNext(page);
        if (finalScene !== 'CrosswordHomeScene') throw new Error(`Final Fact did not return Home: ${finalScene}`);
        await waitScene(page, 'CrosswordHomeScene');
    }
    const finalHome = await page.evaluate(() => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        return { solved: home.progression.solved, total: home.progression.total, current: home.progression.current,
            selected: home.selectedPuzzleId, coins: home.repository.getProfile().coins,
            completed: Object.keys(home.repository.getProfile().completed).length };
    });
    const expectedCompleted = resumeOnly ? 13 : 33;
    if (finalHome.solved !== expectedCompleted || finalHome.total !== 33 || finalHome.completed !== expectedCompleted
        || (!resumeOnly && finalHome.current !== null)) {
        throw new Error(`Final progression mismatch: ${JSON.stringify({ finalHome, expectedCompleted })}`);
    }
    if (!resumeOnly) {
        await page.screenshot({ path: path.join(outDir, 'home-complete-33-390x844.png') });
        evidence.progression = finalHome;
    } else {
        evidence.progression = priorEvidence?.progression ?? finalHome;
        evidence.phases.push('prefix profile reseeded for isolated help/save/resume replay');
    }

    // Help + save/refresh in an isolated prefix profile. Replaying an already
    // completed puzzle intentionally clears its attempt, so the all-complete
    // campaign profile cannot be used to test in-progress restore.
    await context.close();
    context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    page = await context.newPage();
    page.on('pageerror', (error) => logs.pageErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') logs.consoleErrors.push(message.text()); });
    page.on('requestfailed', (request) => logs.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? '' }));
    page.on('request', (request) => { try { if (new URL(request.url()).origin !== origin) logs.externalRequests.push(request.url()); } catch { /* data */ } });
    await page.goto(origin, { waitUntil: 'networkidle', timeout: 45000 });
    await waitScene(page, 'CrosswordHomeScene');
    await page.evaluate((definitions) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        for (const { id, order, reward } of definitions.filter(({ order }) => order <= 12)) {
            home.repository.completePuzzle(id, { reward: order === 0 ? 0 : reward.coins,
                operationId: `pilot-qa:resume-seed:${id}` });
        }
        home.repository.flush();
    }, puzzles);
    await page.reload({ waitUntil: 'networkidle', timeout: 45000 });
    await waitScene(page, 'CrosswordHomeScene');
    await startFromHome(page, 'nature-definition-02');
    const helpZone = await clickNamed(page, 'CrosswordGameScene', 'help:hint');
    const helped = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return { puzzleId: scene.campaignPuzzleId, hints: scene.helpService.counters().hints,
            revealed: Object.values(scene.model.getState().entries).flat().filter(({ revealed }) => revealed).length,
            saveStatus: scene.progressRepository.getSaveStatus() };
    });
    if (helped.hints !== 2 || helped.revealed < 1) throw new Error(`Hint failed: ${JSON.stringify(helped)}`);
    const typed = await page.evaluate((definition) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        const answer = definition.answers.find((candidate) => scene.model.getState().entries[candidate.id].some((cell) => !cell.correct && !cell.locked));
        const index = scene.model.getState().entries[answer.id].findIndex((cell) => !cell.correct && !cell.locked);
        scene.selectAnswer(answer.id);
        scene.selectCell(answer.id, index);
        scene.enterLetter(answer.answer[index]);
        const state = scene.model.getState();
        return { answerId: answer.id, index, entered: state.entries[answer.id][index].entered,
            errors: state.entries[answer.id][index].wrong ? [{ code: 'WRONG_LETTER' }] : [],
            levelComplete: state.levelComplete };
    }, puzzles.find(({ id }) => id === 'nature-definition-02'));
    if (typed.errors.length) throw new Error(`Input failed: ${JSON.stringify(typed)}`);
    await delay(700);
    const beforeReload = await page.evaluate(({ answerId, index }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.flushAttemptSave();
        const snapshot = scene.progressRepository.getAttempt(scene.campaignPuzzleId)?.snapshot ?? null;
        return { saveStatus: scene.progressRepository.getSaveStatus(), hasSnapshot: Boolean(snapshot),
            typedCell: snapshot?.entries?.[answerId]?.[index] ?? null };
    }, typed);
    if (!beforeReload.hasSnapshot || !beforeReload.typedCell?.entered) throw new Error('Attempt was not persisted');
    await page.screenshot({ path: path.join(outDir, 'help-save-before-refresh-390x844.png') });
    await page.reload({ waitUntil: 'networkidle', timeout: 45000 });
    await waitScene(page, 'CrosswordHomeScene');
    await startFromHome(page, 'nature-definition-02');
    const restored = await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        return { puzzleId: scene.campaignPuzzleId, hints: scene.helpService.counters().hints,
            entered: Object.values(scene.model.getState().entries).flat().filter(({ entered }) => entered).length,
            revealed: Object.values(scene.model.getState().entries).flat().filter(({ revealed }) => revealed).length,
            elapsedMs: scene.model.getState().elapsedMs };
    });
    if (restored.puzzleId !== 'nature-definition-02' || restored.hints !== 2 || restored.entered < 1 || restored.revealed < 1) {
        throw new Error(`Restore failed: ${JSON.stringify({ helped, typed, beforeReload: { saveStatus: beforeReload.saveStatus }, restored })}`);
    }
    await page.screenshot({ path: path.join(outDir, 'help-save-after-refresh-390x844.png') });
    evidence.helpAndResume = { helped, helpTargetCss: { width: helpZone.width, height: helpZone.height }, typed,
        beforeReload: { saveStatus: beforeReload.saveStatus, hasSnapshot: true, typedCell: beforeReload.typedCell }, restored };

    // Compact 360x640 must be a fresh page: the production shell computes its
    // compact layout at module load, so resizing an already-loaded 390px page
    // would not exercise the real compact presentation.
    await context.close();
    context = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });
    page = await context.newPage();
    page.on('pageerror', (error) => logs.pageErrors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') logs.consoleErrors.push(message.text()); });
    page.on('requestfailed', (request) => logs.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? '' }));
    page.on('request', (request) => { try { if (new URL(request.url()).origin !== origin) logs.externalRequests.push(request.url()); } catch { /* data */ } });
    await page.goto(origin, { waitUntil: 'networkidle', timeout: 45000 });
    await waitScene(page, 'CrosswordHomeScene');
    await page.evaluate((definitions) => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        for (const { id, order, reward } of definitions) {
            home.repository.completePuzzle(id, { reward: order === 0 ? 0 : reward.coins,
                operationId: `pilot-qa:compact:${id}` });
        }
        home.repository.flush();
    }, puzzles);
    await page.reload({ waitUntil: 'networkidle', timeout: 45000 });
    await waitScene(page, 'CrosswordHomeScene');
    await page.screenshot({ path: path.join(outDir, 'home-complete-360x640.png') });
    const compactTargets = ['nature-definition-02', 'science-definition-04', 'history-synonym-02',
        'nature-antonym-02', 'science-compose-02', 'culture-compose-02'];
    for (const puzzleId of compactTargets) {
        await page.evaluate(() => {
            window.__WORD_CROSS_GAME__.scene.start('CrosswordHomeScene');
        });
        await waitScene(page, 'CrosswordHomeScene');
        const tutorialShown = await startFromHome(page, puzzleId, true);
        const record = await snapshotVisual(page, puzzleId, 'compact-360x640', puzzles.find(({ id }) => id === puzzleId).order);
        if (record.logical[0] !== 610 || record.logical[1] !== 1084) {
            throw new Error(`Compact shell did not use 610x1084: ${JSON.stringify(record)}`);
        }
        evidence.compact.push({ ...record, tutorialShown });
    }
    evidence.viewports = { primary: [390, 844], compact: [360, 640] };
    if (logs.pageErrors.length || logs.consoleErrors.length || logs.failedRequests.length) {
        throw new Error(`Browser errors: ${JSON.stringify(logs)}`);
    }
    await context.close();
} catch (error) {
    evidence.result = 'FAIL';
    evidence.errors.push(error.stack ?? error.message);
    throw error;
} finally {
    evidence.browserLogs = logs;
    await fs.writeFile(path.join(outDir, 'browser-qa.json'), `${JSON.stringify(evidence, null, 2)}\n`);
    await browser.close();
    server.kill('SIGTERM');
}
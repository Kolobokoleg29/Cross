import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium as playwrightChromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const productionPuzzles = content.puzzles.filter(({ devOnly }) => devOnly !== true);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'docs/review/t208/evidence');
const tmpVideoDir = path.join(evidence, '.video-tmp');
const baseUrl = process.env.T208_BASE_URL ?? 'http://127.0.0.1:3003';
await fs.mkdir(evidence, { recursive: true });
await fs.rm(tmpVideoDir, { recursive: true, force: true });
await fs.mkdir(tmpVideoDir, { recursive: true });

let browserType = playwrightChromium;
let launchOptions = { headless: true };
try {
    const { default: lambdaChromium } = await import('@sparticuz/chromium');
    launchOptions = { headless: true, args: lambdaChromium.args, executablePath: await lambdaChromium.executablePath() };
} catch {
    if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
}
const browser = await browserType.launch(launchOptions);
const errors = [];
const failedRequests = [];
const externalRequests = [];
const viewports = [
    { width: 390, height: 844, file: 'home-390x844.png' },
    { width: 360, height: 640, file: 'home-360x640.png' },
    { width: 596, height: 1280, file: 'home-596x1280.png' },
];
try {
    for (const viewport of viewports) {
        const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
        page.on('pageerror', (error) => errors.push(`${viewport.file}: ${error.message}`));
        page.on('console', (message) => { if (message.type() === 'error') errors.push(`${viewport.file}: ${message.text()}`); });
        page.on('requestfailed', (request) => failedRequests.push(`${viewport.file}: ${request.url()} ${request.failure()?.errorText ?? ''}`));
        await page.goto(baseUrl, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordHomeScene', null, { timeout: 20000 });
        await page.screenshot({ path: path.join(evidence, viewport.file) });
        await page.close();
    }

    const context = await browser.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
        recordVideo: { dir: tmpVideoDir, size: { width: 390, height: 844 } },
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('requestfailed', (request) => failedRequests.push(`${request.url()} ${request.failure()?.errorText ?? ''}`));
    page.on('request', (request) => {
        try { if (new URL(request.url()).origin !== new URL(baseUrl).origin) externalRequests.push(request.url()); } catch { /* data/blob URLs are not network dependencies */ }
    });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordHomeScene');

    const clickLogical = async (x, y) => {
        const box = await page.locator('canvas').boundingBox();
        if (!box) throw new Error('Phaser canvas not visible');
        await page.mouse.click(box.x + (x / 610) * box.width, box.y + (y / 1356) * box.height);
    };
    const sceneName = () => page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__?.scene);
    const waitScene = async (expected) => page.waitForFunction((name) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === name, expected, { timeout: 12000 });
    const waitPuzzle = async (puzzleId) => page.waitForFunction((id) => (
        window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene'
        && window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId === id
    ), puzzleId, { timeout: 12000 });
    const launchSelectedPuzzle = async (puzzleId) => {
        await clickLogical(305, 1260);
        await waitPuzzle(puzzleId);
    };
    const solveOnController = async (puzzleId) => {
        await waitPuzzle(puzzleId);
        const puzzle = content.puzzles.find(({ id }) => id === puzzleId);
        if (!puzzle) throw new Error(`No embedded puzzle for ${puzzleId}`);
        await page.evaluate((answers) => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
            if (scene.modeTutorialCard) scene.closeModeTutorial();
            for (let pass = 0; pass < 3; pass += 1) {
                let changed = false;
                for (const answer of answers) {
                    scene.model.selectAnswer(answer.id);
                    const normalized = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                    for (let index = 0; index < normalized.length; index += 1) {
                        const cell = scene.model.getState().entries[answer.id][index];
                        if (cell.locked || cell.revealed || cell.correct) continue;
                        scene.model.selectCell(answer.id, index);
                        scene.model.inputLetter(normalized[index]);
                        changed = true;
                    }
                }
                if (!changed) break;
            }
            scene.renderFromModel();
            return scene.model.getState();
        }, puzzle.answers.map(({ id, answer }) => ({ id, answer })));
        try { await waitScene('CrosswordFactScene'); await page.waitForTimeout(250); }
        catch (error) {
            const status = await page.evaluate(() => {
                const gameScene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                const factScene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
                return { diagnostics: window.__WORD_CROSS_DIAGNOSTICS__, gamePuzzle: gameScene.model?.getState()?.puzzleId, state: gameScene.model?.getState(), gameCompletionRecorded: gameScene.completionRecorded, gameTransitionStarted: gameScene.transitionStarted, completed: gameScene.progressRepository?.getProfile()?.completed, factTransitionStarted: factScene.transitionStarted, factNext: factScene.nextPuzzle?.id, active: window.__WORD_CROSS_GAME__.scene.getScenes(true).map((scene) => scene.scene.key) };
            });
            throw new Error(`Fact transition timed out after ${puzzleId}: ${JSON.stringify(status)}`);
        }
        const completion = await page.evaluate(() => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
            return {
                puzzleId: scene.puzzle.id,
                reward: scene.routeData.completionResult.reward,
                nextPuzzleId: scene.nextPuzzle?.id ?? null,
                congratulatoryHeading: scene.children.list.some((object) => object.text === 'Поздравляем!'),
                ctaLabel: scene.children.list.map((object) => object.text).find((text) => ['Далее', 'Следующая тема', 'К списку пазлов'].includes(text)) ?? null,
            };
        });
        if (!completion.congratulatoryHeading) throw new Error(`Fact heading missing for ${puzzleId}`);
        return completion;
    };

    // First tutorial solve, then refresh and replay. The replay must show zero reward.
    await launchSelectedPuzzle('tutorial_ru');
    await page.screenshot({ path: path.join(evidence, 'tutorial-game-390x844.png') });
    const firstTutorial = await solveOnController('tutorial_ru');
    if (firstTutorial.reward !== 0 || firstTutorial.nextPuzzleId !== 'nature-definition-01') throw new Error(`Unexpected tutorial completion: ${JSON.stringify(firstTutorial)}`);
    await page.screenshot({ path: path.join(evidence, 'fact-tutorial-390x844.png') });
    await page.reload({ waitUntil: 'networkidle' });
    await waitScene('CrosswordHomeScene');
    const attemptsBeforeLockedRoute = await page.evaluate(() => Object.keys(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getProfile().attempts));

    // Settings persist and update the persisted audio/reduced-motion state.
    await clickLogical(556, 76);
    const modalOpened = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').modalOpen);
    if (!modalOpened) throw new Error('Home settings modal did not open');
    await page.screenshot({ path: path.join(evidence, 'settings-modal-390x844.png') });
    await clickLogical(180, 585); // SFX toggle
    await clickLogical(180, 761); // reduced motion toggle
    const settingsWhileOpen = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getSettings());
    await clickLogical(305, 855);
    const settings = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getSettings());
    if (settings.sound !== false || settings.reducedMotion !== true) throw new Error(`Settings failed to persist: ${JSON.stringify(settings)}`);

    // A direct locked deep link must return Home without creating an attempt.
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').scene.start('CrosswordGameScene', { puzzleId: 'history-definition-01' }));
    await waitScene('CrosswordHomeScene');
    const lockedResult = await page.evaluate(() => {
        const profile = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getProfile();
        return { hasAttempt: Object.hasOwn(profile.attempts, 'history-definition-01'), solved: Object.keys(profile.completed).length };
    });
    if (lockedResult.hasAttempt || lockedResult.solved !== 1) throw new Error(`Locked route changed state: ${JSON.stringify(lockedResult)}`);
    await page.waitForTimeout(600);

    // Replay the completed tutorial. Its accepted completion is idempotent and pays zero.
    await clickLogical(305, 340);
    const replaySelected = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId);
    await page.screenshot({ path: path.join(evidence, 'home-replay-selected-390x844.png') });
    await clickLogical(305, 1260);
    if (replaySelected !== 'tutorial_ru') throw new Error(`Expected tutorial replay, got ${replaySelected}`);
    await waitPuzzle('tutorial_ru');
    const replay = await solveOnController('tutorial_ru');
    if (replay.reward !== 0 || replay.nextPuzzleId !== 'nature-definition-01') throw new Error(`Replay was not idempotent: ${JSON.stringify(replay)}`);
    await page.screenshot({ path: path.join(evidence, 'fact-replay-zero-reward-390x844.png') });
    await clickLogical(305, 1290);
    await waitPuzzle('nature-definition-01');

    // Regression: return from order 1 with a saved attempt after arriving via Fact/next.
    await page.evaluate(() => {
        const game = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        game.selectCell('a1', 0);
        game.enterLetter('Л');
    });
    await clickLogical(76, 84);
    await waitScene('CrosswordHomeScene');
    const homeResume = await page.evaluate(() => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        const profile = home.repository.getProfile();
        return {
            selectedPuzzleId: home.selectedPuzzleId,
            currentPuzzleId: home.progression.current?.id,
            topicPointer: profile.currentPuzzleByTopic.nature,
            hasAttempt: Boolean(home.repository.getAttempt('nature-definition-01')),
            cta: home.selectionObjects.map((object) => object.text).find((text) => text === 'Продолжить') ?? null,
        };
    });
    if (homeResume.selectedPuzzleId !== 'nature-definition-01'
        || homeResume.currentPuzzleId !== 'nature-definition-01'
        || homeResume.topicPointer !== 'nature-definition-01'
        || !homeResume.hasAttempt || homeResume.cta !== 'Продолжить') {
        throw new Error(`Home failed to resume the returned attempt: ${JSON.stringify(homeResume)}`);
    }
    await page.screenshot({ path: path.join(evidence, 'home-return-resume-390x844.png') });
    await clickLogical(305, 1260);
    await waitPuzzle('nature-definition-01');

    // Complete every remaining embedded production puzzle in order and assert all next routes plus the end CTA.
    let expectedId = 'nature-definition-01';
    while (expectedId) {
        const completion = await solveOnController(expectedId);
        const definitionIndex = content.puzzles.findIndex(({ id }) => id === expectedId);
        const expectedNext = productionPuzzles[definitionIndex + 1]?.id ?? null;
        if (completion.nextPuzzleId !== expectedNext) throw new Error(`Wrong next route after ${expectedId}: ${completion.nextPuzzleId} !== ${expectedNext}`);
        expectedId = expectedNext;
        if (expectedId) {
            await clickLogical(305, 1290);
            await waitPuzzle(expectedId);
        }
    }
    const endFact = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').nextPuzzle);
    if (endFact !== null) throw new Error('Final puzzle unexpectedly had a next puzzle');
    await page.screenshot({ path: path.join(evidence, 'fact-final-no-next-390x844.png') });
    await clickLogical(305, 1290);
    await waitScene('CrosswordHomeScene');
    const finalProfile = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getProfile());
    if (Object.keys(finalProfile.completed).length !== productionPuzzles.length || finalProfile.coins !== (productionPuzzles.length - 1) * 10 || finalProfile.stats.levelsCompleted !== productionPuzzles.length) {
        throw new Error(`Final profile mismatch: completed=${Object.keys(finalProfile.completed).length}; coins=${finalProfile.coins}; levels=${finalProfile.stats.levelsCompleted}`);
    }
    await page.screenshot({ path: path.join(evidence, 'home-complete-390x844.png') });

    // Replay tutorial after all later-order levels are completed: the immediate order-1 successor must not be skipped.
    await page.waitForTimeout(400);
    await clickLogical(305, 340);
    await page.waitForTimeout(150); // allow Phaser's input list to pick up freshly rebuilt selection/button zones
    const finalReplaySelection = await page.evaluate(() => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        return { selected: home.selectedPuzzleId, current: home.progression.current?.id ?? null, transitionStarted: home.transitionStarted };
    });
    await clickLogical(305, 1260);
    try { await waitPuzzle('tutorial_ru'); }
    catch (error) {
        const state = await page.evaluate(() => ({ diagnostics: window.__WORD_CROSS_DIAGNOSTICS__, active: window.__WORD_CROSS_GAME__.scene.getScenes(true).map((scene) => scene.scene.key), homeSelected: window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId, homeTransition: window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').transitionStarted, route: window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').routeData }));
        throw new Error(`All-completed replay did not start: ${JSON.stringify({ finalReplaySelection, state })}`);
    }
    const fullyCompletedReplay = await solveOnController('tutorial_ru');
    if (fullyCompletedReplay.reward !== 0
        || fullyCompletedReplay.nextPuzzleId !== 'nature-definition-01'
        || fullyCompletedReplay.ctaLabel !== 'Следующая тема') {
        throw new Error(`Replay skipped its immediate successor: ${JSON.stringify(fullyCompletedReplay)}`);
    }
    await page.screenshot({ path: path.join(evidence, 'fact-replay-all-completed-next-order1-390x844.png') });
    const postReplayProfile = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').repository.getProfile());
    if (postReplayProfile.coins !== (productionPuzzles.length - 1) * 10 || Object.keys(postReplayProfile.completed).length !== productionPuzzles.length) {
        throw new Error('Fully-completed replay modified completion or reward state');
    }

    const origin = new URL(baseUrl).origin;
    if (externalRequests.some((url) => { try { return new URL(url).origin !== origin; } catch { return false; } })) throw new Error(`External request(s): ${externalRequests.join(', ')}`);
    if (errors.length || failedRequests.length) throw new Error(`Browser errors=${JSON.stringify(errors)} failedRequests=${JSON.stringify(failedRequests)}`);
    await page.close();
    await context.close();
    const videos = await fs.readdir(tmpVideoDir);
    const sourceVideo = videos.find((name) => name.endsWith('.webm'));
    if (!sourceVideo) throw new Error('Playwright did not produce a WebM recording');
    await fs.copyFile(path.join(tmpVideoDir, sourceVideo), path.join(evidence, 't208-progression-390x844.webm'));
    await fs.rm(tmpVideoDir, { recursive: true, force: true });
    console.log(JSON.stringify({ result: 'PASS', viewports: viewports.map(({ width, height }) => `${width}x${height}`), tutorial: firstTutorial, replay, homeReturnResume: homeResume, allCompletedReplay: fullyCompletedReplay, final: { completed: Object.keys(finalProfile.completed).length, coins: finalProfile.coins, levelsCompleted: finalProfile.stats.levelsCompleted }, lockedRoute: lockedResult, settings, errors, failedRequests, externalRequests, evidence }, null, 2));
} finally {
    await browser.close();
}

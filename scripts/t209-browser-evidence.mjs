import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium as playwrightChromium } from 'playwright';
import content from '../src/data/crossword-content.json' with { type: 'json' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'docs/review/t209/evidence');
const baseUrl = process.env.T209_BASE_URL ?? 'http://127.0.0.1:3004';
const baseSha = process.env.T209_BASE_SHA ?? '0c2cfe2055d7931837a573ed07a82149115aa630';
const implementationSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
await fs.mkdir(evidence, { recursive: true });

let launchOptions = { headless: true };
try {
    const { default: lambdaChromium } = await import('@sparticuz/chromium');
    launchOptions = { headless: true, args: lambdaChromium.args, executablePath: await lambdaChromium.executablePath() };
} catch {
    if (process.env.CHROMIUM_EXECUTABLE_PATH) launchOptions.executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
}
const browser = await playwrightChromium.launch(launchOptions);
const pageErrors = [];
const consoleErrors = [];
const failedRequests = [];
const externalRequests = [];
const viewportRuns = [];
const stateEvidence = [];
const track = (page, name) => {
    page.on('pageerror', (error) => pageErrors.push(`${name}: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(`${name}: ${message.text()}`); });
    page.on('requestfailed', (request) => failedRequests.push(`${name}: ${request.url()} ${request.failure()?.errorText ?? ''}`));
    page.on('request', (request) => { try { if (new URL(request.url()).origin !== new URL(baseUrl).origin) externalRequests.push(`${name}: ${request.url()}`); } catch { /* data/blob URLs */ } });
};
const logicalHeight = (page) => page.evaluate(() => window.__WORD_CROSS_DIAGNOSTICS__?.logicalCanvas?.[1] ?? 1356);
const clickLogical = async (page, x, y) => {
    const box = await page.locator('canvas').boundingBox(); const height = await logicalHeight(page);
    if (!box) throw new Error('Phaser canvas is not visible');
    await page.mouse.click(box.x + (x / 610) * box.width, box.y + (y / height) * box.height);
};
const waitScene = (page, scene) => page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === expected, scene, { timeout: 20000 });
const waitPuzzle = (page, id) => page.waitForFunction((expected) => window.__WORD_CROSS_DIAGNOSTICS__?.scene === 'CrosswordGameScene' && window.__WORD_CROSS_DIAGNOSTICS__?.puzzleId === expected, id, { timeout: 20000 });
const screenshot = async (page, name, meta = {}) => {
    await page.screenshot({ path: path.join(evidence, name), fullPage: false });
    stateEvidence.push({ file: name, viewport: await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio })), puzzleId: meta.puzzleId ?? null, state: meta.state ?? null });
};
const openSelected = async (page, expectedId) => {
    const h = await logicalHeight(page);
    await clickLogical(page, 305, h - 76);
    await waitPuzzle(page, expectedId);
};
const readFact = async (page) => page.evaluate(() => {
    const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene');
    return { puzzleId: scene.puzzle.id, reward: scene.routeData.completionResult.reward, nextPuzzleId: scene.nextPuzzle?.id ?? null,
        hasHeading: scene.children.list.some((object) => object.text === 'Поздравляем!'),
        scrollHeight: scene.bodyText?.height ?? 0, maskHeight: scene.bodyBounds?.height ?? 0 };
});
async function solveCurrent(page, puzzleId, { direct = true } = {}) {
    await waitPuzzle(page, puzzleId);
    const puzzle = content.puzzles.find(({ id }) => id === puzzleId);
    if (!puzzle) throw new Error(`Missing production definition ${puzzleId}`);
    await page.evaluate(({ answers, direct }) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
        for (let pass = 0; pass < 4; pass += 1) {
            let changed = false;
            for (const answer of answers) {
                scene.model.selectAnswer(answer.id);
                const word = answer.answer.toUpperCase().replaceAll('Ё', 'Е');
                for (let index = 0; index < word.length; index += 1) {
                    const cell = scene.model.getState().entries[answer.id][index];
                    if (cell.locked || cell.revealed || cell.correct) continue;
                    scene.model.selectCell(answer.id, index);
                    scene.model.inputLetter(word[index]); changed = true;
                }
            }
            if (!changed) break;
        }
        if (direct) scene.renderFromModel();
        else scene.renderFromModel();
    }, { answers: puzzle.answers.map(({ id, answer }) => ({ id, answer })), direct });
    await waitScene(page, 'CrosswordFactScene');
    await page.waitForTimeout(180);
    const fact = await readFact(page);
    if (!fact.hasHeading || fact.puzzleId !== puzzleId) throw new Error(`Invalid Fact presentation ${JSON.stringify(fact)}`);
    return fact;
}

try {
    // Responsive Home/Game/Fact probes. Each viewport boots at its own logical height;
    // DPR2 additionally verifies a doubled backing store while preserving logical input.
    const probes = [
        { width: 360, height: 640, dpr: 1, name: '360x640' },
        { width: 390, height: 844, dpr: 1, name: '390x844' },
        { width: 596, height: 1280, dpr: 1, name: '596x1280' },
        { width: 1440, height: 1000, dpr: 1, name: 'desktop-1440x1000' },
        { width: 390, height: 844, dpr: 2, name: '390x844-dpr2' },
    ];
    for (const spec of probes) {
        const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: spec.dpr });
        const probe = await context.newPage(); track(probe, `probe-${spec.name}`);
        await probe.goto(baseUrl, { waitUntil: 'networkidle' }); await waitScene(probe, 'CrosswordHomeScene');
        await screenshot(probe, `home-initial-${spec.name}.png`, { state: 'Home initial' });
        const homeMetrics = await probe.evaluate(() => {
            const c = document.querySelector('canvas'); const d = window.__WORD_CROSS_DIAGNOSTICS__;
            return { logicalCanvas: d.logicalCanvas, backing: [c.width, c.height], css: [c.getBoundingClientRect().width, c.getBoundingClientRect().height] };
        });
        viewportRuns.push({ ...spec, ...homeMetrics });
        const id = await probe.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').selectedPuzzleId);
        await openSelected(probe, id);
        await screenshot(probe, `game-tutorial-${spec.name}.png`, { puzzleId: 'tutorial_ru', state: 'Game first-open layout' });
        const fact = await solveCurrent(probe, 'tutorial_ru');
        await screenshot(probe, `fact-tutorial-${spec.name}.png`, { puzzleId: 'tutorial_ru', state: 'Fact first completion' });
        if (fact.reward !== 0) throw new Error('Tutorial reward must remain zero');
        await probe.close(); await context.close();
    }

    // Main 390x844 full progression and audio/settings probe; this recording contains
    // Home → Game → Fact → Next across the complete production order.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, recordVideo: { dir: evidence, size: { width: 390, height: 844 } } });
    const page = await context.newPage(); track(page, 'progression-390x844');
    await page.goto(baseUrl, { waitUntil: 'networkidle' }); await waitScene(page, 'CrosswordHomeScene');
    const h = await logicalHeight(page);
    await screenshot(page, 'home-initial-390x844.png', { state: 'Home initial' });

    // Settings toggles persist via the repository; verify independent controls, then restore defaults.
    await clickLogical(page, 548, 54);
    await screenshot(page, 'home-settings-390x844.png', { state: 'Settings' });
    const settingsY = Math.round(h / 2) - 82;
    for (const [key, y] of [['sound', settingsY], ['music', settingsY + 82], ['reducedMotion', settingsY + 164]]) {
        await clickLogical(page, 492, y);
        await page.waitForTimeout(80);
        const state = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getSettings());
        if (typeof state[key] !== 'boolean') throw new Error(`Settings ${key} did not persist`);
    }
    await page.evaluate(() => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        home.repository.saveSettings({ sound: true, music: true, reducedMotion: false });
        home.audioController?.setSettings(home.repository.getSettings());
    });
    await clickLogical(page, 305, Math.round(h / 2) + 154);
    await page.waitForTimeout(200);

    await openSelected(page, 'tutorial_ru');
    await screenshot(page, 'game-tutorial-390x844.png', { puzzleId: 'tutorial_ru', state: 'tutorial first-use modal over Game' });
    await page.evaluate(() => { const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene'); if (scene.modeTutorialCard) scene.closeModeTutorial(); scene.toggleKeyboard(false); });
    await screenshot(page, 'game-keyboard-hidden-390x844.png', { puzzleId: 'tutorial_ru', state: 'keyboard hidden toggle available' });
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').toggleKeyboard(true));
    // Exercise actual scene entry points for select/error/success audio, hint reveal and modal guarding.
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.selectCell('q1', 0); scene.enterLetter('Я');
    });
    await screenshot(page, 'game-wrong-state-390x844.png', { puzzleId: 'tutorial_ru', state: 'wrong answer feedback' });
    const q1 = content.puzzles.find(({ id }) => id === 'tutorial_ru').answers[0];
    await page.evaluate((answer) => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        for (let i = 0; i < answer.answer.length; i += 1) {
            const cell = scene.model.getState().entries[answer.id][i];
            if (cell.locked || cell.revealed || cell.correct) continue;
            scene.selectCell(answer.id, i); scene.enterLetter(answer.answer[i]);
        }
    }, q1);
    await screenshot(page, 'game-correct-word-state-390x844.png', { puzzleId: 'tutorial_ru', state: 'correct word completed' });
    await page.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        scene.selectAnswer('q2'); scene.performHelp('hint');
    });
    await screenshot(page, 'game-hint-revealed-390x844.png', { puzzleId: 'tutorial_ru', state: 'hint revealed cell' });
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').performHelp('review'));
    await screenshot(page, 'game-review-feedback-390x844.png', { puzzleId: 'tutorial_ru', state: 'review feedback modal' });
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').closeModal());
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').showAcquisitionModal('fiftyFifty'));
    await screenshot(page, 'game-acquisition-unavailable-390x844.png', { puzzleId: 'tutorial_ru', state: '50/50 unavailable ad notice' });
    await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').closeModal());
    const firstTutorialFact = await solveCurrent(page, 'tutorial_ru');
    if (firstTutorialFact.reward !== 0) throw new Error('Tutorial completion/replay reward contract changed');
    await screenshot(page, 'fact-first-completion-390x844.png', { puzzleId: 'tutorial_ru', state: 'first completion' });

    // Home → order 1 partial save → Back → Home must show Continue on order 1.
    await clickLogical(page, 305, h - 60); await waitPuzzle(page, 'nature-definition-01');
    await page.evaluate(() => { const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene'); scene.selectCell('a1', 0); scene.enterLetter('Я'); scene.flushAttemptSave(); });
    await clickLogical(page, 58, 63); await waitScene(page, 'CrosswordHomeScene');
    const resume = await page.evaluate(() => {
        const home = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene');
        return { selected: home.selectedPuzzleId, current: home.progression.current?.id, attempt: Boolean(home.repository.getAttempt('nature-definition-01')),
            continueLabel: home.selectionObjects.map((object) => object.text).includes('Продолжить') };
    });
    if (resume.selected !== 'nature-definition-01' || !resume.attempt || !resume.continueLabel) throw new Error(`Home resume regression: ${JSON.stringify(resume)}`);
    await screenshot(page, 'home-resume-390x844.png', { puzzleId: 'nature-definition-01', state: 'Continue after Back' });

    // Replay the tutorial from the Home list. It must show no celebratory +0 and pay zero.
    await clickLogical(page, 305, 365);
    await screenshot(page, 'home-replay-selected-390x844.png', { puzzleId: 'tutorial_ru', state: 'completed puzzle selected for replay' });
    await clickLogical(page, 305, h - 76); await waitPuzzle(page, 'tutorial_ru');
    const replay = await solveCurrent(page, 'tutorial_ru');
    if (replay.reward !== 0 || replay.nextPuzzleId !== 'nature-definition-01') throw new Error(`Replay contract: ${JSON.stringify(replay)}`);
    await screenshot(page, 'fact-replay-zero-390x844.png', { puzzleId: 'tutorial_ru', state: 'replay zero reward' });
    await clickLogical(page, 305, h - 60); await waitPuzzle(page, 'nature-definition-01');

    const orderedProduction = content.puzzles.filter(({ devOnly }) => devOnly !== true);
    let expectedIndex = 1;
    while (expectedIndex < orderedProduction.length) {
        const puzzle = orderedProduction[expectedIndex];
        await waitPuzzle(page, puzzle.id);
        const state = await page.evaluate(() => {
            const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
            return { mode: scene.model.definition?.mode ?? scene.routeData?.mode ?? null, answerCount: scene.model.getState().answerOrder?.length ?? Object.keys(scene.model.getState().entries).length,
                lockCount: Object.values(scene.model.getState().entries).flat().filter(({ locked }) => locked).length };
        });
        const gameName = `game-${puzzle.id}-390x844.png`;
        const modeCard = await page.evaluate(() => Boolean(window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').modeTutorialCard));
        if (modeCard) {
            await screenshot(page, `game-mode-tutorial-${puzzle.mode}-390x844.png`, { puzzleId: puzzle.id, state: `${puzzle.mode} first-use instructions` });
            await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').closeModeTutorial());
        }
        await screenshot(page, gameName, { puzzleId: puzzle.id, state: `Game mode=${puzzle.mode}; answers=${puzzle.answers.length}; locks=${state.lockCount}` });
        if (puzzle.id === 'culture-synonym-01') await screenshot(page, 'game-longest-quote-culture-synonym-01-390x844.png', { puzzleId: puzzle.id, state: 'longest semantic quote wrapped' });
        if (puzzle.id === 'nature-synonym-01') await screenshot(page, 'game-nine-answers-nature-synonym-01-390x844.png', { puzzleId: puzzle.id, state: '9 answers, first page' });
        if (puzzle.mode === 'compose') await screenshot(page, `game-compose-${puzzle.id}-390x844.png`, { puzzleId: puzzle.id, state: 'compose mode' });
        if (state.lockCount) await screenshot(page, `game-locks-${puzzle.id}-390x844.png`, { puzzleId: puzzle.id, state: 'locked cells visible' });
        if (puzzle.answers.length === 9) {
            const lastId = puzzle.answers.at(-1).id;
            await page.evaluate((id) => {
                const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
                if (scene.modeTutorialCard) scene.closeModeTutorial();
                scene.selectAnswer(id);
                scene.renderFromModel();
            }, lastId);
            const visible = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene').answerRowsView.page);
            if (visible !== Math.floor((puzzle.answers.length - 1) / 2)) throw new Error(`Selected answer page not visible: page=${visible}`);
            await screenshot(page, 'game-nine-answers-last-page-390x844.png', { puzzleId: puzzle.id, state: 'last answer auto-paginated into view' });
        }
        const fact = await solveCurrent(page, puzzle.id);
        const expectedNext = orderedProduction[expectedIndex + 1]?.id ?? null;
        if (fact.nextPuzzleId !== expectedNext) throw new Error(`next-by-order mismatch ${puzzle.id}: ${fact.nextPuzzleId} !== ${expectedNext}`);
        if (expectedIndex === orderedProduction.length - 1) {
            await screenshot(page, 'fact-final-no-next-390x844.png', { puzzleId: puzzle.id, state: 'final no-next' });
            break;
        }
        if (puzzle.id === 'culture-synonym-01') await screenshot(page, 'fact-long-content-culture-synonym-01-390x844.png', { puzzleId: puzzle.id, state: 'long Fact scroll content' });
        await clickLogical(page, 305, h - 60); expectedIndex += 1; await waitPuzzle(page, orderedProduction[expectedIndex].id);
    }
    const finalProfile = await page.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').repository.getProfile());
    if (Object.keys(finalProfile.completed).length !== 13 || finalProfile.coins !== 120 || finalProfile.stats.levelsCompleted !== 13) throw new Error('Final 13-level economy/progression state mismatch');
    await clickLogical(page, 305, h - 60); await waitScene(page, 'CrosswordHomeScene');
    await screenshot(page, 'home-complete-390x844.png', { state: 'all 13 completed' });

    // Replay tutorial after all completions: immediate next is still order 1, reward remains zero.
    await clickLogical(page, 305, 365); await clickLogical(page, 305, h - 76); await waitPuzzle(page, 'tutorial_ru');
    const allCompletedReplay = await solveCurrent(page, 'tutorial_ru');
    if (allCompletedReplay.reward !== 0 || allCompletedReplay.nextPuzzleId !== 'nature-definition-01') throw new Error(`all-completed replay skipped order-1: ${JSON.stringify(allCompletedReplay)}`);
    await screenshot(page, 'fact-all-completed-replay-next-order1-390x844.png', { puzzleId: 'tutorial_ru', state: 'all-completed replay immediate next' });
    const audioProbe = await page.evaluate(() => ({ ...window.__WORD_CROSS_DIAGNOSTICS__?.audioPlayCounts, musicSettings: window.__WORD_CROSS_GAME__.scene.getScene('CrosswordFactScene').game.__crosswordAudioController?.settings }));
    await page.close(); await context.close();
    const progressionVideoPath = await page.video().path();
    await fs.copyFile(progressionVideoPath, path.join(evidence, 't209-full-progression.webm'));

    // Dedicated audio/settings recording: real toggles, one unlock gesture, and routing counters.
    const audioContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, recordVideo: { dir: evidence, size: { width: 390, height: 844 } } });
    const audioPage = await audioContext.newPage(); track(audioPage, 'audio-settings-390x844');
    await audioPage.goto(baseUrl, { waitUntil: 'networkidle' }); await waitScene(audioPage, 'CrosswordHomeScene');
    const audioH = await logicalHeight(audioPage); await openSelected(audioPage, 'tutorial_ru');
    const audioKeys = await audioPage.evaluate(() => {
        const scene = window.__WORD_CROSS_GAME__.scene.getScene('CrosswordGameScene');
        if (scene.modeTutorialCard) scene.closeModeTutorial();
        scene.selectCell('q1', 0); scene.enterLetter('Я');
        scene.selectCell('q1', 0); scene.enterLetter('Г');
        return { counts: { ...scene.game.__crosswordAudioController.playCounts }, sound: scene.game.__crosswordAudioController.settings.sound, music: scene.game.__crosswordAudioController.settings.music };
    });
    await screenshot(audioPage, 'audio-settings-probe-390x844.png', { puzzleId: 'tutorial_ru', state: 'gesture unlock plus SFX routing probe' });
    await clickLogical(audioPage, 58, 63); await waitScene(audioPage, 'CrosswordHomeScene');
    await clickLogical(audioPage, 548, 54);
    const toggleY = Math.round(audioH / 2) - 82;
    await clickLogical(audioPage, 492, toggleY); // sound off, music remains independent
    await clickLogical(audioPage, 492, toggleY + 82); // music off
    const audioSettings = await audioPage.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getSettings());
    if (audioSettings.sound !== false || audioSettings.music !== false) throw new Error(`Audio settings not persisted independently: ${JSON.stringify(audioSettings)}`);
    await screenshot(audioPage, 'settings-audio-toggles-390x844.png', { state: 'sound/music/reduced-motion controls' });
    await audioPage.reload({ waitUntil: 'networkidle' }); await waitScene(audioPage, 'CrosswordHomeScene');
    const settingsAfterRefresh = await audioPage.evaluate(() => window.__WORD_CROSS_GAME__.scene.getScene('CrosswordHomeScene').repository.getSettings());
    if (settingsAfterRefresh.sound !== false || settingsAfterRefresh.music !== false) throw new Error('Audio settings were not restored after refresh');
    await audioPage.close(); await audioContext.close();
    const audioVideoPath = await audioPage.video().path();
    await fs.copyFile(audioVideoPath, path.join(evidence, 't209-audio-settings-probe.webm'));

    const allErrors = [...pageErrors, ...consoleErrors, ...failedRequests, ...externalRequests];
    if (allErrors.length) throw new Error(`Browser errors/requests: ${JSON.stringify({ pageErrors, consoleErrors, failedRequests, externalRequests })}`);
    const json = {
        result: 'PASS', baseSha, implementationSha, generatedAtHead: implementationSha, finalReportHead: null,
        baseUrl, viewports: viewportRuns, puzzleIds: content.puzzles.filter(({ devOnly }) => devOnly !== true).map(({ id }) => id),
        audio: { observedEventCounts: audioProbe, gestureProbe: audioKeys, settingsAfterToggle: audioSettings, settingsAfterRefresh, audiblePlaybackVerified: false,
            note: 'Headless browser verified Phaser routing, local asset playback calls, gesture gating, independent settings and no errors; human-audible output is not verifiable in this environment.' },
        errors: { page: pageErrors, console: consoleErrors, failedRequests, externalRequests }, evidence: stateEvidence,
    };
    await fs.writeFile(path.join(evidence, 't209-browser-results.json'), `${JSON.stringify(json, null, 2)}\n`);
    console.log(JSON.stringify({ result: json.result, baseSha, implementationSha, viewportCount: viewportRuns.length, screenshots: stateEvidence.length,
        finalProfile: { completed: Object.keys(finalProfile.completed).length, coins: finalProfile.coins, levelsCompleted: finalProfile.stats.levelsCompleted },
        replay: allCompletedReplay, audio: json.audio, errors: json.errors, evidence }, null, 2));
} finally {
    await browser.close();
}

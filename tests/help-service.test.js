import { describe, expect, it, vi } from 'vitest';
import { HelpService } from '../src/game/HelpService.js';
import { QuotePuzzleModel } from '../src/game/QuotePuzzleModel.js';

const definition = (locks = []) => ({
    id: 'help-test',
    answers: [{ id: 'a1', answer: 'КОТ', symbols: [1, 2, 3], locks }],
    quoteCells: [{ symbol: 1 }, { symbol: 2 }, { symbol: 3 }],
});
function makeHarness({ inventory = { hints: 3, reviews: 1, fiftyFifty: 0 }, locks = [] } = {}) {
    const model = new QuotePuzzleModel(definition(locks));
    model.selectAnswer('a1');
    const profile = { inventory: { ...inventory }, processedOperations: {}, attempts: {} };
    const repo = {
        getProfile: () => structuredClone(profile),
        applyInventoryOperation: vi.fn(({ operationId, item, snapshot, metadata }) => {
            if (profile.processedOperations[operationId]) return { ...profile.processedOperations[operationId], duplicate: true };
            if (profile.inventory[item] < 1) return { ok: false, code: 'insufficient-items' };
            profile.inventory[item] -= 1;
            profile.attempts[snapshot.puzzleId] = { snapshot: structuredClone(snapshot), metadata };
            const result = { ok: true, code: 'inventory-consumed' };
            profile.processedOperations[operationId] = result;
            return result;
        }),
        grantInventory: vi.fn(({ operationId, item, quantity }) => {
            if (profile.processedOperations[operationId]) return { ...profile.processedOperations[operationId], duplicate: true };
            profile.inventory[item] += quantity;
            const result = { ok: true, code: 'inventory-granted' };
            profile.processedOperations[operationId] = result;
            return result;
        }),
    };
    let id = 0;
    return { model, repo, profile, service: new HelpService({ model, repository: repo, puzzleId: 'help-test', makeOperationId: () => `op-${++id}` }) };
}

describe('HelpService inventory/model transactions', () => {
    it('consumes one hint, reveals one editable correct cell, saves updated quote and handles final completion', () => {
        const { model, service, profile, repo } = makeHarness();
        for (const [index, letter] of ['К', 'О'].entries()) {
            model.selectCell('a1', index);
            model.inputLetter(letter);
        }
        model.selectCell('a1', 2);
        const before = model.getState().quoteCells.filter((cell) => cell.revealed).length;
        const result = service.perform('hint');
        expect(result.ok).toBe(true);
        expect(profile.inventory.hints).toBe(2);
        expect(model.getState().levelComplete).toBe(true);
        expect(model.getState().quoteCells.filter((cell) => cell.revealed)).toHaveLength(3);
        expect(repo.applyInventoryOperation).toHaveBeenCalledTimes(1);
        expect(repo.applyInventoryOperation.mock.calls[0][0].snapshot.levelComplete).toBe(true);
        expect(before).toBe(2);
    });

    it('does not spend when there is no editable hint candidate', () => {
        const { service, profile, repo } = makeHarness({ locks: [{ letterIndex: 0, kind: 'single' }, { letterIndex: 1, kind: 'single' }, { letterIndex: 2, kind: 'single' }] });
        const result = service.perform('hint');
        expect(result).toMatchObject({ ok: false, code: 'NO_HINT_CANDIDATE' });
        expect(profile.inventory.hints).toBe(3);
        expect(repo.applyInventoryOperation).not.toHaveBeenCalled();
    });

    it('reviews clean and incorrect answers; a duplicate review consumes nothing and wrong cells remain editable', () => {
        const { model, service, profile } = makeHarness();
        expect(service.perform('review').result.reviewStatus).toBe('clean');
        expect(profile.inventory.reviews).toBe(0);
        profile.inventory.reviews = 1;
        const second = service.perform('review');
        expect(second).toMatchObject({ ok: false, code: 'review-duplicate' });
        expect(profile.inventory.reviews).toBe(1);
        model.selectCell('a1', 0);
        model.inputLetter('Б');
        profile.inventory.reviews = 1;
        const errors = service.perform('review');
        expect(errors.result.reviewStatus).toBe('errors');
        expect(errors.result.errors).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'WRONG_LETTER', answerId: 'a1', letterIndex: 0 })]));
        expect(model.getState().entries.a1[0]).toMatchObject({ entered: 'Б', wrong: true, locked: false });
        expect(profile.inventory.reviews).toBe(0);
    });

    it('applies fifty-fifty once and preserves exact required letters across restore', () => {
        const { model, service, profile } = makeHarness({ inventory: { hints: 3, reviews: 1, fiftyFifty: 1 } });
        const result = service.perform('fiftyFifty');
        expect(result.ok).toBe(true);
        const required = new Set('КОТ');
        expect(model.getFiftyFiftyDisabledLetters('a1').some((letter) => required.has(letter))).toBe(false);
        expect(model.getFiftyFiftyDisabledLetters('a1')).toContain('А');
        expect(profile.inventory.fiftyFifty).toBe(0);
        const restored = new QuotePuzzleModel(definition());
        restored.restore(profile.attempts['help-test'].snapshot);
        expect(restored.getFiftyFiftyDisabledLetters('a1')).toEqual(model.getFiftyFiftyDisabledLetters('a1'));
        profile.inventory.fiftyFifty = 1;
        expect(service.perform('fiftyFifty')).toMatchObject({ ok: false, code: 'FIFTY_FIFTY_ALREADY_APPLIED' });
        expect(profile.inventory.fiftyFifty).toBe(1);
    });
});

describe('confirmed rewarded acquisition', () => {
    it('does not reward unavailable ads, closes, errors, or duplicate callbacks; confirmed callback grants once', () => {
        const { service, profile, repo } = makeHarness({ inventory: { hints: 0, reviews: 1, fiftyFifty: 0 } });
        const show = vi.fn();
        expect(service.acquireRewarded({ action: 'hint', platform: { capabilities: { ads: false } }, platformManager: { showRewardedVideo: show } })).toMatchObject({ code: 'unavailable' });
        expect(show).not.toHaveBeenCalled();
        let reward; let close; let error;
        const platformManager = { showRewardedVideo: (onReward, onClose, onError) => { reward = onReward; close = onClose; error = onError; } };
        service.acquireRewarded({ action: 'hint', platform: { capabilities: { ads: true } }, platformManager });
        close();
        reward();
        expect(profile.inventory.hints).toBe(0);
        service.acquireRewarded({ action: 'hint', platform: { capabilities: { ads: true } }, platformManager });
        reward(); reward(); error();
        expect(profile.inventory.hints).toBe(1);
        expect(repo.grantInventory).toHaveBeenCalledTimes(1);
    });

    it('settles timeout and ignores a later confirmed callback without granting inventory', () => {
        const { model, repo, profile } = makeHarness({ inventory: { hints: 0, reviews: 1, fiftyFifty: 0 } });
        let timeout;
        const clearTimeoutFn = vi.fn();
        const service = new HelpService({ model, repository: repo, puzzleId: 'help-test',
            makeOperationId: () => 'timeout-op', setTimeoutFn: (fn) => { timeout = fn; return 7; }, clearTimeoutFn });
        let reward; const settled = vi.fn();
        service.acquireRewarded({ action: 'hint', platform: { capabilities: { ads: true } },
            platformManager: { showRewardedVideo: (onReward) => { reward = onReward; } }, onSettled: settled });
        timeout(); reward();
        expect(settled).toHaveBeenCalledWith('timeout');
        expect(clearTimeoutFn).toHaveBeenCalledWith(7);
        expect(repo.grantInventory).not.toHaveBeenCalled();
        expect(profile.inventory.hints).toBe(0);
    });

    it('blocks double requests while active and gives each later user request a distinct operation id', () => {
        const { service, profile, repo } = makeHarness({ inventory: { hints: 0, reviews: 1, fiftyFifty: 0 } });
        const callbacks = [];
        const platform = { capabilities: { ads: true } };
        const platformManager = { showRewardedVideo: (...args) => callbacks.push(args) };
        const first = service.acquireRewarded({ action: 'hint', platform, platformManager });
        expect(service.acquireRewarded({ action: 'hint', platform, platformManager })).toMatchObject({ code: 'busy' });
        callbacks[0][0](); callbacks[0][0](); callbacks[0][1]();
        const second = service.acquireRewarded({ action: 'hint', platform, platformManager });
        expect(second.operationId).not.toBe(first.operationId);
        callbacks[1][2]();
        expect(profile.inventory.hints).toBe(1);
        expect(repo.grantInventory).toHaveBeenCalledTimes(1);
    });
});

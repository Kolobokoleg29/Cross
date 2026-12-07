let nextOperation = 0;
const operationId = (prefix) => `${prefix}:${Date.now()}:${++nextOperation}`;
const ACTIONS = Object.freeze({ hint: 'hints', review: 'reviews', fiftyFifty: 'fiftyFifty' });

/** Coordinates accepted model operations with the durable crossword inventory journal. */
export class HelpService {
    constructor({ model, repository, puzzleId, metadata = {}, makeOperationId = operationId } = {}) {
        if (!model || !repository || typeof repository.applyInventoryOperation !== 'function') {
            throw new TypeError('HelpService requires a model and transactional progress repository.');
        }
        Object.assign(this, { model, repository, puzzleId, metadata, makeOperationId });
        this.pending = new Set();
    }

    counters() { return { ...this.repository.getProfile().inventory }; }

    perform(action) {
        const item = ACTIONS[action];
        if (!item) return { ok: false, code: 'invalid-action' };
        if (this.pending.has(action)) return { ok: false, code: 'busy' };
        if (this.counters()[item] < 1) return { ok: false, code: 'insufficient-items', item };
        this.pending.add(action);
        const before = this.model.serialize();
        try {
            const state = this.model.getState();
            let result;
            if (action === 'hint') result = this.model.revealSelectedCell();
            else if (action === 'review') result = this.model.review();
            else result = this.model.applyFiftyFifty(state.selectedAnswerId);
            const operationError = result.errors?.find(({ code }) => code !== 'WRONG_LETTER');
            if (operationError || result.reviewDuplicate) {
                this.model.restore(before);
                return { ok: false, code: result.reviewDuplicate ? 'review-duplicate' : operationError?.code ?? 'model-error', result };
            }
            const operation = this.repository.applyInventoryOperation({
                operationId: this.makeOperationId(action), item, snapshot: this.model.serialize(), metadata: this.metadata,
            });
            if (!operation.ok) {
                this.model.restore(before);
                return { ...operation, result };
            }
            return { ok: true, action, item, result, counters: this.counters() };
        } finally {
            this.pending.delete(action);
        }
    }

    acquireRewarded({ action, platform, platformManager, onGranted = () => {}, onSettled = () => {} } = {}) {
        const item = ACTIONS[action];
        if (!item) return { ok: false, code: 'invalid-action' };
        if (this.pending.has(`reward:${action}`)) return { ok: false, code: 'busy' };
        const id = this.makeOperationId(`reward:${action}`);
        if (platform?.capabilities?.ads !== true || typeof platformManager?.showRewardedVideo !== 'function') {
            return { ok: false, code: 'unavailable', operationId: id };
        }
        this.pending.add(`reward:${action}`);
        let settled = false;
        let rewarded = false;
        const finish = (reason) => {
            if (settled) return;
            settled = true;
            this.pending.delete(`reward:${action}`);
            onSettled(reason);
        };
        try {
            platformManager.showRewardedVideo(() => {
                if (settled || rewarded) return;
                rewarded = true;
                const grant = this.repository.grantInventory({ operationId: id, item, quantity: 1 });
                if (grant.ok) onGranted(this.counters());
            }, () => finish('close'), () => finish('error'));
            return { ok: true, code: 'requested', operationId: id };
        } catch {
            finish();
            return { ok: false, code: 'error', operationId: id };
        }
    }
}

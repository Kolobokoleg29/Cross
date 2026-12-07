/** Transaction facade over the single crossword save document. */
export class EconomyService {
    constructor(progressRepository) {
        if (!progressRepository || typeof progressRepository.transact !== 'function') {
            throw new TypeError('EconomyService requires a CrosswordProgressRepository.');
        }
        this.repository = progressRepository;
    }

    reward({ operationId, amount }) {
        return this.repository.transact({ operationId, type: 'reward', amount });
    }

    spend({ operationId, amount }) {
        return this.repository.transact({ operationId, type: 'spend', amount });
    }

    buy({ operationId, item, quantity = 1, unitPrice }) {
        return this.repository.transact({ operationId, type: 'buy', item, quantity, amount: unitPrice });
    }

    refund({ operationId, item, quantity = 1, amount = 0 }) {
        return this.repository.transact({ operationId, type: 'refund', item, quantity, amount });
    }
}

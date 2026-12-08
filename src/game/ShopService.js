import { EconomyService } from './EconomyService.js';
import { CROSSWORD_SHOP_CATALOG } from './crosswordShopConfig.js';

/** Coin-only catalog facade; the repository remains authoritative for funds and inventory. */
export class ShopService {
    constructor(repository, { economy = new EconomyService(repository), catalog = CROSSWORD_SHOP_CATALOG } = {}) {
        if (!repository || typeof repository.transact !== 'function') throw new TypeError('ShopService requires a CrosswordProgressRepository.');
        this.repository = repository;
        this.economy = economy;
        this.catalog = catalog;
    }

    list() { return Object.values(this.catalog).map((offer) => ({ ...offer })); }

    buy(item, { operationId, quantity = 1 } = {}) {
        const offer = this.catalog[item];
        if (!offer || offer.item !== item) return { ok: false, code: 'invalid-item' };
        if (!Number.isSafeInteger(quantity) || quantity < 1) return { ok: false, code: 'invalid-quantity' };
        return this.economy.buy({ operationId, item, quantity, unitPrice: offer.unitPrice });
    }
}

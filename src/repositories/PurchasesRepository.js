// src/repositories/PurchasesRepository.js
import { StorageAdapter } from './StorageAdapter';
import { eventBus } from './EventBus';

export class PurchasesRepository {
    constructor() {
        this.adapter = new StorageAdapter('game_purchases');
        const data = this.adapter.getData();
        this._adsRemoved = !!data.adsRemoved;
        this._starterPackBought = !!data.starterPackBought;
    }

    get adsRemoved() { return this._adsRemoved; }
    get starterPackBought() { return this._starterPackBought; }

    setAdsRemoved(value) {
        this._adsRemoved = !!value;
        this._persist();
        eventBus.emit('purchasesChanged', { adsRemoved: this._adsRemoved });
    }

    setStarterPackBought(value) {
        this._starterPackBought = !!value;
        this._persist();
        eventBus.emit('purchasesChanged', { starterPackBought: this._starterPackBought });
    }

    _persist() {
        const data = this.adapter.getData();
        data.adsRemoved = this._adsRemoved;
        data.starterPackBought = this._starterPackBought;
        this.adapter.save();
    }
}
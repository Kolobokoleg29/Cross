// src/repositories/EconomyRepository.js
import { StorageAdapter } from './StorageAdapter';
import { eventBus } from './EventBus';

export class EconomyRepository {
    constructor() {
        // Используем отдельный ключ для монет
        this.adapter = new StorageAdapter('game_economy');
        const data = this.adapter.getData();
        // Стартовое значение 100 монет
        this._coins = data.coins ?? 100;
    }

    getCoins() {
        return this._coins;
    }

    setCoins(value) {
        // Валидация: проверяем, что value – число и не NaN
        const numValue = Number(value);
        if (isNaN(numValue)) {
            console.warn('[EconomyRepository] setCoins: некорректное значение:', value, 'установлено 0');
            this._coins = 0;
        } else {
            this._coins = Math.max(0, Math.floor(numValue));
        }
        this._persist();
        eventBus.emit('coinsUpdated', this._coins);
    }

    addCoins(amount) {
        // Валидация: проверяем, что amount – число, не NaN и > 0
        if (typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
            console.warn('[EconomyRepository] addCoins: некорректное значение:', amount, 'пропущено');
            return this._coins;
        }
        this._coins += Math.floor(amount);
        this._persist();
        eventBus.emit('coinsUpdated', this._coins);
        return this._coins;
    }

    spendCoins(amount) {
        // Валидация: проверяем, что amount – число, не NaN и > 0
        if (typeof amount !== 'number' || isNaN(amount) || amount <= 0) {
            console.warn('[EconomyRepository] spendCoins: некорректное значение:', amount, 'пропущено');
            return false;
        }
        const floorAmount = Math.floor(amount);
        if (this._coins < floorAmount) return false;
        this._coins -= floorAmount;
        this._persist();
        eventBus.emit('coinsUpdated', this._coins);
        return true;
    }

    _persist() {
        const data = this.adapter.getData();
        data.coins = this._coins;
        this.adapter.save();
    }
}
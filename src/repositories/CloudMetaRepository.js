// src/repositories/CloudMetaRepository.js
import { StorageAdapter } from './StorageAdapter';

export class CloudMetaRepository {
    constructor() {
        this.adapter = new StorageAdapter('cloud_meta');
        const data = this.adapter.getData();
        this._lastSaveTime = data.lastSaveTime || 0;
    }

    get lastSaveTime() {
        return this._lastSaveTime;
    }

    set lastSaveTime(value) {
        this._lastSaveTime = value;
        this._persist();
    }

    _persist() {
        const data = this.adapter.getData();
        data.lastSaveTime = this._lastSaveTime;
        this.adapter.save();
    }
}
// src/repositories/SettingsRepository.js
import { StorageAdapter } from './StorageAdapter';
import { eventBus } from './EventBus'; // ← правильный путь

export class SettingsRepository {
    constructor() {
        this.adapter = new StorageAdapter('game_settings');
        const data = this.adapter.getData();
        this._isMuted = !!data.isMuted;
        this._isMusicMuted = !!data.isMusicMuted;
        this._isSfxMuted = !!data.isSfxMuted;
    }

    get isMuted() { return this._isMuted; }
    get isMusicMuted() { return this._isMusicMuted; }
    get isSfxMuted() { return this._isSfxMuted; }

    setMuted(value) {
        this._isMuted = !!value;
        this._persist();
        eventBus.emit('settingsChanged', { isMuted: this._isMuted });
    }

    setMusicMuted(value) {
        this._isMusicMuted = !!value;
        this._persist();
        eventBus.emit('settingsChanged', { isMusicMuted: this._isMusicMuted });
    }

    setSfxMuted(value) {
        this._isSfxMuted = !!value;
        this._persist();
        eventBus.emit('settingsChanged', { isSfxMuted: this._isSfxMuted });
    }

    _persist() {
        const data = this.adapter.getData();
        data.isMuted = this._isMuted;
        data.isMusicMuted = this._isMusicMuted;
        data.isSfxMuted = this._isSfxMuted;
        this.adapter.save();
    }
}
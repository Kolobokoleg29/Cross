// src/repositories/ProgressRepository.js
import { StorageAdapter } from './StorageAdapter';
import { eventBus } from './EventBus'; // ← правильный путь (та же папка)

export class ProgressRepository {
    constructor() {
        this.adapter = new StorageAdapter('game_progress');
        const data = this.adapter.getData();
        this._currentLevel = data.currentLevel ?? 1;
        this._masterHistory = data.masterHistory || [];
        this._bonusWords = data.bonusWords || [];
    }

    getCurrentLevel() {
        return this._currentLevel;
    }

    getMasterHistory() {
        return [...this._masterHistory];
    }

    getBonusWords() {
        return [...this._bonusWords];
    }

    completeLevel(levelIndex) {
        if (levelIndex >= this._currentLevel) {
            this._currentLevel = levelIndex + 1;
            this._persist();
            eventBus.emit('levelCompleted', levelIndex);
        }
    }

    recordMasterWord(word) {
        if (!word) return;
        const w = word.toUpperCase();
        const last = this._masterHistory[this._masterHistory.length - 1];
        if (last !== w) {
            this._masterHistory.push(w);
            this._persist();
            eventBus.emit('masterWordAdded', w);
        }
    }

    addBonusWord(word) {
        if (!word) return;
        const w = word.toUpperCase();
        if (!this._bonusWords.includes(w)) {
            this._bonusWords.push(w);
            this._persist();
            eventBus.emit('bonusWordsUpdated', this._bonusWords);
        }
    }

    clearBonusWords() {
        this._bonusWords = [];
        this._persist();
        eventBus.emit('bonusWordsCleared');
    }

    setCurrentLevel(level) {
        const newLevel = Math.max(1, Math.floor(level));
        if (this._currentLevel !== newLevel) {
            this._currentLevel = newLevel;
            this._persist();
            eventBus.emit('levelChanged', this._currentLevel);
        }
    }

    reset() {
        this._currentLevel = 1;
        this._masterHistory = [];
        this._bonusWords = [];
        this._persist();
        eventBus.emit('progressReset');
    }

    _persist() {
        const data = this.adapter.getData();
        data.currentLevel = this._currentLevel;
        data.masterHistory = this._masterHistory;
        data.bonusWords = this._bonusWords;
        this.adapter.save();
    }
}
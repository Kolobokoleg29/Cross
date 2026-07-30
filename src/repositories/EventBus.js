// src/repositories/EventBus.js
export class EventBus {
    constructor() {
        this.listeners = {};
    }

    on(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    }

    off(event, callback) {
        if (!this.listeners[event]) return;
        this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }

    emit(event, data) {
        if (this.listeners[event]) {
            // ✅ ИСПРАВЛЕНО: раньше исключение в одном слушателе прерывало forEach и остальные
            // подписчики этого события не получали вызов вообще.
            this.listeners[event].forEach(cb => {
                try {
                    cb(data);
                } catch (e) {
                    console.error(`[EventBus] Ошибка в обработчике события "${event}":`, e);
                }
            });
        }
    }
}

export const eventBus = new EventBus();
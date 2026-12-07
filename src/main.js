// src/main.js
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { PreloadScene } from './scenes/PreloadScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { GameScene } from './scenes/GameScene.js';
import { MapScene } from './scenes/MapScene.js';
import { soundManager } from './utils/SoundManager.js';
import { devLog } from './utils/logger.js';
import { AnalyticsManager } from './managers/AnalyticsManager.js';
import { eventBus } from './repositories/index.js';
import { loadPlatformSdk } from './platform/index.js';

// Загружаем SDK только текущей платформы. Phaser стартует сразу,
// адаптер платформы при init() дождётся готовности SDK.
loadPlatformSdk();

const config = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: 720,
    height: 1280,
    backgroundColor: '#1a1a2e',
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, PreloadScene, MenuScene, GameScene, MapScene],
};

devLog('🎮 [Main] Запуск Phaser.Game');
const game = new Phaser.Game(config);

// ==========================================
// 🔊 ВОССТАНОВЛЕНИЕ АУДИОКОНТЕКСТА НА МОБИЛЬНЫХ
// ==========================================

// 1. При возвращении в игру (после сворачивания)
game.events.on('resume', () => {
    if (game.sound && game.sound.context && game.sound.context.state === 'suspended') {
        game.sound.context.resume().catch(() => {});
        devLog('🔊 [Audio] Контекст возобновлён (resume)');
    }
});

// 2. При видимости (альтернативный триггер)
game.events.on('visible', () => {
    if (game.sound && game.sound.context && game.sound.context.state === 'suspended') {
        game.sound.context.resume().catch(() => {});
        devLog('🔊 [Audio] Контекст возобновлён (visible)');
    }
});

// 3. При клике/тапе по документу (для разблокировки на iOS)
const resumeAudioOnInteraction = () => {
    if (game.sound && game.sound.context && game.sound.context.state === 'suspended') {
        game.sound.context.resume().catch(() => {});
        devLog('🔊 [Audio] Контекст возобновлён по взаимодействию пользователя');
    }
};

document.addEventListener('click', resumeAudioOnInteraction);
document.addEventListener('touchstart', resumeAudioOnInteraction);

// ==========================================
// 📊 ОТСЛЕЖИВАНИЕ СЕССИЙ (session_end)
// ==========================================

let sessionEndLogged = false;
// ✅ ИСПРАВЛЕНО: раньше logSessionEnd() вызывался без аргументов, хотя ожидает
// (sessionDurationSec, levelsCompleted) — событие session_end всегда уходило с
// duration_sec: undefined, levels_completed: undefined. Теперь считаем реальные значения.
let sessionStartTime = Date.now();
let levelsCompletedThisSession = 0;

eventBus.on('levelCompleted', () => {
    levelsCompletedThisSession++;
});

const logSessionEnd = () => {
    if (sessionEndLogged) return;
    sessionEndLogged = true;
    const sessionDurationSec = Math.round((Date.now() - sessionStartTime) / 1000);
    AnalyticsManager.logSessionEnd(sessionDurationSec, levelsCompletedThisSession);
    devLog('📊 [Analytics] Сессия завершена', { sessionDurationSec, levelsCompletedThisSession });
};

// При сворачивании вкладки
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        soundManager.pauseAll();
        logSessionEnd();
    } else {
        soundManager.resumeAll();
        // Сбрасываем флаг и счётчики, чтобы при следующем сворачивании снова залогировалось
        // корректной длительностью новой под-сессии
        sessionEndLogged = false;
        sessionStartTime = Date.now();
        levelsCompletedThisSession = 0;
    }
});

// При закрытии вкладки / перезагрузке страницы
window.addEventListener('beforeunload', () => {
    logSessionEnd();
});
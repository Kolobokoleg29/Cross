// src/scenes/PreloadScene.js
import { devLog } from '../utils/logger.js';
import Phaser from 'phaser';

export class PreloadScene extends Phaser.Scene {
    constructor() {
        super('PreloadScene');
        this.progressBar = null;
        this.progressBox = null;
        this.loadingText = null;
    }

    preload() {
        const { width, height } = this.cameras.main;

        // 📊 ПРОГРЕСС-БАР ЗАГРУЗКИ
        this.progressBar = this.add.graphics();
        this.progressBox = this.add.graphics();
        this.progressBox.fillStyle(0x222222, 0.8);
        this.progressBox.fillRect(width / 2 - 160, height / 2 - 30, 320, 60);

        this.loadingText = this.add.text(width / 2, height / 2 - 50, 'Загрузка ресурсов...', {
            fontFamily: 'Arial',
            fontSize: '24px',
            color: '#ffffff'
        }).setOrigin(0.5);

        this.load.on('progress', (value) => {
            if (this.progressBar) {
                this.progressBar.clear();
                this.progressBar.fillStyle(0xf1c40f, 1);
                this.progressBar.fillRect(width / 2 - 150, height / 2 - 20, 300 * value, 40);
            }
        });

        this.load.on('complete', () => {
            if (this.progressBar) { this.progressBar.destroy(); this.progressBar = null; }
            if (this.progressBox) { this.progressBox.destroy(); this.progressBox = null; }
            if (this.loadingText) { this.loadingText.destroy(); this.loadingText = null; }
        });

        // --- РЕСУРСЫ ---
        this.load.image('background', 'assets/UI/background.jpg');
        this.load.image('game_bg', 'assets/UI/game_bg.jpg');
        this.load.image('map_bg', 'assets/UI/map_bg.jpg');
        this.load.image('panel_scroll', 'assets/UI/panel_scroll.png');
        this.load.image('panel_square', 'assets/UI/panel_square.png');

        this.load.image('btn_wood_long', 'assets/UI/btn_wood_long_1.png');
        this.load.image('btn_wood_medium', 'assets/UI/btn_wood_medium_1.png');
        this.load.image('btn_play', 'assets/UI/btn_play.png');

        this.load.image('btn_home', 'assets/UI/btn_home.png');
        this.load.image('btn_settings', 'assets/UI/btn_settings.png');
        this.load.image('btn_close', 'assets/UI/btn_close.png');
        this.load.image('btn_shuffle', 'assets/UI/btn_shuffle.png');

        this.load.image('btn_sound_on', 'assets/UI/btn_sound_on.png');
        this.load.image('btn_sound_off', 'assets/UI/btn_sound_off.png');
        this.load.image('icon_music_on', 'assets/UI/icon_music_on.png');
        this.load.image('icon_music_off', 'assets/UI/icon_music_off.png');

        this.load.image('icon_coin', 'assets/UI/icon_coin.png');
        this.load.image('icon_hint', 'assets/UI/icon_hint.png');
        this.load.image('icon_hammer', 'assets/UI/icon_hammer.png');
        this.load.image('icon_ad', 'assets/UI/icon_ad.png');
        this.load.image('icon_chest', 'assets/UI/icon_chest.png');
        this.load.image('icon_lock', 'assets/UI/icon_lock.png');
        this.load.image('icon_restart', 'assets/UI/icon_restart.png');
        this.load.image('icon_scroll', 'assets/UI/icon_scroll.png');
        this.load.image('icon_trophy', 'assets/UI/icon_trophy.png');

        this.load.image('cell_empty', 'assets/UI/cell_empty.png');
        this.load.image('wheel_bg', 'assets/UI/wheel_bg.png');

        this.load.audio('snd_select', 'assets/audio/tile_select.wav');
        this.load.audio('snd_success', 'assets/audio/word_success.wav');
        this.load.audio('snd_error', 'assets/audio/error.wav');
        this.load.audio('snd_victory', 'assets/audio/victory.wav');
        this.load.audio('snd_coin', 'assets/audio/coin.wav');
        this.load.audio('bgm_theme', 'assets/audio/bgm_theme.ogg');

        this.load.json('words_3_letters', 'assets/dictionary/words_3_letters.json');
        this.load.json('words_4_letters', 'assets/dictionary/words_4_letters.json');
        this.load.json('words_5_letters', 'assets/dictionary/words_5_letters.json');
        this.load.json('words_6_letters', 'assets/dictionary/words_6_letters.json');
        this.load.json('words_7_letters', 'assets/dictionary/words_7_letters.json');
        this.load.json('words_8_letters', 'assets/dictionary/words_8_letters.json');
    }

    create() {
        const groupedDictionary = {
            3: this.cache.json.get('words_3_letters') || [],
            4: this.cache.json.get('words_4_letters') || [],
            5: this.cache.json.get('words_5_letters') || [],
            6: this.cache.json.get('words_6_letters') || [],
            7: this.cache.json.get('words_7_letters') || [],
            8: this.cache.json.get('words_8_letters') || []
        };

        this.cache.json.add('grouped_dictionary', groupedDictionary);

        devLog('✅ [PreloadScene] Все ресурсы и словари успешно загружены!');

        // ✅ Вызов notifyReady() перенесён в MenuScene (после полной готовности UI)
        this.scene.start('MenuScene');
    }

    // Очистка при выключении сцены (если загрузка прервана)
    shutdown() {
        if (this.progressBar) { this.progressBar.destroy(); this.progressBar = null; }
        if (this.progressBox) { this.progressBox.destroy(); this.progressBox = null; }
        if (this.loadingText) { this.loadingText.destroy(); this.loadingText = null; }
        this.load.off('progress');
        this.load.off('complete');
    }
}
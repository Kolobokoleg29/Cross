// Development-only catalogue of UI sprites extracted from the supplied APK.
// These files are intentionally not part of the production runtime allowlist:
// their licence is reference-only-unverified and they must stay replaceable.
// Advertising sprites are omitted entirely.

const GROUP_DEFINITIONS = Object.freeze([
    Object.freeze({
        id: 'backgrounds',
        title: 'Фоны и панели',
        files: Object.freeze([
            'bg_game', 'MenuBaseBackground', 'phrase_bg', 'phrase_bottom_shadow',
            'Border_r48_w3_0', 'rounded_12', 'rounded_16', 'rounded_20',
            'rounded_6_0', 'circle126_main', 'double_circle', 'white_main',
        ]),
    }),
    Object.freeze({
        id: 'cells',
        title: 'Ячейки и состояния',
        files: Object.freeze([
            'cell_background', 'cell_frame', 'cell_frame_tutorial',
            'cell_select_frame', 'cell_circle_shadow', 'cell_shadow',
            'question', 'question_orange', 'question_white',
            'Lock', 'Lock_small', 'checkmark', 'checkmark_2',
            'cross_icon', 'vertical_cross',
        ]),
    }),
    Object.freeze({
        id: 'keyboard',
        title: 'Клавиатура',
        files: Object.freeze([
            'keyboard_button_M', 'keyboard_button_T', 'keyboard_icon',
            'backspace_icon', 'delete_icon', 'hide_keyboard_icon',
            'keyboard_tooltip_arrow_0',
        ]),
    }),
    Object.freeze({
        id: 'buttons',
        title: 'Кнопки и иконки',
        files: Object.freeze([
            'Button_Small', 'Button_Small_Secondary', 'BackButtonIcon',
            'Change_Task', 'Change_Task_Background', 'StatisticButtonIcon',
            'settings_button_icon', 'home_icon', 'home', 'play_icon',
            'start_game_icon', 'restart_icon', 'sound_icon', 'language_icon',
            'vibro_icon', 'menu_timer_icon', 'solved_words_icon', 'hint_icon',
            'menu_icon_daily', 'menu_icon_daily_active',
        ]),
    }),
    Object.freeze({
        id: 'hints',
        title: 'Подсказки',
        files: Object.freeze([
            'Hint', 'Hint_Sale', 'Hint_d', 'FiftyFifty', 'Fifty_in',
            'bonus_hints_icon_0', 'claime_icon_0',
        ]),
    }),
    Object.freeze({
        id: 'economy',
        title: 'Награды и прогресс',
        files: Object.freeze([
            'Coin', 'Coins', 'Shop', 'shop_icon', 'shop_coin_icon_0',
            'shop_gift_0', 'expert_pass_icon', 'Lives', 'Timer',
            'trophy1', 'trophy2', 'trophy3',
            'daily_locked_icon', 'daily_unlocked_icon',
        ]),
    }),
    Object.freeze({
        id: 'branding',
        title: 'Логотипы',
        files: Object.freeze(['SplashLogo', 'logo']),
    }),
]);

export const REFERENCE_UI_LAB_EXCLUDED_AD_ASSETS = Object.freeze([
    'AD.png',
    'Ads.png',
    'AdsButtonIcon.png',
    'ad_icon.png',
    'noads.png',
    'no_video.png',
]);

export const REFERENCE_UI_LAB_GROUPS = GROUP_DEFINITIONS;

export const REFERENCE_UI_LAB_ASSETS = Object.freeze(GROUP_DEFINITIONS.flatMap((group) => (
    group.files.map((name) => Object.freeze({
        key: `reference-lab:${name}`,
        name,
        group: group.id,
        groupTitle: group.title,
        path: `reference/apk/selected-assets/${name}.png`,
    }))
)));

export function getReferenceUiLabAsset(name) {
    return REFERENCE_UI_LAB_ASSETS.find((asset) => asset.name === name) ?? null;
}

export async function loadReferenceUiLabAssets() {
    if (!import.meta.env.DEV) return [];
    return REFERENCE_UI_LAB_ASSETS;
}

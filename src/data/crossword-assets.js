// Small, explicit allowlist of project-created SVG-derived runtime images.
// Provenance and hashes are recorded in public/assets/crossword/manifest.json.
export const CROSSWORD_ASSETS = Object.freeze({
    "cell_background": "assets/crossword/cell_background.png",
    "cell_frame": "assets/crossword/cell_frame.png",
    "phrase_bg": "assets/crossword/phrase_bg.png",
    "keyboard_button_T": "assets/crossword/keyboard_button_T.png",
    "keyboard_button_M": "assets/crossword/keyboard_button_M.png",
    "Hint": "assets/crossword/Hint.png",
    "checkmark": "assets/crossword/checkmark.png",
    "question": "assets/crossword/question.png",
    "question_orange": "assets/crossword/question_orange.png",
    "Lock": "assets/crossword/Lock.png",
    "FiftyFifty": "assets/crossword/FiftyFifty.png",
    "Coin": "assets/crossword/Coin.png",
    "Button_Small": "assets/crossword/Button_Small.png",
    "Button_Small_Secondary": "assets/crossword/Button_Small_Secondary.png",
    "BackButtonIcon": "assets/crossword/BackButtonIcon.png",
    "StatisticButtonIcon": "assets/crossword/StatisticButtonIcon.png",
    "settings_button_icon": "assets/crossword/settings_button_icon.png",
    "logo": "assets/crossword/logo.png",
    "play": "assets/crossword/play.png",
    "shop": "assets/crossword/shop.png",
    "daily_card": "assets/crossword/daily_card.png",
    "trophy": "assets/crossword/trophy.png",
});

export function getCrosswordAssetPath(key) {
    return CROSSWORD_ASSETS[key] ?? null;
}

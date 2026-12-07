// Small, explicit allowlist. Keep copyrighted reference files replaceable before public release.
export const CROSSWORD_ASSETS = Object.freeze({
    "cell_background": "assets/crossword/cell_background.png",
    "cell_frame": "assets/crossword/cell_frame.png",
    "cell_select_frame": "assets/crossword/cell_select_frame.png",
    "cell_frame_tutorial": "assets/crossword/cell_frame_tutorial.png",
    "cell_shadow": "assets/crossword/cell_shadow.png",
    "phrase_bg": "assets/crossword/phrase_bg.png",
    "phrase_bottom_shadow": "assets/crossword/phrase_bottom_shadow.png",
    "keyboard_button_T": "assets/crossword/keyboard_button_T.png",
    "keyboard_button_M": "assets/crossword/keyboard_button_M.png",
    "backspace_icon": "assets/crossword/backspace_icon.png",
    "hide_keyboard_icon": "assets/crossword/hide_keyboard_icon.png",
    "Hint": "assets/crossword/Hint.png",
    "hint_icon": "assets/crossword/hint_icon.png",
    "checkmark": "assets/crossword/checkmark.png",
    "checkmark_2": "assets/crossword/checkmark_2.png",
    "cross_icon": "assets/crossword/cross_icon.png",
    "question": "assets/crossword/question.png",
    "question_orange": "assets/crossword/question_orange.png",
    "Lock": "assets/crossword/Lock.png",
    "FiftyFifty": "assets/crossword/FiftyFifty.png",
    "Coin": "assets/crossword/Coin.png",
    "Button_Small": "assets/crossword/Button_Small.png",
    "Button_Small_Secondary": "assets/crossword/Button_Small_Secondary.png",
    "BackButtonIcon": "assets/crossword/BackButtonIcon.png",
    "StatisticButtonIcon": "assets/crossword/StatisticButtonIcon.png",
    "Border_r48_w3_0": "assets/crossword/Border_r48_w3_0.png",
});

export function getCrosswordAssetPath(key) {
    return CROSSWORD_ASSETS[key] ?? null;
}

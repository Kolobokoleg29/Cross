// User-facing product identity. Technical package/cache identifiers stay stable.
export const PRODUCT_NAME = 'Кейворд';
export const PRODUCT_FULL_NAME = 'Кейворд: кроссворды и цитаты';
export const PRODUCT_SHARE_TITLE = PRODUCT_FULL_NAME;

export function productShareText(levelNumber) {
    return `Я прошёл уровень ${levelNumber} в игре «${PRODUCT_FULL_NAME}»! Попробуй и ты! 🧩`;
}

export function productInviteText() {
    return `Присоединяйся к игре «${PRODUCT_FULL_NAME}»! 🧩`;
}

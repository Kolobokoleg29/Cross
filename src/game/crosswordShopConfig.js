/** Coin-only local shop. Prices are intentionally centralized and configurable for balance review. */
export const CROSSWORD_SHOP_CATALOG = Object.freeze({
    hints: Object.freeze({ item: 'hints', label: 'Подсказка', unitPrice: 10, quantity: 1 }),
    reviews: Object.freeze({ item: 'reviews', label: 'Проверка', unitPrice: 10, quantity: 1 }),
    fiftyFifty: Object.freeze({ item: 'fiftyFifty', label: '50/50', unitPrice: 15, quantity: 1 }),
});

export const CROSSWORD_SHOP_PRICES = Object.freeze(Object.fromEntries(
    Object.entries(CROSSWORD_SHOP_CATALOG).map(([item, offer]) => [item, offer.unitPrice]),
));

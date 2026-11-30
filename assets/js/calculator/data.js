/* ==========================================================================
   Калькулятор вартості подорожі — довідник цін і курсів.
   Тут лише дані: щоб оновити ціни, логіку чіпати не треба.

   Усі ціни — в EUR, орієнтовні (актуальність — PRICES_UPDATED).
   Транспорт: квиток в один бік за людину; авто — пальне й дороги за машину.
   Житло: за ніч за одиницю (ліжко / номер / помешкання).
   null — цей транспорт до напрямку не ходить.
   ========================================================================== */
(function (root) {
  "use strict";

  const prices = (plane, train, bus, car, ferry, hostel, hotel3, hotel5, apartment) => ({
    transport: { plane, train, bus, car, ferry },
    stay: { hostel, hotel3, hotel5, apartment },
  });

  const DESTINATIONS = {
    barcelona: { name: "Барселона, Іспанія", aliases: ["барселона", "barcelona", "іспанія", "spain"], prices: prices(120, 150, 110, 260, null, 30, 110, 300, 140) },
    krakow:    { name: "Краків, Польща", aliases: ["краків", "krakow", "kraków", "cracow"], prices: prices(60, 35, 30, 70, null, 15, 60, 180, 70) },
    praha:     { name: "Прага, Чехія", aliases: ["прага", "praha", "prague", "чехія", "czechia", "czech republic"], prices: prices(80, 60, 45, 110, null, 20, 75, 220, 90) },
    rome:      { name: "Рим, Італія", aliases: ["рим", "rome", "roma", "італія", "italy"], prices: prices(110, 140, 100, 230, null, 30, 100, 320, 130) },
    paris:     { name: "Париж, Франція", aliases: ["париж", "paris", "франція", "france"], prices: prices(130, 160, 110, 240, null, 40, 130, 400, 160) },
    london:    { name: "Лондон, Велика Британія", aliases: ["лондон", "london", "велика британія", "британія", "англія", "uk", "united kingdom", "england"], prices: prices(140, 200, 130, 300, 60, 40, 140, 420, 180) },
    berlin:    { name: "Берлін, Німеччина", aliases: ["берлін", "berlin", "німеччина", "germany"], prices: prices(90, 90, 60, 150, null, 25, 85, 250, 100) },
    vienna:    { name: "Відень, Австрія", aliases: ["відень", "vienna", "wien", "австрія", "austria"], prices: prices(90, 70, 55, 120, null, 25, 90, 260, 105) },
    warsaw:    { name: "Варшава, Польща", aliases: ["варшава", "warsaw", "warszawa", "польща", "poland"], prices: prices(50, 30, 25, 60, null, 15, 55, 160, 65) },
    budapest:  { name: "Будапешт, Угорщина", aliases: ["будапешт", "budapest", "угорщина", "hungary"], prices: prices(70, 50, 40, 90, null, 18, 60, 190, 70) },
    lisbon:    { name: "Лісабон, Португалія", aliases: ["лісабон", "lisbon", "lisboa", "португалія", "portugal"], prices: prices(150, 220, 160, 330, null, 28, 95, 280, 110) },
    istanbul:  { name: "Стамбул, Туреччина", aliases: ["стамбул", "istanbul", "туреччина", "turkey", "türkiye"], prices: prices(100, null, 90, 200, 80, 15, 60, 200, 70) },
    // Цивільні аеропорти України наразі не працюють — літак недоступний
    lviv:      { name: "Львів, Україна", aliases: ["львів", "lviv"], prices: prices(null, 15, 15, 40, null, 12, 45, 120, 50) },
    odesa:     { name: "Одеса, Україна", aliases: ["одеса", "odesa", "odessa"], prices: prices(null, 20, 18, 50, null, 12, 45, 130, 50) },
  };

  const ns = (root.TravelCalc = root.TravelCalc || {});
  ns.data = Object.freeze({
    PRICES_UPDATED: "2026-11",
    DESTINATIONS,
    // Для напрямків, яких немає в довіднику, — середні ціни
    DEFAULT_PRICES: prices(110, 80, 60, 150, 80, 25, 85, 250, 100),

    // Додаткові послуги (checkbox), ціни в EUR.
    // section — у якому режимі послуга має сенс (як data-calc-section у HTML)
    EXTRAS: {
      insurance: { price: 2, section: "stay", unit: "день за особу" }, // × людей × (ночей + 1) днів
      baggage: { price: 25, section: "tickets", unit: "особа в один бік" }, // × людей × напрямків (не для авто)
      breakfast: { price: 10, section: "stay", unit: "ніч за особу" }, // × людей × ночей
      transfer: { price: 30, section: "tickets", unit: "авто в один бік" }, // × машин (до 4 осіб) × напрямків
    },

    TRANSPORT_NAMES: { plane: "літак", train: "потяг", bus: "автобус", car: "авто", ferry: "пором" },
    STAY_NAMES: { hostel: "хостел", hotel3: "готель 3★", hotel5: "готель 5★", apartment: "апартаменти" },

    // Скільки гривень коштує 1 одиниця валюти — запасні курси, якщо НБУ недоступний.
    // Ними ж перевіряємо правдоподібність курсу НБУ (див. core.parseNbuRates).
    FALLBACK_RATES: { UAH: 1, USD: 41.5, EUR: 48.2, GBP: 55.6 },
  });
})(typeof window !== "undefined" ? window : globalThis);

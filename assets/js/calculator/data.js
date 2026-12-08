/* ==========================================================================
   Калькулятор вартості подорожі — довідник констант.

   Напрямки, ціни, відгуки й FAQ лежать у data/data.json і завантажуються
   асинхронно (shared.js → TravelCalc.loadSiteData). Тут лише те, що
   не залежить від напрямку: додаткові послуги, назви, запасні курси.

   Усі ціни — в EUR, орієнтовні.
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = (root.TravelCalc = root.TravelCalc || {});
  ns.data = {
    // Заповнюються з data.json (core.normalizeSiteData)
    PRICES_UPDATED: null,
    DESTINATIONS: {},
    DEFAULT_PRICES: null,
    GROUND_TO_HUB: { price: 35, text: "потяг або автобус з України до аеропорту в Польщі" },

    // Додаткові послуги (checkbox), ціни в EUR.
    // section — у якому режимі послуга має сенс (як data-calc-section у HTML)
    EXTRAS: Object.freeze({
      insurance: { price: 2, section: "stay", unit: "день за особу", name: "медична страховка" }, // × людей × (ночей + 1) днів
      baggage: { price: 25, section: "tickets", unit: "особа в один бік", name: "багаж 20 кг" }, // × людей × напрямків (не для авто)
      breakfast: { price: 10, section: "stay", unit: "ніч за особу", name: "сніданки" }, // × людей × ночей
      transfer: { price: 30, section: "tickets", unit: "авто в один бік", name: "трансфер" }, // × машин (до 4 осіб) × напрямків
    }),

    // plane — це не прямий рейс з України (цивільні аеропорти закриті),
    // а комбінований маршрут: потяг/автобус до Польщі + переліт звідти
    TRANSPORT_NAMES: Object.freeze({
      plane: "переліт через Польщу",
      train: "потяг",
      bus: "автобус",
      car: "авто",
      ferry: "автобус + пором",
    }),
    STAY_NAMES: Object.freeze({ hostel: "хостел", hotel3: "готель 3★", hotel5: "готель 5★", apartment: "апартаменти" }),

    // Скільки гривень коштує 1 одиниця валюти — запасні курси, якщо НБУ недоступний.
    // Ними ж перевіряємо правдоподібність курсу НБУ (див. core.parseNbuRates).
    FALLBACK_RATES: Object.freeze({ UAH: 1, USD: 41.5, EUR: 48.2, GBP: 55.6 }),
  };
})(typeof window !== "undefined" ? window : globalThis);

/* ==========================================================================
   Калькулятор вартості подорожі — ядро.
   Лише чисті функції: на вході числа й рядки, на виході — результат.
   Жодного DOM, тому все тут покрито тестами (tests/calculator.test.mjs).
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = (root.TravelCalc = root.TravelCalc || {});

  const MODES = ["full", "tickets", "stay"];
  const TRANSPORTS = ["plane", "train", "bus", "car", "ferry"];
  const STAYS = ["hostel", "hotel3", "hotel5", "apartment"];
  const CURRENCIES = ["UAH", "USD", "EUR", "GBP"];
  const DEFAULTS = { mode: "full", transport: "plane", stay: "hotel3", currency: "UAH" };

  const CAR_SEATS = 4; // одна машина — до 4 осіб
  // Скільки людей вміщує одна одиниця житла (ліжко / номер / помешкання)
  const STAY_CAPACITY = { hostel: 1, hotel3: 2, hotel5: 2, apartment: 4 };

  // Межі, які не може «розширити» навіть HTML-атрибут min/max
  const HARD_LIMITS = {
    people: { min: 1, max: 50, defaultMin: 1, defaultMax: 20 },
    nights: { min: 1, max: 365, defaultMin: 1, defaultMax: 60 },
  };
  // Максимальний бюджет задаємо в EUR і перераховуємо у вибрану валюту
  const BUDGET_MAX_EUR = 250_000;
  // Наскільки курс НБУ може відрізнятися від запасного, щоб вважатися правдоподібним
  const RATE_TOLERANCE = 0.5;

  /* ---------- Утиліти ---------- */

  // Замість Object.hasOwn — працює й у старих браузерах (Safari < 15.4)
  const hasOwn = (obj, key) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  // Ціна валідна, лише якщо це скінченне невід'ємне число
  const isValidPrice = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;

  // Нижній регістр, єдиний апостроф, без зайвих пробілів
  function normalizeText(text) {
    return String(text ?? "")
      .toLowerCase()
      .replace(/[’ʼ`´]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Межі з HTML (min/max) перевіряємо: скінченні, цілі, у жорстких межах, min ≤ max.
  // Якщо щось не так — беремо межі з коду.
  function sanitizeLimits(attrMin, attrMax, hard) {
    const toInt = (raw) => {
      if (raw === "" || raw == null) return NaN;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.trunc(n) : NaN;
    };
    let min = toInt(attrMin);
    let max = toInt(attrMax);
    if (!Number.isFinite(min) || min < hard.min || min > hard.max) min = hard.defaultMin;
    if (!Number.isFinite(max) || max < hard.min || max > hard.max) max = hard.defaultMax;
    if (min > max) {
      min = hard.defaultMin;
      max = hard.defaultMax;
    }
    return { min, max };
  }

  /* ---------- Перевірка введених значень ---------- */

  // Повертає { value, error }. error — { code } або null.
  // Коди: empty | nan | fraction | min | max (тексти для людей — у widget.js)
  function parseInteger(raw, { min, max }, badInput = false) {
    const text = String(raw ?? "").trim();
    if (badInput) return { value: null, error: { code: "nan" } };
    if (text === "") return { value: null, error: { code: "empty" } };
    const num = Number(text);
    if (!Number.isFinite(num)) return { value: null, error: { code: "nan" } };
    if (!Number.isInteger(num)) return { value: null, error: { code: "fraction" } };
    if (num < min) return { value: null, error: { code: "min" } };
    if (num > max) return { value: null, error: { code: "max" } };
    return { value: num === 0 ? 0 : num, error: null }; // -0 → 0
  }

  // Бюджет необов'язковий: порожнє поле — «не задано», а не помилка.
  // Коди: nan | min | max | zero
  function parseBudget(raw, { min, max }, badInput = false) {
    if (badInput) return { value: null, error: { code: "nan" } };
    const text = String(raw ?? "").trim();
    if (text === "") return { value: null, error: null };
    const num = Number(text);
    if (!Number.isFinite(num)) return { value: null, error: { code: "nan" } };
    if (num < min) return { value: null, error: { code: "min" } };
    if (num > max) return { value: null, error: { code: "max" } };
    const value = Math.round(num * 100) / 100 + 0; // + 0 прибирає -0
    // 0 (або 0.001, що округлюється до 0) — на такий бюджет поїздка неможлива
    if (value === 0) return { value: 0, error: { code: "zero" } };
    return { value, error: null };
  }

  /* ---------- Напрямок ---------- */

  function buildAliasIndex(destinations) {
    const index = new Map();
    for (const [key, dest] of Object.entries(destinations)) {
      index.set(normalizeText(dest.name), key);
      for (const alias of dest.aliases) index.set(normalizeText(alias), key);
    }
    return index;
  }

  const aliasCache = new WeakMap();
  function resolveDestination(raw, data, maxLength = 80) {
    const text = normalizeText(raw);
    if (text === "") return { status: "empty" };
    if (text.length > maxLength) return { status: "invalid", code: "long" };
    // Хоча б одна літера: «123» чи «!!!» — не назва міста
    if (!/\p{L}/u.test(text)) return { status: "invalid", code: "letters" };

    if (!aliasCache.has(data)) aliasCache.set(data, buildAliasIndex(data.DESTINATIONS));
    const index = aliasCache.get(data);
    // Спершу весь рядок («Прага, Чехія»), потім частини через кому —
    // по черзі, тож місто (перша частина) має пріоритет над країною
    const candidates = [text, ...text.split(/[,;/]/).map((part) => part.trim())];
    for (const candidate of candidates) {
      const key = candidate && index.get(candidate);
      if (key) {
        const dest = data.DESTINATIONS[key];
        return { status: "known", key, label: dest.name, prices: dest.prices };
      }
    }
    return { status: "unknown", label: String(raw).replace(/\s+/g, " ").trim(), prices: data.DEFAULT_PRICES };
  }

  /* ---------- Валюти ---------- */

  // EUR → обрана валюта через гривню (НБУ дає курси саме до гривні)
  function convertFromEur(amountEur, currency, rates) {
    if (!rates || !hasOwn(rates, currency) || !hasOwn(rates, "EUR")) return NaN;
    const result = (amountEur * rates.EUR) / rates[currency];
    return Number.isFinite(result) && result >= 0 ? result : NaN;
  }

  // Межі бюджету у вибраній валюті (одна й та сама «реальна» сума для всіх валют)
  function budgetLimitsFor(currency, rates) {
    const max = Math.round(convertFromEur(BUDGET_MAX_EUR, currency, rates));
    return { min: 0, max: Number.isFinite(max) && max > 0 ? max : 10_000_000 };
  }

  // «30.11.2026» → { text: "30.11.2026", iso: "2026-11-30" }
  function parseNbuDate(text) {
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(text || "").trim());
    return match ? { text: match[0], iso: `${match[3]}-${match[2]}-${match[1]}` } : null;
  }

  // Розбирає відповідь НБУ. Кидає помилку, якщо формат несподіваний
  // або курс неправдоподібний (відхиляється від запасного більш ніж на 50%).
  function parseNbuRates(rows, fallbackRates, tolerance = RATE_TOLERANCE) {
    if (!Array.isArray(rows)) throw new Error("Неочікуваний формат відповіді НБУ");
    const rates = { UAH: 1 };
    let date = null;
    for (const code of ["USD", "EUR", "GBP"]) {
      const row = rows.find((item) => item && item.cc === code);
      const rate = Number(row && row.rate);
      if (!Number.isFinite(rate) || rate <= 0) throw new Error(`Немає курсу ${code}`);
      const reference = fallbackRates[code];
      if (Math.abs(rate - reference) / reference > tolerance) {
        throw new Error(`Неправдоподібний курс ${code}: ${rate}`);
      }
      rates[code] = rate;
      date = date || parseNbuDate(row.exchangedate);
    }
    return { rates, date };
  }

  /* ---------- Розрахунок ---------- */

  // Повертає суми в EUR або null, якщо розрахунок неможливий.
  function calculateTrip(params, data) {
    const { mode, prices: p, people, nights, transport, stay, roundtrip, extras = [] } = params;
    const includeTickets = mode !== "stay";
    const includeStay = mode !== "tickets";
    const directions = roundtrip ? 2 : 1;
    let tickets = 0;
    let stayCost = 0;
    let extrasCost = 0;

    if (includeTickets) {
      const unitPrice = p.transport[transport];
      if (!isValidPrice(unitPrice)) return null;
      const units = transport === "car" ? Math.ceil(people / CAR_SEATS) : people;
      tickets = unitPrice * units * directions;
    }

    if (includeStay) {
      const unitPrice = p.stay[stay];
      const capacity = STAY_CAPACITY[stay];
      if (!isValidPrice(unitPrice) || !(capacity > 0)) return null;
      stayCost = unitPrice * Math.ceil(people / capacity) * nights;
    }

    // Додаткові послуги: рахуємо лише ті, що мають сенс у поточному режимі
    let extrasApplied = 0;
    for (const key of extras) {
      if (!hasOwn(data.EXTRAS, key)) continue;
      const extra = data.EXTRAS[key];
      if (extra.section === "tickets" && !includeTickets) continue;
      if (extra.section === "stay" && !includeStay) continue;
      if (key === "baggage" && transport === "car") continue; // в авто багаж безкоштовний
      let cost = 0;
      if (key === "insurance") cost = extra.price * people * (nights + 1);
      else if (key === "breakfast") cost = extra.price * people * nights;
      else if (key === "baggage") cost = extra.price * people * directions;
      else if (key === "transfer") cost = extra.price * Math.ceil(people / CAR_SEATS) * directions;
      extrasCost += cost;
      extrasApplied += 1;
    }

    const total = tickets + stayCost + extrasCost;
    // Остання лінія захисту: жодних NaN / Infinity / від'ємних сум
    if (![tickets, stayCost, extrasCost, total].every((n) => Number.isFinite(n) && n >= 0)) return null;

    return {
      tickets: includeTickets ? tickets : null,
      stay: includeStay ? stayCost : null,
      extras: extrasApplied > 0 ? extrasCost : null,
      total,
    };
  }

  // Мінімальна сума поїздки: перебираємо всі доступні комбінації
  // «транспорт + житло» з тими ж людьми / ночами / режимом і беремо найдешевшу.
  function calculateMinimum(params, data) {
    const transports = params.mode === "stay" ? [DEFAULTS.transport] : TRANSPORTS;
    const stays = params.mode === "tickets" ? [DEFAULTS.stay] : STAYS;
    let best = null;
    for (const transport of transports) {
      for (const stay of stays) {
        const result = calculateTrip({ ...params, transport, stay }, data);
        if (result && (!best || result.total < best.total)) best = { total: result.total, transport, stay };
      }
    }
    if (!best) return null;
    const parts = [];
    if (params.mode !== "stay") parts.push(data.TRANSPORT_NAMES[best.transport]);
    if (params.mode !== "tickets") parts.push(data.STAY_NAMES[best.stay]);
    return { total: best.total, transport: best.transport, stay: best.stay, label: parts.join(" + ") };
  }

  // Округлює кожен рядок підсумку, а «Разом» рахує як суму вже округлених
  // рядків — щоб на екрані 160 + 225 завжди давало 385, а не 386.
  function roundBreakdown({ tickets, stay, extras }) {
    const round = (n) => (n === null || n === undefined ? null : Math.round(n));
    const parts = { tickets: round(tickets), stay: round(stay), extras: round(extras) };
    const total = [parts.tickets, parts.stay, parts.extras].reduce((sum, n) => sum + (n ?? 0), 0);
    return { ...parts, total };
  }

  ns.core = Object.freeze({
    MODES,
    TRANSPORTS,
    STAYS,
    CURRENCIES,
    DEFAULTS,
    CAR_SEATS,
    STAY_CAPACITY,
    HARD_LIMITS,
    BUDGET_MAX_EUR,
    hasOwn,
    clamp,
    isValidPrice,
    normalizeText,
    sanitizeLimits,
    parseInteger,
    parseBudget,
    resolveDestination,
    convertFromEur,
    budgetLimitsFor,
    parseNbuDate,
    parseNbuRates,
    calculateTrip,
    calculateMinimum,
    roundBreakdown,
  });
})(typeof window !== "undefined" ? window : globalThis);

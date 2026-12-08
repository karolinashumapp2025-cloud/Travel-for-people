/* ==========================================================================
   Спільне для всіх сторінок: завантаження data.json, курс НБУ, формат сум.
   Порядок підключення: data.js → core.js → shared.js → (widget / catalog / home).

     await TravelCalc.loadSiteData();   // напрямки, відгуки, FAQ з data/data.json
     await TravelCalc.loadRates();      // { rates, source: "nbu" | "fallback", date }
     TravelCalc.formatMoney(1234, "UAH")
     TravelCalc.previewMinimum("Прага", "UAH")  // найдешевша поїздка 1 особи на 3 ночі
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = (root.TravelCalc = root.TravelCalc || {});
  const { core, data } = ns;

  // data.json лежить у корені сайту: шлях рахуємо від цього скрипта
  // (assets/js/calculator/shared.js → ../../../data/data.json), тож він
  // правильний на будь-якій сторінці, зокрема на 404 у вкладених адресах
  const script = document.currentScript;
  const DATA_URL = new URL("../../../data/data.json", script ? script.src : location.href).href;
  const NBU_URL = "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json";
  const NBU_TIMEOUT_MS = 5000;

  /* ---------- data.json ---------- */

  let siteDataPromise = null;

  // Один запит на сторінку: повторні виклики отримують той самий Promise
  ns.loadSiteData = function loadSiteData() {
    if (!siteDataPromise) {
      siteDataPromise = (async () => {
        const response = await fetch(DATA_URL, { cache: "no-cache" });
        if (!response.ok) throw new Error(`data.json: HTTP ${response.status}`);
        const json = await response.json();
        const normalized = core.normalizeSiteData(json);
        // Калькулятор читає довідник із TravelCalc.data — оновлюємо його
        data.DESTINATIONS = normalized.DESTINATIONS;
        data.DEFAULT_PRICES = normalized.DEFAULT_PRICES;
        data.GROUND_TO_HUB = normalized.GROUND_TO_HUB;
        data.PRICES_UPDATED = normalized.PRICES_UPDATED;
        ns.site = { ...json, destinations: normalized.list };
        return ns.site;
      })();
      // Невдалу спробу не кешуємо: кнопка «Спробувати ще раз» зробить новий запит
      siteDataPromise.catch(() => {
        siteDataPromise = null;
      });
    }
    return siteDataPromise;
  };

  /* ---------- Курс НБУ ---------- */

  const rateState = { rates: { ...data.FALLBACK_RATES }, source: "fallback", date: null };
  let ratesPromise = null;

  ns.getRates = () => rateState;

  ns.loadRates = function loadRates(force = false) {
    if (ratesPromise && !force) return ratesPromise;
    ratesPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), NBU_TIMEOUT_MS);
      try {
        const response = await fetch(NBU_URL, { signal: controller.signal, cache: "no-cache" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const { rates, date } = core.parseNbuRates(await response.json(), data.FALLBACK_RATES);
        Object.assign(rateState, { rates, source: "nbu", date });
      } catch (error) {
        Object.assign(rateState, { rates: { ...data.FALLBACK_RATES }, source: "fallback", date: null });
        console.warn("Курс НБУ недоступний або неправдоподібний — використано запасний.", error);
      } finally {
        clearTimeout(timer);
      }
      document.dispatchEvent(new CustomEvent("travelcalc:rates", { detail: rateState }));
      return rateState;
    })();
    return ratesPromise;
  };

  /* ---------- Форматування ---------- */

  const formatters = new Map();
  ns.formatMoney = function formatMoney(amount, currency) {
    if (!Number.isFinite(amount)) return "—";
    try {
      if (!formatters.has(currency)) {
        formatters.set(
          currency,
          new Intl.NumberFormat("uk-UA", {
            style: "currency",
            currency,
            currencyDisplay: "narrowSymbol",
            maximumFractionDigits: 0,
          }),
        );
      }
      return formatters.get(currency).format(Math.round(amount));
    } catch {
      return `${Math.round(amount).toLocaleString("uk-UA")} ${currency}`;
    }
  };

  const pluralRules = new Intl.PluralRules("uk-UA");
  // plural(3, ["ніч", "ночі", "ночей"]) → "3 ночі"
  ns.plural = function plural(n, [one, few, many]) {
    const category = pluralRules.select(n);
    return `${n} ${category === "one" ? one : category === "few" ? few : many}`;
  };

  // Суми з EUR у валюту, рядки округлені так, щоб їх сума дорівнювала «Разом»
  ns.toCurrency = function toCurrency(result, currency, rates = rateState.rates) {
    if (!result) return null;
    const convert = (n) => (n === null ? null : core.convertFromEur(n, currency, rates));
    const parts = { tickets: convert(result.tickets), stay: convert(result.stay), extras: convert(result.extras) };
    if (Object.values(parts).some((n) => n !== null && !Number.isFinite(n))) return null;
    return core.roundBreakdown(parts);
  };

  // Мінімальна вартість поїздки (1 особа, 3 ночі, туди й назад) — для карток і підказок
  ns.previewMinimum = function previewMinimum(destinationRaw, currency = core.DEFAULTS.currency, options = {}) {
    const dest = core.resolveDestination(destinationRaw, data);
    if (dest.status !== "known" && dest.status !== "unknown") return { status: dest.status };
    const safeCurrency = core.CURRENCIES.includes(currency) ? currency : core.DEFAULTS.currency;
    const params = {
      mode: "full",
      prices: dest.prices,
      people: 1,
      nights: options.nights || 3,
      roundtrip: true,
      extras: [],
    };
    const cheapest = core.calculateMinimum(params, data);
    const money =
      cheapest &&
      ns.toCurrency(core.calculateTrip({ ...params, transport: cheapest.transport, stay: cheapest.stay }, data), safeCurrency);
    return {
      status: dest.status,
      key: dest.key || null,
      label: dest.label,
      amount: money ? money.total : null,
      text: money ? ns.formatMoney(money.total, safeCurrency) : null,
      combo: cheapest ? cheapest.label : null,
    };
  };

  // Безпечне екранування тексту для шаблонів innerHTML
  const esc = (ns.escapeHtml = function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  });

  /* ---------- Картка напрямку (головна й каталог) ---------- */

  const TRANSPORT_ICONS = {
    train: ["fa-train", "потяг"],
    bus: ["fa-bus", "автобус"],
    plane: ["fa-plane", "переліт через Польщу"],
    car: ["fa-car-side", "авто"],
    ferry: ["fa-ferry", "автобус + пором"],
  };

  // Посилання на калькулятор з напрямком і тривалістю (днів − 1 = ночей)
  ns.calculatorLink = function calculatorLink(dest) {
    const params = new URLSearchParams({ destination: dest.name });
    if (dest.days > 1) params.set("nights", String(dest.days - 1));
    return `calculator.html?${params}`;
  };

  // HTML картки. Усі значення з data.json екрануються.
  ns.destinationCard = function destinationCard(dest, { price, tags = {}, regions = {}, headingLevel = 3 } = {}) {
    const h = `h${headingLevel}`;
    const media = dest.image
      ? `<img src="${esc(dest.image)}" alt="${esc(dest.imageAlt)}" width="333" height="250" loading="lazy" decoding="async"
           class="h-52 w-full object-cover transition duration-500 group-hover:scale-105" />`
      : `<div class="flex h-52 w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-brand to-brand-strong text-white dark:from-night-600 dark:to-night-700" aria-hidden="true">
           <i class="fa-solid fa-location-dot text-3xl opacity-80"></i>
           <span class="font-heading text-2xl font-bold">${esc(dest.city)}</span>
         </div>`;
    const transports = Object.keys(TRANSPORT_ICONS)
      .filter((key) => dest.calcPrices && dest.calcPrices.transport[key] !== null)
      .map((key) => {
        const [icon, label] = TRANSPORT_ICONS[key];
        return `<li title="${esc(label)}"><i class="fa-solid ${icon}" aria-hidden="true"></i><span class="sr-only">${esc(label)}</span></li>`;
      })
      .join("");
    const tagList = (dest.tags || [])
      .slice(0, 3)
      .map((tag) => `<li class="rounded-full bg-cream px-3 py-1">${esc(tags[tag] || tag)}</li>`)
      .join("");
    return `
      <article class="group flex h-full flex-col overflow-hidden rounded-card bg-white shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-floating dark:bg-night-800">
        <div class="relative overflow-hidden">
          ${media}
          <span class="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-brand-strong dark:bg-night-900/90 dark:text-brand-light">${esc(regions[dest.region] || dest.country)}</span>
        </div>
        <div class="flex flex-1 flex-col p-5">
          <${h} class="font-heading text-lg font-bold">${esc(dest.city)}<span class="font-medium text-ink-muted">, ${esc(dest.country)}</span></${h}>
          <p class="mt-1 text-sm text-ink-muted">${esc(dest.description)}</p>
          <ul class="mt-3 flex flex-wrap gap-2 text-xs text-ink-muted" aria-label="Тип відпочинку">${tagList}</ul>
          <div class="mt-3 flex items-center gap-3 text-sm text-ink-muted">
            <span><i class="fa-regular fa-clock mr-1" aria-hidden="true"></i>${esc(ns.plural(dest.days, ["день", "дні", "днів"]))}</span>
            <ul class="flex gap-2 text-brand dark:text-brand-light" aria-label="Як дістатися">${transports}</ul>
          </div>
          <div class="mt-auto flex items-end justify-between gap-3 pt-5">
            <p class="font-heading text-xl font-bold text-brand-strong dark:text-brand-light">
              <span class="block text-xs font-medium text-ink-muted">від, на 1 особу</span>
              ${price ? `≈ ${esc(price)}` : "—"}
            </p>
            <a href="${esc(ns.calculatorLink(dest))}"
              class="inline-flex min-h-[44px] items-center justify-center rounded-full border-2 border-brand px-5 py-2.5 font-heading text-sm font-semibold text-brand transition duration-200 hover:bg-brand hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus active:scale-95 dark:text-brand-light dark:hover:text-white"
              >Розрахувати<span class="sr-only"> поїздку: ${esc(dest.city)}</span></a>
          </div>
        </div>
      </article>`;
  };
})(typeof window !== "undefined" ? window : globalThis);

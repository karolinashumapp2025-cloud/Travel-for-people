// Тести ядра калькулятора (assets/js/calculator/core.js + data.js + data/data.json).
// Запуск без npm-залежностей:  node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Завантажуємо браузерні скрипти в окремий контекст — так само, як їх бачить сторінка
const context = vm.createContext({});
for (const file of ["data.js", "core.js"]) {
  const code = readFileSync(new URL(`../assets/js/calculator/${file}`, import.meta.url), "utf8");
  vm.runInContext(code, context, { filename: file });
}
const { core, data } = context.TravelCalc;
// Об'єкти з vm-контексту мають «чужий» прототип — для deepEqual робимо їх звичайними
const plain = (value) => JSON.parse(JSON.stringify(value));

// На сайті напрямки приходять із data/data.json (fetch у shared.js) — тут читаємо той самий файл
const siteJson = JSON.parse(readFileSync(new URL("../data/data.json", import.meta.url), "utf8"));
Object.assign(data, core.normalizeSiteData(siteJson));
const GROUND = siteJson.groundToHub.price;
const prague = data.DESTINATIONS.praha.prices;
const base = { mode: "full", prices: prague, people: 1, nights: 3, transport: "plane", stay: "hotel3", roundtrip: true, extras: [] };

test("parseInteger: порожнє, NaN, дроби, межі, -0", () => {
  const limits = { min: 1, max: 20 };
  assert.equal(core.parseInteger("", limits).error.code, "empty");
  assert.equal(core.parseInteger("abc", limits).error.code, "nan");
  assert.equal(core.parseInteger("1", limits, true).error.code, "nan"); // badInput браузера
  assert.equal(core.parseInteger("1e400", limits).error.code, "nan"); // Infinity
  assert.equal(core.parseInteger("2.5", limits).error.code, "fraction");
  assert.equal(core.parseInteger("0", limits).error.code, "min");
  assert.equal(core.parseInteger("-5", limits).error.code, "min");
  assert.equal(core.parseInteger("21", limits).error.code, "max");
  assert.equal(core.parseInteger(" 7 ", limits).value, 7);
  assert.ok(Object.is(core.parseInteger("-0", { min: 0, max: 5 }).value, 0));
});

test("parseBudget: необов'язковий, нуль, від'ємний, завеликий, -0", () => {
  const limits = { min: 0, max: 1000 };
  assert.deepEqual(plain(core.parseBudget("", limits)), { value: null, error: null });
  assert.equal(core.parseBudget("0", limits).error.code, "zero");
  assert.equal(core.parseBudget("0.001", limits).error.code, "zero");
  assert.equal(core.parseBudget("-0", limits).error.code, "zero");
  assert.equal(core.parseBudget("-1", limits).error.code, "min");
  assert.equal(core.parseBudget("1001", limits).error.code, "max");
  assert.equal(core.parseBudget("1e400", limits).error.code, "nan");
  assert.equal(core.parseBudget("99.999", limits).value, 100);
});

test("sanitizeLimits: не довіряє HTML-атрибутам", () => {
  const hard = core.HARD_LIMITS.people;
  assert.deepEqual(plain(core.sanitizeLimits("1", "20", hard)), { min: 1, max: 20 });
  assert.deepEqual(plain(core.sanitizeLimits("-5", "20", hard)), { min: 1, max: 20 }); // від'ємний min
  assert.deepEqual(plain(core.sanitizeLimits("1", "1e308", hard)), { min: 1, max: 20 }); // абсурдний max
  assert.deepEqual(plain(core.sanitizeLimits("15", "3", hard)), { min: 1, max: 20 }); // min > max
  assert.deepEqual(plain(core.sanitizeLimits("", "", hard)), { min: 1, max: 20 });
});

test("resolveDestination: місто, країна, невідоме, без літер", () => {
  assert.equal(core.resolveDestination("Прага, Чехія", data).key, "praha");
  assert.equal(core.resolveDestination("  LONDON ", data).key, "london");
  assert.equal(core.resolveDestination("Краків, Польща", data).key, "krakow"); // місто важливіше за країну
  assert.equal(core.resolveDestination("Тбілісі", data).status, "unknown");
  assert.equal(core.resolveDestination("Тбілісі", data).prices, data.DEFAULT_PRICES);
  assert.equal(core.resolveDestination("", data).status, "empty");
  assert.equal(core.resolveDestination("12345", data).code, "letters");
  assert.equal(core.resolveDestination("а".repeat(81), data, 80).code, "long");
});

test("normalizeSiteData: переліт через Польщу = дорога до аеропорту + рейс", () => {
  const prague = siteJson.destinations.find((d) => d.id === "praha");
  assert.equal(data.DESTINATIONS.praha.prices.transport.plane, prague.prices.transport.flight + GROUND);
  // З України прямих рейсів немає: до Львова й Одеси літака немає зовсім
  assert.equal(data.DESTINATIONS.lviv.prices.transport.plane, null);
  assert.equal(data.DESTINATIONS.odesa.prices.transport.plane, null);
  // До Польщі летіти через Польщу немає сенсу
  assert.equal(data.DESTINATIONS.krakow.prices.transport.plane, null);
  assert.equal(data.DESTINATIONS.praha.hub, "Краків");
  // Кожен напрямок, куди можна полетіти, має аеропорт пересадки
  for (const d of siteJson.destinations) {
    if (d.prices.transport.flight !== null) assert.ok(d.hub, `немає hub для ${d.id}`);
  }
});

test("normalizeSiteData: зіпсований файл — зрозуміла помилка", () => {
  assert.throws(() => core.normalizeSiteData(null), /destinations/);
  assert.throws(() => core.normalizeSiteData({ destinations: [{}] }), /жодного/);
  // Від'ємна чи текстова ціна стає null, а не ламає розрахунок
  const odd = core.normalizeSiteData({ destinations: [{ id: "x", city: "X", prices: { transport: { bus: -5, train: "10" } } }] });
  assert.equal(odd.DESTINATIONS.x.prices.transport.bus, null);
  assert.equal(odd.DESTINATIONS.x.prices.transport.train, null);
});

test("calculateTrip: Прага, 1 особа, 3 ночі, переліт через Польщу + готель 3★", () => {
  const r = core.calculateTrip(base, data);
  assert.equal(r.tickets, (60 + GROUND) * 2); // (рейс + дорога до Кракова) × 1 × 2
  assert.equal(r.stay, 225); // 75 × 1 номер × 3
  assert.equal(r.extras, null);
  assert.equal(r.total, (60 + GROUND) * 2 + 225);
});

test("calculateTrip: додаткові послуги і авто", () => {
  const r = core.calculateTrip({ ...base, people: 2, extras: ["insurance", "baggage", "breakfast", "transfer"] }, data);
  assert.equal(r.extras, 16 + 100 + 60 + 60);
  const car = core.calculateTrip({ ...base, people: 2, transport: "car", extras: ["baggage"] }, data);
  assert.equal(car.extras, null); // в авто багаж безкоштовний
  assert.equal(car.tickets, 220); // 110 × 1 машина × 2
  // Невідома послуга ігнорується
  assert.equal(core.calculateTrip({ ...base, extras: ["toString", "hack"] }, data).extras, null);
});

test("calculateTrip: недоступний транспорт і зіпсовані ціни → null, а не NaN", () => {
  assert.equal(core.calculateTrip({ ...base, transport: "ferry" }, data), null);
  const broken = { transport: { plane: -10 }, stay: { hotel3: 50 } };
  assert.equal(core.calculateTrip({ ...base, prices: broken }, data), null);
  assert.equal(core.calculateTrip({ ...base, people: Infinity }, data), null);
});

test("calculateMinimum: найдешевша комбінація", () => {
  const min = core.calculateMinimum(base, data);
  assert.equal(min.label, "автобус + хостел");
  assert.equal(min.total, 45 * 2 + 20 * 3);
  assert.equal(core.calculateMinimum({ ...base, prices: data.DESTINATIONS.lviv.prices }, data).transport, "train");
});

test("roundBreakdown: сума рядків завжди дорівнює «Разом»", () => {
  const r = core.roundBreakdown({ tickets: 160.4, stay: 225.4, extras: null });
  assert.equal(r.tickets + r.stay, r.total); // 160 + 225 = 385, а не 386
  assert.equal(r.extras, null);
});

test("convertFromEur і budgetLimitsFor", () => {
  const rates = data.FALLBACK_RATES;
  assert.equal(core.convertFromEur(100, "EUR", rates), 100);
  assert.ok(Number.isNaN(core.convertFromEur(100, "PLN", rates))); // невідома валюта
  assert.ok(Number.isNaN(core.convertFromEur(100, "UAH", { ...rates, UAH: 0 }))); // ділення на 0
  const uah = core.budgetLimitsFor("UAH", rates).max;
  const eur = core.budgetLimitsFor("EUR", rates).max;
  assert.equal(eur, core.BUDGET_MAX_EUR);
  assert.ok(uah > eur * 40); // та сама «реальна» сума в гривнях
});

test("parseNbuRates: формат, правдоподібність, дата", () => {
  const ok = [
    { cc: "USD", rate: 41.2, exchangedate: "01.12.2026" },
    { cc: "EUR", rate: 47.9, exchangedate: "01.12.2026" },
    { cc: "GBP", rate: 55.1, exchangedate: "01.12.2026" },
  ];
  const parsed = core.parseNbuRates(ok, data.FALLBACK_RATES);
  assert.equal(parsed.rates.EUR, 47.9);
  assert.equal(parsed.date.iso, "2026-12-01");
  assert.throws(() => core.parseNbuRates({}, data.FALLBACK_RATES));
  assert.throws(() => core.parseNbuRates(ok.slice(1), data.FALLBACK_RATES)); // немає USD
  const absurd = ok.map((row) => (row.cc === "EUR" ? { ...row, rate: 0.0001 } : row));
  assert.throws(() => core.parseNbuRates(absurd, data.FALLBACK_RATES), /Неправдоподібний/);
});

test("hasOwn: безпечна перевірка без Object.hasOwn", () => {
  assert.equal(core.hasOwn(data.EXTRAS, "insurance"), true);
  assert.equal(core.hasOwn(data.EXTRAS, "toString"), false);
  assert.equal(core.hasOwn(null, "x"), false);
});

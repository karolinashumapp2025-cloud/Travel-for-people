/* ==========================================================================
   Калькулятор вартості подорожі — віджет (DOM, події, відображення).
   Розрахунки — у core.js, ціни — у data.js.

   Використання:
     const calc = TravelCalc.createCalculator(document.getElementById("calculator"));
     calc.prefill({ destination: "Прага", budget: 15000, currency: "UAH" }, { reveal: true });
   На сторінці віджет створюється автоматично після завантаження data.json
   (див. кінець файлу): await TravelCalc.calculatorReady → API калькулятора.
   Параметри можна передати в адресі: calculator.html?destination=Прага&people=2

   Домовленість HTML ↔ JS (усі елементи шукаються ВСЕРЕДИНІ root):
     • id з ELEMENT_IDS нижче (обов'язкові — без них віджет не запуститься);
     • картки: #calc-transport-<type>, #calc-transport-<type>-price,
       #calc-stay-<type>-price, #calc-extra-<key>-price;
     • data-calc-section="tickets|stay" — блоки, що ховаються за режимом;
     • data-calc-step="-1|1" + aria-controls — кнопки −/+;
     • data-msg-text / data-msg-icon — текст та іконка всередині підказки поля.
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = (root.TravelCalc = root.TravelCalc || {});

  // Обов'язкові елементи. Якщо хоч одного немає — віджет не запускається,
  // а в консоль іде зрозумілий список (замість TypeError посеред роботи).
  const ELEMENT_IDS = {
    form: "calc-form",
    title: "calc-title",
    people: "calc-people",
    nights: "calc-nights",
    budget: "calc-budget",
    destination: "calc-destination",
    currency: "calc-currency",
    roundtrip: "calc-roundtrip",
    peopleDec: "calc-people-dec",
    peopleInc: "calc-people-inc",
    nightsDec: "calc-nights-dec",
    nightsInc: "calc-nights-inc",
    destinationHint: "calc-destination-hint",
    peopleHint: "calc-people-hint",
    nightsHint: "calc-nights-hint",
    transportHint: "calc-transport-hint",
    budgetHint: "calc-budget-hint",
    metaDestination: "calc-meta-destination-value",
    metaPeople: "calc-meta-people-value",
    metaNights: "calc-meta-nights-value",
    rowTickets: "calc-row-tickets-value",
    rowStay: "calc-row-stay-value",
    rowExtras: "calc-row-extras",
    rowExtrasValue: "calc-row-extras-value",
    total: "calc-total",
    budgetLine: "calc-budget-line-value",
    minValue: "calc-min-line-value",
    minDetail: "calc-min-detail",
    budgetFill: "calc-budget-fill",
    budgetStatus: "calc-budget-status",
  };
  // Другорядні: без них віджет працює, просто не показує цю частину
  const OPTIONAL_IDS = {
    mobileBar: "calc-mobile-bar",
    mobileTotal: "calc-mobile-bar-total",
    live: "calc-live",
    rateNote: "calc-rate-note",
    rateDate: "calc-rate-date",
  };

  const ANNOUNCE_DELAY_MS = 700;
  const PEOPLE_FORMS = ["особа", "особи", "осіб"];
  const NIGHT_FORMS = ["ніч", "ночі", "ночей"];

  function createCalculator(rootEl, options = {}) {
    const { core, data } = ns;
    if (!rootEl || !core || !data) {
      console.error("Калькулятор: не завантажено core.js / data.js або не знайдено контейнер.");
      return null;
    }

    /* ---------- 1. Елементи ---------- */

    const find = (id) => rootEl.querySelector(`#${CSS.escape(id)}`);
    const el = {};
    const missing = [];
    for (const [key, id] of Object.entries(ELEMENT_IDS)) {
      el[key] = find(id);
      if (!el[key]) missing.push(`#${id}`);
    }
    if (missing.length) {
      console.error(`Калькулятор не запущено: у HTML бракує елементів ${missing.join(", ")}.`);
      return null;
    }
    for (const [key, id] of Object.entries(OPTIONAL_IDS)) el[key] = find(id);
    const form = el.form;

    // Підказки для поля «Куди» — усі міста з data.json
    const datalist = document.getElementById(el.destination.getAttribute("list") || "");
    if (datalist && !datalist.options.length) {
      for (const dest of Object.values(data.DESTINATIONS)) {
        const option = document.createElement("option");
        option.value = dest.name;
        datalist.append(option);
      }
    }

    /* ---------- 2. Межі значень (з HTML, але перевірені) ---------- */

    const LIMITS = {
      people: { ...core.sanitizeLimits(el.people.min, el.people.max, core.HARD_LIMITS.people), fallback: 1 },
      nights: { ...core.sanitizeLimits(el.nights.min, el.nights.max, core.HARD_LIMITS.nights), fallback: 3 },
    };
    // Записуємо перевірені межі назад, щоб браузер і код мали однакові правила
    for (const name of ["people", "nights"]) {
      el[name].min = String(LIMITS[name].min);
      el[name].max = String(LIMITS[name].max);
      LIMITS[name].fallback = core.clamp(LIMITS[name].fallback, LIMITS[name].min, LIMITS[name].max);
    }
    const destinationMaxLength = el.destination.maxLength > 0 ? Math.min(el.destination.maxLength, 200) : 80;

    /* ---------- 3. Стан ---------- */

    const state = {
      rates: { ...ns.getRates().rates },
      rateSource: "idle", // idle | loading | nbu | fallback
      rateDate: null,
      ratesRequested: false,
      snapshot: null, // останній коректний розрахунок — для бронювання й посилання
      lastValid: { people: LIMITS.people.fallback, nights: LIMITS.nights.fallback },
      notices: { people: null, nights: null, budget: null },
      // Транспорт, який обрав САМЕ користувач. Якщо він тимчасово недоступний
      // для напрямку, а потім знову доступний — повертаємо його.
      preferredTransport: checkedValue("transport") || core.DEFAULTS.transport,
      announceTimer: null,
      lastAnnounced: "",
    };

    // Початкові тексти підказок — щоб повертати їх, коли помилку виправлено
    for (const hint of [el.destinationHint, el.transportHint, el.budgetHint, el.peopleHint, el.nightsHint]) {
      const textEl = hint.querySelector("[data-msg-text]") || hint;
      hint.dataset.defaultText = textEl.textContent.replace(/\s+/g, " ").trim();
    }

    /* ---------- 4. Форматування і тексти ---------- */

    // Спільні з іншими сторінками функції — у shared.js
    const plural = ns.plural;
    const formatMoney = ns.formatMoney;

    // Зрозумілі користувачу тексти помилок: код помилки з core → текст
    const FIELD_MESSAGES = {
      people: {
        empty: () => "Вкажіть, скільки людей їде.",
        nan: () => "Введіть кількість людей цифрами, наприклад 2.",
        fraction: () => "Кількість людей має бути цілим числом.",
        min: () => `Має їхати щонайменше ${plural(LIMITS.people.min, PEOPLE_FORMS)}.`,
        max: () => `Калькулятор рахує групи до ${LIMITS.people.max} осіб.`,
      },
      nights: {
        empty: () => "Вкажіть, на скільки ночей їдете.",
        nan: () => "Введіть кількість ночей цифрами, наприклад 3.",
        fraction: () => "Кількість ночей має бути цілим числом.",
        min: () => `Мінімум — ${plural(LIMITS.nights.min, NIGHT_FORMS)}.`,
        max: () => `Максимум — ${LIMITS.nights.max} ночей. Довшу поїздку порахуйте частинами.`,
      },
      budget: {
        nan: () => "Введіть суму цифрами, наприклад 15000.",
        min: () => "Сума не може бути від'ємною.",
        max: (ctx) => `Сума завелика — максимум ${formatMoney(ctx.budgetMax, ctx.currency)}.`,
        zero: () => "Занадто мало коштів — введіть більшу суму.",
      },
      destination: {
        long: () => `Назва надто довга — скоротіть її до ${destinationMaxLength} символів.`,
        letters: () => "Назва має містити літери, наприклад «Прага» або «Італія».",
      },
    };
    // Якщо для коду немає тексту — загальна людська фраза, а не технічна
    function fieldMessage(field, error, ctx = {}) {
      if (!error) return null;
      const build = FIELD_MESSAGES[field] && FIELD_MESSAGES[field][error.code];
      return build ? build(ctx) : "Перевірте значення в цьому полі.";
    }

    /* ---------- 5. Робота з полями ---------- */

    function checkedValue(name) {
      const checked = form.querySelector(`input[name="${CSS.escape(name)}"]:checked`);
      return checked ? checked.value : "";
    }

    function setChoice(name, value) {
      const field = form.elements.namedItem(name);
      if (field instanceof HTMLSelectElement) {
        field.value = value;
        // Такого варіанта в <select> немає — не лишаємо список порожнім
        if (field.value !== value && field.options.length) field.selectedIndex = 0;
        return;
      }
      const radio = form.querySelector(`input[name="${CSS.escape(name)}"][value="${CSS.escape(value)}"]`);
      if (radio) radio.checked = true;
    }

    // Значення radio/select з білого списку; якщо щось не так — значення за замовчуванням.
    // Radio читаємо через :checked — namedItem().value для однієї кнопки
    // повернув би її value, навіть якщо вона не вибрана.
    function readChoice(name, allowed, fallback) {
      const field = form.elements.namedItem(name);
      const value = field instanceof HTMLSelectElement ? field.value : checkedValue(name);
      if (allowed.includes(value)) return value;
      setChoice(name, fallback);
      return fallback;
    }

    // Вимикає картки транспорту без ціни для напрямку і вибирає доступний варіант.
    // Повертає пояснення для користувача або null.
    function syncTransportAvailability(destPrices) {
      const available = core.TRANSPORTS.filter((type) => core.isValidPrice(destPrices.transport[type]));
      for (const type of core.TRANSPORTS) {
        const radio = find(`calc-transport-${type}`);
        if (radio) radio.disabled = !available.includes(type);
      }
      if (!available.length) return "До цього напрямку немає транспорту в нашому довіднику — оберіть «Лише житло».";

      const preferred = state.preferredTransport;
      const current = checkedValue("transport");
      const target = available.includes(preferred)
        ? preferred
        : available.includes(current)
          ? current
          : available[0];
      if (target !== current) setChoice("transport", target);
      if (preferred === target) return null;
      return (
        `${capitalize(data.TRANSPORT_NAMES[preferred])} до цього напрямку не ходить — ` +
        `обрано: ${data.TRANSPORT_NAMES[target]}. Щойно він знову буде доступний, ми його повернемо.`
      );
    }

    function capitalize(text) {
      return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
    }

    function readForm() {
      const mode = readChoice("mode", core.MODES, core.DEFAULTS.mode);
      const currency = readChoice("currency", core.CURRENCIES, core.DEFAULTS.currency);
      const destination = core.resolveDestination(el.destination.value, data, destinationMaxLength);
      const people = core.parseInteger(el.people.value, LIMITS.people, el.people.validity.badInput);
      const nights = core.parseInteger(el.nights.value, LIMITS.nights, el.nights.validity.badInput);
      const budgetLimits = core.budgetLimitsFor(currency, state.rates);
      const budget = core.parseBudget(el.budget.value, budgetLimits, el.budget.validity.badInput);
      if (el.budget.max !== String(budgetLimits.max)) el.budget.max = String(budgetLimits.max);

      if (people.value !== null) state.lastValid.people = people.value;
      if (nights.value !== null) state.lastValid.nights = nights.value;

      // Доступність транспорту залежить від напрямку — синхронізуємо ДО читання
      const pricesForCards = destination.prices || data.DEFAULT_PRICES;
      const transportNotice = syncTransportAvailability(pricesForCards);
      const transport = readChoice("transport", core.TRANSPORTS, core.DEFAULTS.transport);
      const stay = readChoice("stay", core.STAYS, core.DEFAULTS.stay);
      const extras = Array.from(form.querySelectorAll('input[name="extras"]:checked'), (box) => box.value).filter(
        (value) => core.hasOwn(data.EXTRAS, value),
      );

      return {
        mode,
        currency,
        destination,
        people,
        nights,
        budget,
        budgetLimits,
        transport,
        transportNotice,
        stay,
        extras,
        roundtrip: el.roundtrip.checked,
        pricesForCards,
      };
    }

    /* ---------- 6. Відображення ---------- */

    // Пишемо текст лише якщо він змінився — менше зайвих повідомлень
    // для екранних читачів і менше роботи для браузера
    function setText(node, text) {
      if (node && node.textContent !== text) node.textContent = text;
    }

    function render() {
      const d = readForm();
      const { mode, currency } = d;
      const nightsMatters = mode !== "tickets";

      applyMode(mode);
      renderCardPrices(d.pricesForCards, currency);
      renderSteppers();

      // --- Повідомлення під полями ---
      const destError =
        d.destination.status === "invalid" ? fieldMessage("destination", { code: d.destination.code }) : null;
      const destNotice =
        d.destination.status === "unknown" ? "Цього міста немає в нашому довіднику — рахуємо за середніми цінами." : null;
      setMessage(el.destinationHint, destError || destNotice, destError ? "error" : "info");
      markInvalid(el.destination, Boolean(destError));

      const peopleError = visibleError("people", d.people.error, el.people);
      const nightsError = nightsMatters ? visibleError("nights", d.nights.error, el.nights) : null;
      setMessage(el.peopleHint, peopleError || state.notices.people, peopleError ? "error" : "info");
      setMessage(el.nightsHint, nightsError || (nightsMatters ? state.notices.nights : null), nightsError ? "error" : "info");
      markInvalid(el.people, Boolean(peopleError));
      markInvalid(el.nights, Boolean(nightsError));

      const budgetError = fieldMessage("budget", d.budget.error, { budgetMax: d.budgetLimits.max, currency });
      setMessage(el.budgetHint, budgetError || state.notices.budget, budgetError ? "error" : "info");
      markInvalid(el.budget, Boolean(budgetError));

      setMessage(el.transportHint, mode !== "stay" ? d.transportNotice || routeNote(d) : null, "info");

      // --- Короткі параметри в підсумку ---
      setText(
        el.metaDestination,
        d.destination.status === "known" || d.destination.status === "unknown" ? d.destination.label : "Оберіть напрямок",
      );
      setText(el.metaPeople, plural(d.people.value ?? state.lastValid.people, PEOPLE_FORMS));
      setText(el.metaNights, plural(d.nights.value ?? state.lastValid.nights, NIGHT_FORMS));

      // --- Чи можна рахувати? ---
      if (d.destination.status === "empty") return renderEmpty("Оберіть напрямок, щоб побачити розрахунок.", d);
      if (d.people.error || (nightsMatters && d.nights.error) || destError) {
        return renderEmpty("Виправте поля, позначені червоним, — і ми одразу порахуємо вартість.", d);
      }

      const params = {
        mode,
        prices: d.destination.prices,
        people: d.people.value,
        nights: nightsMatters ? d.nights.value : 0,
        roundtrip: d.roundtrip,
        extras: d.extras,
      };
      const result = core.calculateTrip({ ...params, transport: d.transport, stay: d.stay }, data);
      const money = result && toCurrency(result, currency);
      if (!money) {
        return renderEmpty("Для цих параметрів не вдалося порахувати вартість. Спробуйте інший транспорт або житло.", d);
      }

      setText(el.rowTickets, money.tickets === null ? "—" : formatMoney(money.tickets, currency));
      setText(el.rowStay, money.stay === null ? "—" : formatMoney(money.stay, currency));
      el.rowExtras.classList.toggle("hidden", money.extras === null);
      setText(el.rowExtrasValue, money.extras === null ? "—" : formatMoney(money.extras, currency));
      setText(el.total, formatMoney(money.total, currency));
      setText(el.mobileTotal, formatMoney(money.total, currency));

      // Мінімальний бюджет: найдешевша комбінація, округлена так само, як підсумок
      const cheapest = core.calculateMinimum(params, data);
      const cheapestMoney =
        cheapest && toCurrency(core.calculateTrip({ ...params, transport: cheapest.transport, stay: cheapest.stay }, data), currency);
      const minimum = cheapestMoney ? { amount: cheapestMoney.total, label: cheapest.label } : null;
      setText(el.minValue, minimum ? `≈ ${formatMoney(minimum.amount, currency)}` : "—");
      setText(el.minDetail, minimum ? `Найдешевший варіант: ${minimum.label}.` : "");

      renderBudget(d, money.total, minimum);
      state.snapshot = buildSnapshot(d, params, money);
      rootEl.dispatchEvent(new CustomEvent("travelcalc:change", { bubbles: true, detail: state.snapshot }));
      announce(`Разом ${formatMoney(money.total, currency)}. ${el.budgetStatus.textContent}`);
    }

    // Знімок розрахунку: що саме людина обрала і скільки це коштує.
    // Його бачить форма бронювання, з нього будується посилання «Поділитися».
    function buildSnapshot(d, params, money) {
      const includeTickets = d.mode !== "stay";
      const includeStay = d.mode !== "tickets";
      const extras = d.extras.filter((key) => {
        if (key === "baggage" && d.transport === "car") return false; // в авто багаж не рахуємо
        const section = data.EXTRAS[key].section;
        return d.mode === "full" || section === d.mode;
      });
      return {
        destination: d.destination.label,
        mode: d.mode,
        people: params.people,
        nights: includeStay ? params.nights : null,
        transport: includeTickets ? d.transport : null,
        transportName: includeTickets ? data.TRANSPORT_NAMES[d.transport] : null,
        roundtrip: includeTickets ? d.roundtrip : null,
        stay: includeStay ? d.stay : null,
        stayName: includeStay ? data.STAY_NAMES[d.stay] : null,
        extras,
        extrasNames: extras.map((key) => data.EXTRAS[key].name),
        currency: d.currency,
        budget: d.budget.value,
        tickets: money.tickets,
        stayCost: money.stay,
        extrasCost: money.extras,
        total: money.total,
        totalText: formatMoney(money.total, d.currency),
      };
    }

    // Переводить суми з EUR у валюту й округлює рядки так, щоб їх сума
    // точно дорівнювала «Разом». null — якщо конвертація неможлива.
    const toCurrency = (result, currency) => ns.toCurrency(result, currency, state.rates);

    // Пояснення маршруту під вибором транспорту: як насправді їхати з України
    function routeNote({ transport, destination, currency }) {
      if (destination.status !== "known" && destination.status !== "unknown") return null;
      const city = destination.status === "known" ? destination.label.split(",")[0] : null;
      const ground = data.GROUND_TO_HUB;
      const groundMoney = formatMoney(core.convertFromEur(ground.price, currency, state.rates), currency);
      if (transport === "plane") {
        const from = destination.hub ? `з аеропорту в місті ${destination.hub}` : "з Кракова, Варшави чи Жешува";
        const to = city ? ` до міста ${city}` : "";
        return `З України зараз не літають: ціна вже включає ${ground.text} (≈ ${groundMoney} за людину) і переліт ${from}${to}.`;
      }
      if (transport === "ferry") return "Автобус з України до узбережжя Франції і пором через Ла-Манш — ціна за людину.";
      if (transport === "car") return "Пальне й платні дороги — за одну машину (до 4 осіб) в один бік.";
      return "Ціни квитків — орієнтовно з Києва чи Львова, за людину.";
    }

    function renderEmpty(message, d) {
      setText(el.rowTickets, "—");
      setText(el.rowStay, "—");
      el.rowExtras.classList.add("hidden");
      setText(el.rowExtrasValue, "—");
      setText(el.total, "—");
      setText(el.mobileTotal, "—");
      setText(el.minValue, "—");
      setText(el.minDetail, "");
      setText(el.budgetLine, d.budget.value === null ? "не вказано" : formatMoney(d.budget.value, d.currency));
      setBudgetBar(0, null);
      setStatus(message, null);
      state.snapshot = null;
      rootEl.dispatchEvent(new CustomEvent("travelcalc:change", { bubbles: true, detail: null }));
      announce(message);
    }

    function renderBudget(d, total, minimum) {
      const { budget, currency } = d;
      const minText = minimum
        ? ` Мінімальна сума для цієї поїздки — ≈ ${formatMoney(minimum.amount, currency)} (${minimum.label}).`
        : "";

      if (budget.error && budget.error.code === "zero") {
        setText(el.budgetLine, formatMoney(0, currency));
        setBudgetBar(100, "danger");
        return setStatus(`❌ Занадто мало коштів — введіть більшу суму.${minText}`, "danger");
      }
      if (budget.value === null) {
        setText(el.budgetLine, "не вказано");
        setBudgetBar(0, null);
        return setStatus(
          budget.error
            ? "Виправте суму бюджету — і ми порівняємо її з вартістю поїздки."
            : "Вкажіть бюджет, щоб перевірити, чи вкладаєтесь.",
          null,
        );
      }

      setText(el.budgetLine, formatMoney(budget.value, currency));
      const budgetRounded = Math.round(budget.value);
      const diff = budgetRounded - total;
      const percent = budget.value > 0 ? core.clamp((total / budget.value) * 100, 0, 100) : total > 0 ? 100 : 0;

      if (diff >= 0) {
        setBudgetBar(percent, "success");
        setStatus(
          diff === 0 ? "✅ Вкладаєтесь точно в бюджет." : `✅ Вкладаєтесь, лишається ${formatMoney(diff, currency)}.`,
          "success",
        );
      } else if (minimum && budgetRounded < minimum.amount) {
        setBudgetBar(100, "danger");
        setStatus(
          `❌ Занадто мало коштів: не вистачає ${formatMoney(-diff, currency)}, ` +
            `і цього бюджету замало навіть для найдешевшого варіанту.${minText}`,
          "danger",
        );
      } else {
        setBudgetBar(100, "danger");
        const tips = savingTips(d);
        setStatus(
          `❌ Не вистачає ${formatMoney(-diff, currency)}.` + (tips.length ? ` Спробуйте ${tips.join(" або ")}.` : ""),
          "danger",
        );
      }
    }

    // Поради, як заощадити: лише ті, що реально щось змінять
    function savingTips({ mode, transport, stay, destination, extras }) {
      const tips = [];
      const p = destination.prices;
      if (extras.some((key) => mode === "full" || data.EXTRAS[key].section === mode)) {
        tips.push("відмовитися від частини додаткових послуг");
      }
      if (mode !== "stay") {
        const cheaper = ["bus", "train"].filter(
          (t) => t !== transport && core.isValidPrice(p.transport[t]) && p.transport[t] < p.transport[transport],
        );
        if (cheaper.length) tips.push(cheaper.map((t) => data.TRANSPORT_NAMES[t]).join(" чи "));
      }
      if (mode !== "tickets" && (stay === "hotel5" || stay === "hotel3")) {
        tips.push(stay === "hotel5" ? "готель 3★ чи хостел" : "хостел");
      }
      return tips;
    }

    function setBudgetBar(percent, tone) {
      el.budgetFill.style.width = `${core.clamp(Number.isFinite(percent) ? percent : 0, 0, 100)}%`;
      el.budgetFill.classList.toggle("bg-success", tone !== "danger");
      el.budgetFill.classList.toggle("bg-danger", tone === "danger");
    }

    function setStatus(text, tone) {
      setText(el.budgetStatus, text);
      el.budgetStatus.classList.toggle("text-success", tone === "success");
      el.budgetStatus.classList.toggle("text-danger", tone === "danger");
    }

    // Показує/ховає блоки за режимом «Все / Лише квитки / Лише житло»
    function applyMode(mode) {
      for (const node of rootEl.querySelectorAll("[data-calc-section]")) {
        node.classList.toggle("hidden", !(mode === "full" || node.dataset.calcSection === mode));
      }
      // Перенумеровуємо кроки, щоб після приховування не було «1, 2, 3, 5, 6»
      let step = 0;
      for (const fieldset of form.querySelectorAll("fieldset")) {
        const badge = fieldset.querySelector('[id$="-step"]');
        if (badge && !fieldset.classList.contains("hidden")) setText(badge, String(++step));
      }
    }

    function renderCardPrices(destPrices, currency) {
      const money = (eur) => formatMoney(core.convertFromEur(eur, currency, state.rates), currency);
      for (const type of core.TRANSPORTS) {
        const eur = destPrices.transport[type];
        setText(
          find(`calc-transport-${type}-price`),
          !core.isValidPrice(eur) ? "недоступно" : type === "car" ? `від ${money(eur)} / авто` : `від ${money(eur)}`,
        );
      }
      for (const [key, extra] of Object.entries(data.EXTRAS)) {
        setText(find(`calc-extra-${key}-price`), `+${money(extra.price)} / ${extra.unit}`);
      }
      for (const type of core.STAYS) {
        const eur = destPrices.stay[type];
        setText(find(`calc-stay-${type}-price`), core.isValidPrice(eur) ? `≈ ${money(eur)} / ніч` : "немає даних");
      }
    }

    // Число, від якого рахують кнопки −/+: коректне значення поля,
    // або хоча б введене число (навіть поза межами), або null
    function stepperBase(name) {
      const input = el[name];
      const parsed = core.parseInteger(input.value, LIMITS[name], input.validity.badInput);
      if (parsed.value !== null) return parsed.value;
      const raw = input.value.trim();
      const num = Number(raw);
      return raw !== "" && Number.isFinite(num) ? num : null;
    }

    // aria-disabled замість disabled: кнопка лишається у фокусі,
    // тож клавіатурний користувач не «губиться», дійшовши до межі
    function renderSteppers() {
      for (const name of ["people", "nights"]) {
        const base = stepperBase(name);
        const { min, max } = LIMITS[name];
        el[`${name}Dec`].setAttribute("aria-disabled", String(base !== null && base <= min));
        el[`${name}Inc`].setAttribute("aria-disabled", String(base !== null && base >= max));
      }
    }

    // Порожнє поле, у якому користувач саме набирає число, не «сваримо»
    function visibleError(field, error, input) {
      if (!error) return null;
      if (error.code === "empty" && document.activeElement === input) return null;
      return fieldMessage(field, error);
    }

    // Повідомлення під полем: "error" — червоне з «!», "info" — темне з «i»,
    // без тексту — стандартна підказка або повідомлення ховається
    function setMessage(hint, text, tone) {
      if (!hint) return;
      const textEl = hint.querySelector("[data-msg-text]") || hint;
      const icon = hint.querySelector("[data-msg-icon]");
      const shown = text || hint.dataset.defaultText || "";
      const isError = Boolean(text) && tone === "error";
      const isInfo = Boolean(text) && !isError;

      setText(textEl, shown);
      hint.classList.toggle("hidden", shown === "");
      hint.classList.toggle("text-danger", isError);
      hint.classList.toggle("font-medium", isError);
      hint.classList.toggle("text-sm", isError); // помилки — крупніше за звичайні підказки
      hint.classList.toggle("text-xs", !isError);
      hint.classList.toggle("text-ink", isInfo);
      hint.classList.toggle("text-ink-muted", !text);
      if (icon) {
        icon.classList.toggle("hidden", !text);
        icon.classList.toggle("fa-circle-exclamation", isError);
        icon.classList.toggle("fa-circle-info", isInfo);
        icon.classList.toggle("text-brand", isInfo);
      }
    }

    // Стан помилки: лише aria-invalid; кольори малює Tailwind (has-[[aria-invalid=true]])
    function markInvalid(input, invalid) {
      const value = String(invalid);
      if (input.getAttribute("aria-invalid") !== value) input.setAttribute("aria-invalid", value);
    }

    // Одна «жива» зона з підсумком, оновлюється з паузою — екранний читач
    // озвучує результат, коли користувач перестав друкувати, а не на кожну клавішу
    function announce(text, immediate = false) {
      if (!el.live) return;
      clearTimeout(state.announceTimer);
      const flush = () => {
        if (text !== state.lastAnnounced) {
          el.live.textContent = text;
          state.lastAnnounced = text;
        }
      };
      if (immediate) flush();
      else state.announceTimer = setTimeout(flush, ANNOUNCE_DELAY_MS);
    }

    /* ---------- 7. Нормалізація після редагування (change) ---------- */
    // Повертають true, якщо значення в полі змінилося.

    function normalizeInteger(name) {
      const input = el[name];
      const { min, max } = LIMITS[name];
      const raw = input.value.trim();
      const num = Number(raw);
      const fixed =
        input.validity.badInput || raw === "" || !Number.isFinite(num)
          ? state.lastValid[name]
          : core.clamp(Math.round(num), min, max);
      // Порівнюємо числа, а не рядки: «1.0» → 1 — не привід для повідомлення
      if (raw !== "" && Number.isFinite(num) && num === fixed) {
        if (raw !== String(fixed)) input.value = String(fixed);
        state.notices[name] = null;
        return false;
      }
      input.value = String(fixed);
      state.notices[name] = `Ми виправили значення на ${fixed}: можна від ${min} до ${max}.`;
      return true;
    }

    function normalizeBudget() {
      const { min, max } = core.budgetLimitsFor(readChoice("currency", core.CURRENCIES, core.DEFAULTS.currency), state.rates);
      const input = el.budget;
      const raw = input.value.trim();
      const num = Number(raw);
      state.notices.budget = null;
      if (raw === "" && !input.validity.badInput) return false;
      if (input.validity.badInput || !Number.isFinite(num) || num < min) {
        input.value = "";
        state.notices.budget =
          num < min
            ? "Сума не може бути від'ємною, тому ми очистили поле."
            : "Суму не вдалося розпізнати, тому ми очистили поле.";
        return true;
      }
      const fixed = Math.round(core.clamp(num, min, max) * 100) / 100 + 0; // + 0 прибирає -0
      if (!Object.is(fixed, num)) {
        input.value = String(fixed);
        if (fixed !== num) state.notices.budget = `Ми округлили суму до ${fixed.toLocaleString("uk-UA")}.`;
        return true;
      }
      return false;
    }

    function normalizeDestination() {
      const cleaned = el.destination.value.replace(/\s+/g, " ").trim();
      if (cleaned === el.destination.value) return false;
      el.destination.value = cleaned;
      return true;
    }

    function normalizeField(target) {
      if (target === el.people) return normalizeInteger("people");
      if (target === el.nights) return normalizeInteger("nights");
      if (target === el.budget) return normalizeBudget();
      if (target === el.destination) return normalizeDestination();
      return false;
    }

    function clearNotices() {
      for (const key of Object.keys(state.notices)) state.notices[key] = null;
    }

    /* ---------- 8. Курс НБУ ---------- */

    function renderRateNote() {
      if (!el.rateNote) return;
      if (state.rateSource === "nbu" && state.rateDate && el.rateDate) {
        el.rateDate.textContent = state.rateDate.text;
        el.rateDate.dateTime = state.rateDate.iso;
        el.rateNote.replaceChildren("Курс НБУ на ", el.rateDate, ".");
      } else if (state.rateSource === "nbu") {
        el.rateNote.textContent = "Курс НБУ на сьогодні.";
      } else if (state.rateSource === "fallback") {
        el.rateNote.textContent = "⚠️ Курс приблизний: дані НБУ зараз недоступні.";
      } else {
        el.rateNote.textContent = "Завантажуємо курс НБУ…";
      }
    }

    // Курс спільний для всієї сторінки (shared.js): один запит до НБУ
    async function loadRates(force = false) {
      if (state.ratesRequested && !force) return;
      state.ratesRequested = true;
      state.rateSource = "loading";
      renderRateNote();
      const result = await ns.loadRates(force);
      state.rates = { ...result.rates };
      state.rateSource = result.source;
      state.rateDate = result.date;
      renderRateNote();
      safeRender();
    }

    // Курс потрібен лише тим, хто дійшов до калькулятора: завантажуємо,
    // коли він наближається до екрана (без зайвого запиту для решти відвідувачів)
    function scheduleRates() {
      if (!("IntersectionObserver" in window)) return loadRates();
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            loadRates();
          }
        },
        { rootMargin: "600px 0px" },
      );
      observer.observe(rootEl);
    }

    /* ---------- 9. Події ---------- */

    // Непередбачена помилка → технічні деталі лише в консоль,
    // користувач бачить зрозуміле повідомлення
    function safeRender() {
      try {
        render();
      } catch (error) {
        console.error("Калькулятор: неочікувана помилка під час розрахунку.", error);
        try {
          for (const node of [el.total, el.mobileTotal, el.rowTickets, el.rowStay]) setText(node, "—");
          setStatus("Не вдалося порахувати вартість. Оновіть сторінку — якщо не допоможе, спробуйте трохи пізніше.", "danger");
        } catch {
          // Інтерфейс недоступний — нічого не показуємо, помилка вже в консолі
        }
      }
    }

    // input — миттєвий перерахунок. Повідомлення «ми виправили» одноразові.
    form.addEventListener("input", (event) => {
      if (event.target.name === "transport") state.preferredTransport = event.target.value;
      clearNotices();
      safeRender();
    });

    // change — поле «відпустили». Перераховуємо, лише якщо нормалізація щось
    // змінила: для radio/checkbox/select перерахунок уже зробила подія input
    form.addEventListener("change", (event) => {
      if (normalizeField(event.target)) safeRender();
    });

    // Кнопки −/+ (делегування). Дозволені лише поля зі списку.
    form.addEventListener("click", (event) => {
      const button = event.target.closest("[data-calc-step]");
      if (!button || button.getAttribute("aria-disabled") === "true") return;
      const name = button.getAttribute("aria-controls") === el.people.id ? "people" : button.getAttribute("aria-controls") === el.nights.id ? "nights" : null;
      if (!name) return;
      const { min, max } = LIMITS[name];
      const base = stepperBase(name) ?? state.lastValid[name];
      const step = Number(button.dataset.calcStep) || 0;
      el[name].value = String(core.clamp(Math.round(base) + step, min, max));
      clearNotices();
      safeRender();
    });

    // Enter у полі не перезавантажує сторінку
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      for (const input of [el.people, el.nights, el.budget, el.destination]) normalizeField(input);
      safeRender();
    });

    // reset спрацьовує ДО того, як браузер поверне значення — рахуємо в наступному кроці
    form.addEventListener("reset", () => {
      setTimeout(() => {
        clearNotices();
        state.lastValid.people = LIMITS.people.fallback;
        state.lastValid.nights = LIMITS.nights.fallback;
        state.preferredTransport = checkedValue("transport") || core.DEFAULTS.transport;
        safeRender();
      }, 0);
    });

    // Мобільна панель «Разом» не повинна закривати поле у фокусі (WCAG 2.4.11)
    const narrowScreen = window.matchMedia ? window.matchMedia("(max-width: 1023.98px)") : null;
    form.addEventListener("focusin", (event) => {
      if (!el.mobileBar || !narrowScreen || !narrowScreen.matches) return;
      requestAnimationFrame(() => {
        const bar = el.mobileBar.getBoundingClientRect();
        if (!bar.height) return;
        const box = (event.target.closest("label, [data-calc-box]") || event.target).getBoundingClientRect();
        const overlap = box.bottom - (bar.top - 12);
        if (overlap > 0 && box.top < bar.bottom) window.scrollBy({ top: overlap, behavior: "auto" });
      });
    });

    // Повернення «Назад» із кешу браузера: поля відновлені, курс міг застаріти
    window.addEventListener("pageshow", (event) => {
      if (event.persisted && state.ratesRequested) loadRates(true);
      safeRender();
    });

    /* ---------- 10. Публічний API ---------- */

    // Показує калькулятор і підсвічує суму
    function reveal(focusTarget) {
      // Спершу фокус, потім прокрутка: у Chrome focus() після плавного
      // scrollIntoView() скасовує прокрутку, навіть із preventScroll
      const target = focusTarget === "destination" ? el.destination : el.title;
      target.focus({ preventScroll: true });
      scrollToElement(rootEl, "start");
      for (const node of [el.total, el.mobileBar]) {
        if (!node) continue;
        node.classList.remove("calc-flash");
        void node.offsetWidth; // перезапуск анімації
        node.classList.add("calc-flash");
        setTimeout(() => node.classList.remove("calc-flash"), 2600);
      }
    }

    const api = {
      // Заповнити поля ззовні (Швидкий старт, картки напрямків, посилання)
      prefill(values = {}, { reveal: shouldReveal = false, focus = "result" } = {}) {
        if (values.mode && core.MODES.includes(values.mode)) setChoice("mode", values.mode);
        for (const name of ["people", "nights"]) {
          if (values[name] === undefined || values[name] === null || values[name] === "") continue;
          const parsed = core.parseInteger(values[name], LIMITS[name]);
          if (parsed.value !== null) {
            el[name].value = String(parsed.value);
            state.lastValid[name] = parsed.value;
          }
        }
        if (values.transport && core.TRANSPORTS.includes(values.transport)) {
          setChoice("transport", values.transport);
          state.preferredTransport = values.transport;
        }
        if (values.stay && core.STAYS.includes(values.stay)) setChoice("stay", values.stay);
        if (typeof values.roundtrip === "boolean") el.roundtrip.checked = values.roundtrip;
        if (Array.isArray(values.extras)) {
          for (const box of form.querySelectorAll('input[name="extras"]')) box.checked = values.extras.includes(box.value);
        }
        if (typeof values.destination === "string") {
          el.destination.value = values.destination.slice(0, destinationMaxLength);
          normalizeDestination();
        }
        if (values.budget !== undefined) {
          el.budget.value = values.budget === null ? "" : String(values.budget);
        }
        if (values.currency && core.CURRENCIES.includes(values.currency)) setChoice("currency", values.currency);
        clearNotices();
        normalizeBudget();
        loadRates();
        safeRender();
        if (shouldReveal) {
          reveal(focus);
          announce(`${el.metaDestination.textContent}. Разом ${el.total.textContent}. ${el.budgetStatus.textContent}`, true);
        }
      },

      // Мінімальна вартість поїздки до напрямку — для підказок поза калькулятором
      previewMinimum: (destinationRaw, currency) => ns.previewMinimum(destinationRaw, currency),

      budgetLimits(currency) {
        return core.budgetLimitsFor(core.CURRENCIES.includes(currency) ? currency : core.DEFAULTS.currency, state.rates);
      },
      // Останній коректний розрахунок або null
      getSnapshot: () => state.snapshot,

      // Параметри розрахунку для посилання: calculator.html?destination=…&people=…
      toQueryString() {
        const snap = state.snapshot;
        if (!snap) return "";
        const params = new URLSearchParams({ destination: snap.destination, mode: snap.mode, people: String(snap.people) });
        if (snap.nights !== null) params.set("nights", String(snap.nights));
        if (snap.transport) params.set("transport", snap.transport);
        if (snap.roundtrip === false) params.set("roundtrip", "0");
        if (snap.stay) params.set("stay", snap.stay);
        if (snap.extras.length) params.set("extras", snap.extras.join(","));
        if (snap.budget !== null) params.set("budget", String(snap.budget));
        params.set("currency", snap.currency);
        return params.toString();
      },
      formatMoney,
      loadRates: () => loadRates(),
    };

    /* ---------- Старт ---------- */
    renderRateNote();
    safeRender();
    if (options.lazyRates === false) loadRates();
    else scheduleRates();
    return api;
  }

  // Прокрутка до елемента з повагою до «зменшеного руху».
  // На <html> стоїть scroll-smooth, тому behavior: "auto" теж був би плавним —
  // для prefers-reduced-motion тимчасово вимикаємо CSS-плавність.
  function scrollToElement(node, block = "start") {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) {
      node.scrollIntoView({ behavior: "smooth", block });
      return;
    }
    const html = document.documentElement;
    const previous = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    node.scrollIntoView({ block });
    html.style.scrollBehavior = previous;
  }

  // Значення з адреси сторінки (?destination=Прага&people=2&…) → для prefill
  function readUrlParams(search = location.search) {
    const params = new URLSearchParams(search);
    const values = {};
    for (const key of ["destination", "mode", "people", "nights", "transport", "stay", "currency"]) {
      const value = params.get(key);
      if (value) values[key] = value.slice(0, 80);
    }
    if (params.has("budget")) {
      const budget = Number(params.get("budget"));
      if (Number.isFinite(budget) && budget > 0) values.budget = budget;
    }
    if (params.has("roundtrip")) values.roundtrip = params.get("roundtrip") !== "0";
    if (params.has("extras")) values.extras = params.get("extras").split(",").filter(Boolean);
    return values;
  }

  ns.scrollToElement = scrollToElement;
  ns.createCalculator = createCalculator;
  ns.readUrlParams = readUrlParams;

  // Автозапуск: один калькулятор у секції #calculator.
  // Спершу чекаємо на data.json (там напрямки й ціни), потім запускаємо віджет.
  if (typeof document !== "undefined") {
    const section = document.getElementById("calculator");
    const errorBox = document.getElementById("calc-load-error");
    const start = () =>
      ns
        .loadSiteData()
        .then(() => {
          section.removeAttribute("aria-busy");
          if (errorBox) errorBox.classList.add("hidden");
          const calc = ns.calculator || createCalculator(section);
          ns.calculator = calc;
          const fromUrl = readUrlParams();
          if (calc && Object.keys(fromUrl).length) calc.prefill(fromUrl, { reveal: Boolean(fromUrl.destination) });
          return calc;
        })
        .catch((error) => {
          console.error("Калькулятор: не вдалося завантажити data/data.json.", error);
          section.removeAttribute("aria-busy");
          if (errorBox) errorBox.classList.remove("hidden");
          return null;
        });
    ns.calculatorReady = section ? start() : Promise.resolve(null);
    // Кнопка «Спробувати ще раз» у повідомленні про помилку
    const retry = document.getElementById("calc-load-retry");
    if (retry && section) retry.addEventListener("click", () => (ns.calculatorReady = start()));
  }
})(typeof window !== "undefined" ? window : globalThis);

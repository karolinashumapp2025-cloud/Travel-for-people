/* ==========================================================================
   «Почни свою подорож» — Швидкий старт.
   Це НЕ другий калькулятор: блок лише збирає напрямок і бюджет
   та передає їх у єдиний калькулятор (TravelCalc.calculator) нижче.
   Тут же — обробка всіх посилань data-search-mode по сайту.
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = root.TravelCalc || {};
  const calc = ns.calculator;
  const core = ns.core;

  /* ---------- 1. Посилання по сайту → калькулятор ---------- */
  // data-search-mode="full|tickets|stay" — режим; data-destination — місто.
  // Якщо калькулятор не запустився, посилання працюють як звичайні якорі.
  for (const link of document.querySelectorAll("[data-search-mode]")) {
    link.addEventListener("click", (event) => {
      if (!calc) return;
      event.preventDefault();
      const destination = link.dataset.destination;
      calc.prefill(
        { mode: link.dataset.searchMode, destination },
        { reveal: true, focus: destination ? "result" : "destination" },
      );
      history.replaceState(null, "", "#calculator");
    });
  }

  /* ---------- 2. Форма «Швидкий старт» ---------- */

  const form = document.getElementById("quick-start");
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const el = {
    destination: $("qs-destination"),
    destinationHint: $("qs-destination-hint"),
    budget: $("qs-budget"),
    budgetHint: $("qs-budget-hint"),
    currency: $("qs-currency"),
    preview: $("qs-preview"),
    previewText: $("qs-preview-text"),
  };
  if (Object.values(el).some((node) => !node)) {
    console.error("Швидкий старт: у HTML бракує елементів форми.");
    return;
  }

  // Кнопка «Планувати подорож» у банері — фокус на перше поле Швидкого старту
  for (const link of document.querySelectorAll("[data-qs-focus]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const block = $("hero-search") || form;
      // Спершу фокус, потім прокрутка (інакше Chrome скасовує плавну прокрутку)
      el.destination.focus({ preventScroll: true });
      if (ns.scrollToElement) ns.scrollToElement(block, "center");
      else block.scrollIntoView({ block: "center" });
    });
  }

  // Без калькулятора форма просто веде до нього
  if (!calc || !core) {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      location.hash = "#calculator";
    });
    return;
  }

  for (const hint of [el.destinationHint, el.budgetHint]) {
    const textEl = hint.querySelector("[data-msg-text]") || hint;
    hint.dataset.defaultText = textEl.textContent.replace(/\s+/g, " ").trim();
  }

  // Той самий вигляд повідомлень, що й у калькуляторі
  function setMessage(hint, text, isError) {
    const textEl = hint.querySelector("[data-msg-text]") || hint;
    const icon = hint.querySelector("[data-msg-icon]");
    const shown = text || hint.dataset.defaultText || "";
    if (textEl.textContent !== shown) textEl.textContent = shown;
    hint.classList.toggle("hidden", shown === "");
    hint.classList.toggle("text-danger", Boolean(text) && isError);
    hint.classList.toggle("font-medium", Boolean(text) && isError);
    hint.classList.toggle("text-sm", Boolean(text) && isError);
    hint.classList.toggle("text-xs", !(text && isError));
    hint.classList.toggle("text-ink-muted", !(text && isError));
    if (icon) {
      icon.classList.toggle("hidden", !(text && isError));
      icon.classList.toggle("fa-circle-exclamation", Boolean(text) && isError);
    }
  }

  const currency = () => (core.CURRENCIES.includes(el.currency.value) ? el.currency.value : core.DEFAULTS.currency);

  // Ціни «від …» на чипах популярних напрямків
  function renderChipPrices() {
    for (const chip of form.parentElement.querySelectorAll("[data-qs-destination]")) {
      const price = chip.querySelector("[data-qs-price]");
      const preview = calc.previewMinimum(chip.dataset.qsDestination, currency());
      if (price) price.textContent = preview.text ? `від ${preview.text}` : "";
    }
  }

  // Живий попередній розрахунок під формою: «Прага — від ≈ 7 375 ₴»
  let previewTimer = null;
  function renderPreview() {
    const preview = calc.previewMinimum(el.destination.value, currency());
    let text = "";
    if (preview.status === "known" && preview.text) {
      text = `${preview.label}: поїздка від ≈ ${preview.text} на одну людину (3 ночі, ${preview.combo}). Натисніть «Розрахувати», щоб налаштувати деталі.`;
    } else if (preview.status === "unknown") {
      text = "Цього міста ще немає в нашому довіднику — порахуємо за середніми цінами.";
    }
    if (el.previewText.textContent !== text) el.previewText.textContent = text;
    el.preview.classList.toggle("hidden", text === "");
  }

  function validate() {
    const errors = [];
    const dest = calc.previewMinimum(el.destination.value, currency());
    let destError = null;
    if (dest.status === "empty") destError = "Вкажіть, куди хочете поїхати.";
    else if (dest.status === "invalid") destError = "Назва має містити літери, наприклад «Прага» або «Італія».";
    setMessage(el.destinationHint, destError, true);
    el.destination.setAttribute("aria-invalid", String(Boolean(destError)));
    if (destError) errors.push(el.destination);

    const budget = core.parseBudget(el.budget.value, calc.budgetLimits(currency()), el.budget.validity.badInput);
    let budgetError = null;
    // 0 пропускаємо: калькулятор сам пояснить, що коштів замало, і покаже мінімум
    if (budget.error && budget.error.code !== "zero") {
      budgetError =
        budget.error.code === "min"
          ? "Сума не може бути від'ємною."
          : budget.error.code === "max"
            ? `Сума завелика — максимум ${calc.formatMoney(calc.budgetLimits(currency()).max, currency())}.`
            : "Введіть суму цифрами, наприклад 15000.";
    }
    setMessage(el.budgetHint, budgetError, true);
    el.budget.setAttribute("aria-invalid", String(Boolean(budgetError)));
    if (budgetError) errors.push(el.budget);

    return { ok: errors.length === 0, firstInvalid: errors[0], budget };
  }

  function go() {
    const { ok, firstInvalid, budget } = validate();
    if (!ok) {
      firstInvalid.focus();
      return;
    }
    calc.prefill(
      { mode: "full", destination: el.destination.value, budget: budget.value, currency: currency() },
      { reveal: true },
    );
    history.replaceState(null, "", "#calculator");
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    go();
  });

  el.destination.addEventListener("input", () => {
    if (el.destination.getAttribute("aria-invalid") === "true") {
      setMessage(el.destinationHint, null, false);
      el.destination.setAttribute("aria-invalid", "false");
    }
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 250);
  });
  el.budget.addEventListener("input", () => {
    if (el.budget.getAttribute("aria-invalid") === "true") {
      setMessage(el.budgetHint, null, false);
      el.budget.setAttribute("aria-invalid", "false");
    }
  });
  el.currency.addEventListener("change", () => {
    renderPreview();
    renderChipPrices();
  });

  // Чипи популярних напрямків: одразу відкривають розрахунок
  form.parentElement.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-qs-destination]");
    if (!chip) return;
    el.destination.value = chip.dataset.qsDestination;
    renderPreview();
    go();
  });

  // Курс НБУ підтягуємо, щойно людина почала взаємодіяти зі Швидким стартом,
  // а коли він прийде — оновлюємо ціни на чипах і в підказці
  const requestRates = () => calc.loadRates();
  form.parentElement.addEventListener("focusin", requestRates, { once: true });
  form.parentElement.addEventListener("pointerenter", requestRates, { once: true });
  document.addEventListener("travelcalc:rates", () => {
    renderChipPrices();
    renderPreview();
  });

  renderChipPrices();
  renderPreview();
})(typeof window !== "undefined" ? window : globalThis);

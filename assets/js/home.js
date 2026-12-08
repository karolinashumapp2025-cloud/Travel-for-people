/* ==========================================================================
   Головна сторінка:
   1. «Почни свою подорож» — перевірка полів, живий попередній розрахунок,
      ціни на чипах; форма відкриває calculator.html з параметрами.
   2. Популярні напрямки й відгуки — асинхронно з data/data.json.
   3. Слайдер відгуків (Swiper) і ефект друку в банері (Typed.js) — з CDN.
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = root.TravelCalc;
  const core = ns.core;
  const $ = (id) => document.getElementById(id);
  const esc = ns.escapeHtml;

  /* ---------- 1. Швидкий старт ---------- */

  const form = $("quick-start");
  const qs = {
    destination: $("qs-destination"),
    destinationHint: $("qs-destination-hint"),
    budget: $("qs-budget"),
    budgetHint: $("qs-budget-hint"),
    currency: $("qs-currency"),
    preview: $("qs-preview"),
    previewText: $("qs-preview-text"),
    list: $("qs-destination-list"),
  };
  let dataReady = false;

  for (const hint of [qs.destinationHint, qs.budgetHint]) {
    const textEl = hint.querySelector("[data-msg-text]");
    hint.dataset.defaultText = textEl.textContent.replace(/\s+/g, " ").trim();
  }

  function setMessage(hint, text) {
    const textEl = hint.querySelector("[data-msg-text]");
    const icon = hint.querySelector("[data-msg-icon]");
    const shown = text || hint.dataset.defaultText || "";
    textEl.textContent = shown;
    hint.classList.toggle("hidden", shown === "");
    hint.classList.toggle("text-danger", Boolean(text));
    hint.classList.toggle("font-medium", Boolean(text));
    hint.classList.toggle("text-ink-muted", !text);
    icon.classList.toggle("hidden", !text);
    icon.classList.toggle("fa-circle-exclamation", Boolean(text));
  }

  const currency = () => (core.CURRENCIES.includes(qs.currency.value) ? qs.currency.value : core.DEFAULTS.currency);

  function renderChipPrices() {
    if (!dataReady) return;
    for (const chip of document.querySelectorAll("[data-qs-destination]")) {
      const preview = ns.previewMinimum(chip.dataset.qsDestination, currency());
      chip.querySelector("[data-qs-price]").textContent = preview.text ? `від ${preview.text}` : "";
    }
  }

  // «Прага, Чехія: поїздка від ≈ 7 375 ₴ на одну людину (3 ночі, автобус + хостел)»
  function renderPreview() {
    if (!dataReady) return;
    const preview = ns.previewMinimum(qs.destination.value, currency());
    let text = "";
    if (preview.status === "known" && preview.text) {
      text = `${preview.label}: поїздка від ≈ ${preview.text} на одну людину (3 ночі, ${preview.combo}). Натисніть «Розрахувати вартість», щоб налаштувати деталі.`;
    } else if (preview.status === "unknown") {
      text = "Цього міста ще немає в нашому довіднику — калькулятор порахує за середніми цінами.";
    }
    qs.previewText.textContent = text;
    qs.preview.classList.toggle("hidden", text === "");
  }

  function validate() {
    const dest = core.resolveDestination(qs.destination.value, ns.data);
    let destError = null;
    if (dest.status === "empty") destError = "Вкажіть, куди хочете поїхати.";
    else if (dest.status === "invalid")
      destError = dest.code === "long" ? "Назва надто довга." : "Назва має містити літери, наприклад «Прага» або «Італія».";
    setMessage(qs.destinationHint, destError);
    qs.destination.setAttribute("aria-invalid", String(Boolean(destError)));

    const limits = core.budgetLimitsFor(currency(), ns.getRates().rates);
    const budget = core.parseBudget(qs.budget.value, limits, qs.budget.validity.badInput);
    let budgetError = null;
    // 0 пропускаємо: калькулятор сам пояснить, що коштів замало, і покаже мінімум
    if (budget.error && budget.error.code !== "zero") {
      budgetError =
        budget.error.code === "min"
          ? "Сума не може бути від'ємною."
          : budget.error.code === "max"
            ? `Сума завелика — максимум ${ns.formatMoney(limits.max, currency())}.`
            : "Введіть суму цифрами, наприклад 15000.";
    }
    setMessage(qs.budgetHint, budgetError);
    qs.budget.setAttribute("aria-invalid", String(Boolean(budgetError)));
    return destError ? qs.destination : budgetError ? qs.budget : null;
  }

  function goToCalculator() {
    const params = new URLSearchParams({ destination: qs.destination.value.trim(), currency: currency() });
    const budget = Number(qs.budget.value);
    if (qs.budget.value.trim() !== "" && Number.isFinite(budget) && budget > 0) params.set("budget", String(budget));
    location.href = `calculator.html?${params}`;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const firstInvalid = validate();
    if (firstInvalid) firstInvalid.focus();
    else goToCalculator();
  });

  let previewTimer = null;
  qs.destination.addEventListener("input", () => {
    if (qs.destination.getAttribute("aria-invalid") === "true") {
      setMessage(qs.destinationHint, null);
      qs.destination.setAttribute("aria-invalid", "false");
    }
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 250);
  });
  qs.budget.addEventListener("input", () => {
    if (qs.budget.getAttribute("aria-invalid") === "true") {
      setMessage(qs.budgetHint, null);
      qs.budget.setAttribute("aria-invalid", "false");
    }
  });
  qs.currency.addEventListener("change", () => {
    renderPreview();
    renderChipPrices();
    renderPopular();
  });

  // Чипи популярних напрямків одразу відкривають розрахунок
  document.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-qs-destination]");
    if (!chip) return;
    qs.destination.value = chip.dataset.qsDestination;
    if (!validate()) goToCalculator();
  });

  // «Почати планування» в банері — фокус на перше поле Швидкого старту
  for (const link of document.querySelectorAll("[data-qs-focus]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      qs.destination.focus({ preventScroll: true });
      $("hero-search").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    });
  }

  // Курс НБУ підтягуємо, щойно людина почала взаємодіяти з формою
  const requestRates = () => ns.loadRates();
  $("qs-panel").addEventListener("focusin", requestRates, { once: true });
  $("qs-panel").addEventListener("pointerenter", requestRates, { once: true });
  document.addEventListener("travelcalc:rates", () => {
    renderChipPrices();
    renderPreview();
    renderPopular();
  });

  /* ---------- 2. Дані з data.json ---------- */

  const popularList = $("popular-list");
  const reviewsList = $("reviews-list");

  function renderPopular() {
    if (!dataReady) return;
    const site = ns.site;
    const popular = site.destinations.filter((dest) => dest.popular).slice(0, 4);
    popularList.innerHTML = popular
      .map((dest) => {
        const price = ns.previewMinimum(dest.name, currency()).text;
        return ns.destinationCard(dest, { price, tags: site.tags, regions: site.regions });
      })
      .join("");
    popularList.removeAttribute("aria-busy");
  }

  function stars(rating) {
    const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return `<div class="mb-4 flex text-rating" role="img" aria-label="Оцінка ${value} з 5"><span aria-hidden="true">${"★".repeat(value)}${"☆".repeat(5 - value)}</span></div>`;
  }

  function avatar(review) {
    if (review.avatar) {
      return `<img src="${esc(review.avatar)}" alt="" width="48" height="48" loading="lazy" class="h-12 w-12 rounded-full object-cover ring-2 ring-cream-muted" />`;
    }
    // Немає фото — кружечок з ініціалами
    const initials = String(review.name || "?")
      .split(/\s+/)
      .map((part) => part.charAt(0))
      .join("")
      .slice(0, 2);
    return `<span class="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand font-heading text-sm font-bold text-white" aria-hidden="true">${esc(initials)}</span>`;
  }

  function renderReviews() {
    reviewsList.innerHTML = ns.site.testimonials
      .map(
        (review) => `
        <div class="swiper-slide !h-auto">
          <article class="flex h-full flex-col rounded-card bg-white p-6 shadow-card dark:bg-night-800 md:p-8">
            ${stars(review.rating)}
            <blockquote class="flex-grow text-[15px] leading-relaxed text-ink"><p>«${esc(review.text)}»</p></blockquote>
            <footer class="mt-6 flex items-center gap-4 border-t border-cream-muted pt-5">
              ${avatar(review)}
              <div>
                <p class="font-heading text-base font-semibold text-ink">${esc(review.name)}</p>
                <p class="text-sm text-ink-muted">${esc(review.trip)}</p>
              </div>
            </footer>
          </article>
        </div>`,
      )
      .join("");
    reviewsList.removeAttribute("aria-busy");
  }

  function showDataError(error) {
    console.error("Головна: не вдалося завантажити data/data.json.", error);
    popularList.replaceChildren();
    popularList.removeAttribute("aria-busy");
    const message = $("popular-error");
    message.textContent = "Не вдалося завантажити напрямки. Оновіть сторінку або відкрийте каталог.";
    message.classList.remove("hidden");
    reviewsList.closest("section").classList.add("hidden");
  }

  const dataLoaded = ns
    .loadSiteData()
    .then((site) => {
      dataReady = true;
      // Підказки для поля «Куди»
      qs.list.replaceChildren(
        ...site.destinations.map((dest) => {
          const option = document.createElement("option");
          option.value = dest.name;
          return option;
        }),
      );
      renderPopular();
      renderReviews();
      renderChipPrices();
      renderPreview();
      return true;
    })
    .catch((error) => {
      showDataError(error);
      return false;
    });

  /* ---------- 3. Бібліотеки з CDN ---------- */

  // Swiper: стартує, коли є і бібліотека, і слайди з data.json
  root.loadAfterPageLoad(root.CDN.swiper, async () => {
    if (typeof root.Swiper === "undefined" || !(await dataLoaded)) return;
    const reviews = new root.Swiper(".reviews-swiper", {
      loop: true,
      autoplay: { delay: 4500, disableOnInteraction: false, pauseOnMouseEnter: true },
      slidesPerView: 1,
      spaceBetween: 24,
      grabCursor: true,
      keyboard: { enabled: true },
      navigation: { nextEl: ".reviews-slider .swiper-button-next", prevEl: ".reviews-slider .swiper-button-prev" },
      pagination: { el: ".reviews-swiper .swiper-pagination", clickable: true },
      breakpoints: {
        640: { slidesPerView: 2, spaceBetween: 20 },
        1024: { slidesPerView: 3, spaceBetween: 28 },
      },
      a11y: {
        prevSlideMessage: "Попередній відгук",
        nextSlideMessage: "Наступний відгук",
        paginationBulletMessage: "Перейти до відгуку {{index}}",
        firstSlideMessage: "Це перший відгук",
        lastSlideMessage: "Це останній відгук",
      },
    });

    // Пауза / відновлення автопрокрутки (WCAG 2.2.2)
    const pauseButton = document.querySelector("[data-reviews-pause]");
    const pauseIcon = pauseButton.querySelector("i");
    const pauseText = pauseButton.querySelector("[data-reviews-pause-text]");
    const syncPause = (running) => {
      pauseText.textContent = running ? "Зупинити автопрокрутку" : "Увімкнути автопрокрутку";
      pauseIcon.classList.toggle("fa-pause", running);
      pauseIcon.classList.toggle("fa-play", !running);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      reviews.autoplay.stop();
      syncPause(false);
    }
    pauseButton.addEventListener("click", () => {
      const running = reviews.autoplay.running;
      if (running) reviews.autoplay.stop();
      else reviews.autoplay.start();
      syncPause(!running);
    });
  });

  // Typed.js: ефект друку в банері
  root.loadAfterPageLoad(root.CDN.typed, () => {
    const target = $("typed-text");
    const strings = ["Прага за вашим бюджетом", "Рим за вашим бюджетом", "Барселона за вашим бюджетом", "Краків на вихідні"];
    if (typeof root.Typed === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.textContent = strings[0];
      return;
    }
    new root.Typed("#typed-text", {
      strings,
      typeSpeed: 60,
      backSpeed: 30,
      backDelay: 1600,
      loop: false, // один прохід: анімація зупиняється на останній фразі (WCAG 2.2.2)
      showCursor: true,
      cursorChar: "|",
      onComplete: (self) => {
        if (self.cursor) self.cursor.remove();
      },
    });
  });
})(window);

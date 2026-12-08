/* ==========================================================================
   Каталог напрямків (tours.html) — система фільтрації даних.

   Дані: data/data.json (fetch + async/await у shared.js).
   Фільтри: пошук, регіон, транспорт, тип відпочинку (кілька одразу),
   максимальний бюджет; сортування. Стан фільтрів записується в адресу
   (tours.html?region=south&tags=sea), тож добірку можна надіслати.
   Ціни «від» — та сама логіка, що в калькуляторі (core.calculateMinimum),
   у гривнях за курсом НБУ.
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = root.TravelCalc;
  const $ = (id) => document.getElementById(id);
  const esc = ns.escapeHtml;
  const CURRENCY = "UAH";
  const PRICE_STEP = 500;

  const el = {
    form: $("filters"),
    toggle: $("filters-toggle"),
    active: $("filters-active"),
    search: $("filter-search"),
    region: $("filter-region"),
    transport: $("filter-transport"),
    tags: $("filter-tags"),
    price: $("filter-price"),
    priceValue: $("filter-price-value"),
    sort: $("sort"),
    count: $("results-count"),
    catalog: $("catalog"),
    empty: $("catalog-empty"),
    error: $("catalog-error"),
    retry: $("catalog-retry"),
  };

  let site = null;
  let items = []; // напрямки + розрахована ціна

  /* ---------- Ціни ---------- */

  function withPrices() {
    items = site.destinations.map((dest) => {
      const nights = Math.max(1, (dest.days || 4) - 1);
      const preview = ns.previewMinimum(dest.name, CURRENCY, { nights });
      return { dest, amount: preview.amount, priceText: preview.text };
    });
    // Межі повзунка бюджету — від найдешевшої до найдорожчої поїздки
    const amounts = items.map((item) => item.amount).filter(Number.isFinite);
    const max = Math.ceil(Math.max(...amounts) / PRICE_STEP) * PRICE_STEP;
    const min = Math.floor(Math.min(...amounts) / PRICE_STEP) * PRICE_STEP;
    // До першого розрахунку повзунок ще не налаштований — вважаємо, що ліміту немає
    const wasMax = !el.price.dataset.ready || Number(el.price.value) >= Number(el.price.max);
    el.price.max = String(max);
    el.price.min = String(min);
    el.price.dataset.ready = "true";
    if (wasMax || Number(el.price.value) > max) el.price.value = String(max);
  }

  /* ---------- Стан фільтрів ---------- */

  function readFilters() {
    return {
      q: ns.core.normalizeText(el.search.value),
      region: el.region.value,
      transport: el.transport.value,
      tags: Array.from(el.tags.querySelectorAll("input:checked"), (box) => box.value),
      max: Number(el.price.value),
      sort: el.sort.value,
    };
  }

  const isPriceLimited = (f) => f.max < Number(el.price.max);

  function matches(item, f) {
    const { dest } = item;
    if (f.q) {
      const haystack = ns.core.normalizeText([dest.city, dest.country, ...(dest.aliases || [])].join(" "));
      if (!haystack.includes(f.q)) return false;
    }
    if (f.region && dest.region !== f.region) return false;
    if (f.transport && dest.calcPrices.transport[f.transport] === null) return false;
    if (f.tags.length && !f.tags.every((tag) => (dest.tags || []).includes(tag))) return false;
    if (isPriceLimited(f) && !(item.amount <= f.max)) return false;
    return true;
  }

  const SORTERS = {
    popular: (a, b) => Number(b.dest.popular) - Number(a.dest.popular) || a.amount - b.amount,
    "price-asc": (a, b) => a.amount - b.amount,
    "price-desc": (a, b) => b.amount - a.amount,
    name: (a, b) => a.dest.city.localeCompare(b.dest.city, "uk"),
  };

  /* ---------- Відображення ---------- */

  function plural(n) {
    return ns.plural(n, ["напрямок", "напрямки", "напрямків"]);
  }

  function render() {
    if (!site) return;
    const f = readFilters();
    const result = items.filter((item) => matches(item, f)).sort(SORTERS[f.sort] || SORTERS.popular);

    el.catalog.innerHTML = result
      .map((item) => ns.destinationCard(item.dest, { price: item.priceText, tags: site.tags, regions: site.regions, headingLevel: 2 }))
      .join("");
    el.catalog.removeAttribute("aria-busy");
    el.empty.classList.toggle("hidden", result.length > 0);
    el.count.textContent = result.length === items.length ? `Усі ${plural(items.length)}` : `Знайдено ${plural(result.length)} з ${items.length}`;

    el.priceValue.textContent = isPriceLimited(f) ? `до ${ns.formatMoney(f.max, CURRENCY)}` : "будь-який";
    const activeCount = [f.q, f.region, f.transport, isPriceLimited(f)].filter(Boolean).length + f.tags.length;
    el.active.textContent = activeCount ? `(${activeCount})` : "";
    writeUrl(f);
  }

  /* ---------- Адреса сторінки ↔ фільтри ---------- */

  function writeUrl(f) {
    const params = new URLSearchParams();
    if (el.search.value.trim()) params.set("q", el.search.value.trim());
    if (f.region) params.set("region", f.region);
    if (f.transport) params.set("transport", f.transport);
    if (f.tags.length) params.set("tags", f.tags.join(","));
    if (isPriceLimited(f)) params.set("max", String(f.max));
    if (f.sort !== "popular") params.set("sort", f.sort);
    const query = params.toString();
    history.replaceState(null, "", query ? `?${query}` : location.pathname);
  }

  function readUrl() {
    const params = new URLSearchParams(location.search);
    el.search.value = (params.get("q") || "").slice(0, 60);
    const setSelect = (select, value) => {
      if (value && Array.from(select.options).some((option) => option.value === value)) select.value = value;
    };
    setSelect(el.region, params.get("region"));
    setSelect(el.transport, params.get("transport"));
    setSelect(el.sort, params.get("sort"));
    const tags = (params.get("tags") || "").split(",");
    for (const box of el.tags.querySelectorAll("input")) box.checked = tags.includes(box.value);
    const max = Number(params.get("max"));
    if (Number.isFinite(max) && max > 0) el.price.value = String(max);
  }

  /* ---------- Побудова фільтрів з data.json ---------- */

  function buildControls() {
    for (const [value, label] of Object.entries(site.regions || {})) {
      el.region.add(new Option(label, value));
    }
    el.tags.innerHTML = Object.entries(site.tags || {})
      .map(
        ([value, label]) => `
        <label class="inline-flex min-h-[40px] cursor-pointer items-center rounded-full border-2 border-cream-muted px-3 text-sm font-medium transition-colors duration-200 hover:border-brand has-[:checked]:border-brand has-[:checked]:bg-brand has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus">
          <input type="checkbox" name="tags" value="${esc(value)}" class="sr-only" />${esc(label)}
        </label>`,
      )
      .join("");
  }

  /* ---------- Джерела фото (вимога ліцензій CC BY / CC BY-SA) ---------- */

  function renderCredits() {
    const list = $("photo-credits");
    if (!list) return;
    const safeUrl = (url) => (/^https?:\/\//.test(url || "") ? url : null);
    list.innerHTML = site.destinations
      .filter((dest) => dest.image && dest.imageCredit)
      .map((dest) => {
        const c = dest.imageCredit;
        const source = safeUrl(c.source);
        const licenseUrl = safeUrl(c.licenseUrl);
        const license = licenseUrl
          ? `<a href="${esc(licenseUrl)}" class="underline hover:text-brand dark:hover:text-brand-light" target="_blank" rel="noopener license">${esc(c.license)}</a>`
          : esc(c.license);
        const author = source
          ? `<a href="${esc(source)}" class="underline hover:text-brand dark:hover:text-brand-light" target="_blank" rel="noopener">${esc(c.author)}</a>`
          : esc(c.author);
        return `<li><span class="font-semibold">${esc(dest.city)}</span> — фото: ${author}, ${license}</li>`;
      })
      .join("");
  }

  /* ---------- Події ---------- */

  let searchTimer = null;
  el.form.addEventListener("input", (event) => {
    if (event.target === el.search) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(render, 200);
    } else render();
  });
  el.form.addEventListener("submit", (event) => event.preventDefault());
  // reset повертає значення після події — рахуємо в наступному кроці
  el.form.addEventListener("reset", () =>
    setTimeout(() => {
      el.price.value = el.price.max;
      render();
    }, 0),
  );

  // Фільтри на мобільних: розгорнути / згорнути
  el.toggle.addEventListener("click", () => {
    const open = el.toggle.getAttribute("aria-expanded") !== "true";
    el.toggle.setAttribute("aria-expanded", String(open));
    el.form.classList.toggle("hidden", !open);
    const icon = el.toggle.querySelector("[data-filters-icon]");
    icon.classList.toggle("fa-chevron-down", !open);
    icon.classList.toggle("fa-chevron-up", open);
  });

  // Курс НБУ прийшов — перераховуємо ціни у гривнях
  document.addEventListener("travelcalc:rates", () => {
    if (!site) return;
    withPrices();
    render();
  });

  /* ---------- Старт ---------- */

  async function start() {
    el.error.classList.add("hidden");
    el.catalog.setAttribute("aria-busy", "true");
    try {
      site = await ns.loadSiteData();
      if (!el.region.options.length || el.region.options.length === 1) buildControls();
      withPrices();
      renderCredits();
      readUrl();
      render();
      ns.loadRates();
    } catch (error) {
      console.error("Каталог: не вдалося завантажити data/data.json.", error);
      el.catalog.replaceChildren();
      el.catalog.removeAttribute("aria-busy");
      el.count.textContent = "";
      el.error.classList.remove("hidden");
    }
  }

  el.retry.addEventListener("click", start);
  start();

  // Fancybox — галерея напрямків
  root.loadAfterPageLoad(root.CDN.fancybox, () => {
    if (typeof root.Fancybox === "undefined") return;
    root.Fancybox.bind('[data-fancybox="destinations"]', {
      showClass: "f-fadeIn",
      hideClass: "f-fadeOut",
      Carousel: { transition: "fade" },
      wheel: "zoom",
      Images: { zoom: false, Panzoom: { maxScale: 3 } },
      Toolbar: {
        display: { left: ["infobar"], middle: ["zoomIn", "zoomOut", "toggle1to1"], right: ["slideshow", "fullscreen", "close"] },
      },
      l10n: {
        CLOSE: "Закрити",
        NEXT: "Наступне фото",
        PREV: "Попереднє фото",
        MODAL: "Натисніть Esc, щоб закрити",
        ERROR: "Щось пішло не так, спробуйте пізніше",
        IMAGE_ERROR: "Зображення не знайдено",
        GOTO: "Перейти до фото %d",
        TOGGLE_ZOOM: "Збільшити / зменшити",
        ITERATEZOOM: "Збільшити / зменшити",
        ZOOMIN: "Збільшити",
        ZOOMOUT: "Зменшити",
        TOGGLE1TO1: "Реальний розмір",
        TOGGLE_SLIDESHOW: "Слайдшоу",
        TOGGLE_FULLSCREEN: "На весь екран",
        TOGGLEFS: "На весь екран",
      },
    });
  });
})(window);

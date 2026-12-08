/* ==========================================================================
   Крок 2 калькулятора — заявка на бронювання.

   1. Калькулятор (widget.js) після кожного перерахунку надсилає подію
      travelcalc:change зі «знімком» розрахунку (або null, якщо рахувати ще нічого).
   2. Кнопка «Забронювати подорож» відкриває модальне вікно (<dialog>)
      з підсумком поїздки й формою контактів.
   3. Форма перевіряється регулярними виразами (validation-rules.js),
      телефон вводиться в масці +380 (XX) XXX-XX-XX.
   4. Заявка зберігається в localStorage ("tfp-bookings") — бекенду в
      навчального проєкту немає. Людина бачить номер заявки й що буде далі,
      а всі її заявки — у блоці «Мої заявки» (можна скасувати).
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = root.TravelCalc || {};
  const V = root.TFPValidation;
  const STORAGE_KEY = "tfp-bookings";
  const CONTACT_KEY = "tfp-contact"; // ім'я, телефон, email — щоб не вводити вдруге
  const MAX_BOOKINGS = 20;

  const $ = (id) => document.getElementById(id);
  const el = {
    book: $("calc-book"),
    bookHint: $("calc-book-hint"),
    share: $("calc-share"),
    shareStatus: $("calc-share-status"),
    dialog: $("booking-dialog"),
    formView: $("booking-form-view"),
    successView: $("booking-success"),
    form: $("booking-form"),
    summary: $("booking-summary"),
    total: $("booking-total"),
    successTitle: $("booking-success-title"),
    successNumber: $("booking-number"),
    successText: $("booking-success-text"),
    myBookings: $("my-bookings"),
    myBookingsList: $("my-bookings-list"),
    myBookingsCount: $("my-bookings-count"),
  };
  if (!V || Object.values(el).some((node) => !node)) {
    console.error("Бронювання: на сторінці бракує елементів або validation-rules.js.");
    return;
  }

  const fields = {
    name: $("booking-name"),
    phone: $("booking-phone"),
    email: $("booking-email"),
    date: $("booking-date"),
    comment: $("booking-comment"),
    consent: $("booking-consent"),
  };

  const CONTACT_LABELS = { call: "дзвінок", viber: "Viber", telegram: "Telegram" };

  let snapshot = null; // поточний розрахунок
  let lastFocus = null;

  /* ---------- Сховище ---------- */

  function readBookings() {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(list) ? list.filter((item) => item && item.id && item.trip) : [];
    } catch {
      return [];
    }
  }

  function writeBookings(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_BOOKINGS)));
      return true;
    } catch {
      return false; // сховище заблоковане або переповнене
    }
  }

  function readContact() {
    try {
      return JSON.parse(localStorage.getItem(CONTACT_KEY) || "null") || {};
    } catch {
      return {};
    }
  }

  // Номер заявки: TFP-251208-4821 (дата + 4 випадкові цифри)
  function makeId(now = new Date()) {
    const pad = (n) => String(n).padStart(2, "0");
    const random = new Uint16Array(1);
    (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(random) : (random[0] = Math.random() * 65535);
    const digits = String(random[0] % 10000).padStart(4, "0");
    return `TFP-${String(now.getFullYear()).slice(2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${digits}`;
  }

  /* ---------- Опис поїздки ---------- */

  const formatDate = (iso) => {
    const [y, m, d] = String(iso).split("-");
    return d && m && y ? `${d}.${m}.${y}` : iso;
  };

  function tripLines(trip) {
    const lines = [["Напрямок", trip.destination]];
    lines.push(["Мандрівники", ns.plural(trip.people, ["особа", "особи", "осіб"])]);
    if (trip.nights) lines.push(["Тривалість", ns.plural(trip.nights, ["ніч", "ночі", "ночей"])]);
    if (trip.transportName) lines.push(["Дорога", `${trip.transportName}${trip.roundtrip ? ", туди й назад" : ", в один бік"}`]);
    if (trip.stayName) lines.push(["Житло", trip.stayName]);
    if (trip.extrasNames && trip.extrasNames.length) lines.push(["Додатково", trip.extrasNames.join(", ")]);
    return lines;
  }

  function renderSummary(trip) {
    el.summary.replaceChildren(
      ...tripLines(trip).map(([label, value]) => {
        const row = document.createElement("div");
        row.className = "flex justify-between gap-4 py-1.5";
        const dt = document.createElement("dt");
        dt.className = "text-ink-muted";
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.className = "text-right font-medium";
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }),
    );
    el.total.textContent = trip.totalText;
  }

  /* ---------- Стан кнопок під підсумком ---------- */

  function setEnabled(button, enabled) {
    button.setAttribute("aria-disabled", String(!enabled));
  }

  function onCalcChange(next) {
    snapshot = next;
    setEnabled(el.book, Boolean(next));
    setEnabled(el.share, Boolean(next));
    el.shareStatus.textContent = "";
    el.bookHint.textContent = next
      ? `Разом ≈ ${next.totalText}. Залиште заявку — менеджер передзвонить протягом 2 робочих годин і забронює все за вас. Оплата лише після підтвердження.`
      : "Оберіть напрямок і виправте поля з помилками, щоб залишити заявку.";
  }

  /* ---------- Повідомлення під полями ---------- */

  const touched = new Set();

  function setFieldError(field, message) {
    const error = $(`${field.id}-error`);
    if (error) error.textContent = message;
    if (message) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    if (field.type !== "checkbox") field.dataset.state = message ? "" : field.value.trim() ? "success" : "";
  }

  function errorFor(key) {
    const field = fields[key];
    switch (key) {
      case "name":
        return V.validateName(field.value);
      case "phone":
        return V.validatePhone(field.value);
      case "email":
        return V.validateEmail(field.value);
      case "date":
        return V.validateTripDate(field.value);
      case "comment":
        return field.value.trim().length > 500 ? "Коментар задовгий — максимум 500 символів" : "";
      case "consent":
        return field.checked ? "" : "Щоб надіслати заявку, погодьтеся на обробку контактних даних";
      default:
        return "";
    }
  }

  function validateAll() {
    let first = null;
    for (const key of Object.keys(fields)) {
      touched.add(key);
      const message = errorFor(key);
      setFieldError(fields[key], message);
      if (message && !first) first = fields[key];
    }
    return first;
  }

  for (const [key, field] of Object.entries(fields)) {
    const eventName = field.type === "checkbox" || field.type === "date" ? "change" : "input";
    field.addEventListener(eventName, () => {
      if (key === "phone") applyPhoneMask(field);
      if (field.type === "checkbox" || field.type === "date") touched.add(key);
      const message = errorFor(key);
      // «Хвалимо одразу, сваримо пізніше»: помилку під час введення показуємо лише після blur
      if (!message || touched.has(key)) setFieldError(field, message);
      else setFieldError(field, "");
    });
    field.addEventListener("blur", () => {
      if (field.value === "" && !touched.has(key)) return; // просто пройшли Tab-ом
      touched.add(key);
      setFieldError(field, errorFor(key));
    });
  }

  // Маска телефону: форматуємо введення й зберігаємо позицію курсора наприкінці
  function applyPhoneMask(input) {
    const formatted = V.formatPhone(input.value);
    if (formatted !== input.value) {
      input.value = formatted;
      input.setSelectionRange(formatted.length, formatted.length);
    }
  }
  fields.phone.addEventListener("focus", () => {
    if (!fields.phone.value) fields.phone.value = "+380 (";
  });
  fields.phone.addEventListener("blur", () => {
    if (fields.phone.value === "+380 (") fields.phone.value = "";
  });

  /* ---------- Модальне вікно ---------- */

  function openDialog() {
    if (!snapshot) {
      // Розрахунку ще немає — ведемо людину до першого кроку
      const destination = $("calc-destination");
      if (destination) destination.focus();
      el.bookHint.textContent = "Спершу оберіть напрямок — без нього менеджеру нічого бронювати.";
      return;
    }
    lastFocus = document.activeElement;
    renderSummary(snapshot);
    el.formView.classList.remove("hidden");
    el.successView.classList.add("hidden");
    // Дата: не раніше ніж за 3 дні (час на бронювання) і не далі ніж на рік
    fields.date.min = V.isoDateAfter(3);
    fields.date.max = V.isoDateAfter(365);
    // Контакти з попередньої заявки — щоб не вводити їх знову
    const saved = readContact();
    for (const key of ["name", "phone", "email"]) {
      if (!fields[key].value && saved[key]) fields[key].value = saved[key];
    }
    el.dialog.showModal();
    document.body.classList.add("overflow-hidden");
    fields.name.focus();
  }

  function closeDialog() {
    if (el.dialog.open) el.dialog.close();
  }

  el.dialog.addEventListener("close", () => {
    document.body.classList.remove("overflow-hidden");
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  });
  // Клік по затемненому фону закриває вікно
  el.dialog.addEventListener("click", (event) => {
    if (event.target === el.dialog) closeDialog();
  });
  el.dialog.querySelectorAll("[data-dialog-close]").forEach((button) => button.addEventListener("click", closeDialog));

  // «Мої заявки» у вікні успіху: закриваємо вікно й переходимо до списку
  el.dialog.querySelectorAll("[data-goto-bookings]").forEach((button) =>
    button.addEventListener("click", () => {
      lastFocus = el.myBookings.querySelector("h2");
      closeDialog();
      if (ns.scrollToElement) ns.scrollToElement(el.myBookings, "start");
    }),
  );

  el.book.addEventListener("click", openDialog);

  /* ---------- Надсилання заявки ---------- */

  el.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const firstInvalid = validateAll();
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }
    const data = new FormData(el.form);
    const booking = {
      id: makeId(),
      createdAt: new Date().toISOString(),
      status: "new",
      name: fields.name.value.trim(),
      phone: fields.phone.value.trim(),
      email: fields.email.value.trim(),
      date: fields.date.value,
      contact: CONTACT_LABELS[data.get("contact")] ? data.get("contact") : "call",
      comment: fields.comment.value.trim(),
      trip: snapshot,
      query: ns.calculator ? ns.calculator.toQueryString() : "",
    };
    const saved = writeBookings([booking, ...readBookings()]);
    try {
      localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: booking.name, phone: booking.phone, email: booking.email }));
    } catch {
      /* не критично */
    }

    showSuccess(booking, saved);
    el.form.reset();
    touched.clear();
    Object.values(fields).forEach((field) => setFieldError(field, ""));
    renderMyBookings();
  });

  function showSuccess(booking, saved) {
    el.formView.classList.add("hidden");
    el.successView.classList.remove("hidden");
    el.successNumber.textContent = booking.id;
    const channel =
      booking.contact === "call" ? `зателефонує на номер ${booking.phone}` : `напише вам у ${CONTACT_LABELS[booking.contact]} на номер ${booking.phone}`;
    el.successText.textContent =
      `Менеджер ${channel} протягом 2 робочих годин (Пн–Пт 9:00–19:00, Сб 10:00–16:00), ` +
      `уточнить дати виїзду (з ${formatDate(booking.date)}), перевірить наявність місць і забронює квитки та житло. ` +
      `Орієнтовна вартість — ${booking.trip.totalText}; оплата лише після того, як ви все підтвердите.` +
      (saved ? "" : " Увага: браузер не дозволив зберегти заявку на цьому пристрої — запишіть її номер.");
    el.successTitle.focus();
  }

  /* ---------- «Мої заявки» ---------- */

  const STATUS = {
    new: { text: "Очікує дзвінка менеджера", className: "bg-cream-muted text-brand-strong dark:text-brand-light" },
    cancelled: { text: "Скасовано", className: "bg-danger/10 text-danger" },
  };

  function renderMyBookings() {
    const list = readBookings();
    el.myBookings.classList.toggle("hidden", list.length === 0);
    el.myBookingsCount.textContent = String(list.filter((item) => item.status === "new").length);
    el.myBookingsList.replaceChildren(
      ...list.map((item) => {
        const li = document.createElement("li");
        li.className =
          "flex flex-col gap-4 rounded-card bg-white p-5 shadow-card dark:bg-night-800 sm:flex-row sm:items-center sm:justify-between";
        const status = STATUS[item.status] || STATUS.new;
        const created = new Date(item.createdAt);
        const createdText = Number.isNaN(created.getTime())
          ? ""
          : created.toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
        const esc = ns.escapeHtml;
        li.innerHTML = `
          <div class="min-w-0">
            <p class="flex flex-wrap items-center gap-2">
              <span class="font-heading text-lg font-bold">${esc(item.trip.destination)}</span>
              <span class="rounded-full px-3 py-0.5 text-xs font-semibold ${status.className}">${status.text}</span>
            </p>
            <p class="mt-1 text-sm text-ink-muted">
              № ${esc(item.id)} · виїзд з ${esc(formatDate(item.date))} · ${esc(ns.plural(item.trip.people, ["особа", "особи", "осіб"]))}
              ${item.trip.nights ? ` · ${esc(ns.plural(item.trip.nights, ["ніч", "ночі", "ночей"]))}` : ""}
              · <span class="font-semibold text-ink">${esc(item.trip.totalText)}</span>
            </p>
            ${createdText ? `<p class="mt-1 text-xs text-ink-muted">Заявку створено ${esc(createdText)}</p>` : ""}
          </div>
          <div class="flex shrink-0 flex-wrap gap-2">
            ${
              item.query
                ? `<a href="calculator.html?${esc(item.query)}" class="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-brand px-4 font-heading text-sm font-semibold text-brand hover:bg-brand hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus dark:text-brand-light dark:hover:text-white">
                    <i class="fa-solid fa-calculator" aria-hidden="true"></i> Розрахунок<span class="sr-only"> поїздки ${esc(item.trip.destination)}</span></a>`
                : ""
            }
            <button type="button" data-booking-action="${item.status === "new" ? "cancel" : "remove"}" data-booking-id="${esc(item.id)}"
              class="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-cream-muted px-4 font-heading text-sm font-semibold text-ink-muted hover:border-danger hover:text-danger focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus">
              <i class="fa-solid ${item.status === "new" ? "fa-xmark" : "fa-trash-can"}" aria-hidden="true"></i>
              ${item.status === "new" ? "Скасувати" : "Видалити"}<span class="sr-only"> заявку ${esc(item.id)}</span>
            </button>
          </div>`;
        return li;
      }),
    );
  }

  el.myBookingsList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-booking-action]");
    if (!button) return;
    const id = button.dataset.bookingId;
    const action = button.dataset.bookingAction;
    const list = readBookings();
    if (action === "cancel") {
      if (!root.confirm(`Скасувати заявку ${id}? Менеджер не телефонуватиме.`)) return;
      writeBookings(list.map((item) => (item.id === id ? { ...item, status: "cancelled" } : item)));
    } else {
      writeBookings(list.filter((item) => item.id !== id));
    }
    renderMyBookings();
    el.myBookings.querySelector("h2").focus();
  });

  /* ---------- «Поділитися розрахунком» ---------- */

  el.share.addEventListener("click", async () => {
    if (!snapshot || !ns.calculator) return;
    const url = `${location.origin}${location.pathname}?${ns.calculator.toQueryString()}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: `Подорож: ${snapshot.destination}`, text: `Розрахунок поїздки — ${snapshot.totalText}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      el.shareStatus.textContent = "✓ Посилання на розрахунок скопійовано.";
    } catch (error) {
      if (error && error.name === "AbortError") return; // людина закрила меню «Поділитися»
      el.shareStatus.textContent = `Скопіюйте посилання вручну: ${url}`;
    }
  });

  /* ---------- Старт ---------- */

  document.addEventListener("travelcalc:change", (event) => onCalcChange(event.detail));
  if (ns.calculatorReady) {
    ns.calculatorReady.then((calc) => onCalcChange(calc ? calc.getSnapshot() : null));
  }
  renderMyBookings();
})(typeof window !== "undefined" ? window : globalThis);

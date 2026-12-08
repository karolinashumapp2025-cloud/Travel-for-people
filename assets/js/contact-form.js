/* ==========================================================================
   Форма зворотного зв'язку (contacts.html).

   Правила перевірки — спільні регулярні вирази з validation-rules.js
   (ті самі, що у формі бронювання). Телефон вводиться в масці +380 (XX) XXX-XX-XX.

   UX («хвалимо одразу, сваримо пізніше»):
     • після відкриття сторінки помилок немає;
     • input — щойно значення стає правильним, поле зеленіє; помилка під час
       введення з'являється лише після першого blur або спроби надіслати;
     • submit — перевіряє всі поля й ставить фокус на перше з помилкою.
   ========================================================================== */
(function (root) {
  "use strict";

  const V = root.TFPValidation;
  const form = document.getElementById("contact-form");
  const modal = document.getElementById("contact-success");
  if (!V || !form || !modal) return;

  const STORAGE_KEY = "tfp-messages";

  const fields = {
    name: document.getElementById("contact-name"),
    email: document.getElementById("contact-email"),
    phone: document.getElementById("contact-phone"),
    message: document.getElementById("contact-message"),
    agreement: document.getElementById("contact-agreement"),
  };
  const counter = document.querySelector("#contact-message-counter span");

  const VALIDATORS = {
    name: (field) => V.validateName(field.value),
    email: (field) => V.validateEmail(field.value),
    phone: (field) => V.validatePhone(field.value),
    message: (field) => V.validateMessage(field.value),
    agreement: (field) => (field.checked ? "" : "Щоб надіслати форму, погодьтеся з політикою конфіденційності"),
  };

  const dirty = new Set(); // поля, в які вже вводили
  const touched = new Set(); // поля, які вже перевіряли остаточно (blur / submit)

  /* ---------- Стани поля ---------- */

  function setState(field, message) {
    document.getElementById(`${field.id}-error`).textContent = message;
    if (message) {
      field.setAttribute("aria-invalid", "true");
      delete field.dataset.state;
    } else {
      field.removeAttribute("aria-invalid");
      if (field.type !== "checkbox") field.dataset.state = "success";
    }
  }

  function resetState(field) {
    document.getElementById(`${field.id}-error`).textContent = "";
    field.removeAttribute("aria-invalid");
    delete field.dataset.state;
  }

  const check = (key) => {
    const message = VALIDATORS[key](fields[key]);
    setState(fields[key], message);
    return !message;
  };

  /* ---------- Події полів ---------- */

  for (const [key, field] of Object.entries(fields)) {
    if (field.type === "checkbox") {
      field.addEventListener("change", () => {
        touched.add(key);
        check(key);
      });
      continue;
    }

    field.addEventListener("input", () => {
      dirty.add(key);
      if (key === "phone") {
        const formatted = V.formatPhone(field.value);
        if (formatted !== field.value) field.value = formatted;
      }
      if (key === "message") counter.textContent = String(field.value.length);
      const message = VALIDATORS[key](field);
      if (!message) setState(field, "");
      else if (touched.has(key)) setState(field, message);
      else resetState(field);
    });

    field.addEventListener("blur", () => {
      if (!dirty.has(key)) return; // просто пройшли Tab-ом — не сваримо
      touched.add(key);
      check(key);
    });
  }

  // Маска: при фокусі підставляємо код країни, порожню маску прибираємо
  fields.phone.addEventListener("focus", () => {
    if (!fields.phone.value) fields.phone.value = "+380 (";
  });
  fields.phone.addEventListener("blur", () => {
    if (fields.phone.value === "+380 (") fields.phone.value = "";
  });

  /* ---------- Надсилання ---------- */

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    let firstInvalid = null;
    for (const key of Object.keys(fields)) {
      touched.add(key);
      if (!check(key) && !firstInvalid) firstInvalid = fields[key];
    }
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    // Бекенду немає: зберігаємо звернення в localStorage (видно в DevTools → Application)
    const data = Object.fromEntries(new FormData(form));
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      list.unshift({ ...data, createdAt: new Date().toISOString() });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
    } catch {
      /* сховище недоступне — не критично для демонстрації */
    }
    console.info("Звернення з форми контактів:", data);

    form.reset();
    dirty.clear();
    touched.clear();
    Object.values(fields).forEach(resetState);
    counter.textContent = "0";
    openModal();
  });

  /* ---------- Модальне вікно ---------- */

  let focusBefore = null;

  function openModal() {
    focusBefore = document.activeElement;
    modal.showModal();
    document.body.classList.add("overflow-hidden");
    modal.querySelector("[data-dialog-close]").focus();
  }

  modal.querySelectorAll("[data-dialog-close]").forEach((button) => button.addEventListener("click", () => modal.close()));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close(); // клік по затемненому фону
  });
  modal.addEventListener("close", () => {
    document.body.classList.remove("overflow-hidden");
    if (focusBefore && focusBefore.focus) focusBefore.focus();
  });
})(window);

/* ==========================================================================
   Правила перевірки полів форм — спільні для сторінки «Контакти»
   і форми бронювання в калькуляторі. Лише чисті функції (без DOM),
   тому вони покриті тестами: tests/validation.test.mjs.

   Кожна функція validate*() повертає текст помилки або "" (поле коректне).
   ========================================================================== */
(function (root) {
  "use strict";

  // Ім'я: літери (українські й латинські), пробіл, апостроф, дефіс; 2–50 символів
  const NAME_REGEX = /^[A-Za-zА-ЩЬЮЯҐЄІЇа-щьюяґєії'’ʼ -]{2,50}$/;

  // Email: латиниця, цифри та . _ % + - до @; домен із крапкою і зоною з 2+ літер
  const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

  // Телефон у масці: +380 (XX) XXX-XX-XX
  const PHONE_REGEX = /^\+380 \(\d{2}\) \d{3}-\d{2}-\d{2}$/;
  const PHONE_DIGITS = 9; // цифр після +380

  /* ---------- Маска телефону ---------- */

  // Лише 9 «своїх» цифр номера: прибирає +380 / 380 / 0 на початку
  function phoneDigits(value) {
    let digits = String(value ?? "").replace(/\D/g, "");
    if (digits.startsWith("380")) digits = digits.slice(3);
    else if (digits.startsWith("80") && digits.length > PHONE_DIGITS) digits = digits.slice(2);
    // Код оператора не починається з 0: «050…» → «50…»
    digits = digits.replace(/^0+/, "");
    return digits.slice(0, PHONE_DIGITS);
  }

  // Поступово форматує введення: «0501234567» → «+380 (50) 123-45-67»
  function formatPhone(value) {
    const d = phoneDigits(value);
    if (d.length === 0) return "";
    let out = "+380 (" + d.slice(0, 2);
    if (d.length >= 2) out += ")";
    if (d.length > 2) out += " " + d.slice(2, 5);
    if (d.length > 5) out += "-" + d.slice(5, 7);
    if (d.length > 7) out += "-" + d.slice(7, 9);
    return out;
  }

  /* ---------- Перевірки ---------- */

  function validateName(value) {
    const text = String(value ?? "").trim();
    if (text === "") return "Вкажіть, як до вас звертатися";
    if (text.length < 2) return "Ім'я занадто коротке — мінімум 2 літери";
    if (text.length > 50) return "Ім'я задовге — максимум 50 символів";
    if (!NAME_REGEX.test(text)) return "Ім'я може містити лише літери, пробіл, апостроф і дефіс";
    return "";
  }

  function validateEmail(value) {
    const text = String(value ?? "").trim();
    if (text === "") return "Вкажіть email, щоб ми могли надіслати підтвердження";
    if (/\s/.test(text)) return "Email не повинен містити пробілів";
    if (!text.includes("@")) return "В email бракує символу @, наприклад: name@gmail.com";
    if (/\.\./.test(text)) return "В email не може бути двох крапок підряд";
    if (!EMAIL_REGEX.test(text)) return "Перевірте email: латинські літери та домен, наприклад name@gmail.com";
    return "";
  }

  function validatePhone(value) {
    const text = String(value ?? "").trim();
    if (text === "") return "Вкажіть номер телефону, наприклад: +380 (50) 123-45-67";
    if (PHONE_REGEX.test(text)) return "";
    const count = phoneDigits(text).length;
    if (count < PHONE_DIGITS) return `Після +380 має бути ${PHONE_DIGITS} цифр, зараз — ${count}`;
    return "Номер має бути у форматі +380 (50) 123-45-67";
  }

  function validateMessage(value, { min = 10, max = 1000 } = {}) {
    const text = String(value ?? "").trim();
    if (text === "") return "Напишіть, чим ми можемо допомогти";
    if (text.length < min) return `Повідомлення занадто коротке — додайте ще ${min - text.length} симв.`;
    if (text.length > max) return `Повідомлення задовге — максимум ${max} символів`;
    return "";
  }

  // Дата поїздки (yyyy-mm-dd): не раніше ніж через minDays днів і не пізніше ніж через рік
  function validateTripDate(value, today = new Date(), minDays = 3) {
    const text = String(value ?? "").trim();
    if (text === "") return "Оберіть орієнтовну дату виїзду";
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!match) return "Вкажіть дату у форматі дд.мм.рррр";
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (date.getMonth() !== Number(match[2]) - 1) return "Такої дати не існує";
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + minDays);
    const end = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    if (date < start) return `Нам потрібно щонайменше ${minDays} дні, щоб усе забронювати — оберіть пізнішу дату`;
    if (date > end) return "Бронюємо поїздки не більше ніж на рік уперед";
    return "";
  }

  // Дата у форматі yyyy-mm-dd через n днів від today — для атрибутів min/max
  function isoDateAfter(days, today = new Date()) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  root.TFPValidation = Object.freeze({
    NAME_REGEX,
    EMAIL_REGEX,
    PHONE_REGEX,
    phoneDigits,
    formatPhone,
    validateName,
    validateEmail,
    validatePhone,
    validateMessage,
    validateTripDate,
    isoDateAfter,
  });
})(typeof window !== "undefined" ? window : globalThis);

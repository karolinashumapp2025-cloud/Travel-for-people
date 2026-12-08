// Тести правил валідації форм (assets/js/validation-rules.js).
// Запуск: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
const code = readFileSync(new URL("../assets/js/validation-rules.js", import.meta.url), "utf8");
vm.runInContext(code, context, { filename: "validation-rules.js" });
const v = context.TFPValidation;

test("formatPhone: маска +380 (XX) XXX-XX-XX з будь-якого введення", () => {
  assert.equal(v.formatPhone("0501234567"), "+380 (50) 123-45-67");
  assert.equal(v.formatPhone("+380501234567"), "+380 (50) 123-45-67");
  assert.equal(v.formatPhone("380 50 123 45 67"), "+380 (50) 123-45-67");
  assert.equal(v.formatPhone("+38 (050) 123-45-67"), "+380 (50) 123-45-67");
  assert.equal(v.formatPhone("50123"), "+380 (50) 123");
  assert.equal(v.formatPhone("5"), "+380 (5");
  assert.equal(v.formatPhone(""), "");
  assert.equal(v.formatPhone("abc"), "");
  // Зайві цифри відкидаються
  assert.equal(v.formatPhone("05012345678999"), "+380 (50) 123-45-67");
  // Поступове введення в уже відформатоване поле
  assert.equal(v.formatPhone("+380 (50) 1234"), "+380 (50) 123-4");
  assert.equal(v.formatPhone("+380 (0"), "");
});

test("validatePhone: лише повний номер у масці", () => {
  assert.equal(v.validatePhone("+380 (50) 123-45-67"), "");
  assert.match(v.validatePhone(""), /Вкажіть/);
  assert.match(v.validatePhone("+380 (50) 123"), /зараз — 5/);
  assert.match(v.validatePhone("+380501234567"), /формат/);
});

test("validateEmail: регулярний вираз і зрозумілі підказки", () => {
  assert.equal(v.validateEmail("name@gmail.com"), "");
  assert.equal(v.validateEmail("first.last+trip@mail.example.ua"), "");
  assert.match(v.validateEmail(""), /Вкажіть/);
  assert.match(v.validateEmail("name gmail.com"), /пробілів/);
  assert.match(v.validateEmail("namegmail.com"), /@/);
  assert.match(v.validateEmail("name@gmail"), /домен/);
  assert.match(v.validateEmail("name@gmail..com"), /двох крапок/);
  assert.match(v.validateEmail("ім'я@пошта.укр"), /латинські/);
});

test("validateName: літери, апостроф, дефіс", () => {
  assert.equal(v.validateName("Ірина"), "");
  assert.equal(v.validateName("Мар'яна Коваль-Бойко"), "");
  assert.equal(v.validateName("John"), "");
  assert.match(v.validateName("І"), /коротке/);
  assert.match(v.validateName("Ira123"), /лише літери/);
  assert.match(v.validateName("   "), /Вкажіть/);
});

test("validateTripDate: не раніше ніж за 3 дні і не далі ніж на рік", () => {
  const today = new Date(2026, 11, 8); // 8 грудня 2026
  assert.equal(v.isoDateAfter(3, today), "2026-12-11");
  assert.equal(v.validateTripDate("2026-12-11", today), "");
  assert.match(v.validateTripDate("2026-12-10", today), /пізнішу/);
  assert.match(v.validateTripDate("2027-12-09", today), /рік/);
  assert.match(v.validateTripDate("2027-02-30", today), /не існує/);
  assert.match(v.validateTripDate("", today), /Оберіть/);
});

test("validateMessage: межі довжини", () => {
  assert.equal(v.validateMessage("Хочу поїхати до Праги"), "");
  assert.match(v.validateMessage("Привіт"), /ще 4/);
  assert.match(v.validateMessage("а".repeat(1001)), /задовге/);
});

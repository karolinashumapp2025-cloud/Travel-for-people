# Travel-for-people
Project for a academic discipline

## Калькулятор вартості подорожі

- `assets/js/calculator/data.js` — довідник цін (EUR) і запасні курси валют.
- `assets/js/calculator/core.js` — розрахунок і перевірка даних (без DOM).
- `assets/js/calculator/widget.js` — інтерфейс калькулятора (`TravelCalc.createCalculator`).
- `assets/js/quick-start.js` — блок «Почни свою подорож»: передає напрямок і бюджет у калькулятор.

Тести ядра (потрібен лише Node.js 18+, без npm):

```sh
node --test tests/calculator.test.mjs
```

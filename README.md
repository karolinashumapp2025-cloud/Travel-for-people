# Travel for people

Навчальний багатосторінковий сайт турагенції: підбір напрямку, розрахунок вартості подорожі з України під бюджет і заявка на бронювання.

**Сайт:** https://travel-for-people.vercel.app

## Сторінки

| Файл | Що на сторінці |
|---|---|
| `index.html` | Головна: швидкий старт (напрямок + бюджет), популярні напрямки, відгуки (Swiper), заклик до дії |
| `tours.html` | Каталог напрямків: пошук, фільтри (регіон, транспорт, теги, ціна, сортування) з синхронізацією в адресі, галерея (Fancybox) |
| `calculator.html` | Калькулятор вартості + бронювання (модальне вікно, «Мої заявки», посилання для поділу) |
| `about.html` | Про нас: як рахуємо ціни, етапи бронювання, відео, FAQ |
| `contacts.html` | Контакти, карта, форма зворотного зв'язку з валідацією |
| `privacy.html` | Політика конфіденційності |
| `404.html` | Сторінка «не знайдено» |

## Технології

- Семантичний HTML5, Tailwind CSS 3 (`tailwind/site.config.js`), чистий JavaScript без фреймворків.
- Бібліотеки з CDN (із SRI): Swiper, Typed.js, Fancybox. Вантажаться після відображення сторінки (`assets/js/site.js`).
- **Темна тема:** перемикач у шапці, клас `dark` на `<html>`, варіанти `dark:` у Tailwind і CSS-змінні; вибір зберігається в `localStorage` (`tfp-theme`), без вибору сайт бере системну тему.
- **Дані:** `data/data.json` (напрямки, ціни, відгуки, FAQ, регіони, теги) вантажиться через `fetch` + `async/await` (`assets/js/calculator/shared.js`). Курс валют — API НБУ, з запасним курсом.
- **Маршрути:** з України зараз немає пасажирських рейсів, тому «Переліт» = потяг/автобус до аеропорту в Польщі (Краків або Варшава) + рейс звідти. Для Польщі й України переліт недоступний.
- **Форми:** перевірка регулярними виразами (`assets/js/validation-rules.js`), маска телефону `+380 (XX) XXX-XX-XX`. Заявки зберігаються в `localStorage`, справжні листи не надсилаються.
- **SEO й аналітика:** Open Graph, Twitter Cards, canonical, JSON-LD, `sitemap.xml`, Vercel Web Analytics (скрипт додається під час збірки).
- **Зображення:** банери, аватари й фото Праги, Риму, Барселони та Кракова згенеровані ШІ (промпти — у [`docs/ai-prompts.md`](docs/ai-prompts.md)). Фото інших 10 напрямків — з Wikimedia Commons за вільними ліцензіями; автори вказані в `data.json` і на сторінці «Напрямки».

## Структура

```
partials/              шапка й підвал (спільні для всіх сторінок)
data/data.json         напрямки, ціни, відгуки, FAQ
assets/js/
  calculator/          data.js (константи) · core.js (розрахунок, без DOM)
                       shared.js (завантаження data.json, курси, картки)
                       widget.js (інтерфейс) · booking.js (бронювання)
  home.js catalog.js about.js contact-form.js theme.js site.js validation-rules.js
tailwind/              конфіг і вхідний CSS
scripts/               layout.mjs (вставка partials) · build.mjs (збірка в dist/)
tests/                 тести калькулятора й валідації (node --test)
```

## Команди

```sh
npm ci              # залежності (Tailwind CLI)
npm run build:css   # перезібрати css/tailwind.css
npm run layout      # оновити шапку й підвал на всіх сторінках з partials/
npm test            # тести
npm run build       # зібрати сайт у dist/ (те саме робить Vercel)
```

Локальний перегляд: `python -m http.server 5173`, далі відкрити http://127.0.0.1:5173/. Сторінки треба відкривати через сервер, бо `fetch` не працює з `file://`.

## Деплой (CI/CD)

`.github/workflows/deploy.yml` запускається на кожен push у `main`:

1. Перевірка: тести, актуальність шапки/підвалу та Tailwind CSS, коректність `data.json` і `vercel.json`, пробна збірка.
2. Деплой на Vercel через Vercel CLI.
3. Перевірка, що всі сторінки відповідають HTTP 200.

Потрібні секрети репозиторію: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`.

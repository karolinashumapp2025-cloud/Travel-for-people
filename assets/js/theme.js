/* ==========================================================================
   Перемикач світлої / темної теми.

   • Тема — клас .dark на <html>; усі кольори перемикають утиліти Tailwind
     dark:* (darkMode: "class" у tailwind/site.config.js).
   • Вибір користувача зберігається в localStorage під ключем "tfp-theme".
   • Поки користувач нічого не обрав — сайт іде за темою системи
     (prefers-color-scheme) і реагує, якщо її змінити.
   • Щоб сторінка не «блимала» світлою темою, клас .dark ставить маленький
     скрипт у <head> ще до відмальовування (див. THEME_BOOT нижче) — його
     копія вбудована в кожну сторінку.
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "tfp-theme";
  const root = document.documentElement;
  const systemDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function savedTheme() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === "dark" || value === "light" ? value : null;
    } catch {
      return null; // localStorage заблоковано (приватний режим) — просто не запам'ятовуємо
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* немає доступу до сховища — тема діятиме до перезавантаження */
    }
  }

  const currentTheme = () => (root.classList.contains("dark") ? "dark" : "light");

  function applyTheme(theme) {
    const dark = theme === "dark";
    root.classList.toggle("dark", dark);
    // Колір панелі браузера на мобільних
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? "#151a0f" : "#ffffff";
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      button.setAttribute("aria-pressed", String(dark));
      button.setAttribute("aria-label", dark ? "Увімкнути світлу тему" : "Увімкнути темну тему");
    }
    document.dispatchEvent(new CustomEvent("tfp:theme", { detail: { theme } }));
  }

  // Початковий стан кнопок (клас .dark уже поставив скрипт у <head>)
  applyTheme(savedTheme() || (systemDark && systemDark.matches ? "dark" : "light"));

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-theme-toggle]");
    if (!button) return;
    const next = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next);
    saveTheme(next);
  });

  // Тема системи змінилася, а користувач сам нічого не обирав — підлаштовуємось
  if (systemDark && systemDark.addEventListener) {
    systemDark.addEventListener("change", (event) => {
      if (!savedTheme()) applyTheme(event.matches ? "dark" : "light");
    });
  }

  // Плавні переходи кольорів вмикаємо лише після першого кадру,
  // щоб під час завантаження сторінки нічого не «перефарбовувалось»
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("theme-ready")));
})();

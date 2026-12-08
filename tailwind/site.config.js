// Tailwind для всіх сторінок сайту.
// Збірка: npm run build:css  →  css/tailwind.css
//
// Темна тема — darkMode: "class": клас .dark на <html> ставить assets/js/theme.js
// (вибір зберігається в localStorage). Кольори з <alpha-value> беруться
// з CSS-змінних (tailwind/input.css), тож фон, текст і поля перемикаються
// самі, а для поверхонь, рамок і акцентів у розмітці є утиліти dark:*.
const themed = (name) => `rgb(var(--tfp-${name}) / <alpha-value>)`;

module.exports = {
  darkMode: "class",
  content: ["./*.html", "./assets/js/**/*.js", "./partials/*.html"],
  // Класи, які додає лише JS (стан помилки, бюджету, фільтрів)
  safelist: [
    "hidden",
    "font-medium",
    "text-sm",
    "text-xs",
    "text-ink",
    "text-ink-muted",
    "text-brand",
    "text-danger",
    "text-success",
    "bg-danger",
    "bg-success",
    "dark:text-brand-light",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#67753a",
          hover: "#556130",
          strong: "#596530",
          light: "#c5d38f", // акцент на темному фоні (контраст ≥ 8:1 з night-800)
        },
        cream: { DEFAULT: themed("cream"), muted: themed("cream-muted") },
        ink: { DEFAULT: themed("ink"), muted: themed("ink-muted") },
        // Темна палітра — лише для утиліт dark:*
        night: {
          950: "#10130b",
          900: "#151a0f",
          800: "#1d2316",
          700: "#262d1d",
          600: "#323b27",
          500: "#465236",
        },
        rating: "#b98300",
        focus: themed("focus"),
        success: themed("success"),
        danger: themed("danger"),
      },
      fontFamily: {
        heading: ["Poppins", "Segoe UI", "Arial", "sans-serif"],
        sans: ["Inter", "system-ui", "Segoe UI", "Arial", "sans-serif"],
      },
      borderRadius: { card: "18px", panel: "28px" },
      boxShadow: {
        header: "0 2px 12px rgba(0, 0, 0, 0.06)",
        card: "0 10px 30px rgba(40, 48, 28, 0.07)",
        floating: "0 20px 50px rgba(40, 48, 28, 0.18)",
      },
      maxWidth: { container: "1240px" },
    },
  },
};

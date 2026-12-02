// Tailwind для головної сторінки. Тема перенесена без змін із колишнього
// вбудованого tailwind.config (Play CDN) в index.html.
// Збірка: npm run build:css  →  css/tailwind.css
module.exports = {
  content: ["./index.html", "./assets/js/**/*.js"],
  // Класи, які додає лише JS калькулятора (стан помилки / бюджету)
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
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#67753a",
          hover: "#556130",
          strong: "#596530",
        },
        cream: { DEFAULT: "#f5f3e6", muted: "#efeddc" },
        ink: { DEFAULT: "#28301c", muted: "#63675a" },
        rating: "#b98300",
        focus: "#2f5dcc",
        success: "#2e7d32",
        danger: "#b3261e",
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

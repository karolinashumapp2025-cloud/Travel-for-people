// Збирає папку публікації dist/ лише з файлів, потрібних сайту.
// Звітні скриншоти (screenshots/) та службові файли на сайт не потрапляють.
// Вихідні файли не змінюються — тільки копіюються.
//
// Оптимізація: локальні таблиці стилів (<link rel="stylesheet" href="…css">)
// у dist/*.html вбудовуються в <style>. Так браузеру не треба чекати на окремі
// CSS-запити перед першим відмальовуванням (Lighthouse: render-blocking resources).
//
// Аналітика: скрипт Vercel Web Analytics (/_vercel/insights/script.js) існує лише
// на Vercel, тому додається тільки в dist/ — локально сторінки працюють без 404.
import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";

const OUT_DIR = "dist";
const HTML_PAGES = readdirSync(".").filter((file) => file.endsWith(".html"));
const SITE_FILES = [...HTML_PAGES, "css", "assets", "data", "robots.txt", "sitemap.xml"];

const ANALYTICS = `
    <!-- Vercel Web Analytics: знеособлена статистика відвідувань, без cookie -->
    <script>
      window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    </script>
    <script defer src="/_vercel/insights/script.js"></script>
  </head>`;

rmSync(OUT_DIR, { recursive: true, force: true });
for (const file of SITE_FILES) {
  cpSync(file, `${OUT_DIR}/${file}`, { recursive: true });
}

// Прибирає коментарі й зайві пробіли. Рядки в лапках не чіпає.
function minifyCss(css) {
  const parts = css.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/);
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part; // рядок у лапках
      return part
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\s+/g, " ")
        .replace(/\s*([{};,>])\s*/g, "$1")
        .replace(/;}/g, "}");
    })
    .join("")
    .trim();
}

// url(…) у CSS рахуються від файлу CSS — переписуємо їх відносно сторінки
function rebaseUrls(css, cssFile, htmlFile) {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, quote, url) => {
    if (/^(data:|https?:|\/|#)/.test(url)) return match;
    const absolute = path.posix.join(path.posix.dirname(cssFile), url);
    const relative = path.posix.relative(path.posix.dirname(htmlFile), absolute);
    return `url(${relative})`;
  });
}

const LOCAL_STYLESHEET = /<link\s+rel="stylesheet"\s+href="(?!https?:)([^"]+\.css)"\s*\/?>/g;

for (const page of HTML_PAGES) {
  const htmlPath = `${OUT_DIR}/${page}`;
  let inlined = 0;
  const html = readFileSync(htmlPath, "utf8")
    .replace(LOCAL_STYLESHEET, (tag, href) => {
      const cssFile = path.posix.join(path.posix.dirname(page), href);
      const css = rebaseUrls(readFileSync(cssFile, "utf8"), cssFile, page);
      inlined++;
      return `<style>${minifyCss(css)}</style>`;
    })
    .replace(/\n\s*<\/head>/, ANALYTICS);
  writeFileSync(htmlPath, html);
  console.log(`  ${page}: вбудовано таблиць стилів — ${inlined}, додано аналітику`);
}

console.log(`Built ${OUT_DIR}/: ${SITE_FILES.join(", ")}`);

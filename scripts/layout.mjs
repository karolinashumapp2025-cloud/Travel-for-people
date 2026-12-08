// Спільна шапка й футер для всіх сторінок.
//
// Сайт — звичайні HTML-файли без шаблонізатора, тому шапка й футер
// записані в кожну сторінку повністю (їх видно навіть без JS і без збирання).
// Щоб не правити їх у семи файлах вручну, джерело — partials/*.html, а цей
// скрипт копіює їх у сторінки між мітками:
//
//   <!-- @partial header -->  …  <!-- @end header -->
//
// і позначає поточну сторінку в меню (aria-current="page").
//
//   npm run layout           — оновити сторінки
//   npm run layout -- --check — лише перевірити (для CI): чи всі сторінки актуальні
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const PARTIALS = ["header", "footer"];
const check = process.argv.includes("--check");
const pages = readdirSync(".").filter((file) => file.endsWith(".html"));
const partials = Object.fromEntries(PARTIALS.map((name) => [name, readFileSync(`partials/${name}.html`, "utf8").trimEnd()]));

let outdated = 0;
for (const page of pages) {
  const source = readFileSync(page, "utf8");
  // Назва сторінки для меню: <body data-page="tours"> (або ім'я файлу)
  const pageId = (/<body[^>]*data-page="([^"]+)"/.exec(source) || [])[1] || page.replace(/\.html$/, "");
  let html = source;
  for (const name of PARTIALS) {
    const pattern = new RegExp(`(<!-- @partial ${name} -->)[\\s\\S]*?(<!-- @end ${name} -->)`);
    if (!pattern.test(html)) continue;
    const content = partials[name].replace(
      new RegExp(`data-nav="${pageId}"`, "g"),
      `data-nav="${pageId}" aria-current="page"`,
    );
    html = html.replace(pattern, (_, start, end) => `${start}\n${content}\n    ${end}`);
  }
  if (html === source) continue;
  outdated++;
  if (check) console.error(`✗ ${page}: шапка або футер застарілі — виконайте npm run layout`);
  else {
    writeFileSync(page, html);
    console.log(`✓ ${page}`);
  }
}

if (check && outdated) process.exit(1);
if (!outdated) console.log("Усі сторінки актуальні.");

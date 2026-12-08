/* ==========================================================================
   «Про нас»: часті запитання з data/data.json (fetch + async/await).
   Кожне питання — нативний <details>: працює з клавіатури без JS-логіки.
   ========================================================================== */
(function (root) {
  "use strict";

  const ns = root.TravelCalc;
  const list = document.getElementById("faq-list");
  if (!list) return;

  async function renderFaq() {
    try {
      const site = await ns.loadSiteData();
      list.replaceChildren(
        ...(site.faq || []).map((item, index) => {
          const details = document.createElement("details");
          details.className = "group rounded-card bg-white shadow-card dark:bg-night-800";
          if (index === 0) details.open = true;

          const summary = document.createElement("summary");
          summary.className =
            "flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 rounded-card px-5 py-4 font-heading font-semibold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden";
          const question = document.createElement("span");
          question.textContent = item.q;
          const icon = document.createElement("i");
          icon.className = "fa-solid fa-chevron-down shrink-0 text-brand transition-transform duration-200 group-open:rotate-180 dark:text-brand-light";
          icon.setAttribute("aria-hidden", "true");
          summary.append(question, icon);

          const answer = document.createElement("p");
          answer.className = "px-5 pb-5 text-ink-muted";
          answer.textContent = item.a;

          details.append(summary, answer);
          return details;
        }),
      );
    } catch (error) {
      console.error("FAQ: не вдалося завантажити data/data.json.", error);
      const message = document.createElement("p");
      message.className = "text-center text-ink-muted";
      message.textContent = "Не вдалося завантажити запитання. Оновіть сторінку або напишіть нам.";
      list.replaceChildren(message);
    } finally {
      list.removeAttribute("aria-busy");
    }
  }

  renderFaq();
})(window);

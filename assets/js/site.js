/* ==========================================================================
   Спільне для всіх сторінок: мобільне меню, відео-постер, рік у футері,
   відкладене завантаження бібліотек із CDN (window.loadAfterPageLoad).
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Мобільне меню ---------- */
  const menuToggle = document.getElementById("menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");
  if (menuToggle && mobileMenu) {
    const menuIcon = menuToggle.querySelector("[data-menu-icon]");
    const setMenu = (open) => {
      mobileMenu.classList.toggle("hidden", !open);
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "Закрити меню" : "Відкрити меню");
      menuIcon.classList.toggle("fa-bars", !open);
      menuIcon.classList.toggle("fa-xmark", open);
    };
    menuToggle.addEventListener("click", () => setMenu(menuToggle.getAttribute("aria-expanded") !== "true"));
    mobileMenu.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => setMenu(false)));
    // Esc закриває меню й повертає фокус на кнопку
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || menuToggle.getAttribute("aria-expanded") !== "true") return;
      setMenu(false);
      menuToggle.focus();
    });
    // Розширили вікно до десктопа — мобільне меню більше не потрібне
    window.matchMedia("(min-width: 768px)").addEventListener("change", (event) => {
      if (event.matches) setMenu(false);
    });
  }

  /* ---------- Відео: iframe Google Drive створюємо лише після кліку ---------- */
  document.querySelectorAll("[data-video-src]").forEach((poster) => {
    poster.addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = poster.dataset.videoSrc;
      frame.title = poster.dataset.videoTitle;
      frame.allow = "fullscreen";
      frame.allowFullscreen = true;
      frame.className = "embed embed--video";
      poster.replaceWith(frame);
      frame.focus();
    });
  });

  /* ---------- Поточний рік у футері ---------- */
  document.querySelectorAll("[data-year]").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });

  /* ---------- Бібліотеки з CDN ----------
     Swiper, Typed.js, Fancybox не потрібні для першого відмальовування,
     тож завантажуються після події load і FCP і не конкурують з ним за мережу.
     Кожен файл — з integrity (SRI): браузер перевіряє, що CDN віддав саме його. */
  window.loadAfterPageLoad = function loadAfterPageLoad(assets, init) {
    const start = () => {
      const pending = assets.map(
        (asset) =>
          new Promise((resolve) => {
            const isCss = asset.src.endsWith(".css");
            const node = document.createElement(isCss ? "link" : "script");
            if (isCss) {
              node.rel = "stylesheet";
              node.href = asset.src;
            } else {
              node.src = asset.src;
            }
            node.integrity = asset.integrity;
            node.crossOrigin = "anonymous";
            node.referrerPolicy = "no-referrer";
            node.onload = node.onerror = resolve;
            // CSS бібліотек — перед стилями сайту, щоб власні стилі їх перекривали
            const firstStyle = document.head.querySelector('link[rel="stylesheet"], style');
            if (isCss && firstStyle) document.head.insertBefore(node, firstStyle);
            else document.head.append(node);
          }),
      );
      Promise.all(pending).then(init);
    };
    const loaded = new Promise((resolve) => {
      if (document.readyState === "complete") resolve();
      else window.addEventListener("load", resolve, { once: true });
    });
    const painted = new Promise((resolve) => {
      if (!("PerformanceObserver" in window)) return resolve();
      const fallback = setTimeout(resolve, 3000);
      try {
        new PerformanceObserver((list, observer) => {
          if (list.getEntriesByName("first-contentful-paint").length) {
            observer.disconnect();
            clearTimeout(fallback);
            resolve();
          }
        }).observe({ type: "paint", buffered: true });
      } catch {
        resolve();
      }
    });
    Promise.all([loaded, painted]).then(() => setTimeout(start, 0));
  };

  // Адреси й хеші бібліотек — в одному місці для всіх сторінок
  window.CDN = {
    swiper: [
      { src: "https://cdn.jsdelivr.net/npm/swiper@11.1.14/swiper-bundle.min.css", integrity: "sha384-IFb872aCXZQb6BKRUHmGn0YHKnFl4ylZjkgVRRyMTEQ5bjo/H6xFUiLJm6opOO66" },
      { src: "https://cdn.jsdelivr.net/npm/swiper@11.1.14/swiper-bundle.min.js", integrity: "sha384-JiF4eFN9V3I2Fry7TzFM3XKdq0P3abiVxpOeHjGz4cwvas+uNg6pFWVmuD6MKXqG" },
    ],
    typed: [
      { src: "https://cdn.jsdelivr.net/npm/typed.js@2.1.0/dist/typed.umd.js", integrity: "sha384-cMrTlShXEGSdSFA359p+3aVUxK/R+0TAfbRZMcTlAn8yqzxEDj05QsS65nTFMMj4" },
    ],
    fancybox: [
      { src: "https://cdn.jsdelivr.net/npm/@fancyapps/ui@5.0.36/dist/fancybox/fancybox.css", integrity: "sha384-qlUhevqmCF5AxtnfkF0zXJClBzA6GJuX/UrLejCfE61bBGt+zo/My0AJ+ojVmUSb" },
      { src: "https://cdn.jsdelivr.net/npm/@fancyapps/ui@5.0.36/dist/fancybox/fancybox.umd.js", integrity: "sha384-BodKYo5iRmFaqEaP1o8AAu9hCHqLvNhSWEg12QF1IjPnl1SgsrwQMSMKUB4POJ18" },
    ],
  };
})();

# Зображення, згенеровані ШІ, і промпти до них

Банери, ілюстрації, аватари й фото чотирьох популярних напрямків створені генеративною моделлю. Фото решти 10 напрямків — з Wikimedia Commons (див. нижче). Для кожного ШІ-зображення тут записано промпт, за яким його отримано або можна повторно отримати. Ці промпти потрібні для звіту.

> Перш ніж здавати, порівняйте промпти зі своєю історією генерацій. Якщо в генераторі ви писали інакше, вставте свій справжній текст і вкажіть сервіс (Midjourney, DALL·E, Leonardo, Gemini тощо).

## Як готувалися файли

1. Згенерувати зображення за промптом (англійською генератори працюють точніше).
2. Обрізати до потрібного співвідношення сторін.
3. Конвертувати у WebP (якість 75–80) і зменшити до вказаної ширини, щоб сторінки швидко завантажувались.
4. Покласти у вказану папку. Шлях до картинки й опис `imageAlt` для напрямків задаються в `data/data.json`.

Загальний стиль усіх промптів: сонячне природне світло, теплі пастельні тони, оливково-зелений акцент (колір бренду `#5b6b2f`), без тексту й логотипів на зображенні.

## Зображення, які вже є на сайті

| Файл | Де використовується | Промпт |
|---|---|---|
| `assets/images/hero-banner.webp` | Головна, перший екран | *Photorealistic 3D render of a smartphone showing a travel booking app with checkmarks, hotel thumbnails and a budget donut chart, standing on a stone ledge next to an olive-green hard-shell suitcase and a small stack of gold coins; a passenger plane flies above, a map pin floats in the air; Mediterranean coast with mountains and a villa in soft morning haze in the background; bright, airy, pastel palette, lots of empty space on the left for a headline, 16:9* |
| `assets/images/cta-banner.webp` | Головна, банер «Розрахувати подорож» | *Wide panoramic photo of a winding coastal road above a turquoise Mediterranean bay at golden hour, cliffside village with white houses and cypress trees, sailboats on the water; in the foreground on a stone wall: an olive-green suitcase, a straw hat, a vintage camera and a paper map; olive branches framing the top-left corner; warm cinematic light, 21:9* |
| `assets/images/about.webp` | «Про нас» | *Flat lay of vintage travel postcards, a passport, a pencil and a small paper airplane on a cream linen tablecloth, soft daylight from a window, muted olive and beige palette, cozy travel-agency mood, 4:3* |
| `assets/images/destinations/praha.webp` | Каталог, картка «Прага» | *Prague old town and Charles Bridge over the Vltava river on a sunny spring day, red roofs and gothic towers, Prague Castle on the hill, a tourist boat on the river, pink flowers in the foreground corner, vivid but natural colors, 4:3* |
| `assets/images/destinations/rome.webp` | Каталог, картка «Рим» | *The Colosseum in Rome in warm late-afternoon light, umbrella pines and a few tourists on a cobblestone street, clear blue sky, natural travel-photo look, 4:3* |
| `assets/images/destinations/barcelona.webp` | Каталог, картка «Барселона» | *Barcelona skyline with the Sagrada Família seen from a hill at sunset, Mediterranean sea on the horizon, palm trees in the foreground, warm golden tones, 4:3* |
| `assets/images/destinations/krakow.webp` | Каталог, картка «Краків» | *Kraków Main Market Square with St. Mary's Basilica and the Cloth Hall on a clear autumn morning, horse carriage, colorful facades, soft light, 4:3* |
| `assets/images/avatars/iryna.webp` | Відгук Ірини | *Portrait of a smiling young Ukrainian woman with long dark hair and a straw hat, Mediterranean town blurred in the background, natural light, head and shoulders, square 1:1* |
| `assets/images/avatars/maksym.webp` | Відгук Максима | *Portrait of a friendly Ukrainian man in his thirties with a short beard and a denim jacket, old European street blurred behind him, natural daylight, head and shoulders, square 1:1* |
| `assets/images/avatars/olena.webp` | Відгук Олени | *Portrait of a cheerful Ukrainian woman around forty with short light-brown hair, wearing a light scarf, city park blurred in the background, soft natural light, head and shoulders, square 1:1* |
| `assets/images/logo.webp`, `favicon.png` | Логотип і іконка вкладки | *Minimal round travel logo: a small airplane over green hills and a palm, olive-green and cream colors, flat vector style, transparent background, centered, 1:1* |
| `assets/images/og-image.jpg` | Прев'ю посилання в соцмережах (Open Graph) | Кадр з `hero-banner`, обрізаний до 1200×630 |

Аватари — вигадані люди: відгуки на сайті ілюстративні, і в розділі відгуків про це сказано.

## Фото з Wikimedia Commons (не ШІ)

Фото 10 напрямків (Варшава, Будапешт, Відень, Берлін, Париж, Лондон, Лісабон, Стамбул, Львів, Одеса) взято з [Wikimedia Commons](https://commons.wikimedia.org). Усі вони під вільними ліцензіями (CC BY, CC BY-SA, CC0 або public domain). Фото обрізані до 4:3 і стиснуті у WebP 800×600.

Автор, ліцензія й посилання на оригінал для кожного фото записані в `data/data.json` (поле `imageCredit`) і показуються на сторінці «Напрямки» в блоці «Джерела фотографій». Цього вимагають ліцензії CC BY і CC BY-SA. Фото, обрізані з CC BY-SA, поширюються на тих самих умовах.

Щоб замінити будь-яке з них на зображення від ШІ, згенеруйте картинку за промптом нижче, збережіть як `assets/images/destinations/<id>.webp` (800×600) і видаліть поле `imageCredit` цього напрямку в `data.json`.

| id | Промпт для заміни на ШІ-зображення |
|---|---|
| `warsaw` | *Warsaw Old Town Market Square with colorful tenement houses and the Royal Castle at sunrise, cobblestones, a few early pedestrians, soft warm light, 4:3* |
| `budapest` | *Hungarian Parliament Building on the Danube in Budapest at blue hour, lights reflecting in the river, Chain Bridge on the side, 4:3* |
| `vienna` | *Schönbrunn Palace in Vienna with its formal gardens and fountain on a sunny summer day, a few visitors, clear sky, 4:3* |
| `berlin` | *Brandenburg Gate in Berlin on a bright morning, wide square with cyclists and pedestrians, clear blue sky, natural colors, 4:3* |
| `paris` | *Eiffel Tower seen from a Seine embankment in spring, blooming trees, a riverboat, soft pastel morning light, 4:3* |
| `london` | *Tower Bridge in London over the Thames at golden hour, a red double-decker bus on the bridge, light clouds, 4:3* |
| `lisbon` | *Yellow vintage tram climbing a narrow street in Alfama, Lisbon, pastel tiled facades, view of the river in the distance, warm afternoon light, 4:3* |
| `istanbul` | *Hagia Sophia and the Bosphorus in Istanbul at sunset, seagulls, a ferry on the water, warm orange sky, 4:3* |
| `lviv` | *Lviv Rynok Square with the town hall tower and colorful historic houses in winter, light snow, warm café lights, 4:3* |
| `odesa` | *Odesa Opera and Ballet Theatre on a sunny summer day, chestnut trees, people walking, clear sky, 4:3* |

## Як ШІ допомагав з кодом

- Калькулятор вартості (`assets/js/calculator/`): структура «ядро без DOM + інтерфейс», комбінований маршрут «потяг або автобус до Польщі + переліт», порівняння з бюджетом, бронювання. Ідею запропонував ШІ, ми її разом доопрацювали й покрили тестами (`tests/`).
- Тексти сторінок, FAQ і маршрути перевірені вручну: з України зараз немає пасажирських рейсів, тому переліт рахується тільки з аеропортів Польщі.

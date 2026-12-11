# SEASON-02.2 · Сезонные баннеры блога

**Статус** — ожидает художественной приёмки. На staging работает SEASON-02.1 с согласованной зимней обложкой. [Кандидат SEASON-02.2](https://github.com/qbitstudioai-ai/rublevka_site/commit/7869a3686f34c77a71ea32e1a7bd2425ad73f0cb)

| Сезон | Сайт, 1440 px | Сайт, 390 px | Mini App, 1440 px | Mini App, 390 px |
| --- | --- | --- | --- | --- |
| Весна | [Desktop](spring-web-1440.jpg) | [Телефон](spring-web-390.jpg) | [Desktop](spring-mini-1440.jpg) | [Телефон](spring-mini-390.jpg) |
| Лето | [Desktop](summer-web-1440.jpg) | [Телефон](summer-web-390.jpg) | [Desktop](summer-mini-1440.jpg) | [Телефон](summer-mini-390.jpg) |
| Осень | [Desktop](autumn-web-1440.jpg) | [Телефон](autumn-web-390.jpg) | [Desktop](autumn-mini-1440.jpg) | [Телефон](autumn-mini-390.jpg) |
| Зима | [Desktop](winter-web-1440.jpg) | [Телефон](winter-web-390.jpg) | [Desktop](winter-mini-1440.jpg) | [Телефон](winter-mini-390.jpg) |

Четыре режима `manual` и зимний `auto` проверены в локальной производственной сборке. Иллюстрация 1599 × 900 px помещается целиком, плашка заголовка и подзаголовок её не перекрывают. Mini App проверен в браузерной оболочке.

В изолированной CMS проверены публикация ручного изображения и возврат к сезонному после очистки поля и повторной публикации. На обоих маршрутах адрес, размеры и alt-текст Open Graph соответствуют показанному баннеру. На публичном блоге то же изображение указано в структурированных данных. В Mini App сохранён `noindex`.

Прошли `npm run check` и производственная сборка афиши.

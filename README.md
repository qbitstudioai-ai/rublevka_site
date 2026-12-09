# UI‑02.1 · повторная художественная приёмка

Сравниваются два кандидата в ветке `feat/ui-02-storybook-visual-system`. Слева первый прототип `2cd8fe2`, справа [доработанный кандидат `6940a16`](https://github.com/qbitstudioai-ai/rublevka_site/commit/6940a16b17d2c0ed6b81e40ba91a0bb8f7472f8b). Скриншоты сняты с локальных производственных сборок с одинаковыми данными и фотографиями.

| Контрольный материал | Изображения |
| --- | --- |
| Все четыре страницы | [Мобильный коллаж](collage-mobile.webp) · [Настольный коллаж](collage-desktop.webp) |
| Два книжных листа | [Баннер](sheet.webp) · [Широкое описание](sheet-quiet.webp) |
| Три уровня резьбы | [Парадная](frame-a.webp) · [Каталожная](frame-b.webp) · [Облегчённая](frame-c.webp) |
| Проживание | [Баннер](compare-1.webp) · [Карточка](compare-2.webp) |
| Банкетные залы | [Каталог](compare-3.webp) · [Страница большого зала](compare-4.webp) · [Основной снимок целиком](compare-8.webp) · [Миниатюра](compare-5.webp) |
| Контакты | [Баннер](compare-6.webp) · [Описание](compare-7.webp) |

Новые прозрачные ресурсы занимают в сумме 127 288 байт. Баннерный лист занимает 63 574 байта, спокойный лист 35 748, столярные соединения 13 172 и навершие 14 794. Бумага подготовлена встроенным ImageGen. Резьба взята из существующей рамки первого разворота. [Файлы WebP](https://github.com/qbitstudioai-ai/rublevka_site/tree/6940a16b17d2c0ed6b81e40ba91a0bb8f7472f8b/public/art/book/leaves)

Браузерная матрица включает ширины 320, 360, 390, 768, 1024, 1280, 1440 и 1920 px. Масштаб текста 200% проверялся при 320, 390 и 768 px. Известное переполнение общей шапки внесено в UI‑02.3. Для четырёх страниц отдельно собраны медианы трёх холодных локальных загрузок каждого кандидата при 1440 и 390 px. [Размер загрузки, LCP и CLS](performance.csv)

<details>
<summary>Промпт для исходного изображения бумаги</summary>

Production transparent PNG sprite art, orthographic top view, two separate horizontally oriented blank cream antique storybook leaves stacked vertically in this square image with a generous transparent gap. Both fully visible. Upper asset: illuminated Russian fairy-tale book leaf, warm pale honey cream velvety paper, realistic subtly undulating intact deckle contours, clearly visible layered thickness of four thin leaves, a tiny naturally lifted corner, soft contact shadow, detailed edges with hand-finished patina. Lower asset: quieter pale warm ivory page, two layered thin sheets and gently bent corner. Each asset a landscape rectangle, smooth understated unprinted center for HTML text, handmade natural softly fibrous edges. Clear alpha outside both shapes. No ornaments, no lettering, no tears, no burns, no rolled scroll, no heavy stains. Light from upper left.
</details>

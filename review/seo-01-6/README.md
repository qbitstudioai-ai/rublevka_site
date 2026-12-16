# SEO-01.6 · материалы приёмки

Кандидат [`4512df79227f13027daa86473477e6b36529a403`](https://github.com/qbitstudioai-ai/rublevka_site/commit/4512df79227f13027daa86473477e6b36529a403). База [`4e8848c026c79060f8fb92a995dacc65a3c86871`](https://github.com/qbitstudioai-ai/rublevka_site/commit/4e8848c026c79060f8fb92a995dacc65a3c86871). Проверки выполнены на изолированных PostgreSQL и SQLite с опубликованными данными и отдельными синтетическими черновиками. `rublevka-launch.example` обозначает будущий origin в локальной проверке.

## Техническая проверка

- [Матрица 28 согласованных страниц и двух записок](matrix.md) и [сырые HTTP-результаты двух режимов](http-matrix.json).
- [Проверка черновика, публикации и восстановления](publication.json).
- [Проверка словаря Schema.org](vocabulary.json) и [результат официального валидатора](validator-final.json).
- `npm run check` прошёл, 187 тестов. Афиша — 127 пройдено, 11 пропущено в штатной конфигурации.

## Сравнение оформления

Сравнены 93 пар. Полностью совпали 62 пар. Максимум пикселей с разницей более 20 единиц по каналу на кадр — 1. Видимые тексты, ссылки, кнопки и горизонтальное переполнение совпали. [Попиксельный отчёт](visual.json).

| Сезон главной | 1440 px | 390 px | 320 px |
| --- | --- | --- | --- |
| Зима | [До](page-winter-1440-home-base.webp) · [После](page-winter-1440-home-candidate.webp) | [До](page-winter-390-home-base.webp) · [После](page-winter-390-home-candidate.webp) | [До](page-winter-320-home-base.webp) · [После](page-winter-320-home-candidate.webp) |
| Весна | [До](page-spring-1440-home-base.webp) · [После](page-spring-1440-home-candidate.webp) | [До](page-spring-390-home-base.webp) · [После](page-spring-390-home-candidate.webp) | [До](page-spring-320-home-base.webp) · [После](page-spring-320-home-candidate.webp) |
| Лето | [До](page-summer-1440-home-base.webp) · [После](page-summer-1440-home-candidate.webp) | [До](page-summer-390-home-base.webp) · [После](page-summer-390-home-candidate.webp) | [До](page-summer-320-home-base.webp) · [После](page-summer-320-home-candidate.webp) |
| Осень | [До](page-autumn-1440-home-base.webp) · [После](page-autumn-1440-home-candidate.webp) | [До](page-autumn-390-home-base.webp) · [После](page-autumn-390-home-candidate.webp) | [До](page-autumn-320-home-base.webp) · [После](page-autumn-320-home-candidate.webp) |

| Внутренняя страница | 1440 px | 390 px | 320 px |
| --- | --- | --- | --- |
| Объект проживания | [До](page-winter-1440-room-base.webp) · [После](page-winter-1440-room-candidate.webp) | [До](page-winter-390-room-base.webp) · [После](page-winter-390-room-candidate.webp) | [До](page-winter-320-room-base.webp) · [После](page-winter-320-room-candidate.webp) |
| Большой зал | [До](page-winter-1440-large-hall-base.webp) · [После](page-winter-1440-large-hall-candidate.webp) | [До](page-winter-390-large-hall-base.webp) · [После](page-winter-390-large-hall-candidate.webp) | [До](page-winter-320-large-hall-base.webp) · [После](page-winter-320-large-hall-candidate.webp) |
| Афиша | [До](page-winter-1440-meropriyatiya-base.webp) · [После](page-winter-1440-meropriyatiya-candidate.webp) | [До](page-winter-390-meropriyatiya-base.webp) · [После](page-winter-390-meropriyatiya-candidate.webp) | [До](page-winter-320-meropriyatiya-base.webp) · [После](page-winter-320-meropriyatiya-candidate.webp) |

## Макеты карточек ссылок

Макеты используют OG-теги и изображения из HTTP-ответов кандидата. Изображения показаны целиком. В мессенджерах фактический вид карточки зависит от клиента.

- [Главная](preview-1.png)
- [Объект проживания](preview-2.png)
- [Банкетный зал](preview-3.png)
- [Баня](preview-4.png)
- [Демонстрационная записка](preview-5.png)
- [Мероприятие](preview-6.png)

## Повторная внешняя проверка

[Первый прогон](validator-initial.json) нашёл ошибки в трёх из 12 примеров. После исправления все 28 графов прошли локальную проверку доменов и диапазонов по словарю Schema.org. Повторный запуск внешнего валидатора остановила защита от автоматического трафика. Для повторной ручной проверки каждый элемент [обезличенного набора](validator-fixture.json) можно вставить как JSON-LD в режим фрагмента кода. Тестовые адреса действующего staging не передавались. [Schema Markup Validator](https://validator.schema.org/)

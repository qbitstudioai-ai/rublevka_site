# SEASON-02.1 · Зимняя обложка книги

**Статус** — художественно согласовано · развёрнуто на staging 11 декабря 2026 года.

- Код и исходный WebP опубликованы в `feat/season-02-1-winter-cover`, SHA [`da14055e0e9dc5369941af7a2a87064121cb8c2e`](https://github.com/qbitstudioai-ai/rublevka_site/commit/da14055e0e9dc5369941af7a2a87064121cb8c2e).
- На staging работает художественно согласованный SHA `da14055e0e9dc5369941af7a2a87064121cb8c2e`. Предыдущий выпуск SEASON-01 с исходной обложкой — [`74c4c59a0416913b70fe77f0eb3a4c2d6091a104`](https://github.com/qbitstudioai-ai/rublevka_site/commit/74c4c59a0416913b70fe77f0eb3a4c2d6091a104).
- Переданный WebP размером 1140 × 750 px подключён в `public/art/seasons/winter/book-cover.webp` и зарегистрирован для зимы на основном сайте.

## Зимний предпросмотр

| Экран | Обложка | Переплёт в движении | Первый разворот |
| --- | --- | --- | --- |
| Desktop, 1440 × 900 | [Закрыта](winter-desktop-closed.jpg) | [Открывается](winter-desktop-opening.jpg) | [Открыта](winter-desktop-open.jpg) |
| Телефон, эмуляция 390 × 844 | [Закрыта](winter-phone-closed.jpg) | [Открывается](winter-phone-opening.jpg) | [Открыта](winter-phone-open.jpg) |

Заголовок, слоган и кнопка помещаются в границы обложки и расположены последовательно. На ширине 390 px высота кнопки — 44 px. На обеих ширинах проверены поворот переплёта, завершение перехода и видимость разворота. При `prefers-reduced-motion: reduce` книга открывается сразу.

## Возврат к исходной обложке

В локальной производственной сборке вручную выбраны все четыре сезона на обеих ширинах. Зима загружает `/art/seasons/winter/book-cover.webp`, весна, лето и осень — `/art/book/cover-oak.webp`. В обоих случаях файл отвечал HTTP 200.

[Исходная обложка на desktop](original-desktop.jpg) · [Исходная обложка на телефоне](original-phone.jpg)

Для повтора зимнего предпросмотра в PowerShell запустите сайт из рабочей ветки:

```powershell
$env:SITE_SEASON_PREVIEW = "winter"
npm run dev
```

[SEASON-02.2 · Сезонные баннеры блога](blog-banners/README.md)

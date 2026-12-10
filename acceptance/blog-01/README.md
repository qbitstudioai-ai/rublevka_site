# BLOG-01.1 — «Записки Хозяйки»

**Статус** — художественное оформление согласовано.

**Кандидат** — `5f0eaefce8e0b4fc775675544edbb6dba11a439b` в `feat/blog-01`. База — документационный коммит PARTNERS-01 `6a8d8384db20a27e5a21aab028dd5636f8112832` поверх приложения `ac63934de597504ee7559f3e0a4d3fd277b9c706`.

## Скриншоты

| Сценарий | Материал |
| --- | --- |
| Один и тот же книжный лист | [Сравнение карточек](00-compare.png). Слева карточка проживания со staging, справа записка из локальной сборки кандидата. |
| Лента | [Desktop, 1440 px](01-blog-desktop.png) · [Mobile, 390 px](02-blog-mobile.png) · [320 px, текст 200%](13-blog-320-200pct.png) |
| Записки | [Длинный текст, две фотографии](03-article-multiple.png) · [Одна фотография](04-article-single.png) · [Без фотографии](05-article-no-photo.png) · [Записка на мобильном](11-article-mobile.png) |
| Карточки | [Без фотографии](12-card-no-photo.png) · [Пустой блог](06-empty.png) |
| Макеты CMS | [Вход](07-login.png) · [Новая запись](08-editor-new.png) · [Редактирование с настройками и SEO](09-editor-edit.png) · [Предпросмотр длинного заголовка](10-preview-long-title.png) · [Черновик](14-draft.png) · [Состояние публикации](15-published.png) |

## Повторно использованные компоненты и ресурсы

- `GuideHeader`, `GuideFooter`, `GuidePageHeading` и общие стили `guide.css` / `lodging.css`.
- `guide-object`, `guide-editorial`, `guide-divider`, `guide-action` и `lodging-more`. Общий `storybook.css` рисует книжный лист `reading.webp`, расписной лист `banner.webp`, резную рамку `joints.webp` и верхний декор большой фотографии `crest.webp`.
- `MediaFrame`, `PhotoGallery`, существующие фотографии из медиакаталога, дубовый орнамент `lodging-oak-crest.webp`, шрифт Grove Balkara.
- Существующие стили `admin.css` и компоненты CMS `Field` и `Status`.
- Новый ресурс — только фоновая иллюстрация баннера `public/images/rublevka/diary-banner.webp` (ImageGen, WebP 1920 × 640). Сюжет: раскрытая записная книга, перо и чашка чая на дубовом столе, тёплый свет, дубовая роща. Генерация без текста, рамок и накладной графики.

## Локальный просмотр исторического кандидата

Для просмотра BLOG-01.1 из указанного исторического SHA запустите приложение с `BLOG_REVIEW_MODE=demo`, откройте `/blog` и пройдите действующий экран выбора настроек конфиденциальности. Пустая лента доступна по `/blog?state=empty`. Макет редактора открывается из кнопки «Новая запись». Кнопки сохранения и публикации показывают демонстрационные состояния, сбрасываемые при перезагрузке. По умолчанию лента пуста, а адреса демонстрационных записок и редактора отвечают 404. Для BLOG-01.2 зарезервированы авторизация, запись данных, обработка фотографий и публикация.

## Проверки

- `npm run check` завершился успешно. ESLint, TypeScript, 59 тестов, 88 тестов PostgreSQL и production build.
- Chrome через Playwright. 96 проверок в производственной сборке на шести экранах при 320, 360, 390, 768, 1024, 1280, 1440 и 1920 px с корневым масштабом текста 100% и 200%. Горизонтального переполнения не обнаружено. [Результаты по размерам](browser-result.json).
- Проверены переход из карточки, соседние записки, открытие и закрытие галереи клавишей Escape, вход в макет редактора, редактирование, предпросмотр, черновик, состояние публикации и сброс после перезагрузки. Единственный HTTP 404 в браузерном проходе был ожидаемым ответом для `/blog/unknown`.
- Для карточек проживания и записки браузер вернул одинаковые пути к `reading.webp` и `joints.webp`. Скриншоты сняты в Chrome на заданных ширинах. Для полностраничных кадров панель ассистента скрыта средствами Playwright, чтобы фиксированная панель не перекрывала содержимое кадра.
- Отдельный запуск той же сборки без `BLOG_REVIEW_MODE` вернул пустой индекс блога и 404 для макета редактора и адреса демонстрационной записки. Содержимое демонстрации не опубликовано на staging.

## Изменённые файлы кандидата

- `docs/PLAN.md`
- `public/images/rublevka/diary-banner.webp`
- `src/app/(public)/blog/[slug]/page.tsx`
- `src/app/(public)/blog/blog.css`
- `src/app/(public)/blog/layout.tsx`
- `src/app/(public)/blog/page.tsx`
- `src/app/admin/site/blog-preview/page.tsx`
- `src/app/admin/site/blog-preview/preview.css`
- `src/components/blog/blog-page.tsx`
- `src/components/blog/note.tsx`
- `src/components/site-admin/blog-preview.tsx`
- `src/content/blog.test.ts`
- `src/content/blog.ts`

## BLOG-01.2 — функциональная реализация

**Статус** — разработано · ожидает приёмки.

**Кандидат** — `73470c96e3beb1e3ce2121929eacef278ea0f972` в ветке `feat/blog-01`. Основа — согласованный художественный кандидат `5f0eaefce8e0b4fc775675544edbb6dba11a439b`.

### Скриншоты

| Сценарий | Материал |
| --- | --- |
| Лента | [Desktop](functional/05-blog-desktop.png) · [Mobile](functional/06-blog-mobile.png) · [Пустая лента](functional/00-empty.png) |
| Чтение | [Desktop](functional/07-article.png) · [Mobile](functional/09-article-mobile.png) · [320 px с текстом 200% и длинным заголовком](functional/12-blog-320-text-200.png) |
| Автор | [Вход](functional/01-login.png) · [Редактор](functional/02-editor.png) · [Редактор на 390 px](functional/13-editor-mobile.png) · [Предпросмотр](functional/03-preview.png) · [Публикация](functional/04-published.png) |
| Интеграции | [Настройки CMS](functional/10-settings.png) · [Telegram Mini App](functional/11-miniapp.png) · [Открытый ассистент с ответом](functional/08-assistant.png) |

За основу снимков взяты записи, созданные через реальный редактор в изолированной базе. Данные на снимках тестовые.

### Хранение и права

- Документ `blog` в действующей CMS хранит страницу, баннер и SEO. Миграция `0013_blog_notes` добавляет роль и таблицы `cms_blog_notes`, `cms_blog_history`, `cms_blog_media`. Проверка обновления с PARTNERS-01 подтвердила сохранение всех одиннадцати прежних документов и их редакций.
- Каждая записка хранит отдельные черновик, опубликованный снимок и историю. При публикации сохраняются стабильный URL и дата первой публикации. Снятие с публикации и удаление прекращают публичную выдачу записки и связанных с ней фотографий, если их не использует другая опубликованная записка. Редакция восстанавливается как черновик. Параллельные изменения проверяются по номеру редакции.
- Автор ведёт записки и их фотографии, администратор также управляет настройками блога и остальной CMS. Блоговые фотографии используют общий оптимизатор, закрытый подкаталог медиатеки и отдельную проверку доступа. Удаление ссылки из записи сохраняет медиаданные для предыдущих редакций.
- `BLOG_OWNER_LOGIN` и `BLOG_OWNER_PASSWORD` задаются в защищённом окружении. Для смены доступа измените их и выполните `npm run site:blog-owner:sync` на действующей версии с её настройками PostgreSQL. Команда сохраняет идентификатор автора и отзывает прежние сессии. Подробная последовательность смены доступа, выпуска и отката описана в [регламенте](../../docs/DEPLOYMENT.md#настройка-доступа-автора-блога).

### Проверки

- `npm run check` прошёл. ESLint, TypeScript, 59 обычных тестов, 93 теста PostgreSQL, производственная сборка сайта. Производственная сборка афиши также прошла.
- В Chrome проверены 80 сочетаний экрана, ширины и масштаба. Для ленты, записки, входа, редактора и Mini App использованы 320, 360, 390, 768, 1024, 1280, 1440 и 1920 px при корневом масштабе текста 100% и 200%. Горизонтального переполнения не обнаружено. Для ссылки «Все записки» зафиксированы цвет покоя, наведения и клавиатурного фокуса. [Чтение и жизненный цикл](functional/browser-result.json) · [Вход, редактор и Mini App](functional/additional-layout.json).
- Проверены ограничение попыток через действующий механизм CMS, неверный пароль, смена env-данных и отзыв сессий, конфликт логинов, закрытие чужих маршрутов и общих загрузок, отказ при внешнем Origin и некорректном файле, невидимость черновиков и фотографий. В браузере проверены подтверждение удаления, возврат с несохранённым текстом, предпросмотр, восстановление и повторная публикация с прежним URL.
- Производственная сборка проверена с включённым SEO на локальном тестовом origin. Проверены canonical, Open Graph, sitemap, две страницы ленты, отсутствие в sitemap скрытых и неиндексируемых записок, защищённая cookie и выход. При отключённом SEO блог выдавал `noindex`. Публичные страницы главной книги, проживания, партнёров, карты и бронирования ответили 200. [Результат production-проверки](functional/production-result.json).
- Видимый виджет отправил сообщение в тестовый локальный обработчик и получил ответ через действующие API сайта. В Mini App проверены внутренние ссылки и сценарий кнопки «Назад» с тестовой реализацией Telegram SDK. Действующий n8n и установленное приложение Telegram в этой приёмке не использовались.
- `npm audit --omit=dev` не сообщил об уязвимостях. Полный аудит показал те же шесть замечаний в зависимостях разработки, что и у согласованной базы BLOG-01.1.

### Изменённые файлы кандидата

- `M` `.env.example`
- `M` `deploy/staging/permissions.sql`
- `M` `docs/ARCHITECTURE.md`
- `M` `docs/DEPLOYMENT.md`
- `M` `docs/DESIGN_SYSTEM.md`
- `M` `docs/PLAN.md`
- `M` `drizzle.config.ts`
- `A` `drizzle/0013_blog_notes.sql`
- `A` `drizzle/meta/0013_snapshot.json`
- `M` `drizzle/meta/_journal.json`
- `M` `package-lock.json`
- `M` `package.json`
- `A` `scripts/sync-blog-owner.ts`
- `M` `scripts/test-events-db.mjs`
- `M` `src/app/(public)/blog/[slug]/page.tsx`
- `M` `src/app/(public)/blog/blog.css`
- `M` `src/app/(public)/blog/page.tsx`
- `A` `src/app/(public)/miniapp/blog/[slug]/page.tsx`
- `A` `src/app/(public)/miniapp/blog/page.tsx`
- `M` `src/app/admin/site/admin.css`
- `D` `src/app/admin/site/blog-preview/page.tsx`
- `D` `src/app/admin/site/blog-preview/preview.css`
- `A` `src/app/admin/site/blog/[id]/page.tsx`
- `A` `src/app/admin/site/blog/actions.ts`
- `A` `src/app/admin/site/blog/editor.css`
- `A` `src/app/admin/site/blog/layout.tsx`
- `A` `src/app/admin/site/blog/media/[name]/route.ts`
- `A` `src/app/admin/site/blog/media/upload/route.ts`
- `A` `src/app/admin/site/blog/page.tsx`
- `A` `src/app/admin/site/blog/settings/page.tsx`
- `M` `src/app/admin/site/content-actions.ts`
- `M` `src/app/admin/site/login/form.tsx`
- `M` `src/app/admin/site/login/page.tsx`
- `M` `src/app/admin/site/media-file/[name]/route.ts`
- `M` `src/app/admin/site/page.tsx`
- `M` `src/app/admin/site/seo/page.tsx`
- `M` `src/app/admin/site/session-actions.ts`
- `M` `src/app/admin/site/users/page.tsx`
- `A` `src/app/cms-media/blog/[name]/route.ts`
- `M` `src/app/sitemap.ts`
- `M` `src/components/blog/blog-page.tsx`
- `M` `src/components/blog/note.tsx`
- `M` `src/components/guide/gallery.tsx`
- `M` `src/components/guide/guide-page.tsx`
- `M` `src/components/miniapp/catalog.tsx`
- `A` `src/components/site-admin/blog-editor.tsx`
- `D` `src/components/site-admin/blog-preview.tsx`
- `A` `src/components/site-admin/blog-rich-text.tsx`
- `A` `src/components/site-admin/blog-settings.tsx`
- `M` `src/components/site-admin/edit-screen.tsx`
- `M` `src/components/site-admin/editor.tsx`
- `M` `src/components/site-admin/photo-upload.ts`
- `M` `src/components/site-admin/preview.tsx`
- `M` `src/components/site-admin/shell.tsx`
- `M` `src/components/ui/media-frame.tsx`
- `A` `src/content/blog-headings.ts`
- `M` `src/content/blog.test.ts`
- `M` `src/content/blog.ts`
- `M` `src/content/miniapp.ts`
- `M` `src/server/cms/access.test.ts`
- `M` `src/server/cms/access.ts`
- `M` `src/server/cms/auth-schema.ts`
- `M` `src/server/cms/auth.ts`
- `A` `src/server/cms/blog-public.ts`
- `A` `src/server/cms/blog-schema.ts`
- `A` `src/server/cms/blog.test.ts`
- `A` `src/server/cms/blog.ts`
- `M` `src/server/cms/defaults.ts`
- `M` `src/server/cms/image.ts`
- `M` `src/server/cms/model.ts`
- `M` `src/server/cms/staff.ts`
- `M` `src/server/cms/store.ts`

## BLOG-01.3 — выпуск на staging

**Статус** — развёрнуто · ожидает пользовательской приёмки.

**Развёрнутый SHA** — `6aa9f3d95bca4d3509a99940346c8042dfb70286`. Сайт и афиша переключены 10 декабря 2026 года в 20:09:48 МСК. Кандидат добавляет только проверку архива к условно согласованному BLOG-01.2. [Публичный блог](https://rublevka.allqbit.ru/blog) · [Редактор](https://rublevka.allqbit.ru/admin/site/blog/new) · [Журнал выпуска](../../docs/DEPLOYMENT.md#развёртывание-blog-013-на-staging).

### Резервные копии и сохранность данных

- Точка отката — `ac63934de597504ee7559f3e0a4d3fd277b9c706` и снимок `20261210T170151Z-LkmYYQrJ`. Восстановление этого снимка прошло новым скриптом, хотя в нём ещё нет таблиц блога.
- Из изолированного снимка восстановлены опубликованная записка, её черновик, прежняя редакция и три соответствующие фотографии. Скрипт отклонил три варианта с пересчитанными SHA-256 архивов. В каждом варианте отсутствовала одна из фотографий.
- Послерелизный снимок `20261210T223807Z-A4OfePiC` восстановлен в отдельной PostgreSQL. Скрипт подтвердил наличие фотографии удалённой проверочной записи в архиве. Сверка подтвердила сохранность одиннадцати прежних документов CMS с редакциями, настроек ассистента, SQLite афиши и 62 ранее существовавших файлов медиа.
- Изолированная репетиция отката подтвердила `active=false` и нулевое число сессий автора после отключения. Этот шаг выполняют из текущей версии до переключения на предыдущую.

### Проверки на staging

- Прошли `npm run check` с 59 обычными и 93 тестами PostgreSQL, производственные сборки сайта и афиши, а также штатная проверка выпуска. Миграция `0013_blog_notes` применена, автор настроен через защищённое окружение.
- Подтверждены переход из подвала, вход и безопасная cookie автора, серверные отказы для остальных разделов CMS, загрузка фотографии и защита черновиков. Проверены предпросмотр, публикация, редактирование отдельного черновика, снятие с публикации, удаление и восстановление. После проверки запись и фотография недоступны гостям, публичная лента пуста.
- В веб-оболочке Mini App проверен переход от ленты к записке. Ассистент на staging отправил запрос в действующий n8n и показал ответ. Проверены основные существующие маршруты и запрет индексации по `X-Robots-Tag`, `robots.txt` и метаданным блога. [Результат браузерного прогона](staging/runtime.json).

### Скриншоты действующей версии

| Сценарий | Скриншоты |
| --- | --- |
| Публичный блог | [Desktop](staging/01-live-blog-desktop.png) · [Mobile](staging/02-live-blog-mobile.png) |
| Работа автора | [Форма входа](staging/03-live-login.png) · [Редактор](staging/04-live-editor.png) · [Предпросмотр](staging/05-live-preview.png) · [Публикация](staging/06-live-published.png) |
| Опубликованная страница во время проверки | [Чтение](staging/07-live-reading.png) · [Mini App в браузере](staging/08-live-miniapp-web.png) |
| Действующая интеграция | [Ответ виджета через n8n](staging/09-live-assistant.png) |

Приёмка внутри установленного Telegram требует участия владельца. На снимках редактора и записи показан временный материал, удалённый после проверки.

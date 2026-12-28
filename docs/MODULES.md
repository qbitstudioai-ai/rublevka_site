# Карта модулей для разработки

Начинайте с строки, соответствующей задаче. Пути относятся к снимку SEO-02.2; уточняйте их через git ls-files в текущей ветке. Это навигатор, не замена контрактам.

| Задача | Точки входа и область поиска |
| --- | --- |
| Главная, книга | `src/app/(public)/page.tsx`, `src/components/book/`, `src/components/home/`, `src/content/home.ts` |
| Каталоги и карточки | `src/app/(public)/[section]/`, `src/app/(public)/prozhivanie/`, `src/components/guide/`, `src/content/guest-guide.ts` |
| Допуслуги, партнёры | `src/app/(public)/dop-uslugi/`, `src/app/(public)/partnery/`, `src/server/cms/extra-services.ts`, `src/server/cms/partners.ts` |
| CMS, публикация, медиа | `src/app/admin/site/`, `src/components/site-admin/`, `src/server/cms/`, `src/app/cms-media/` |
| Блог | `src/app/(public)/blog/`, `src/components/blog/`, `src/app/admin/site/blog/`, `src/server/cms/blog*.ts` |
| Сезоны | `src/app/admin/site/season/`, `src/components/site-admin/season*`, `src/server/cms/season.ts`, `src/content/season-media.ts`, `docs/SEASON-01.md` |
| Карта | `src/app/(public)/karta/`, `src/app/(tools)/karta/`, `src/components/territory-map/`, `src/content/territory*` |
| Бронирование | `src/app/(public)/bronirovanie/`, `src/components/booking/`, `src/content/stay-request.ts` |
| Афиша и регистрация | `events-original/app/`, `events-original/components/`, `events-original/lib/`, `events-original/tests/`; интеграция: `next.config.ts`, `src/server/events/` |
| ИИ-помощник | `src/app/api/assistant/`, `src/server/assistant/`, `src/app/admin/site/assistant/`; контракт: `docs/ASSISTANT_API.md` |
| Каналы связи на сайте | `src/components/guide/public-assistant.tsx`, `src/app/admin/site/guest-contact/`, `src/server/cms/guest-contact.ts` |
| Telegram Mini App | `src/app/(public)/miniapp/`, `src/app/api/miniapp/`, `src/components/miniapp/`, `src/server/assistant/miniapp*`, `src/server/events/miniapp.ts` |
| SEO | `src/app/robots.ts`, `src/app/sitemap.ts`, метаданные нужного маршрута, `src/server/cms/*metadata*`, `src/server/site-url.ts`, `src/server/events/indexing.ts`; `docs/SEO-AUDIT.md` |
| Конфиденциальность | `src/server/privacy-preference.ts`, `src/app/(public)/privacy-choice/`, `src/content/legal-documents.tsx`, публичные layout и компоненты согласия |
| Навигация и общие стили | `src/content/public-nav.ts`, `src/components/public-navigation-runtime.ts`, `src/app/(public)/layout.tsx`, `src/app/globals.css`, `docs/DESIGN_SYSTEM.md` |
| Инфраструктура | `deploy/`, `scripts/`, `docs/DEPLOYMENT.md`; Telegram-транспорт: `deploy/transport/` |
| Схема БД | `src/server/cms/*schema*`, `src/server/assistant/schema.ts`, `drizzle/`; SQLite афиши: `events-original/db/` |

## Проверки

- Сначала найдите ближайший тест `*.test.ts` или `*.test.tsx` и проверьте его требования к окружению. Для автономного теста основного сайта: `npx tsx --test <путь>`.
- Для афиши используйте её собственный package.json и тесты. Не запускайте тесты на рабочих данных.
- Для финального коммита сохраняется обязательный `npm run check` и визуальная проверка при изменении интерфейса. Проверки афиши и интеграций добавляются по затронутой области.
- При изменении общих контрактов, авторизации, схемы, публичных layout или интеграций проверяйте потребителей в смежных модулях.

## Документация по запросу

Читайте нужный раздел, а не весь документ: PLAN — статус конкретного этапа; ARCHITECTURE — границы и контракты; DEPLOYMENT — выпуск, резервирование, откат; ASSISTANT_API — интерфейсы ассистента; SEO-AUDIT — SEO; SEASON-01 — сезоны. Исторические планы в docs/superpowers не являются обязательным контекстом.

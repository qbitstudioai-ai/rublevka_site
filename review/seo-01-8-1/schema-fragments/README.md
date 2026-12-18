# Фрагменты для ручной проверки Schema.org

Выберите вкладку фрагмента кода в [Schema Markup Validator](https://validator.schema.org/). Откройте нужный HTML-файл в режиме просмотра исходного текста (в GitHub — Raw), скопируйте всё его содержимое и вставьте в валидатор. Проверяйте файлы по одному. Сохраните результат для каждого примера. Фрагменты получены из серверных ответов изолированной production-сборки с origin `https://rublevka34.com`. Внешний запрос на валидацию не выполнялся.

Первые одиннадцать примеров используют опубликованные данные. Двенадцатый содержит синтетическую записку, опубликованную исключительно в изолированной базе для проверки пустого ALT и временных отметок. Записка снята с локальной публикации после теста. Файлы предназначены для копирования разметки, официальные адреса в них служат идентификаторами схемы. Существующая тестовая записка, школьное мероприятие без Event и другие исключённые графы не добавлены.

| Файл | Страница | Типы |
| --- | --- | --- |
| [01-home.html](01-home.html) | Комплекс, сайт и главная | GeoCoordinates, LodgingBusiness, PostalAddress, WebPage, WebSite |
| [02-lodging.html](02-lodging.html) | Каталог проживания | CollectionPage, LodgingBusiness, WebSite |
| [03-accommodation.html](03-accommodation.html) | Размещение | Accommodation, LocationFeatureSpecification, LodgingBusiness, PropertyValue, QuantitativeValue, WebPage, WebSite |
| [04-event-venue.html](04-event-venue.html) | Банкетный зал | EventVenue, LodgingBusiness, WebPage, WebSite |
| [05-place.html](05-place.html) | Баня | LodgingBusiness, Place, WebPage, WebSite |
| [06-contact.html](06-contact.html) | Контакты | ContactPage, GeoCoordinates, LodgingBusiness, PostalAddress, WebSite |
| [07-gallery.html](07-gallery.html) | Галерея | ImageGallery, LodgingBusiness, WebSite |
| [08-map.html](08-map.html) | Карта | LodgingBusiness, Map, WebPage, WebSite |
| [09-blog.html](09-blog.html) | Блог | Blog, CollectionPage, LodgingBusiness, WebSite |
| [10-event-upcoming.html](10-event-upcoming.html) | Новогодний тур | Event, LodgingBusiness, PostalAddress, WebPage, WebSite |
| [11-event-archive.html](11-event-archive.html) | Архив фестиваля | Event, LodgingBusiness, PostalAddress, WebPage, WebSite |
| [12-blog-posting.html](12-blog-posting.html) | Синтетическая опубликованная контрольная записка | BlogPosting, LodgingBusiness, WebPage, WebSite |

Полные JSON-LD всех 28 согласованных страниц находятся в [HTTP-матрице](../official.json), а результат первой публикации, исправления прежней временной отметки и повторной публикации — в [publication.json](../publication.json).

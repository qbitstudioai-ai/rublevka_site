# UI‑02.2 · материалы приёмки

Кандидат в ветке `feat/ui-02-storybook-visual-system`. [Коммит 7c96839](https://github.com/qbitstudioai-ai/rublevka_site/commit/7c968398e5e03d1f6d138f8ccb1db59899fefa1e).

[Настольный коллаж](collage-desktop.webp) · [Мобильный коллаж](collage-mobile.webp)

В коллажах собраны первые экраны 13 основных разделов. На отдельных изображениях слева показано окно 1440 × 900 px, справа — 390 × 844 px.

## Скриншоты по разделам

| Раздел | Отдельные изображения |
| --- | --- |
| Проживание | [Раздел](pages/prozhivanie.webp) · [Двухместный номер в срубе](pages/prozhivanie__room.webp) · [Двухместный дом VIP](pages/prozhivanie__cottage.webp) · [четырехместный дом с двумя спальнями](pages/prozhivanie__bedrooms.webp) · [Семейный дом. Шестиместный](pages/prozhivanie__family.webp) · [Модульный дом](pages/prozhivanie__modular.webp) |
| Беседки | [Раздел](pages/besedki.webp) |
| Банкетные залы | [Раздел](pages/banketnye-zaly.webp) · [Ресторан/большой банкетный зал](pages/banketnye-zaly__large-hall.webp) · [Малый банкетный зал](pages/banketnye-zaly__small-hall.webp) |
| Баня | [Раздел](pages/banya.webp) · [Дровяная парная и купель](pages/banya__steam-room.webp) · [Банный дом и закрытая территория](pages/banya__house-and-yard.webp) |
| Услуги | [Раздел](pages/uslugi.webp) |
| Афиша | [Раздел](pages/meropriyatiya.webp) · [Музыкальное лото](pages/meropriyatiya__event__muzykalnoe-loto.webp) · [Фестиваль банного искусства](pages/meropriyatiya__event__festival-bannogo-iskusstva.webp) · [Липовая свадьба в стиле 90-х](pages/meropriyatiya__event__lipovaya-svadba-v-stile-90-kh.webp) · [Предновогодние праздники для школьников](pages/meropriyatiya__event__prednovogodnie-prazdniki-dlya-shkolnikov.webp) · [Новогодняя ночь](pages/meropriyatiya__event__novogodnyaya-noch.webp) · [Тестовая инструкция по оплате](pages/payment.webp) · [Плакаты](pages/poster-list.webp) |
| Карта комплекса | [Раздел](pages/karta.webp) · [Карточка объекта](pages/map-card.webp) |
| Галерея | [Раздел](pages/galereya.webp) · [Фотографии](pages/gallery-grid.webp) |
| Контакты | [Раздел](pages/kontakty.webp) |
| Бронирование | [Раздел](pages/bronirovanie.webp) |
| Правила посещения и проживания | [Раздел](pages/pravila.webp) |
| Политика конфиденциальности | [Раздел](pages/privacy-policy.webp) |
| Согласие на обработку персональных данных | [Раздел](pages/soglashenie-ob-obrabotke-personalnyh-dannyh.webp) |

[Главная интерактивная книга](pages/book.webp)

[Выбор настроек конфиденциальности](pages/privacy-choice.webp) · [Бронирование · проверка дат](pages/booking-summary.webp) · [Карта · карточка объекта с фото](pages/map-object-with-photo.webp) · [Галерея · полноразмерный просмотр](pages/viewer--galereya.webp)

## Проверки

Браузерные данные собраны в Microsoft Edge через Playwright на локальных производственных сборках. [Матрица размеров и масштаба текста](viewports.csv) показывает HTTP-статус, горизонтальное переполнение документа и основного блока в пикселях при 100% и 200%. Два последних столбца относятся к проверке баннеров с длинным текстом. Пустая ячейка означает, что измерение к странице неприменимо.

В [таблице производительности](performance.csv) для каждого маршрута и ширины приведена медиана трёх загрузок в новых браузерных контекстах. База сравнения — локальная сборка развёрнутого UI‑01.1, кандидат — UI‑02.2. Обе версии работают с одинаковыми контрольными данными. Объём включает переданные с собственного origin ресурсы и HTML; LCP указан в миллисекундах, CLS безразмерен. Значения отражают локальные загрузки.

Для UI‑02.3 зарегистрированы горизонтальная прокрутка общей шапки при увеличении текста и частичное перекрытие мобильного содержимого плавающим ассистентом.

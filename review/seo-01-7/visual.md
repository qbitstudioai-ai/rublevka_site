# Сравнение оформления

Файлы WebP сохранены без потерь из скриншотов Chromium. В столбце «Разница» — доля пикселей, у которых хотя бы один цветовой канал отличается больше чем на 20 единиц из 255. Карта разницы усиливает отклонение в 5 раз. Разрешение, масштаб браузера и фон согласованы в каждой паре.

Сравнены закрытая обложка, начало открытия, все пять разворотов, оглавление и перелистывание. Для карты сняты обзор, приближение с панорамированием и открытая карточка. Для галереи сняты сетка и два снимка в просмотре.

Крупные отличия в кадрах перелистывания появляются, когда исходная сборка ещё показывает рамку без иллюстрации, а кандидат уже отрисовал заранее декодированное фото. После завершения перелистывания фото и геометрия совпадают в пределах растровой разницы. Мобильная обложка, подложка и миниатюры отличаются деталями ресемплинга и сжатия. Для зимней фотографии галереи на 390 px совпадают SHA-256 исходника, размеры, координаты, crop и результат контрольной отрисовки Canvas. Скриншот страницы отражает также различия растеризации Chromium. При увеличении карты и при открытии галереи кандидат использует исходные файлы. [Проверка исходника зимней фотографии](gallery-hero-proof.json)

| Сезон и ширина | Кадр | Исходная | Кандидат | Разница |
| --- | --- | --- | --- | ---: |
| winter-1440 | Обложка | [До](frames/winter-1440-base-cover.webp) | [После](frames/winter-1440-candidate-cover.webp) | [0,00 %](frames/winter-1440-diff-cover.webp) |
| winter-1440 | Открытие | [До](frames/winter-1440-base-opening.webp) | [После](frames/winter-1440-candidate-opening.webp) | 0,00 % |
| winter-1440 | Первый разворот | [До](frames/winter-1440-base-spread.webp) | [После](frames/winter-1440-candidate-spread.webp) | 0,00 % |
| winter-1440 | Оглавление | [До](frames/winter-1440-base-contents.webp) | [После](frames/winter-1440-candidate-contents.webp) | 0,00 % |
| winter-1440 | Перелистывание | [До](frames/winter-1440-base-turn.webp) | [После](frames/winter-1440-candidate-turn.webp) | 0,00 % |
| winter-1440 | Второй разворот | [До](frames/winter-1440-base-second.webp) | [После](frames/winter-1440-candidate-second.webp) | 0,00 % |
| winter-1440 | Третий разворот | [До](frames/winter-1440-base-third.webp) | [После](frames/winter-1440-candidate-third.webp) | 0,00 % |
| winter-1440 | Четвёртый разворот | [До](frames/winter-1440-base-fourth.webp) | [После](frames/winter-1440-candidate-fourth.webp) | 0,00 % |
| winter-1440 | Пятый разворот | [До](frames/winter-1440-base-fifth.webp) | [После](frames/winter-1440-candidate-fifth.webp) | 0,00 % |
| winter-1440 | Карта | [До](frames/winter-1440-base-map.webp) | [После](frames/winter-1440-candidate-map.webp) | 0,00 % |
| winter-1440 | Приближение | [До](frames/winter-1440-base-zoom.webp) | [После](frames/winter-1440-candidate-zoom.webp) | 0,00 % |
| winter-1440 | Карточка | [До](frames/winter-1440-base-card.webp) | [После](frames/winter-1440-candidate-card.webp) | [0,01 %](frames/winter-1440-diff-card.webp) |
| winter-1440 | Галерея | [До](frames/winter-1440-base-gallery.webp) | [После](frames/winter-1440-candidate-gallery.webp) | 0,00 % |
| winter-1440 | Просмотр | [До](frames/winter-1440-base-viewer.webp) | [После](frames/winter-1440-candidate-viewer.webp) | 0,00 % |
| winter-1440 | Следующее фото | [До](frames/winter-1440-base-viewer-next.webp) | [После](frames/winter-1440-candidate-viewer-next.webp) | 0,00 % |
| winter-390 | Обложка | [До](frames/winter-390-base-cover.webp) | [После](frames/winter-390-candidate-cover.webp) | [4,22 %](frames/winter-390-diff-cover.webp) |
| winter-390 | Открытие | [До](frames/winter-390-base-opening.webp) | [После](frames/winter-390-candidate-opening.webp) | [0,04 %](frames/winter-390-diff-opening.webp) |
| winter-390 | Первый разворот | [До](frames/winter-390-base-spread.webp) | [После](frames/winter-390-candidate-spread.webp) | [0,17 %](frames/winter-390-diff-spread.webp) |
| winter-390 | Оглавление | [До](frames/winter-390-base-contents.webp) | [После](frames/winter-390-candidate-contents.webp) | [0,00 %](frames/winter-390-diff-contents.webp) |
| winter-390 | Перелистывание | [До](frames/winter-390-base-turn.webp) | [После](frames/winter-390-candidate-turn.webp) | [0,04 %](frames/winter-390-diff-turn.webp) |
| winter-390 | Второй разворот | [До](frames/winter-390-base-second.webp) | [После](frames/winter-390-candidate-second.webp) | [0,17 %](frames/winter-390-diff-second.webp) |
| winter-390 | Третий разворот | [До](frames/winter-390-base-third.webp) | [После](frames/winter-390-candidate-third.webp) | [0,06 %](frames/winter-390-diff-third.webp) |
| winter-390 | Четвёртый разворот | [До](frames/winter-390-base-fourth.webp) | [После](frames/winter-390-candidate-fourth.webp) | [0,17 %](frames/winter-390-diff-fourth.webp) |
| winter-390 | Пятый разворот | [До](frames/winter-390-base-fifth.webp) | [После](frames/winter-390-candidate-fifth.webp) | 0,00 % |
| winter-390 | Карта | [До](frames/winter-390-base-map.webp) | [После](frames/winter-390-candidate-map.webp) | [0,73 %](frames/winter-390-diff-map.webp) |
| winter-390 | Приближение | [До](frames/winter-390-base-zoom.webp) | [После](frames/winter-390-candidate-zoom.webp) | [0,06 %](frames/winter-390-diff-zoom.webp) |
| winter-390 | Карточка | [До](frames/winter-390-base-card.webp) | [После](frames/winter-390-candidate-card.webp) | 0,00 % |
| winter-390 | Галерея | [До](frames/winter-390-base-gallery.webp) | [После](frames/winter-390-candidate-gallery.webp) | [5,91 %](frames/winter-390-diff-gallery.webp) |
| winter-390 | Просмотр | [До](frames/winter-390-base-viewer.webp) | [После](frames/winter-390-candidate-viewer.webp) | 0,00 % |
| winter-390 | Следующее фото | [До](frames/winter-390-base-viewer-next.webp) | [После](frames/winter-390-candidate-viewer-next.webp) | 0,00 % |
| winter-320 | Обложка | [До](frames/winter-320-base-cover.webp) | [После](frames/winter-320-candidate-cover.webp) | [3,86 %](frames/winter-320-diff-cover.webp) |
| winter-320 | Открытие | [До](frames/winter-320-base-opening.webp) | [После](frames/winter-320-candidate-opening.webp) | [0,02 %](frames/winter-320-diff-opening.webp) |
| winter-320 | Первый разворот | [До](frames/winter-320-base-spread.webp) | [После](frames/winter-320-candidate-spread.webp) | [0,04 %](frames/winter-320-diff-spread.webp) |
| winter-320 | Оглавление | [До](frames/winter-320-base-contents.webp) | [После](frames/winter-320-candidate-contents.webp) | 0,00 % |
| winter-320 | Перелистывание | [До](frames/winter-320-base-turn.webp) | [После](frames/winter-320-candidate-turn.webp) | [0,00 %](frames/winter-320-diff-turn.webp) |
| winter-320 | Второй разворот | [До](frames/winter-320-base-second.webp) | [После](frames/winter-320-candidate-second.webp) | [0,04 %](frames/winter-320-diff-second.webp) |
| winter-320 | Третий разворот | [До](frames/winter-320-base-third.webp) | [После](frames/winter-320-candidate-third.webp) | [0,03 %](frames/winter-320-diff-third.webp) |
| winter-320 | Четвёртый разворот | [До](frames/winter-320-base-fourth.webp) | [После](frames/winter-320-candidate-fourth.webp) | [0,04 %](frames/winter-320-diff-fourth.webp) |
| winter-320 | Пятый разворот | [До](frames/winter-320-base-fifth.webp) | [После](frames/winter-320-candidate-fifth.webp) | 0,00 % |
| winter-320 | Карта | [До](frames/winter-320-base-map.webp) | [После](frames/winter-320-candidate-map.webp) | [0,53 %](frames/winter-320-diff-map.webp) |
| winter-320 | Приближение | [До](frames/winter-320-base-zoom.webp) | [После](frames/winter-320-candidate-zoom.webp) | [0,07 %](frames/winter-320-diff-zoom.webp) |
| winter-320 | Карточка | [До](frames/winter-320-base-card.webp) | [После](frames/winter-320-candidate-card.webp) | 0,00 % |
| winter-320 | Галерея | [До](frames/winter-320-base-gallery.webp) | [После](frames/winter-320-candidate-gallery.webp) | 0,00 % |
| winter-320 | Просмотр | [До](frames/winter-320-base-viewer.webp) | [После](frames/winter-320-candidate-viewer.webp) | 0,00 % |
| winter-320 | Следующее фото | [До](frames/winter-320-base-viewer-next.webp) | [После](frames/winter-320-candidate-viewer-next.webp) | 0,00 % |
| spring-1440 | Обложка | [До](frames/spring-1440-base-cover.webp) | [После](frames/spring-1440-candidate-cover.webp) | [0,02 %](frames/spring-1440-diff-cover.webp) |
| spring-1440 | Открытие | [До](frames/spring-1440-base-opening.webp) | [После](frames/spring-1440-candidate-opening.webp) | 0,00 % |
| spring-1440 | Первый разворот | [До](frames/spring-1440-base-spread.webp) | [После](frames/spring-1440-candidate-spread.webp) | [0,00 %](frames/spring-1440-diff-spread.webp) |
| spring-1440 | Оглавление | [До](frames/spring-1440-base-contents.webp) | [После](frames/spring-1440-candidate-contents.webp) | 0,00 % |
| spring-1440 | Перелистывание | [До](frames/spring-1440-base-turn.webp) | [После](frames/spring-1440-candidate-turn.webp) | [0,00 %](frames/spring-1440-diff-turn.webp) |
| spring-1440 | Второй разворот | [До](frames/spring-1440-base-second.webp) | [После](frames/spring-1440-candidate-second.webp) | [0,00 %](frames/spring-1440-diff-second.webp) |
| spring-1440 | Третий разворот | [До](frames/spring-1440-base-third.webp) | [После](frames/spring-1440-candidate-third.webp) | [0,00 %](frames/spring-1440-diff-third.webp) |
| spring-1440 | Четвёртый разворот | [До](frames/spring-1440-base-fourth.webp) | [После](frames/spring-1440-candidate-fourth.webp) | [0,00 %](frames/spring-1440-diff-fourth.webp) |
| spring-1440 | Пятый разворот | [До](frames/spring-1440-base-fifth.webp) | [После](frames/spring-1440-candidate-fifth.webp) | [0,00 %](frames/spring-1440-diff-fifth.webp) |
| spring-1440 | Карта | [До](frames/spring-1440-base-map.webp) | [После](frames/spring-1440-candidate-map.webp) | 0,00 % |
| spring-1440 | Приближение | [До](frames/spring-1440-base-zoom.webp) | [После](frames/spring-1440-candidate-zoom.webp) | 0,00 % |
| spring-1440 | Карточка | [До](frames/spring-1440-base-card.webp) | [После](frames/spring-1440-candidate-card.webp) | 0,00 % |
| spring-1440 | Галерея | [До](frames/spring-1440-base-gallery.webp) | [После](frames/spring-1440-candidate-gallery.webp) | 0,00 % |
| spring-1440 | Просмотр | [До](frames/spring-1440-base-viewer.webp) | [После](frames/spring-1440-candidate-viewer.webp) | 0,00 % |
| spring-1440 | Следующее фото | [До](frames/spring-1440-base-viewer-next.webp) | [После](frames/spring-1440-candidate-viewer-next.webp) | 0,00 % |
| spring-390 | Обложка | [До](frames/spring-390-base-cover.webp) | [После](frames/spring-390-candidate-cover.webp) | [4,62 %](frames/spring-390-diff-cover.webp) |
| spring-390 | Открытие | [До](frames/spring-390-base-opening.webp) | [После](frames/spring-390-candidate-opening.webp) | [0,04 %](frames/spring-390-diff-opening.webp) |
| spring-390 | Первый разворот | [До](frames/spring-390-base-spread.webp) | [После](frames/spring-390-candidate-spread.webp) | [0,17 %](frames/spring-390-diff-spread.webp) |
| spring-390 | Оглавление | [До](frames/spring-390-base-contents.webp) | [После](frames/spring-390-candidate-contents.webp) | [0,00 %](frames/spring-390-diff-contents.webp) |
| spring-390 | Перелистывание | [До](frames/spring-390-base-turn.webp) | [После](frames/spring-390-candidate-turn.webp) | [0,04 %](frames/spring-390-diff-turn.webp) |
| spring-390 | Второй разворот | [До](frames/spring-390-base-second.webp) | [После](frames/spring-390-candidate-second.webp) | [0,17 %](frames/spring-390-diff-second.webp) |
| spring-390 | Третий разворот | [До](frames/spring-390-base-third.webp) | [После](frames/spring-390-candidate-third.webp) | [0,06 %](frames/spring-390-diff-third.webp) |
| spring-390 | Четвёртый разворот | [До](frames/spring-390-base-fourth.webp) | [После](frames/spring-390-candidate-fourth.webp) | [0,17 %](frames/spring-390-diff-fourth.webp) |
| spring-390 | Пятый разворот | [До](frames/spring-390-base-fifth.webp) | [После](frames/spring-390-candidate-fifth.webp) | 0,00 % |
| spring-390 | Карта | [До](frames/spring-390-base-map.webp) | [После](frames/spring-390-candidate-map.webp) | [1,46 %](frames/spring-390-diff-map.webp) |
| spring-390 | Приближение | [До](frames/spring-390-base-zoom.webp) | [После](frames/spring-390-candidate-zoom.webp) | [0,11 %](frames/spring-390-diff-zoom.webp) |
| spring-390 | Карточка | [До](frames/spring-390-base-card.webp) | [После](frames/spring-390-candidate-card.webp) | 0,00 % |
| spring-390 | Галерея | [До](frames/spring-390-base-gallery.webp) | [После](frames/spring-390-candidate-gallery.webp) | [0,06 %](frames/spring-390-diff-gallery.webp) |
| spring-390 | Просмотр | [До](frames/spring-390-base-viewer.webp) | [После](frames/spring-390-candidate-viewer.webp) | 0,00 % |
| spring-390 | Следующее фото | [До](frames/spring-390-base-viewer-next.webp) | [После](frames/spring-390-candidate-viewer-next.webp) | 0,00 % |
| spring-320 | Обложка | [До](frames/spring-320-base-cover.webp) | [После](frames/spring-320-candidate-cover.webp) | [4,15 %](frames/spring-320-diff-cover.webp) |
| spring-320 | Открытие | [До](frames/spring-320-base-opening.webp) | [После](frames/spring-320-candidate-opening.webp) | [0,02 %](frames/spring-320-diff-opening.webp) |
| spring-320 | Первый разворот | [До](frames/spring-320-base-spread.webp) | [После](frames/spring-320-candidate-spread.webp) | [0,06 %](frames/spring-320-diff-spread.webp) |
| spring-320 | Оглавление | [До](frames/spring-320-base-contents.webp) | [После](frames/spring-320-candidate-contents.webp) | 0,00 % |
| spring-320 | Перелистывание | [До](frames/spring-320-base-turn.webp) | [После](frames/spring-320-candidate-turn.webp) | [0,01 %](frames/spring-320-diff-turn.webp) |
| spring-320 | Второй разворот | [До](frames/spring-320-base-second.webp) | [После](frames/spring-320-candidate-second.webp) | [0,06 %](frames/spring-320-diff-second.webp) |
| spring-320 | Третий разворот | [До](frames/spring-320-base-third.webp) | [После](frames/spring-320-candidate-third.webp) | [0,04 %](frames/spring-320-diff-third.webp) |
| spring-320 | Четвёртый разворот | [До](frames/spring-320-base-fourth.webp) | [После](frames/spring-320-candidate-fourth.webp) | [0,06 %](frames/spring-320-diff-fourth.webp) |
| spring-320 | Пятый разворот | [До](frames/spring-320-base-fifth.webp) | [После](frames/spring-320-candidate-fifth.webp) | 0,00 % |
| spring-320 | Карта | [До](frames/spring-320-base-map.webp) | [После](frames/spring-320-candidate-map.webp) | [0,70 %](frames/spring-320-diff-map.webp) |
| spring-320 | Приближение | [До](frames/spring-320-base-zoom.webp) | [После](frames/spring-320-candidate-zoom.webp) | [0,13 %](frames/spring-320-diff-zoom.webp) |
| spring-320 | Карточка | [До](frames/spring-320-base-card.webp) | [После](frames/spring-320-candidate-card.webp) | 0,00 % |
| spring-320 | Галерея | [До](frames/spring-320-base-gallery.webp) | [После](frames/spring-320-candidate-gallery.webp) | [0,50 %](frames/spring-320-diff-gallery.webp) |
| spring-320 | Просмотр | [До](frames/spring-320-base-viewer.webp) | [После](frames/spring-320-candidate-viewer.webp) | [0,08 %](frames/spring-320-diff-viewer.webp) |
| spring-320 | Следующее фото | [До](frames/spring-320-base-viewer-next.webp) | [После](frames/spring-320-candidate-viewer-next.webp) | 0,00 % |
| summer-1440 | Обложка | [До](frames/summer-1440-base-cover.webp) | [После](frames/summer-1440-candidate-cover.webp) | [0,09 %](frames/summer-1440-diff-cover.webp) |
| summer-1440 | Открытие | [До](frames/summer-1440-base-opening.webp) | [После](frames/summer-1440-candidate-opening.webp) | 0,00 % |
| summer-1440 | Первый разворот | [До](frames/summer-1440-base-spread.webp) | [После](frames/summer-1440-candidate-spread.webp) | [0,00 %](frames/summer-1440-diff-spread.webp) |
| summer-1440 | Оглавление | [До](frames/summer-1440-base-contents.webp) | [После](frames/summer-1440-candidate-contents.webp) | 0,00 % |
| summer-1440 | Перелистывание | [До](frames/summer-1440-base-turn.webp) | [После](frames/summer-1440-candidate-turn.webp) | 0,00 % |
| summer-1440 | Второй разворот | [До](frames/summer-1440-base-second.webp) | [После](frames/summer-1440-candidate-second.webp) | 0,00 % |
| summer-1440 | Третий разворот | [До](frames/summer-1440-base-third.webp) | [После](frames/summer-1440-candidate-third.webp) | 0,00 % |
| summer-1440 | Четвёртый разворот | [До](frames/summer-1440-base-fourth.webp) | [После](frames/summer-1440-candidate-fourth.webp) | 0,00 % |
| summer-1440 | Пятый разворот | [До](frames/summer-1440-base-fifth.webp) | [После](frames/summer-1440-candidate-fifth.webp) | 0,00 % |
| summer-1440 | Карта | [До](frames/summer-1440-base-map.webp) | [После](frames/summer-1440-candidate-map.webp) | 0,00 % |
| summer-1440 | Приближение | [До](frames/summer-1440-base-zoom.webp) | [После](frames/summer-1440-candidate-zoom.webp) | 0,00 % |
| summer-1440 | Карточка | [До](frames/summer-1440-base-card.webp) | [После](frames/summer-1440-candidate-card.webp) | 0,00 % |
| summer-1440 | Галерея | [До](frames/summer-1440-base-gallery.webp) | [После](frames/summer-1440-candidate-gallery.webp) | [0,01 %](frames/summer-1440-diff-gallery.webp) |
| summer-1440 | Просмотр | [До](frames/summer-1440-base-viewer.webp) | [После](frames/summer-1440-candidate-viewer.webp) | 0,00 % |
| summer-1440 | Следующее фото | [До](frames/summer-1440-base-viewer-next.webp) | [После](frames/summer-1440-candidate-viewer-next.webp) | 0,00 % |
| summer-390 | Обложка | [До](frames/summer-390-base-cover.webp) | [После](frames/summer-390-candidate-cover.webp) | [4,00 %](frames/summer-390-diff-cover.webp) |
| summer-390 | Открытие | [До](frames/summer-390-base-opening.webp) | [После](frames/summer-390-candidate-opening.webp) | [0,04 %](frames/summer-390-diff-opening.webp) |
| summer-390 | Первый разворот | [До](frames/summer-390-base-spread.webp) | [После](frames/summer-390-candidate-spread.webp) | [0,03 %](frames/summer-390-diff-spread.webp) |
| summer-390 | Оглавление | [До](frames/summer-390-base-contents.webp) | [После](frames/summer-390-candidate-contents.webp) | 0,00 % |
| summer-390 | Перелистывание | [До](frames/summer-390-base-turn.webp) | [После](frames/summer-390-candidate-turn.webp) | [0,00 %](frames/summer-390-diff-turn.webp) |
| summer-390 | Второй разворот | [До](frames/summer-390-base-second.webp) | [После](frames/summer-390-candidate-second.webp) | [0,03 %](frames/summer-390-diff-second.webp) |
| summer-390 | Третий разворот | [До](frames/summer-390-base-third.webp) | [После](frames/summer-390-candidate-third.webp) | [0,03 %](frames/summer-390-diff-third.webp) |
| summer-390 | Четвёртый разворот | [До](frames/summer-390-base-fourth.webp) | [После](frames/summer-390-candidate-fourth.webp) | [0,03 %](frames/summer-390-diff-fourth.webp) |
| summer-390 | Пятый разворот | [До](frames/summer-390-base-fifth.webp) | [После](frames/summer-390-candidate-fifth.webp) | 0,00 % |
| summer-390 | Карта | [До](frames/summer-390-base-map.webp) | [После](frames/summer-390-candidate-map.webp) | [1,06 %](frames/summer-390-diff-map.webp) |
| summer-390 | Приближение | [До](frames/summer-390-base-zoom.webp) | [После](frames/summer-390-candidate-zoom.webp) | [0,07 %](frames/summer-390-diff-zoom.webp) |
| summer-390 | Карточка | [До](frames/summer-390-base-card.webp) | [После](frames/summer-390-candidate-card.webp) | 0,00 % |
| summer-390 | Галерея | [До](frames/summer-390-base-gallery.webp) | [После](frames/summer-390-candidate-gallery.webp) | [0,06 %](frames/summer-390-diff-gallery.webp) |
| summer-390 | Просмотр | [До](frames/summer-390-base-viewer.webp) | [После](frames/summer-390-candidate-viewer.webp) | 0,00 % |
| summer-390 | Следующее фото | [До](frames/summer-390-base-viewer-next.webp) | [После](frames/summer-390-candidate-viewer-next.webp) | 0,00 % |
| summer-320 | Обложка | [До](frames/summer-320-base-cover.webp) | [После](frames/summer-320-candidate-cover.webp) | [3,85 %](frames/summer-320-diff-cover.webp) |
| summer-320 | Открытие | [До](frames/summer-320-base-opening.webp) | [После](frames/summer-320-candidate-opening.webp) | [0,02 %](frames/summer-320-diff-opening.webp) |
| summer-320 | Первый разворот | [До](frames/summer-320-base-spread.webp) | [После](frames/summer-320-candidate-spread.webp) | [0,18 %](frames/summer-320-diff-spread.webp) |
| summer-320 | Оглавление | [До](frames/summer-320-base-contents.webp) | [После](frames/summer-320-candidate-contents.webp) | 0,00 % |
| summer-320 | Перелистывание | [До](frames/summer-320-base-turn.webp) | [После](frames/summer-320-candidate-turn.webp) | [0,03 %](frames/summer-320-diff-turn.webp) |
| summer-320 | Второй разворот | [До](frames/summer-320-base-second.webp) | [После](frames/summer-320-candidate-second.webp) | [0,18 %](frames/summer-320-diff-second.webp) |
| summer-320 | Третий разворот | [До](frames/summer-320-base-third.webp) | [После](frames/summer-320-candidate-third.webp) | [0,04 %](frames/summer-320-diff-third.webp) |
| summer-320 | Четвёртый разворот | [До](frames/summer-320-base-fourth.webp) | [После](frames/summer-320-candidate-fourth.webp) | [0,01 %](frames/summer-320-diff-fourth.webp) |
| summer-320 | Пятый разворот | [До](frames/summer-320-base-fifth.webp) | [После](frames/summer-320-candidate-fifth.webp) | 0,00 % |
| summer-320 | Карта | [До](frames/summer-320-base-map.webp) | [После](frames/summer-320-candidate-map.webp) | [0,42 %](frames/summer-320-diff-map.webp) |
| summer-320 | Приближение | [До](frames/summer-320-base-zoom.webp) | [После](frames/summer-320-candidate-zoom.webp) | [0,08 %](frames/summer-320-diff-zoom.webp) |
| summer-320 | Карточка | [До](frames/summer-320-base-card.webp) | [После](frames/summer-320-candidate-card.webp) | 0,00 % |
| summer-320 | Галерея | [До](frames/summer-320-base-gallery.webp) | [После](frames/summer-320-candidate-gallery.webp) | 0,00 % |
| summer-320 | Просмотр | [До](frames/summer-320-base-viewer.webp) | [После](frames/summer-320-candidate-viewer.webp) | 0,00 % |
| summer-320 | Следующее фото | [До](frames/summer-320-base-viewer-next.webp) | [После](frames/summer-320-candidate-viewer-next.webp) | 0,00 % |
| autumn-1440 | Обложка | [До](frames/autumn-1440-base-cover.webp) | [После](frames/autumn-1440-candidate-cover.webp) | 0,00 % |
| autumn-1440 | Открытие | [До](frames/autumn-1440-base-opening.webp) | [После](frames/autumn-1440-candidate-opening.webp) | 0,00 % |
| autumn-1440 | Первый разворот | [До](frames/autumn-1440-base-spread.webp) | [После](frames/autumn-1440-candidate-spread.webp) | 0,00 % |
| autumn-1440 | Оглавление | [До](frames/autumn-1440-base-contents.webp) | [После](frames/autumn-1440-candidate-contents.webp) | 0,00 % |
| autumn-1440 | Перелистывание | [До](frames/autumn-1440-base-turn.webp) | [После](frames/autumn-1440-candidate-turn.webp) | 0,00 % |
| autumn-1440 | Второй разворот | [До](frames/autumn-1440-base-second.webp) | [После](frames/autumn-1440-candidate-second.webp) | 0,00 % |
| autumn-1440 | Третий разворот | [До](frames/autumn-1440-base-third.webp) | [После](frames/autumn-1440-candidate-third.webp) | 0,00 % |
| autumn-1440 | Четвёртый разворот | [До](frames/autumn-1440-base-fourth.webp) | [После](frames/autumn-1440-candidate-fourth.webp) | 0,00 % |
| autumn-1440 | Пятый разворот | [До](frames/autumn-1440-base-fifth.webp) | [После](frames/autumn-1440-candidate-fifth.webp) | 0,00 % |
| autumn-1440 | Карта | [До](frames/autumn-1440-base-map.webp) | [После](frames/autumn-1440-candidate-map.webp) | 0,00 % |
| autumn-1440 | Приближение | [До](frames/autumn-1440-base-zoom.webp) | [После](frames/autumn-1440-candidate-zoom.webp) | 0,00 % |
| autumn-1440 | Карточка | [До](frames/autumn-1440-base-card.webp) | [После](frames/autumn-1440-candidate-card.webp) | 0,00 % |
| autumn-1440 | Галерея | [До](frames/autumn-1440-base-gallery.webp) | [После](frames/autumn-1440-candidate-gallery.webp) | 0,00 % |
| autumn-1440 | Просмотр | [До](frames/autumn-1440-base-viewer.webp) | [После](frames/autumn-1440-candidate-viewer.webp) | 0,00 % |
| autumn-1440 | Следующее фото | [До](frames/autumn-1440-base-viewer-next.webp) | [После](frames/autumn-1440-candidate-viewer-next.webp) | 0,00 % |
| autumn-390 | Обложка | [До](frames/autumn-390-base-cover.webp) | [После](frames/autumn-390-candidate-cover.webp) | [3,96 %](frames/autumn-390-diff-cover.webp) |
| autumn-390 | Открытие | [До](frames/autumn-390-base-opening.webp) | [После](frames/autumn-390-candidate-opening.webp) | [0,04 %](frames/autumn-390-diff-opening.webp) |
| autumn-390 | Первый разворот | [До](frames/autumn-390-base-spread.webp) | [После](frames/autumn-390-candidate-spread.webp) | [0,03 %](frames/autumn-390-diff-spread.webp) |
| autumn-390 | Оглавление | [До](frames/autumn-390-base-contents.webp) | [После](frames/autumn-390-candidate-contents.webp) | 0,00 % |
| autumn-390 | Перелистывание | [До](frames/autumn-390-base-turn.webp) | [После](frames/autumn-390-candidate-turn.webp) | [0,00 %](frames/autumn-390-diff-turn.webp) |
| autumn-390 | Второй разворот | [До](frames/autumn-390-base-second.webp) | [После](frames/autumn-390-candidate-second.webp) | [0,03 %](frames/autumn-390-diff-second.webp) |
| autumn-390 | Третий разворот | [До](frames/autumn-390-base-third.webp) | [После](frames/autumn-390-candidate-third.webp) | [0,03 %](frames/autumn-390-diff-third.webp) |
| autumn-390 | Четвёртый разворот | [До](frames/autumn-390-base-fourth.webp) | [После](frames/autumn-390-candidate-fourth.webp) | [0,03 %](frames/autumn-390-diff-fourth.webp) |
| autumn-390 | Пятый разворот | [До](frames/autumn-390-base-fifth.webp) | [После](frames/autumn-390-candidate-fifth.webp) | 0,00 % |
| autumn-390 | Карта | [До](frames/autumn-390-base-map.webp) | [После](frames/autumn-390-candidate-map.webp) | [1,07 %](frames/autumn-390-diff-map.webp) |
| autumn-390 | Приближение | [До](frames/autumn-390-base-zoom.webp) | [После](frames/autumn-390-candidate-zoom.webp) | [0,04 %](frames/autumn-390-diff-zoom.webp) |
| autumn-390 | Карточка | [До](frames/autumn-390-base-card.webp) | [После](frames/autumn-390-candidate-card.webp) | 0,00 % |
| autumn-390 | Галерея | [До](frames/autumn-390-base-gallery.webp) | [После](frames/autumn-390-candidate-gallery.webp) | [0,06 %](frames/autumn-390-diff-gallery.webp) |
| autumn-390 | Просмотр | [До](frames/autumn-390-base-viewer.webp) | [После](frames/autumn-390-candidate-viewer.webp) | 0,00 % |
| autumn-390 | Следующее фото | [До](frames/autumn-390-base-viewer-next.webp) | [После](frames/autumn-390-candidate-viewer-next.webp) | 0,00 % |
| autumn-320 | Обложка | [До](frames/autumn-320-base-cover.webp) | [После](frames/autumn-320-candidate-cover.webp) | [3,70 %](frames/autumn-320-diff-cover.webp) |
| autumn-320 | Открытие | [До](frames/autumn-320-base-opening.webp) | [После](frames/autumn-320-candidate-opening.webp) | [0,02 %](frames/autumn-320-diff-opening.webp) |
| autumn-320 | Первый разворот | [До](frames/autumn-320-base-spread.webp) | [После](frames/autumn-320-candidate-spread.webp) | [0,06 %](frames/autumn-320-diff-spread.webp) |
| autumn-320 | Оглавление | [До](frames/autumn-320-base-contents.webp) | [После](frames/autumn-320-candidate-contents.webp) | 0,00 % |
| autumn-320 | Перелистывание | [До](frames/autumn-320-base-turn.webp) | [После](frames/autumn-320-candidate-turn.webp) | [0,01 %](frames/autumn-320-diff-turn.webp) |
| autumn-320 | Второй разворот | [До](frames/autumn-320-base-second.webp) | [После](frames/autumn-320-candidate-second.webp) | [0,06 %](frames/autumn-320-diff-second.webp) |
| autumn-320 | Третий разворот | [До](frames/autumn-320-base-third.webp) | [После](frames/autumn-320-candidate-third.webp) | [0,04 %](frames/autumn-320-diff-third.webp) |
| autumn-320 | Четвёртый разворот | [До](frames/autumn-320-base-fourth.webp) | [После](frames/autumn-320-candidate-fourth.webp) | [0,06 %](frames/autumn-320-diff-fourth.webp) |
| autumn-320 | Пятый разворот | [До](frames/autumn-320-base-fifth.webp) | [После](frames/autumn-320-candidate-fifth.webp) | 0,00 % |
| autumn-320 | Карта | [До](frames/autumn-320-base-map.webp) | [После](frames/autumn-320-candidate-map.webp) | [0,61 %](frames/autumn-320-diff-map.webp) |
| autumn-320 | Приближение | [До](frames/autumn-320-base-zoom.webp) | [После](frames/autumn-320-candidate-zoom.webp) | [0,05 %](frames/autumn-320-diff-zoom.webp) |
| autumn-320 | Карточка | [До](frames/autumn-320-base-card.webp) | [После](frames/autumn-320-candidate-card.webp) | 0,00 % |
| autumn-320 | Галерея | [До](frames/autumn-320-base-gallery.webp) | [После](frames/autumn-320-candidate-gallery.webp) | [6,56 %](frames/autumn-320-diff-gallery.webp) |
| autumn-320 | Просмотр | [До](frames/autumn-320-base-viewer.webp) | [После](frames/autumn-320-candidate-viewer.webp) | 0,00 % |
| autumn-320 | Следующее фото | [До](frames/autumn-320-base-viewer-next.webp) | [После](frames/autumn-320-candidate-viewer-next.webp) | 0,00 % |

## Афиша и медленная сеть

| Ширина | Вертикальная афиша | Полноразмерная афиша |
| --- | --- | --- |
| 1440 px | [До](frames/winter-1440-base-poster.webp) · [После](frames/winter-1440-candidate-poster.webp) | [До](frames/winter-1440-base-poster-full.webp) · [После](frames/winter-1440-candidate-poster-full.webp) |
| 390 px | [До](frames/winter-390-base-poster.webp) · [После](frames/winter-390-candidate-poster.webp) | [До](frames/winter-390-base-poster-full.webp) · [После](frames/winter-390-candidate-poster-full.webp) |
| 320 px | [До](frames/winter-320-base-poster.webp) · [После](frames/winter-320-candidate-poster.webp) | [До](frames/winter-320-base-poster-full.webp) · [После](frames/winter-320-candidate-poster-full.webp) |

Кадры через 300 мс после первого действия при задержке фактуры на 1,5 с. [Исходная сборка](frames/winter-390-base-slow-open.webp) · [Кандидат](frames/winter-390-candidate-slow-open.webp)

[Карточка события в Mini App с заглушкой Telegram WebApp](frames/winter-390-candidate-miniapp.webp)


Перелистывание через 330 мс после команды при задержанном запросе второй иллюстрации. [Исходная сборка](frames/winter-1440-base-slow-turn.webp) · [Кандидат](frames/winter-1440-candidate-slow-turn.webp).

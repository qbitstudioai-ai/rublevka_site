# API ассистента «Рублевки»

> Навигация для разработчика: это нормативный контракт API, а не журнал работ. Для локальной правки используйте [карту модулей](MODULES.md), затем найдите нужный маршрут или заголовок через `rg -n` и прочитайте соответствующий раздел вместе с авторизацией и применимыми правилами безопасности. При изменении общих контрактов проверьте всех потребителей, включая n8n и транспорт. Не загружайте весь документ по умолчанию.

Базовый путь основного сайта — `/api/assistant/v1`. Все ответы API имеют JSON и `Cache-Control: private, no-store`. Примеры контрактов ниже используют условные идентификаторы. Данные о бронировании и цены проживания появятся после подключения провайдера.

## Авторизация

| Контур | Авторизация |
| --- | --- |
| Знания и бронирование | `Authorization: Bearer <ASSISTANT_KNOWLEDGE_KEY>` |
| Сайт → webhook n8n | `Authorization: Bearer <ASSISTANT_N8N_WEBHOOK_KEY>` |
| Callback ИИ и итог консультации | HMAC с `ASSISTANT_N8N_CALLBACK_KEY` |
| Служебное состояние, операторские команды, результат консультации и callback сотрудника | HMAC с `ASSISTANT_OPERATOR_KEY` |
| Основной сайт → SQLite-адаптер афиши | Отдельный bearer `ASSISTANT_EVENTS_KEY` |
| Браузер | Same-origin, заголовок `X-Assistant-Client: browser`, cookie сессии для сообщений |
| Приём личных сообщений Telegram | HMAC с `ASSISTANT_TELEGRAM_CLIENT_KEY`. Для n8n транспорт подписывает запрос за клиента |
| Внутренняя доставка в Telegram | HMAC с `ASSISTANT_TELEGRAM_DELIVERY_KEY` |

Для HMAC передайте `X-Assistant-Timestamp` (Unix-время в секундах) и `X-Assistant-Signature` (64 строчные hex-цифры HMAC-SHA256 от строки `timestamp + "." + rawBody`, UTF‑8). Подписывайте ровно отправляемый JSON. Окно времени составляет ±300 секунд. При повторе за пределами окна подпишите заново с тем же ID. Идентификаторы сообщений и команд — UUID, уникальные в пределах диалога. Один ключ используйте только по его назначению.

## Знания и бронирование

Все маршруты этой группы возвращают `{ "source": string, "retrievedAt": ISODateTime, "data": ... }`.

| Метод и маршрут | Вход | Схема data |
| --- | --- | --- |
| GET `/complex` | — | `{name,description,address,location,contacts:{phone,email,url},visitingTerms,stayRules,checkIn,checkOut,url,assistantKnowledge}`. Пустые поля равны `null`. Для старых версий «Контактов» описание берётся из опубликованной книги. |
| GET `/faq` | — | `{items:[{question,answer}],status:"published"|"unpublished"}`. При пустой справке `items:[]`. |
| GET `/accommodations` | `q`, `category`, минимальная вместимость `capacity`, минимальное число спален `bedrooms`, `limit`, `offset` | Страница с `{id,title,category,capacity,standardCapacity,maximumCapacity,extraBeds,extraBedPriceRub,unitCount,photos,url}`. |
| GET `/accommodations/:id` | ID опубликованной категории | Краткая карточка плюс `description,adults,children,bedrooms,beds,amenities,restrictions,providerCategoryId,mapObjectId,features,enquiryUrl,assistantKnowledge`. |
| GET `/services` | `q`, `section` из `banya,besedki,banketnye-zaly,uslugi,dop-uslugi`, `limit`, `offset` | Страница с `{id,section,title,photo,url}`. |
| GET `/services/:id` | ID из каталога `/services` | Краткая карточка плюс `description,details,assistantKnowledge`. Для отдельной дополнительной услуги также доступны `categoryTitle,priceRub,priceNote`, а `details` содержит цену и комментарий в читаемом виде. Состояние бронирования услуг не проверяется. |
| GET `/events` | `q,from,to,limit,offset` | Страница с краткими объектами мероприятий. |
| GET `/events/:id` | Числовой ID SQLite или slug | `{item: EventDetail}`. |
| POST `/availability` | `BookingRequest` | `{status,enquiryUrl}`, в будущем также `offers`. |
| POST `/booking-link` | `BookingRequest` | `{status,enquiryUrl}`, в будущем также `url`. |

Страница имеет форму `{items: T[], total: integer, limit: integer, offset: integer}`. По умолчанию `limit=20`, максимальный размер — 50, смещение — от 0 до 10000. `q` — регистронезависимый поиск по названию, для афиши также по краткому и полному описанию. Даты `from` и `to` включительны. Мероприятие попадает в выдачу при пересечении дат, включая многодневные события. Архив, черновики и закончившиеся события исключены из списка. Подробности опубликованного прошедшего события доступны с `active:false`. Если точное время окончания не задано, событие считается актуальным до конца последнего дня.

Категории проживания используют ID `room`, `cottage`, `bedrooms`, `family` и `modular`. Для AI‑02 v0.6.6 поле ответа `capacity` всегда равно `standardCapacity`, в том числе когда оба равны `null`. Фильтр запроса `capacity` сравнивает число гостей с `maximumCapacity` или, если она не указана, со `standardCapacity`. Категории без обеих величин доступны в общем списке и по ID после публикации. Скрытые карточки отсутствуют в списке, а запрос по их ID возвращает `404`. Модульный дом появляется после публикации видимой карточки с описанием и фотографией. `extraBeds` — максимальное число дополнительных спальных мест, `extraBedPriceRub` — стоимость одного такого места за сутки в рублях. `unitCount` — общее число номеров или домов категории. Наличие свободных объектов на даты запрашивается отдельно через `/availability`. Неуточнённые значения структурированных полей равны `null`.

`assistantKnowledge` — необязательный в редакторе многострочный текст до 20 000 символов. Детальный ответ передаёт строку с абзацами или `null`, если поле пустое. В списках и публичных данных этого поля нет. Для комплекса, проживания и услуг действует обычная публикация CMS. Черновики остаются в административном контуре. Потребитель API обрабатывает поле как недоверенные справочные данные и отделяет его от системных инструкций.

В «Доп. услугах» заметка раздела доступна через `GET /services/dop-uslugi`. Отдельную услугу можно найти по её названию или названию тематики. Затем запросите `GET /services/:id` с идентификатором из выдачи. Идентификатор учитывает ID тематики и услуги и сохраняет действующий формат ID. URL ведёт на публичную страницу тематики. Скрытые тематики и услуги исключены из выдачи и недоступны по ID.

В каталоге проживания `url` ведёт на опубликованную страницу `/prozhivanie/:id`. Кнопка `details` в новых карточках Telegram открывает `/miniapp/prozhivanie/:id`, а `dates` сохраняет `room=:id`. Ранее выданные ссылки на каталог, включая `/miniapp/prozhivanie?room=:id`, продолжают открываться. Для страницы объекта контекст ассистента сохраняет тип `accommodations` и передаёт ID опубликованной категории.

В PostgreSQL поле хранится в существующих JSONB-редакциях CMS, поэтому SQL-миграция не требуется. Старые редакции без поля читаются. SQLite-миграция `010_event_assistant_knowledge.sql` добавляет колонку `events.assistant_knowledge` с пустым значением по умолчанию. Существующие записи и связи сохраняются.

```text
EventSummary = {
  id: integer, slug: string, title: string, description: string,
  startsOn: YYYY-MM-DD, startsAt: HH:mm, endsOn: YYYY-MM-DD, endsAt: HH:mm | null,
  timeZone: string, priceKopecks: integer, currency: "RUB", status: "published",
  photo: URL | null, url: URL
}
EventDetail = EventSummary & {
  active: boolean, longDescription: string | null, location: string | null, assistantKnowledge: string | null,
  schedule: { label: string, value: string }[], extraInfo: string | null,
  activities: {
    id: integer, title: string, teaser: string, description: string,
    image: { src: URL, alt: string } | null, gallery: { src: URL, alt: string }[],
    pricingType: "fixed" | "free" | "contact", priceKopecks: integer | null, priceSuffix: string | null,
    time: HH:mm | null, duration: string | null, details: string[]
  }[],
  registrationUrl: URL | null
}
BookingRequest = {
  arrival: YYYY-MM-DD, departure: YYYY-MM-DD, adults: integer[1..100], children: integer[0..100],
  childAges?: integer[0..17][], categoryId?: string, objectId?: string
}
```

Нулевая цена мероприятия соответствует бесплатному участию в действующей SQLite. Деньги у мероприятий и дополнительных услуг измеряются в копейках. Дополнительные услуги выдаются только для запрошенного мероприятия и только активные. SQLite-адаптер доступен приложению по `EVENTS_ORIGINAL_ORIGIN/meropriyatiya/api/internal/assistant/events`; публичный прокси сайта закрывает этот маршрут. n8n обращается к основному API.

Пример запроса `POST /availability`:

```json
{"arrival":"2099-06-01","departure":"2099-06-03","adults":2,"children":1,"childAges":[7],"categoryId":"family"}
```

```json
{"source":"booking-provider","retrievedAt":"2099-05-01T12:00:00.000Z","data":{"status":"provider_not_configured","enquiryUrl":"https://example.com/bronirovanie"}}
```

Возможные статусы провайдера — `available`, `no_availability`, `provider_not_configured`, `provider_error`. При `available` проверка возвращает `offers: {id,categoryId,amountMinor,currency}[]`, формирование ссылки — `url`. На AI‑01 активен только `provider_not_configured`. `objectId` принимает ID опубликованного объекта проживания на карте. Его связь с категорией провайдера пока не установлена. Если переданы возрасты, их количество должно совпадать с `children`. Заезд не раньше сегодняшней даты по времени комплекса, выезд строго позже заезда.

## Браузерный чат

| Метод и маршрут | Контракт |
| --- | --- |
| POST `/chat/session` | `{}` проверяет конфигурацию и восстанавливает действующую сессию. `{"create":true}` создаёт сессию при первом сообщении. `{"reset":true}` удаляет предыдущий диалог и создаёт новый. Ответ `{available,active,greeting,unavailable,contact:{title,url}}`. |
| POST `/chat/messages` | `{id,text,context:{path,mapObjectId?,stay?:{arrival?,departure?,adults?,children?,categoryId?}}}`. `id` повторяется при повторе той же отправки. Текст до 2000 символов. `202 {status:"accepted"|"duplicate",id}` либо `503 {status:"delivery_failed",id}`. |
| GET `/chat/messages` | `{owner,closed,acknowledge:UUID[],messages: Message[]}`. Снимок до 40 записей, в порядке `sequence`. Браузер опрашивает только открытый чат на видимой странице. |
| POST `/chat/ack` | `{ids: UUID[]}` до 20 ID после отображения. Ответ `{status:"accepted"}`. Без подтверждения запись остаётся в очереди. |

`Message = {id,sequence,source,requestId,text,cards,status,sending,createdAt}`. `source` — `guest`, `assistant` или `staff`. `status` — `pending`, `complete` или `failed`. `requestId` равен UUID запроса или `null`. Элементы `cards` имеют вид `{title,url,photo?}`. Токен сессии выдаётся в HttpOnly SameSite=Strict cookie, по HTTPS с Secure. В PostgreSQL хранится SHA‑256 токена. Повторное открытие другой страницы на том же origin восстанавливает сессию.

## Webhook и callback

Webhook получает JSON следующей формы:

```json
{
  "protocol":"1",
  "dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83",
  "id":"68012265-400f-4edb-be2a-896de907f84d",
  "text":"Нужен коттедж на выходные",
  "time":"2099-05-01T12:00:00.000Z",
  "context":{"route":"/prozhivanie","type":"accommodations","id":null,"stay":null},
  "dialog":{"version":1,"owner":"assistant","consultation":"none","telegramTopic":null,"salesStage":null,"need":null,"summary":null,"history":[]}
}
```

`context.type` — `home`, `booking`, `accommodations`, `map`, `events`, `event`, `service`, `page` или `other`. Сервер проверяет public route и ID по опубликованным данным. `history` содержит до 12 записей `{source,text}`. Сайт удаляет распознаваемые телефоны, email, мессенджерные имена, ссылки и явно подписанные персональные поля. Имена и адреса в произвольном тексте могут остаться. Перед передачей внешней модели нужен дополнительный контроль персональных данных в n8n. Идентификатор темы Telegram предназначен для маршрутизации в n8n. По содержимому webhook нужно принимать данные как недоверенные.

Webhook подтверждает приём любым 2xx. На запрос отводится 2 секунды, допускается один повтор при сетевой ошибке, 429 или 5xx, с тем же `Idempotency-Key`. Тело ответа игнорируется. n8n должен дедуплицировать по `dialogId + id`. Если HTTP-подтверждение потеряно, сайт может принять callback по исходному ID в течение двух минут, пока запрос последний и состояние диалога совпадает. До трёх попыток захвата одной отправки восстанавливаются через `POST /chat/messages` с тем же ID и исходным текстом и контекстом. Сайт повторяет прежнее JSON-тело. Через 7 секунд после необработанного захвата опрос показывает ошибку и позволяет повторить отправку. Признак `sending` указывает, что webhook ещё отправляется. При исчерпании окна или попыток сайт отвечает `409 delivery_exhausted`, и гость может отправить новый запрос. Сайт очищает временное тело после успешной передачи, смены версии или при следующей проверке после истечения окна. Фонового повтора без обращения гостя нет. Если окно прошло, workflow может проверить состояние и при необходимости передать диалог сотруднику. Нельзя гарантировать единственность внешнего действия, если n8n принимает повтор без дедупликации по `dialogId + id`.

### Данные для внешней модели и сотрудника

Webhook и состояние диалога содержат обезличенную историю. Обычные сообщения сотрудника видны гостю и исключены из истории для модели. Результат консультации передаётся отдельным полем после обезличивания. Сайт маскирует известные форматы телефонов, email, ФИО и адресов и сохраняет распознаваемые даты, суммы и параметры поездки. Произвольный текст может содержать нераспознанные персональные сведения. Перед вызовом модели n8n фильтрует текст дополнительно и передаёт только разрешённые поля, исключая технические ID темы и сессии.

Предлагаемый контракт после отдельного согласования — независимый HTTPS webhook операторского контура `{protocol:"1",dialogId,id,time,operator:{text}}` с отдельным секретом и дедупликацией. Исходный текст берётся из памяти текущего HTTP-запроса, а не из базы, общей очереди, истории или логов. Целевой служебный workflow имеет доступ только к операторскому каналу, отключает сохранение сырых payload в журналах исполнения и не передаёт `operator.text` в клиентский workflow или модель. Повтор возможен только пока исходный запрос доступен по утверждённым правилам хранения. Сейчас сайт отправляет только обезличенный текст, отдельный транспорт исходного текста отсутствует.

Подписанный `POST /callback` для ИИ и `POST /callback/staff` для сотрудника:

```json
{
  "dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83",
  "id":"17a4ad50-4b4b-433d-90c9-aefcd9af5135",
  "requestId":"68012265-400f-4edb-be2a-896de907f84d",
  "version":1,"source":"assistant","status":"completed",
  "text":"Посмотрите отдельный коттедж.",
  "cards":[{"type":"accommodation","id":"cottage"},{"type":"booking","id":"cottage"},{"type":"contact"}]
}
```

`status` — `completed` или `failed`. Успешный ответ содержит текст до 3500 символов и/или до 6 карточек. `requestId` обязателен для ответа ИИ и может быть `null` для отдельного сообщения сотрудника. Допустимые карточки — `accommodation`, `service`, `event`, `booking`, `registration` с `id`, а также `contact` без ID. Сайт сам разрешает идентификаторы в актуальные ссылки и фотографии. Карточка `booking` открывает существующую форму обращения, `registration` разрешена только при действующей регистрации. Опциональное `memory:MemoryPatch` записывается в той же транзакции, что и успешный ответ ИИ. Поле `consultation` используется для начала асинхронного уточнения. Callback не принимает сырые URL или HTML. Ответ `{status:"accepted"|"duplicate"}`.

## Состояние, память и консультации

Все методы этой группы принимают JSON в теле POST. Для служебных операций используйте подпись с `ASSISTANT_OPERATOR_KEY`, а для `/consultation/deliver` — подпись с `ASSISTANT_N8N_CALLBACK_KEY`. Поля `dialogId`, `id` команды и `consultationId` имеют формат UUID. Команды с записью проверяют открытое состояние диалога и переданную версию внутри транзакции.

| Маршрут | JSON запроса | JSON ответа при успехе |
| --- | --- | --- |
| `/dialog/state` | `{dialogId}` | `DialogState` |
| `/dialog/memory` | `{dialogId,id,version,memory:MemoryPatch}` | `{status,version}` |
| `/dialog/topic` | `{dialogId,id,version,telegramTopic}` | `{status,version,telegramTopic}` |
| `/operator` | `{dialogId,id,version,action}` | `{status,owner,version,closed,consultation}` |
| `/consultation/result` | `{dialogId,id,version,consultationId,result}` | `{status,consultationId}` |
| `/consultation/deliver` | `{dialogId,id,version,consultationId,text,cards?,memory?}` | `{status,consultationId}` |

```text
DialogState = {
  dialogId: UUID, channel: "web" | "telegram", version: integer, owner: "assistant" | "staff", status: "active" | "closed",
  telegramTopic: string | null, consultation: "none" | "requested" | "completed",
  salesStage: string | null, summary: string | null, need: Need | null,
  history: { source: "guest" | "assistant", text: string }[],
  expiresAt: ISODateTime,
  consultations: {
    id: UUID, requestId: UUID, question: string, result: string | null,
    status: "requested" | "answered" | "delivered", createdAt: ISODateTime
  }[]
}
MemoryPatch = {salesStage?: string | null, summary?: string | null, need?: NeedPatch}
Need = {
  dates?: {arrival?: YYYY-MM-DD, departure?: YYYY-MM-DD},
  adults?: integer[1..100], children?: integer[0..100], childAges?: integer[0..17][],
  bedrooms?: integer[0..100], categoryId?: "room" | "cottage" | "bedrooms" | "family" | "modular",
  budget?: {amountMinor?: integer[1..1000000000], type?: "total" | "per_night" | "per_guest"},
  purpose?: "holiday" | "celebration" | "event" | "business" | "other",
  preferences?: ("quiet" | "active" | "family" | "outdoors" | "wellness" | "culture")[],
  eventIds?: integer[], serviceIds?: ServiceId[], specialRequests?: RequestCode[]
}
NeedPatch = Need с дополнительным допустимым значением childAges: null
```

В бюджете `amountMinor` задаётся в копейках. Отсутствующие поля сохраняются при обновлении, `dates` и `budget` объединяются по ключам. Массивы заменяются целиком, `childAges:null` очищает возраста. `salesStage:null` и `summary:null` очищают соответствующие поля. Лимиты текста — 80 символов для этапа и 1200 для резюме. При совместной записи дат выезд должен быть позже заезда. Если заданы и число детей, и возраста, их количество должно совпадать.

`ServiceId` принимает `banya`, `besedki`, `banketnye-zaly`, `uslugi`, `restaurant`, `uslugi-pool`, `uslugi-outdoor-games`, `uslugi-children`, `banya-steam-room`, `banya-house-and-yard`, `besedki-orange`, `besedki-green`, `besedki-beige`, `banketnye-zaly-large-hall` и `banketnye-zaly-small-hall`. `RequestCode` принимает `accessibility`, `crib`, `extra_bed`, `pet`, `parking`, `kitchen`, `early_check_in`, `late_check_out`, `dietary_options`, `quiet_location`, `adjacent_rooms` и `other`. В структурированной потребности используются коды и числа. Значения интересов описывают запрос гостя и не подтверждают наличие услуги или мероприятия.

Пример `POST /dialog/memory`:

```json
{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","id":"5aad01aa-45d6-45e1-9d9c-2f2744b44a37","version":1,"memory":{"need":{"dates":{"arrival":"2099-05-10"},"adults":2,"budget":{"amountMinor":5000000,"type":"total"}}}}
```

Пример `POST /dialog/topic`:

```json
{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","id":"82907c38-5963-47a1-9572-62acba96cea2","version":1,"telegramTopic":"1729"}
```

Сначала получите состояние и проверьте `telegramTopic`. Если ID уже привязан, используйте его. Привязка уникальна для сохранённых диалогов и сверяется в PostgreSQL. Замена существующего ID и привязка этого же ID к другому сохранённому диалогу возвращают `topic_conflict`. Повторная привязка того же ID к тому же диалогу допустима. Сброс и очистка истёкшего диалога удаляют соответствие. n8n отвечает за создание тем и хранение операторского архива.

### Асинхронная консультация

1. Ассистент отправляет подписанный `POST /callback` с `status:"completed"`, исходным `requestId`, промежуточным `text` и дополнительным объектом `"consultation":{"id":"e981560b-ad82-4f16-8a8a-c42eef4b6b5c","question":"Уточните, можно ли заселиться раньше?"}`. Сайт атомарно закрывает ожидание по этому запросу, публикует промежуточный ответ и записывает консультацию. Гость может отправить следующее сообщение.
2. Служебный workflow получает вопрос из `/dialog/state` и сохраняет корреляцию `dialogId + consultationId + version` при обращении к сотруднику. Максимум восемь открытых консультаций на диалог. Состояние возвращает их первыми, затем последние завершённые, максимум 12 записей.
3. Когда сотрудник ответил, служебный workflow отправляет `/consultation/result`. Поле `result` принимает до 3500 символов. Сайт обезличивает результат и возвращает его через подписанную выдачу состояния до доставки или отмены. Служебный workflow передаёт клиентскому workflow выбранный результат с его идентификаторами.
4. Клиентский workflow отправляет итог через `/consultation/deliver` отдельной операцией. Требуются актуальные версия и ID консультации в статусе `answered`. Обычный двухминутный тайм-аут относится только к первоначальному callback. Итог доступен до истечения сессии и использует существующую очередь браузерной доставки. После публикации промежуточное значение `result` удаляется. В память попадают только явно переданные поля `memory`.

Пример записи результата:

```json
{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","id":"ab849612-f66b-445b-8a0f-3702ee4ddd65","version":1,"consultationId":"e981560b-ad82-4f16-8a8a-c42eef4b6b5c","result":"Администратор подтвердил ранний заезд по согласованию."}
```

Пример доставки после консультации:

```json
{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","id":"a99a7df6-f8ae-4d6c-9af8-fb189a7e9668","version":1,"consultationId":"e981560b-ad82-4f16-8a8a-c42eef4b6b5c","text":"Ранний заезд возможен по согласованию с администратором.","cards":[{"type":"contact"}]}
```

`POST /operator` принимает действия `takeover`, `release` и `close`. Каждый перехват увеличивает версию, в том числе при передаче между сотрудниками. n8n сохраняет версию, выданную при конкретном перехвате, вместе с идентификатором сотрудника в собственном контуре. Ответ прежнего сотрудника со старой версией отклоняется. `release` переводит диалог от сотрудника к ассистенту, `close` завершает его. Перехват, возврат и закрытие отменяют несовместимые консультации и неподтверждённые ответы. Сброс удаляет диалог, а истечение срока блокирует публикацию и оставляет записи до штатной очистки.

При отключении в панели сайт отклоняет подписанные записи и чтение состояния с `503 chat_unavailable`. Идущая запись и переключение сериализуются на строке настроек. Отключение инвалидирует версию открытых диалогов и отменяет ожидающие операции. Повторное включение не восстанавливает старые ответы.

Повтор того же нормализованного запроса с тем же ID получает `duplicate` или повторно захватывает недоставленный гостевой webhook в допустимом окне. Повтор ID с изменённым содержимым получает `409 id_conflict`. Порядок полей JSON значения не имеет. Для старых receipt без отпечатка содержимое проверить нельзя, поэтому повтор их ID отклоняется. Старые статусы консультаций без собственного ID не возобновляются после миграции. Настройки памяти и привязка темы сохраняются под блокировкой и не меняют версию, владельца или статус консультации. Дубликаты команд могут вернуть только `status` и текущее состояние версии. За полной актуальной информацией обращайтесь к `/dialog/state`.

До 20 неподтверждённых ответов и до 1000 ID на диалог. Снимок сообщений ограничен 40 записями. Одновременно в режиме ИИ ожидается один обычный callback. Сессии ограничены 120 новыми диалогами в минуту на экземпляр PostgreSQL, запросы передачи — 12 в минуту на диалог, опрос и подтверждения — по 40 в минуту. По умолчанию диалог хранится 24 часа, затем записи сообщений, консультаций и receipt очищаются каскадно. Для регулярной очистки запускайте `npm run assistant:cleanup` из планировщика окружения.

## Ошибки

JSON ошибок имеет вид `{error: string}`, кроме зафиксированного `delivery_failed` в отправке сообщения.

| HTTP | Коды |
| --- | --- |
| 400 | `invalid_input`, `invalid_json`, `invalid_category`, `invalid_card` |
| 401 | `unauthorized`, `session_required` |
| 403 | `invalid_origin`, `wrong_source` |
| 404 | `not_found`, `dialog_not_found`, `consultation_not_found` |
| 405 | `method_not_allowed` |
| 409 | `id_conflict`, `dialog_closed`, `dialog_limit`, `reply_pending`, `stale_state`, `stale_request`, `unknown_request`, `delivery_queue_full`, `delivery_exhausted`, `topic_conflict`, `consultation_limit`, `consultation_conflict`, `stale_consultation` |
| 413 / 415 | `body_too_large` / `json_required` |
| 429 | `rate_limited` |
| 503 | `chat_unavailable`, `events_unavailable`, `temporarily_unavailable`, либо статус `delivery_failed` |

## Клиентский Telegram, AI‑05.1

Все операции используют POST с JSON под `/api/assistant/v1/telegram`. n8n обращается к `http://rublevka-transport:8080/v1/guest/<операция>` с Header Auth `Rublevka_Transport_Guest` (`Authorization: Bearer <TRANSPORT_GUEST_TOKEN>`). Транспорт подписывает запросы сайта. Браузерные cookies для Telegram не используются. Ключ доставки есть только у сайта и транспорта.

Доверенный вход n8n сначала проверяет подлинность Telegram update по согласованному с владельцем секрету webhook, тип `message.chat.type=private`, наличие `message.from` и `is_bot=false`. Передавайте идентификаторы десятичными строками без ведущих нулей. Для личного чата `userId` и `chatId` совпадают, оба целые от 1 до 2⁵²−1. `updateId` — неотрицательное целое в пределах точного диапазона JavaScript. Строгие схемы отклоняют лишние поля. Имя пользователя, имя, профиль, исходный объект Telegram Update и данные авторизации не передаются в нормализованное событие, служебное зеркало или запрос к модели. Свободный текст проходит существующее обезличивание, включая явное совпадение со своим ID Telegram.

| Маршрут сайта | Запрос | Успех |
| --- | --- | --- |
| `/telegram/settings` | `{}` | `200 {available,greeting,unavailable,contact:{title,url}}`, в том числе при выключенном канале |
| `/telegram/session` | `{userId,chatId,chatType:"private",greet?:boolean}` | `200 {dialogId,created,closed}`. При `greet:true` приветствие ставится в очередь только при создании сессии |
| `/telegram/state` | `{userId,chatId,chatType:"private",dialogId}` | `200 {dialogId,channel,version,owner,status,salesStage,need,summary,history,expiresAt}`. Тема и подробности консультаций доступны служебному маршруту `/dialog/state` |
| `/telegram/message` | `{userId,chatId,chatType:"private",dialogId,updateId,text,context?}` | `202 {status:"accepted"\|"duplicate",id,event}`. `event` имеет существующий формат webhook версии 1 с дополнительным `channel:"telegram"`. При завершённом или недоступном для повторной обработки событии `event:null` |
| `/telegram/reset` | `{userId,chatId,chatType:"private",dialogId,updateId,greet?:boolean}` | `200 {status:"accepted"\|"duplicate",dialogId,created}`. Возвращает ID преемника, сохранённый для этого update |
| `/telegram/typing` | Тот же JSON, что для `state` | Сайт возвращает `200 {allowed:true}`. Транспорт выполняет `sendChatAction` и возвращает `200 {status:"accepted"}` или `502 {error:"telegram_unavailable"}` |

`context` по умолчанию имеет значение `{"path":"/"}` и тот же формат, что у виджета. Для `/bronirovanie` можно передать даты, состав гостей, `categoryId` и подтверждённый `mapObjectId` из существующей карты. `mapObjectId` остаётся отдельным идентификатором в нормализованном контексте. Проверка наличия жилья выполняется существующим API бронирования. `text` ограничен 2000 символами. Приветствие берётся из настройки Telegram, затем общей настройки и стандартного приветствия сайта. При закрытом диалоге `session` возвращает `closed:true`, и запрос `/new` в будущем workflow вызывает `reset`. Сброс отменяет неподтверждённую работу и сохраняет старую историю до истечения срока. Сессии ограничены тем же сроком хранения, что виджет. Telegram и браузер имеют самостоятельные сессии.

Запрос `POST /v1/guest/session` может поставить приветствие в очередь для нового диалога.

```json
{"userId":"1053542526","chatId":"1053542526","chatType":"private","greet":true}
```

```json
{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","created":true,"closed":false}
```

Для первого сообщения используйте полученный идентификатор в `POST /v1/guest/message`.

```json
{"userId":"1053542526","chatId":"1053542526","chatType":"private","dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","updateId":"123","text":"Нужен дом для двоих","context":{"path":"/bronirovanie","stay":{"adults":2,"categoryId":"cottage"}}}
```

```json
{"status":"accepted","id":"68012265-400f-4edb-be2a-896de907f84d","event":{"protocol":"1","channel":"telegram","dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","id":"68012265-400f-4edb-be2a-896de907f84d","text":"Нужен дом для двоих","time":"2099-05-01T12:00:00.000Z","context":{"route":"/bronirovanie","type":"booking","id":"cottage","stay":{"adults":2,"categoryId":"cottage"}},"dialog":{"version":1,"owner":"assistant","consultation":"none","telegramTopic":null,"salesStage":null,"need":null,"summary":null,"history":[]}}}
```

Пример сброса через `POST /v1/guest/reset`.

```json
{"userId":"1053542526","chatId":"1053542526","chatType":"private","dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","updateId":"124","greet":true}
```

```json
{"status":"accepted","dialogId":"a263082b-73c5-4576-9bec-f09d14f8e71e","created":true}
```

Транзакция сообщения и запись о приёме update атомарны. В пределах шести суток повторяйте тот же нормализованный JSON и исходный `dialogId`. Новое содержимое с тем же update даёт `409 id_conflict`. Повтор может вернуть прежнее событие в пределах двухминутного окна до обработки. Используйте `event.id` как ключ дедупликации в действующем клиентском сценарии и повторяйте callback с исходным ID. Если `event:null`, повторная обработка не требуется. `reply_pending` оставляет update незаписанным, его можно повторить с тем же JSON. Лимиты в минуту — по 120 запросов глобально для настроек и сессий, по 12 сообщений и 4 сброса на пользователя. Состояние и typing ограничены по 40 запросов на пользователя для каждой операции.

Приём сразу возвращает нормализованное событие в вызывающий сценарий. Он не вызывает исходящий webhook веб-виджета. Обработка зеркала, срочного запроса менеджера и выбора модели остаётся в n8n. Используйте прежние служебные маршруты, привязку темы к `dialogId`, версию и состояние владельца. Транспорт принимает прежний формат названия темы `Гость • <8 hex>` и форматы `WEB • <8 hex>` и `TELEGRAM • <8 hex>` в действующей служебной группе. Подтверждённые `/callback`, `/callback/staff` и `/consultation/deliver` отправляются через транспорт для Telegram и через прежний опрос браузера для web. Закрытие, смена владельца, сброс и отключение канала отменяют неподтверждённые ответы прежней версии.

Кроме общих ошибок API возможны `503 channel_unavailable` при недоступном Telegram-канале, `404 dialog_not_found` при чужом или истёкшем диалоге, `409 stale_delivery` для недействительной выдачи доставки. Для неизвестной операции транспорт возвращает `404 route_not_found`. Для неверного формата транспорта возможны `413 too_large`, `415 invalid_content_type`, `429 busy` и `502 upstream_unavailable` или `upstream_response_redacted`.

### Очередь и служебная доставка

Worker в существующем `rublevka-transport` использует три закрытых маршрута сайта.

| Операция | Вход | Успех |
| --- | --- | --- |
| `POST /telegram/claim` | `{}` | `200 {job:null\|{dialogId,messageId,lease}}`. Одна резервация на 30 секунд |
| `POST /telegram/start` | `{dialogId,messageId,lease}` из `claim` | `200 {job:{dialogId,messageId,lease,chatId,part:{text,url?,photo?,titleLength?,actions?}}}`. Проверяет актуальную версию и выдаёт новый lease для отправки и подтверждения |
| `POST /telegram/ack` | `{dialogId,messageId,lease,result:"sent"\|"retry"\|"failed"\|"photo_rejected",retryAfter?:integer}` | `200 {status:"accepted"\|"duplicate"}`. `retryAfter` в секундах от 1 до 86400 только при `retry` |

```json
{"job":{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","messageId":"17a4ad50-4b4d-4c33-98aa-aefcd9af5135","lease":"7ebb51a6-c0ba-41f0-b22e-03b1f8a6c484","chatId":"1053542526","part":{"text":"Отдельный коттедж\n\nСтандартное размещение — 2 гостя.\nМаксимальное размещение — 3 гостя.\nДополнительное место — 1 500 ₽/сутки.","url":"/prozhivanie/cottage","photo":"/images/rublevka/cottage.webp","titleLength":17,"actions":[{"kind":"details","path":"/miniapp/prozhivanie/cottage"},{"kind":"dates","path":"/miniapp/bronirovanie?room=cottage"}]}}}
```

```json
{"dialogId":"ab40f0ed-41e5-4ac1-a169-865dea499b83","messageId":"17a4ad50-4b4d-4c33-98aa-aefcd9af5135","lease":"7ebb51a6-c0ba-41f0-b22e-03b1f8a6c484","result":"retry","retryAfter":15}
```

Сайт разрешает ссылки карточек по прежнему контракту AI‑02 v0.6.6 и берёт сведения из опубликованной CMS и афиши. В закрытой доставке `titleLength` задаёт длину жирного заголовка в единицах UTF‑16. `actions` содержит серверные действия `details`, `dates`, `map`, `event` и `events` с путями Mini App. Транспорт открывает эти пути через `web_app` на текущем публичном HTTPS-origin. Поле `url` сохраняется для совместимости со старым транспортом. Кнопка карты ведёт к карте территории, номер подтверждённого маркера указан в карточке. [Локальные примеры для шести категорий](ai-05-4-1-telegram-cards.png)

Очередь принадлежит подтверждённым сообщениям PostgreSQL. Части идут по порядку внутри чата: текст, затем карточки. Каждая часть подтверждается отдельно. Телефон администратора выводится текстом. Если Telegram отклонил фото с HTTP 400, та же карточка повторяется как текст с тем же оформлением и кнопками. При 429 учитывается `retry_after`, при тайм-аутах и 5xx действует экспоненциальная задержка. Лимит — пять попыток на часть, после чего ответ получает технический признак сбоя, и очередь продолжает обработку. При потере ответа Telegram или остановке транспорта между отправкой и подтверждением повтор может дать дубль. Если отключение, сброс или смена владельца завершились до `start`, часть отменяется. Часть после `start` может дойти до гостя.

Для n8n доступен `POST /v1/guest/health` с телом `{}` и тем же bearer. Ответ `{worker:boolean,lastPoll:ISODateTime|null,counts:Record<string,integer>}` содержит агрегаты со старта процесса: `sent`, `retry`, `failed`, `photo_rejected`, `cancelled`, `disabled`, `idle`, `site_error`. `sent` считает части. `lastPoll` обновляется после каждой попытки проверки. Гостевой bearer не открывает маршруты `claim`, `start`, `ack` или произвольные методы Telegram Bot API. Действующие служебные пути и их раздельные bearer сохранены.

### Telegram Mini App AI‑05.3

`/miniapp` использует общую CMS, карту и форму выбора дат. Афиша читает действующую SQLite через существующий серверный адаптер. Детали мероприятия и регистрация открываются через действующие маршруты афиши. Условия посещения и правила проживания берутся из опубликованной CMS. Юридические документы общие с сайтом.

#### Браузерный API

Все запросы требуют `X-Miniapp-Client: telegram` и существующий выбор конфиденциальности. POST требует JSON и точное совпадение `Origin` с `SITE_URL`. При наличии `Sec-Fetch-Site` принимается только `same-origin`. Ответы имеют `Cache-Control: private, no-store`.

| Метод | Запрос | Результат |
| --- | --- | --- |
| `POST /api/miniapp/session` | `{initData}` из SDK | `200 {greeting,contact}` и серверная cookie при первом обмене |
| `GET /api/miniapp/messages` | Cookie и `X-Miniapp-Proof` со значением поля `signature` запуска | `200 {dialogId,owner,closed,messages,contactDelivery}`, до 40 сообщений в порядке истории. Новые сообщения Mini App содержат поле `delivery`. `contactDelivery` содержит только `{status,contact}` для последней попытки в текущей версии или `null` |
| `POST /api/miniapp/messages` | Те же cookie и заголовок, `{id,dialogId,text,context:{path}}`. `id` — клиентский UUID одной отправки, `dialogId` — значение последнего снимка, включая `null` | `202 {id,status,contact?}`. В ответе `id` — серверный идентификатор. Повтор клиентского UUID с теми же данными возвращает прежний серверный ID и актуальный статус. Изменённые данные дают `409 id_conflict` |

Статусы передачи: `queued` — событие сохранено, `sending` — отправляется, `retrying` — вход временно недоступен, `uncertain` — подтверждение не получено и запланирован повтор, `accepted` — вход подтвердил приём, `failed` — подтверждённый отказ или попытки исчерпаны без неопределённой доставки, `unconfirmed` — приём остался неопределённым после конца повторов, `cancelled` — диалог изменился. `contact` при необходимости имеет значение `ready` или `invalid`. Подтверждение сайта кодом 202 означает наличие квитанции. Результат ответа ИИ отображается отдельно.

Сайт проверяет подпись Telegram Ed25519 с production-ключом, ожидаемый ID бота, точный диапазон целого `user.id` и `auth_date`. На первый обмен даётся 5 минут, допустимое опережение часов Telegram составляет 30 секунд. Случайный токен хранится в HttpOnly SameSite=Strict cookie с областью `/api/miniapp` и Secure в production. PostgreSQL хранит SHA‑256 токена и подписи, ID пользователя и срок действия. Сессия ограничена 30 минутами от запуска. Повторный обмен той же подписи допустим только с выданной для неё cookie. Новый запуск отзывает прежний токен этого браузера. Каждое чтение и запись требуют совпадения обоих доказательств. Истёкшие записи удаляются существующим таймером.

Чат привязывается по ID подписанного пользователя к действующему личному Telegram-диалогу. Указанный при отправке `dialogId` служит проверкой актуальности снимка, после сброса он даёт `409 dialog_changed`. Свежий диалог создаётся при первом принятом сообщении через ту же привязку, что и у бота. Mini App опрашивает историю ИИ и ответов сотрудников раз в 4 секунды на экране ассистента. Опрос не подтверждает Telegram-доставку. Сброс выполняется действующим способом в личном чате бота. Для доставки ответов и уведомления о добровольной передаче телефона пользователь должен иметь открытый личный чат с ботом. Для первой приёмки используйте кнопку меню в личном чате.

Неверная подпись и просроченный запуск дают `401`, проигранный повтор даёт `409 launch_used`, несовпадение доказательств даёт `401 session_required`. Чужой идентификатор или сменившийся диалог при отправке дают `409 dialog_changed`. Браузерный WEB-виджет использует свою сессию. Старые клиенты без `signature` могут открыть публичные разделы.

#### Серверный вход сценария Telegram

Сайт сохраняет сериализованный `MiniAppIngress` вместе с текстовым сообщением в одной транзакции. Фоновая отправка в процессе Next.js читает квитанции из PostgreSQL с блокировкой и временным захватом. После перезапуска доступные квитанции продолжают обрабатываться без браузера. Каждая попытка передаёт одинаковые байты и `Idempotency-Key` на `ASSISTANT_MINIAPP_WEBHOOK_URL`.

Вход проверяет `Authorization: Bearer <ASSISTANT_MINIAPP_WEBHOOK_KEY>` и сверяет `Idempotency-Key` с UUID `id`. Ключ `dialogId + id` надо закрепить в постоянной дедупликации до вызова модели, создания консультации, заявки или уведомления. После устойчивого приёма верните 2xx, в том числе для уже принятого повтора с тем же телом и при потере первого HTTP-ответа. Существующую ветку обработки запускает только её первый владелец, получивший ключ. Повтор с изменившимся телом получает 409. Вход с 429 или 503 может вернуть `Retry-After`. Ключ Mini App используется только на этом входе.

```ts
type MiniAppIngress = {
  protocol: "1"
  channel: "telegram"
  ingress: "miniapp"
  dialogId: string
  id: string
  version: number
  event: TelegramGuestEventV1
}
```

- При наличии `event` используйте тот же нормализованный контракт версии 1 из `/telegram/message`. Включите этот вход на этапе после обработки Telegram update. Проверьте актуальные `channel`, `version` и владельца по `/dialog/state`. Дальше используйте существующую обработку зеркала, консультаций, заявок и перехвата. Ответ публикуйте теми же callback-маршрутами. Личный чат получит подтверждённый ответ из действующей очереди транспорта.
- С AI‑05.3.2 для контактов используется [отдельный событийный вход](#событийная-обработка-контактов-ai0532). Старые отложенные контакты из очереди Mini App отменяются без передачи на прежний вход.
- До трёх HTTP-попыток укладываются в двухминутное окно обычного запроса ассистента, ограниченное сроком диалога. Одна попытка длится до 6 секунд. Повтор планируется после 429, 503 и неопределённых сетевых или серверных исходов, включая истечение временного захвата после перезапуска. Другие 4xx и редиректы завершают передачу. Смена владельца, версии, закрытие, сброс и отключение канала отменяют ожидающую передачу. Уже захваченная попытка может завершиться, поэтому вход сверяет состояние перед побочными действиями. Подтверждённый callback ИИ прекращает повторы текста. По завершении или истечении срока тело удаляется из рабочей квитанции. Исходный номер, данные авторизации и профиль Telegram в ней отсутствуют.
- Подключение входа и сквозную приёмку проводит руководитель. [Документация Telegram по проверке подписи](https://core.telegram.org/bots/webapps#validating-data-for-third-party-use)

## Личные уведомления администраторов AI‑05.2.2

`POST http://rublevka-transport:8080/v1/admin/notifications` принимает `Content-Type: application/json` и `Authorization: Bearer <TRANSPORT_ADMIN_TOKEN>`. Это отдельный Credential **Rublevka_Transport_Admin** для доверенного служебного сценария. При неполной серверной настройке маршрут отвечает `404 route_not_found`. Операторский, гостевой и групповой bearer дают `401 unauthorized` на настроенном маршруте.

| Поле | Формат |
| --- | --- |
| `notificationId`, `dialogId` | UUID служебного события и существующего диалога |
| `type` | `lead`, `consultation`, `handoff`, `confirmation` или `reply` |
| `version` | Текущая версия диалога от 1 до 2147483647 |
| `recipientIds` | От 1 до 8 разных Telegram ID десятичными строками, каждый из серверного списка. Для `confirmation` и `reply` допускается один получатель |
| `text` | Непустой обычный текст до 3500 символов |
| `actions?` | До трёх разных команд `takeover`, `release`, `close`. По умолчанию `[]`. Для `confirmation` и `reply` список пустой |
| `replyToMessageId?` | Положительный целый Telegram message ID в личном чате единственного получателя или `null`. По умолчанию `null` |
| `leadId` | UUID конкретной заявки. Обязателен для `type:"lead"`. |

Транспорт отклоняет весь запрос, если хотя бы один получатель отсутствует в серверном списке. Получателей выбирает доверенная логика n8n из согласованного списка. Текст гостя и выход модели не используются как источник получателей, ролей, версии или команд. Сотрудник должен заранее открыть личный чат с ботом. Транспорт получает актуальную привязку темы через подписанный `/dialog/state` и формирует кнопку `Открыть тему` для действующей служебной группы. Для роли `manage` он добавляет запрошенные команды. Роль `notify` получает текст и ссылку на тему. Произвольные поля, ссылки для кнопок, `parse_mode` и методы Bot API в запросе отсутствуют. [Формат ссылок на темы Telegram](https://core.telegram.org/api/links#forum-topic-links)

```json
{"notificationId":"39c33776-0144-5e18-ab24-26f0ea647eff","dialogId":"5985a9bd-37dd-46d1-acdf-66804631cee3","type":"consultation","version":3,"recipientIds":["1053542526","2053542526"],"text":"Уточните время заезда.","actions":["takeover"]}
```

```json
{"notificationId":"39c33776-0144-5e18-ab24-26f0ea647eff","duplicate":false,"results":[{"recipientId":"1053542526","status":"sent","messageId":48},{"recipientId":"2053542526","status":"failed","error":"telegram_rejected","telegramCode":429,"retryAfter":12}]}
```

Для служебного ответа можно указать известный ID сообщения в личном чате сотрудника.

```json
{"notificationId":"32122799-362f-4b65-b43d-9a4cbff43ed0","dialogId":"5985a9bd-37dd-46d1-acdf-66804631cee3","type":"reply","version":3,"recipientIds":["1053542526"],"text":"Ответ принят.","replyToMessageId":48}
```

HTTP `200` возвращает результат по каждому получателю. Только `sent` с `messageId` подтверждает приём Telegram. `failed` возвращает числовой код подтверждённого отказа и опциональный `retryAfter` в секундах. `unknown` с `delivery_uncertain` означает потерянный ответ, неоднозначный сбой Telegram или прерванную отправку. Такой результат требует сверки перед новой отправкой.

Для повтора передайте прежний `notificationId` и те же нормализованные значения, включая порядок массивов. В течение семи суток сохранённые результаты возвращаются с `duplicate:true`. Журнал SQLite переживает перезапуск транспорта. Отправка начинается после записи в журнал, поэтому после аварии незавершённый результат может остаться `unknown`. Для подтверждённо отвергнутого получателя можно создать отдельное событие с новым UUID и учесть `retryAfter`. Автоматического повтора отправки нет.

Входящие ответы обрабатывает служебный сценарий n8n. Для консультации ему нужно сохранить соответствие `(recipientId,messageId) → (dialogId,consultationId,version)`. Callback кнопки имеет формат `admin:<action>:<dialogId>:<version>`. Перед командой проверьте секрет webhook, приватный чат, совпадение `from.id` и `chat.id`, роль `manage`, выданное сообщение, версию и дедупликацию update. Затем используйте прежний операторский API. Для ответа на консультацию сверяйте ID сообщения, на которое ответил сотрудник, и право сотрудника отвечать на эту консультацию. [Telegram Bot API](https://core.telegram.org/bots/api)

| HTTP | Коды маршрута |
| --- | --- |
| 400 / 415 / 413 | `invalid_input` или `invalid_json` / `invalid_content_type` / `too_large` |
| 401 / 403 | `unauthorized` / `recipient_forbidden` |
| 404 | `route_not_found`, `dialog_not_found` |
| 409 | `id_conflict`, `notification_in_progress`, `stale_state`, `topic_required` |
| 429 | `busy`, `receipts_limit` |
| 502 / 503 | `dialog_unavailable` или `upstream_unavailable` / `receipts_unavailable` |

## Контактный телефон заявки AI‑05.2.3

n8n использует действующий операторский bearer для `POST http://rublevka-transport:8080/v1/site/operator/lead/<операция>`. Транспорт передаёт запрос в `POST /api/assistant/v1/lead/<операция>` с HMAC `ASSISTANT_OPERATOR_KEY`. Только для путей `/lead/*` подпись считается от `timestamp + "." + path + "." + rawBody`, где `path` — полный путь `/api/assistant/v1/lead/<операция>` без домена. Идентификаторы `dialogId`, `leadId`, `noticeMessageId` и `notificationId` — UUID. Каждый запрос содержит текущую `version` диалога. В одном диалоге одновременно доступна одна незавершённая заявка.

| Операция | Вход | Успех |
| --- | --- | --- |
| `begin` | `{dialogId,leadId,version,noticeMessageId}` | `200 {status:"waiting",expiresAt}` при первом вызове |
| `status` | `{dialogId,leadId,version}` | `200 {status,expiresAt}`, где `status` — `waiting`, `invalid`, `ready`, `approved` или `cancelled` |
| `cancel` | `{dialogId,leadId,version}` | `200 {status:"cancelled",expiresAt}`. Номер удалён, UUID заявки до истечения окна удерживается от случайного повторного запуска |
| `approve` | `{dialogId,leadId,version,notificationId,replaceNotificationId?}` | `200 {status:"approved",expiresAt}`. Повтор с тем же `notificationId` идемпотентен |
| `feedback` | `{dialogId,leadId,version,id,expectedStatus,text}`. `id` — UUID ответа, `expectedStatus` — `invalid`, `ready`, `approved` или `cancelled` | `200 {status:"accepted"|"duplicate"}`. Доставляет обезличенное сообщение штатным каналом без привязки к pending-ответу ИИ |

1. Вызовите `begin` **до** публикации уведомления. Зарезервируйте `noticeMessageId` как `id` успешного callback ИИ и включите в callback `"leadNoticeId":"<leadId>"`. Текст уведомления указывает добровольность номера, цель и передачу администратору. Содержание уведомления и принятие отказа обрабатывает сценарий n8n. Сервер проверяет метку, версию, публикацию указанного сообщения после начала ожидания и подтверждение доставки через веб-виджет или Telegram.
2. Гость вводит телефон отдельным сообщением. Принимаются российский формат, международный с `+` или `00`, обычные разделители. Проверка использует актуальные планы нумерации и нормализует номер в E.164. Валидация формата сама по себе не подтверждает, что гостю принадлежит этот номер. Имя, фамилия и email не запрашиваются через контактный API.
3. Правильный номер переводит заявку в `ready`, некорректный ввод, похожий на телефон, — в `invalid`. Сайт атомарно ставит результат в [очередь контактов](#событийная-обработка-контактов-ai0532). Веб-виджет получает `202 {status:"accepted",id,contact:"ready"|"invalid"}`. Telegram получает `202 {status:"accepted",id,event:null}` для завершения синхронной ветки. Статус контакта поступает в n8n только через событийный вход. При повторном Telegram update возможно `duplicate` с `event:null`. При `409 contact_notice_pending` повторите тот же запрос собеседника после доставки уведомления. При отказе гостя вызовите `cancel`. Обычные текстовые реплики продолжают обрабатываться по прежнему контракту.
4. После согласования заявки гостем вызовите `approve` с UUID исходящего уведомления. В `/v1/admin/notifications` передайте `type:"lead"`, тот же `leadId`, `dialogId`, `version` и `notificationId`. Перед фактической отправкой транспорт получает номер по закрытому HMAC-маршруту `POST /api/assistant/v1/lead/contact` с `ASSISTANT_LEAD_DELIVERY_KEY`. Вход — `{dialogId,leadId,version,notificationId,text}`, ответ `{phone,text}` с обезличенным служебным текстом. Этот путь недоступен через операторский прокси n8n. Транспорт добавляет телефон только в личное сообщение разрешённому сотруднику. Номер не возвращается в JSON подтверждения и не записывается в журнал транспорта. Повтор уже записанного исходящего ID возвращает прежний результат без повторного чтения или отправки. Проверка отмены выполняется при получении номера. Если отправка уже началась, Telegram может завершить её.

Пример `begin` и результата.

```json
{"dialogId":"5985a9bd-37dd-46d1-acdf-66804631cee3","leadId":"e18ab242-6f0e-447e-9fd6-1ecdf6680463","version":3,"noticeMessageId":"39c33776-0144-5e18-ab24-26f0ea647eff"}
```

```json
{"status":"waiting","expiresAt":"2026-12-02T10:30:00.000Z"}
```

Пример callback с меткой уведомления. `requestId` соответствует исходному запросу гостя.

```json
{"dialogId":"5985a9bd-37dd-46d1-acdf-66804631cee3","id":"39c33776-0144-5e18-ab24-26f0ea647eff","requestId":"11234567-89ab-4cde-8f01-234567890abc","version":3,"source":"assistant","status":"completed","text":"Если хотите, оставьте телефон. Администратор получит его, чтобы связаться с вами по этой заявке.","leadNoticeId":"e18ab242-6f0e-447e-9fd6-1ecdf6680463"}
```

Для `status` и `cancel` используйте те же `dialogId`, `leadId` и `version` без `noticeMessageId`. Когда статус `ready` и гость согласовал заявку, отправьте `approve`.

```json
{"dialogId":"5985a9bd-37dd-46d1-acdf-66804631cee3","leadId":"e18ab242-6f0e-447e-9fd6-1ecdf6680463","version":3,"notificationId":"a1ddc6d1-1f12-4362-b966-c1f83e157443"}
```

```json
{"notificationId":"a1ddc6d1-1f12-4362-b966-c1f83e157443","dialogId":"5985a9bd-37dd-46d1-acdf-66804631cee3","leadId":"e18ab242-6f0e-447e-9fd6-1ecdf6680463","type":"lead","version":3,"recipientIds":["1053542526"],"text":"Гость согласовал заявку на проживание."}
```

Ошибки API возвращаются в виде `{error}`. `401 unauthorized` означает неподходящий ключ. `404 lead_not_found` и `dialog_not_found` означают отсутствие, истечение срока или чужую привязку. Возможные `409` — `stale_state`, `id_conflict`, `lead_pending`, `contact_required`, `lead_not_approved`, `lead_notice_conflict`, `contact_notice_pending`, `lead_status_changed`, `delivery_queue_full`. `503 lead_unavailable` означает неполную конфигурацию. Опрос статуса ограничен 60 запросами в минуту на диалог, другие операции — 20 каждая. Для нового уведомления без действующего разрешения транспорт возвращает `409 lead_contact_required`, при недоступности чтения — `503 lead_contact_unavailable`. Тайм-аут запроса n8n к транспорту для заявки должен учитывать оба запроса сайта и вызов Telegram, до 18 секунд.

После подтверждённого `failed` n8n может взять новый UUID уведомления через `approve`, указав текущий UUID в `replaceNotificationId`, и отправить новый запрос только для получателей с подтверждённым отказом. Учитывайте `retryAfter`. При `unknown` сначала сверьте доставку. Прежний UUID после замены больше не разрешает читать номер, а сохранённый результат прежней отправки доступен повторно.

Телефон хранится зашифрованным в отдельной таблице PostgreSQL до меньшего из сроков заявки и диалога. Сброс сессии, отмена, смена владельца или закрытие удаляют номер. Просроченный контакт недоступен сразу. Планировщик физически удаляет запись. Резервные копии PostgreSQL сохраняют определение таблицы без её строк. Уже доставленное личное сообщение остаётся в Telegram в соответствии с внешними правилами хранения. Обычный чат, консультации и срочный вызов продолжают работать без номера. В n8n пропускайте исходные контактные значения мимо журналов выполнений, памяти и служебного зеркала.

### Событийная обработка контактов AI‑05.3.2

Приём телефона в WEB, Telegram и Mini App записывает состояние контакта и событие в одной транзакции PostgreSQL. Отправка начинается в фоновом обработчике сайта, в том числе после перезапуска. Mini App публикует контакт как `channel:"telegram"`. Периодический опрос контактов в AI‑02 заменяется событийным входом v0.6.5.

```json
{
  "protocol": "1",
  "ingress": "contact",
  "channel": "web",
  "dialogId": "ab40f0ed-41e5-4ac1-a169-865dea499b83",
  "id": "68012265-400f-4edb-be2a-896de907f84d",
  "version": 1,
  "leadId": "e18ab242-6f0e-447e-9fd6-1ecdf6680463",
  "contact": "ready"
}
```

Сайт отправляет POST на `ASSISTANT_CONTACT_WEBHOOK_URL` с `Authorization: Bearer <ASSISTANT_N8N_WEBHOOK_KEY>` и `Idempotency-Key`, равным `id`. Для этого входа используется `Rublevka_Site_Webhook`. Поле `channel` принимает `web` или `telegram`, а `contact` — `ready` или `invalid`. Номер, исходный текст, `initData` и данные Telegram-профиля в событие не входят.

- `200` подтверждает завершение обработки, уже обработанный повтор или устаревшее событие. `400` и `409` завершают передачу с отказом. После `429`, `503`, временных серверных и сетевых ошибок сайт повторяет исходные байты с тем же `id`. Вход дедуплицирует по `dialogId + id` до уведомления. Для повторной попытки доставки уведомления используются действующие квитанции транспорта и тот же `notificationId`.
- Сайт даёт workflow до 125 секунд на HTTP-ответ при его лимите 120 секунд. При временной ошибке, потере ответа или перезапуске пауза до повтора учитывает 125-секундную удалённую блокировку. Серверный захват составляет 135 секунд. При валидном `Retry-After` после `429` или `503` ожидание может быть больше. События одной заявки идут последовательно. Максимум три попытки в пределах срока жизни заявки и диалога.
- Перед отправкой сайт сверяет заявку, состояние контакта, версию и владельца диалога. Отмена и удаление заявки удаляют её очередь. При выключении канала, сбросе или смене владельца действуют прежние правила закрытия контакта. Уже начатый запрос проверяет актуальность через действующий `lead/status` в n8n. Получение телефона транспортом требует отдельного ключа, версии, согласованной заявки и идентификатора уведомления.
- PostgreSQL хранит строки очереди `assistant_contact_deliveries` только до удаления исходной заявки. После завершения отправки тело удаляется из строки. Резервные копии исключают строки очереди и контактов, сохраняя их схему.

## Переменные окружения и локальная проверка

| Переменная | Назначение |
| --- | --- |
| `DATABASE_URL`, `CMS_ENABLED`, `SITE_URL` | Существующие настройки PostgreSQL, публичной CMS и канонического origin. |
| `EVENTS_ORIGINAL_ORIGIN` | Внутренний origin приложения афиши, локально `http://127.0.0.1:3271`. |
| `ASSISTANT_EVENTS_KEY` | Одинаковый секрет на основном сайте и в окружении афиши. |
| `EVENTS_ASSISTANT_MOUNTED` | Для процесса афиши `true`, если она опубликована под origin главного сайта. Скрипт разработки выставляет автоматически. |
| `ASSISTANT_KNOWLEDGE_KEY` | Серверный ключ API знаний. |
| `ASSISTANT_CHAT_ENABLED` | Второй ключ включения чата, по умолчанию `false`. Нужна также галочка в существующей панели `/admin/site/assistant`. |
| `ASSISTANT_N8N_WEBHOOK_URL` | Точный HTTPS URL webhook. HTTP для loopback допускается в разработке, редиректы запрещены. |
| `ASSISTANT_CONTACT_WEBHOOK_URL` | Точный HTTPS URL событийного входа контактов AI‑02 v0.6.5. HTTP для loopback допускается в разработке, редиректы запрещены. |
| `ASSISTANT_N8N_WEBHOOK_KEY`, `ASSISTANT_N8N_CALLBACK_KEY`, `ASSISTANT_OPERATOR_KEY` | Независимые секреты исходящего webhook, callback ИИ и оператора. |
| `ASSISTANT_RECEIPT_KEY` | Отдельный серверный ключ HMAC квитанций. Используйте 32 случайных байта в hex. Ключ хранится только на сайте и требуется для доступности WEB, Telegram и Mini App. |
| `ASSISTANT_RECEIPT_LEGACY_UNTIL`, `ASSISTANT_RECEIPT_LEGACY_KEY` | Переходные настройки для старых квитанций. Первая задаёт окончание проверки в ISO 8601 UTC. Вторая нужна, если при записи квитанций был настроен прежний ключ WEB/contact. [Процедура перехода](DEPLOYMENT.md#переход-квитанций-ai0535). |
| `ASSISTANT_RETENTION_HOURS` | От 1 до 168 часов, по умолчанию 24. |
| `ASSISTANT_TELEGRAM_ENABLED` | Флаг доступности Telegram в окружении. По умолчанию `false`. Включается вместе с отдельной настройкой панели. |
| `ASSISTANT_TELEGRAM_CLIENT_KEY`, `ASSISTANT_TELEGRAM_DELIVERY_KEY` | Независимые HMAC-ключи сайта и транспорта, минимум 32 символа. |

1. Запустите изолированную PostgreSQL по инструкции README. Выполните `npm run db:migrate` и при включении CMS — `npm run site:seed`. Администратор меняет настройки и приветствие в действующей панели. Изменения настроек журналируются.
2. Задайте локальный `SITE_URL`, отдельные тестовые ключи знаний и афиши и запустите `npm run dev -- --port 3270`. Проверьте ответы `GET /api/assistant/v1/events?from=2099-04-02&to=2099-04-02` и `GET /api/assistant/v1/accommodations` с bearer. Убедитесь, что браузер показывает недоступность чата при выключенной интеграции.
3. Выполните `npm run check` в корне. Для SQLite и браузерных сценариев выполните `npm --prefix events-original test` с браузерами Playwright, установленными для его версии. Mock n8n используется в автоматизированном тесте отправки.

Квитанции диалога хранят HMAC канонического запроса с префиксом версии `v2:`. При совпадении запроса с проверяемой старой квитанцией сайт обновляет отпечаток в транзакции диалога и сохраняет прежний результат обработки повтора. Изменённое содержимое с прежним ID даёт `409 id_conflict`. Срок действия квитанции совпадает со сроком действия диалога.

## Защищённый вход n8n AI‑05.3.4

Контракт для AI‑02 v0.6.6. Все публичные URL сохраняются на `https://n8n.n8n-qbit-group.ru`. Шлюз принимает POST по точным путям без query string.

| Публичный путь | Путь узла Webhook в n8n (без префикса `/webhook/`) | Заголовок у отправителя | Переменная шлюза |
|---|---|---|---|
| `/webhook/rublevka-ai02-site` | `rublevka-internal-ai02-site` | `Authorization: Bearer …` | `ASSISTANT_N8N_WEBHOOK_KEY` |
| `/webhook/rublevka-ai02-telegram` | `rublevka-internal-ai02-telegram` | `X-Telegram-Bot-Api-Secret-Token` | `RUBLEVKA_TELEGRAM_WEBHOOK_SECRET` |
| `/webhook/rublevka-ai02-mirror` | `rublevka-internal-ai02-mirror` | `Authorization: Bearer …` | `RUBLEVKA_MIRROR_WEBHOOK_KEY` |
| `/webhook/rublevka-ai02-consultation` | `rublevka-internal-ai02-consultation` | `Authorization: Bearer …` | `RUBLEVKA_CONSULTATION_WEBHOOK_KEY` |
| `/webhook/rublevka-ai02-miniapp` | `rublevka-internal-ai02-miniapp` | `Authorization: Bearer …` | `ASSISTANT_MINIAPP_WEBHOOK_KEY` |
| `/webhook/rublevka-ai02-contact` | `rublevka-internal-ai02-contact` | `Authorization: Bearer …` | `ASSISTANT_N8N_WEBHOOK_KEY` |

1. У шести внутренних Webhook выставить **HTTP Method = POST**, **Authentication = None**, **IP(s) Whitelist = `127.77.0.2`**. Служебный IP задаётся локальным прокси. Удалить проверки входящего Bearer и Telegram secret из веток после Webhook. Удалить регистрации шести прежних прямых путей. Прежние режимы ответа и прикладную валидацию оставить в узлах.
2. Полезная нагрузка передаётся исходными байтами (JSON UTF‑8 без сжатия, до 128 КиБ). Внутри доступны `Content-Type`, переданный `Idempotency-Key` и технические HTTP-заголовки, созданные шлюзом и прокси. Авторизация заканчивается на шлюзе. Для WEB, Mini App и контакта используйте прежние правила `Idempotency-Key`, проверки конверта и постоянной дедупликации. Зеркало и результаты консультации из самого n8n вызывают публичные HTTPS URL с соответствующими Credential типа Header Auth. Проверьте, что при ошибках этих HTTP Request в данных исполнения и журналах отсутствуют значения Credential.
3. Коды, тела ответов до 512 КиБ и `Retry-After` проходят обратно. Для неверного или отсутствующего секрета шлюз отвечает `403`. Для неизвестного пути — `404`, метода — `405`, неподдерживаемого типа или сжатия — `415`, превышения тела — `413`, перегрузки маршрута — `429`, транспортной ошибки — `502`, истечения ожидания шлюза — `504`. Шлюз выполняет одну передачу. Порядок повторов по прежнему контракту ведёт отправитель, дедупликацию выполняет AI‑02. Контактный вход подтверждает результат по завершении обработки. Окно для сайта остаётся 125 с, для шлюза 130 с, для локального прокси 135 с, для Traefik 140 с.

## Сведения, требующие подтверждения

- Правила, время заезда и выезда, FAQ и описание ресторана заполняются в существующем документе «Контакты». API читает их после публикации администратором. Пустые поля остаются пустыми, ресторан появляется в каталоге услуг после заполнения описания.
- Категории `room`, `cottage`, `bedrooms`, `family` сохраняют действующие ID для формы обращения. Пятая категория использует ID `modular`. Фото и параметры размещения берутся из опубликованной CMS. Карта содержит физические объекты, а однозначное сопоставление категорий документально не подтверждено.
- Идентификаторы Bnovo, доступность, тарифы и ссылки бронирования появятся после получения доступа и согласования контракта. Действующая форма обращения и используемый сайтом механизм бронирования сохраняются.
- Перед включением в production руководитель проекта проверяет транспорт и правила обработки персональных данных, включая окончательный срок хранения, временную cookie при первом обращении и дополнительное обезличивание свободного текста в n8n.

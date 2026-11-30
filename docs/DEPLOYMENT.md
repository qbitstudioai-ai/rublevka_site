# Развёртывание Rublevka Staging

Основная тестовая площадка проекта работает по адресу `https://rublevka.allqbit.ru`. GitHub хранит версии исходного кода. Шаблоны развёртывания находятся в `deploy/staging/`. Рабочая площадка `rublevka34.com` и отдельная афиша `meropriyatiya.allqbit.ru` обслуживаются независимо.

## Устройство

| Компонент | Размещение |
| --- | --- |
| Основной Next.js | Контейнер `rublevka-staging-site-1`. Единственный контейнер проекта на сети действующего прокси. |
| Афиша `events-original` | `rublevka-staging-events-1`. Основной сайт переписывает `/meropriyatiya/*` на внутреннее имя `events:3000`. |
| PostgreSQL | `rublevka-staging-db-1`. Данные CMS, технические таблицы ассистента и отдельная схема `rublevka_n8n`. |
| SQLite | Постоянный файл афиши. Снимки выполняются через SQLite Backup API. |
| HTTPS | Действующий Caddy обслуживает отдельный блок staging и автоматически выпускает и продлевает сертификат. |

У базы и афиши собственная внутренняя сеть Docker. Контейнеры проекта не публикуют порты на хост. Caddy обращается к основному контейнеру на существующей сети прокси, а основной сайт обращается к базе и афише на закрытой сети. Каталоги данных монтируются с хоста, поэтому чистка неиспользуемых Docker volumes их не удаляет.

| Путь | Назначение |
| --- | --- |
| `/opt/rublevka-staging/releases/<commit>` | Исходный код конкретной сборки из контролируемого архива Git. |
| `/opt/rublevka-staging/current` и `current-commit` | Ссылка на архив текущей версии и её точный SHA. |
| `/opt/rublevka-staging-data` | PostgreSQL, SQLite, загруженные CMS-медиа и медиа афиши. |
| `/opt/rublevka-staging-config` | Compose, эксплуатационные команды, настройки и секреты. Доступ только оператору сервера. |
| `/opt/rublevka-staging-backups` | Локальные резервные копии и контрольные суммы. |

Публичные страницы открываются без входа. Caddy выставляет `X-Robots-Tag`, `robots.txt` запрещает обход сайта, а приложение собирается с `SEO_INDEXING_ENABLED=false`. Обе административные панели требуют входа. Серверные маршруты ассистента используют свои ключи и подписи. Внутренний SQLite API закрыт на внешнем прокси. Данные доступа к административным панелям лежат в `reviewer-access` на сервере. Получать их нужно отдельным защищённым каналом.

## Первый запуск

1. Подготовить DNS A для staging-домена и убедиться в доступности портов 80 и 443 действующего Caddy. Установить файлы из `deploy/staging/` в закрытый каталог конфигурации. Предоставленный `03_setup.sql` скопировать туда отдельно с правами `0600`.
2. Запустить `bootstrap.sh ДОМЕН ПОЛНЫЙ_СОГЛАСОВАННЫЙ_SHA ПУТЬ_К_03_setup.sql`. Команда создаёт секреты, изолированную PostgreSQL и роли, применяет SQL и Drizzle, устанавливает опубликованный контент из репозитория и создаёт администратора. Начальный каталог SQLite наполняется из `events-original/db/public-catalog.json`.
3. Выполнить `configure-proxy.sh`. Скрипт пробует конфигурацию Caddy до reload, меняет только блок staging и откатывает перезагрузку при ошибке. Проверить HTTPS и переадресацию HTTP. Установить и включить `rublevka-staging-backup.timer` с одноимённым service из комплекта.
4. Выполнить `smoke.sh`, проверить открытие публичных страниц без входа и провести первую проверку восстановления.

Разрешённый для этой установки контент берётся из утверждённого коммита. Данные действующей афиши и локальные SQLite, учётные записи, платежи, registrations и секреты в архив не включаются. Отдельный перенос опубликованных редакций и загрузок CMS требует проверенного экспортного набора. Для SQLite дополняющий перенос выполняется через согласованный snapshot и проверку содержимого, включая принадлежность файлов.

## Обновление и откат

Разрабатывайте и проверяйте изменения локально, затем публикуйте их в GitHub. Инфраструктурные изменения выполняйте непосредственно на сервере в пределах проекта. Для обновления приложений руководитель утверждает полный SHA из GitHub, после чего оператор запускает на сервере:

```bash
/opt/rublevka-staging-config/release.sh СОГЛАСОВАННЫЙ_ПОЛНЫЙ_SHA
/opt/rublevka-staging-config/smoke.sh
```

Скрипт проверяет наличие коммита на GitHub и собирает оба образа до переключения. Для новой версии сохраняет резервную копию действующей, применяет миграции и выполняет проверку маршрутов и API. Инициализация контента выполняется только при первом запуске. Права приложения после миграции ограничиваются таблицами CMS и ассистента. Исходники на сервере не редактируются. Падение сборки оставляет старые контейнеры в работе. Если проверка после переключения не прошла, скрипт пробует поднять сохранённые предыдущие образы. Если они недоступны, оператор запускает release.sh с предыдущим SHA.

Для отката, совместимого со схемой данных, разверните точный предыдущий SHA тем же скриптом. Проверьте совместимость миграций до запуска. Для несовместимой миграции запланируйте паузу записи до предрелизного снимка и отдельное окно восстановления. Обычный backup снимает базы и медиа последовательно, поэтому при конкурентной записи снимок может потребовать проверки ссылок. В этом случае записи после создания снимка требуют отдельного решения о переносе. План чистки Docker на узле может удалить неиспользуемые образы. Скрипт умеет пересобрать предыдущую версию из GitHub.

Домен задаётся через `SITE_URL` и `APP_URL`, причём `APP_URL` содержит origin без `/meropriyatiya`. Укажите новый домен в конфигурации, пересоберите текущий согласованный SHA через `release.sh` и примените новый блок Caddy через `configure-proxy.sh`. Проверьте HTTPS, canonical и ссылки афиши.

## Резервное копирование и восстановление

`rublevka-staging-backup.timer` запускает ежедневный backup в 04:20 по часам сервера с задержкой до двух минут. `backup.sh` сохраняет дамп PostgreSQL и роли, SQLite snapshot, медиа, закрытую конфигурацию и SHA релиза. Снимок получает контрольные суммы. Локальные копии старше 14 дней очищаются автоматически. Статус смотрят в журнале `rublevka-staging-backup.service`. Защищённая копия вне этого узла требует отдельного получателя и его политики хранения.

```bash
/opt/rublevka-staging-config/backup.sh
/opt/rublevka-staging-config/verify-backup.sh /opt/rublevka-staging-backups/КАТАЛОГ_СНИМКА
systemctl list-timers rublevka-staging-backup.timer
journalctl -u rublevka-staging-backup.service -n 30
```

Проверка загружает дамп во временную отдельную базу, сверяет контрольные суммы, проверяет SQLite и ищет в архиве загруженные файлы, на которые ссылаются снимки баз. Для рабочего восстановления сначала проверьте снимок, затем остановите только контейнеры сайта и афиши. Заархивируйте текущее состояние до изменений. На новом узле создайте изолированный экземпляр PostgreSQL с ролью `rublevka_bootstrap`. При импорте `postgres-roles.sql` пропустите только `CREATE ROLE rublevka_bootstrap;`, существующие роли базы никого другого не должны затрагиваться. Восстановите дамп в новый экземпляр с `pg_restore --create --exit-on-error -d postgres`, чтобы восстановить имя базы, владельца и права CONNECT. На существующем узле лучше сначала импортировать в отдельную пустую базу, проверить её и выполнить контролируемое переключение. Извлеките архив медиа и конфигурации с числовыми UID/GID, восстановите секреты с исходными правами и проверьте доступ записи контейнерного UID 1000 к медиа. Восстановите SQLite в пустой каталог афиши без прежних WAL/SHM-файлов. Поставьте отметки инициализации CMS и SQLite, затем соберите SHA из файла `commit`, поднимите контейнеры и запустите `smoke.sh`.

## Окружение и доступ n8n

| Настройки | Где хранятся |
| --- | --- |
| `SITE_URL`, `SEO_INDEXING_ENABLED`, `CMS_ENABLED`, `CMS_MEDIA_DIR`, `DATABASE_URL`, `SITE_ADMIN_SESSION_SECRET`, `EVENTS_ORIGINAL_ORIGIN` | `site.env` |
| `APP_URL`, `EVENTS_ASSISTANT_MOUNTED`, `ASSISTANT_EVENTS_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` | `events.env` |
| `ASSISTANT_CHAT_ENABLED`, `ASSISTANT_KNOWLEDGE_KEY`, `ASSISTANT_EVENTS_KEY`, `ASSISTANT_N8N_WEBHOOK_URL`, `ASSISTANT_N8N_WEBHOOK_KEY`, `ASSISTANT_N8N_CALLBACK_KEY`, `ASSISTANT_OPERATOR_KEY`, `ASSISTANT_RETENTION_HOURS` | `site.env` |
| Учётные данные миграций, bootstrap и роли workflow | Раздельные файлы `migration.env`, `postgres.env`, `n8n-db.env`. |

Миграции выполняет отдельный владелец БД. Роль `rublevka_n8n` может читать, добавлять, обновлять и удалять строки только в `rublevka_n8n.receipts` и `rublevka_n8n.routes`. Доступ к таблицам приложения и создание объектов запрещены. `03_setup.sql` применяется при первоначальной настройке схемы.

### Credential для PostgreSQL

В `https://n8n.n8n-qbit-group.ru` выберите credential **Postgres** для узла **Postgres** и заполните поля ниже после согласования доступа к n8n.

| Поле | Значение |
| --- | --- |
| Host / Port | `127.0.0.1` / `15432` со стороны SSH-сервера |
| Database / User | `rublevka` / `rublevka_n8n` |
| Password | `RUBLEVKA_N8N_PASSWORD` из закрытого серверного `n8n-db.env` |
| SSL / Ignore SSL Issues | `Disable` / выключено. Межсерверный трафик шифрует SSH. |
| SSH Tunnel / SSH Authenticate with | включено / `Private Key` |
| SSH Host / SSH Port / SSH User | `72.56.6.85` / `22` / `rublevka-n8n` |
| Private Key / Passphrase | Выделенный ключ Ed25519. Если ключ создан без парольной фразы, оставьте Passphrase пустым. |

Если в старой версии n8n отображается поле **SSH Postgres Port**, укажите свободный локальный порт на стороне n8n. При пробном SQL-запросе указывайте полные имена таблиц, например `SELECT count(*) FROM rublevka_n8n.receipts`. Версию n8n и соединение из его среды проверяет администратор n8n. [Реализация туннеля в n8n](https://github.com/n8n-io/n8n/blob/n8n%402.41.4/packages/nodes-base/nodes/Postgres/transport/index.ts#L135-L169)

SSH разрешает выделенному пользователю вход по ключу и только локальную переадресацию на `127.0.0.1:15432`. Оболочка, команды и обратный проброс отключены. `rublevka-staging-pg.socket` запускается при загрузке узла. Одноимённый шаблон `rublevka-staging-pg@.service` для каждого соединения получает текущий адрес `rublevka-staging-db-1` в `rublevka-staging_private` и проксирует к его `5432`. PostgreSQL staging не публикует порт Docker. Существующий порт другого проекта на общем узле к этой схеме не относится.

Скрипт `pg-tunnel-proxy.py` хранится в закрытом каталоге конфигурации staging. Для восстановления на другом узле сохраните также системные файлы `rublevka-staging-pg.socket`, `rublevka-staging-pg@.service`, SSH-правило `/etc/ssh/rublevka-staging-tunnel.conf` и публичный ключ пользователя. Подключите SSH-правило в конце `sshd_config`, выполните `sshd -t` перед перечитыванием конфигурации и включите сокет командой `systemctl enable --now rublevka-staging-pg.socket` после `systemctl daemon-reload`.

### API сайта и передача секретов

- Базовый URL `https://rublevka.allqbit.ru/api/assistant/v1`. Для API знаний n8n передаёт `ASSISTANT_KNOWLEDGE_KEY` как Bearer. На staging сайт доступен без общей HTTP Basic Auth. Панели требуют собственный вход.
- Транспорт по запросу n8n отправляет `POST /callback` и `POST /consultation/deliver` с подписью HMAC на `ASSISTANT_N8N_CALLBACK_KEY`. Для `POST /callback/staff`, `/operator`, `/dialog/state`, `/dialog/memory`, `/dialog/topic` и `/consultation/result` транспорт использует `ASSISTANT_OPERATOR_KEY`.
- Исходящий webhook сайта получит точный HTTPS-адрес из `ASSISTANT_N8N_WEBHOOK_URL` после согласования и создания маршрута в n8n. Сайт передаст `ASSISTANT_N8N_WEBHOOK_KEY` как Bearer. Сейчас URL не задан, ассистент выключен.
- Оператор staging передаёт пароль PostgreSQL и необходимые ключи из закрытых серверных файлов через менеджер секретов или иной согласованный защищённый канал. Администратор n8n импортирует выделенный приватный ключ напрямую в Credentials или передаёт оператору публичный ключ пары, созданной на стороне n8n. В Git попадают только имена настроек. Подлинные уведомления и платежи в staging не используются.

См. [протокол проверки ассистента](ASSISTANT_API.md) и [документацию модуля афиши](../events-original/DEPLOYMENT.md).

### AI-03.2. Окружение workflow «Рублевки»

На 29 ноября 2026 года общий экземпляр `https://n8n.n8n-qbit-group.ru` работает на n8n 2.49.7. Docker Compose находится в `/opt/n8n_Hermes/docker-compose.yml`, отдельные env-файлы не обнаружены. Контейнер `n8n_Hermes` использует SQLite и каталог `/opt/n8n_Hermes/data`, смонтированный в `/home/node/.n8n`. HTTPS обслуживает Traefik. В экземпляре один личный проект, 42 workflow, из них 4 активных. Оба основных workflow «Рублевки» неактивны, в n8n их вебхуки не зарегистрированы.

`N8N_RUNNERS_MODE` не задан, используется внутренний runner. На общем экземпляре для `NODE_FUNCTION_ALLOW_BUILTIN` и `NODE_FUNCTION_ALLOW_EXTERNAL` уже стоит `*`. `N8N_BLOCK_ENV_ACCESS_IN_NODE` не задан, поэтому `$env` заблокирован. Значение `false` открыло бы окружение всем workflow экземпляра. AI-03.3 утверждает общий n8n с закрытым транспортом и Credentials. Решение о втором экземпляре отменено. [Код n8n 2.49.7](https://github.com/n8n-io/n8n/blob/n8n%402.49.7/packages/workflow/src/workflow-data-proxy-env-provider.ts#L11-L22)

В копии n8n 2.49.7 без рабочих данных внутренний Code runner загрузил `crypto` и `url` при явном списке разрешённых модулей. HMAC SHA256 совпал с контрольным значением. Code и HTTP Request увидели синтетическую переменную только при `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`. Из общего контейнера n8n API знаний вернул `200` с действующим ключом и `401` без него.

По метаданным экземпляра подтверждено наличие `Rublevka_PostgreSQL`, `Rublevka_OpenAI`, `Rublevka_Telegram`, `Rublevka_Client_to_Service` и `Rublevka_Telegram_Webhook`. 29 ноября `Rublevka PostgreSQL TEST` повторно прошёл через настроенный SSH-туннель в изолированном CLI. Выполнен только запрос на чтение. Служебный workflow привязан к `Rublevka_PostgreSQL`. Три PostgreSQL-узла клиентского workflow привязаны к другому Credential. Руководитель проекта должен проверить и согласовать эти привязки до интеграционного тестирования.

#### Резервная копия и восстановление n8n

На общем сервере обнаружены локальные копии от 27 ноября 2026 года. Автоматическое расписание резервирования n8n требует подтверждения. 29 ноября сохранена отдельная копия Compose, конфигурации с ключом шифрования и SQLite без остановки экземпляра. Проверены `PRAGMA integrity_check` и контрольные суммы, в снимке 42 workflow и 34 Credentials. Для полной резервной копии включить также остальные постоянные данные и подключённые env-файлы при их наличии. Для SQLite без остановки использовать SQLite Backup API. Хранить копию в закрытом каталоге с правами `0700`, файлы с секретами — `0600`.

Для проверки восстановления создать отдельный Compose-проект с уникальными именами контейнеров и отдельной сетью. Направить все монтирования на копии постоянных данных, в том числе SQLite и `.n8n/config` с исходным ключом шифрования. Восстановить env-файлы и сохранить владельцев и режимы файлов. Запустить копию без рабочих маршрутов Traefik, публичных портов и доступа к внешним системам, чтобы активные в снимке workflow не отправляли запросы. После согласования окна переключения остановить исходный экземпляр перед заменой данных и сохранить его файлы для отката. Проверить HTTPS `/healthz`, метаданные Credentials, состав активных workflow и работу согласованных сценариев. [Резервное копирование n8n](https://docs.n8n.io/deploy/host-n8n/keep-n8n-running/backup-and-restore)

### AI-03.3. Rublevka Transport

Транспорт использует исходный `transport.mjs` из `rublevka_AI02_TEST_v0.2.zip`. Compose-проект `rublevka-transport` работает в закрытом каталоге `/opt/rublevka-transport` с правами `0700`. У `compose.yml` и `transport.env` права `0600`. В Compose закреплён дайджест Node.js 22.23.5. Контейнер работает с UID/GID 1000, монтирует только исходник для чтения и имеет лимиты 0,5 CPU, 128 МиБ RAM и 64 PID. Корневая файловая система доступна только для чтения, все capabilities сняты. Docker socket и данные n8n не монтируются.

Из `n8n_Hermes` используется `http://rublevka-transport:8080`. Выделенная bridge-сеть `rublevka_transport` подключает только общий n8n и транспорт, который обращается к сайту и Telegram по HTTPS. Порт хоста и маршруты Traefik отсутствуют. Транспорт ограничивает пути сайта и методы Telegram. Проверка группы для `answerCallbackQuery` остаётся в служебном workflow, поскольку метод принимает идентификатор callback. Доступ к отдельным Header Auth Credentials выдаётся доверенным редакторам.

Работающий `n8n_Hermes` подключён командой `docker network connect --gw-priority=-1 rublevka_transport n8n_Hermes`. В `/opt/n8n_Hermes/docker-compose.yml` та же внешняя сеть добавлена с `gw_priority: -1` для будущего пересоздания. Текущие сети, шлюз, время запуска, глобальные настройки безопасности и число активных workflow сохранены. [Docker Compose](https://docs.docker.com/reference/compose-file/container-spec/#gw_priority)

30 ноября 2026 года рабочий контейнер запущен. Telegram `getMe` подтвердил числовой ID бота `9241329072`. Из рабочего n8n получен `200` на `/healthz`. Запрос из соседней bridge-сети заблокирован. Сайт принял HMAC обоих типов и ответил `503 chat_unavailable` при выключенном ассистенте. С неверной подписью сайт вернул `401`. Транспорт вернул `401` без Bearer и с Bearer другой роли, `404` для неизвестного маршрута. Из n8n проверено API знаний по HTTPS, из транспорта — доступность HTTPS сайта и Telegram. Telegram webhook не регистрировался. Workflow и ассистент проекта выключены.

После перезапуска только транспорта его `/healthz` снова вернул `200` из n8n. В журнале транспорта значения секретов не обнаружены. Общий n8n сохранил ID и время запуска контейнера, ответил `200` на собственный `/healthz` и сохранил четыре активных workflow.

#### Получение ключей

| Ключ | Закрытый источник | Header Auth Credential |
| --- | --- | --- |
| `ASSISTANT_N8N_WEBHOOK_KEY` | Сервер сайта, `/opt/rublevka-staging-config/site.env` | `Rublevka_Site_Webhook` |
| `ASSISTANT_KNOWLEDGE_KEY` | Сервер сайта, `/opt/rublevka-staging-config/site.env` | `Rublevka_Knowledge` |
| `TRANSPORT_OPERATOR_TOKEN` | Сервер n8n, `/opt/rublevka-transport/transport.env` | `Rublevka_Transport_Operator` |
| `TRANSPORT_CALLBACK_TOKEN` | Сервер n8n, `/opt/rublevka-transport/transport.env` | `Rublevka_Transport_Callback` |
| `TRANSPORT_TELEGRAM_TOKEN` | Сервер n8n, `/opt/rublevka-transport/transport.env` | `Rublevka_Transport_Telegram` |

Через доверенную SSH-сессию без записи терминала укажите имя `key` и путь `file` из одной строки таблицы. Получите одно значение и перенесите его напрямую в Credential или менеджер секретов.

```bash
awk -v key="$key" 'index($0,key "=")==1 { print substr($0,length(key)+2); found=1; exit } END { if (!found) exit 1 }' "$file"
```

В PowerShell можно передать значение по SSH сразу в локальный буфер обмена без вывода на экран. Перед этим отключите историю и синхронизацию буфера обмена. Ниже пример для `Rublevka_Knowledge`. Для остальных Credentials подставьте сервер, имя ключа и путь из соответствующей строки таблицы.

```powershell
$credentialValue = ssh -T root@72.56.6.85 "sed -n 's/^ASSISTANT_KNOWLEDGE_KEY=//p' /opt/rublevka-staging-config/site.env"
if ($LASTEXITCODE -ne 0 -or @($credentialValue).Count -ne 1 -or -not $credentialValue) {
    throw 'Не удалось получить одно значение Credential по SSH'
}
Set-Clipboard -Value ("Bearer " + $credentialValue)
Remove-Variable credentialValue
```

Вставьте значение в поле Value нужного Credential. Сразу после вставки очистите буфер командой `Set-Clipboard -Value ""`.

Header Auth использует заголовок `Authorization` и значение `Bearer <секрет>`. На диске ключи хранятся без Bearer. `transport.env` подключается только к транспорту. В нём сохранены действующие `ASSISTANT_OPERATOR_KEY` и `ASSISTANT_N8N_CALLBACK_KEY`, `RUBLEVKA_SITE_ORIGIN` и `RUBLEVKA_TELEGRAM_GROUP_ID`. При первичном запуске владелец передал `RUBLEVKA_TELEGRAM_BOT_TOKEN` через закрытый файл с правами `0600` на сервере n8n. Токен перенесён в `transport.env` без вывода в терминал. Одноразовый файл удалён после проверки. OpenAI использует существующий Credential n8n. Значения не передаются через Git, чат или JSON workflow.

#### Проверка, восстановление и смена домена

1. Перед изменениями сохранить оба Compose и каталог транспорта, включая `transport.env`, в закрытой копии с правами `0700` для каталога и `0600` для файлов. Исходный Compose общего n8n сохранён в `/root/rublevka-transport-before-20261130T024621Z-zW3Z0oHx`. В том же каталоге после проверки рабочего транспорта сохранён `rublevka-transport-verified.tgz` с проверенной контрольной суммой. SQLite и ключ шифрования n8n резервируются по инструкции выше.
2. При восстановлении создать внешнюю сеть командой `docker network create --driver bridge rublevka_transport`, если её нет, и подключить работающий n8n командой выше. Для пересоздания n8n действует сохранённый Compose. Восстановить каталог транспорта, права `0444` на `transport.mjs` для чтения из контейнера и `0600` на `transport.env`. Проверить `docker compose -f /opt/rublevka-transport/compose.yml config --quiet`. Поднять только транспорт через `docker compose -f /opt/rublevka-transport/compose.yml up -d --wait`.
3. Из n8n проверить `GET /healthz` и `POST /v1/site/operator/dialog/state` с синтетическим UUID. Ожидаются `401` без токена или с токеном другой роли и `503 chat_unavailable` с корректной подписью при выключенном чате. Для неизвестного пути транспорт должен вернуть `404`. Для `getMe` прочитать токен из окружения выделенного контейнера внутри процесса Node.js. Зафиксировать только числовой ID. URL с токеном не передавать в аргументах команды и не журналировать. Для полного отката выполнить `docker compose -f /opt/rublevka-transport/compose.yml down`, отключить добавленный endpoint n8n, восстановить исходный Compose n8n и удалить пустую сеть.
4. При смене домена сайта обновить в `transport.env` значение `RUBLEVKA_SITE_ORIGIN`. Пересоздать только транспорт через `docker compose -f /opt/rublevka-transport/compose.yml up -d --force-recreate --wait`. В рамках согласованной интеграции обновить `siteOrigin` в конфигурационных узлах обоих workflow и сверить API знаний и допустимые домены Credentials. Повторить проверки HTTPS и HMAC. При смене домена n8n сверить webhook URL для последующей настройки. Внутреннее DNS-имя транспорта сохраняется.

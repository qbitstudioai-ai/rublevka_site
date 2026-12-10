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

CMS-01 дополняет четырёхкатегорийные редакции проживания при чтении. Сохранение черновика или публикация записывает расширенный JSON с пятью карточками. Для возврата к сборке, которая читает только четыре категории, используйте [откат после записи CMS-01](#откат-после-записи-cms-01).

Выпуск CMS-02 добавляет описание и галерею в существующие JSON-редакции проживания. SQL-миграция не требуется. После записи этих полей при переходе на прежнюю сборку сохраните снимок всех редакций и закройте запись в CMS на время отката. Редактор прежней сборки при сохранении удаляет незнакомые поля. Для доставки новых ссылок «Подробнее» установите `deploy/transport/transport.mjs` из того же согласованного SHA перед переключением сайта. Обновлённый транспорт принимает прежние и новые ссылки, поэтому он совместим с обоими выпусками сайта.

Переезд на другой домен описан в разделе [Смена публичного домена](#смена-публичного-домена).

### Откат после записи CMS-01

Если согласованная сборка отката читает пять карточек во всех трёх редакциях, выполните обычный `release.sh` и `smoke.sh`. Следующая процедура нужна для возврата к сборке **до CMS-01**. Она временно оставляет в рабочем каталоге четыре категории и позволяет вернуть полную редакцию владельца из снимка, сделанного непосредственно перед откатом.

1. Согласуйте точный SHA отката и окно обслуживания. Сохраните текущий SHA из `current-commit` как точку возврата. В staging-блоке Caddy перед `route` добавьте `@cmsMaintenance path /admin/site /admin/site/*`, а внутри `route` перед обработчиками `handle` добавьте `respond @cmsMaintenance 503`. Примените конфигурацию по штатному регламенту и проверьте, что GET на `/admin/site` и POST на `/admin/site/prozhivanie` получают 503. Приостановите другие операции записи в CMS и остановите только контейнер сайта командой `docker compose -f /opt/rublevka-staging-config/compose.yml stop site` с экспортированным текущим `RUBLEVKA_RELEASE`. Блокировку административных маршрутов держите до возврата пяти категорий.
2. При остановленном сайте выполните `backup.sh` и `verify-backup.sh` для полученного снимка. Сохраните место снимка в журнале обслуживания и закрепите копию в закрытом хранилище на весь период отката. Этот снимок содержит PostgreSQL, файлы медиатеки и конфигурацию. Оставьте файлы и документы медиатеки на месте, включая файлы черновиков.
3. Возьмите `deploy/staging/cms-01-rollback.sql` из согласованного коммита CMS-01.1 и сохраните в закрытом каталоге конфигурации. Сделайте точный экспорт строки проживания. Формат файла — PostgreSQL COPY, он используется без редактирования при обоих переключениях.

   ```bash
   set -euo pipefail
   umask 077
   config=/opt/rublevka-staging-config
   export RUBLEVKA_RELEASE="$(cat /opt/rublevka-staging/current-commit)"
   rollback_dir=$(mktemp -d "$config/cms-01.XXXXXXXX")
   printf '%s\n' "$RUBLEVKA_RELEASE" > "$rollback_dir/return-commit"
   cms_sql() {
     docker compose -f "$config/compose.yml" exec -T db \
       psql -X -v ON_ERROR_STOP=1 -U rublevka_bootstrap -d rublevka "$@"
   }
   cms_sql -q -c "SET TIME ZONE 'UTC'" \
     -c "COPY (SELECT to_jsonb(d) FROM public.cms_site_documents d WHERE key = 'prozhivanie') TO STDOUT" \
     < /dev/null > "$rollback_dir/prozhivanie.copy"
   test "$(wc -l < "$rollback_dir/prozhivanie.copy")" -eq 1
   (cd "$rollback_dir" && sha256sum prozhivanie.copy return-commit > SHA256SUMS)

   cms_switch() (
     flock -w 120 9 || exit 1
     (cd "$rollback_dir" && sha256sum --check SHA256SUMS) || return
     {
       printf '%s\n' 'CREATE TEMP TABLE cms01_archive (document jsonb);' \
         'COPY cms01_archive FROM STDIN;'
       cat "$rollback_dir/prozhivanie.copy"
       printf '%s\n' '\.'
       cat "$config/cms-01-rollback.sql"
     } | cms_sql -v restore="$1"
   ) 9>/run/lock/rublevka-staging.lock
   ```

4. Сначала отрепетируйте `cms_switch false` и `cms_switch true` на отдельной восстановленной копии базы, сменив цель `cms_sql` на эту копию. Сверьте, что старая сборка читает каталог, а обратное переключение возвращает все три редакции, тексты, ссылки на фото и состояние документа. На staging при закрытой админ-панели и остановленном сайте выполните `cms_switch false`, затем штатные `release.sh <согласованный SHA до CMS-01>` и `smoke.sh`. SQL одной транзакцией готовит только строку «Проживание» и прекращает операцию, если она изменилась после экспорта. Проверьте страницу проживания и четыре категории через API. При ошибке оставьте админ-панель закрытой и переходите к возврату полной редакции.
5. Для возврата остановите контейнер сайта, снова проверьте контрольные суммы и выполните `cms_switch true` с тем же каталогом снимка. Если временная строка изменилась, SQL завершится ошибкой и сохранит обе версии. Экспортируйте текущую строку отдельно и согласуйте с владельцем перенос расхождений на копии базы перед повторной попыткой. После успешного возврата выполните `release.sh` с SHA из `return-commit` либо с более новым согласованным SHA, который читает пять категорий. Выполните `smoke.sh`, сравните экспорт строки с `prozhivanie.copy` и проверьте доступность файлов и черновика. После этого откройте админ-панель. Данные афиши, остальные документы CMS и настройки интеграций остаются в текущей базе.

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
| `ASSISTANT_CHAT_ENABLED`, `ASSISTANT_KNOWLEDGE_KEY`, `ASSISTANT_EVENTS_KEY`, `ASSISTANT_N8N_WEBHOOK_URL`, `ASSISTANT_N8N_WEBHOOK_KEY`, `ASSISTANT_N8N_CALLBACK_KEY`, `ASSISTANT_OPERATOR_KEY`, `ASSISTANT_RECEIPT_KEY`, `ASSISTANT_RETENTION_HOURS` | `site.env` |
| `ASSISTANT_TELEGRAM_ENABLED`, `ASSISTANT_TELEGRAM_CLIENT_KEY`, `ASSISTANT_TELEGRAM_DELIVERY_KEY` | `site.env`. Значения HMAC-ключей совпадают с закрытым `transport.env`. |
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
- На этапе первичной настройки AI-03.1 исходящий webhook и чат были выключены. URL исходящего webhook задаётся через `ASSISTANT_N8N_WEBHOOK_URL`. Сайт передаёт `ASSISTANT_N8N_WEBHOOK_KEY` как Bearer.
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

## AI‑05.1. Личный Telegram-канал гостей

Внешний операторский контракт транспорта сохраняется. `GET /healthz` отвечает прежним `{"ok":true}`. Приватный worker запускается с `TRANSPORT_GUEST_WORKER=true`. Исходное значение — `false`. [Контракт и примеры JSON](ASSISTANT_API.md#клиентский-telegram-ai051)

| Где | Настройка или Credential | Назначение |
| --- | --- | --- |
| Staging, `site.env` | `ASSISTANT_TELEGRAM_ENABLED=false` | Серверный флаг по умолчанию |
| Сайт и транспорт | `ASSISTANT_TELEGRAM_CLIENT_KEY`, `ASSISTANT_TELEGRAM_DELIVERY_KEY` | Независимые HMAC-ключи для входа и доставки. Генерируются случайно, минимум 32 символа. n8n не получает их |
| Транспорт, `transport.env` | `TRANSPORT_GUEST_TOKEN` | Случайный bearer из 43–128 символов base64url, независимый от остальных ключей |
| Транспорт, `transport.env` | `TRANSPORT_GUEST_WORKER=false` | Переключатель фоновой доставки |
| n8n, новый Header Auth | `Rublevka_Transport_Guest` | `Authorization: Bearer <TRANSPORT_GUEST_TOKEN>`. Подключает руководитель проекта |
| n8n, вход Telegram | Секрет подтверждения webhook | Владелец и руководитель согласуют входной секрет и его безопасное хранение |
| n8n, существующие Credentials | `Rublevka_Transport_Operator`, `Rublevka_Transport_Callback`, `Rublevka_Transport_Telegram`, `Rublevka_PostgreSQL`, knowledge Header Auth и OpenAI | Действующие служебная группа, callback, дедупликация, знания и модель |

Бот продолжает использовать `RUBLEVKA_TELEGRAM_BOT_TOKEN` и `RUBLEVKA_TELEGRAM_GROUP_ID` действующего транспорта. Секреты передаются через закрытые файлы или менеджер секретов. Роли PostgreSQL у n8n и прямой доступ к данным приложения сохраняют прежние границы. `permissions.sql` уже выдаёт приложению права на новые таблицы с префиксом `assistant_`.

### Обновление с выключенным каналом

1. После согласования полного SHA сверить действующий SHA staging и доступность виджета через `POST /api/assistant/v1/chat/session` с заголовком `X-Assistant-Client: browser` и телом `{}`. Передать полученное `available` в окружении команды релиза как `STAGING_EXPECT_CHAT_AVAILABLE`. Сохранить резервную копию staging и закрытую копию каталога `/opt/rublevka-transport`. Проверить контрольные суммы. `release.sh` дополнительно снимает копию перед миграциями при смене SHA.
2. Установить `smoke.sh` согласованного SHA. Добавить новые настройки в закрытые env-файлы. Оставить оба флага `false` и Telegram выключенным в панели. Выполнить `release.sh` по [регламенту обновления](#обновление-и-откат). Миграция добавляет поля и таблицу с сохранением браузерных диалогов, истории, настроек и идентификаторов.
3. Из того же SHA установить `deploy/transport/transport.mjs` как `/opt/rublevka-transport/transport.mjs` с правами `0444`. Проверить `docker compose … config --quiet` и пересоздать контейнер транспорта с `up -d --force-recreate --wait`. Выполнить прежние проверки `/healthz`, оператора, callback и ограничения служебной группы.
4. Проверить публичные маршруты, афишу, состояние виджета, операторское API и подписанный Telegram settings с ожидаемым `available:false`. С тестовым `Rublevka_Transport_Guest` проверить `POST /v1/guest/health` и `settings`, а также отказ без авторизации. Проверить закрытие `claim`, `start` и `ack` для гостевого bearer.
5. Установить `rublevka-staging-assistant-cleanup.service` и одноимённый таймер из `deploy/staging` в `/etc/systemd/system`. Выполнить `systemctl daemon-reload` и `systemctl enable --now rublevka-staging-assistant-cleanup.timer`. Проверить ручной запуск service и следующий запуск таймера. Сервис раз в час вызывает `npm run assistant:cleanup` в действующем контейнере сайта под блокировкой релиза. При откате на старый SHA, у которого нет скрипта очистки, отключить таймер.

### Активация и откат канала

1. После установки руководитель и владелец подключают подтверждённый вход личных updates. Для проверки включить worker транспорта, `ASSISTANT_TELEGRAM_ENABLED` сайта и галочку Telegram в `/admin/site/assistant`. После изменения env пересоздать только соответствующие контейнеры.
2. Проверить `available:true` и `lastPoll`. В тестовом чате проверить ответ и карточку, повтор одного update и сохранённый диалог. Проверить тему в действующей служебной группе, зеркало, консультацию, срочную передачу менеджеру, перехват, ответ сотрудника, возврат и закрытие. Сопоставлять по `dialogId`, версии и `event.id`.
3. Для отключения снять галочку Telegram, затем при необходимости выключить флаги окружения и пересоздать соответствующий контейнер. Интерфейс сайта и служебная группа продолжают работать. Для отката исходников восстановить закрытую копию транспорта и пересоздать его. Перед возвратом сайта на предыдущий утверждённый SHA восстановить совместимый с ним `smoke.sh` из предрелизного снимка конфигурации, затем запустить `release.sh` и выполнить smoke. Аддитивную схему PostgreSQL можно оставить на месте. Восстановление предрелизного снимка применяется по общему регламенту при повреждении данных.

### Получение Credential Rublevka_Transport_Guest

Отключите историю и синхронизацию буфера обмена Windows. Выполните в локальном доверенном PowerShell с доступом по SSH к серверу транспорта.

```powershell
$guestCredentialValue = ssh -o StrictHostKeyChecking=yes -T root@n8n.n8n-qbit-group.ru "sed -n 's/^TRANSPORT_GUEST_TOKEN=//p' /opt/rublevka-transport/transport.env"
if ($LASTEXITCODE -ne 0 -or @($guestCredentialValue).Count -ne 1 -or $guestCredentialValue -cnotmatch '^[A-Za-z0-9_-]{43,128}$') {
    Remove-Variable guestCredentialValue -ErrorAction SilentlyContinue
    throw 'Не удалось получить значение TRANSPORT_GUEST_TOKEN'
}
Set-Clipboard -Value ("Bearer " + $guestCredentialValue)
Remove-Variable guestCredentialValue
```

Создайте в n8n Credential типа **Header Auth** с именем **Rublevka_Transport_Guest**. В поле **Name** укажите `Authorization`. В поле **Value** вставьте буфер, который уже содержит префикс `Bearer`. Сразу после сохранения очистите буфер командой `Set-Clipboard -Value ""`.

### Развёртывание AI‑05.1 на staging

1 декабря 2026 года на `rublevka.allqbit.ru` развёрнут согласованный SHA `5985a9bd37dd46d1ecdf66804631cee306341938` из `feat/assistant-ai-01`. PostgreSQL применил миграцию `0007_assistant_telegram`. Перед релизом проверены контрольные суммы копий сайта и транспорта и пробное восстановление данных staging. Транспорт обновлён из того же SHA. Часовой таймер очистки включён, ручной запуск завершился с кодом 0.

Smoke подтвердил публичные страницы, афишу, API знаний и доступность виджета. Виджет проверен в браузере на ширинах 1440 и 390 пикселей. На синтетическом веб-диалоге проверены консультация, память, перехват, ответ сотрудника, возврат управления и закрытие. Отправка внешнего webhook в этом тесте не выполнялась.

На момент развёртывания AI‑05.1 гостевой Telegram был выключен в панели и в окружении. Подписанные настройки вернули `available:false`, гостевые операции вернули `channel_unavailable`, чужие роли получили отказ. Проверены health-check транспорта из существующего контейнера n8n и Bot API `getMe`.

### Активация AI‑05.2 на staging

1 декабря 2026 года после подтверждения активации AI‑02 v0.5 и подключения Credentials включены `ASSISTANT_TELEGRAM_ENABLED=true`, `TRANSPORT_GUEST_WORKER=true` и настройка **Включить Telegram для гостей** в `/admin/site/assistant`. Пересозданы контейнеры основного сайта и `rublevka-transport`. Рабочий SHA сайта — `5985a9bd37dd46d1ecdf66804631cee306341938`.

`POST /v1/guest/settings` вернул `available:true`. `POST /v1/guest/health` вернул `worker:true`, и `lastPoll` обновился между проверками. Telegram Bot API вернул HTTP 200 на `getMe`. Smoke подтвердил работу сайта, афиши и API знаний. Веб-виджет открывается, сворачивается и снова открывается на ширинах 1440 и 390 пикселей. Проверка реальных сообщений в Telegram относится к приёмке клиентского сценария.

### Личные уведомления администраторов AI‑05.2.2

| Настройка в закрытом `transport.env` | Значение |
| --- | --- |
| `TRANSPORT_ADMIN_TOKEN` | Новый независимый случайный bearer, 43–128 символов base64url. В n8n используется Header Auth `Rublevka_Transport_Admin` с полем `Authorization` и значением `Bearer <токен>` |
| `TRANSPORT_ADMIN_RECIPIENTS` | Согласованные с владельцем Telegram ID и роли в формате `ID:manage,ID:notify`, до 50 разных ID. Сотрудники с ролью `manage` получают кнопки действий |
| `TRANSPORT_ADMIN_RECEIPTS_PATH` | Абсолютный путь внутри контейнера, например `/data/notifications/receipts.sqlite` |

1. Сделать закрытую копию каталога `/opt/rublevka-transport`, включая Compose, env, исходник и существующий журнал. Сверить контрольные суммы. Если журнал уже активен, для отдельной копии SQLite использовать консистентный снимок или короткую паузу записи. Список получателей и ключ хранятся в закрытом env с режимом `0600`. Для передачи токена применить [описанную процедуру получения Credential](#получение-credential-rublevka_transport_guest) с именем `TRANSPORT_ADMIN_TOKEN`.
2. Использовать текущий закреплённый образ Node.js 22. Создать каталог `/opt/rublevka-transport/admin-receipts` с владельцем `1000:1000` и режимом `0700`. Добавить к контейнеру единственное записываемое монтирование `./admin-receipts:/data/notifications:rw`. Основной исходник монтируется с `ro`, корневая файловая система остаётся read-only. Журнал хранит отпечатки запросов, технические результаты и ID отправленных сообщений. Срок дедупликации семь суток, истёкшие записи удаляются при старте и при следующем валидном запросе.
3. Установить `deploy/transport/transport.mjs` из опубликованного коммита с правами `0444`. Проверить `docker compose config --quiet`, затем пересоздать только `rublevka-transport` через `up -d --no-deps --force-recreate --wait rublevka-transport`. Проверить прежние `/healthz`, операторский API, границу отправки в служебную группу и гостевые `settings` и `health`.
4. С Credential уведомлений проверить отказ для постороннего получателя. Для согласованного тестового сотрудника использовать действительный `dialogId` и текущую версию с привязанной темой. Проверить `sent` и `messageId`. Повторить тот же запрос и сверить `duplicate:true` с прежним `messageId`. Контракт ответов и коды ошибок описаны в API. [Контракт уведомлений](ASSISTANT_API.md#личные-уведомления-администраторов-ai0522)
5. Для отключения удалить список из окружения и пересоздать только транспорт. Для отката восстановить прежние Compose, исходник и env из закрытой копии. Сохранить журнал при откате или повторном обновлении, чтобы уже выданные ID оставались дедуплицированными.

### Контактный телефон в заявке AI‑05.2.3

| Где | Настройка | Назначение |
| --- | --- | --- |
| `site.env` и `transport.env` | `ASSISTANT_LEAD_DELIVERY_KEY` | Независимый HMAC-ключ из 43–128 символов base64url. Значения совпадают на сайте и транспорте |
| Только `site.env` | `ASSISTANT_LEAD_PHONE_KEY` | 32 случайных байта в виде 64 строчных hex-символов для AES‑256‑GCM |
| Только `site.env` | `ASSISTANT_LEAD_RETENTION_MINUTES` | Согласованный срок от 5 до 60 минут с момента начала ожидания. Срок дополнительно ограничен окончанием диалога. Хранение включается только с явно заданным сроком и обоими ключами |

1. Подтвердить точный SHA сайта и срок хранения. Снять и проверить резервные копии сайта и транспорта. Обновить `backup.sh` из того же SHA **до** включения сбора. Скрипт исключает строки `public.assistant_lead_contacts` из дампа PostgreSQL. [Параметр pg_dump](https://www.postgresql.org/docs/16/app-pgdump.html)
2. Обновить сайт по регламенту и применить аддитивную миграцию `0008_assistant_lead_contacts`. Установить новый `rublevka-staging-assistant-cleanup.timer` из того же SHA, выполнить `systemctl daemon-reload` и перезапустить только таймер. Проверить ручной запуск service и следующий запуск таймера. API блокирует доступ по сроку сразу. Физическая очистка запускается каждые пять минут с задержкой планировщика. До настройки серверных ключей и срока новый API выключен и чат работает в прежнем режиме.
3. Обновить транспорт из того же SHA в согласованное окно перехода на новый формат заявок. С этого обновления `type:"lead"` требует `leadId` и подтверждённый контакт. Остальные типы уведомлений используют прежний контракт. Согласованные значения передавать через защищённые env-файлы. Операторские и административные Credentials используются прежние. `ASSISTANT_LEAD_DELIVERY_KEY` и `ASSISTANT_LEAD_PHONE_KEY` доступны только указанным серверным процессам. Проверить синтетическую заявку без внешнего зеркалирования, авторизацию `/lead/contact` и блокировку заявки без контакта. Отдельно проверить обычный чат, консультации и другие типы уведомлений.
4. Для отключения очистить срок хранения и перезапустить только сайт. Удаление заявок выполняется существующим механизмом очистки, для срочной отмены используйте `/lead/cancel`. При откате согласовать с владельцем совместимые версии сайта, транспорта и n8n. Таблицу можно оставить. Очистка данных при откате требует отдельного учёта краткоживущих записей. Секреты не помещаются в логи или Git. [Порядок сценария и JSON](ASSISTANT_API.md#контактный-телефон-заявки-ai0523)

### Развёртывание AI‑05.2.3 на staging

2 декабря 2026 года после подтверждения владельцем импорта AI‑02 v0.6.3 развёрнуты сайт и транспорт из SHA `ae50e620861ce8a591c304d3d3084ec2d7ad7bad`. Применена миграция `0008_assistant_lead_contacts`. Срок хранения — 30 минут. Пятиминутный таймер включён, ручной запуск очистки завершился с кодом 0.

Проверены контрольные суммы закрытых копий сайта, транспорта и журнала SQLite, а также пробное восстановление данных staging перед релизом. В проверенном дампе после релиза присутствует схема `assistant_lead_contacts`, строки исключены. На синтетической веб-заявке проверены допуск после доставки уведомления, валидация, шифрование, согласование, отмена и разграничение ключей. Транспорт отклонил `lead` без привязанного телефона. Сайт и виджет прошли проверку, Bot API доступен, гостевой worker продолжает опрос. Синтетическая проверка не отправляла заявку администратору.

## Развёртывание AI‑05.3 Mini App

Принимайте кандидат из `feat/assistant-ai-01`. До утверждения полного SHA руководителем тестовая площадка и бот используют текущий выпуск.

3 декабря 2026 года согласованный кандидат `f03f768ba5c3bb97e6ebb9af16e8c5ca6b18e349` прошёл HTTP-проверку входа AI‑02 v0.6.4. Синтетическая последовательность вернула `403 → 400 → 202 → 200 → 409`. Трассы n8n подтвердили один запуск клиентской ветки, а PostgreSQL — одну квитанцию. Проверка восстановления предрелизного снимка PostgreSQL, SQLite и медиа прошла. Переключение приостановлено до устранения замечания к хранению входных данных n8n, обновления секрета и повторной проверки конфиденциальности. На staging работает `ae50e620861ce8a591c304d3d3084ec2d7ad7bad`.

1. В закрытом `site.env` задайте `ASSISTANT_MINIAPP_BOT_ID` — числовой ID `@Rublevka_Assistent_bot`, сверенный с `getMe` в действующем контуре транспорта. Укажите `ASSISTANT_MINIAPP_WEBHOOK_URL` — точный HTTPS-адрес принятого входа AI‑02, и `ASSISTANT_MINIAPP_WEBHOOK_KEY` — отдельный случайный секрет от 32 символов для этого входа. Приложение использует действующие `SITE_URL`, `DATABASE_URL`, настройки Telegram, CMS и `ASSISTANT_EVENTS_KEY`. URL запуска и API сайта должны иметь один origin. Токен бота для Mini App не требуется.
2. Руководителю подключить и проверить вход по [контракту AI‑05.3](ASSISTANT_API.md#серверный-вход-сценария-telegram). До включения повторов проверьте постоянную дедупликацию текстовой и контактной веток по `dialogId + id`: при потере первого HTTP-ответа вход подтверждает второй запрос кодом 2xx, а модель, консультации, заявки и уведомления обрабатываются один раз. Настройте журналирование так, чтобы CDN, прокси и приложение не сохраняли тела запросов и `X-Miniapp-Proof`.
3. Для согласованного SHA выполнить штатные `release.sh <SHA>` и `smoke.sh`. Миграция `0009_assistant_miniapp` добавляет таблицу ограниченных сессий, `0010_miniapp_delivery` расширяет действующие Telegram-квитанции. Фоновая отправка запускается в Node.js-процессе сайта при настроенном входе Mini App. Обновите установленный серверный `backup.sh` из того же выпуска. Он исключает строки краткоживущих сессий из дампа. Проверить работу существующего таймера очистки после переключения. Для проверки восстановления перезапустите сайт с тестовым событием в очереди и верните доступность входа в пределах двух минут. Сверьте результат по прежнему серверному ID.
4. Проверить по HTTPS `/miniapp`, выбор конфиденциальности, общность карточки CMS, карту, афишу, регистрацию, выбор дат и недоступность истории из обычного браузера. После разрешения руководителю задать в BotFather URL `https://<SITE_URL host>/miniapp` для кнопки меню личного чата действующего бота. Проверить из этого меню на Android, iOS и Telegram Desktop. Попеременно отправить реплики из личного чата и Mini App, удостовериться в общей истории, ответах ИИ и сотрудника, консультации, добровольной передаче телефона и уведомлениях администраторов. Telegram Web в стороннем iframe требует отдельной проверки cookie-политики браузера и не входит в эту приёмку.

Чтобы отключить персонализированный диалог Mini App, уберите `ASSISTANT_MINIAPP_WEBHOOK_URL` из `site.env` и пересоздайте контейнер сайта по действующему регламенту. Для полного отката выполните `release.sh <предыдущий согласованный SHA>`, затем `smoke.sh`, и верните прежний URL кнопки меню в BotFather. Миграция добавляет совместимые поля. Штатный откат сохраняет PostgreSQL, SQLite и медиа, обратное удаление таблиц не требуется.

При смене домена обновите `SITE_URL`, origin афиши и транспорта по общему регламенту, а также URL запуска в BotFather. URL внутреннего входа n8n меняется только при смене его хоста. Сохраняются Telegram-привязка, ID и история диалога в действующих сроках хранения. На новом хосте пользователь заново выбирает параметры конфиденциальности и получает ограниченную cookie Mini App после нового запуска.

### Внутренняя афиша Mini App (AI-05.3.6)

Список `/miniapp/meropriyatiya`, карточки `/miniapp/meropriyatiya/event/[slug]` и инструкции по оплате `/miniapp/meropriyatiya/payment/[publicId]` открываются в общей оболочке Mini App. Сайт читает опубликованные данные из действующей афиши по внутреннему API на `EVENTS_ORIGINAL_ORIGIN` с существующим `ASSISTANT_EVENTS_KEY`. Публичный прокси закрывает `/meropriyatiya/api/internal/*`. Разворачиваются обе сборки одного согласованного коммита. Новые Credentials, базы данных и миграции не требуются.

В Mini App используются карточки, анкета и инструкции по оплате из `events-original`. Изменения действующей админки видны при новом запросе, а суммы для подтверждения и оплаты поступают из сохранённой регистрации. При возврате со страницы оплаты подтверждение остаётся в памяти открытого Mini App. При закрытом приёме гость может прочитать карточку, выбрать услуги для предварительного расчёта и увидеть стоимость. Поля персональных данных и отправка доступны только в локальном тестовом режиме. Для синтетической проверки установите `EVENTS_ORIGINAL_TEST=true` на обоих loopback-серверах. Афиша должна работать на отдельной SQLite с тестовыми настройками платежей и выключенными либо подменёнными уведомлениями Telegram. В рабочем контуре сохраняйте действующий запрет записи и оплаты до отдельного согласования.

При пользовательской приёмке из Telegram проверить переход «Афиша → карточка → назад», позицию списка, нижнее меню, экранную клавиатуру и безопасные области на Android, iOS и Desktop. После перехода по карточке из переписки вернуться к ассистенту и убедиться, что сохранены сессия и история. Проверить внутренние ссылки на проживание, выбор дат, услуги, залы, карту и юридические документы. Аналогичные проверки тестовой анкеты заканчиваются на инструкции по оплате, без перевода средств.

#### Выпуск на staging 6 декабря 2026 года

Оба контейнера staging, основной сайт и `events-original`, работают на согласованном SHA `e310968851f68a166aff4a97eeb7451ef7e48dd8`. До обновления оба контейнера работали на `928e256f7d95508b3d1f08a71df0b475e86c8f6d`. Тег образа афиши для отката восстановили по ID действующего контейнера. Выпуск выполнен через `release.sh`. Откат не потребовался.

Предрелизные снимки `20261206T040503Z-jry0pHlT` и `20261206T040852Z-glg6BoD7` прошли проверку контрольных сумм, пробное восстановление PostgreSQL, проверку SQLite и ссылок на архивные медиа. После выпуска сохранены рабочие базы и медиа. В SQLite сверены пять мероприятий, две услуги и отсутствие регистраций, в PostgreSQL сверены десять документов CMS и сохранённые квитанции. Файлы `site.env`, `events.env` и Compose совпали со снимком до выпуска.

| Проверка | Результат |
| --- | --- |
| Mini App | В мобильном и настольном профилях Chromium открылись три карточки. Фотографии списка и мероприятия загрузились. Карточка услуги открылась внутри оболочки. Выбор услуг изменил сумму с 3 500 до 4 000 и 8 500 ₽. Снятие выбора вернуло сумму к 3 500 ₽. Возврат к списку выполнен без новой вкладки. |
| Доступ и ограничения | Публичные GET и POST внутреннего маршрута афиши вернули `404`. Служебный маршрут без ключа вернул `401`, а аутентифицированная попытка тестовой регистрации через внутренний маршрут — `403 registration_closed`. В Mini App скрыты поля регистрации, маршрут оплаты вернул `404`. Новых регистраций и платежей нет. |
| Сайт, админка и ассистент | `smoke.sh` прошёл, включая CMS, публичную афишу и API знаний. В браузере проверены вход в админку афиши и открытие настроек в режиме чтения, открытие и сворачивание WEB-чата. Подписанные настройки Telegram вернули `available:true`. Telegram подтвердил регистрацию ожидаемого webhook, очередь на момент проверки была пуста. |
| Событийный контур | Для синтетических событий `ready` и `invalid` без существующего диалога шлюз вернул `403` без ключа, `200` с действующим ключом, `200` при идентичном повторе и `409` при изменённом теле с прежним ID. Созданы только две тестовые квитанции. Контакты и очередь доставок пусты. |

Проверку 6 декабря выполнили без сообщений гостям или сотрудникам. Пользовательская приёмка Telegram Mini App успешно завершена 7 декабря 2026 года. Руководитель проекта принял этап AI‑05.3.

### Совместное переключение AI‑05.3.2 и AI‑02 v0.6.5

Повторная предварительная проверка 3 декабря 2026 года подтвердила отклонение прежнего ключа Mini App, HTTP-контракты обоих входов v0.6.5 и по одной квитанции и одному запуску клиентской ветки на синтетическое событие. Незавершённых контактных заявок на момент проверки было 0. Новый снимок прошёл сверку контрольных сумм и пробное восстановление PostgreSQL, SQLite и связей с медиа. Проверка конфиденциальности сохранённых выполнений не прошла для обоих входов, поэтому выпуск `afe1d397b6985379f0b7cea7abad7b17e12e57c3` остановлен до переключения. На staging работает `ae50e620861ce8a591c304d3d3084ec2d7ad7bad`, миграции `0009`–`0011` ожидают выпуска. Для повторной попытки требуется подтвердить устранение причины на обоих входах и согласовать ротацию обоих ключей. Ключ событийного входа также используется действующим WEB-сценарием, поэтому его замена требует согласованного переключения сайта и Credential.

1. Согласуйте совместный выпуск сайта и workflow, ротацию скомпрометированного ключа Mini App и повторную проверку конфиденциальности обоих входов n8n. На синтетических событиях проверьте, что заголовок `Authorization` и персональные данные отсутствуют в рабочих журналах и сохранённых выполнениях. Владелец управляет workflow и Credentials.
2. Снимите и проверьте предрелизный backup. Установите `backup.sh` из согласованного SHA. В дампе должны оставаться определения `assistant_lead_contacts`, `assistant_contact_deliveries` и `assistant_miniapp_sessions` без строк. Номер доступен только существующему защищённому контуру доставки. Проверьте прежний таймер очистки.
3. В согласованное окно завершите прежние активные контактные заявки или дождитесь их истечения. Владелец включает событийный вход v0.6.5 и отключает прежний опрос и синхронную обработку контакта в Telegram-сценарии. Затем настройте в закрытом `site.env` `ASSISTANT_CONTACT_WEBHOOK_URL=https://n8n.n8n-qbit-group.ru/webhook/rublevka-ai02-contact` и используйте действующий `ASSISTANT_N8N_WEBHOOK_KEY` из `Rublevka_Site_Webhook`. Выполните штатный выпуск с миграцией `0011_assistant_contact_delivery`. Сверьте события WEB, Telegram и Mini App с [контрактом контактов](ASSISTANT_API.md#событийная-обработка-контактов-ai0532). Новая очередь заполняется при новом приёме телефона.
4. Перед возвратом к предыдущему SHA согласуйте совместимый workflow и отдельно обработайте ожидающие события, чтобы прежний опрос и новая очередь не вызвали повторные уведомления. Миграция совместима по схеме, штатный откат сохраняет PostgreSQL и медиа. Для отключения фоновой отправки уберите URL контактного входа и пересоздайте сайт в согласованное окно. Квитанции остаются в пределах срока заявки и не попадают в дамп.

## Совместный выпуск защищённого шлюза AI‑05.3.4 и AI‑02 v0.6.6

Шлюз работает в существующем процессе транспорта на отдельном порту `8081`. Traefik направляет туда шесть точных маршрутов из `deploy/transport/traefik-rublevka.yml`. Служебный транспорт `:8080` остаётся в закрытой сети. Обычный маршрутизатор n8n направляет трафик на `:5680` пограничного NGINX и сохраняет действующие настройки HTTPS и маршрутизации. Контракт для владельца workflow описан в [защищённом входе n8n](ASSISTANT_API.md#защищённый-вход-n8n-ai0534).

### Подготовка и переключение

Изолированный прогон на n8n 2.49.7 и Traefik 3.6.9 подтвердил шесть маршрутов, отказ чужим ключам, блокировку обхода из соседнего контейнера по IPv4 и IPv6, обычный сторонний webhook, исходящие HTTPS-вызовы зеркала и консультаций и ответ контакта после 120 секунд. Тестовые секреты отсутствовали в данных Webhook, сохранённых активных, успешных и ошибочных исполнениях, SQLite, WAL и журналах. Прогон проверяет передачу повторов с исходным ключом идемпотентности. Прикладную дедупликацию подтверждает приёмка утверждённого v0.6.6.

В приёмке AI‑05.3.5 исходный v0.6.6 опубликован в отдельном экземпляре n8n с локальными заглушками. Синтетические обновления Telegram подтвердили переходы `assistant → staff → assistant` и отсутствие действий оператора для постороннего отправителя. При отключении прокси стенда исходящий запрос консультации дошёл до сетевой ошибки. После восстановления прокси команда `/resume` привела к одной доставке сохранённого результата. Проверка 13 одноразовых значений в данных исполнения, SQLite, WAL и журналах совпадений не обнаружила.

1. В изолированной среде Linux с Docker и Node.js 24 выполнить `node deploy/transport/webhook-gateway.integration.mjs`. Затем прогнать именно утверждённый v0.6.6 на отдельной SQLite с одноразовыми ключами. Проверить дедупликацию по постоянным квитанциям и отсутствие повторных уведомлений, исходящие HTTPS-вызовы зеркала и результатов консультаций, включая ошибки, и 120-секундный ответ контакта. Проверить временные и завершённые исполнения, SQLite и WAL, журналы шлюза, n8n и Traefik. Сравнить здоровье, редактор, WebSocket, OAuth и показательные webhook других проектов до и после изменения границы.
2. Инвентаризировать все host aliases, роутеры, middleware с rewrite, опубликованные порты, Docker IPv4/IPv6 и потребителей `:5678`. В отдельном окне сохранить проверенные копии Compose, настроек Traefik, n8n и сайта, включая резерв данных и конфигурацию восстановления. Приостановить только шесть входов проекта и приём новых заявок на время переключения. Обработать уже принятые заявки или дождаться их истечения. Зафиксировать состояние очередей и версию workflow до переключения.
3. Привязать процесс n8n к `127.0.0.1:5678` через `N8N_LISTEN_ADDRESS=127.0.0.1`, убрать публикацию `5678` и прежние ссылки Traefik на этот порт. Поднять NGINX с `network_mode: service:<сервис-n8n>` и монтированием `deploy/transport/n8n-ingress.conf` вместо `/etc/nginx/conf.d/default.conf`. При пересоздании n8n пересоздать и NGINX в его новом сетевом пространстве. Включить в `/etc/nginx/n8n-trusted-proxy/` файл с `set_real_ip_from` только для точных, закреплённых адресов Traefik. Убедиться, что Traefik отклоняет подменённый `X-Forwarded-For` от недоверенных клиентов. Сохранить `N8N_PROXY_HOPS=1`; NGINX передаёт n8n один проверенный клиентский адрес.
4. Создать каталог bind mount `/run/rublevka-ingress` с режимом `0700` и владельцем UID шлюза. Монтировать только в NGINX (с записью для создания файла сокета) и транспорт (только для чтения). В закрытом файле транспорта задать `RUBLEVKA_N8N_INGRESS_SOCKET=/run/rublevka-ingress/n8n.sock`, пять секретов по таблице контракта и установить `transport.mjs` и `webhook-gateway.mjs` рядом. Дать Traefik доступ к `rublevka-transport:8081` по закрытой сети только для Traefik и транспорта. Не публиковать порт на хосте. Сохранить штатную маршрутизацию и сертификаты на общем хосте. Проверить, что общий router, включая альтернативные hostname, использует исключительно NGINX `:5680`. Проверить, что тайм-аут записи HTTPS entry point и внешнего прокси выше 140 с либо отключён. У шести входов отключены access log и tracing на уровне router. Проверить, что попадание ошибочного запроса в общий router также не сохраняет секретные заголовки, тело или query string.
5. Выполнить шаги 1–4 [перехода квитанций AI‑05.3.5](#переход-квитанций-ai0535) через штатный выпуск сайта и миграций. До смены авторизации подтвердить, что `current-commit` содержит согласованную сборку с поддержкой `v2:`. Затем сгенерировать для каждого из пяти контуров независимые 32 случайных байта в hex. Только WEB и contact используют один новый ключ. Владелец синхронно обновляет закрытые env сайта и шлюза, отправителей WEB/contact и Mini App и Credential исходящих HTTP Request зеркала и консультаций. Для Telegram владелец обновляет `secret_token` через Bot API `setWebhook` для того же публичного URL, сохраняя разрешённые типы обновлений и очередь (`drop_pending_updates=false`). Новые значения передаются через закрытое хранилище.
6. После проверки закрытого порта и Unix-сокета владелец публикует v0.6.6, снимает регистрацию старых webhook и активирует ровно один режим контактов. Затем включить HTTPS-маршруты и проверить отсутствие доступа к внутренним и прежним путям на альтернативных хостах, `webhook-test`, нормализованных вариантах и из соседних контейнеров. Провести контроль HTTP-кодов, повторов, диалогов, заявок и конфиденциальности, включая шаг 5 перехода квитанций и матрицу общего входа. Подтвердить отказ каждого старого значения без сохранения его в диагностике. Возобновить приём обращений после принятия проверок переключения. Удаление старого проверочного ключа проводится отдельно по окончании переходного периода.

Код, исполняющийся внутри сетевого пространства n8n, может обратиться к loopback. Установка пригодна, когда редакторы, custom nodes, процессы и администраторы этого общего экземпляра входят в одну доверенную зону. При недоверенных проектах или невозможности убрать каждый прямой путь к `:5678` требуется отдельный экземпляр n8n для проекта до выпуска.

### Переход квитанций AI‑05.3.5

1. Создать отдельный `ASSISTANT_RECEIPT_KEY` из 32 случайных байт в hex и сохранить только в закрытом `site.env`. Сохранить его в защищённом наборе восстановления сайта. Этот ключ сохраняется при смене пяти входящих секретов. AI‑05.3.5 использует существующее поле `assistant_receipts.fingerprint`. Отдельная миграция схемы не требуется.
2. Приостановить все пути записи квитанций сайта, включая прямые WEB и Mini App, Telegram и подписанные операции callback и оператора. Установить `ASSISTANT_CHAT_ENABLED=false` и `ASSISTANT_TELEGRAM_ENABLED=false` в env, сохранив настройки панели и данные диалогов. Дождаться завершения запросов и подтвердить остановку старых процессов либо пересоздать их с выключенными каналами и проверить недоступность операций на работающих экземплярах. Получить количество и последнее время истечения действующих квитанций без префикса версии. Запрос возвращает только агрегаты.

   ```sql
   SELECT count(*) AS active_legacy, max(d.expires_at) AS legacy_until
   FROM assistant_receipts r
   JOIN assistant_dialogs d ON d.id = r.dialog_id
   WHERE r.fingerprint ~ '^[0-9a-f]{64}$' AND d.expires_at > now();
   ```

3. При наличии действующих старых квитанций задать `ASSISTANT_RECEIPT_LEGACY_UNTIL` равным `legacy_until` в ISO 8601 UTC. Срок жизни квитанции ограничен сроком диалога, максимум 168 часов. Если при записи применялся прежний ключ WEB/contact, временно поместить его в `ASSISTANT_RECEIPT_LEGACY_KEY` только на сайте. Если старый сайт использовал хеш сессии, достаточно дедлайна.
4. Первой фазой запустить согласованный кандидат через `release.sh` с выключенными каналами и прежней конфигурацией авторизации, пока шесть входов Rublevka закрыты. Автоматический возврат предыдущего образа при ошибке проверки допустим только в этой фазе, когда новые квитанции ещё не пишутся и авторизация ещё использует прежнюю конфигурацию. При любой ошибке оставить каналы закрытыми. Сверить, что `current-commit` содержит SHA с поддержкой `v2:`, перед сменой ключей и разрешением записей.
5. Во второй фазе переключить отправителей и шлюз по совместному регламенту. Сверить идентичный повтор, отказ на изменённый запрос с тем же ID и отказ старого Bearer на шлюзе. При возвращении каналов проверить положительную доступность WEB через `STAGING_EXPECT_CHAT_AVAILABLE=true` в `smoke.sh`, доступность в подписанных Telegram settings и приём Mini App для включённых каналов.
6. Когда число действующих старых квитанций равно нулю, удалить обе переходные настройки из рабочих env, пересоздать процесс сайта и удалить прежний ключ из оперативного хранилища и комплекта отката. Ограничить доступ к архивам с прежним ключом и вывести их из обращения по согласованному регламенту хранения. Штатная очистка удалит истёкшие квитанции вместе с диалогами.

После смены ключа или записи первых `v2:` откат сайта выполняется на совместимую сборку с тем же `ASSISTANT_RECEIPT_KEY` и действующими параметрами перехода. Если совместимой сборки нет, входы ассистента остаются закрытыми. Перед разрешением записей в сборке без поддержки перехода проверьте, что срок действия всех несовместимых квитанций истёк. Сохраните базу и действующие диалоги.

Из пяти входящих секретов только прежний ключ WEB/contact участвовал в отпечатках сайта. Mini App использует свой входящий Bearer для доставки, а квитанции Telegram и Mini App используют отдельный `ASSISTANT_TELEGRAM_CLIENT_KEY`. Три остальных ключа из этой ротации проверяются на шлюзе. Квитанции уведомлений транспорта используют собственный ключ SQLite. Смена `ASSISTANT_TELEGRAM_CLIENT_KEY` требует отдельного сценария для сохранённых Telegram update и ключей идемпотентности Mini App.

### Контроль общего входа n8n

Снимок в режиме чтения от 3 декабря 2026 года. Один личный проект, 44 workflow, четыре активных опубликованных workflow и пять зарегистрированных POST-входов. Рассылка использует один Telegram Webhook, расписание и Google Sheets OAuth2. Интеграция сайта использует один POST-вход. Ежедневная отчётность использует три POST-входа. Еженедельная отчётность запускается по расписанию и вручную.

Канонический HTTPS-хост вернул `200` для редактора, статического ресурса, настроек и обеих проверок здоровья. HTTP вернул `301` на HTTPS того же хоста, WebSocket вернул `101` на рукопожатии. В проверенных правилах Traefik и SAN сертификата альтернативные имена n8n не обнаружены. Перед окном владелец подтверждает DNS, внешние прокси и зависимости потребителей общей сети, включая CRM.

Матрица обязательна перед переключением, после переключения и после отката общего входа.

| Точка контроля | Критерий |
| --- | --- |
| Редактор и здоровье | Перенаправление HTTP на HTTPS, действующий TLS, ответы `200` у здоровья и ресурсов редактора. Существующий workflow открывается в авторизованном сеансе в режиме чтения. |
| WebSocket | В авторизованном сеансе есть `101`, штатные события редактора и восстановление подключения. |
| OAuth | Redirect URI и провайдер совпадают с исходным снимком. Полный OAuth проверяется отдельной тестовой регистрацией по согласованию с владельцем. |
| Действующие Webhook | Совпадают методы и пути пяти регистраций. Пробу HTTP выполняет отдельный workflow с заглушкой. Рабочие события сверяются пассивно либо безопасной пробой владельца. |
| Альтернативные домены и сеть | Для подтверждённых имён совпадают DNS, TLS и назначение общего маршрута. Соседние проекты сохраняют доступ к общему входу, а прямой порт и внутренние пути Rublevka закрыты. |

При регрессии закрыть шесть входов Rublevka, восстановить общий вход и повторить матрицу. Сверять показатели с исходным снимком, включая уже имевшиеся ошибки триггеров.

### Конфиденциальность и откат

В выборках из действующего AI‑02 обнаружены сохранённые значения Bearer и Telegram secret header. Проверка только для чтения нашла поля профиля Telegram в семи из семи исполнений с URL Telegram и поле, содержащее номероподобное значение, в одном из шести исполнений с URL WEB. Совпадений с непустыми Cookie, `initData`, дополнительными проверенными заголовками авторизации и шаблонами токена бота, ключа OpenAI и PostgreSQL DSN с паролем в этих выборках не выявлено. URL могут встречаться и в дочерних запросах. Это ограниченная выборка и шаблонная проверка, она не подтверждает происхождение номера, покрытие резервных копий или отсутствие произвольных ключей в тексте ошибок. Перед выпуском отдельно сверить обращения к Credential и исходящие ошибки, логи и архивы, включая transport bearers, HMAC, данные гостя и Telegram bot token. Ротировать также любой подтверждённо затронутый ключ.

Владелец ограничивает доступ к сохранённым исполнениям, журналам и архивам и применяет согласованный регламент хранения и обработку инцидента с персональными данными. Удалять только затронутые исполнения средствами n8n после согласованного периода хранения. Учесть мягкое и окончательное удаление, страницы SQLite, WAL, ротацию журналов и снимки данных. Обслуживание SQLite и смену резервных копий выполнять в согласованное окно с проверкой восстановления; не возвращать уязвимые архивы в рабочий контур. Персональные данные в совместимых полезных нагрузках остаются под прежней политикой. Отключение сохранения на workflow уровне может сократить срок доступности, но n8n записывает вход до выполнения первого узла.

При критической ошибке снова закрыть шесть входов и приём заявок проекта. Зафиксировать квитанции и ожидающие события, остановить новый режим контактов до включения прежнего и совместно вернуть согласованные версии сервера и workflow. Обычные проекты оставить через проверенный общий вход; при восстановлении прежней общей сетевой схемы оставить шесть старых и внутренних маршрутов заблокированными на всех внешних и соседних входах до нового согласования. Сохранить PostgreSQL, диалоги, миграции и медиа. Для восстановления защищённых входов использовать новые секреты и вариант workflow, который принимает очищенный запрос. Если такого совместимого варианта нет, входы проекта остаются закрытыми до исправления.

## Выпуск карточек Telegram AI‑05.4.1 на staging

7 декабря 2026 года сайт и афиша на `rublevka.allqbit.ru` переключены через `release.sh` с `e310968851f68a166aff4a97eeb7451ef7e48dd8` на согласованный SHA `48fde035dfc5b7754824fed968f06d2353cae13f`. Оба контейнера запущены из образов с этим SHA. Сервис `rublevka-transport` пересоздан с `transport.mjs` из того же коммита. SHA‑256 файла в работающем контейнере `f73020e0efdde00b7ef64f51c5ddedf04bba488c35b9f1d95c2aa5b58baba057`.

Предрелизные снимки staging `20261207T033250Z-DEVqYJy8` и `20261207T033507Z-xqK5vUiF` прошли проверку контрольных сумм, пробное восстановление PostgreSQL, проверку SQLite и ссылок на архивные медиа. Закрытая копия транспорта `rublevka-transport-ai0541-20261207T033340Z-bEVhKBBQ` включает прежний исходник, конфигурацию и онлайн-снимок SQLite квитанций. Контрольные суммы, целостность SQLite и сохранение идентичности хранилища проверены. Постоянные хранилища остались подключены. Compose и настройки сайта, афиши и транспорта сверены со снимками. В PostgreSQL сохранились 10 документов CMS. Активных частей очереди Telegram и лизингов до и после переключения было 0.

| Проверка | Результат |
| --- | --- |
| Карточки из опубликованных данных | Сверена 21 карточка шести категорий, включая три актуальных события. Проверены сведения о вместимости, датах, времени и цене, а также пропуск отсутствующих характеристик. По HTTPS доступны 13 разных фотографий и 14 адресов Mini App. У пяти карточек с кнопкой «На карте» номер совпал с утверждённым маркером. |
| Доступность и защищённый шлюз | Штатный `smoke.sh` прошёл, включая CMS, API знаний, афишу и доступность WEB-виджета. Worker транспорта опрашивает очередь. Telegram `getMe` вернул `200`. Все шесть HTTPS-маршрутов шлюза отклонили запросы без авторизации кодом `403` до передачи дальше. |
| WEB и Mini App | В Chromium на 1366 и 390 px проверены сворачивание и повторное открытие WEB-виджета, переход из списка афиши в карточку и обратно в той же вкладке, загрузка фотографии и закрытый режим регистрации. |
| Доставка и операторский контур | На локальных заглушках проверены телефонная карточка, порядок доставки, повтор после `429`, текстовый fallback и проверки версии диалога. Локальные тесты консультаций, заявок и операторских действий прошли. На staging проверены доступность защищённых маршрутов оператора, консультаций, заявок и уведомлений с запросами, которые не инициируют действий. Всего прошли 117 автоматизированных тестов и production-сборка. |

Для приёмки нужно сверить две записи афиши. У «Липовой свадьбы в стиле 90-х» 12 декабря в расписании указано начало в 16:00, на изображении — начало в 19:00 и сбор гостей в 18:30. У «Новогодней ночи» начало 30 декабря указано в 13:00, на изображении заезд указан в 15:00, а дни недели на плакате расходятся с календарём 2026–2027 годов. Снимок SQLite и сравнение файлов подтвердили, что расписание и изображения были такими до выпуска. Карточки Telegram используют опубликованное расписание.

Технические проверки выполнены без тестовых сообщений гостям или сотрудникам. Пользовательская приёмка из Telegram передана руководителю проекта. Откат не потребовался. При критической регрессии используйте сохранённый `transport.mjs` и предыдущий SHA сайта через штатный `release.sh`. Для этого выпуска восстановление рабочих данных из снимка не требуется.

## Развёртывание CMS-01.1 на staging

7 декабря 2026 года на `rublevka.allqbit.ru` через штатный `release.sh` развёрнут утверждённый SHA `f3f53988b85bad406e3e70c726be6b8a60bd0b06`. Основной сайт и афиша запущены из образов этого SHA и прошли проверки здоровья. Предыдущий SHA — `48fde035dfc5b7754824fed968f06d2353cae13f`. Откат не потребовался.

Предрелизный снимок `20261207T123219Z-249o4Zok` прошёл сверку контрольных сумм, восстановление PostgreSQL в отдельной базе, проверку SQLite и ссылок на архивные медиа. При пробном восстановлении отдельно сверены контрольные суммы трёх редакций CMS и пяти загруженных файлов. Штатный релиз дополнительно создал снимок `20261207T123312Z-5id8AMEt` перед переключением.

| Проверка | Результат |
| --- | --- |
| Сохранность CMS | Совпали контрольные суммы опубликованных данных, черновиков и сохранённых предыдущих редакций всех 10 документов, а также пяти загруженных файлов медиатеки. Предыдущие редакции есть у шести документов. «Проживание» осталось в статусе `published`, ревизия 11, с предыдущей редакцией. |
| Редактор и видимость | В админ-панели доступны пять категорий. У модульного дома выключен показ, описание, фото и числовые поля пусты. На сайте и в Mini App видны четыре прежние категории. |
| API знаний | Для четырёх категорий сверены тексты, четыре фото и четыре дополнительных сведения для ассистента. Подтверждены стандартная и максимальная вместимость, дополнительные места и 1 500 ₽ за место в сутки, общее количество объектов, где оно известно, и равенство `capacity` и `standardCapacity`. На запрос для шести гостей возвращаются `bedrooms` и `family`. Скрытая категория отсутствует в списке и возвращает 404 по ID. |
| Сайт и Mini App | В Edge на ширинах 1440 и 390 px проверены списки категорий и переход к выбору дат для семейного дома. Прямая ссылка с `room=modular` сохраняет остальные параметры и сбрасывает скрытую категорию. |
| Telegram | Для четырёх опубликованных карточек проверены поля размещения и пути кнопок Mini App. Контейнер транспорта здоров, `/healthz` и подписанные настройки вернули 200, worker продолжил опрос, Telegram `getMe` вернул 200. Неавторизованный запрос к проверке worker отклонён. |
| Штатная проверка | `smoke.sh` прошёл в ходе переключения и повторно после него. WEB-ассистент сохранил доступность. |

Проверки CMS выполнялись без сохранения и публикации тестовых данных. Реальные тестовые сообщения не отправлялись. К приложению n8n и его настройкам не обращались.

## Развёртывание CMS-02 на staging

7 декабря 2026 года на `rublevka.allqbit.ru` выпущен утверждённый SHA `2ffca13a990d7a62d56cfd9d1a3d8aec8c4a0e0d`. Контейнер транспорта Telegram обновлён первым и проверен до переключения сайта и афиши в 20:54 МСК. SHA-256 файла `transport.mjs` в контейнере — `006ead525011d11524463aeb4171f49082f4220330f0e496a62a3b145d0d70f8`. Сайт и афиша запущены из образов утверждённого SHA. Предыдущий SHA сайта и афиши — `ce0d2352de11c1012600fb1dfbf1b9f6eec65136`.

Проверены предрелизный снимок `20261207T174837Z-Dn8f4BUg` и закрытая копия транспорта `rublevka-transport-cms02-20261207T174837Z.uek7jxRS`. Проверка включала контрольные суммы, пробное восстановление PostgreSQL, целостность SQLite и наличие файлов медиа в архиве. Снимок штатного переключения — `20261207T175335Z-zKWuXALk`. Контрольные суммы опубликованных данных, черновиков и сохранённых предыдущих редакций десяти документов CMS совпали до выпуска, в восстановленной копии и после проверок. SHA-256 шести загруженных файлов медиатеки совпали с архивом и файлами после выпуска.

| Проверка | Результат |
| --- | --- |
| Сайт, афиша, SEO | Штатный `smoke.sh` прошёл. В браузере на ширинах 1440 и 390 px проверены все пять опубликованных страниц, канонические URL, переходы из каталога и выбор дат с ID категории. Политика `noindex` действует, включая Mini App. Модульный дом уже был опубликован до выпуска. |
| CMS и API знаний | В редакторе всех пяти карточек доступны подробное описание, главная фотография и индивидуальная галерея. API возвращает действующие описания, фотографии, вместимость и сведения для ассистента. Для шести гостей доступны `bedrooms` и `family`. Заметки ассистента отсутствуют в публичных страницах. Публикация галереи и восстановление редакций проверены изолированными тестами. |
| Mini App и транспорт Telegram | В браузере проверены новые адреса и старые ссылки с `?room=` и `#`. В установленном транспорте оба старых формата и новый адрес проверены с подменой ответа Telegram. После запуска сайта опрос очереди продолжился, настройки канала вернули `available:true`, Telegram Bot API вернул `200` на `getMe`. |
| Автоматические проверки | `npm run check` прошёл, включая 130 тестов и production-сборку. |

Проверки на staging выполнены без записи в CMS и отправки тестовых сообщений Telegram. Рабочий n8n и его настройки не изменялись. При первой проверке транспорта восстановили прежнюю версию контейнера, поскольку имитация ответа Telegram пропускала ID чата. После исправления проверки повторное обновление прошло до переключения сайта.

При критической регрессии сначала закройте запись в CMS и создайте отдельный проверенный снимок PostgreSQL и медиа со всеми текущими редакциями. Верните предыдущий SHA по [штатному регламенту](#обновление-и-откат), оставив актуальные данные на месте. Сохраняйте CMS закрытой для записи, пока не вернётся сборка, которая поддерживает новые поля. В предыдущей сборке отсутствуют индивидуальные страницы. При возврате согласованной пары сайта и транспорта используйте прежний формат ссылок для новых сообщений. Уже доставленные новые ссылки снова откроются после восстановления маршрутов CMS-02.

## Развёртывание CMS-03 на staging

После CMS-02 на staging работал SHA [`7e8b03b99d88bd5c0da5dbc54bded7cc6ea924d1`](https://github.com/qbitstudioai-ai/rublevka_site/commit/7e8b03b99d88bd5c0da5dbc54bded7cc6ea924d1) из ветки `feat/cms-03-venue-pages`. Версию подтверждает файл `commit` в резервном снимке `20261208T012040Z-1LmYQ0Lv` от 8 декабря 2026 года.

Выпуск добавил индивидуальные страницы двух залов и двух объектов банного комплекса. Характеристики, публичные описания, главные фотографии и галереи управляются в CMS. Оба каталога ведут на страницы объектов. Для индексируемого сайта маршруты видимых объектов могут входить в sitemap.

8 декабря на работающем SHA `bba253ab64d019a9e28c1e18d1a56bd1726ca425` проверены `/banketnye-zaly/large-hall`, `/banketnye-zaly/small-hall`, `/banya/steam-room`, `/banya/house-and-yard` и те же четыре маршрута с префиксом `/miniapp`. Все восемь маршрутов вернули HTTP 200 и canonical на соответствующие страницы сайта. Пользовательская приёмка CMS-03 остаётся открытой.

## Выпущенные исправления после CMS-03

8 декабря 2026 года на staging последовательно работали следующие версии. Резервные снимки содержат SHA в файле `commit`.

| SHA | Содержание выпуска | Подтверждение на staging |
| --- | --- | --- |
| [`bd7953903e04d1e6321146109dd99e58e801ecbe`](https://github.com/qbitstudioai-ai/rublevka_site/commit/bd7953903e04d1e6321146109dd99e58e801ecbe) | Загрузка фото в CMS возвращает понятное сообщение при таймауте или превышении лимита. После таймаута редактор может повторить загрузку. | Снимки `20261208T031057Z-wpNbCHCq` и `20261208T031124Z-gfD0thPv`. |
| [`f0cb7cc21dbe8732f593eab481c84891b20b2d8f`](https://github.com/qbitstudioai-ai/rublevka_site/commit/f0cb7cc21dbe8732f593eab481c84891b20b2d8f) | Браузер уменьшает и сжимает крупные фото перед загрузкой в CMS. | Снимок `20261208T123956Z-uyAN8T91`. |
| [`59ee00e573017df4fa253b9333d931baf2d67ccf`](https://github.com/qbitstudioai-ai/rublevka_site/commit/59ee00e573017df4fa253b9333d931baf2d67ccf) | Уточнены компоновка карточки мероприятия, показ плаката, свиток описания и переход к анкете. | Снимок `20261208T141324Z-I6bpQEbW`. |
| [`bba253ab64d019a9e28c1e18d1a56bd1726ca425`](https://github.com/qbitstudioai-ai/rublevka_site/commit/bba253ab64d019a9e28c1e18d1a56bd1726ca425) | Кнопки перелистывания книги получили текстовые подписи «Назад» и «Вперед». | `current-commit` и теги работающих образов сайта и афиши совпали. Оба контейнера запущены около 17:13 МСК и прошли проверки здоровья. |

Текущий SHA сайта и афиши включает всю цепочку исправлений. В сверке DOC-01 файлы `transport.mjs` и `webhook-gateway.mjs` в контейнере транспорта совпали с исходниками выпуска CMS-02 из `2ffca13a990d7a62d56cfd9d1a3d8aec8c4a0e0d`. [Журнал CMS-02](#развёртывание-cms-02-на-staging)

## Развёртывание CMS-04 на staging

8 декабря 2026 года около 22:37 МСК на `rublevka.allqbit.ru` через штатный `release.sh` развёрнут утверждённый SHA [`3db0d328839b56cffc43129f050be08ca779bf1c`](https://github.com/qbitstudioai-ai/rublevka_site/commit/3db0d328839b56cffc43129f050be08ca779bf1c). `current-commit`, ссылка на текущий релиз и теги работающих образов сайта и афиши совпали. Оба контейнера здоровы. Предыдущий SHA сайта и афиши — `bba253ab64d019a9e28c1e18d1a56bd1726ca425`.

Предрелизный снимок `20261208T193539Z-SFRZiYK4` прошёл сверку контрольных сумм, восстановление PostgreSQL в отдельной базе, проверку SQLite на читаемость и проверку ссылок на файлы в архиве. Снимок штатного переключения — `20261208T193651Z-BtFq8n4Y`.

До выпуска зафиксированы 10 документов в статусе `published`, данные черновиков всех 10 документов, предыдущие редакции 9 документов и 62 файла медиатеки. Раздел `contacts` находился в ревизии 8, медиатека — в ревизии 55. Манифесты в `cms04-audit` предрелизного снимка совпали для рабочей базы до выпуска, восстановленной копии и состояния после выпуска. Сверка включала состояния и ревизии документов, черновые и опубликованные данные, историю аудита CMS, привязки черновиков медиа, контрольную сумму каждого файла и логическое содержимое SQLite.

Штатный `smoke.sh` прошёл при переключении и повторно при сверке данных. Он подтвердил публичную афишу, API знаний, режим `noindex` и доступность WEB-ассистента со статусом `available:true`. Выпуск затронул контейнеры основного сайта и афиши.

В Chromium проверены `/kontakty`, `/pravila`, `/miniapp/kontakty` и `/miniapp/pravila` на 1440 × 1000 и 390 × 844. Ссылка расположена в 18 px под действием карты. Оба блока раскрываются и сворачиваются клавиатурой и касанием. Тексты обоих блоков, время заезда и выезда на сайте и в Mini App совпали с опубликованными полями CMS. Переход и возврат в Mini App проверены в одной вкладке с эмуляцией Telegram SDK. Публичный заголовок соответствует постановке, canonical обоих маршрутов указывает на `/pravila`, действует `noindex`. Афиша вернула HTTP 200, сессия WEB-ассистента — `available:true`. Проверки проводились без отправки сообщений или регистраций.

Предыдущая версия совместима с текущей схемой данных. При критической регрессии используйте [штатный откат](#обновление-и-откат) на указанный выше предыдущий SHA. Пользовательская приёмка CMS-04 остаётся открытой.

## Развёртывание UI-01 и UI-01.1 на staging

9 декабря 2026 года около 05:45 МСК на `rublevka.allqbit.ru` штатным `release.sh` выпущен утверждённый SHA [`1192bf9e42baeed270377c368fe25005a1280753`](https://github.com/qbitstudioai-ai/rublevka_site/commit/1192bf9e42baeed270377c368fe25005a1280753). До выпуска `current-commit`, ссылка на релиз и теги обоих приложений указывали на `3db0d328839b56cffc43129f050be08ca779bf1c`. После выпуска все четыре значения указывали на новый SHA. Сайт, афиша и PostgreSQL прошли проверки здоровья.

Предрелизный снимок `20261209T024347Z-JV4iTzYn` прошёл `verify-backup.sh`, включая сверку файлов, восстановление PostgreSQL в отдельной базе, проверку SQLite и ссылок в архиве медиа. Снимок штатного переключения — `20261209T024512Z-jRtFIFCo`. Манифесты в `ui-01-verification` подтвердили совпадение 10 документов CMS со всеми опубликованными, черновыми и предыдущими редакциями, состояний и ревизий, аудита, привязок черновиков медиатеки, логического содержимого SQLite и 62 медиафайлов до переключения, в восстановленной копии и после выпуска.

| Проверка | Результат |
| --- | --- |
| Штатная проверка | `smoke.sh` прошёл при переключении и повторно после него. Подтверждены публичные маршруты, CMS, адаптер афиши, режим `noindex` и доступ к API. |
| Публичные страницы | В Edge на 1440 × 900, 390 × 844 и 360 × 640 проверены проживание, беседки, банкетные залы, баня, услуги и контакты. Сверены баннеры, разделители, ширина описаний, фото, тексты и canonical. Проверены CTA, меню, правила, выбор дат, карточка зала и открытие и сворачивание виджета. |
| CMS и афиша | Выполнен вход в CMS, открыты шесть редакторов и предпросмотр пяти изменённых разделов. Проверены календарь, карточка события и входная страница админки афиши. |
| Telegram Mini App | На HTTPS staging в Edge с эмуляцией Telegram WebView проверены шесть разделов, карточка проживания, карта, правила и кнопка «Назад». Запуск из установленного Telegram остаётся для пользовательской приёмки. |

Браузерные проверки CMS проводились в режиме чтения. Тестовые регистрации и сообщения не отправлялись. Для штатного отката на совместимую предыдущую версию используйте SHA `3db0d328839b56cffc43129f050be08ca779bf1c` по [регламенту отката](#обновление-и-откат). Выпуск завершился без отката. Статус UI-01 — «Разработано · согласовано · развёрнуто · ожидает пользовательской приёмки».

## Развёртывание UI-02 на staging

10 декабря 2026 года в 13:08:26 МСК на `rublevka.allqbit.ru` штатным `release.sh` выпущен согласованный SHA [`615bb65be6077afdfdf4309215bc7dc22445a6c7`](https://github.com/qbitstudioai-ai/rublevka_site/commit/615bb65be6077afdfdf4309215bc7dc22445a6c7) из `feat/ui-02-storybook-visual-system`. Совпали `current-commit`, ссылка на каталог релиза и теги работающих образов сайта и афиши. Сайт, афиша и PostgreSQL в состоянии `healthy`. Предыдущий SHA обоих приложений — `1192bf9e42baeed270377c368fe25005a1280753`.

Снимок `20261210T100710Z-xHyz8Wsy` прошёл `verify-backup.sh`, включая сверку SHA-256, восстановление PostgreSQL в отдельной базе, проверку SQLite и ссылок на архивные медиа. Штатное переключение дополнительно создало снимок `20261210T100800Z-7HYTTm0T`. Манифесты в `ui-02-verification` подтвердили сохранность всех 10 документов CMS, их опубликованных, черновых и предыдущих редакций, истории правок, 62 файлов медиатеки, SQLite с пятью мероприятиями и нулём регистраций на момент выпуска, а также настроек и данных ассистента. Служебные счётчики ассистента изменились при проверках доступности. Вход проверяющего в CMS обновил сессию и добавил запись `session.sign_in`. Штатные исключения резервного копирования для трёх таблиц ассистента проверены сравнением рабочих данных до и после выпуска.

Штатный smoke прошёл при переключении и повторно после браузерной проверки. В Edge на 1440 × 900 и 390 × 844 проверены 28 публичных маршрутов на каждой ширине и 29 маршрутов в эмуляции Telegram WebView на 390 × 844. Декодировались 253 экземпляра изображений. Проверены открытие книги, оглавление и перелистывание, книжные листы и рамки, навигация, CTA, карточка карты, выбор дат, просмотр галереи и плаката, форма события и открытие и сворачивание доступного WEB-ассистента. В CMS проверены вход, шесть редакторов и предпросмотр. Регистрации и сообщения при проверке staging не отправлялись.

UI-02.1, UI-02.2 и UI-02.3 согласованы и развёрнуты. UI-02.3.1 отложен владельцем до визуальной оценки, поэтому развёрнуто оформление виджета из утверждённого SHA. UI-02 ожидает окончательной пользовательской приёмки, включая запуск из установленного Telegram и проверку клавиатуры на реальном телефоне. Откат не потребовался. Для штатного отката на совместимую версию используйте прежний SHA по [регламенту](#обновление-и-откат).

## Смена публичного домена

Аудит AI‑05.1 проверил код сайта и афиши, конфигурацию staging, API, транспорт и настройки cookies. Публичный origin основного сайта берётся из `getSiteUrl()` и `SITE_URL`, афиша использует тот же публичный origin через `APP_URL` без `/meropriyatiya`. `EVENTS_ORIGINAL_ORIGIN` остаётся внутренним адресом. Ссылки на `rublevka34.com` в утверждённых юридических текстах, первоисточниках, метаданных фотографий и демонстрационном seed афиши относятся к содержанию. Staging загружает утверждённый каталог афиши через `init-mounted.mjs`. Правки юридических текстов и переадресации со старого сайта согласуются с владельцем.

1. Выбрать окно работ, утвердить домен, DNS A/AAAA, HTTPS и переход со старого origin. Сделать и проверить снимки PostgreSQL, SQLite, медиа, конфигурации Caddy, Compose и транспорта. На новом узле восстановить те же базы и файлы. Сохранить ключи авторизации и подписи, существующего бота, идентификаторы диалогов, объектов и мероприятий. Ключи и идентификаторы не вычисляются из домена.
2. Записать новый origin в `SITE_URL`, `APP_URL` и `RUBLEVKA_SITE_ORIGIN`. Проверить параметры mounted-афиши, внутренний адрес `EVENTS_ORIGINAL_ORIGIN` и отдельную конфигурацию SEO. Пересобрать согласованный SHA: параметры сборки могут участвовать в статических метаданных сайта. Применить валидированный блок Caddy и сертификат. Настроить утверждённые перенаправления для публичных GET-страниц со старого домена. Серверные подписанные POST вызываются сразу по новому URL, так как транспорт и адаптеры блокируют редиректы.
3. Сверить canonical, Open Graph, sitemap, robots, `X-Robots-Tag`, ссылки афиши, фото и медиа, включая абсолютные ссылки в опубликованном содержании. Менять режим индексирования только при запуске утверждённого публичного сайта. Проверить `Host`, `X-Forwarded-Host`, `X-Forwarded-Proto` и same-origin Server Actions на прокси. Чат и админка используют same-origin. Сверить CSP внешних интеграций и доверенные origin прокси. При будущем подключении Mini App согласовать HTTPS URL и разрешения WebView отдельно.
4. Руководитель сверяет на стороне n8n origin знаний и callback, ограничения Credentials, служебные адреса и доступность SSH-туннеля PostgreSQL при переносе на другой узел. `ASSISTANT_N8N_WEBHOOK_URL` указывает на n8n и меняется только при смене его адреса. Домен сайта сам по себе не меняет Telegram webhook на n8n, токен бота или группу. При наличии TravelLine, оплаты или других внешних интеграций владелец обновляет разрешённые origins и зарегистрированные callback/return URL. Проверить почтовые ссылки и админские ссылки афиши.
5. Проверить, что сохранённая Telegram-сессия открывается с прежним `dialogId` и памятью. Новые кнопки и карточки используют текущий origin, в очереди сохраняются внутренние пути. Уже доставленные сообщения содержат старые URL, для их открытия нужны согласованные перенаправления. Браузерные cookies согласия, входа и виджета привязаны к хосту. На новом домене гость выбирает настройки приватности и начинает браузерную сессию заново, сотрудники входят повторно. Telegram-сессия и её история продолжаются до обычного срока хранения.
6. Повторить smoke и проверить обе ширины на новом HTTPS-домене. Для отката вернуть env и блок прокси, пересобрать согласованный SHA прежнего origin и восстановить прежние URL интеграций. При переезде фактический план переключения утверждается отдельно.

## Развёртывание PARTNERS-01 на staging

10 декабря 2026 года в 16:38:59 МСК завершился штатный выпуск утверждённого SHA `ac63934de597504ee7559f3e0a4d3fd277b9c706` из `feat/partners-01`. До выпуска через SSH со строгой проверкой ключа хоста подтверждён SHA `615bb65be6077afdfdf4309215bc7dc22445a6c7`. После выпуска совпали `current-commit`, ссылка на каталог релиза и теги контейнеров сайта и афиши. Оба контейнера и PostgreSQL имеют статус `healthy`.

Предрелизная копия `20261210T133512Z-9nflhzdg` прошла проверку контрольных сумм, восстановление PostgreSQL в отдельной базе, восстановление SQLite и извлечение медиа в отдельный каталог. Дополнительная копия штатного переключения — `20261210T133833Z-dyLtPmYI`. Её контрольные суммы также проверены. Манифесты хранятся в закрытом каталоге `partners01-audit` предрелизной копии.

Миграция `0012_partners_document` применена один раз. Она добавила один документ `partnery` с десятью направлениями, пустыми списками партнёров и ссылками на существующие изображения. На восстановленной базе проверены откат транзакции и повторное выполнение SQL без изменения документа. Публикации, черновики, предыдущие редакции, ревизии и состояния десяти прежних документов, аудит CMS и привязки черновиков медиа совпали до выпуска, в восстановленной копии и после выпуска. Совпали также логическая контрольная сумма SQLite и SHA-256 всех 62 файлов медиа.

Штатная smoke-проверка подтвердила доступность сайта и афиши, работу CMS и режим `noindex`. В браузере проверены `/partnery`, `/miniapp/partnery`, ссылка в подвале, вход в `/admin/site/partnery`, десять направлений, выбор существующих изображений для баннера и направления, пять полей партнёра и предпросмотр. Проверка редактора прошла на несохранённых изменениях. Раздел выпущен с согласованными изображениями. Владелец может заменить их через медиатеку CMS.

Для штатного отката приложения используется предыдущий SHA `615bb65be6077afdfdf4309215bc7dc22445a6c7`. Миграция добавляет отдельный документ и сохраняет форматы прежних документов и схему таблиц. Предыдущий образ сайта проверен отдельно на восстановленной базе с применённой миграцией. Главная, проживание, контакты и API знаний прочитали опубликованные данные CMS. При откате сохраните строку `partnery` и запись миграции, чтобы редакции каталога были доступны при повторном выпуске. Рабочий откат не потребовался.

Статус PARTNERS-01 — «Согласовано · развёрнуто · ожидает пользовательской приёмки». BLOG-01 и NAV-01 остаются следующими этапами.

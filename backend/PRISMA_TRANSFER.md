# 🔄 Перенос схемы Prisma в новую базу `fallengame`

Коротко: структуру базы создаёт **не** Prisma-клиент, а **миграции** из
`backend/prisma/migrations`. Перенос в новую базу = применить эти миграции к ней.

Один раз для новой базы:

```bash
cd backend

# 1. Прописать новую базу в backend/.env (файл в git не попадает)
#    DATABASE_URL="postgresql://fallen_user:ПАРОЛЬ@localhost:5432/fallengame"

# 2. Создать все таблицы, индексы и внешние ключи
npm run db:setup        # = prisma migrate deploy && prisma generate
```

`db:setup` безопасен: `migrate deploy` только применяет ещё не применённые миграции
и **никогда** не удаляет базу и данные (в отличие от `migrate reset`).

## Проверка, что всё перенеслось

```bash
cd backend
npm run db:status       # должно быть: "Database schema is up to date!"
npm run db:psql -- -c "\dt"          # список таблиц
```

Ожидается **24 таблицы**:

`User`, `Weapon`, `InventoryItem`, `ClothingItem`, `Clan`, `ClanMember`,
`ClanTaskProgress`, `ClanTaskEvent`, `ClanApplication`, `FriendRequest`, `FriendSent`,
`Quest`, `QuestProgress`, `CasinoGame`, `Zombie`, `Battle`, `PlayerProgress`,
`CoopBoss`, `CoopBossAttacker`, `CoopBossHit`, `CoopBossReward`, `LeaderboardScore`,
`PlayerBan`, `ModerationAudit` + служебная `_prisma_migrations`.

> `PlayerBan` и `ModerationAudit` нет среди моделей `schema.prisma` намеренно: модерация
> работает через сырой SQL (`backend/src/routes/moderation.ts`, `backend/src/vkAuth.ts`).
> Их создаёт миграция `20261109_moderation`, удалять нельзя.

## Что входит в перенос

| Что | Куда | Как |
|---|---|---|
| Таблицы, колонки, индексы, FK, CHECK-ограничения | `fallengame` | 7 миграций из `backend/prisma/migrations` |
| Prisma Client (типы для кода) | `backend/node_modules/.prisma` | `prisma generate` |
| Данные игроков (если нужны) | `fallengame` | см. раздел «Перенос данных» |

## Перенос данных из старой базы (если нужно сохранить прогресс)

Новая база создаётся пустой. Если в старой (`the_fallen_db`) есть игроки:

**Вариант A — из pgAdmin:** правый клик по старой базе → **Backup…** (формат `Plain`,
только данные: вкладка **Data/Objects** → *Only data*, `--data-only`).
Затем в новой базе **Query Tool** → открыть файл дампа → выполнить.

**Вариант B — терминал:**

```bash
# только данные (схему уже создали миграции)
pg_dump --data-only --no-owner \
  "postgresql://fallen_user:ПАРОЛЬ@localhost:5432/the_fallen_db" > data.sql

psql "postgresql://fallen_user:ПАРОЛЬ@localhost:5432/fallengame" < data.sql

# контрольные цифры до и после
psql "postgresql://fallen_user:ПАРОЛЬ@localhost:5432/the_fallen_db" -c 'SELECT count(*) FROM "User";'
psql "postgresql://fallen_user:ПАРОЛЬ@localhost:5432/fallengame"   -c 'SELECT count(*) FROM "User";'
```

Если дамп падает на `_prisma_migrations` — это нормально, служебную таблицу переносить
не нужно: исключите её через `--exclude-table='_prisma_migrations'`.

## Ошибка «Can't reach database server at `localhost:5432`»

Это не ошибка Prisma и не ошибка кода: **PostgreSQL не запущен** (или слушает другой порт).
Prisma вообще не смогла открыть TCP-соединение, поэтому даже запрос не ушёл в базу.

Быстрая диагностика одной командой:

```bash
cd backend
npm run db:doctor
```

Скрипт проверяет: есть ли `.env`, разбирает `DATABASE_URL` (хост/порт/база/роль), пробует
соединение по TCP и, если порт закрыт, подсказывает команду запуска для вашей ОС.
Коды выхода: `0` — всё в порядке, `2` — порт недоступен, `1` — проблема в `.env`.

Что делать, если порт закрыт:

| ОС | Запуск PostgreSQL |
|---|---|
| Windows | Win+R → `services.msc` → служба `postgresql-x64-16` → **Запустить**. Или в PowerShell (администратор): `Get-Service *postgres*` / `Start-Service postgresql-x64-16` |
| macOS | `brew services start postgresql@16`, проверка `pg_isready` |
| Linux | `sudo systemctl start postgresql`, проверка `pg_isready` |
| Docker | поднять контейнер, порт должен быть проброшен: `-p 5432:5432` |

Дальше по порядку:

```bash
pg_isready -h localhost -p 5432     # "accepting connections" — сервер поднялся
npm run db:deploy                   # создать таблицы в базе fallengame
npm run db:status                   # "Database schema is up to date!"
npm run dev                         # запустить backend
```

> Совет для Windows: если PostgreSQL установлен, но служба не стартует, посмотрите
> «Журнал событий» → Windows Logs → Application и лог `C:\Program Files\PostgreSQL\16\data\log`.
> Частая причина — занятый порт 5432 другим экземпляром PostgreSQL
> (проверка: `netstat -ano | findstr :5432`).

## Частые проблемы

| Сообщение | Причина | Решение |
|---|---|---|
| `database "fallengame" does not exist` | базу не создали | в pgAdmin: правый клик по `Databases` → **Create → Database**, имя `fallengame`, владелец `fallen_user` |
| `password authentication failed` | пароль в `DATABASE_URL` не тот | сверьте с pgAdmin / `\password fallen_user` |
| `permission denied for schema public` | роль без прав | `GRANT ALL ON SCHEMA public TO fallen_user;` |
| `migrate deploy` пишет про drift | в базе уже есть посторонние таблицы | для чистой базы: удалить и создать заново; либо `prisma migrate resolve` |
| `P3009: failed migrations found` | прошлая миграция упала | посмотреть `SELECT * FROM "_prisma_migrations";`, затем `prisma migrate resolve --rolled-back <имя>` |
| Prisma не может скачать движки (нет интернета до `binaries.prisma.sh`) | сеть/прокси | применить SQL из `backend/prisma/migrations/*/migration.sql` вручную по порядку через pgAdmin Query Tool, затем `prisma generate` на машине с сетью |

### Ручной вариант без Prisma CLI

Если Prisma CLI недоступен, порядок применения файлов строго по имени:

```
20261021_clan_survivors      ← базовая схема (User, Clan, Weapon, Battle…)
20261105_player_progress
20261106_progress_energy
20261107_shared_boss
20261108_boss_keys
20261109_moderation
20261110_leaderboards
```

Каждый файл — обычный SQL, выполняется в pgAdmin Query Tool в новой базе. После этого
в `_prisma_migrations` записи не будет, поэтому позже лучше один раз выполнить
`prisma migrate resolve --applied <имя>` для каждого файла, чтобы Prisma не пыталась
применить их повторно.

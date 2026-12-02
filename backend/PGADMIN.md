# 🐘 Подключение pgAdmin к базе проекта The Fallen

Проект использует **PostgreSQL** через ORM **Prisma**. pgAdmin 4 — это графический клиент к
той же базе: он не меняет код и не нужен для работы игры, но удобен, чтобы смотреть таблицы,
править данные и делать бэкапы.

```
PostgreSQL (localhost:5432) ← backend (Prisma, DATABASE_URL) ← игра
        ↑
     pgAdmin 4
```

## 1. Какая база используется

| Параметр | Значение по умолчанию | Откуда берётся |
|---|---|---|
| Хост | `localhost` | `DATABASE_URL` в `backend/.env` |
| Порт | `5432` | там же |
| База | `the_fallen_db` (или `fallengame` — см. [PRISMA_TRANSFER.md](PRISMA_TRANSFER.md)) | там же |
| Пользователь | `fallen_user` | там же |
| Пароль | `fallen_password` | там же (поменяйте на свой) |

Строка подключения целиком:

```
postgresql://fallen_user:fallen_password@localhost:5432/the_fallen_db
```

> ⚠️ Не коммитьте `backend/.env`: в нём пароль. В репозитории лежит только шаблон
> `backend/.env.example`.

## 2. Создание базы и пользователя (если базы ещё нет)

Проще всего через pgAdmin: правый клик по `Databases` → **Create → Database…**
Но роль и права удобнее выдать SQL-ом: выделите базу `postgres` → **Tools → Query Tool**:

```sql
CREATE USER fallen_user WITH PASSWORD 'fallen_password';
CREATE DATABASE the_fallen_db OWNER fallen_user;
GRANT ALL PRIVILEGES ON DATABASE the_fallen_db TO fallen_user;
```

Проверка через терминал:

```bash
psql -U postgres -c "\l"
```

## 3. Регистрация сервера в pgAdmin

1. Откройте pgAdmin 4.
2. Правый клик по **Servers** → **Register → Server…** (в новых версиях: **Object → Register → Server**).
3. Вкладка **General**:
   - **Name**: `The Fallen (local)`
4. Вкладка **Connection**:
   - **Host name/address**: `localhost`
   - **Port**: `5432`
   - **Maintenance database**: `the_fallen_db`
   - **Username**: `fallen_user`
   - **Password**: `fallen_password`
   - галочка **Save password** (по желанию)
5. **Save**. Слева появится дерево:
   `Servers → The Fallen (local) → Databases → the_fallen_db → Schemas → public → Tables`

Полезно сразу включить **Disconnect**-предупреждение (pgAdmin 4 → File → Preferences → Dashboards),
чтобы случайно не выполнить запрос не на той базе.

## 4. Пароль без `sed` и кавычек — переменные окружения

<details>
<summary>Если psql просит пароль каждый раз</summary>

Linux/macOS (текущая сессия):

```bash
export PGPASSWORD='fallen_password'
psql -h localhost -p 5432 -U fallen_user -d the_fallen_db -c "\dt"
unset PGPASSWORD
```

Windows PowerShell:

```powershell
$env:PGPASSWORD = 'fallen_password'
psql -h localhost -p 5432 -U fallen_user -d the_fallen_db -c "\dt"
Remove-Item Env:PGPASSWORD
```

Постоянно — положите пароль в `~/.pgpass` (Linux/macOS) или `%APPDATA%\postgresql\pgpass.conf` (Windows):

```
localhost:5432:the_fallen_db:fallen_user:fallen_password
```

Файл должен быть доступен только владельцу: `chmod 600 ~/.pgpass`.
</details>

## 5. Какие таблицы вы увидите

Prisma создаёт таблицы по моделям `backend/prisma/schema.prisma` (имена — в кавычках, с заглавной буквы):

| Таблица | Что внутри |
|---|---|
| `User` | профиль игрока: уровень, опыт, валюты, экипировка |
| `Weapon`, `InventoryItem`, `ClothingItem` | оружие, инвентарь, одежда |
| `Clan`, `ClanMember`, `ClanApplication`, `ClanTaskProgress`, `ClanTaskEvent` | кланы и заявки |
| `FriendRequest`, `FriendSent` | друзья |
| `Quest`, `QuestProgress` | задания |
| `CasinoGame` | ставки казино (только игровые фишки) |
| `Zombie`, `Battle` | бои с зомби |
| `PlayerProgress` | сохранённый прогресс |
| `CoopBoss`, `CoopBossAttacker`, `CoopBossHit`, `CoopBossReward` | общие боссы |
| `LeaderboardScore` | рейтинг |
| `_prisma_migrations` | применённые миграции (не трогать вручную) |

Быстрый просмотр: `the_fallen_db → Schemas → public → Tables → User` → правый клик
**View/Edit Data → First 100 Rows**.

## 6. Команды в Query Tool (проверка, что всё связано)

```sql
-- пользователи и их уровень
SELECT id, "vkId", username, level, gold FROM "User" ORDER BY level DESC LIMIT 20;

-- сколько записей в кланах и на арене
SELECT (SELECT count(*) FROM "Clan") AS clans,
       (SELECT count(*) FROM "Battle") AS battles,
       (SELECT count(*) FROM "LeaderboardScore") AS scores;

-- применённые миграции
SELECT migration_name, finished_at FROM "_prisma_migrations" ORDER BY finished_at;
```

Однострочный вариант через терминал (без интерактивного редактора):

```bash
psql "postgresql://fallen_user:fallen_password@localhost:5432/the_fallen_db" -c "\dt"
```

## 7. Команды просмотра из проекта

В `backend/package.json` есть готовые скрипты — они берут строку подключения из `backend/.env`,
поэтому пароль не нужно набирать руками:

```bash
cd backend

npm run db:start    # применить миграции + сгенерировать Prisma Client
npm run db:psql -- -c "\dt"                                   # список таблиц
npm run db:psql -- -c 'SELECT * FROM "User" LIMIT 5;'          # выборка
npm run db:psql -- < backup.sql                                # восстановление из дампа
npm run db:studio   # Prisma Studio — просмотр данных в браузере (альтернатива pgAdmin)
```

`db:psql` — тонкая обёртка (`backend/scripts/psql.mjs`): если `psql` не установлен, она
подскажет альтернативы вместо непонятной ошибки.

## 7.1. Перенос структуры Prisma в другую базу

Новая база (например `fallengame`) создаётся применением миграций:

```bash
cd backend
# DATABASE_URL="postgresql://fallen_user:ПАРОЛЬ@localhost:5432/fallengame"
npm run db:setup     # prisma migrate deploy && prisma generate
npm run db:status    # "Database schema is up to date!"
```

Подробно (включая перенос данных, ручной SQL и типичные ошибки) — **[PRISMA_TRANSFER.md](PRISMA_TRANSFER.md)**.

## 8. Типичные ошибки

| Ошибка | Причина | Что делать |
|---|---|---|
| `connection refused` (порт 5432) | PostgreSQL не запущен | Windows: `net start postgresql-x64-16`; macOS: `brew services start postgresql`; Linux: `sudo systemctl start postgresql` |
| `password authentication failed for user "fallen_user"` | пароль в pgAdmin ≠ пароль в `DATABASE_URL` | сверьте строку подключения и `backend/.env` |
| `database "the_fallen_db" does not exist` | база не создана | выполните SQL из п. 2 |
| `permission denied for schema public` | роль без прав | `GRANT ALL ON SCHEMA public TO fallen_user;` |
| В pgAdmin пусто, таблиц нет | миграции не применены | `cd backend && npx prisma migrate dev` |
| `Prisma Client could not connect` у backend | тот же `DATABASE_URL`, но сервер выключен | поднимите PostgreSQL, затем `npx prisma generate` |

## 9. Что НЕ стоит делать из pgAdmin

- **Не запускайте `prisma migrate` и правки схемы вручную** параллельно: структуру меняет только
  Prisma (`backend/prisma/migrations`), иначе миграции разъедутся.
- **Не удаляйте строки из `_prisma_migrations`.**
- Для массовых правок данных делайте бэкап (п. 10) и работайте в транзакции:

```sql
BEGIN;
UPDATE "User" SET energy = 100 WHERE energy < 100;
-- убедитесь, что затронуто столько строк, сколько ждали
COMMIT;
```

## 10. Бэкап и восстановление из pgAdmin

**Бэкап:** правый клик по `the_fallen_db` → **Backup…** → формат `Plain` или `Custom`,
файл `the_fallen_YYYY-MM-DD.sql`, кнопка **Backup**.

**Восстановление:** правый клик по базе → **Restore…** → выбрать файл.

Из терминала:

```bash
pg_dump "postgresql://fallen_user:fallen_password@localhost:5432/the_fallen_db" > backup.sql
psql "postgresql://fallen_user:fallen_password@localhost:5432/the_fallen_db" < backup.sql
```

## 11. Подключение к базе на сервере (не localhost)

Если PostgreSQL живёт на VPS, в pgAdmin укажите:

- **Host**: IP или домен сервера,
- **Port**: порт PostgreSQL (по умолчанию 5432),
- **SSL**: вкладка **SSL** → **SSL mode**: `require`, если сервер это требует,
- **Maintenance database**: `postgres` (если `the_fallen_db` не видна — нет прав).

Проверьте, что порт закрыт для посторонних: `ss -ltnp | grep 5432` и правила файрвола
должны пускать только ваш IP. Пароль `postgres`/`fallen_password` на публичном сервере
недопустим — задайте длинный уникальный.

// Обёртка psql: подставляет строку подключения из backend/.env,
// чтобы не дублировать логин и пароль в командах.
// Запуск: npm run db:psql -- -c "\dt"
import { spawnSync } from 'node:child_process';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL не задан. Запустите через npm (он читает backend/.env) или задайте переменную вручную.');
  process.exit(1);
}

const args = [...process.argv.slice(2)];
const result = spawnSync('psql', [url, ...args], { stdio: 'inherit' });

if (result.error?.code === 'ENOENT') {
  // psql не установлен — это не ошибка проекта, подсказываем альтернативы.
  console.error('Не найден psql. Варианты:\n' +
    '  • установите клиент PostgreSQL (пакет postgresql-client) и повторите;\n' +
    '  • откройте базу в pgAdmin по инструкции backend/PGADMIN.md;\n' +
    '  • либо `npm run db:studio` — браузерный просмотр данных Prisma Studio.');
  process.exit(127);
}
process.exit(result.status ?? 1);

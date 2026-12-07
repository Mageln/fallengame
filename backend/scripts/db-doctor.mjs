// Диагностика доступа к базе: `npm run db:doctor`
// Проверяет ровно те причины, из-за которых Prisma пишет
// "Can't reach database server at `localhost:5432`".
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { Socket } from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, '../.env');
const ok = (m) => console.log(`  ✅ ${m}`);
const bad = (m) => console.log(`  ❌ ${m}`);
const warn = (m) => console.log(`  ⚠️  ${m}`);

const checkPort = (host, port, timeout = 2500) => new Promise((res) => {
  const socket = new Socket();
  const done = (reachable, reason) => { socket.destroy(); res({ reachable, reason }); };
  socket.setTimeout(timeout);
  socket.once('connect', () => done(true));
  socket.once('timeout', () => done(false, 'таймаут: порт не отвечает'));
  socket.once('error', (error) => done(false, error.code === 'ECONNREFUSED'
    ? 'connection refused: на порту никто не слушает'
    : error.code === 'ENOTFOUND' ? 'хост не найден' : `${error.code}: ${error.message}`));
  socket.connect(port, host);
});

const commandExists = (cmd) => {
  const probe = process.platform === 'win32' ? 'where' : 'which';
  return spawnSync(probe, [cmd], { stdio: 'ignore' }).status === 0;
};

console.log('\n🔎 Диагностика базы данных The Fallen\n');

// 1. Файл окружения и строка подключения
console.log('1. Настройки подключения');
if (!existsSync(envPath)) {
  bad('backend/.env не найден — Prisma не знает, к какой базе подключаться.');
  console.log('     Исправление: cp .env.example .env и заполните DATABASE_URL.\n');
  process.exit(1);
}
ok('backend/.env найден');

const url = process.env.DATABASE_URL;
if (!url) {
  bad('DATABASE_URL не задан. Запускайте через npm (он читает .env) либо задайте переменную вручную.');
  process.exit(1);
}

let parsed;
try {
  parsed = new URL(url);
} catch {
  bad('DATABASE_URL не является корректным URL.');
  console.log('     Ожидается: postgresql://ПОЛЬЗОВАТЕЛЬ:ПАРОЛЬ@ХОСТ:ПОРТ/ИМЯ_БАЗЫ');
  process.exit(1);
}

const host = parsed.hostname;
const port = Number(parsed.port || 5432);
const dbName = parsed.pathname.replace(/^\//, '');
if (!['postgresql:', 'postgres:'].includes(parsed.protocol)) {
  warn(`протокол ${parsed.protocol} — Prisma ожидает postgresql://`);
}
ok(`хост ${host}, порт ${port}, база «${dbName}», пользователь «${parsed.username}»`);

// 2. Файл .env.prisma (если используется) и переопределение схемы
const schemaPath = resolve(here, '../prisma/schema.prisma');
if (existsSync(schemaPath)) ok('prisma/schema.prisma найден');

// 3. Сетевой доступ к порту — самая частая причина ошибки
console.log('\n2. Доступность сервера PostgreSQL (это и есть причина ошибки Prisma)');
const net = await checkPort(host, port);
if (net.reachable) {
  ok(`TCP ${host}:${port} отвечает`);
} else {
  bad(`TCP ${host}:${port} недоступен — ${net.reason}`);
  console.log(`     Prisma не может подключиться, потому что PostgreSQL не запущен или слушает другой порт.\n`);
  console.log('     Как поднять PostgreSQL:');
  if (process.platform === 'win32') {
    console.log('       • Службы: Win+R → services.msc → служба «postgresql-x64-XX» → Запустить');
    console.log('       • PowerShell (администратор): Get-Service *postgres*; Start-Service postgresql-x64-16');
    console.log('       • Если ставили через installer — запустите «pgAdmin 4» и проверьте, что сервер виден слева.');
  } else if (process.platform === 'darwin') {
    console.log('       • brew services start postgresql@16   (или ваша версия)');
    console.log('       • Проверка: pg_isready -h localhost -p 5432');
  } else {
    console.log('       • sudo systemctl start postgresql');
    console.log('       • Проверка: pg_isready -h localhost -p 5432');
  }
  console.log(`       • Другой порт? Тогда укажите его в DATABASE_URL: ...@${host}:ПОРТ/${dbName}`);
  console.log('       • PostgreSQL только в Docker? Поднимите контейнер или пробросьте порт -p 5432:5432.');
  process.exit(2);
}

// 4. Клиент psql
console.log('\n3. Клиент psql');
if (commandExists('psql')) {
  ok('psql найден');
  const probe = spawnSync('psql', [url, '-tAc', 'select 1'], { encoding: 'utf8' });
  if (probe.status === 0) {
    ok(`подключение и запрос работают (база «${dbName}» доступна)`);
  } else {
    bad(`psql не смог подключиться: ${(probe.stderr || '').trim().split('\n')[0]}`);
    console.log('     • пароль не совпадает с DATABASE_URL → смените пароль роли или строку подключения;');
    console.log(`     • база не создана → CREATE DATABASE "${dbName}";`);
    console.log('     • прав на схему нет → GRANT ALL ON SCHEMA public TO <пользователь>;');
  }
} else {
  warn('psql не установлен — проверка запросов пропущена (pgAdmin работать сможет и без него)');
}

// 5. Миграции
console.log('\n4. Схема базы');
console.log('  Проверить миграции: npm run db:status');
console.log('  Применить их (создаст таблицы в новой базе): npm run db:setup\n');

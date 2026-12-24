# AGENTS.md

VK Mini App "The Fallen" / «Последний рубеж»: React 18 + VKUI + Vite frontend, Express + Prisma + PostgreSQL 18 backend.

## Commands

- **Docs are stale.** `README.md` says `yarn`; `RUN_INSTRUCTIONS.md` says `npm run dev` / `npm run dev:frontend` — neither script exists. Trust `package.json` and `backend/package.json`.
- Frontend dev server (5173), from repo root: `npm start`
- Backend dev server (3001, tsx watch): `cd backend && npm run dev`
- Lint (ESLint, zero warnings allowed): `npm run lint`
- Build (`tsc && vite build` → `build/`, not `dist/`): `npm run build`; deploy: `npm run deploy`
- All frontend tests (~25s, 166 tests): `npm test` (`node --test tests/*.test.mjs`)
- One frontend test: **`node` is not on PATH in bash** (only Windows Node v26 exists). Use:
  `"/mnt/c/Program Files/nodejs/node.exe" --test tests/arena.test.mjs`
  `npm`/`npx` work via the Windows shim; bare `node` fails.
- Backend tests: `cd backend && npm test`. It runs `npm run build` first because backend tests import `../dist/*.js` (tsc + esbuild bundle of `scripts/progress-engine.ts`). To run one: rebuild first, then `"/mnt/c/Program Files/nodejs/node.exe" --test tests/<name>.test.mjs`. Integration tests may need PostgreSQL/env.
- Backend env: `backend/.env` exists locally (gitignored; template `backend/.env.example`); PostgreSQL 18 runs on localhost:5432. DB scripts in `backend/`: `db:status`, `db:doctor`, `db:psql`, `db:migrate`, `db:setup`.

## Architecture / quirks

- Shared game rules in `src/game/*` are the single source for client and server: `backend/scripts/progress-engine.ts` re-exports them and the backend build bundles that file with esbuild. After changing shared rules, run **both** frontend and backend tests.
- Reducers: `src/game/reducer.ts` is the entrypoint; `battleReducer.ts`, `raidReducer.ts`, `inventoryReducer.ts` are split out (README has the map). Canvas UI lives in `src/components/FallenCanvas/` (`drawUI.ts`, `drawMapRaids.ts`, `drawBossModal.ts`, `drawBossFight.ts`).
- Frontend tests load TS/TSX directly through Vite `createServer().ssrLoadModule()` — no pre-build needed. Some tests assert asset invariants (e.g. 25 weapon ids, hand-layer PNGs exactly 402×600 under `tools/weapon-layers/hands/`), so asset edits can fail tests.
- Art pipeline: `tools/*.py` generate character/weapon part layers under `public/characters/parts` and `tools/weapon-layers` (needs Python Pillow + numpy; SVG clothing needs node `@resvg/resvg-js`). Don't hand-edit derived outputs.
- Vite build `outDir` is `build/` (committed, along with `build.zip`); `.gitignore` only ignores `dist/`. Dev proxy covers only `/api/progress`, `/api/moderation`, `/api/leaderboards`, `/api/shop`, enabled by root `.env` `BACKEND_PROXY_TARGET`.
- Backend routes (`backend/src/index.ts`): `/api/moderation`, `/api/leaderboards`, `/api/progress`, `/api/user`, `/api/game`, `/api/shop`, `/api/casino`, plus `/clans`, `/api/clans`, `/api/clan`; health at `/health`. Feature docs are in `backend/*.md`.

## Git gotcha (repo on Windows drive)

- Worktree files are CRLF while the Git index is LF and `core.autocrlf` is unset, so `git status` reports ~257 modified files with equal +/- counts (line-ending-only; `git diff --ignore-cr-at-eol` is empty).
- Never `git add -A` / `git add .` / `git commit -a`; stage only files you intentionally changed. Don't normalize line endings repo-wide.
- Remote: `https://github.com/Mageln/fallengame.git`. Don't merge or push unless asked.

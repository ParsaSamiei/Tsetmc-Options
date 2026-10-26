# tsetmc-options

University course project (IUST, Trading Algorithms, Phase 1): a local web platform that discovers, crawls, stores, cleans, and serves **tick data** for the Iranian **options** market from TSETMC.

Phase 1 covers 25 underlyings and their option contracts (active and expired) from 1402 onward. Phase 2 (AI research) is out of scope.

```
TSETMC  →  crawler (Node)  →  data/raw gzip files
                                ↓ cleaner
                         PostgreSQL (ticks, quality, candles)
                                ↓ Prisma
                         Next.js API + Persian RTL UI
```

## Status

Roadmap **Step 3** (daily history + tick-job planner) is in place. The tick worker is Step 4.

## Prerequisites

- macOS, Docker Desktop, Node 22 (`nvm use` from `.nvmrc`)
- Free disk: keep at least 10 GB free; the full crawl must stay under ~50 GB (see `docs/03-architecture.md`)

## One-command start

```bash
cp .env.example .env
docker compose up --build
```

Then open [http://localhost:3000](http://localhost:3000). The server is bound to localhost only.

Daily development (Postgres in Docker, app on the host):

```bash
docker compose up -d db
npx prisma migrate dev
npm run dev
```

Seed (after Step 6): `docker compose --profile seed run --rm seed` — not implemented yet.

Crawler (host, Postgres must be up):

```bash
npm run crawler -- report
npm run crawler -- discover --from 2026-10-17 --to 2026-10-17 --offline
npm run crawler -- info --offline --watch
npm run crawler -- daily --offline --insCode 637801642303120
npm run crawler -- plan --dry-run
npm run crawler -- status
```

`--offline` reads saved fixtures / `data/raw` and does not call TSETMC. A live one-day discover: `npm run crawler -- discover --from 2023-06-14 --to 2023-06-14`. Do not start the full 1402–today walk until the queue/worker in Step 4 is in place. Long runs: `caffeinate -i npm run crawler -- work` (not implemented yet).

## Data directory

- `data/raw/` — gzipped HTTP responses, source of truth (gitignored)
- `RAW_DATA_DIR` may point at an external SSD
- Database is a rebuildable derivative except the job queue and instrument registry

## Disk

Measure bytes per tick after the first real slice before crawling 1403/1402. Docker Desktop’s disk image grows and does not shrink; set a limit in Docker Desktop → Settings → Resources.

## Links

- Docs: `docs/` (start with `docs/00-ai-instructions.md`)
- GitHub: _add the repository URL_
- Trello: _add the board URL_

## AI usage disclosure

This project was built with the help of AI coding assistants (Cursor). They were used for scaffolding, code generation, and tests. All code is reviewed by the student and must be explainable in the oral defense. Prompts and instructions used are in `docs/`.

## Known gaps

- Course said 25 underlyings. Option-watch on 18 Oct 2026 listed 18; union with the 2026-10-17 discover day is **26** (kept as-is).
- Offline `info` only has four saved `GetInstrumentInfo` bodies; other contracts get identity from the discover/watch rows until a live `info` run.
- Tick crawl (`crawl` / `work`), cleaner, and charts are not built yet.
- “Unified sequence” (chain / stream) definitions still need TA confirmation.

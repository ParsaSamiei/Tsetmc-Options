# Development Guidelines

Context: solo developer, single repo, graded partly on **GitHub and Trello evidence** and on being
able to **explain every file** in an oral defense.

## Language and tooling

- TypeScript `strict: true` everywhere (web, crawler, lib). Path aliases (`@/lib`, `@/components`).
- ESLint (Next.js config) + Prettier, run on commit via `husky` + `lint-staged`.
- Node: current LTS (pin in `.nvmrc` and `engines`). Pin dependency versions (lockfile committed).
- Comments explain **why**, not what. Names should make the "what" obvious.
- Prefer small pure functions for logic that needs tests (parsing, time conversion, backoff,
  guards). Keep I/O at the edges.

## Testing (right-sized)

Must have (these are where bugs would silently corrupt data):

- Time conversion (`src/lib/time.ts`), including the course example `2023-05-24 09:00:05` → `05:30:05Z`.
- Parser and cleaner: ordering, same-second `seq`, each validation rule, quality ratio/status.
- Crawler: backoff schedule, market-hours guard, job state transitions, atomic raw write, circuit
  breaker, disk guard. Use a **local mock server** (no real TSETMC requests in tests or CI).
- API handlers: param validation and one happy path each.

Skip: heavy E2E, visual regression. Optionally one Playwright smoke test (home page loads, a contract
page renders from seed data) if time remains.

## Git conventions

- `main` is protected by habit: **no direct pushes**. Feature branches like `feature/crawler-queue`,
  `fix/hepoch-padding`; merge via PR even though solo (self-review with a checklist).
- **Conventional Commits**: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.
- Commit with your own GitHub account; small commits, one concern each. The course grades
  commit/PR evidence.
- Each PR description: what changed, how to test, new dependencies and why, screenshots for UI.
- Link each PR to a **Trello card** (max two cards "In progress" at a time, as the course requires).
  Trello lists: Backlog → Sprint → In progress → Review → Done.

## CI

GitHub Actions on PR and push to `main`: install, lint, typecheck, unit tests, `prisma validate`,
build. No deployment job (local project). Tests use a Postgres service container and the seed
fixtures, never real crawled data.

## Environment and secrets

- `.env.example` committed with every variable documented; `.env` gitignored.
- No API keys are expected for TSETMC; DB credentials are local-only but still come from `.env`.
- Docker image/package versions are **pinned** (no `latest`).

## AI usage disclosure (course requirement)

`README.md` must contain a section like:

```
## AI usage disclosure
This project was built with the help of AI coding assistants (<names>). They were used for:
<code generation / debugging / docs / test writing / ...>. All code was reviewed by me and I can
explain every file. Prompts/instructions used are in docs/.
```

Update it as the tools used change. The student must be able to explain any file when asked, and to
make a small live change. Keep code simple enough for that.

## README must include

Project description, architecture diagram, prerequisites (macOS, Docker Desktop, Node), one-command
start, seed command, how to run the crawler/cleaner, data directory layout, disk requirements,
known gaps, AI usage disclosure.

## Documentation habits

- `docs/` is the source of truth. Update `02-tsetmc-api.md`/`docs/api-findings.md` after any API
  discovery, and `04-database-schema.md` whenever `schema.prisma` changes.
- Record measured numbers (bytes per tick, requests/min, failure rate, coverage) in the README or
  `docs/measurements.md` as they are learned; they feed the 6–8 page course report.

## Definition of done (mirrors `00-ai-instructions.md`)

Merged via PR, tests/validation pass, documented, runs on the Mac, runs in Docker (once Step 9 is
reached), explainable by the student.

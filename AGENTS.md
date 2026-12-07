# AI Agent Instructions

> **Start here.** Then [docs/AI_CONTEXT.md](./docs/AI_CONTEXT.md) for the project overview and [docs/README.md](./docs/README.md) for the documentation index. This file holds what an agent needs before its first command: login, the two write roles, where to look, the non-negotiable constraints, and migration-ledger repair. The hard rules themselves live in [CLAUDE.md](./CLAUDE.md); per-feature history lives in `docs/recent-features/` (one fragment per PR) — grep it, don't duplicate it here. When something on this page changes, amend the line that holds it (`CLAUDE.md` → *Amend, don't add*).

---

## Quick orientation

**PipeTooling** — workflow management for master plumbers. React + TypeScript + Supabase, deployed to GitHub Pages. 9 user roles; four major systems (Projects/Workflows, Bids, Materials, Checklist) plus Jobs, Estimates, Banking, People/Payroll, Prospects, Schedule Dispatch, Documents, Map. ~730 tables, all with RLS; ~200 Edge Functions.

---

## Logging in as an agent — password-free dev login

**Need an authenticated session to run, test, or verify the app? Do not stop at the email/password screen.** Local dev has a built-in login:

1. Start the app: `npm run dev` (use the port Vite prints — usually `5173`; any port works, so parallel sessions run on 5174/5177/…).
2. Open `http://localhost:<port>/dev-login?as=1&to=/<path>` — e.g. `http://localhost:5173/dev-login?as=1&to=/settings`. It fires on page load, once per URL: mints a magic link via the `dev-login` Edge Function, verifies the token on the current origin, and lands on `to=` (default `/dashboard`).
3. The identity is fixed: dev login **always signs in as `robert@douglasmining.com`** (`as=` only triggers it; `as=twin:<role>[:<n>]` signs in as that twin instead). That is a **prod account on prod data** — verify read-only unless the task is a write.

**The deployed app, in the Claude app's browser pane** (v2.6124): `node scripts/dev-pane-login.mjs [/path]` prints one single-use magic link from the same function and secret, landing on clicktooling.com; navigate the pane to it and the pane stays signed in across app restarts (its profile persists). Same identity, so the rule on the live app is: read as the task needs; a session may make test rows to try a flow, only under the **ZZ test** name the repo uses, and deletes every one before it ends; it never changes a real customer's or person's row.

**The deployed app, on an Android emulator**: `scripts/android-emulator.sh signin [/path]` hands the same single-use link to the emulator and never prints it; the rest is [`docs/ANDROID_EMULATOR.md`](docs/ANDROID_EMULATOR.md). Same identity and the same rule.

**ZZ test rows need no approval** (Taunya, 2026-10-30): a session makes, edits and deletes rows named `ZZ Test …` (a customer, a supply house, a job, a bid, a contact, a person, a box) on prod or the dev server without asking, as the walk needs, under three conditions it keeps itself: the name starts with `ZZ Test`; nothing leaves the building because of it (no text, email, invoice, notice or payment to a real number, address or account — a ZZ Test contact gets a made-up address, and a send is a dry run or goes to a test inbox); and every row it made is deleted before the session ends, with the report naming what was made and that it is gone. A row a session cannot delete (a trigger's, a ledger's, a sent copy) is named in the report instead. A ZZ Test person who needs a login is made on People → Users → **+ Hire** with *Make a link, send no email*, a dev's choice, so no mail is tried and nobody types a password. Real rows are never touched or renamed to pass as test rows.

**Requirements:** `VITE_DEV_LOGIN_SECRET` in `.env.local` + server-side `DEV_LOGIN_SECRET`. **Safety:** gated on `import.meta.env.DEV`; production builds redirect `/dev-login` → sign-in. Details: [`docs/EDGE_FUNCTIONS.md`](./docs/EDGE_FUNCTIONS.md) → dev-login · [`src/pages/DevLogin.tsx`](./src/pages/DevLogin.tsx) · [`supabase/functions/dev-login/index.ts`](./supabase/functions/dev-login/index.ts).

## Writing to the database as an agent — two least-privilege roles

Agent work that writes records goes through one of two Postgres roles, each scoped to one job and one validated RPC — **use them instead of `postgres`/service-role**, which bypass every guard. Both connect through the session pooler (`user=<role>.yewfzhbofbbyvkvtaatw`) with credentials only in `.env.local` (`HR_AGENT_DB_PASSWORD`, `COST_AGENT_DB_PASSWORD`); RLS binds them like any user; dry-run first and plan in a human-readable file. The conventions are in each contract doc. The dev MCP server reaches the same two entrypoints as the signed-in dev, plan → apply, and writes what no Postgres role covers through its own dev-gated dry-run wrappers under the same rule — [`docs/dev-mcp/README.md`](./docs/dev-mcp/README.md).

| Role | What it may do | Entrypoint | Contract |
|---|---|---|---|
| `hr_agent` | HR-file entries, a person's summary/narrative, exhibit metadata (People → HR, dev-only) | `public.hr_agent_write(jsonb)` | [`docs/HR_FILES.md`](./docs/HR_FILES.md) |
| `cost_agent` | Move job cost as a recorded, reversible batch — bank allocations, supply-house invoice allocations, clock sessions, `ESTIMATE` charges, thread notes | `public.cost_batch_apply(jsonb, dry_run)` / `public.cost_batch_revert(uuid, text)` | [`docs/COST_BATCHES.md`](./docs/COST_BATCHES.md) |

---

## Where to look for…

Full index: [docs/README.md](./docs/README.md). The fast pointers:

| Need | Go to |
|---|---|
| Unfinished, hand-off-ready projects | [`to-dos/README.md`](./to-dos/README.md) — one file per project (ask, decision, mock-up, plan, verify recipe). The in-app Punch list (`/punch-list`) is rendered from each to-do's front matter at build time (`npm run check:todos` in CI): change the to-do file; nothing generated is committed. |
| Database schema, tables, columns | `docs/PROJECT_DOCUMENTATION.md` → Database Schema; generated types `src/types/database.ts` |
| Role permissions (9 roles) / adding a role | `docs/ACCESS_CONTROL.md` (authoritative) / `docs/ADDING_A_NEW_ROLE.md` |
| Term definitions / feature names | `docs/GLOSSARY.md` |
| History of any feature or surface | grep `docs/recent-features/` (one `v2.NNNN.md` per PR since 2026-08-20) and the frozen `docs/RECENT_FEATURES.md` |
| Migration history / ledger alignment | `docs/MIGRATIONS.md` + `docs/migrations/`; `npm run check:migration-drift` |
| Version numbers, migration stamps, punch-list numbers and who is working where, across machines | `docs/SESSIONS.md`; `npm run claim` reserves a version, a migration stamp (`--migration`) or a punch-list number (`--todo`) on GitHub (`refs/claims/*`), `npm run sessions` shows the board and collisions, `npm run sessions -- --brief` prints the paragraph to hand an agent on another machine |
| Edge Functions reference | `docs/EDGE_FUNCTIONS.md`; `npm run check:edge-drift` (what is behind on prod), `npm run check:edge-bundles` (every function links, and uploads under 4.5 MB, `dev-mcp` under its own 10 MB) |
| Digital twins (the robots) and the MCP servers an agent connects through | `docs/twins/HANDOFF.md` (state + operation), `docs/EDGE_FUNCTIONS.md` → twin-mcp (every verb), `docs/dev-mcp/README.md` (the dev server: read the app as yourself over GET, write through its plan → apply verbs), `to-dos/mcp-servers.md` (addresses, naming, what is left) |
| Bids system | `docs/BIDS_SYSTEM.md`; the maps start at `docs/BIDS_TABS_ARCHITECTURE.md` |
| Decomposing a large page | `npm run map -- <file>` (the file's fact sheet — read it before the source), `docs/PAGE_DECOMPOSITION_PLAYBOOK.md`, then the per-page architecture map; the order of work is `to-dos/decomposition-queue.md` |
| Salaried clock/schedule sync | `docs/SALARY_CLOCK_SESSIONS.md` |
| Company timezone rules | `docs/TIME_AND_ZONES.md`; `APP_CALENDAR_TZ` in `src/utils/dateUtils.ts`; `npm run check:timezone` |
| App looks down / crash / Supabase load | `docs/DB_FREEZE_RUNBOOK.md` first (lock pileup vs instance stall — before any restart), then `docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md` → `docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md`; capture with `scripts/capture-supabase-incident.sh` |
| White screen, RPC 404, sign-in issues | `docs/TROUBLESHOOTING.md` |
| SPA reload / deep-link 404 mechanics | `src/lib/hardReload.ts` + `index.html` |
| User-facing help guides | `src/content/help/*.md` (ship with features — `CLAUDE.md`) |

---

## Critical constraints (non-negotiable)

1. **Migrations**: append-only; created with `supabase migration new <snake_case>` (never invent or reuse a timestamp — a version is immutable once applied); numbered from `origin/main`; opened with `SET lock_timeout = '3s';`; applied only by `supabase db push` after the file is on `main`; CREATE TABLE closed with the two read-only block calls, the twin fence call and, since v2.6572, the archived fence call `apply_archived_read_blocks()` (CI-checked, `scripts/check-migrations.sh` rule 6). The full rule: `CLAUDE.md` → DB migrations. CI never applies migrations. The Supabase MCP is for reads (`list_tables`, `list_migrations`, read-only `execute_sql`, logs, advisors) — never `apply_migration`, never DDL through `execute_sql`.
2. **Always add RLS policies** — every new table needs SELECT/INSERT/UPDATE/DELETE coverage for all 9 roles. A policy or function that lists roles by hand names the controller wherever it names the assistant, or calls `is_assistant()` (`docs/ACCESS_CONTROL.md`).
3. **Regenerate types after schema changes** — `npm run gen-types:linked` (or `gen-types:local`) rewrites `src/types/database.ts` and, since v2.7256, the edge kernel copy's slim `types/database.ts` after it; ship both as one `chore(types)` PR after the push (`edgeKernels.test.ts` fails a types PR that skips the copy).
4. **No `any`** — TypeScript strict mode; use proper types or `unknown`.
5. **Wrap Supabase calls** in `withSupabaseRetry()` from `@/utils/errorHandling`.
6. **Test all 9 roles** — dev, master_technician, assistant, controller (assistant-like + payroll access), subcontractor, helpers (UI "Helper"), estimator, primary, superintendent.
7. **Company time zone** — `APP_CALENDAR_TZ` from `src/utils/dateUtils.ts` (Edge: `supabase/functions/_shared/appTimeZone.ts`); no new `'America/Chicago'` literals (`npm run check:timezone`); a stored instant's day is `calendarYmdInAppTzFromIso(iso)`, never its first ten characters.
8. **Realtime** — `useRealtimeChannel` from `src/hooks/useRealtimeChannel.ts` for every `postgres_changes` listener, filtered server-side via the `filter` string; don't add tables to the `supabase_realtime` publication casually.
9. **Branch + PR** — `main` is protected. Branch → PR (`gh pr create --fill`) → CI `checks` (typecheck + lint + the tests near the change, and it reads *skipped* when every leg passed) green → the merge queue (the *main merge queue* ruleset: squash, all-green, six entries built at once and five merged, a 240-minute check timeout — v2.6395) runs `checks` once more on the merged content, with the whole suite, and squash-merges; nothing on `main` gates on them again: `deploy.yml` only builds and deploys (its `npm run build` still runs `tsc -b`, and since v2.6119 its build job runs `check:calls-ahead --prod`, holding the deploy while the client calls what only an unpushed migration creates), and `warm-caches.yml` re-runs typecheck and lint on each merge only to save the `.cache` every PR and queue build restores. Run `npm run typecheck && npm run lint && npm test && npm run build` locally first, the whole suite being the queue's alone since v2.8596 (the typecheck takes a machine-wide lock, so two worktrees' typechecks run one after the other — `docs/SESSIONS.md` → One typecheck at a time; `TYPECHECK_NO_LOCK=1` skips it, as CI does) — a PR's own `checks` never builds (the merge queue's build does, with `vite build` and `check:built-page`, and so does `deploy.yml`), so a change to a glob, an asset import, `vite.config.ts` or `index.html` is proven by a local `npm run build`, never by a green PR. A merge is not a deploy: a thread that merges a client change reads it on the live site with `npm run check:live -- <PR number>` (exit 0 when it is live, 1 when not yet) before it reports the change done, never the merge alone, because a deploy can fail after a green merge and tell no thread (a failed one opens an issue: [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md) → *A deploy of `main` that failed*). Never `git add -A`.
10. **Theme tokens, not raw hexes** — CSS variables from `src/index.css`; CI runs `node scripts/theme-tokenize.mjs --check src`.
11. **Docs ship with the PR** — release note + `docs/recent-features/` fragment, migration and edge-function fragments, help guide, specialist doc: `CLAUDE.md` → Working conventions. Amend the line that holds a fact; never append feature detail to this file, `docs/AI_CONTEXT.md`, or `docs/README.md`.
12. **Made-up names** — the repo is public: a test, a help guide, a release note, a doc, a to-do card or a note in the code names no real customer, GC, owner or job, and no real street address, job number, phone number or email; it uses an invented one (a phone number keeps its area code and takes a 555-01xx number, which is never issued).

---

## Migration ledger drift (linked project)

First `npm run check:migration-drift` (CI runs it daily). If it reports drift, read `CLAUDE.md` → DB migrations before touching anything — careless repairs re-create the mess the 2026-07-04 ledger rewrite cleaned up (backup at `supabase_migrations._schema_migrations_backup_20260704`). Inspect with `supabase migration list --linked`; every applied version should appear in both the Local and Remote columns.

Break-glass repairs (understand what happened before running either):
- **Remote-only version** (a ledger row with no repo file): `supabase migration repair --status reverted VERSION --linked` — edits the history table only; runs no DOWN, drops nothing.
- **Push fails "already exists"** (DDL applied but never recorded): `supabase migration repair --status applied VERSION --linked`, then `supabase db push --linked` (`--include-all` for out-of-order timestamps).

last_updated: 2026-12-07

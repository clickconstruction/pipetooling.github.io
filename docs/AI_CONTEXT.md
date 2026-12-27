# AI Context - Quick Project Overview

> **Purpose**: A genuinely quick overview of PipeTooling for AI agents and new developers. Read [`../AGENTS.md`](../AGENTS.md) first (constraints + dev login), this second, then the specialist doc for your task ([`README.md`](./README.md) index). Per-feature history lives in [`recent-features/`](./recent-features/) (fragments since 2026-08-20) and the frozen [`RECENT_FEATURES.md`](./RECENT_FEATURES.md) archive — grep them; never append feature detail to this file.

---

## Project in 30 Seconds

**PipeTooling** is a workflow management system for master plumbers to track work across multiple projects and crews.

- **Domain**: Commercial/residential plumbing project management + bid estimation
- **Stack**: React 18 + TypeScript (strict) + Supabase (PostgreSQL + Auth + RLS + Edge Functions), Vite, GitHub Pages
- **Users**: 9 roles with layered access control — dev, master_technician, assistant, controller (assistant-like + payroll access), subcontractor, helpers (UI "Helper"), estimator, primary, superintendent
- **Major systems**:
  1. **Projects/Workflows** — ongoing work tracking: customers → projects → workflow stages → line items
  2. **Bids** — estimation from Bid Board through pricing and follow-up. [Role access](./BIDS_SYSTEM.md#role-access) explains how [tab keys](../src/lib/bids/bidsTabAccess.ts) map to grouped controls.
  3. **Materials** — supply houses, price book, templates, purchase orders, PO Generator ledger (`docs/MATERIALS_TABS_ARCHITECTURE.md`); what is in a job's cages and boxes on site, `docs/MATERIALS_ON_SITE_ARCHITECTURE.md`
  4. **Checklist** — recurring tasks: Today / History / Review / Manage / Roadmap
- **Major subsystems**: Jobs (ledger, Pipeline board, billing, AR, Lien desk, Legal desk, GC Review), Estimates (internal proposals + customer acceptance), Banking (Mercury + Stripe, accounting labels), People (payroll, hours, employment, contracts), Prospects (the cold-call deck in three lanes, customers, jobs to GC and subs for the bench, + the Team hiring board), Schedule Dispatch, Quickfill (the office's daily loop of stations), Documents, Map, Tally, GC mode (`/gc`: we are the general contractor and trades quote to us; PROJECT_DOCUMENTATION §20, every GC table's door in `src/lib/gc/doors.ts`; the Messages system's map is `docs/MESSAGES_ARCHITECTURE.md`, its kernels and tables listed in the Glossary's **Messages** entry), Messages for the company's own customers (`/messages`: Follow up's lanes for every kind of person, the thread window, the job box, Job Mode's door and its On my way press with the tech's bio (`src/lib/bio/`), the two inboxes, the reply push, and since punch list #115 Tell the customer (every text or email to a customer pressed or seen by a person: the sheet on a booking and an estimate, Today's sends, call tasks) — the plan is `docs/MESSAGES_RESIDENTIAL_BUILD_PLAN.md`, its row in `docs/README.md` → Plans), Training (`/training/<slug>`: courses the crew takes at their own pace, each with a clock, the policy the owner's or a dev's in Settings → Training; PROJECT_DOCUMENTATION §23)

---

## Branch workflow

`main` is protected: every change lands through a PR whose CI `checks` job ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml), run on the PR with the tests near its change and again by the merge queue on the merged content with the whole suite, never on `main` itself) and `sql-beds` gate ([`.github/workflows/sql-beds.yml`](../.github/workflows/sql-beds.yml): the whole-schema SQL beds, run only when a bed's file changed, since v2.6372 dealt into legs (at most 40 beds since v2.6455) that run eight at a time on one runner each, each leg applying the migrations once into a saved copy that most beds start from (v2.6415; a bed whose label names other files is refused, and a copy that fails leaves its beds to migrate themselves); since v2.6357 the gate job runs only to fail — every bed green, or none wanted, skips it, which GitHub counts as a passed required check, so a clean build no longer queues behind the runner line for a three-second job — and the queue's build diffs an entry from the group ahead of it, so an entry with no bed's file runs none and leans on that entry's beds, sound only while the queue's *Only merge non-failing pull requests* stays on) pass, squash-merged (`../AGENTS.md` → Critical constraints §9). Merging deploys the client to GitHub Pages ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml), which builds and ships without repeating the checks job, holding the deploy when `check:calls-ahead --prod` finds the client calling what only an unpushed migration creates, v2.6119; `warm-caches.yml` re-runs typecheck and lint on each merge only to save the cache CI restores); **DB migrations and Edge Functions deploy separately and by hand** (`../CLAUDE.md` → Deploy model).

---

## Critical Concepts

### Access Control Patterns

**One company** (`ONE_COMPANY_PLAN.md`, complete 2026-09-06):
- Every office role (dev, master, assistant, controller) sees every customer, project, job, bid and estimate — no adoption, no sharing
- `master_user_id` / `created_by` are provenance, not access; `master_assistants` / `master_shares` survive only as compatibility views over `users`, and the owner-equality triggers are no-ops
- What stays walled is role capability and field/outsider scoping: subs and helpers see their own jobs (`jobs_ledger_team_members`), superintendents their assigned projects (`project_superintendents`), primaries and portal visitors their own money

**RLS Everywhere**:
- Every table has Row Level Security; policies check role and, for field/outsider roles, assignment
- Helper/capability functions prevent timeouts and centralize role logic: `is_dev()`, `is_assistant()` (assistant + controller), `has_payroll_access()`, `can_access_project_via_step()`, `can_edit_schedule_dispatch()` (mirror of the client's `CAN_USE_SCHEDULE_DISPATCH_EDIT_ROLES`)
- **Read-only training mode**: users flagged `users.read_only` are blocked from writes by restrictive policies and a statement trigger (two of the four calls every CREATE TABLE migration ends with, the fourth being the archived caller's read fence of v2.6572 — `../CLAUDE.md` → DB migrations)

### Data Flow

```
Customer
  → Project
    → Workflow (one per project)
      → Steps/Stages (assigned to people)
        → Line Items (financial tracking)
        → Actions (status history ledger)
```

### Key Relationships

- **Ownership columns**: `master_user_id` and `created_by` record who made a row; nothing reads them for access since one company
- **Project Superintendent Assignment**: `project_superintendents(project_id, superintendent_id)`; superintendents see assigned projects only
- **Job–Project Link**: `jobs_ledger.project_id` (nullable FK) for multi-phase billing
- **Name-join fragility**: payroll config joins `trim(users.name) = people_pay_config.person_name` (no FK) — renames break sync/gating (see `SALARY_CLOCK_SESSIONS.md`)

---

## Tech Stack Quick Reference

### Frontend
- React 18 functional components + hooks; React Router DOM; Vite
- TypeScript strict mode (`strict`, `noUncheckedIndexedAccess`)
- State: React Context + local state (no Redux/Zustand/React Query)
- **Themes**: light/dark via CSS variables in `src/index.css` — use tokens (`var(--surface)`, `var(--text-muted)`, …), never raw neutral hexes (CI-enforced)

### Backend
- Supabase: PostgreSQL 17 + RLS, Auth, Edge Functions (Deno), some Realtime
- ~770 tables; ~210 Edge Functions (`docs/EDGE_FUNCTIONS.md`)
- Linked prod project: `yewfzhbofbbyvkvtaatw` ("plumbing-stage-manager"); **no staging** — migrations hit prod

### Deployment (four separate tracks — see `../CLAUDE.md`)
1. **Client**: merge to `main` → GitHub Actions → GitHub Pages (`dist/`, `copy404Plugin` writes `404.html` for deep links; SPA reload via `src/lib/hardReload.ts` + `index.html`)
2. **DB migrations**: manual `supabase db push` after the file is on `main`
3. **Edge Functions**: manual `supabase functions deploy <name>` (`create-user` keeps `verify_jwt = false` in `config.toml`)
4. **Cloudflare Workers**: `scripts/cloudflare/` — `mcp-router` deploys from the repo, the rest are mirrored from the dashboard

### Type Safety
- Types auto-generated from schema into `src/types/database.ts`: `npm run gen-types:local` or `npm run gen-types:linked` (each then regenerates the edge kernel copy, whose slim `types/database.ts` holds only what the copy names, v2.7256)
- Manual function types: `src/types/database-functions.ts`

---

## File Structure

```
pipetooling.github.io/
├── src/
│   ├── pages/              # Route-level pages (Dashboard, Jobs, Bids, People, …)
│   ├── components/         # UI components, grouped by area (jobs/, bids/, people/, banking/, …)
│   ├── contexts/           # React contexts (Toast, ForceReload, JobsListCache, modal openers, …)
│   ├── hooks/              # Custom hooks (useAuth, usePeopleAccess, useRealtimeChannel, …)
│   ├── lib/                # Pure logic kernels + Supabase helpers (unit-tested with vitest)
│   ├── utils/              # errorHandling, dateUtils (APP_CALENDAR_TZ), teamLabor, …
│   ├── types/              # database.ts (generated), database-functions.ts (manual)
│   ├── content/help/       # User-facing help guides (ship with features)
│   ├── content/training/   # Training courses as markdown, one folder per course
│   └── content/releaseNotes/ # One v2.NNNN.ts release note per PR (aggregator frozen)
├── supabase/
│   ├── migrations/         # Post-baseline migrations (baseline: 20250101000000_baseline.sql)
│   ├── archive/            # Pre-baseline migration history (2027-dated names are typos)
│   └── functions/          # Edge Functions (Deno)
├── docs/                   # All documentation (index: docs/README.md)
│   ├── recent-features/    # One v2.NNNN.md fragment per PR since 2026-08-20
│   └── migrations/         # One .md fragment per migration since 2026-08-20
└── scripts/                # CI checks: migrations, drift, theme tokens, timezone
```

### Large files

The large-file inventory and each surface's architecture map live in `PAGE_DECOMPOSITION_PLAYBOOK.md` (start there for extraction work; every file over 1,500 lines has a map, re-read 2026-09-25). `npm run map -- <file>` prints a file's fact sheet — read it before the source. The order of work is [`../to-dos/decomposition-queue.md`](../to-dos/decomposition-queue.md) (the ten biggest files, each row's next step); what was left by decision was punch list #21 (`to-dos/decomposition-residuals.md`) until the owner's cut of 2026-10-26 retired it (#6192; its items already live in the maps).

### Core infrastructure files

- `src/hooks/useAuth.ts` — `AuthProvider` + `useAuth()` (session + role); the `UserRole` type lives in `src/types/userRole.ts` and the hook exports it again
- `src/lib/supabase.ts` — Supabase client (`db: { schema: 'public' }`)
- `src/components/Layout.tsx` — nav, role-gated routes (with `src/lib/layoutRouteAccess.ts`)
- `src/contexts/ToastContext.tsx` — `useToastContext()` for toasts
- `src/utils/errorHandling.ts` — `withSupabaseRetry()`

---

## Common Tasks

### Adding a New Database Table

1. **Create the migration** and write the SQL (CREATE TABLE + RLS policies + constraints) under the rules in `../AGENTS.md` → Critical constraints §1 — numbering, the lock-timeout preamble, the four closing calls (two read-only blocks, the twin fence, and since v2.6572 the archived fence; `scripts/check-migrations.sh` rule 6 fails a CREATE TABLE migration that skips one).
2. **Merge the PR**, then **apply** with `supabase db push`; regenerate types (`npm run gen-types:linked`) as its own PR.
3. **Test RLS** for all 9 roles.
4. **Document**: a `migrations/<version>_<slug>.md` fragment + the relevant specialist doc.

### Adding a New Page/Route

1. Create `src/pages/MyPage.tsx`; add `<Route>` in `src/App.tsx`
2. Update `src/components/Layout.tsx` nav + `src/lib/layoutRouteAccess.ts` role paths
3. Ensure RLS supports the intended roles; update `ACCESS_CONTROL.md` and `twins/APP_DIRECTORY.md` (CI fails when a brief names a path no route serves), and give the page a door in `PAGE_DOORS`, `src/lib/search/doors.ts` (`doors.test.ts` fails when a signed-in route has no door, or a door or a guide's `where:` names a path no route serves)

### Debugging RLS Issues

1. Check the user's role in `public.users`
2. Review the table's policies (baseline + later migrations)
3. For a field or outsider role, verify the assignment row (`jobs_ledger_team_members`, `project_superintendents`)
4. Consult `ACCESS_CONTROL.md` for expected permissions

### Supabase load / "crash" investigation

1. `docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md` (ordered checklist) → `docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md` (full detail)
2. Capture: `./scripts/capture-supabase-incident.sh`
3. `TROUBLESHOOTING.md` for client-side symptoms

### Testing Without Credentials (Dev Login)

See `../AGENTS.md` → "Logging in as an agent" — `/dev-login?as=1&to=/<path>` in local dev; it always signs in as the fixed dev identity, on prod data.

### Writing records as an agent (two database roles)

Two least-privilege Postgres roles, `hr_agent` and `cost_agent`, one validated RPC each — `../AGENTS.md` → "Writing to the database as an agent"; contracts in `HR_FILES.md` and `COST_BATCHES.md`; the dev MCP server's plan → apply verbs reach the cost entrypoints directly, the HR one through a dry-run wrapper, and its own dev-gated wrappers for what no role covers (`dev-mcp/README.md`).

---

## Key Patterns

### Error Handling
```typescript
import { withSupabaseRetry } from '@/utils/errorHandling'

const { data, error } = await withSupabaseRetry(() =>
  supabase.from('table').select()
)
```

### RLS Helper Functions
```sql
-- Prevent recursion and timeout in complex policies; centralize role logic
CREATE FUNCTION is_dev() RETURNS boolean
  SECURITY DEFINER
  AS $$ SELECT EXISTS (
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'dev'
  ) $$;
-- Capability functions (is_assistant(), has_payroll_access()) let a new role
-- slot in by editing one function instead of dozens of policies.
```

### Atomic Transaction Functions
```sql
-- Multi-step operations with automatic rollback
CREATE FUNCTION create_project_with_template(...)
  RETURNS project_workflows
  AS $$ -- multiple INSERTs in one transaction $$;
```

### Pure Logic Kernels
Business logic is extracted into pure `.ts` modules in `src/lib/` with colocated vitest tests (`*.test.ts`) — kernels are the primary test pattern; components stay thin. Component render smokes (`*.render.test.tsx`, jsdom + `renderWithProviders` from `src/test/renderSmokeMocks.tsx`) cover wiring-level behavior; a smoke asserts on something the data load produces (`renderSettled(ui, { loaded })` / `settle()` in the harness), never on the line after `render()` or a container `findBy*`, and never widens a `waitFor` timeout to hide the race; a read that more than one caller starts (its effect and a handler) asks `useTakenDown()` (`src/hooks/useTakenDown.ts`) after each `await` before it sets state, since a state set that lands after a test's page is gone fails the run. ~6,870 test files (~2,180 of them render smokes). A theme or style change is checked on the screens: Settings → What everyone sees (dev) draws every screen as every role on invented data, **Check every screen** runs the lens's checks (`src/lib/lens/lensAudit.ts`, a drawing's SVG words among the text) in each frame, and a PR touching the CSS, the portal's palette or the lens gets the non-gating **lens-report** artifact (`docs/E2E_SMOKE.md`). A file under `src/lib`, `src/utils`, `src/types`, `src/constants` or `src/content` imports nothing from the hooks, contexts, components or pages above it, a type included, a hook nothing from the components or pages, and a component or a context nothing from the pages: `npm run check:layers` fails a PR on a new import that reaches up, against a list that is empty and stays empty (`scripts/layers-allowed.txt`, held by `src/lib/layers.test.ts`).

### Windows (modals)
A window is a full-screen `position: fixed` backdrop that closes on `onClick` (not `onMouseDown` — `npm run check:backdrop-click` fails CI on one that closes on the press), holding a panel that stops the click (`onClick={(e) => e.stopPropagation()}`). [`modalBackdropGuard.ts`](../src/lib/modalBackdropGuard.ts), installed once in `main.tsx`, stops a backdrop click unless the press and the release were both on the backdrop, so a drag out of a window never closes it — no window needs its own drag guard (a backdrop under three quarters of the screen is not covered). A window drawn inside another window's backdrop but outside its panel, or inside a row that opens on a click, stops its own backdrop click before closing, or a click outside it also closes the window behind or toggles the row; `npm run check:nested-windows` lists any that do not and CI fails on a backdrop one — a `nested-windows: allow — <why>` comment above the inner window lets a meant one through (`-- --rows` lists rows, report only). A window's z-index is above the Dispatch / Job mode dock ([`DISPATCH_MODE_FOOTER_Z_INDEX`](../src/components/dispatchMode/DispatchModeFooter.tsx)) and below whatever opens on top of it — the Job form, the Job window and the Bid window stand at 1000–1010, so a list window that opens them stands under 1000; `npm run check:window-z` fails CI on a window under the dock, and a `window-z: allow — <why>` comment lets a page-level layer that keeps the dock on top through. A window's layer pads its top by `var(--app-top-chrome, 0px)` (the iPhone status bar when the app is on the Home Screen — one `padding` string, or `paddingTop` alone, never both) and a panel whose height is in `vh` is clamped to that padded layer (`min(90vh, 100%)`), so its title and × are never under the clock; `npm run check:status-bar` fails CI on a layer or panel that does not (`node scripts/codemods/window-below-status-bar.mjs` rewrites it), and a `status-bar: allow — <why>` comment lets a layer that is not a window through.

A row that acts on a press held still (the Bid Board's hold to mark, a whole-row drag) ignores a press that starts inside a window drawn in it: [`windowInsideRow.ts`](../src/lib/windowInsideRow.ts), `startedInWindowInside(e)` in the row's own handlers, `ignoreWindowsInside(listeners)` around dnd-kit's. Windows do not stop presses — a stopped press never reaches the document listeners that close menus. On a phone (640 px and under) a press stands 44 px tall and a typed box reads 16 px, since an iPhone zooms the page into a smaller one: [`phonePress.ts`](../src/lib/phonePress.ts) holds the sizes and `phoneThumbPressesCss`, and [`phoneStackTable.ts`](../src/lib/phoneStackTable.ts) turns a table marked `data-phone-stack` into rows.

### State Management
- **Global**: React Context (Toast, ForceReload, modal openers, caches)
- **Page-level**: `useState` / `useEffect`
- **Server state**: direct Supabase queries; Realtime via `useRealtimeChannel`

### Type Safety
```typescript
import { Database } from '@/types/database'
type Customer = Database['public']['Tables']['customers']['Row']
```

---

## Domain Glossary (starter set — full glossary in `GLOSSARY.md`)

### User Roles (9)
- **dev**: system administrator, full access
- **master_technician** (labelled Leader in the app): the master plumbers — project managers and business owners
- **assistant**: office support staff; sees every customer, project, job, bid and estimate (one company)
- **controller**: assistant-like + dev-level money visibility and payroll access
- **subcontractor** (Sub): external worker, sees only assigned work; optional service-type restriction
- **helpers** (UI "Helper"): field helper, subcontractor-like access
- **estimator**: bid specialist — Bids, Materials, Map, Calendar; optional service-type restriction; the money of a job opened from their bid as one of the job's people (`is_job_people`, punch list #129), never a `jobs_ledger` row
- **primary**: client-side principal with billing visibility (Dashboard, Estimates, Jobs, Bids); scoped to their own jobs, the paid verbs too since v2.5655
- **superintendent**: site supervisor; assigned projects only

### Project Management
- **Customer**: client or General Contractor (GC)
- **Project → Workflow → Stage/Step**: one workflow per project; stages like "Rough In", "Top Out", "Trim Set"
- **Action**: status change event (started, completed, approved, …)
- **Line Item / Projection / Ledger**: financial entries, forward estimates, and their combined history
- **Notes for Office**: per-stage notes visible to dev/master/assistant-like/superintendent (formerly "private notes")

### Bids
- **Fixture / Tie-in**: plumbing unit / connection point counted during Takeoff
- **Books** (Takeoff/Labor/Price): template libraries mapping fixtures to materials, hours, prices
- **Margin**: `(revenue - cost) / revenue`
- **Bid Versions / Pricings**: named per-bid variants of takeoff + pricing

### Jobs & Money
- **jobs_ledger**: the Jobs system's core table (HCP numbers, stages, billing status)
- **Mercury / Stripe**: bank transactions (cost side) / customer invoicing (revenue side), reconciled in Banking and Jobs
- **Clock sessions**: time tracking; salaried people get auto-materialized sessions (see `SALARY_CLOCK_SESSIONS.md`)

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    React Frontend                        │
│   Pages (src/pages) → area components (src/components)  │
│   → pure kernels (src/lib, unit-tested)                 │
│                          │                               │
│                   AuthContext (useAuth)                  │
└──────────────────────────┼──────────────────────────────┘
                           │ Supabase JS client
┌──────────────────────────┼──────────────────────────────┐
│                 Supabase Backend (prod only)             │
│  PostgreSQL: ~770 tables, RLS everywhere, triggers,      │
│    SECURITY DEFINER helpers, transaction functions       │
│  Auth: email/password + magic links (dev-login,          │
│    login-as-user)                                        │
│  Edge Functions (Deno, ~210): email (Resend), Stripe,    │
│    Mercury sync, geocoding, notifications, cron jobs     │
└─────────────────────────────────────────────────────────┘
```

---

## Critical Constraints

See `../AGENTS.md` → Critical Constraints (authoritative list): append-only migrations applied via `db push` only, RLS on every table, 9-role testing, regenerated types, no `any`, `withSupabaseRetry`, `APP_CALENDAR_TZ`, `useRealtimeChannel`, theme tokens, branch+PR workflow, docs ship with the PR.

### Code Style
- Functional components + hooks; async/await over `.then()`
- Null safety: `?.` and `??` everywhere (strict + `noUncheckedIndexedAccess`)
- Component size: break down files over ~500 lines; extract logic to `src/lib` kernels
- Match surrounding idiom; theme tokens for colors

---

## Quick Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| 403 Forbidden | RLS policy — check the role and the table's policies (one company: no adoption, no sharing to check) |
| Row not found / empty results | RLS filtering — the role's read policy on that table, or a twin's fence |
| TS build errors after schema change | Regenerate types (`npm run gen-types:linked`) |
| Email not sending | Resend key/domain in Edge Function secrets |
| App crash / 503 / slow | `docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md` |
| White screen / stale bundle | `TROUBLESHOOTING.md` (hard reload, fix-cache) |

---

## Next Steps

**For AI agents**: consult the specialist doc for your task (`README.md` index) → review code → grep `recent-features/` (and the frozen `RECENT_FEATURES.md` archive) for the surface's history.

**For new developers**: `../README.md` for setup → this file → `PROJECT_DOCUMENTATION.md` for depth → run the app (`npm install && npm run dev`).

last_updated: 2026-12-17

# PipeTooling

A web application for Master Plumbers to track plumbing work across multiple projects and crews.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Set up environment variables**
   Create a `.env` file:
   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

3. **Run development server**
   ```bash
   npm run dev
   ```

4. **Build for production**
   ```bash
   npm run build
   ```

5. **Check before pushing**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Contributing / branch workflow

`main` is protected. Start a branch from the latest `origin/main` and open a pull request. See the [working conventions](./CLAUDE.md#working-conventions) for version claims, release notes and staging individual files.

```bash
git fetch origin main
git switch -c my-change origin/main
# Edit, check and commit the intended files.
git push -u origin my-change
gh pr create --fill
```

When the PR is ready to ship, run `gh pr merge --auto` on its branch. The [merge queue](./docs/AI_CONTEXT.md#branch-workflow) checks the combined changes and chooses the squash strategy. Re-enable auto-merge after pushing another commit to a queued PR.

## For AI Agents / New Developers

**Start here**: [AGENTS.md](./AGENTS.md) → [AI_CONTEXT.md](./docs/AI_CONTEXT.md) → [docs/README.md](./docs/README.md) (entry point → project overview → full documentation index)

**Then consult based on your task**:

| Your Task | Documentation to Read |
|-----------|----------------------|
| Understanding roles/permissions | [ACCESS_CONTROL.md](./docs/ACCESS_CONTROL.md) - Complete permissions matrix |
| Adding a new role | [ADDING_A_NEW_ROLE.md](./docs/ADDING_A_NEW_ROLE.md) - Step-by-step guide |
| Working with database/schema | [PROJECT_DOCUMENTATION.md](./docs/PROJECT_DOCUMENTATION.md) - "Database Schema" section |
| Bids system features | [BIDS_SYSTEM.md](./docs/BIDS_SYSTEM.md) - Workflow, [role access](./docs/BIDS_SYSTEM.md#role-access) and book systems |
| Decomposing a large page | [docs/PAGE_DECOMPOSITION_PLAYBOOK.md](./docs/PAGE_DECOMPOSITION_PLAYBOOK.md) - the method + inventory; per-surface `docs/*_ARCHITECTURE.md` maps (Bids, People, Dashboard, Jobs, JobFormModal, Materials, Settings — indexed in [docs/README.md](./docs/README.md)) |
| Edge Functions / API | [EDGE_FUNCTIONS.md](./docs/EDGE_FUNCTIONS.md) - Complete API reference |
| Recent changes/features | [docs/recent-features/](./docs/recent-features/) - one fragment per PR since 2026-08-20; [RECENT_FEATURES.md](./docs/RECENT_FEATURES.md) - the frozen earlier archive |
| App crash / outage / Supabase load (AI + CLI triage; Cursor: `.cursor/rules/supabase-incident-triage.mdc`) | [docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md](./docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md) → [SUPABASE_INCIDENT_RUNBOOK.md](./docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md); capture: [`scripts/capture-supabase-incident.sh`](./scripts/capture-supabase-incident.sh); client mitigation: [RECENT_FEATURES.md](./docs/RECENT_FEATURES.md) **v2.454** |
| Troubleshooting | [TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md) - White screen, Supabase, sign-in, load investigation |
| Migration history | [MIGRATIONS.md](./docs/MIGRATIONS.md) - All database changes |
| Understanding terminology | [GLOSSARY.md](./docs/GLOSSARY.md) - All domain terms and concepts defined |

**Common AI Agent Tasks**:
- **[Adding a table](./docs/AI_CONTEXT.md#adding-a-new-database-table)** — Prepare the migration, RLS policies and documentation. Merge the PR before applying the migration with `supabase db push`, then regenerate types.
- **Adding a page**: Create component → Add route → Update navigation → Verify role access
- **Fixing RLS issue**: Check user role → Review table policies → Verify adoption/sharing
- **Understanding feature**: Grep `docs/recent-features/` (then the frozen RECENT_FEATURES.md archive) → Read relevant system doc → Review code
- **App crash / Supabase load**: Cursor rule [`.cursor/rules/supabase-incident-triage.mdc`](./.cursor/rules/supabase-incident-triage.mdc) — say *Supabase crashed* / *503* etc.; agent follows [docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md](./docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md) → Run `./scripts/capture-supabase-incident.sh` (or `supabase inspect`) → Full detail in [SUPABASE_INCIDENT_RUNBOOK.md](./docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md). Client Realtime mitigation: [RECENT_FEATURES.md](./docs/RECENT_FEATURES.md) **v2.454**.

**Key Constraints to Remember**:
- Never edit existing migrations (append-only)
- Every new table needs RLS policies for all 9 roles
- After a schema change, run `npm run gen-types:linked` and ship `src/types/database.ts` and the slim edge kernel copy in [one types PR](./AGENTS.md#critical-constraints-non-negotiable).
- TypeScript strict mode: No `any` types, handle null/undefined
- Test RLS for all roles: dev, master_technician, assistant, controller, subcontractor, helpers, estimator, primary, superintendent

---

## To-dos (unfinished projects)

[`to-dos/`](./to-dos/README.md) holds projects that were designed or partly built but cannot be completed right away — a decision, a mock-up, the plan, and how to verify — so any editor or agent session can pick one up cold. Check it before starting new work on a surface it names.

## Documentation

📖 **Main Documentation**:
- **[PROJECT_DOCUMENTATION.md](./docs/PROJECT_DOCUMENTATION.md)** - Comprehensive project documentation (architecture, database schema, patterns)
- **[GLOSSARY.md](./docs/GLOSSARY.md)** - Definitions of all domain terms and technical concepts
- **[docs/recent-features/](./docs/recent-features/)** - One fragment per PR since 2026-08-20; **[RECENT_FEATURES.md](./docs/RECENT_FEATURES.md)** is the frozen earlier archive
- **[WORKFLOW_FEATURES.md](./docs/WORKFLOW_FEATURES.md)** - Detailed workflow features documentation

📋 **System-Specific Documentation**:
- **[BIDS_SYSTEM.md](./docs/BIDS_SYSTEM.md)** - Bids navigation, workflow and book systems
- **[EDGE_FUNCTIONS.md](./docs/EDGE_FUNCTIONS.md)** - Edge Functions API reference (user management, notifications)
- **[ACCESS_CONTROL.md](./docs/ACCESS_CONTROL.md)** - Role-based permissions matrix and access patterns
- **[MIGRATIONS.md](./docs/MIGRATIONS.md)** - Database migration history and tracking

🔧 **Troubleshooting & incidents**:
- **[TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md)** - White screen, Supabase issues, sign-in, duplicate pins, load investigation links
- **[`.cursor/rules/supabase-incident-triage.mdc`](./.cursor/rules/supabase-incident-triage.mdc)** - Cursor agent: natural-language Supabase/Postgres outage triage (runs inspect / capture script playbook)
- **[docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md](./docs/runbooks/AGENT_APP_CRASH_INVESTIGATION.md)** - AI/agent playbook (*find why the app crashed*)
- **[docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md](./docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md)** - Full Supabase CLI + Dashboard log workflow
- **[scripts/capture-supabase-incident.sh](./scripts/capture-supabase-incident.sh)** - One-shot `supabase inspect` capture (gitignored output under `docs/runbooks/supabase-inspect-snapshot/`)

📝 **Feature-Specific Documentation**:
- **[PRIVATE_NOTES_SETUP.md](./docs/PRIVATE_NOTES_SETUP.md)** - Private notes, line items, and projections setup

🔧 **Database & Technical Documentation**:
- **[SALARY_CLOCK_SESSIONS.md](./docs/SALARY_CLOCK_SESSIONS.md)** - Salaried **`salary_schedule`** clock sessions (sync, split RPCs, overlap guards, migrations)

The main documentation includes:
- Project overview and architecture
- Database schema and relationships
- **Database layer improvements** (automatic timestamps, cascading updates, integrity constraints, atomic transactions)
- **TypeScript types** (`src/types/database.ts`, `src/types/database-functions.ts`) and how to keep them in sync with the schema
- Authentication and authorization patterns
- Development workflow
- Deployment instructions
- Common code patterns
- Known issues and solutions
- Future development notes

## Tech Stack

- **Frontend**: React + TypeScript + Vite
- **Backend**: Supabase (PostgreSQL + Auth + Edge Functions)
- **Hosting**: GitHub Pages

The app uses strict TypeScript (`strict`, `noUncheckedIndexedAccess`). Supabase table and RPC types are maintained in **`src/types/database.ts`**; update them when the database schema or RPCs change so `npm run build` stays clean. See [PROJECT_DOCUMENTATION.md](./docs/PROJECT_DOCUMENTATION.md) for type-update patterns and known issues.

## Features (high level)

The major systems, one line each. Feature history lives in [docs/recent-features/](./docs/recent-features/) (one fragment per PR; the frozen [docs/RECENT_FEATURES.md](./docs/RECENT_FEATURES.md) archive covers everything before 2026-08-20 — grep for `v2.NNN` or a feature name); architecture and schema detail lives in [docs/PROJECT_DOCUMENTATION.md](./docs/PROJECT_DOCUMENTATION.md).

- **Customers & Projects** — customer records, project workflows with custom stages, templates, superintendent assignment
- **Workflows / stages** — assignment, lifecycle actions (start/complete/approve/send-back/skip), sub work orders (step commitments), notifications, action ledger, projections and line items (see [docs/WORKFLOW_FEATURES.md](./docs/WORKFLOW_FEATURES.md))
- **Jobs** — job tracking with the Pipeline board, reports, billing/invoicing (Stripe), payments, recurring dispatch
- **Bids** — Counts, takeoff, labor, pricing, cover letters and submission tracking (see [docs/BIDS_SYSTEM.md](./docs/BIDS_SYSTEM.md))
- **Materials** — Parts Book (price book), assemblies, PO Builder, purchase orders, supply houses, job tally
- **People & Payroll** — roster, hours, clock sessions, pay reports, sub labor ledger, Subs HQ, contracts
- **Schedule / Dispatch** — dispatch grid, schedule blocks, day emails, Dispatch Mode
- **Banking** — Mercury account sync, transaction sorting and job splits, card review
- **Estimates, Prospects (incl. Hiring), Checklist, Documents, Map** — supporting systems
- **Role-based access control** — 9 roles (dev, master_technician, assistant, controller, subcontractor, helpers, estimator, primary, superintendent); [docs/ACCESS_CONTROL.md](./docs/ACCESS_CONTROL.md) is the authority on who sees what

## Deployment

Merging to `main` triggers the [GitHub Pages workflow](./.github/workflows/deploy.yml) for the **client**. Confirm a client change reached the live site with `npm run check:live -- <PR-number>`.

Database migrations, Edge Functions and Cloudflare Workers have [separate deployment steps](./CLAUDE.md#deploy-model-four-separate-tracks). If the client calls a new database object, plan to apply its migration immediately after merge. The Pages workflow can hold deployment until the object exists. If a migration changes behavior that older clients would misread, deploy a compatible client first. See the [migration ledger runbook](./AGENTS.md#migration-ledger-drift-linked-project) for drift.

**Required GitHub Secrets**:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

**Optional GitHub Secrets**:
- `VITE_GOOGLE_MAPS_BROWSER_KEY` — the *ClickTooling browser map* key in Google Cloud project **clicktooling-map** (project ID `pipetooling-map`): only the **Maps JavaScript API** enabled, HTTP-referrer restrictions `https://clicktooling.com/*`, `https://www.clicktooling.com/*` and one `http://localhost:<port>/*` entry per dev port (5173, 5175, 5177 — Google matches ports literally, so a new dev port needs its own entry). When set, the Dashboard's **Your jobs on a map** card draws with Google Maps; when unset, or if the API fails to load, it draws with Leaflet + OpenStreetMap (v2.3145). For local dev, put the same key in `.env.local`.

See [PROJECT_DOCUMENTATION.md](./docs/PROJECT_DOCUMENTATION.md) for detailed deployment instructions.

**SPA / 404**: Deep links may show **404** on the document request in DevTools; see [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md). In-app **Hard Reload** uses [`/?nocache=…`](src/lib/hardReload.ts) plus `history.replaceState` to reduce noisy 404s on cache-bust reloads.

### Sync to Testing Site

To refresh the testing site (`testing-pipetooling.github.io`) with a copy of the main app:

1. Double-click **`Sync to Testing.command`** in the pipetooling project root (parent folder of this repo).
2. Terminal opens, clears the testing folder, copies everything from `pipetooling.github.io`, and waits for Enter to close.

Use this before deploying or testing changes to ensure the testing site matches production.

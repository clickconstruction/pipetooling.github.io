# Database Migrations Reference

> **Per-migration changelog FROZEN (2026-08-20).** New migrations document
> themselves as one `docs/migrations/<version>_<slug>.md` fragment each (see
> `docs/migrations/README.md`) instead of appending here. Best-practices and
> rollback sections below stay maintained in this file.

---
file: MIGRATIONS.md
type: Reference/Changelog
purpose: Complete database migration history organized by date and category
audience: Developers, Database Administrators, AI Agents
last_updated: 2026-12-09
estimated_read_time: 15-20 minutes
difficulty: Intermediate to Advanced

total_migrations: "250 live in supabase/migrations/ (baseline + post-baseline) + 847 archived pre-baseline files (squashed into the 2026-06-04 baseline)"
date_range: "Through August 20, 2026 — the latest real migration. Archive filenames dated 2027 are typos; that work happened March–June 2026 (see the note atop Recent Migrations)."
categories: "Bids, Materials, Workflow, RLS, Database Improvements"

key_sections:
  - name: "Recent Migrations"
    anchor: "#recent-migrations"
    description: "Latest schema changes by date"
  - name: "Migrations by Category"
    anchor: "#migrations-by-category"
    description: "Grouped by system/feature"
  - name: "Migrations by Feature"
    anchor: "#migrations-by-feature"
    description: "Complete feature implementation sequences"
  - name: "Migration Best Practices"
    anchor: "#migration-best-practices"
    description: "How to create safe migrations"
  - name: "Rollback Procedures"
    anchor: "#rollback-procedures"
    description: "How to revert changes"
  - name: "Migration Tracking"
    anchor: "#migration-tracking"
    description: "Viewing applied migrations and status"

quick_navigation:
  - "[Latest Changes](#recent-migrations) - August 2026 · June 2026 baseline · archived pre-baseline"
  - "[By Category](#migrations-by-category) - Grouped by system"
  - "[Best Practices](#migration-best-practices) - How to migrate safely"
  - "[Rollback](#rollback-procedures) - Reverting changes"

related_docs:
  - "[PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) - Current schema"
  - "[supabase/archive/README.md](../supabase/archive/README.md) - Migration files"

prerequisites:
  - Understanding of PostgreSQL DDL
  - Familiarity with RLS concepts
  - Knowledge of Supabase migrations

when_to_read:
  - Creating new migrations
  - Understanding schema evolution
  - Debugging migration issues
  - Planning schema changes
  - Reviewing project history
---

## Table of Contents
1. [Overview](#overview)
2. [Recent Migrations](#recent-migrations)
3. [Migrations by Category](#migrations-by-category)
4. [Migrations by Feature](#migrations-by-feature)
5. [Migration Best Practices](#migration-best-practices)
6. [Rollback Procedures](#rollback-procedures)
7. [Migration Tracking](#migration-tracking)
8. [Related Documentation](#related-documentation)
9. [Future Migration Planning](#future-migration-planning)

---

## Overview

This document tracks all database migrations in the PipeTooling project. Migrations live in `supabase/migrations/`.

> **⚠️ Migrations are NOT applied by CI.** Merging to `main` deploys only the **client** (GitHub Pages) — it never runs `supabase db push`. The database and the client deploy on **separate tracks**: apply migrations manually with `supabase db push` against the linked prod project (`yewfzhbofbbyvkvtaatw`), and **sequence them** with the client when a change is coupled (a behavior the old client would misread: deploy the client first, then apply the migration; a function, table or view the client calls that only the migration creates: push right after the merge, before the Pages deploy finishes — `npm run check:calls-ahead` labels such a PR *push right after the merge* (v2.6119; through `gh api` since v2.6254, the first labelling that stuck) and its `--prod` run in `deploy.yml` holds the deploy until the push (for a name a migration creates: a PR whose calls reach only functions a migration replaces keeps the label and is told that no deploy waits, `callsAheadAdvice`, v2.8489), after which `scripts/db-push.sh` re-runs a deploy of main the hold failed, `CLAUDE.md` → Deploy model). If `db push` reports a local/remote history mismatch, see the [migration drift runbook](../AGENTS.md#migration-history-drift-linked-project).

### Migration Naming Convention

```
YYYYMMDDHHMMSS_descriptive_name.sql
```

Example: `20260206220800_add_unique_constraint_to_price_book_versions.sql`

### Key Principles
- **Append-only — never edit _or renumber_ an existing migration.** A version is **immutable once applied to prod**; to change behavior, add a *new* migration. Renumbering an already-applied file is the #1 cause of remote/local history drift here.
- **One version → one file.** Two files must never share a `YYYYMMDDHHMMSS` prefix — `db push` silently skips one. Create files with `supabase migration new …` (don't hand-invent timestamps). CI enforces both rules via [`scripts/check-migrations.sh`](../scripts/check-migrations.sh).
- **Apply manually — `supabase db push` ONLY**, and only after the file is on `main` (or in the PR merging right now). Never apply DDL via the Supabase MCP `apply_migration` / `execute_sql` or the dashboard SQL editor: `apply_migration` mints a server-timestamp ledger version that never matches the repo filename (renumber drift), and the other two leave no ledger row at all. See `CLAUDE.md` — reconciling past violations took a full ledger rewrite (2026-07-04). CI does **not** apply migrations.
- **Start every new migration with `SET lock_timeout = '3s';`** (v2.1083, CI-enforced for versions after 2026-07-29 via `check-migrations.sh`). There is no staging, so DDL runs against prod mid-workday: an `ALTER TABLE` that can't get its ACCESS EXCLUSIVE lock *queues*, and every query behind it queues too — the whole app appears frozen until the blocking query finishes. With the timeout, the `db push` errors out in ~3s with nobody affected; retry in a quieter moment. (Grandfathered: files ≤ 2026-07-29 predate the convention.)
- **Never copy a role gate from the baseline file.** Its function bodies still name `is_assistant_of_pay_approved_master()`, dropped by `20260714200000`; a copied body compiles and then raises "function does not exist" on first call (v2.1400, v2.2672, v2.3812). Gate on `is_dev() OR is_pay_approved_master() OR is_assistant()`; `check-migrations.sh` fails any later migration that names the dropped helper outside a comment.
- **Join onto a table with row policies by a plain equality or a `CASE`, never a `COALESCE`.** Postgres will not use a `COALESCE` as an index condition there, so it walks the whole table under its policies once per outer row (v2.8301, `docs/migrations/20261122063000_uploaded_photos_message_job_join.md`). Read a view's plan as a dev, under the policies, with the dev seat's `check_query_plan` (`docs/dev-mcp/README.md`); a plan read as the database owner does not show the walk.
- **Prefer idempotent / re-runnable DDL** so a migration survives a re-apply during drift recovery:
  - `CREATE TABLE/INDEX … IF NOT EXISTS`, `ALTER TABLE … ADD COLUMN IF NOT EXISTS`
  - `CREATE OR REPLACE FUNCTION/VIEW …`
  - `DROP POLICY/TRIGGER IF EXISTS … ;` **before** re-creating it (plain `CREATE POLICY/TRIGGER` is not re-runnable)
- Destructive changes require explicit confirmation.
- Schema changes documented in this file.

---

## Recent Migrations

> **Reading older entries:** filenames beginning **`2027…`** are **typo-dated** (the real work happened March–June 2026). All of them predate the **2026-06-04 baseline squash** — the files now live in [`supabase/archive/migrations-pre-baseline/`](../supabase/archive/migrations-pre-baseline/) and their schema is part of [`20250101000000_baseline.sql`](../supabase/migrations/20250101000000_baseline.sql). Entries below keep the original filenames so they match the archive. The prod ledger was fully reconciled on **2026-07-04** (backup: `supabase_migrations._schema_migrations_backup_20260704`); since then, migrations apply **only** via `supabase db push` (see `CLAUDE.md`).

### August 2026

#### August 20, 2026

**`20260820210000_partner_agreements.sql`** _(apply via `supabase db push` after the v2.1887 merge — additive; the Agreements tab fail-softs until applied)_
- **Purpose**: Partnerships train PR 8 — agreements lens. `person_contract_documents.sign_by` + `.partnership_id`; new `partner_agreement_notices` (drafted §8a notices w/ manual delivery record; dev-only RLS; both read-only sweeps); `generate_agreement_notice(partnership)` (dev-gated draft + event; NO auto-serve, no cron — attorney sign-off gates automation); `partnership_events` CHECK + `notice_generated`.
- **Category**: Partnerships / Contracts

**`20260820200000_partner_costing_reads.sql`** _(apply via `supabase db push` after the v2.1886 merge — additive; the Your-jobs card renders nothing until applied)_
- **Purpose**: Partnerships train PR 7 — the §5 window. `get_my_partner_jobs()` (checked-off jobs + live profit shares) and `get_my_partner_job_costing(job)` (hours per person WITHOUT wages, supply allocations pct→$, card-charge allocations, direct rows, as-of stamp). Both caller-resolved, hard-gated on the majority flag; costing additionally on `modules.costing`.
- **Category**: Partnerships / Jobs

**`20260820190000_estimating_hours_transfer.sql`** _(apply via `supabase db push` after the v2.1885 merge — additive; the §4h block hides until applied)_
- **Purpose**: Partnerships train PR 6 — §4h. `jobs_ledger_materials.source_bid_id` (partial-UNIQUE: one transfer per bid) + `get_partner_bid_estimating_hours(job)` (per-bid approved estimating hours × partnership rate + applied state) + `apply_bid_estimating_hours_to_job(job, bid)` (sourced direct-expense row; flag + module gated; idempotent; event logged).
- **Category**: Partnerships / Jobs

**`20260820180000_partner_profit_share.sql`** _(apply via `supabase db push` after the v2.1884 merge — additive; the split panel renders nothing until applied)_
- **Purpose**: Partnerships train PR 5 — the §3 split. `partner_job_cost_buckets(job)` (internal, EXECUTE revoked) reuses the six verified cost streams for one job; `get_partner_job_split_preview` / `post_partner_profit_share` (idempotent via the partial-unique index; events logged) / `reverse_partner_profit_share` (explicit negating rows). `generate_partner_statement` re-created reversal-aware (negative positive-type offsets attach as ABS deductions). `partnership_events` CHECK widened with `profit_share_posted`/`profit_share_reversed`.
- **Category**: Partnerships / Jobs

**`20260820170000_partner_dashboard_rpcs.sql`** _(apply via `supabase db push` after the v2.1883 merge — additive; the dashboard card renders nothing until applied)_
- **Purpose**: Partnerships train PR 4 — partner-scoped reads. `my_partner_partnership_id()` helper (caller → draft/active partnership via people.account_user_id); `get_my_partner_summary()` (balance, current-week so-far at deal rates, pending sessions/offsets, latest statement + acks); `get_my_partner_ledger(p_weeks)` (recent statement weeks: per-rate labor sums, additions, deductions, payments, acks); `acknowledge_partner_statement(stub)` (§9b partner co-sign, ownership-checked, idempotent). All SECURITY DEFINER; partner reads via RPC per the v2.1225 recursion lesson.
- **Category**: Partnerships / Payroll

**`20260820160000_partner_statements.sql`** _(apply via `supabase db push` after the v2.1882 merge — additive; the Statements/Ledger tabs fail-soft until applied)_
- **Purpose**: Partnerships train PR 3 — the statement spine. person_offsets: +types `profit_share`/`utility_overage`, +`job_id`, +`reversal_of_offset_id`, partial-unique live-profit-share-per-job+person index. New `statement_acknowledgments` (stub × party unique, payroll-access RLS, both read-only sweeps). `partnerships.farm_job_ledger_id` (§1c farm bucket). `partnership_events` CHECK widened with `statement_generated`. RPC `generate_partner_statement(p_partnership_id, p_week_start, p_override)`: dev-gated; approved-session hours bucketed field/office/farm priced at current partnership rates into pay_stubs/pay_stub_days (`rate_at_time` stamped), pending offsets attached (additions vs deductions-up-to-gross), company ack stamped, event logged; guards on unapproved sessions + unreviewed jobs unless override; idempotent per person+week.
- **Category**: Partnerships / Payroll

**`20260820150000_partner_majority_anchors.sql`** _(apply via `supabase db push` after the v2.1881 merge — additive; the Job review tab fail-softs until applied)_
- **Purpose**: Partnerships train PR 2 — the §3 majority gate. `jobs_ledger` gains `partner_person_id` (→ people, SET NULL), `partner_confirmed_by` (→ users), `partner_confirmed_at` + partial index. RPCs (both dev-gated in-function, SECURITY DEFINER): `set_job_partner_majority(p_job_id, p_person_id DEFAULT NULL)` — NULL clears all three anchors; `get_partner_job_review_queue(p_partnership_id)` — approved/clocked-out/not-rejected/not-revoked session hours for the partnership's person grouped by job vs total job hours, `{linked:false}` when the person has no account_user_id link. All partner-facing reads and profit-share postings in later PRs key on the flag.
- **Category**: Partnerships / Jobs

**`20260820130000_partnerships.sql`** _(apply via `supabase db push` after the v2.1880 merge — additive; the new page fail-softs with a "run db push" banner until applied)_
- **Purpose**: Partnerships train PR 1 ([`PARTNERSHIPS_PLAN.md`](./PARTNERSHIPS_PLAN.md)) — `partnerships` (one deal row per partner person: `person_id` UNIQUE → people, status draft/active/paused/ended, field/estimating/farm rates, company-first + partner-remainder split percentages, utilities allowance, `modules` jsonb toggles with `auto_notice`/`cap`/`w2` defaulting false) and append-only `partnership_events` (created / config_changed / status_changed with changed-keys patch). Both dev-only RLS (`is_dev()`), narrow grants, both read-only sweeps. Dollars are numeric(10,2) per house convention. Partner-facing surfaces never read these tables directly — later PRs' SECURITY DEFINER RPCs consume config server-side.
- **Category**: Partnerships / People

**`20260820140000_paid_profit_stats.sql`** _(apply via `supabase db push` after the v2.1879 merge, then `npm run gen-types:linked` — new function only; nothing calls it until the profit chart ships)_
- **Purpose**: Paid profit chart data. New SECURITY DEFINER RPC `get_paid_profit_stats()` returning `{ "<jobs_ledger.id>": { cost, hours } }` over every `status='paid'` job — the same six cost streams as `get_billed_aging_costs` plus total approved clock-session hours. Wage-derived ⇒ NULL unless dev/controller. EXECUTE to authenticated (gate inside), revoked from anon/PUBLIC.
- **Category**: Jobs / function

**`20260820120000_billed_aging_costs.sql`** _(apply via `supabase db push` after the v2.1871 merge, then `npm run gen-types:linked` — new function only; nothing calls it until the Chart modal ships)_
- **Purpose**: Billed aging chart bubble sizes. New SECURITY DEFINER RPC `get_billed_aging_costs()` returning `{ "<jobs_ledger.id>": cost }` over every job with a billed invoice — the paid-email scoreboard's six cost streams (clock-session team labor × pay-config wage, sub-labor books + drive cost, mercury allocations, supply-house allocations, tally parts, other charges) computed set-based across the billed cohort. Wage-derived ⇒ returns NULL unless the caller is dev or controller (the Weekly Money Movement gate). EXECUTE granted to authenticated (gate inside), revoked from anon/PUBLIC.
- **Category**: Jobs / function

**`20260820041532_roadmap_checklist_bridge.sql`** _(apply via `supabase db push` after the v2.1875 merge — additive; nothing calls the RPC until the v2.1876 client ships)_
- **Purpose**: Roadmap ⇄ checklist bridge, Phase R1. `checklist_items.roadmap_group_task_id` FK (+partial index); `sync_roadmap_to_checklist(p_roadmap_id)` RPC materializing assigned/incomplete tasks of UNLOCKED tech-tree groups as one-off checklist items + today instances (dev/editor-gated, idempotent); `sync_roadmap_task_from_instance_au` trigger syncing bridged instance completion/reopen back onto `checklist_tech_tree_group_tasks.completed_at`.
- **Category**: Checklist / roadmap

**`20260820030000_apply_estimate_to_job.sql`** _(apply via `supabase db push` after the v2.1850 merge, BEFORE merging the PR 4 chooser UI that calls it — additive; nothing calls the RPC until then)_
- **Purpose**: CO money train PR 3 — `apply_estimate_to_job(p_estimate_id, p_job_ledger_id, p_fixtures)`: applies a `customer_accepted` estimate/change order to an EXISTING job. SECURITY DEFINER sibling of `create_job_from_estimate` (same access gates + fixture payload shape): locks estimate + job FOR UPDATE, requires matching `master_user_id`, appends `jobs_ledger_fixtures` rows sequenced after existing Specific Work, moves `jobs_ledger.revenue` by the SIGNED net (credit lines subtract; zero usable rows → the estimate total), links `estimates.job_ledger_id`, and best-effort posts the `"Change order #N applied: +$X — desc"` `jobs_ledger_thread_notes` row. Idempotent — already-linked estimates return their link untouched. Read-only training mode still blocked by the v2.704 statement triggers.
- **Category**: Estimates / Jobs

**`20260820040000_add_bids_itb_links.sql`** _(apply via `supabase db push` after the v2.1851 merge — additive; old clients ignore the column, and the new client's Save writes it, so push promptly after merge)_
- **Purpose**: ITB / submission web links on bids (estimator request — most bids live on PlanHub, BuildingConnected, etc., often more than one when bidding to multiple GCs). `bids.itb_links jsonb NOT NULL DEFAULT '[]'` — a JSON array of URL strings. Edited as repeating rows in the Edit Bid form (ITB & submission links section), shown as labeled chips (PlanHub / BuildingConnected / hostname) in the bid preview. Row RLS already covers the column; no policy changes.
- **Category**: Bids

**`20260820020000_rtb_per_recipient_channels.sql`** _(apply via `supabase db push` after the v2.1844 merge, then redeploy `paid-job-email` — either order degrades cleanly: the function reads v2 with a v1 fallback)_
- **Purpose**: Ready to Bill notifications v2 — per-recipient delivery channels. One-time conversion of the v1 pair (`ready_to_bill_notify_recipients_v1` uuid list + org-wide `ready_to_bill_notify_channels_v1`) into `ready_to_bill_notify_recipients_v2` (`[{ id, email, push }]`, only when v2 doesn't exist yet); rebuilds `get_my_email_schedule()` (RTB membership = a v2 entry with ≥1 channel) and `get_global_email_schedule()` (`ready_to_bill_recipients` gains per-person `email`/`push` flags) from their live 20260819230000 bodies.
- **Category**: Jobs / notifications

**`20260820010000_checklist_instance_events.sql`** _(apply via `supabase db push` after the v2.1842 merge — additive; existing checklist UI keeps working unchanged and starts feeding history automatically via the trigger)_
- **Purpose**: Checklist card history + comments + lead review, Phase 1 (data spine). New append-only `checklist_instance_events` (`completed` / `reopened` / `accepted` trigger-written transitions + client-written `comment` rows; index on `(instance_id, created_at)`); `checklist_instances` gains `reviewed_at` / `reviewed_by` (the review queue's "dismiss" stamp); BEFORE UPDATE trigger `checklist_instance_transitions_trigger` logs completion transitions from ANY write path, clears review stamps on reopen, and guards every event INSERT so history can never break a completion toggle. Events RLS delegates to the parent instance's SELECT policies via nested EXISTS; clients may INSERT only `comment` rows as themselves. Backfills a `completed` event per already-completed instance and a `comment` event per legacy non-empty `notes`.
- **Category**: Checklist / activity

#### August 19, 2026

**`20260819230000_ready_to_bill_notifications.sql`** _(apply via `supabase db push` after the v2.1836 merge, then deploy `paid-job-email` — either order degrades cleanly: unknown-kind queue rows just wait for the redeployed function)_
- **Purpose**: Ready to Bill notification stream (email + web push) on the paid-job-email rail. Widens `paid_job_email_queue.kind` CHECK to include `'ready_to_bill'`; new trigger `enqueue_ready_to_bill_notification_au` — AFTER UPDATE OF status ON `jobs_ledger` WHEN `NEW.status='ready_to_bill'` (send-backs from Billed included by design); seeds `ready_to_bill_notify_recipients_v1` (`[]`) and `ready_to_bill_notify_channels_v1` (`{"email":true,"push":true}`); new service-role-only RPC `get_ready_to_bill_email_payload(p_job_id)` (job identity, RTB draft-bill total/count, payments total, latest `job_status_events` mover); rebuilds `get_my_email_schedule()` (events gains `ready_to_bill`) and `get_global_email_schedule()` (gains `ready_to_bill_recipients`) from their live v2.1449 bodies.
- **Category**: Jobs / notifications

**`20260819171817_estimates_change_order_kind.sql`** _(apply via `supabase db push` after the v2.1826 merge — additive columns with defaults; existing rows and clients unaffected)_
- **Purpose**: Change orders ride the estimates rails (CO train PR 1). `estimates.doc_kind text NOT NULL DEFAULT 'estimate'` (CHECK `estimate | change_order`) marks a row as a change order so it inherits the whole acceptance machine (public accept page, typed signature, send email, notify, status pipeline); `change_order_fields jsonb` holds the CO narrative (description of change, reason, schedule impact, response-by date, checklists); `bid_id uuid` (FK `bids`, `ON DELETE SET NULL`, partial index) is the Bids → Estimates bridge for CO train PR 6. Existing estimates RLS covers the new columns.
- **Category**: Estimates / columns

**`20260819152848_supply_house_share_send_method.sql`** _(applied via `supabase db push` with the v2.1820 merge — additive column with default + new INSERT policy; old clients and the undeployed edge function unaffected, their inserts take the `'app'` default)_
- **Purpose**: "Share with supply house" user-send paths. `supply_house_job_accounts.send_method text NOT NULL DEFAULT 'app'` (CHECK `app | user_email`) records whether the packet went out via the edge function's Resend send or from the user's own inbox (mailto draft / clipboard copy, confirmed in the modal). New policy `supply_house_job_accounts_insert_office_self` opens the previously service-role-only ledger to client inserts by office roles (dev/master/assistant/controller) attributed to themselves (`sent_by = auth.uid()`). Read-only guards re-attached.
- **Category**: Jobs / column + RLS

#### August 18, 2026

**`20260818210000_controller_schedule_blocks_rls.sql`** _(applied via `supabase db push` with the v2.1811 merge — policy swap only, no schema change; old clients unaffected)_
- **Purpose**: Let **controller** edit dispatch schedule blocks — the client (`CAN_USE_SCHEDULE_DISPATCH_EDIT_ROLES`) and `ACCESS_CONTROL.md` promised it, but every `job_schedule_blocks` write policy (4 job-anchored baseline + 4 bid-anchored from `20260813224521`) used the literal `['dev','master_technician','assistant','superintendent']` gate. New capability function `can_edit_schedule_dispatch()` (those four roles + `controller`; mirror of the client set — keep in sync) replaces the literal array in all eight write policies, recreated idempotently (`DROP POLICY IF EXISTS` + `CREATE`, single transaction). Job-visibility arms and SELECT policies unchanged.
- **Category**: RLS / policy fix

**`20260818200500_dispatch_office_roster.sql`** _(applied via `supabase db push` with the v2.1810 merge — additive tables + new function; old clients unaffected, nothing calls it until the Dispatch Settings roster UI ships)_
- **Purpose**: Standing office schedule. Two tables — `dispatch_office_roster` (user + daily window, default 08:00–16:00; write cohort = schedule-dispatch roles **including controller**, mirroring `dispatch_swim_lanes`) and `dispatch_office_schedule_fills` (tombstone ledger: each (person, day) is auto-filled at most once so hand-deleted blocks stay deleted; client read-only). New SECURITY DEFINER RPC `ensure_office_schedule_blocks(p_from, p_to)` (≤31-day range): for every roster member × weekday, inserts an ordinary `job_schedule_blocks` row anchored to the canonical Office job (`app_settings.overhead_office_job_ledger_id_v1`, falling back to `get_jobs_ledger_office()`), skipping time-off days and any overlapping existing block. Replaces the hand-made morning ritual (146 manual Office blocks in the prior two months).
- **Category**: Schedule Dispatch / tables + function

**`20260818175530_set_job_pct_from_field.sql`** _(applied via `supabase db push` with the v2.1805 merge — new function only; old clients unaffected, nothing calls it until the field % modal ships)_
- **Purpose**: Field-side write path for `jobs_ledger.pct_complete`. New SECURITY DEFINER RPC `set_job_pct_from_field(p_job_id, p_pct, p_note)`: validates 0–100, gates on office relations / job team membership / `job_schedule_blocks` assignment (the `update_job_status` precedent — subs and helpers can't UPDATE `jobs_ledger` directly), then atomically posts the `"N% complete — <note>"` thread note (author = caller, the exact `stagesPctNote.ts` body format the My Schedule day-delta layer parses) and writes `pct_complete`. Returns `{ok, previous, pct}` or `{error}`. Read-only training mode still blocked by the statement triggers.
- **Category**: Jobs / function

**`20260818160000_bid_loss_category.sql`** _(applied via `supabase db push` with the v2.1796 merge — additive column + data backfill; old clients unaffected, nothing reads it until the Why we lost lens ships)_
- **Purpose**: Structured why-we-lost bucket for bids. `bids.loss_category text` (app-validated: `gc_lost | price | other_sub | project_died | no_bid | no_answer`; single source `src/lib/bidLossCategories.ts`); `loss_reason` stays the free-text detail. Backfills only the unambiguous existing free-text reasons via conservative ILIKE patterns — fuzzy ones stay NULL and feed the Friday triage queue.
- **Category**: Bids / column + backfill

#### August 17, 2026

**`20260817224600_customer_addresses.sql`** _(applied via `supabase db push` with the v2.1787 merge — new table only; old clients unaffected, nothing reads it until the addresses UI ships)_
- **Purpose**: Multiple addresses per customer, each with a free-text note. New `customer_addresses` (`customer_id` FK CASCADE, `address`, `note`, `sequence_order`). `customers.address` stays the primary — rows here are additive extras. RLS mirrors `customer_contact_persons` (office roles + estimator, gated through parent-customer access; all four verbs), and the table ends with BOTH read-only training-mode blocks per convention.
- **Category**: Customers / new table

**`20260817221950_merge_customers_accepted_estimates.sql`** _(applied via `supabase db push` with the v2.1785 merge — `CREATE OR REPLACE` of two existing functions; old clients unaffected, the RPC signature is unchanged)_
- **Purpose**: Un-blocks merging duplicate customers who hold an accepted estimate. `merge_customers` sets a transaction-local flag (`set_config('app.merging_customers','1',true)`) before its re-link UPDATEs, and `estimates_protect_after_accept` now allows a `customer_id` change **only** while that flag is set — every other accepted-estimate mutation stays forbidden. Hit live: the Michael Palvern duplicate pair failed with "estimate is accepted; only job_ledger_id and internal_notes can change".
- **Category**: Customers / function replace

**`20260817160624_duplicate_bid_same_service_type.sql`** _(applied via `supabase db push` with the v2.1765 merge — `CREATE OR REPLACE` of an existing function; old clients unaffected, they never pass a same-type target)_
- **Purpose**: Same-trade bid duplication. `duplicate_bid_to_service_type` dropped its baseline guard (`Target service type must differ from source bid`); a same-type copy now proceeds and gets `" (copy)"` appended to `project_name` so the Bid Board can tell the pair apart. Body otherwise verbatim from the baseline definition. Enables the Copy Bid modal's new **Duplicate this ⟨trade⟩ bid** button.
- **Category**: Bids / function replace

#### August 17, 2026 (UTC filename; work dated 2026-08-16)

**`20260817012837_self_salary_clock_state_rpc.sql`** _(applied via `supabase db push` with the v2.1734 merge — new RPC only, old clients unaffected; the new client falls back to the legacy queries if the RPC is missing)_
- **Purpose**: Person-identity Phase D — `self_salary_clock_state()` (SECURITY DEFINER, `authenticated` only): one round trip returning the caller's `is_salary` / `record_hours_but_salary` / `has_template`, resolved `people.account_user_id` → `people_pay_config.person_id` first with the legacy `btrim(users.name)` match as fallback. Replaces the C1-5 "deliberately skipped" name-keyed self-probes (2 queries in ClockInOutButton, 3 across two Dashboard effects) and sidesteps the name-keyed self-read RLS policy on `people_pay_config`.
- **Category**: People / new RPC

**`20260817012110_workflow_step_readers_person_id_first.sql`** _(applied via `supabase db push` with the v2.1733 merge — `CREATE OR REPLACE` functions + DROP/CREATE of three policies in one transaction; every check is a strict superset of the old name match, so old clients and unfilled ids degrade to prior behavior)_
- **Purpose**: Person-identity Phase D reader flip for workflow steps. New shared predicate `step_assignee_matches_user(assigned_person_id, assigned_to_name, user_id)` — id-first via `people.account_user_id`, legacy `lower(btrim(name))` fallback, SECURITY DEFINER so people/users RLS never recurses into step policies. Rewired: RLS `"Users can see steps for workflows they have access to"` (sub-like assignee branch), `"Subcontractors can update their assigned project_workflow_steps"` (USING + WITH CHECK), `"Users can see workflows they have access to"` (has-assigned-step branch); RPCs `get_assigned_steps_for_dashboard` / `get_assigned_steps_with_projects_for_dashboard` (id branch alongside the `p_user_name` match), `can_access_step_for_action` (assistant/sub assignee branch), `user_has_assigned_step_in_project`, `update_step_assignment` (assistant self-match). Fixes the rename bite: a renamed user kept `assigned_person_id` links but failed every name equality.
- **Category**: Workflow / RLS + RPC replace

**`20260817011025_settle_commitment_writes_assignee_junction.sql`** _(applied via `supabase db push` with the v2.1732 merge — `CREATE OR REPLACE` of an existing RPC, old clients unaffected)_
- **Purpose**: Person-identity Phase D — `settle_step_commitment` re-created with one addition: after creating/reusing the sub sheet it INSERTs the `people_labor_job_assignees` junction row directly from `step_commitments.person_id` (`ON CONFLICT DO NOTHING`), so the sheet is id-linked even when `display_name` doesn't resolve through `resolve_pay_person_id` (renamed/archived person). Body otherwise identical to `20260801170000`.
- **Category**: Workflow / RPC replace

**`20260817010403_person_identity_d0_unique_indexes.sql`** _(applied via `supabase db push` with the v2.1729 merge — `CREATE UNIQUE INDEX IF NOT EXISTS` only, no client changes)_
- **Purpose**: Phase D0 of `docs/PERSON_IDENTITY_PLAN.md` — block duplicate-identity creation at the DB. Adds `people_crew_jobs_person_id_work_date_uniq`, `people_crew_bids_person_id_work_date_uniq` (both partial `WHERE person_id IS NOT NULL`), and `people_active_name_uniq` on `people (lower(btrim(name))) WHERE archived_at IS NULL` — two active roster rows can no longer share a trimmed, case-insensitive name (the "Kyle ×2" ambiguity class); archived duplicates stay allowed since Combine people archives rather than deletes. Preflight ran clean against prod 2026-08-16 (zero duplicate keys, zero duplicate active names). The Phase-B era baseline already carried the equivalent unique indexes on `people_pay_config`, `people_hours`, `people_hours_display_order`, `people_team_members`, `hours_reviewed` and `people(id)` FKs on all ten pay tables.
- **Category**: People / Database Improvements

#### August 16, 2026

**`20260816232749_people_attribution_includes_archived.sql`** _(applied via `supabase db push` during the v2.1728 PR — DROP+CREATE of a read RPC in one transaction; old clients ignore the extra column)_
- **Purpose**: `list_people_with_kind_for_banking_attribution` returns ALL people with an `archived` flag instead of hiding archived ones — departed subs stay taggable on historical transactions and the pickers' "Add …" action can't mint duplicates of archived people. Return type changed (added `archived boolean`), hence DROP+CREATE; grants and SECURITY DEFINER re-declared to match baseline. Clients list archived people last behind an "Archived" separator (`buildBankingAttributionOptions`).
- **Category**: Banking / RPC replace

**`20260816220436_accounting_rules_person_attribution.sql`** _(applied via `supabase db push` during the v2.1725 PR — additive nullable columns + `CREATE OR REPLACE` of an existing RPC, old clients unaffected)_
- **Purpose**: People in Rules — `mercury_accounting_label_rules.attributed_person_id` / `attributed_user_id` (nullable FKs with `ON DELETE SET NULL`, XOR check mirroring `mercury_transaction_attributions`), and `bulk_approve_accounting_label_suggestions` extended to also INSERT the approving rule's attribution (`ON CONFLICT (mercury_transaction_id) DO NOTHING` — a hand-set attribution always wins). Single-card approve mirrors this client-side with an `ignoreDuplicates` upsert.
- **Category**: Banking / columns + RPC replace

**`20260816193117_job_followups.sql`** _(apply via `supabase db push` with the v2.1718 merge — additive tables + SECURITY INVOKER read RPC, old clients unaffected; the new client degrades to an empty queue until applied)_
- **Purpose**: Job Follow-Up Mode storage — `job_followup_reviews` ("Looks fine" stamps and snoozes; latest row per job governs re-entry), `job_followup_settings` (org-wide per-stage review periods, singleton row seeded with defaults; UPDATE restricted to dev/master), and `list_job_followup_activity(p_today)` (latest note/status-event/work/bill activity + next scheduled visit per open job; SECURITY INVOKER so the caller's RLS governs every subquery). Client: [`src/lib/jobs/jobFollowupQueue.ts`](../src/lib/jobs/jobFollowupQueue.ts) + [`jobFollowupStore.ts`](../src/lib/jobs/jobFollowupStore.ts).
- **Category**: Jobs / new tables + RPC

**`20260816064152_bid_board_self_highlight.sql`** _(apply via `supabase db push` with the v2.1710 merge — additive nullable column, old clients unaffected)_
- **Purpose**: `users.bid_board_self_highlight` (jsonb, nullable) — each user's Bid Board "that's you" name-box colors, per theme: `{ light: { bg, text }, dark: { bg, text } }` with `text: 'auto'` meaning contrast-picked. Written only by the owner through the existing "Users can update own profile" policy; parsed defensively by `src/lib/bids/bidBoardSelfHighlight.ts` (malformed values degrade to theme-aware defaults).
- **Category**: Bids / column change

**`20260816030716_customer_date_met_from_clock.sql`** _(apply via `supabase db push` with the v2.1696 merge — additive column + triggers + idempotent backfill, old clients unaffected)_
- **Purpose**: `customers.date_met` defaults to the first clock-session date on the customer's jobs (v2.1696). Adds `customers.date_met_source` (`'manual'`/`'clock'`/NULL), a `customer_date_met_apply` SECURITY DEFINER fill rule (fills NULL, lowers clock-sourced values for backdated sessions, never touches manual), an AFTER INSERT trigger on `clock_sessions`, an AFTER UPDATE OF `customer_id` trigger on `jobs_ledger` (late-linked customers), and a NULL-only backfill.
- **Category**: Customers / column change + triggers

#### August 15, 2026

**`20260815154623_vehicle_trim.sql`** _(apply via `supabase db push` with the v2.1672 merge — additive nullable column, old clients unaffected)_
- **Purpose**: `vehicles.trim` (v2.1672) — free-text trim level ("XLT Crew Cab Long Bed") edited on the Add/Edit vehicle dialog above the VIN; shown muted beside the VIN on the open vehicle.
- **Category**: Vehicles / column change

#### August 14, 2026

**`20260814233006_vehicle_maintenance_tasks.sql`** _(apply via `supabase db push` with the v2.1665 merge — additive table + trigger, old clients unaffected)_
- **Purpose**: vehicle maintenance tasks (v2.1665, Vehicles fleet phase 8) — `vehicle_maintenance_tasks` (per-vehicle to-dos with optional problem-report source and links to a one-off checklist item/instance created on assignment; assignee/due denormalized) with office-pool RLS + both read-only blocks, plus SECURITY DEFINER trigger `sync_vehicle_maintenance_task_completion` on `checklist_instances` syncing completion (and un-completion) from the assignee's checklist back to the vehicle task.
- **Category**: Vehicles / new table + trigger

**`20260814230114_vehicle_oil_thresholds.sql`** _(apply via `supabase db push` with the v2.1664 merge — additive columns with defaults, old clients unaffected)_
- **Purpose**: per-vehicle oil prompt thresholds (v2.1664, Vehicles fleet phase 7) — `vehicles.oil_suggest_window_miles` (default 1000, the previously hardcoded due-soon window) + `vehicles.oil_require_past_due_miles` (default 0 = required at the interval). Drive the holder-facing "Oil change suggested/required" Dashboard banners and all office oil chips.
- **Category**: Vehicles / column change

**`20260814223807_vehicle_motor_pool_possessions.sql`** _(apply via `supabase db push` with the v2.1663 merge — metadata-only ALTER, old clients unaffected)_
- **Purpose**: motor pool (v2.1663, Vehicles fleet phase 6) — `vehicle_possessions.user_id` drops NOT NULL; NULL user = the vehicle is deliberately parked in the motor pool (distinct from having no open possession = Unassigned). Other consumers filter by a specific user_id, so pool rows are invisible to them.
- **Category**: Vehicles / column change

**`20260814214439_thread_note_stats_cache.sql`** _(apply via `supabase db push` after the v2.1659 merge — CREATE TABLE + backfill + `CREATE OR REPLACE` of the stats RPC; no client coupling, prefer a quiet window since the backfill scans `jobs_ledger_thread_notes` once)_
- **Purpose**: kill the chronic `jobs_ledger_thread_note_stats` statement timeouts (v2.1659) — new trigger-maintained `jobs_ledger_thread_note_stats_cache` (one row per job: note count + newest substantive note, stamps deprioritized) written only by SECURITY DEFINER `recompute_jobs_ledger_thread_note_stats(uuid)`; the RPC keeps its signature but reads the cache under a job-level SELECT policy (mirrors note visibility) instead of window-ranking every note of 200 jobs under per-note RLS. Ends with both read-only block reapplications (new table).
- **Category**: Jobs / Performance / RLS

**`20260814214226_vehicle_insurance_plans.sql`** _(apply via `supabase db push` with the v2.1660 merge — additive tables, old clients unaffected)_
- **Purpose**: vehicle insurance plans (v2.1660, Vehicles fleet phase 5) — `vehicle_insurance_plans` (name/carrier/policy_number/renewal_date/note; the company may carry several) + `vehicle_insurance_periods` (vehicle → plan with `start_date`/`end_date`, NULL end = currently covered; mirrors `vehicle_possessions` so a vehicle sits on at most one plan at a time and the on/off history is kept). Office-pool RLS + both read-only blocks.
- **Category**: Vehicles / new tables

**`20260814191048_get_user_display_names.sql`** _(apply via `supabase db push` with the v2.1652 merge — additive RPC; clients fail soft until applied)_
- **Purpose**: id → display-name resolver (v2.1652) — SECURITY DEFINER `get_user_display_names(uuid[])` returns id/name/role/archived (no contact info) to any authenticated caller, so surfaces labeling historical records (Edit Job team chips, vehicle possession history) can name ARCHIVED users the `users` SELECT policy hides from non-dev viewers.
- **Category**: Users / RPC

**`20260814185815_read_only_stmt_blocks_skip_existing.sql`** _(apply via `supabase db push` after the v2.1651 merge — `CREATE OR REPLACE FUNCTION` only, near-zero lock risk, no client coupling)_
- **Purpose**: stop migration pushes from freezing app reads (v2.1651) — `apply_read_only_stmt_blocks()` becomes incremental: it now skips tables that already carry the `read_only_block_stmt` trigger instead of DROP+CREATE on all ~250 RLS tables (whose accumulated ACCESS EXCLUSIVE locks blocked every SELECT until commit — the app-wide statement-timeout toasts during the 2026-08-14 Vehicles pushes). Changing the trigger definition itself now needs a one-off migration that DROPs first.
- **Category**: RLS / read-only training mode / operational safety

**`20260814183650_vehicle_holder_access.sql`** _(apply via `supabase db push` with the v2.1648 merge — policies only, additive)_
- **Purpose**: vehicle holder self-service (v2.1648, Vehicles fleet phase 4) — SECURITY DEFINER `holds_vehicle(uuid)` + permissive policies letting the current holder SELECT their vehicle/readings/service events/problem reports/own possessions and INSERT attributed odometer readings + problem reports. Powers the Dashboard My Vehicle card.
- **Category**: Vehicles / RLS

**`20260814182450_vehicle_problem_reports.sql`** _(apply via `supabase db push` with the v2.1647 merge — additive table, old clients unaffected)_
- **Purpose**: vehicle problem reports (v2.1647, Vehicles fleet phase 3) — description + severity (monitor/needs_service/urgent), reporter, open-until-`resolved_at` model with resolver/note and optional FK to the fixing `vehicle_service_events` row; office-pool RLS + both read-only blocks.
- **Category**: Vehicles / new table

**`20260814180643_vehicle_service_events.sql`** _(apply via `supabase db push` with the v2.1646 merge — additive table + column, old clients unaffected)_
- **Purpose**: vehicle service log + oil tracking (v2.1646, Vehicles fleet phase 2) — `vehicle_service_events` (typed service visits with date/odometer/cost/note/created_by; office-pool RLS + both read-only blocks) and `vehicles.oil_change_interval_miles int NOT NULL DEFAULT 5000` for the client-side oil due/overdue math.
- **Category**: Vehicles / new table

**`20260814174524_vehicle_odometer_created_by.sql`** _(apply via `supabase db push` with the v2.1644 merge — the new client inserts the column; additive, invisible to old clients)_
- **Purpose**: vehicle ledger attribution (v2.1644, Vehicles fleet phase 1) — nullable `vehicle_odometer_entries.created_by uuid` (FK → users, ON DELETE SET NULL) so readings show "entered by …"; legacy rows show without a name.
- **Category**: Vehicles / additive column

**`20260814171357_clear_collections_on_paid.sql`** _(apply via `supabase db push` after merge; behavior change, no schema change — old clients unaffected)_
- **Purpose**: Collections flag auto-clears on Paid (v2.1642) — BEFORE UPDATE trigger `jobs_ledger_clear_collections_on_paid` NULLs `collections_at/by/note` and logs a `collections_change` activity event (`detail.auto=true`, summary "Removed from Collections — job paid") whenever `jobs_ledger.status` transitions into `paid` with the flag set. One writer for every path to Paid (Stripe webhook, mark-paid RPCs, `update_job_status`). Reverses the deliberate sticky-flag semantics from `20260704150000`.
- **Category**: Jobs / Collections / trigger

**`20260814060000_labor_payment_date.sql`** _(apply via `supabase db push` **BEFORE the v2.1633 client deploys** — the client selects the new column; additive, invisible to the old client)_
- **Purpose**: user-set "Date sent" on Sub Labor payments/backcharges (v2.1633) — nullable `people_labor_job_payments.payment_date date`; display falls back to `created_at` on legacy rows.
- **Category**: Sub Labor / additive column

#### August 13, 2026

**`20260814044113_zero_legacy_drive_miles.sql`** _(apply via `supabase db push` after merge; data-only)_
- **Purpose**: retire drive cost from Sub Labor (v2.1631) — zero `people_labor_jobs.distance_miles` on all legacy rows and delete the `drive_mileage_cost` / `drive_time_per_mile` app_settings rows. Deliberately changes legacy sub-labor cost totals (drive component → 0 everywhere).
- **Category**: Sub Labor / data cleanup

**`20260814033856_schedule_email_bid_blocks.sql`** _(apply via `supabase db push` after merge; DB-only — deployed edge functions and clients unchanged)_
- **Purpose**: the v2.1613 deferrals — `list_job_schedule_blocks_for_schedule_email` + `list_schedule_blocks_for_share` include bid-anchored blocks (LEFT JOINs, bid display fallbacks `B<number>`/project/address, bid-visibility branch = assignee self or bids-read roles); `migrate_job_ledger_costs_to_bid_and_delete` converts schedule blocks to bid anchors instead of destroying them (`moved.schedule_blocks`).
- **Bodies**: copies of the live definitions (20260619160000 / 20260731192514) with only those edits; return shapes unchanged.
- **Category**: Schedule / Dispatch

**`20260814000431_dispatch_request_pending_payload.sql`** _(apply via `supabase db push` **BEFORE the v2.1615 client deploys** — the client inserts the new column; additive, invisible to the old client)_
- **Purpose**: generic `dispatch_requests.pending_payload jsonb` for pending-action context (v2.1615). First use: `find_property_owner` stores `{"supply_houses":[{"id","label","email"}]}` — which supply house(s) the requester wants the job account at; the share modal preselects them when Dispatch completes the errand.
- **Security**: additive column; existing dispatch_requests row policies cover it.
- **Category**: Dispatch / supply houses

**`20260813234538_ar_stripe_hosted_allocations.sql`** _(apply via `supabase db push` **BEFORE the v2.1614 client deploys** — the client calls the 6-arg function; the change is invisible to the old client)_
- **Purpose**: AR allocations to Stripe-hosted bills, opt-in (v2.1614) — the customer-paid-by-check-instead-of-the-Stripe-link case. `apply_mercury_bank_payment_allocations` gains `p_allow_stripe_hosted boolean DEFAULT false`; when true, BOTH Stripe rejections relax (direct invoice allocations and linking recorded payments applied to Stripe bills). The old 5-arg signature is DROPPED first (a defaulted param would otherwise create a second overload); old clients resolve to the new function with the default → byte-identical guards.
- **Also**: `list_unlinked_payments_for_bank_payments` dropped + recreated (return-shape change) — payments applied to Stripe-hosted invoices are now listed with a new `stripe_hosted` column; true Stripe webhook payments (`note = 'Stripe'`) stay excluded. Grants restored on both.
- **Client coupling**: the AR modal sends `p_allow_stripe_hosted` only after an explicit "paid outside Stripe" confirmation that reminds the user to void / mark the invoice out-of-band in Stripe.
- **Category**: Banking / Accounts Receivable

**`20260813224521_bid_schedule_blocks.sql`** _(apply via `supabase db push` **BEFORE the v2.1613 client deploys** — the new client selects `bid_id`; the migration is invisible to the old client)_
- **Purpose**: bid-anchored schedule blocks (v2.1613) — `job_schedule_blocks.bid_id` (FK→bids CASCADE), `job_id` drops NOT NULL, `job_schedule_blocks_one_anchor` CHECK (exactly one of job_id/bid_id, `reports_one_anchor` pattern), partial `bid_id` index. Lets dispatch schedule people onto bid work (site walks, estimating, pre-construction).
- **Security**: ADDITIVE `_bid_` policies alongside the untouched job policies — SELECT requires a visible bid (bare `EXISTS` on `bids`, so bid RLS decides); INSERT/UPDATE/DELETE add the same office-role gate the job policies use (dev/master/assistant/superintendent — superintendents fall out naturally, they can't read bids). Field roles keep seeing their own bid blocks via the existing SELECT policy's `assignee_user_id` arm.
- **Functions**: `move_job_schedule_block_group` — every `job_id = p_job_id` predicate relaxed to `(p_job_id IS NULL OR …)` (group ids are unique; old callers byte-identical). `self_move_schedule_block` — the dispatch-created-move job-thread note now fires only when the block has a job anchor (it aborted bid moves via the NOT NULL note FK).
- **Deferred**: schedule-email RPCs (`list_job_schedule_blocks_for_schedule_email`, `list_schedule_blocks_for_share`) still INNER JOIN `jobs_ledger` — bid blocks are absent from schedule emails; the deleted-records archive cascade-grouping key stays `job_id`.
- **Category**: Schedule Dispatch

#### August 12, 2026

**`20260812210000_job_property_owners.sql`** _(apply via `supabase db push` after the file is on `main`; client first — only the v2.1609 share modal reads/writes it)_
- **Purpose**: remembered property owner per job (v2.1609) — `job_id` PK (FK CASCADE), `owner_mode` (homeowner/building_owner CHECK), `owner_name`, `company_name`, `mailing_address`, `owner_email`, `updated_by/at`. Upserted by the share modal on send; always wins the owner prefill so the office looks an owner up once.
- **Security**: RLS enabled; SELECT/INSERT/UPDATE/DELETE for dev/master/assistant/controller (loop-generated idempotent policies). Ends with BOTH read-only sweep calls (new table).
- **Ordering**: independent of the edge function (unchanged).
- **Category**: Jobs / supply houses

**`20260812200000_supply_house_job_accounts.sql`** _(apply via `supabase db push` after the file is on `main`; client first, then push, then redeploy `send-supply-house-job-account`)_
- **Purpose**: job-account share ledger (v2.1606) — one row per recipient per "Share with supply house" send: `job_id` (FK CASCADE), `contact_label`, `contact_email`, `sent_by`, `sent_by_name`, `sent_at`; `job_id` index. Feeds the Supply Houses "Job accounts" section and the share modal's already-shared hint.
- **Security**: RLS enabled; SELECT for dev/master/assistant/controller, DELETE dev-only (pruning); NO client INSERT/UPDATE — the edge function writes with the service role. Ends with BOTH read-only sweep calls (new table).
- **Ordering**: ledger rows only start once the function is redeployed.
- **Category**: Jobs / supply houses

**`20260812180000_supply_house_contacts.sql`** _(apply via `supabase db push` after the file is on `main`; deploy the client first — the table is only read by the new v2.1605 share modal, old clients never touch it)_
- **Purpose**: org-wide supply house contact shortlist for the Job Detail "Share with supply house" flow (v2.1605) — `id`, free-form `label` ("Ferguson — Central desk"), `email`, `created_by`, `created_at`. No per-master tenancy (shared like `supply_houses`).
- **Security**: RLS enabled; SELECT/INSERT/UPDATE/DELETE for dev / master_technician / assistant / controller (role-array policies, idempotent via pg_policies checks). Ends with BOTH `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()` (new table).
- **Ordering**: client first, then push, then `supabase functions deploy send-supply-house-job-account`.
- **Category**: Jobs / supply houses

#### August 11, 2026

**`20260811200048_b6_payments_guard_and_race_fix.sql`** _(apply via `supabase db push` after the file is on `main`; no client or edge change — either order is safe)_
- **Purpose**: B6 (v2.1575; [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md)) — the payments_made hard guard, plus the race its gate audit surfaced: Stripe's dual `invoice.paid`+`invoice.payment_succeeded` events raced `mark_invoice_paid_from_stripe` (duplicate payment rows on jobs #925/#921, 2026-08-04/08) AND the B3 recompute trigger summed on stale snapshots (loser's half-sum won). Fixes: lock-first recompute (job row `FOR UPDATE` before summing) + transaction-local GUC; `jobs_ledger_payments_made_guard` BEFORE-UPDATE trigger rejecting non-recompute writers; `FOR UPDATE` row locks in all five payment RPCs (bodies otherwise byte-identical to `20260730174929` / `20260801020903`); repair DELETE of the two duplicate rows (payments_made values unchanged — they already equaled the true single payments).
- **Security**: no grant/RLS changes; CREATE OR REPLACE preserves ACLs incl. the A0 revokes; no CREATE TABLE so no sweep calls needed.
- **Ordering**: independent of any deploy.
- **Category**: Jobs / billing / data integrity

**`20260811140701_self_schedule_and_field_job_request.sql`** _(apply via `supabase db push` **immediately after merge** — the new client's schedule queries select the two new columns, so push before the Pages deploy finishes (~5 min build window); the OLD deployed client is unaffected either way. Additive columns + `CREATE OR REPLACE`/new functions; table RLS untouched)_

- **Columns**: `job_schedule_blocks.field_moved_at timestamptz` + `field_moved_from jsonb` — the v2.1568 self-scheduling trail (who-moved-what badge on the office Schedule; original window captured once on first field move).
- **RPCs (all `SECURITY DEFINER`, granted to `authenticated`)**: `search_jobs_for_self_schedule` (identity-only search of waiting/working/ready_to_bill/billed jobs, cap 20), `self_schedule_add_block` (self-assignee block + optional self crew-join), `self_move_schedule_block` (own-assignee moves; dispatch-created moves stamp the trail, unlink the crew group, and post a thread note), `self_remove_schedule_block` (self-created only), `request_field_job` (real Waiting job owned by the earliest active master + text customer fields + name-only fixtures + requester block + thread note + `review_field_job` dispatch request).
- Training-mode users stay blocked (v2.704 statement triggers fire inside SECURITY DEFINER functions).

**`20260811060705_recently_deleted_triage_digest.sql`** _(apply via `supabase db push` after merge — DROP + CREATE of `list_deleted_records` (RETURNS TABLE gains columns, so CREATE OR REPLACE can't apply it; GRANT re-issued); until pushed, the new client simply renders without the triage fields — alert-window bundles still get full badges from their auto-fetched rows — so client-first deploy order is safe)_

- Adds four triage columns to the dev-only bundle digest (v2.1566 "Recently deleted" malice-triage redesign): **`money_total`** (Σ first-present money field across the bundle's rows in money tables), **`head_created_at`** (head row's `created_at` → age-at-deletion badges), **`owner_user_id`** / **`owner_name`** (head row's `user_id`/`created_by` + `users.name` → "belonged to X" badges). Casts are guarded (`jsonb_typeof`/regex) since values come from `to_jsonb(OLD)`.
- Widens the `preview_items` field whitelist (clock in/out + approval stamps + notes, report template/author, schedule windows, invoice sequence/status, `user_id`/`created_by`/`created_at`) so the client's type-aware summaries work without a per-bundle row fetch.
- Unchanged: dev-only gate (`is_dev()`), bundle labels/kinds, ordering, the 5-item preview cap, and `authenticated` EXECUTE grant.

#### August 10, 2026

**`20260810235431_crew_report_visibility.sql`** _(apply via `supabase db push` after merge — pure `CREATE OR REPLACE` of `list_reports_with_job_info`; until pushed, field crew simply keep seeing only their own reports, so client-first deploy order is safe)_

- Widens the RPC's **helpers/subcontractor** branch: a field user assigned to a job (`jobs_ledger_team_members`) now also sees that job's reports **authored by other helpers/subcontractor users** — powering "Reports for this Job" in the Additional Report modal (v2.1546).
- Unchanged: office/superintendent visibility branches, the `report_sub_visibility_months()` window (still applies to everything subs see), and the per-row GPS masking (subs still get `NULL` lat/lng on reports they didn't author).

**`20260810200050_job_owner_override_default_fallback.sql`** _(apply via `supabase db push` after merge — pure `CREATE OR REPLACE` of both `create_job_from_estimate` overloads; until pushed, the SQL path simply ignores the new default, so client-first deploy order is safe)_
- **Purpose**: Org-wide default job owner (v2.1532) — both `create_job_from_estimate` overloads (6-arg and 7-arg/p_fixtures) extend their owner resolution with a fallback read of `app_settings.job_owner_override_default` between the personal `job_owner_override_<uid>` row and self-ownership, mirroring the client resolver (`src/lib/resolveEffectiveJobMasterUserId.ts`). Bodies re-created verbatim from the baseline with only the override block extended; no schema changes, no new tables.

#### August 9, 2026

**`20260809181551_inspection_portal_credentials.sql`** _(apply via `supabase db push` after merge — the client in the same PR falls back to the legacy column set until then, so client-first deploy order is safe)_
- **Purpose**: Permit portal upgrade on Jobs → Inspections (v2.1488) — `inspection_quick_links` gains `cities text[]` (drives the city search and matches scheduled inspections to their portal by address) and `notes text`; new `inspection_portal_credentials` table (`quick_link_id` PK/FK `ON DELETE CASCADE`, `username`, `password`) holds each portal's shared sign-in.
- **Security**: the parent table stays all-authenticated-readable (baseline policy), so credentials live in the new table gated by new SECURITY DEFINER helper `can_view_inspection_portal_credentials()` — dev/master_technician/assistant/controller/primary, i.e. the Inspections-tab audience; note `can_manage_inspection_types()` predates controller and was left untouched. CREATE TABLE → ends with both read-only training-mode blocks.

#### August 8, 2026

**`20260808173225_recently_deleted_contents_digest.sql`** _(apply via `supabase db push` after merge — the client in the same PR tolerates the old shape until then, so client-first deploy order is safe)_
- **Purpose**: Recently deleted contents digest (v2.1472) — `list_deleted_records()` gains `table_counts` jsonb (`{table: rows}`) and `preview_items` jsonb (≤5 trimmed rows per bundle, money tables first, head row excluded; only the summary-field whitelist mirrored from `src/lib/deletedRecordContents.ts`, never full rows), so the Settings cards can show what a deletion contained without a per-bundle fetch.
- **Mechanics**: RETURNS TABLE gains columns, which `CREATE OR REPLACE` cannot do → `DROP FUNCTION` + recreate in one transaction, `GRANT EXECUTE … TO authenticated` re-issued. Old clients ignore the extra columns. Function-only — no table DDL, so no read-only-block calls needed.

**`20260808163615_report_reads.sql`** _(apply via `supabase db push` after merge; the Dashboard inbox UI ships in the follow-up client PR)_
- **Purpose**: Recent Reports inbox redesign (v2.1468) — adds nullable `done_at` to the **existing** `report_reads` table (per-user read tracking since the baseline). "Done" durably clears a report from the dashboard section cross-device, replacing the section's localStorage hidden/hide-on-refresh machinery.
- **Security**: adds the missing own-rows UPDATE policy (the old flow only inserted/deleted); existing select/insert/delete policies untouched. Column-add only — no CREATE TABLE, so no read-only-block calls needed.


**`20260808153737_job_account_manager.sql`** _(apply via `supabase db push` after merge; the UI ships in the follow-up client PR — until then the columns sit unused)_
- **Purpose**: Account Man on jobs (v2.1465) — `jobs_ledger.account_manager_user_id` (FK users, `ON DELETE SET NULL`) + `account_manager_relationship` (`primary` | `preferred` | `only`, CHECK-constrained). Trigger `clear_job_account_manager_on_team_removal` on `jobs_ledger_team_members` clears the Account Man when that user leaves the team, keeping the "must be a team member" invariant true no matter which surface edits membership.
- **Security**: rides existing `jobs_ledger` RLS; trigger SECURITY DEFINER like its siblings. Additive columns only — old clients unaffected.

#### August 7, 2026

**`20260807201349_job_share_links.sql`** _(apply via `supabase db push` after merge, then deploy the `job-share` edge function; the client swap to token URLs ships in a follow-up PR — until then the table just sits unused)_
- **Purpose**: Share-a-job Phase 2 (v2.1453) — `job_share_links` token table so texted job links unfurl as rich OG preview cards. One row per share action; stores `token_hash` (sha256 of the 128-bit raw token, which lives only in the shared URL — the `estimates.public_token_hash` pattern), `job_id`, `created_by`, `revoked_at` kill switch.
- **Security**: RLS — INSERT gated on `created_by = auth.uid()` **and** an `EXISTS` against `jobs_ledger` (runs as the caller, so the caller's own job visibility does the gating); SELECT/UPDATE/DELETE creator-or-dev. The `job-share` edge function resolves tokens with the service role and exposes only job #/name/address/status. Ends with both read-only training-mode blocks.

#### August 6, 2026

**`20260807080000_job_pct_events_to_activity.sql`** _(apply via `supabase db push` after merge; client registry entry ships in the same PR)_
- **Purpose**: % progress → activity ledger (v2.1451) — bridges `job_pct_events` (v2.1441) into `job_activity_events` as `progress_updated` events ("Progress 42% → 55%"; prior value derived from the previous pct event; `seed` baseline rows never emit). One-writer-per-source trigger + idempotent backfill of non-seed rows, source_id-guarded like `job_status_events_to_activity`.
- **Security**: rides existing `job_activity_events` RLS (`can_read_job_activity`, non-financial); trigger SECURITY DEFINER like its siblings.

**`20260807073000_email_schedule_weekly_money_stream.sql`** _(apply via `supabase db push` after merge; deployed client tolerates the old shape)_
- **Purpose**: weekly_money schedule surfaces (v2.1449) — `get_my_email_schedule()` gains a recipient-scoped weekly_money one-offs branch; `get_global_email_schedule()` gains `weekly_money_requests`. Live-body rebuilds (bodies reproduced from this train's own 20260807025314), closer-terminated.
- **Security**: unchanged.

**`20260807070000_weekly_money_email_stream.sql`** _(apply via `supabase db push` after merge, then deploy the weekly-money-email-dispatch edge function; an undeployed function just 404s from cron harmlessly)_
- **Purpose**: `weekly_money` Report Subscriptions stream (v2.1448) — `weekly_money_email_requests` (internal `recipient_user_id`, `repeat_weekly`, attempts/error columns) + pg_cron `weekly-money-email-dispatch` every 5 minutes (Vault `PROJECT_URL` + `CRON_SECRET`). Dispatcher reuses `get_weekly_money_movement_payload` — no mirror to verify.
- **Security**: RLS — INSERT requires requester = auth.uid() AND requester role dev/controller AND recipient role dev/controller (wage-derived data); SELECT own + dev; DELETE own-unsent + dev; no client UPDATE. Both read-only training-mode guards re-applied (new table).

**`20260807060000_weekly_money_payload_mercury_sign.sql`** _(apply via `supabase db push` after merge)_
- **Purpose**: Weekly Money payload Mercury sign fix (v2.1443) — card purchases store negative bank-ledger amounts; the v2.1442 function summed them raw so `mercury_cost` (and the office-charges overhead bucket) read negative. Negates the allocation sum so money out is positive spend; refunds still reduce cost. Full-body replace of this train's own function (no external drift). Prod fidelity note: labor parity with `teamLabor.ts` verified exactly (9.675 h / $120.94 both sides on one job-week).
- **Security**: unchanged (same gates/grants as `20260807053000`).

**`20260807053000_weekly_money_movement_payload.sql`** _(apply via `supabase db push` after merge; nothing calls it until the Weekly Money report ships)_
- **Purpose**: `get_weekly_money_movement_payload(p_week_monday date DEFAULT NULL)` (v2.1442) — Weekly Money Movement Phase 1 (`docs/WEEKLY_MONEY_PLAN.md`). One source of truth for the report: per-job money out (crew labor with `teamLabor.ts` parity math — salary 8/0, pct × day hours × wage; sub sheets by `job_date` with lineLaborCost + drive semantics, HCP-linked; mercury/supply/tally/other materials by their dated-allocation conventions), money in (`jobs_ledger_payments` by `paid_on`), `pct_start`/`pct_end` as-of week bounds from `job_pct_events`. Office-job rows + crew bid labor fold into an `overhead` bucket. NULL week = previous complete Central Mon–Sun week.
- **Security**: SECURITY DEFINER; in-function gate — authenticated callers must be dev or controller (wage-derived data), service role passes for the future dispatcher. EXECUTE revoked from PUBLIC/anon; granted to authenticated + service_role.

**`20260807051000_job_pct_events.sql`** _(apply via `supabase db push` after merge; client-independent — nothing reads the table until the Weekly Money report ships)_
- **Purpose**: `job_pct_events` history table (v2.1441) — Weekly Money Movement Phase 0 (`docs/WEEKLY_MONEY_PLAN.md`). `jobs_ledger.pct_complete` had no history; an AFTER UPDATE single-writer trigger (`jobs_ledger_log_pct_change` → `log_job_pct_change()`, same pattern as `job_status_events` v2.1435) now records every change with `source` `manual`/`service` and `changed_by_user_id`; a one-time idempotent seed anchors every job's current value (`source` `seed`).
- **Security**: RLS SELECT mirrors `job_status_events` (job-scoped staff/adoption/sharing + team members); no client write policies — the SECURITY DEFINER trigger is the only writer. Both read-only training-mode guards re-applied (new table).

**`20260807025314_email_schedule_weekly_movement_stream.sql`** _(apply via `supabase db push` after merge; deployed client tolerates the old shape)_
- **Purpose**: weekly_movement schedule surfaces (v2.1438) — `get_my_email_schedule()` gains a recipient-scoped weekly_movement one-offs branch; `get_global_email_schedule()` gains `weekly_movement_requests`. Live-body rebuilds, closer-terminated.
- **Security**: unchanged.

**`20260807024222_weekly_movement_email_stream.sql`** _(apply via `supabase db push` after merge, then deploy the weekly-movement-email-dispatch edge function; an undeployed function just 404s from cron harmlessly)_
- **Purpose**: weekly_movement Report Subscriptions stream (v2.1437) — service-role `get_weekly_movement_email_payload(p_week_monday)` (NULL = previous complete Central week; fidelity-verified vs the live modal: 7 moves / 6 jobs / $23,600 + $535 + $19,800.38), `weekly_movement_email_requests` (INTERNAL `recipient_user_id` — the report names who moved what), pg_cron `weekly-movement-email-dispatch` (*/5).
- **Security**: RPC service-role only; table RLS mirrors billed_report_email_requests (staff insert own, creator/dev read, creator cancel unsent, no client UPDATE). Both read-only block sweeps.

**`20260807022001_job_status_event_single_writer_trigger.sql`** _(apply via `supabase db push` after merge; behavior-identical for existing surfaces — the send-back line keeps working, coverage just becomes complete)_
- **Purpose**: Weekly movement Phase 0 (v2.1435) — `log_job_status_transition()` AFTER-UPDATE trigger on `jobs_ledger` becomes the SINGLE writer of `job_status_events`; `update_job_status` + the clock-out promote function rebuilt from live bodies minus their explicit INSERTs. Closes the mark-paid/reconcile/client-demote event gap.
- **Security**: trigger fn SECURITY DEFINER (event INSERT bypasses RLS the same way update_job_status's insert did); RLS on the table unchanged.

**`20260807020310_gc_statement_rows_address_order.sql`** _(apply via `supabase db push` after merge; until then scheduled statements keep the old row order — content unchanged)_
- **Purpose**: v2.1434 — `get_gc_statement_email_payload` rows ORDER BY gains `NULLIF(lower(trim(job_address)), '') ASC NULLS LAST` ahead of the age/remaining keys, matching the client's new address sort. Live-body rebuild.
- **Security**: unchanged — service-role only.

**`20260807013246_gc_statement_recipient_schedule_visibility.sql`** _(apply via `supabase db push` after merge; deployed client unaffected either way)_
- **Purpose**: standing-copies PR 3 (v2.1432) — `get_my_email_schedule()`'s gc_statement branch also matches rows whose `sent_to` equals the caller's own `users.email`, so internal standing-copy recipients see their weekday chips. Live-body rebuild (v2.1400 rule), semicolon-terminated (v2.1428 lesson).
- **Security**: unchanged — self-scoped SECURITY DEFINER.

**`20260807001317_email_schedule_gc_statement_stream.sql`** _(apply via `supabase db push` after merge; the deployed client tolerates the old RPC shape)_
- **Purpose**: Phase 4 of the gc_statement stream (v2.1428) — `get_my_email_schedule()` gains a requester-scoped `gc_statement` one-offs branch (detail "{entity} → {email}"); `get_global_email_schedule()` gains `gc_statement_requests`. Both bodies rebuilt from LIVE prod definitions (pg_get_functiondef, v2.1400 rule).
- **Security**: unchanged — SECURITY DEFINER, self-scoped / dev-gated as before.

**`20260806233713_gc_statement_email_requests.sql`** _(apply via `supabase db push` after merge, then deploy the gc-statement-email-dispatch edge function — the cron entry starts POSTing immediately but an undeployed function just 404s harmlessly until the deploy)_
- **Purpose**: `gc_statement_email_requests` (v2.1426) — scheduled GC statement sends for the `gc_statement` Report Subscriptions stream. Free-text `sent_to` (outside AP inboxes), `group_by` gc|development + nullable `gc_customer_id`/`development_id` (both NULL = whole report), `include_collections`, `send_at`, `repeat_weekly`, dispatch bookkeeping (`sent_at`/`error`/`attempts`), `entity_name` display snapshot. Partial due index. Registers pg_cron `gc-statement-email-dispatch` (*/5, Vault PROJECT_URL + CRON_SECRET).
- **Security**: RLS — INSERT own rows for the GC Review cohort (dev/master/assistant-like/primary), SELECT own or dev, DELETE own unsent or dev, no client UPDATE (service role stamps). `sent_to` CHECK-validated as an email. Both read-only block sweeps.

**`20260806232759_gc_statement_email_payload.sql`** _(apply via `supabase db push` after merge; nothing consumes it until the Phase-2 dispatcher ships, so ordering is free)_
- **Purpose**: GC statement payload RPC (v2.1425) — `get_gc_statement_email_payload(p_group_by, p_entity_id, p_include_collections)` rebuilds the GC Review rollup server-side for the planned `gc_statement` Report Subscriptions stream. Row semantics copied from `get_billed_report_email_payload` (v2.1316); grouped by GC or development with the no-entity bucket last; fidelity-verified against prod ($210,838.46 / 15 groups / collections delta $19,656.82).
- **Security**: SECURITY DEFINER, EXECUTE revoked from PUBLIC/anon/authenticated, granted to service_role only.

**`20260806221045_gc_statement_emails_group_by_all.sql`** _(apply via `supabase db push` after merge — rides in the same push as the two entries below. Ordering tolerant: the edge function swallows audit-insert failures, so a deployed function racing this push only loses audit rows, never sends)_
- **Purpose**: GC Review "Share all" (v2.1420) — the `send-gc-statement-email` edge function now also sends the FULL GC Review report (every GC/development section + grand total) in one email. Widens `gc_statement_emails.group_by`'s CHECK from `('gc','development')` to `('gc','development','all')`; 'all' rows carry no `gc_customer_id`.
- **Security**: unchanged — RLS and write policies untouched; still service-role inserts only.

**`20260806202622_gc_statement_emails.sql`** _(apply via `supabase db push` after merge; the 2026-08-05 contracts migration is still pending and rides in the same push. Client tolerates the table being absent — the "last sent" hint is best-effort)_
- **Purpose**: `gc_statement_emails` audit table (v2.1417) — one row per GC statement the app emails via the `send-gc-statement-email` edge function (phase 2 of GC statements). Columns: `gc_customer_id` (FK customers, SET NULL) + `gc_name` snapshot, `group_by` gc|development, `sent_to`, `subject`, `total`, `job_count`, `sent_by` (FK users, SET NULL) + `sent_by_name`, `resend_email_id`, `sent_at`; `(gc_customer_id, sent_at desc)` index.
- **Security**: RLS SELECT for dev/master_technician/assistant/controller/primary (the GC Review cohort); deliberately NO client write policies — inserts come only from the edge function's service role. Both read-only block sweeps applied.
- **Ordering**: before the v2.1418 client lands is ideal (its "last sent" read is try/caught, so either order is safe); the edge function deploy needs the table.
- **Category**: Feature schema

#### August 5, 2026

**`20260805120000_contract_signer_last_viewed.sql`** _(apply via `supabase db push` **promptly at merge** — the v2.1407 client's contracts SELECT names the column; until applied, People → Contracts fails its load with an error banner. Also `supabase functions deploy get-contract-for-signer` after merge so views start recording)_
- **Purpose**: Agreements compliance panel (v2.1407). Additive nullable `signer_last_viewed_at timestamptz` on `person_contract_documents` — stamped by `get-contract-for-signer` on every successful fetch of a `sent` document (emailed link and Dashboard sign-now both land there). NULL = never opened since 2026-08-05; earlier views are unknowable.
- **Security**: no policy changes; column rides the table's existing RLS; writes happen via the service-role edge function only.
- **Category**: Database Improvements

**`20260805110000_fix_update_contract_book_entry_role_gate.sql`** _(apply via `supabase db push` at merge — until applied, every Contract Book save fails with "function public.is_assistant_of_pay_approved_master() does not exist")_
- **Purpose**: Hotfix for `20260805100000`, which rebuilt `update_contract_book_entry` from the baseline body whose role gate still called `is_assistant_of_pay_approved_master()` — dropped by `20260714200000` (the sweep rewrote live function bodies to `is_assistant()` before dropping it, but the baseline file was never touched). `CREATE OR REPLACE` of the same 7-arg function with the post-sweep gate `is_dev() OR is_pay_approved_master() OR is_assistant()`; everything else identical.
- **Security**: gate is equivalent to the pre-v2.1399 live behavior (the sweep had already collapsed the assistant terms). SECURITY DEFINER + `SET search_path = public` unchanged.
- **Category**: Database Improvements

**`20260805100000_contract_book_version_date.sql`** _(apply via `supabase db push` **promptly at merge** — the v2.1399 client's contracts SELECT names the new column and its book-entry saves call the 7-arg RPC; until applied, People → Contracts fails its load with an error banner and Contract Book saves error (no data risk))_
- **Purpose**: Contract Book settable version date (v2.1399). Additive nullable `book_version_date date` on `contract_template_documents` (official version date; NULL = derive from `updated_at`). Replaces `update_contract_book_entry` (drops the 6-arg signature) with a 7-arg version adding `p_book_version_date date DEFAULT DATE '0001-01-01'` — the sentinel means "not provided, keep existing" so the already-deployed 6-arg client can't clear stored dates during the deploy window; explicit NULL clears back to derived. Ends with `NOTIFY pgrst, 'reload schema'` so PostgREST picks up the new signature immediately.
- **Security**: function keeps the same role gate (dev / pay-approved master / their assistants / assistant), SECURITY DEFINER + `SET search_path = public`, EXECUTE granted to `authenticated`. Column rides the table's existing RLS; no new table, so no read-only sweep needed.
- **Category**: Database Improvements

**`20260805090000_person_contract_applied_version_date.sql`** _(apply via `supabase db push` **promptly at merge** — the v2.1398 client's contracts SELECT names the column; until applied, People → Contracts fails its load with an error banner (no crash, no data risk))_
- **Purpose**: Settable "Applied version" date (v2.1398). Additive nullable `applied_version_date date` on `person_contract_documents` — a manually set date that overrides the derived Contract-Book-last-edited date in the People → Contracts roster; NULL keeps the previous derived behavior. Column comment documents the semantics.
- **Security**: no policy changes; column rides the table's existing RLS. No new table, so no read-only sweep needed.
- **Category**: Database Improvements

#### August 4, 2026

**`20260804130000_customer_followup_next_at.sql`** _(apply via `supabase db push` promptly after merge — the v2.1389 client's prefs SELECT names the column; until applied the prefs load fails soft and PIA/snooze/badges render empty)_
- **Purpose**: Followup Phase 3 (v2.1389). Additive `next_followup_at timestamptz` on `customer_followup_prefs` — the promised next-follow-up instant set when ending a call session; drives the call-queue bands (overdue promises → staleness → future promises).
- **Security**: no policy changes; column rides the table's existing RLS. No new table, so no read-only sweep needed.
- **Category**: Bids

**`20260804120000_customer_followup_prefs.sql`** _(apply via `supabase db push` after merge; either deploy order safe — old client ignores the table, new client treats read failures as "no flags")_
- **Purpose**: Followup train PR A (v2.1385). New table `customer_followup_prefs` — one team-shared row per customer: `pia boolean NOT NULL DEFAULT false` (replaces the per-browser localStorage PIA list on Builder Review) plus `snoozed_until timestamptz / snooze_note text / snoozed_by uuid` for the Followup queue snooze (UI lands in the next PR). PK = `customer_id` FK → customers ON DELETE CASCADE; `snoozed_by` FK → users ON DELETE SET NULL.
- **Security**: RLS enabled; select/insert/update/delete for `authenticated` (same audience as the bids surfaces; policies created idempotently via pg_policies checks). Ends with BOTH `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()` — required for every CREATE TABLE.
- **Category**: Bids

**`20260804110000_customer_review_session_detail.sql`** _(apply via `supabase db push` after merge; migration-first deploy order safe — the old client never calls the new RPC, and the new client's detail click fails gracefully with an error message until it lands)_
- **Purpose**: Bid Board → Customer review row-click detail (v2.1382). New RPC `list_customer_review_customer_sessions(p_customer_id, p_gc_builder_id)` returning the individual clock sessions behind one customer's hours (user name via `users`, bid/job label + bid_number, in/out timestamps, computed hours), bid sessions `UNION ALL` job sessions, newest first. Same session filters as the modal's aggregate RPCs (`rejected_at`/`revoked_at` NULL, open sessions clipped at `now()`). Param semantics mirror the client's `customerReviewGroupKey`: customer id → bids with that `customer_id` + jobs with that `customer_id`; only gc-builder id → legacy bids with no customer under that GC; both NULL → bids with neither.
- **Security**: SECURITY DEFINER + `SET search_path = public`, EXECUTE granted to `authenticated` — same posture as `list_customer_review_job_hours`, but note this one intentionally returns **per-session detail** (names + times) for the drill-down, not just aggregates. Read-only (`STABLE`), single-customer scope per call, fetched only on row click.
- **Category**: Bids

**`20260804100000_controller_banking_attributor_autogrant.sql`** _(apply via `supabase db push` after merge; either deploy order safe — no client change rides with it, and there are no active controllers today so the seed is a no-op)_
- **Purpose**: Controller role implies the non-card attribution capability (v2.1380). Adds `banking_attributors.auto_role_grant boolean NOT NULL DEFAULT false`; `sync_controller_banking_attributors()` reconciles the grant table (INSERT auto rows for active controllers, DELETE auto rows for demoted/archived ex-controllers; manual dev grants — `auto_role_grant = false` — never touched, and a manual grant that predates a promotion survives a later demotion). Statement trigger `sync_controller_banking_attributors_on_users` on `users` (`AFTER INSERT OR UPDATE OF role, archived_at`), the `sync_company_access_grants` pattern from v2.921. Ends with a self-contained seed call.
- **Security**: Both functions SECURITY DEFINER + `SET search_path = public` (RLS on `banking_attributors` is dev-write-only; the trigger must be able to write regardless of who changed the role — including service-role edge functions). EXECUTE revoked from `anon`/`authenticated`; only the trigger calls them. No policy changes; no new table, so no read-only sweep needed.
- **Category**: Access Control

#### August 3, 2026

**`20260803200236_email_send_log_app_source.sql`** _(apply via `supabase db push` after merge, BEFORE deploying the v2.1341 sender functions — an 'app' row insert violates the old CHECK)_
- **Purpose**: App-side email logging (v2.1341) — widen `email_send_log.source` CHECK to `('sync','webhook','app')` so the 13 sender edge functions can write their own rows at send time via `_shared/logEmailSend.ts`.
- **Security**: No grant/policy changes.
- **Category**: Feature schema

**`20260803193428_resend_email_send_log.sql`** _(apply via `supabase db push` after merge; client-first order is safe — the Settings section shows an error state until the table exists)_
- **Purpose**: `email_send_log` (v2.1338) — org-wide outbound email log behind Settings → Notifications → "Most recent emails sent". One row per Resend email (`resend_email_id` UNIQUE): recipients, subject, `last_event` (delivered/bounced/…), `source` `'sync' | 'webhook'`. Written only by service-role edge functions (`resend-webhook` keeps it fresh; dev-triggered `sync-resend-emails` backfills from Resend's list API).
- **Security**: RLS enabled; SELECT `is_dev()` only; **no client write policies** (service role bypasses RLS). Ends with both read-only training-mode helpers.
- **Category**: Feature schema

**`20260803184515_bid_aware_pins.sql`** _(apply via `supabase db push` after merge — push promptly: a NEW client's bid-pin insert needs the column; old clients are unaffected either way)_
- **Purpose**: Bid-aware pins (v2.1335). `user_pinned_tabs` gains nullable `bid_id uuid REFERENCES bids ON DELETE CASCADE` so a pin can deep-link to one bid's tab ("BP352 · Pricing"). The unique EXPRESSION index `user_pinned_tabs_user_path_tab_key` is replaced by `user_pinned_tabs_user_path_tab_bid_key` `(user_id, path, COALESCE(tab,''), COALESCE(bid_id::text,''))` so several bids can pin the same tab; partial index on `bid_id`. Known accepted edge (documented in-file): `merge_user_accounts` dedupes pins on path+tab only — a user merge could drop one of two same-tab bid pins.
- **Security**: No grant/policy changes — column-additive on an own-rows RLS table.
- **Category**: Feature schema

**`20260803170642_my_email_subscriptions_estimate_stream.sql`** _(apply via `supabase db push` after merge; additive JSON keys — either deploy order of client vs migration degrades gracefully)_
- **Purpose**: "My email subscriptions" (v2.1330) — `get_my_email_schedule()` learns the third standing event stream, Estimate accepted: `events.estimate_accepted_always` (membership in the `estimate_accepted_notify_recipients_v1` app_settings list) and a new `estimate_specific` object (count + newest-first titles capped at 5 of not-yet-accepted estimates — status `draft`/`sent` — whose `accept_notify_user_ids` names the caller). Settings → Your account renders all streams with subscribed/not-subscribed state and managed-from hints.
- **Security**: No grant/policy changes — CREATE OR REPLACE of the self-scoped SECURITY DEFINER RPC; still returns only auth.uid()'s own memberships.
- **Category**: Feature schema

#### August 2, 2026

**`20260803140000_billed_report_repeat_weekly.sql`** _(apply via `supabase db push` after merge; pair with `supabase functions deploy billed-report-email`)_
- **Purpose**: Weekly billed-report chains + truthful week view (v2.1323). Adds `billed_report_email_requests.repeat_weekly` — self-perpetuating: on successful dispatch the edge function enqueues next week's row (+7d, duplicate-guarded), so a pending row always exists and cancelling it ends the chain. `get_my_email_schedule()` now also returns rows already SENT during the current Chicago Mon–Sun week (with sent_at + repeat_weekly) — the v2.1321 pending-only rule hid a 7 AM send by 7:05, making Monday afternoon look like "no emails". `get_global_email_schedule()` billed_requests gain repeat_weekly for the dev panel's weekly tag.
- **Security**: No grant/policy changes — column-additive + CREATE OR REPLACE of the two self/dev-scoped RPCs.
- **Category**: Feature schema

**`20260803130000_global_email_schedule_rpc.sql`** _(apply via `supabase db push` after merge, same window as `20260803120000`)_
- **Purpose**: Dev-only `get_global_email_schedule()` (v2.1321) — one aggregate of every recurring/scheduled email stream for Settings → Email & notifications: report schedules with cadence + recipients (row ids for chip-removal), the paid/payment app_settings recipient lists resolved to users, pending billed-report sends, pending schedule-day emails. Returns NULL for non-devs. No new write surface — the panel reuses each stream's existing write path; schedule-day rows are read-only (no dev UPDATE/DELETE policy exists).
- **Category**: Feature schema

**`20260803120000_my_email_schedule_rpc.sql`** _(apply via `supabase db push` after merge; client fail-soft until pushed — the Settings section shows the RPC error)_
- **Purpose**: "My email schedule" (v2.1321) — `get_my_email_schedule()`, one self-scoped read for everything configured to email the CALLER: recurring job-report digests naming them, pending one-off sends addressed to them (billed-report requests, schedule-day emails), and event-stream memberships (paid/payment app_settings uuid lists, guarded cast). SECURITY DEFINER because the sources have mismatched RLS the recipient can't cross (billed-report requests are sender-readable); returns only auth.uid()'s own entries; EXECUTE granted to authenticated (the get_dashboard_payroll_totals precedent).
- **Category**: Feature schema

**`20260803110000_billed_report_payload_fidelity.sql`** _(apply via `supabase db push` after merge — CREATE OR REPLACE only)_
- **Purpose**: Fidelity fix for `get_billed_report_email_payload()` (v2.1316). The v2.1315 body restricted invoice rows to jobs with status='billed'; the board takes billed-status invoice rows from jobs of any non-paid status (working jobs with billed break-offs show in Billed Awaiting Payment), and its shared jobs list omits Paid in Full. Corrected + verified against prod to the penny (59→58 rows, $188,606.38→$188,118.88, 90+ chip 4→3/$42.9k — the delta was one $487.50 leftover billed row on a paid job).
- **Security**: No grant changes — same service-role-only posture as 20260803100000.
- **Category**: Bug fix

**`20260803100000_billed_report_email.sql`** _(apply via `supabase db push` after merge; pair with `supabase functions deploy billed-report-email` — order-safe: the table/RPC are dormant until the edge function and Share UI ship)_
- **Purpose**: Share the Billed Awaiting Payment report by email (v2.1315). Adds `billed_report_email_requests` (one row per requested send: requested_by, recipient_user_id, send_at; sent_at/error/attempts stamped by the edge function — rows carry NO snapshot, the report is rebuilt at send time), service-role RPC `get_billed_report_email_payload()` (server-side rebuild of the billed board mirroring the client kernels — buildBilledStageRows row selection incl. merged single-invoice rows, printBilledRowReferenceDate billed_at-first dates, billedStageRowAgingBucket 30/90 chips, Collections excluded), and pg_cron `billed-report-email` (*/5, Vault PROJECT_URL + CRON_SECRET — the paid-job-email pattern).
- **Security**: RLS — staff (dev/master via role check/`is_assistant()` covering controller) INSERT own rows; creator+dev SELECT; creator DELETE own unsent (cancel) or dev; no client UPDATE (service role stamps). Payload RPC EXECUTE revoked from anon/authenticated, granted to service_role only. Ends with both read-only (training mode) block applications per the CREATE TABLE rule.
- **Category**: Feature schema

**`20260803000000_payment_made_email.sql`** _(apply via `supabase db push` after merge; pair with `supabase functions deploy paid-job-email` — additive both ways: pre-migration edge reads no `kind`, post-migration rows default to paid_in_full for a pre-deploy edge)_
- **Purpose**: Payment-made email stream (v2.1310). Adds `paid_job_email_queue.kind` ('paid_in_full' | 'payment', default paid_in_full, CHECK-constrained), trigger `enqueue_payment_made_email_ai` AFTER INSERT ON `jobs_ledger_payments` (positive amounts only) enqueuing kind='payment' — every payment writer (Mark Paid RPCs, Mercury AR allocations, Stripe webhook, manual Edit Job rows) flows through this one choke point, mirroring the v2.965 status trigger. Seeds `app_settings.payment_made_email_recipients_v1` ('[]'). Also payload v5 of `get_paid_job_email_payload`: + `invoices` — the Edit Job Invoices table mirrored (drafts first, per-invoice paid sums via LATERAL, sent date + created→sent day offset in Chicago, channel, memo/note detail, bill-to label, hazmat flag from `job_hazmat_incidents.invoice_id`).
- **Security**: Trigger fn SECURITY DEFINER `SET search_path = public` (same as `enqueue_paid_job_email`); queue RLS unchanged (dev SELECT only, service-role writes). Payload RPC keeps its existing definer posture; additive JSON key only. The recipients seed is dev-write via existing app_settings policies.
- **Category**: Feature schema

**`20260802220000_banking_attributors_substrate.sql`** _(apply via `supabase db push` after merge — additive: two new tables + new RPCs; nothing reads them until the attribution queue UI ships)_
- **Purpose**: Non-card (ACH/wire/check) attribution substrate, Phase 1 (v2.1308). Prod measurement 2026-08-02: 103 non-card money-out transactions / $200,158.86 in the trailing 90 days had zero attribution of any kind, so office overhead paid by ACH (rent, insurance) never reaches the 90-day overhead pool. Adds `banking_attributors` (dev-granted capability: work the queue without Banking access), `mercury_transaction_attribution_resolutions` (`card_bill_payment` / `not_an_expense_other` marks so credit-card bill payments resolve without a bogus job attribution), queue RPCs `list/count_unattributed_noncard_mercury_transactions` (minimal fields; unresolved = no job splits, no supply-house invoice link, no `is_payroll` flag, no Internal Transfers label, no resolution row — the linked-card tally queue's semantics extended), and capability-gated writes `resolve/unresolve_noncard_transaction_attribution`, `attributor_allocate_transaction_to_job` (100%-to-one-job, splits-sum invariant preserved), `attributor_flag_transaction_payroll` (same invariant + `source='manual'` semantics as `set_tally_payroll_flag`).
- **Security**: Both new tables RLS-enabled (dev manages; attributors/self read). All new functions SECURITY DEFINER with `SET search_path`, internal dev-or-attributor gates, EXECUTE revoked from `anon`. Mutual exclusions enforced in the RPCs: job splits ⟂ payroll flag ⟂ resolution. Ends with both read-only (training mode) block applications per the CREATE TABLE rule.
- **Category**: Feature schema

**`20260802150000_add_bids_project_id.sql`** _(apply via `supabase db push` after merge — additive; nothing reads the column until the Projects-card Bids/Estimates rail ships)_
- **Purpose**: Projects-card commercial rail (v2.1278). Adds `bids.project_id` (FK → `projects`, ON DELETE SET NULL), mirroring `jobs_ledger.project_id`, plus partial indexes on `bids.project_id` and the long-dormant baseline `estimates.project_id` for the per-project rail lookups. The free-text `bids.project_name` is unrelated and unchanged.
- **Security**: No RLS changes; column rides existing bids policies. No owner-match trigger (bids carry no `master_user_id`; they're company-scoped via bids RLS, unlike `jobs_ledger`).
- **Category**: Feature schema

#### August 1, 2026

**`20260802010000_fix_labor_rls_recursion.sql`** _(ALREADY APPLIED out-of-band during the 2026-08-01 labor-RLS-recursion incident — psql + a hand-inserted ledger row matching this filename; the money ledger was down during office hours. **This is NOT a sanctioned path**: the only documented emergency path is MCP `apply_migration` + immediately renaming the ledger row to match the repo filename (see `CLAUDE.md`), and hand-edited ledger rows are exactly the drift class that forced the 2026-07-04 ledger rewrite. Alignment was verified afterward via `npm run check:migration-drift`; `db push` sees it as applied.)_
- **Purpose**: HOTFIX (v2.1225). The v2.1211 sub own-row policy recursed (people_labor_jobs ↔ people_labor_job_assignees policies, 42P17), erroring all ledger reads. New SECURITY DEFINER `user_is_assignee_of_labor_job(uuid)` breaks the cycle; policy recreated on it.
- **Security**: Same intended grants; helper bypasses RLS only for the assignee-membership check.
- **Category**: Hotfix / RLS

**`20260801233000_respond_rpc_returns_context.sql`** _(apply via `supabase db push` after merge — same-signature CREATE OR REPLACE; old clients ignore the extra fields)_
- **Purpose**: RUN_SUBS_PLAN Phase 4, PR 4.3 (v2.1219). `respond_to_work_order` returns the answer-notification context (creator contact with project-master fallback, step/project names, window) — sub-role RLS can't read those rows, and the function already sits behind a hard own-person gate.
- **Security**: unchanged gates; SECURITY DEFINER as before.
- **Category**: Feature RPC

**`20260801220000_work_order_dispatch.sql`** _(apply via `supabase db push` after merge — dormant until PRs 4.3/4.4 ship)_
- **Purpose**: RUN_SUBS_PLAN Phase 4, PR 4.1 (v2.1216). `step_commitments`: `declined` status + `declined_at`/`decline_reason` + `proposed_start`/`proposed_end`; `respond_to_work_order()` (account-linked own-person, offered-only, decline needs a reason, accept fills EMPTY step expected dates and flags mismatches); three `email_templates` seeds so the existing edge function carries work-order notifications unchanged.
- **Security**: RPC is SECURITY DEFINER with a hard own-person gate; no policy changes.
- **Category**: Feature schema / RPC

**`20260801200000_contract_doc_types_expiry.sql`** _(apply via `supabase db push` after merge — additive; nothing reads the new columns until the Subs HQ tab ships)_
- **Purpose**: RUN_SUBS_PLAN Phase 3, PR 3.3 (v2.1213). `person_contract_documents` gains `doc_type` (agreement|coi|w9|license|other, default agreement), `expires_at`, and `person_id` (resolver backfill + `contract_docs_set_person_id` trigger — brings contract tables into the identity spine).
- **Security**: No RLS changes; column-additive.
- **Category**: Feature schema / identity spine

**`20260801190000_sub_own_row_labor_reads.sql`** _(apply via `supabase db push` after merge — additive policies; nothing user-facing until the sub Dashboard money view ships)_
- **Purpose**: RUN_SUBS_PLAN Phase 3, PR 3.1 (v2.1211). Sub own-row SELECT policies on `people_labor_jobs` (junction-first via `people_labor_job_assignees` × `people.account_user_id`, trimmed-name segment fallback) and on items/payments via parent-EXISTS. The three tables previously had no subcontractor branch.
- **Security**: SELECT-only, additive; office policies untouched; subs cannot write. Test focus: a sub login sees only sheets naming them; helpers-role and other subs see nothing extra.
- **Category**: RLS / feature enablement

**`20260801170000_settle_step_commitment_rpc.sql`** _(apply via `supabase db push` after merge — the Settle button errors clearly until pushed; everything else in the panel works)_
- **Purpose**: RUN_SUBS_PLAN Phase 2, PR 2.3 (v2.1210). `settle_step_commitment(p_commitment_id, p_dry_run)`: creates/reuses the anchored `people_labor_jobs` sub sheet (one direct-amount line = amount × (1 − retainage/100), HCP number only when the project has exactly one job), links `labor_job_id`, flips the commitment to `settled`. Dry-run via the rollback-sentinel technique — the preview is the real settlement rolled back.
- **Security**: SECURITY DEFINER; office roles only (dev/master/assistant/controller/estimator) + `can_access_project_via_step` row gate; `FOR UPDATE` lock against double-settlement.
- **Category**: Feature RPC

**`20260801150000_step_commitments.sql`** _(apply via `supabase db push` after merge — dormant until the PR 2.2 panel ships; nothing reads it)_
- **Purpose**: RUN_SUBS_PLAN Phase 2, PR 2.1 (v2.1208). New `step_commitments` table — sub work orders on workflow steps (person_id-keyed, denormalized display_name, amount + retainage_pct, money-lifecycle status draft/offered/accepted/approved/settled/cancelled, labor_job_id stamped by settlement). Partial unique on (step_id, person_id) where not cancelled; updated_at trigger.
- **Security**: RLS — SELECT via `can_access_project_via_step()` OR sub own-row (account link, name fallback); INSERT office set; UPDATE + superintendent; DELETE dev/master. Ends with BOTH `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()` (new table).
- **Category**: Feature schema

**`20260801140000_sub_sheet_project_step_anchors.sql`** _(apply via `supabase db push` after merge — either order is safe: the ledger read is fail-soft and nothing writes the anchors yet)_
- **Purpose**: RUN_SUBS_PLAN Phase 0, PR 0.3 (v2.1202). Nullable `people_labor_jobs.project_id` / `step_id` anchors (FK projects / project_workflow_steps, ON DELETE SET NULL — the money record outlives the project/step) + partial indexes, so sub sheets can point at the workflow step that earned them. Written by Phase 2's commitment settlement; read by the Sub Labor ledger's project chip.
- **Security**: No RLS changes — existing `people_labor_jobs` policies govern.
- **Category**: Feature schema

**`20260801130000_step_assigned_person_id.sql`** _(apply via `supabase db push` after merge — either order is safe: the client falls back to the legacy RPC until the new one exists, and nothing reads the new column yet)_
- **Purpose**: RUN_SUBS_PLAN Phase 0, PR 0.2 (v2.1201). Workflow steps join the person-id spine: nullable `project_workflow_steps.assigned_person_id` (FK `people` ON DELETE SET NULL) + partial index; backfill via `resolve_pay_person_id(assigned_to_name)`; `steps_set_assigned_person_id` BEFORE INSERT OR UPDATE OF `assigned_to_name` trigger (NOT-DISTINCT re-resolve semantics, mirroring `20260730164728`) so every writer maintains the id; new 3-arg `update_step_assignment(p_step_id, p_assigned_to_name, p_person_id DEFAULT NULL)` — explicit id wins, else resolver. The 2-arg `update_step_assigned_to` is untouched (old clients).
- **Security**: The new RPC is SECURITY DEFINER with the permission block byte-copied from `update_step_assigned_to` (dev/master/owner/adopted/shared, or assistant assigned/can-access). No RLS changes; names remain the RLS key for sub access (later phase).
- **Category**: Feature schema / identity spine

**`20260801113000_widen_step_action_type_check.sql`** _(apply via `supabase db push` after merge — either order is harmless: until pushed, Skip keeps failing to write its ledger row exactly as it always has)_
- **Purpose**: Bug fix (v2.1199, RUN_SUBS_PLAN PR 0.0). Widens `project_workflow_step_actions_action_type_check` to include `'skipped'`. Both Skip flows (Workflow page + Dashboard Projects card) always inserted `action_type='skipped'`, which the baseline CHECK rejected — and both `recordAction` callers swallowed the error, so every Skip flipped the step with no action-ledger row. Existing rows only use the old five values, so the ADD CONSTRAINT revalidation is safe. Also updates the column comment.
- **Security**: No RLS/permission changes; constraint-only.
- **Category**: Bug fix

**`20260801100000_developments_on_jobs.sql`** _(apply via `supabase db push` right after the PR merges — purely additive and dormant until the client PRs land, but the follow-up client PR's embeds need the column live)_
- **Purpose**: Developments — named groups of jobs (v2.1198, part 1 of 3). New `public.developments` table (master-scoped; `name`, optional default `gc_customer_id` → customers ON DELETE SET NULL, `city`, `notes`, soft `archived_at`; active-name unique per master via partial index on `(master_user_id, lower(name))`) + nullable `jobs_ledger.development_id` (FK developments, ON DELETE **SET NULL** — deleting a development un-groups, never deletes, its jobs) + partial index. A development is a real row, not a free-text tag, so grouping can't fragment on typos. Two same-master backstop triggers mirroring the GC pattern (`20260731205835`): `jobs_ledger_development_master_match` and `developments_gc_customer_master_match`, both firing only on INSERT or when the relevant columns change.
- **Security**: RLS on `developments` mirrors the customers table — read for owner/dev/adopted assistant-likes (role-agnostic `master_assistants` join covers controller)/share viewers plus the blanket estimator/primary/superintendent branch customers grants; writes owner/dev/adopted; delete owner/dev only. Ends with BOTH `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()` (new table).
- **Ordering**: push before merging the client part 2 (its Stages embeds select `development_id`).
- **Category**: Feature schema

**`20260801030726_workflow_projection_step_anchor.sql`** _(apply via `supabase db push` right after the PR merges — loading is order-safe (`select('*')` tolerates missing columns) but saving an ANCHORED projection 400s until the columns exist)_
- **Purpose**: workflow money flow (v2.1194) — nullable `workflow_projections.step_id` (FK `project_workflow_steps` ON DELETE **SET NULL**: deleting a step un-anchors its projections instead of deleting them) + `placement` text CHECK before/after (default 'after') + partial index on `step_id`. Anchored projections render as inline $ markers between Workflow step cards with running projected/spent totals; NULL `step_id` = the pre-existing top-panel-only behavior.
- **Security**: additive columns on an existing RLS'd table — existing owner/master policies cover them; no policy changes.
- **Ordering**: push promptly after the client merge (see note above); old clients ignore the columns entirely.
- **Category**: Feature schema

**`20260801020903_ar_link_recorded_payments.sql`** _(apply via `supabase db push` after the PR merges; order-safe both ways — the new client's "Payment received" toggle only renders once the candidates RPC exists, and old clients never send `payment_id` entries)_
- **Purpose**: AR modal "link a recorded payment" (v2.1191). New `list_unlinked_payments_for_bank_payments()` — recorded `jobs_ledger_payments` rows with no Mercury link and no Stripe provenance (no `stripe_invoice_id` on the invoice, note ≠ 'Stripe'), positive amount, `paid_on` within 180 Chicago days, LIMIT 500. `apply_mercury_bank_payment_allocations` re-created with a third allocation shape `{payment_id}`: validates unlinked + non-Stripe + job access, counts the ROW's amount toward the deposit cap (client amount ignored), then UPDATEs the row stamping `mercury_transaction_id` (+ Mercury id as reference when blank) — no INSERT, no status/`payments_made` changes. Duplicate-payment-in-call and already-linked guards; a concurrent link makes the UPDATE match 0 rows and raises. Invoice/job branches byte-faithful to `20260730174929`.
- **Security**: candidates RPC is `LANGUAGE sql` SECURITY DEFINER with a role-gate WHERE (dev/master/assistant/primary; zero rows otherwise — deliberate fail-soft for pre-push clients). Apply RPC keeps its existing role + per-job access gates on the new branch.
- **Ordering**: independent of the client deploy (fail-soft on both sides).
- **Category**: Feature RPC

### July 2026

#### July 31, 2026

**`20260731235401_stages_schedule_clock_search_rpc.sql`** _(apply via `supabase db push` after the PR merges; the new client tries the RPC and falls back to the legacy chunked client-side path until it lands, and the old client never calls it — either order is safe)_
- **Purpose**: `search_job_ids_matching_schedule_or_clock(p_job_ids uuid[], p_query text)` (v2.1185) — server-side matcher for the Stages "Schedule & time in search" supplement. Returns the job ids among `p_job_ids` with a schedule block or non-revoked, job-linked clock session whose note/notes, assignee/puncher name, or `work_date::text` contains the query (case-insensitive **substring** via `strpos`, so user-typed `%`/`_` stay literal — mirrors the client matcher it replaces); <2-char queries match nothing. Replaces per-search chunked `.in()` fetches of the whole note corpus (up to 8,000 rows per 150-id chunk against BOTH tables) with one round trip.
- **Security**: read-only `STABLE` SQL function, **`SECURITY INVOKER`** — runs under the caller's RLS exactly like the client queries it replaces; the `users` LEFT JOINs behave like the old embedded `users(name)` selects (unreadable rows → NULL name, no match). `SET search_path = public`; `GRANT EXECUTE TO authenticated`.
- **Ordering**: independent of the client deploy (RPC-first with client-side fallback on both sides).
- **Category**: Performance RPC

**`20260731213000_location_enabled_user_ids_rpc.sql`** _(apply via `supabase db push` after the PR merges; the new client fails soft — the dev-only location indicator stays empty — until it lands, and the old client keeps using its table select, so either order is safe)_
- **Purpose**: `get_location_enabled_user_ids()` (v2.1176) — `SELECT DISTINCT user_id` over GPS-bearing `clock_sessions`, replacing the People page's unbounded client-side fetch of every location-bearing session row ever recorded.
- **Security**: read-only `STABLE` SQL function, `SECURITY DEFINER`, `SET search_path = public`, same grant set as `get_archived_user_names`; exposes only user ids the dev UI already renders.
- **Ordering**: independent of the client deploy (fail-soft on both sides).
- **Category**: Performance RPC

**`20260731205835_gc_customer_on_jobs.sql`** _(apply via `supabase db push` right after the PR merges, BEFORE the client PRs that read the column — their `gc_customer:gc_customer_id(...)` embeds 400 against a database without it)_
- **Purpose**: GC (General Contractor) on jobs (v2.1175) — nullable `jobs_ledger.gc_customer_id uuid REFERENCES customers(id) ON DELETE SET NULL` + partial index. A second customer link for managing work by GC; display-only server-side (billing stays keyed to `customer_id`; paying-as-GC is the per-invoice bill-to override, v2.1084). NULL = no GC, so existing jobs are untouched.
- **Security**: same-master invariant like `customer_id` (20260630200000): new backstop trigger `jobs_ledger_gc_customer_master_match` (fires only on INSERT or when `gc_customer_id`/`master_user_id` change), and `cascade_customer_master_to_jobs_ledger()` re-created to also CLEAR gc links a customer-master change made cross-master (a GC link never moves a job's master). No RLS changes (column on an existing table).
- **Ordering**: migration first, then the client PRs (reverse of the usual client-first order).
- **Category**: Feature schema

**`20260731192514_fix_migrate_to_bid_safeupdate_delete.sql`** _(apply via `supabase db push` after the PR merges; the feature is fully broken in prod until this lands, so push promptly)_
- **Purpose**: fix `migrate_job_ledger_costs_to_bid_and_delete` (v2.1173) — every call, dry-run preview included, failed with **"DELETE requires a WHERE clause"**: `pg_safeupdate` is loaded on the PostgREST path and rejected the temp-table clear `DELETE FROM _migrated_sessions;`. Full re-create of the function, byte-identical to `20260731180000` except `DELETE FROM _migrated_sessions WHERE true;` (the same always-true-predicate idiom as the April 2026 `dev_reset_estimates` fix). Validation missed it because safeupdate is not loaded on direct DB connections.
- **Security**: unchanged — same `SECURITY DEFINER`, `SET search_path = public`, authority checks and grants restated verbatim.
- **Ordering**: independent of the client (the modal already calls the RPC; it just starts succeeding).
- **Category**: Bug-fix RPC

**`20260731170000_bid_cost_mirror_tables.sql`** _(apply via `supabase db push` after the file is on `main`; purely additive and nothing reads it yet — either order is safe)_
- **Purpose**: bid-side mirrors of the four job cost tables (v2.1165), so a job's real costs can be reassigned to a **bid** instead of another job. `bids_tally_parts` ← `jobs_tally_parts`, `bids_materials` ← `jobs_ledger_materials`, `supply_house_invoice_bid_allocations` ← `supply_house_invoice_job_allocations`, `mercury_transaction_bid_allocations` ← `mercury_transaction_job_allocations`. Each carries `migrated_from_job_id uuid` for provenance — **deliberately no FK**, because the source job is deleted in the same transaction that moves its costs. Team labor needed no table: `clock_sessions.bid_id` (with the `job_or_bid_not_both` CHECK) and `people_crew_bids` already exist.
- **Security**: RLS enabled on all four. The two row tables follow the bid-child pattern used by `bids_count_rows` (bid roles + bid must exist), with `(select auth.uid())` InitPlan wrapping. The two allocation mirrors match their job counterparts exactly — staff-role only (dev/master/assistant), no per-entity gate — so bid allocations are never stricter than job ones. Ends with **both** `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()`.
- **Ordering**: independent — dormant until the migrate RPC and UI land.
- **Category**: Feature schema

**`20260731180000_migrate_job_costs_to_bid.sql`** _(apply via `supabase db push` after the file is on `main`, in the same push as `20260731170000` — it depends on those tables; nothing calls it yet, so either order relative to the client is safe)_
- **Purpose**: `migrate_job_ledger_costs_to_bid_and_delete(p_from, p_to_bid, p_allow_billed, p_dry_run)` (v2.1165) — reassign a job's costs/labor/reports to a **bid**, then delete the job. Sibling of `migrate_job_ledger_costs_and_delete`, which is unchanged. Moves everything with a bid anchor (`clock_sessions`, `reports`, `dispatch_requests`, `estimator_requests`, salary schedule tables, `people_crew_jobs`→`people_crew_bids`, the four cost mirrors); job-only records and the job's revenue are destroyed and **reported**. Calls `recompute_people_hours_after_session_edit` per moved session — it takes a session id, not a job id.
- **Security**: `SECURITY DEFINER` with `SET search_path = public`; same source-job authority check as the job→job sibling (dev/master/assistant + master-assistant visibility), plus the target bid must exist. Same `p_allow_billed` opt-in for the billing guard.
- **Ordering**: after `20260731170000` in the same push.
- **Category**: Feature RPC

**`20260731003000_bid_versions_customer_override.sql`** _(apply via `supabase db push` immediately after the PR merges; the v2.1159 client's version query reads the column — old clients select `*` and ignore it)_
- **Purpose**: multi-GC bids v1 (v2.1159) — nullable `bid_versions.customer_id uuid REFERENCES customers(id) ON DELETE SET NULL`, a per-Version GC/Builder override. Null = use the bid-level GC, so every existing bid is untouched; the cover letter groups included versions by effective GC and generates one document per GC.
- **Security**: additive column only; no RLS or grant changes (bid_versions policies unchanged).
- **Ordering**: push right after merge (before/while the Pages deploy runs) so the new client never sees a missing column.
- **Category**: Feature schema

#### July 30, 2026

**`20260730231000_idle_in_transaction_timeout.sql`** _(apply via `supabase db push` after the file is on `main`; no client change — either order is safe)_
- **Purpose**: freeze protection (v2.1136; [`DB_FREEZE_RUNBOOK.md`](./DB_FREEZE_RUNBOOK.md)) — `ALTER DATABASE postgres SET idle_in_transaction_session_timeout = '60s'`. The 2026-07-30 freezes were lock pileups behind idle-in-transaction sessions, not crashes/capacity; this kills such holders after 60s. New sessions only; rollback via `RESET`.
- **Security**: session GUC only; no schema, RLS, or grant changes.
- **Ordering**: independent.
- **Category**: Infrastructure / reliability


**`20260730221500_ensure_rtb_primary_resync_math.sql`** _(apply via `supabase db push` after the file is on `main`; client v2.1134 tolerates old-RPC behavior so either order is safe)_
- **Purpose**: primary RTB remainder resync math (v2.1134) — `ensure_single_ready_to_bill_invoice_for_job` re-created with the never-sent primary bundle EXCLUDED from `v_allocated`. The old body counted the primary against its own remainder, so the resync branch oscillated on stale primaries (job 813: $2,859.20 ↔ $11,891.18) and computed 0 from a correct one. Now idempotent: primary = `revenue − payments − other rtb/billed rows`. Primary-absent branches byte-identical.
- **Security**: CREATE OR REPLACE, same invoker-rights header, same manual auth checks; ACLs preserved.
- **Ordering**: independent; pairs with the v2.1134 client change that calls ensure after draft deletes.
- **Category**: Jobs / billing / data integrity


**`20260730190000_deleted_records_list_labels.sql`** _(apply via `supabase db push` after the file is on `main`; return shape unchanged so client/migration order is safe either way)_
- **Purpose**: Recently deleted label quality (v2.1129) — `list_deleted_records()` re-created with smarter labels: partial bundles resolve the still-alive parent by `group_key` ("Under job 878 · Tune 5- Seguin" across jobs_ledger/bids/customers/projects/estimates, fallback to the old hex text); `clock_sessions` bundles gain the deleter-independent owner name + work date + job number.
- **Security**: CREATE OR REPLACE of the existing SECURITY DEFINER SQL function; still gated on `public.is_dev()`; grants unchanged.
- **Ordering**: independent of the v2.1129 client (filters + "What's inside" read the archive table directly under its existing dev-only RLS).
- **Category**: Settings / data safety

**`20260730165312_stripe_mode_on_invoices.sql`** _(⚠ applied 2026-07-30 by the v2.1113 `db push` while still unmerged — the push swept every pending local file, including this then-drafted one; additive-only so nothing misread it, and the file merged to `main` the same hour to realign the ledger. Workflow caution: never leave draft migrations in `supabase/migrations/` while a push for an earlier file is pending — draft outside the tree and move in on the branch)_
- **Purpose**: Stripe mode integrity (v2.1114; [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md) step A1) — `jobs_ledger_invoices.stripe_mode` (`'live'|'test'` CHECK, NULL = pre-A1 legacy) stamped by `create-stripe-invoice`; backfill `'live'` for existing Stripe-linked rows (plan decision 1); `stripe_webhook_events.livemode` for A2 observability.
- **Security**: additive nullable columns; existing RLS covers them; no CREATE TABLE so no sweep calls needed.
- **Ordering**: migration first, then `supabase functions deploy create-stripe-invoice` (v2.1114); A2/A3 redeploys follow.
- **Category**: Jobs / billing / security

**`20260730174929_payments_made_trigger_invariant.sql`** _(apply via `supabase db push` after the file is on `main`; no client or edge change — either order is safe)_
- **Purpose**: payments_made invariant (v2.1119; [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md) step B3) — AFTER I/U/D trigger on `jobs_ledger_payments` recomputes `jobs_ledger.payments_made` from SUM(rows); the five incrementing RPCs re-created without their manual writes (**atomic with the trigger** — separately they'd double-count). Status-promotion CASEs read the trigger-maintained value (provably equivalent). B1 audit was clean (771/771) so no data migration; B2 skipped.
- **Security**: bodies otherwise byte-identical to baseline; auth checks unchanged; CREATE OR REPLACE preserves ACLs incl. the A0 revokes; trigger fn SECURITY DEFINER (clients lacking direct jobs_ledger UPDATE rights still converge the cache).
- **Ordering**: independent; client B4 (stop writing payments_made) follows separately.
- **Category**: Jobs / billing / data integrity

**`20260730173258_customers_stripe_customer_id_test.sql`** _(apply via `supabase db push` after the file is on `main`; migration first, then redeploy `create-stripe-invoice` + `preview-stripe-invoice` — the old functions simply never read the column)_
- **Purpose**: Stripe mode integrity (v2.1117; [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md) step A4) — `customers.stripe_customer_id_test` so test-mode billing has its own Stripe customer link; pre-A4 the single shared column was cleared+replaced on a cross-mode miss (test create wiped the live link). Existing values stay live; column comments updated on both.
- **Security**: additive nullable column; existing customers RLS covers it; no CREATE TABLE so no sweep calls needed.
- **Ordering**: migration first; the two function redeploys follow.
- **Category**: Jobs / billing / security

**`20260730164728_widen_pay_person_id_triggers.sql`** _(apply via `supabase db push` after the file is on `main`; no client change — either order is safe)_
- **Purpose**: Person-identity trigger widening (v2.1113; [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md) steps C0.3+C0.4) — `pay_tables_set_person_id()` now fires `BEFORE INSERT OR UPDATE OF person_name` on all ten pay tables (Phase B five + B2 five), re-resolving `person_id` on a name change the writer didn't pair with an explicit id: `COALESCE(resolve_pay_person_id(new_name), old id)`. Fixes the Edit-offset person-swap desync and makes renames/combines self-heal at the DB. Trigger renamed `set_person_id_on_insert` → `set_person_id_on_write` (old name dropped on all tables).
- **Security**: no grants/RLS changes; trigger function unchanged in privilege (invoker); no CREATE TABLE so no sweep calls needed.
- **Ordering**: independent of any client deploy.
- **Category**: People / person identity

**`20260730160048_revoke_stripe_webhook_rpc_public_grants.sql`** _(apply via `supabase db push` after the file is on `main`; no client or edge-function change — either order is safe)_
- **Purpose**: Security hardening (v2.1110; [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md) step A0) — `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` on `mark_invoice_paid_from_stripe(uuid, text, text, date, text)` and `complete_job_collect_payment_flow_for_invoice(text)`. Both are SECURITY DEFINER helpers meant to be called only by the `stripe-webhook` edge function via its service-role client; the baseline's grants let any logged-in user mark an arbitrary invoice paid or complete a collect-payment flow by id. Caller audit (2026-07-30) confirms the webhook is the sole caller.
- **Security**: pure privilege narrowing; `service_role` retains EXECUTE; REVOKE is idempotent; no table DDL, no sweep calls needed.
- **Ordering**: independent — nothing client-side or edge-side calls these RPCs.
- **Category**: Security / Jobs billing

**`20260730050329_paid_email_charge_events.sql`** _(apply via `supabase db push` after the file is on `main`; either order vs the `paid-job-email` redeploy is safe — additive JSON keys the old renderer ignores and the new renderer guards)_
- **Purpose**: Paid-email payload v4 (v2.1106) — `CREATE OR REPLACE public.get_paid_job_email_payload` adding the email cost timeline's data: `charge_events` (the Edit Job Cost Timeline's six streams flattened to `{source, date_key, amount, label}` — team labor per person per work_date, sub-labor books, Mercury card allocations, supply-house invoice allocations, tally parts, other job charges — Chicago date keys, NULL when undated) plus `costs.supply_house_total` / `costs.tally_total` / `costs.other_total`; **`profit` now spans all six streams** (was labor + sub + Mercury only), matching Edit Job / Job Summary. `costs.parts_total` keeps its Mercury-only meaning. Builds on `20260730031702` (payload v3 keys preserved).
- **Security**: same signature, SECURITY DEFINER, grants unchanged (service_role-only); no table DDL, no sweep calls needed.
- **Ordering**: independent of the function redeploy (v2.1107) — the new renderer falls back to the monthly table when `charge_events` is absent.
- **Category**: Jobs / notifications

**`20260730031702_paid_email_line_items_and_status.sql`** _(apply via `supabase db push` after the file is on `main`; either order vs the `paid-job-email` redeploy is safe — additive JSON keys the old renderer ignores and the new renderer guards)_
- **Purpose**: Paid-email payload v3 (v2.1102) — `CREATE OR REPLACE public.get_paid_job_email_payload` adding two keys for the status-aware paid-in-full email: `job.status` (so the renderer shows the green PAID IN FULL badge only for actually-paid jobs, and "$X (Y%) of $Z paid" / gray NOT PAID otherwise) and `line_items` (fixture rows with `amount = max(count,1) × line_unit_price` mirroring `lib/revenueFromJobFixtures.ts`, plus the linked invoice's status via the v2.1096 `jobs_ledger_fixtures.invoice_id` FK — `paid`/`billed`/`ready_to_bill`/NULL). Body otherwise identical to `20260722272000` (person-first wage joins preserved).
- **Security**: same signature, SECURITY DEFINER, grants unchanged (service_role-only); no table DDL, no sweep calls needed.
- **Ordering**: independent of the function redeploy (v2.1103) — keys are additive and the new renderer falls back when they're absent.
- **Category**: Jobs / notifications

#### July 29, 2026

**`20260729183737_jobs_ledger_invoices_bill_to.sql`** _(apply via `supabase db push` after the file is on `main`; migration first, then the edge-function redeploys (v2.1085) and the client (v2.1086+) — old clients/functions simply never read the columns)_
- **Purpose**: Per-invoice "Bill to" override (v2.1084) — bill part of a job to someone other than the job's customer (e.g. the customer's tenant pays the hazmat fee). Adds four nullable columns to `jobs_ledger_invoices`: `bill_to_name`, `bill_to_email` (the override is active only when this is set), `bill_to_phone`, and `bill_to_stripe_customer_id` (the SEPARATE Stripe customer created for this invoice's recipient — never mirrored into `customers.stripe_customer_id`, same shared-by-test-and-live convention).
- **Security**: additive nullable columns; existing RLS + read-only guards on the table cover them; no CREATE TABLE so no sweep calls needed.
- **Ordering**: migration first; v2.1085 redeploys the four send/create functions that read the columns, v2.1086+ ships the UI that writes them.
- **Category**: Jobs / billing

**`20260729002615_fixture_invoice_link.sql`** _(apply via `supabase db push` after the file is on `main`; migration first, then the client that writes it — old clients simply never set the column)_
- **Purpose**: Job-stages billing step 2 (v2.1068) — `jobs_ledger_fixtures.invoice_id uuid REFERENCES jobs_ledger_invoices(id) ON DELETE SET NULL` + partial index. The link lives on the fixture side because the Edit-Job save engine deletes+reinserts fixture rows (a link table keyed on fixture ids would orphan every save); `ON DELETE SET NULL` makes every invoice-teardown flow (delete RTB draft, send-back, void) release its segments with zero RPC changes. One invoice per fixture, whole — no partial-segment billing (client-enforced).
- **Security**: additive nullable column; existing RLS + read-only guards on the table cover it; no CREATE TABLE so no sweep calls needed.
- **Ordering**: migration first; the client feature PRs (v2.1069+) require the column and the regenerated types.
- **Category**: Jobs / billing

#### July 28, 2026

**`20260728235607_read_only_allow_own_clock_punch.sql`** _(apply via `supabase db push` after the file is on `main`; either order vs the client is safe)_
- **Purpose**: Read-only (training) mode users can clock in/out (v2.1066). The clock flow writes only own `clock_sessions` rows, so the carve-out is scoped to that table: restrictive `read_only_users_cannot_insert/update` policies gain an own-row escape hatch (INSERT own `user_punch` rows, UPDATE own rows; policy names preserved so `apply_read_only_write_blocks()` won't clobber); the blanket `read_only_block_stmt` statement trigger is replaced on this table by row-level `block_if_read_only_clock_row()` (own rows only, approval columns `approved/rejected/revoked _at/_by` frozen — no self-approval; DELETE only for own unapproved `salary_schedule` rows so a read-only salaried user's client-invoked sync no longer throws); `apply_read_only_stmt_blocks()` excludes `clock_sessions` so future CREATE TABLE sweeps don't re-attach the blanket trigger.
- **Security**: narrows read-only enforcement on ONE table to own-row punches; still fires inside SECURITY DEFINER RPCs; `read_only_users_cannot_delete` and all other tables (incl. `people_hours`) unchanged; no-op when `auth.uid()` is NULL.
- **Ordering**: either order safe (old clients simply keep showing the DB error until the migration lands; new banner copy is cosmetic).
- **Category**: Access control / RLS

**`20260728070000_thread_stats_skip_stamps.sql`** _(apply via `supabase db push` after the file is on `main`; either order vs the client is safe)_
- **Purpose**: Stages activity previews prefer real notes over clock stamps (v2.1045). `CREATE OR REPLACE public.jobs_ledger_thread_note_stats` — the last-note pick ranks non-stamp notes first (stamp = body matching `— (Arrived at job|Leaving job)$`) and falls back to the newest stamp only when the thread has nothing else; counts computed from all notes, so the "N" badge and expanded thread are unchanged.
- **Security**: same STABLE SQL function, same grants; no DDL beyond the function replace.
- **Ordering**: either order safe (old clients just render whatever the RPC returns).
- **Category**: Jobs / activity feed

**`20260728050000_hazmat_notice_tracking_and_link.sql`** _(apply via `supabase db push` after the file is on `main`; deploy the client first, then redeploy `send-hazmat-notice-email`)_
- **Purpose**: Hazmat notice-email tracking + incident→invoice linking (v2.1039). Adds `job_hazmat_incidents.notice_emailed_at`/`notice_emailed_to` (stamped by the `send-hazmat-notice-email` edge fn via service role after each successful send). Adds `link_hazmat_fee_incident_to_invoice(p_incident_id, p_invoice_id)` RPC — the billing modal's post-send repoint was a direct client UPDATE that the table's no-client-writes RLS silently ignored (found in the 2026-07-28 crash investigation); office-gated, refuses cross-job links and voided incidents, idempotent. Ends with a one-row data fix linking job 857's incident to its sent Stripe invoice.
- **Security**: SECURITY DEFINER RPC with the same office gate as the v2.1038 fns; columns are service-role-written only.
- **Ordering**: client first (new repoint calls need the RPC; old clients' direct UPDATE stays a harmless no-op), edge fn last (stamping needs the columns).
- **Category**: Jobs / billing

**`20260728025542_hazmat_fee_edit_void_delete.sql`** _(apply via `supabase db push` after the file is on `main`; deploy the client first — the RIDERS buttons call the new RPCs)_
- **Purpose**: Edit/void/delete for hazmat fees (v2.1038). Adds `job_hazmat_incidents.edited_at` / `voided_at` / `voided_by`; attaches the standard `zzz_archive_on_delete` trigger (table postdated the v2.696 archive sweep); creates three RPCs: `update_hazmat_fee_incident(p_incident_id, p_patch jsonb)` (patches fee_amount/description/photo_links/testimonials/exposed_people/stage_label; an amount delta ripples to the linked open invoice — refusing sent/billed — and `jobs_ledger.revenue`), `void_hazmat_fee_incident` (office incl. assistants; subtracts fee from open bill + revenue, stamps void, unlinks), `delete_hazmat_fee_incident` (dev/master_technician/controller; unwinds money unless voided, logs, deletes — archive trigger snapshots). All three write `job_activity_events` (`hazmat_fee_edited`/`_voided`/`_deleted`).
- **Security**: SECURITY DEFINER RPCs with explicit role gates; sent/billed bills refuse mutation server-side.
- **Ordering**: client first (old clients simply lack the buttons; new client's buttons need the RPCs).
- **Category**: Jobs / billing

**`20260728004043_hazmat_revenue_resync.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: One-time revenue repair for hazmat-fee jobs (v2.1033) — pre-v2.1029 saves recomputed `jobs_ledger.revenue` from fixtures alone, wiping fee bumps; this sets `revenue = fixtures_sum + fee_sum` for jobs with `job_hazmat_incidents` (1 job in prod today), fixing the Stages "bid" / "Left on Job" under-count. Fixtures sum mirrors `revenueDollarsFromFixtures` (named rows; qty = count > 0 else 1). Idempotent.
- **Security**: plain data UPDATE, no DDL.
- **Ordering**: either order safe.
- **Category**: Jobs / billing data repair

#### July 27, 2026

**`20260727235515_hazmat_fee_job_total_fallback.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Hazmat fee never mints an instant rider invoice (v2.1031) — `create_hazmat_fee_incident`'s fallback (no open never-sent primary bill) now creates NO invoice: only the revenue bump lands and the incident stays unlinked (`mode: 'job_total'`); the client labels + links the fee when the next primary bill goes out. Fold-into-open-primary unchanged.
- **Security**: CREATE OR REPLACE, same signature/gates.
- **Ordering**: deploy client first, then push — old client + new RPC shows unlinked incidents as "Invoice removed" until the client update lands (cosmetic only; totals correct).
- **Category**: Jobs / billing

**`20260727225356_hazmat_fee_folds_into_primary.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Hazmat fee folds into the open primary bill (v2.1028) — `create_hazmat_fee_incident` now ADDS the fee to the job's open never-sent primary bill (is_primary_rtb_bundle, draft/ready_to_bill, no Stripe id, never sent) and links the incident to it (return gains `mode: 'folded_into_primary'`); falls back to the legacy separate rider (`mode: 'rider'`) when no such bill exists. Revenue bump unchanged in both modes.
- **Security**: CREATE OR REPLACE, same signature/gates (office roles with master access; SECURITY DEFINER).
- **Ordering**: deploy client first, then push — old client + new RPC is fine (bigger primary amount, incident linked; billing still sends correct totals); new client + old RPC keeps rider behavior, which the client still fully supports.
- **Category**: Jobs / billing

#### July 22, 2026

**`20260722272000_paid_email_person_id_joins.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Person identity Phase C-2 (v2.1011) — `get_paid_job_email_payload` wage joins go person-first (`users → people.account_user_id → people_pay_config.person_id`), old name-join kept as fallback. Body transformed verbatim from 20260722262000.
- **Security**: CREATE OR REPLACE, same signature — service_role-only grants unchanged.
- **Ordering**: either order safe — fallback preserves current behavior for unlinked users. Idempotent.
- **Category**: People / identity migration

**`20260722270000_person_identity_phase_b2.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Person identity Phase B2 (v2.1009) — backfill + insert-triggers on the five remaining person_id carriers; new `people_labor_job_assignees` junction shadowing `people_labor_jobs.assigned_to_name` with sync trigger + backfill.
- **Security**: new table with RLS (visibility via caller-context EXISTS on the parent labor job; office-role write gates); sync fn SECURITY DEFINER; ends with BOTH read-only blocks (CREATE TABLE rule).
- **Ordering**: either order safe — nothing reads the junction until Phase C/D; unresolved names skip. Idempotent.
- **Category**: People / identity migration

**`20260722268000_person_identity_phase_b_backfill.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Person identity Phase B (v2.1008) — creates linked `people` rows for pay-named users (role-mapped kinds, `account_user_id` link, single-master owner), adds `resolve_pay_person_id(name)`, backfills `person_id` where NULL on the five carrier tables, and installs BEFORE INSERT auto-resolve triggers. Name columns remain display + fallback.
- **Security**: resolver is STABLE non-definer; triggers write only NEW.person_id; INSERT into people runs as migration owner. No RLS/policy changes; no CREATE TABLE.
- **Ordering**: either order safe — readers still name-join until Phase C; unresolved rows behave exactly as today. Idempotent (NOT EXISTS insert, NULL-only updates, CREATE OR REPLACE + DROP TRIGGER IF EXISTS).
- **Category**: People / identity migration

**`20260722266000_rtb_dashboard_pct_complete.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Adds `pct_complete integer` to `list_ready_to_bill_assigned_jobs_for_dashboard` (v2.994) so the subcontractor Ready to Bill cards can show "% complete" under "Open <age>". Body otherwise identical to `20260722258000_click_number_dashboard_rpcs.sql`.
- **Shape**: adding a column to `RETURNS TABLE` changes the function signature, so this is `DROP FUNCTION IF EXISTS` + `CREATE` (CREATE OR REPLACE can't change OUT columns) with the three `GRANT ALL` (anon/authenticated/service_role) re-applied. `SECURITY DEFINER`, `STABLE`, unchanged auth model (team-member self join on `auth.uid()`).
- **Ordering**: either order safe — display-only and additive; the client reads `pct_complete` by name and treats a missing value as "no percentage", so old clients ignore it and the new client just skips the line until this is pushed.
- **Category**: Jobs / Dashboard / display-only

**`20260722264000_new_jobs_start_working.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: New jobs start in **Working**, not Waiting (v2.988) — flips `jobs_ledger.status` DEFAULT `'waiting'` → `'working'`. Both creation paths omit `status` and inherit the default (New Job modal client insert in `JobFormModal.tsx`; `create_job_from_estimate`, both the 6-arg and 7-arg/`p_fixtures` overloads — verified against prod that neither sets `status`), so one default covers both. `split_job_ledger_fixtures_to_new_job` sets `status` explicitly (copies the source job's stage) and is deliberately unaffected.
- **Security**: unchanged — no RLS, policy, or grant touched.
- **Ordering**: either order safe — the client only reads `status`, and existing rows keep their current stage (default affects new inserts only). Reversible with `SET DEFAULT 'waiting'`.
- **Category**: Jobs / behavior change

**`20260722262000_paid_email_last_payment.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Paid-email payload v2 (v2.969) — `money.last_payment` (completing payment's exact amount + timestamp) added to `get_paid_job_email_payload`; shown on both email variants per the 2026-07-23 amount-visibility decision.
- **Security**: unchanged — service_role-only EXECUTE; CREATE OR REPLACE, same signature.
- **Ordering**: deploy `paid-job-email` function alongside; old function ignores the new key, old RPC leaves the line blank — either order safe.
- **Category**: Billing / feature

**`20260722260000_paid_job_email.sql`** _(apply via `supabase db push` after the file is on `main`; the companion edge function needs `supabase functions deploy paid-job-email`)_
- **Purpose**: "Customer paid" emails (v2.965) — `paid_job_email_queue` table + `enqueue_paid_job_email()` AFTER UPDATE OF status trigger on `jobs_ledger` (fires on transition to `'paid'`, the single choke point for every writer); SECURITY DEFINER RPC `get_paid_job_email_payload(p_job_id)` returning the full money payload (revenue, payments, team labor via approved clock sessions × `people_pay_config.hourly_wage` name join, sub labor mirroring `laborJobSubCost`, parts = Mercury allocation SUM(ABS(amount)), profit, monthly timeline, job start/last work dates); pg_cron `paid-job-email` every 15 min posting to `/functions/v1/paid-job-email` with Vault `PROJECT_URL` + `CRON_SECRET` (same pattern as `20260430054614`).
- **Security**: queue RLS — SELECT for `public.is_dev()` only, NO client write policies (SECURITY DEFINER trigger + service role write). RPC EXECUTE revoked from anon/authenticated, granted to service_role only (the edge function role-gates callers). CREATE TABLE ends with both read-only-block calls.
- **Ordering**: deploy the edge function alongside — the cron job starts POSTing to `/functions/v1/paid-job-email` on the next quarter-hour after `db push` (a 404 until deploy is harmless; queue rows just wait, attempts only bump on function-level failures).
- **Category**: Jobs / feature

**`20260722258000_click_number_dashboard_rpcs.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: HCP→C# fallback tail (v2.963) — appends a `click_number` column to the END of RETURNS TABLE for `list_assigned_jobs_for_dashboard`, `list_ready_to_bill_assigned_jobs_for_dashboard`, and `list_superintendent_jobs_for_dashboard` so client display sites can apply `effectiveJobLedgerNumber()` explicitly (their `hcp_number` output stays the server-baked COALESCE from `20260619160000`). DROP+CREATE per function (return-type change, 42P13); grants restated.
- **Security**: no policy changes — same SECURITY DEFINER bodies and team-membership/role gates as before; grants restated identically (anon/authenticated/service_role).
- **Ordering**: any order — the client types `click_number` as optional and renders identically until the RPCs return it.
- **Category**: Jobs / fix

**`20260722256000_dispatch_po_other_items.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Dispatch PO "Other" buckets (v2.955) — `dispatch_po_other_items` (kind `for_person`|`supply_house`, `item_id`, UNIQUE pair): company-wide demotion flags for the Dispatch Mode PO pickers.
- **Security**: RLS — **any authenticated user** may SELECT/INSERT/DELETE (deliberate: move-only categorization, no update path, no data loss). CREATE TABLE ends with both read-only-block calls.
- **Ordering**: any order — the client treats a missing table as "no Other buckets".
- **Category**: Dispatch / feature

**`20260722254000_team_member_start_dates.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Team member tenure (v2.951) — SECURITY DEFINER RPC `list_team_member_start_dates()`: per active user, `people.start_date` (account link first, then trimmed-name match) or earliest approved clock-session `work_date`. Feeds "time at company" on Reflect cards.
- **Security**: zero rows without `user_has_prospects_staff_access()` (v2.914 no-raise pattern); EXECUTE revoked from anon. No table changes.
- **Ordering**: any order — the client hides tenure if the RPC is missing.
- **Category**: Prospects / feature

**`20260722252000_team_member_reviews.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Team member reviews (v2.948) — `team_member_reviews` table: monthly per-reviewer ratings of CURRENT team members (Prospects → Team → Review). One row per (subject_user_id, reviewer_user_id, review_month); first-of-month CHECK; same three 0–100 dimensions + per-dimension comments as `team_prospect_reviews`. Plus SECURITY DEFINER RPC `list_team_member_recent_jobs()` (last 5 distinct approved-clock-session jobs per user, joined by user_id; zero rows without prospects access).
- **Security**: RLS — SELECT for `user_has_prospects_staff_access()`; INSERT/UPDATE/DELETE only own rows (`reviewer_user_id = auth.uid()`). CREATE TABLE ends with both read-only-block calls. RPC: EXECUTE revoked from anon, granted to authenticated; access gate inside.
- **Ordering**: apply promptly after merge — the new Review tab's loads reference the table and RPC (old clients unaffected; additive).
- **Category**: Prospects / feature

**`20260722250000_team_prospect_review_dimension_comments.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Per-dimension review comments (v2.946) — three nullable text columns on `team_prospect_reviews` (`comment_ability`, `comment_drive`, `comment_integrity`) so each reviewer can note "why this score" beside each 0–100 rating; `remarks` stays as the overall note.
- **Security**: no policy changes — the table's row-scoped RLS (staff read, reviewer-owned writes) covers the new columns.
- **Ordering**: apply promptly after merge — the new client's review upsert/select includes the columns once deployed (old clients unaffected; additive).
- **Category**: Prospects / feature
- **Note**: version number continues main's hand-rolled ascending sequence (…244000, 248000 → 250000) so it sorts after the latest applied version.

**`20260722248000_company_documents.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Company documents (v2.941) — `company_documents` table (name, link_url, position) for the dev-maintained "current copy" links surfaced in Settings → Your account.
- **Security**: RLS — office roles (dev/master/assistant/controller/estimator) read; devs write. CREATE TABLE ends with both read-only-block calls.
- **Ordering**: client tolerates the table being absent (section shows empty); apply promptly after merge.
- **Category**: Office / feature

**`20260722244000_team_prospect_links.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Team prospect links (v2.937) — `team_prospects.links` jsonb array of `{type, url}` (NOT NULL default `[]`). Edited in Add/Edit candidate; rendered as chips on Screen/Interview cards.
- **Ordering**: apply promptly after merge — the client's candidate saves include the column once deployed.
- **Category**: Recruiting / feature

**`20260722242000_fix_job_activity_array_literal.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **P0 fix** (v2.933). Since `20260719120000`, every Edit-Job save that changed a watched field failed with `malformed array literal` (22P02): `changed || 'customer email'` resolves `||` as array-to-array for an untyped literal, so Postgres tried to parse the label as an array. Every append now uses `array_append`; body otherwise identical (`CREATE OR REPLACE`, idempotent).
- **Ordering**: apply IMMEDIATELY after merge — job field edits are broken until it lands.
- **Category**: Jobs / hotfix

**`20260722240000_team_onboarding.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Hire-stage onboarding (v2.931) — `team_onboarding_items` (dev-defined checklist: label, optional `link_url`, position) and `team_prospect_onboarding_statuses` (per hire × item: `pending`/`requested`/`done`, UNIQUE pair, `updated_by`; no row = pending).
- **Security**: RLS — prospects staff read both; items writable by devs only (`is_dev()`); statuses writable by prospects staff. Both CREATE TABLEs end with the two read-only-block calls.
- **Ordering**: client tolerates the tables being absent (onboarding UI hides); apply promptly after merge.
- **Category**: Recruiting / feature

**`20260722238000_team_prospect_reviews.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Team prospect screening (v2.927) — `team_prospect_reviews` table (one row per candidate+reviewer: three 0-100 CHECKed nullable ratings + remarks; UNIQUE pair) and widens the `team_prospects.status` CHECK to include `'calling'` (the Call list stage).
- **Security**: RLS — prospects staff read all reviews; reviewers insert/update/delete only their own. CREATE TABLE ends with both read-only-block calls per house rules.
- **Ordering**: client tolerates the table being absent (reviews hidden) but "Pull up" needs the widened CHECK — apply promptly after merge.
- **Category**: Recruiting / feature

**`20260722236000_team_prospect_ratings.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Team prospect ratings (v2.926) — three nullable 0-100 integer columns on `team_prospects` (`rating_ability`, `rating_drive`, `rating_integrity`) with CHECK constraints. NULL = unrated (distinct from a deliberate 0). Rated via sliders in the Edit candidate modal; shown as narrow bars on board cards.
- **Security**: additive; existing team_prospects RLS covers the columns.
- **Ordering**: client tolerates missing columns until applied (bars show unrated); apply promptly after merge.
- **Category**: Recruiting / feature

**`20260722236000_team_prospect_ratings.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: Team prospect ratings (v2.926) — three nullable 0-100 integer columns on `team_prospects` (`rating_ability`, `rating_drive`, `rating_integrity`) with CHECK constraints. NULL = unrated (distinct from a deliberate 0). Rated via sliders in the Edit candidate modal; shown as narrow bars on board cards.
- **Security**: additive; existing team_prospects RLS covers the columns.
- **Ordering**: client tolerates missing columns until applied (bars show unrated); apply promptly after merge.
- **Category**: Recruiting / feature

**`20260722234000_company_access_grants.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Company-wide access grants** (v2.921). Fills `master_assistants` / `master_primaries` / `master_superintendents` / `master_shares` with every eligible live pair (owners = live dev + master_technician; grantees by role) and installs `sync_company_access_grants()` + a statement trigger on `users` (INSERT / UPDATE OF role, archived_at) that keeps them full as people are hired, restored, or change roles. The 82 policies / ~50 functions that consult the grant tables become effectively role-based ("office sees everything") without rewriting any of them.
- **Security**: additive only — rows are inserted with `ON CONFLICT DO NOTHING`, never removed; nothing loses access. Field crew (subs/helpers) are not in any grant table and keep schedule-scoped visibility.
- **Ordering**: independent of client deploys (the Sharing & Adoption UI removal lands separately).
- **Category**: Access control / simplification

**`20260722230000_pay_flags_no_raise.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Postgres log-noise fix** (v2.914). `list_people_pay_flags()` raised exceptions for unauthenticated callers and for roles outside dev/master/assistant/controller — ~2,000 ERROR log lines/day, since labor-math paths run for field roles and swallow the error client-side. Disallowed callers now get **zero rows** instead of an exception; the access boundary (which roles see the flags) is unchanged.
- **Security**: identical data exposure; SECURITY DEFINER + guard retained, only the failure mode changes (empty vs raise).
- **Ordering**: independent of client deploys.
- **Category**: Payroll / observability / fix

**`20260722210000_customers_field_schedule_select.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Job Mode Customers visibility for field crew** (v2.913). The Job Mode Customers tab lists customers whose jobs are on the tech's schedule, but `customers` SELECT policies covered only the owning master / dev / master_technician / adopted assistants — subcontractors and helpers saw an empty list. Adds SECURITY DEFINER `user_has_schedule_block_for_customer(uuid)` (bypasses inner RLS on `jobs_ledger`/`job_schedule_blocks` so a block on a non-team job still counts) + a `customers` SELECT policy calling it.
- **Security**: read-only; EXECUTE granted to `authenticated` only; exposes a customer row exactly when one of their jobs has a schedule block assigned to the caller (the tech is being sent to that customer). Both join columns are indexed (`idx_job_schedule_blocks_assignee_work_date`, `idx_jobs_ledger_customer_id`). No CREATE TABLE → read-only-block footer not required.
- **Ordering**: client already ships (v2.901); apply promptly — the tab is empty for field roles until applied.
- **Category**: Job Mode / RLS / fix

**`20260722190000_dispatch_mode_default_assistants.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Dispatch Mode default-on for assistants** (v2.912). `users.dispatch_mode_enabled` becomes nullable with no default: `NULL` = "no explicit choice", which the client resolves to **ON for assistant-like roles and master technicians** and off for everyone else. Existing `false` rows are set to `NULL` (nobody had explicitly opted out in the hours since v2.905) so current and future assistants inherit the default until they toggle.
- **Security**: no policy changes; same self-update path. Idempotent ALTERs; the UPDATE only touches explicit-false rows.
- **Ordering**: apply with/after the v2.912 client (older clients coerce NULL to false harmlessly).
- **Category**: Dispatch Mode / preference

**`20260722120000_users_dispatch_mode.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Dispatch Mode server persistence** (v2.905). Adds `users.dispatch_mode_enabled boolean NOT NULL DEFAULT false` — the mode was per-device localStorage only; the flag now follows the user across browsers/computers (the client keeps localStorage as the instant-boot cache and reconciles to the server on mount).
- **Security**: rides the existing "Users can update own profile" RLS policy (row-scoped self-update); no policy changes. `ADD COLUMN IF NOT EXISTS` — idempotent, additive, no CREATE TABLE → read-only-block footer not required.
- **Ordering**: safe before or after the client deploy — old clients ignore the column; the new client degrades gracefully (fetch/write errors keep the per-device cache) until the column exists.
- **Category**: Dispatch Mode / preference

#### July 21, 2026

**`20260721230000_dispatch_swim_lanes.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Dispatch swim lanes** (v2.872): named, ordered, office-wide person groups ("crews") for Dispatch → People. Two additive tables — `dispatch_swim_lanes` (id, name, sort_order, created_by, created_at) and `dispatch_swim_lane_members` (lane_id → lanes CASCADE, user_id → users CASCADE, sort_order; PK (lane_id, user_id)) — plus a **unique index on `user_id`** enforcing strict one-lane-per-person (assigning moves a person).
- **Security**: RLS enabled on both. SELECT for any authenticated user (universal share); ALL writes gated to the schedule-dispatch edit cohort (`dev, master_technician, assistant, controller, superintendent` — client parity with `CAN_USE_SCHEDULE_DISPATCH_EDIT_ROLES`). Ends with BOTH `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()` (CREATE TABLE rule).
- **Ordering**: purely additive; safe before or after the client deploy (old clients ignore the tables; the lanes UI ships in the follow-up PR).
- **Category**: Dispatch / feature

**`20260721174539_hazmat_notice_public_token.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Hazmat notice public link** (v2.851). Adds `job_hazmat_incidents.public_token uuid NOT NULL DEFAULT gen_random_uuid()` (unique index; existing rows backfilled by the default) + anon-callable read-only SECURITY DEFINER RPC `get_hazmat_notice_by_token(p_token uuid) → jsonb` returning the notice payload (incident fields + job display fields via `jobs_ledger` join). The Stripe invoice footer links customers to `/hazmat-notice?token=…` since Stripe emails cannot carry attachments.
- **Security**: access requires the exact uuid token; the public payload strips testimonial `user_id`s; EXECUTE granted to `anon, authenticated`, revoked from PUBLIC. No table policies change (still office/billing SELECT, RPC-only writes). No CREATE TABLE → read-only-block footer not required.
- **Ordering**: apply BEFORE the v2.851 client deploys ideally (the footer append and Copy-link read `public_token`; until applied those surfaces simply don't render). Client handles missing column gracefully only by TS types — apply promptly.
- **Category**: Jobs / billing / feature

**`20260721160000_assigned_jobs_customer_name.sql`** (v2.842)
- **Purpose**: Appends `customer_name` to the END of `list_assigned_jobs_for_dashboard`'s RETURNS TABLE and selects `jl.customer_name`, for the Dashboard Assigned Jobs rows' customer line. **DROP + CREATE + re-GRANT** (amended pre-apply, v2.845: `CREATE OR REPLACE` cannot change a return type — 42P13 — and DROP discards the baseline's explicit grants, so they're restated). Body otherwise identical to section 11 of `20260619160000_click_number_remaining_rpcs_2.sql`.
- **Security**: No table/RLS changes.
- **Category**: Dashboard / RPC

**`20260720212209_hazmat_fee_incidents.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Hazmat Fee** (v2.804). New table `job_hazmat_incidents` (incident record: description, exposed people, photo links jsonb, technician testimonials jsonb, verbatim ToS §11 snapshot, fee, `invoice_id`) + SECURITY DEFINER RPC `create_hazmat_fee_incident(p_job_id, p_amount, p_incident jsonb)` that validates evidence (≥1 photo link, ≥1 testimonial, non-empty clause snapshot), then atomically mints an independent `ready_to_bill` rider invoice (memo "Hazmat remediation fee — incident MM/DD/YYYY", must match `buildHazmatFeeMemo` in `src/lib/hazmatFee.ts`), bumps `jobs_ledger.revenue` (same invariant rationale as the trip charge), and inserts the incident row. Office gate cloned from `create_turnaway_trip_charge`. Also seeds `app_settings.hazmat_fee_default = 500`.
- **RLS**: SELECT for dev / assistant-like / owning master; NO client write policies (RPC-only writes). Footer runs BOTH read-only-block calls.
- **Ordering**: client v2.804 calls the RPC from the Jobs → Stages ☣ wizard — apply promptly after the client PR merges or the wizard's Generate step errors.
- **Category**: Jobs / billing / feature

**`20260720202447_job_travel_times.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Day-view travel hints, Option B cache** (v2.801). New table `job_travel_times` — routed drive-time cache between two jobs: `(from_job_id, to_job_id)` PK (both FK → `jobs_ledger` ON DELETE CASCADE), `duration_seconds`, `distance_meters`, `source` (default `google_routes`), `computed_at`. Written ONLY by the `travel-time-batch` edge function's service-role client (7-day TTL there); clients read it. The Day view falls back to the client-side straight-line estimate (`src/lib/jobTravelEstimate.ts`) for any pair not present.
- **RLS**: SELECT for all `authenticated` (travel hints render wherever the Day schedule renders); deliberately NO insert/update/delete policies — service-role-only writes. Footer runs BOTH `apply_read_only_write_blocks()` and `apply_read_only_stmt_blocks()`.
- **Ordering**: apply BEFORE deploying the `travel-time-batch` edge function (the function reads/upserts the table). The client is safe in any order — routing is opt-in via Dispatch Settings and falls back to straight-line when the function/table is missing.
- **Category**: Schedule dispatch / feature

#### July 19, 2026

**`20260719190000_license_hours_log_rpc.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **License hours log** (v2.767). New `SECURITY DEFINER` RPC `list_user_license_hours_log(p_user_id uuid, p_start date DEFAULT NULL, p_end date DEFAULT NULL)` — one user's **approved + closed** clock sessions (`approved_at IS NOT NULL`, `rejected_at`/`revoked_at IS NULL`, `clocked_out_at IS NOT NULL`) with per-session hours and job metadata (`jobs_ledger` name/address, effective job number `COALESCE(NULLIF(hcp,''),NULLIF(click,''))`, `service_types.name`), optionally bounded by `work_date`. Backs the People → Licenses "Hours log" modal + board CSV.
- **Why SECURITY DEFINER**: the `clock_sessions` SELECT policy only exposes other users' rows to dev / pay-approved masters / assistants-of-pay-approved-masters / team leads — a direct query would be **silently partial** for the rest of the Licenses-tab audience. The RPC enforces its own gate (`is_dev() OR is_assistant() OR is_pay_approved_master()` — assistant-like includes controller) and **raises** for anyone else, so an empty result always means "no hours", never "no access". Hours only — no wage columns touched.
- **No table change**: `CREATE OR REPLACE FUNCTION` + `GRANT EXECUTE TO authenticated` only, so the read-only-blocks footer does not apply. Idempotent.
- **Ordering**: client v2.767 calls the RPC as soon as the modal opens — push this migration immediately after the client PR merges or the modal shows a load error.
- **Category**: People / licenses / feature

**`20260719120000_job_activity_consolidated_field_edits.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Consolidated Edit-Job activity events** (v2.750). Rewrites the `jobs_ledger_fields_to_activity()` SECURITY DEFINER trigger to emit ONE `field_edited` event per save — `"Job updated — changed A, B, C"` — covering every user-edited `jobs_ledger` field (was only 4 fields, one event each). Expands the trigger's `AFTER UPDATE OF …` column list to: customer_id, customer_name, job_name, hcp_number, click_number, job_address, customer_email, customer_phone, google_drive_link, job_pictures_link, job_plans_link, project_id, bid_id, service_type_id, master_user_id, revenue. Revenue keeps a separate `financial=true` event (dollar amount not exposed to non-financial roles); `payments_made` and `last_bill_date` deliberately excluded. Attribution unchanged (`auth.uid()`).
- **No RLS/table change**: `CREATE OR REPLACE FUNCTION` + `DROP/CREATE TRIGGER` only — no new table, so the read-only-blocks footer does not apply. Idempotent.
- **No client change**: the feed's fetch/render/realtime already handle `field_edited`; this only changes what the trigger writes.
- **Category**: Jobs / activity feed

**`20260718180000_report_email_subscriptions.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Report email subscriptions** (v2.746). Three new tables backing the "email reports to recipients" feature: `report_email_subscriptions` (one recipient — `recipient_user_id` FK `users` OR `recipient_email` text, enforced by a one-recipient CHECK — plus `all_authors`, `auto_send`, `enabled`), `report_email_subscription_authors` (author filter, unique per `(subscription_id, author_user_id)`, keyed on `reports.created_by_user_id`), and `report_email_dispatch_log` (idempotency ledger, unique `(subscription_id, report_id)` so auto + manual never double-send). Adds `SECURITY DEFINER` helper `can_manage_report_email_subscriptions()` (dev / master_technician / assistant / controller — deliberately excludes `primary`).
- **RLS**: config tables managed only by `can_manage_report_email_subscriptions()`; dispatch log is SELECT-only for managers (only the service-role `send-report-email` function inserts). `zzz_archive_on_delete` on the root subscriptions table. Ends with both `apply_read_only_write_blocks()` + `apply_read_only_stmt_blocks()` per the CREATE TABLE rule.
- **Ordering**: additive/greenfield — the client guards its own reads (modal shows a graceful load error until the tables exist), so client and migration can land in either order. Deploy the `send-report-email` edge function separately (`supabase functions deploy send-report-email`).
- **Category**: Reports / feature

**`20260718172650_customer_soft_archive.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Customer soft archive** (v2.736). Adds nullable `customers.archived_at timestamptz` and `customers.archived_by uuid REFERENCES users(id) ON DELETE SET NULL` (both `ADD COLUMN IF NOT EXISTS`, idempotent) + column comments documenting the semantics. Archived customers are hidden from the Customers list by default and excluded from pickers that link new jobs/estimates/bids/projects; existing links keep working and archived customers still render wherever already referenced. Never a delete.
- **No RLS change**: archiving is a same-row UPDATE already covered by the existing customers UPDATE policies (masters own rows, assistants of adopted masters, estimators). No new table, so the read-only-blocks footer does not apply.
- **Ordering**: the v2.736 client adds `archived_at` to several explicit customer select lists — push this migration immediately after the client PR merges or those loads 400.
- **Category**: Customers / feature

#### July 17, 2026

**`20260717210000_deleted_records_archive_people.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Close the last archive-coverage gap** found during the v2.707 delete-copy sweep: `public.people` (the roster table — not `public.users`) is UI-hard-deletable but was uncovered, so deleting a person was unrecoverable. Attaches the existing `zzz_archive_on_delete` trigger to `people` + its 4 `ON DELETE CASCADE` children (`external_team_job_payments`, `external_team_sub_managers`, `people_labels`, `team_feedback_peer_ratings`), chosen from the live catalog. Refreshes `list_deleted_records` to label a deleted person as kind `person`.
- **Impact**: A person delete now captures the person + its cascade children as one bundle and is restorable. No cross-table blocker existed (the already-covered children of `people` — pay_stubs, person_offsets, etc. — reference it via a nullable, non-cascading FK). `people_hours` stays deliberately excluded (derived/machine-churned). No restore-RPC change (topo order from the live catalog). No client change beyond softening the person-delete dialog copy.
- **Category**: Security / data-recovery

#### July 17, 2026

**`20260717250000_team_prospects_access_flag.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Per-user gate for the Team hiring board** (v2.714). `users.team_prospects_access boolean NOT NULL DEFAULT false` + `user_has_team_prospects_access()` (= `user_has_prospects_staff_access()` AND the flag). All eight `team_prospects` / `team_prospect_roles` policies re-created onto the new function — without the flag the board's data is unreadable server-side, regardless of role (devs included).
- **Guard**: `users_guard_privileged_columns()` re-created to also block non-dev changes to `team_prospects_access` (trigger column list extended). The row-scoped "Users can update own profile" policy would otherwise allow self-granting.
- **No seed**: nobody has the flag after applying — grant it in Settings → Active accounts (initially William, Malachi, Robert).
- **Category**: Prospects / access control

#### July 17, 2026

**`20260717230000_team_prospect_roles.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Role columns on the Team hiring board** (v2.712). New `team_prospect_roles` table (`name`, `position`, standard ownership + `updated_at` trigger) and `team_prospects.role_id` FK. Ranking (`rank_order`) is now scoped per role column; `role_id` NULL = virtual "Unsorted" column.
- **Key constraint**: the FK is **`ON DELETE RESTRICT`** — a role cannot be deleted while any candidate (any status, including hired/passed) references it. The UI disables the delete button until the column is empty; the FK makes the rule un-bypassable.
- **Safety rails**: same RLS surface as `team_prospects` (`user_has_prospects_staff_access()`), `zzz_archive_on_delete` archive trigger, and both read-only block re-applies.
- **Category**: Prospects / new feature

#### July 17, 2026

**`20260717190000_team_prospects.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Prospective-hires pipeline** (Prospects page → top-level **Team** tab, v2.709). New `team_prospects` table: candidate identity (`name` required, `phone_number`, `email`, `trade`, `source`, `notes`), pipeline `status` (`active` / `hired` / `passed`, enforced by CHECK — unlike the free-text `prospect_fit_status` on `prospects`), explicit drag ranking (`rank_order`, 1 = top candidate), `last_contact`, standard ownership (`master_user_id`, `created_by`) and timestamps (+ `update_updated_at_column` trigger).
- **RLS**: mirrors the customer-lead prospect tables — SELECT/UPDATE/DELETE for `user_has_prospects_staff_access()`; INSERT additionally requires `created_by = auth.uid()` and a valid owner (self for dev/master, adopted master for assistants, a master_technician for access-granted estimators).
- **Safety rails**: `zzz_archive_on_delete` BEFORE-DELETE trigger (deleted-records archive, root bundle) and both `apply_read_only_write_blocks()` + `apply_read_only_stmt_blocks()` so read-only (training) users cannot write.
- **Category**: Prospects / new feature

#### July 17, 2026

**`20260717180000_drop_dev_reset_estimates.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Remove a "wipe every estimate" button from prod.** `dev_reset_estimates_for_testing()` was `DELETE FROM public.estimates WHERE true` behind a dev-only type-"DELETE" confirm in Settings → Templates & testing. There is no staging env — this "reset for testing" ran against real data, so a dev could erase the whole estimate book in one click believing it was a test. Since v2.702 estimates are archived (so it became recoverable and now trips the bulk-deletion alert), but a standing delete-everything control has no legitimate prod use. `DROP FUNCTION`; the UI (the "Delete all estimates" section) is removed in the same PR.
- **Category**: Security / cleanup

#### July 17, 2026

**`20260717150000_claim_dev_break_glass.sql`** _(apply via `supabase db push` after the file is on `main`, and BEFORE `supabase functions deploy claim-dev`)_
- **Purpose**: **Close the claim-dev escalation path.** `claim-dev` was a form labelled only "Enter code" (Settings → Advanced, visible to every role except subcontractor/helpers) that promoted you to dev instantly, with no audit, no notification and no lockout — gated solely by a static shared secret. It promoted via a service-role client, so `auth.uid()` was NULL inside `users_guard_privileged_columns` (`20260716090000`) and that guard early-returned: the rule "only a dev can change a role; nobody self-promotes" had a deployed, UI-exposed bypass.
- **Now**: adds `claim_dev_attempts` (append-only audit, dev-only SELECT, no client write policy) and `claim_dev_attempt(p_user_id, p_code_ok)` — `SECURITY DEFINER`, **`REVOKE`d from `authenticated` and granted only to `service_role`** so the edge function is its sole caller (not a new door). It grants dev **only when no usable dev exists** (`role='dev' AND archived_at IS NULL AND read_only=false`), refuses `read_only`/archived callers even in a genuine lockout, takes `pg_advisory_xact_lock` so the check is race-free, and logs **every** branch (`granted` / `refused_bad_code` / `refused_dev_exists` / `refused_read_only` / `refused_unknown_user`).
- **The two real lockouts still work**: the only dev is archived, or the only dev is read-only. Bootstrap (no dev at all) still works.
- **No oracle**: the edge function returns the same opaque `{success:false}` for every refusal — a correct-code-but-refused response would confirm the secret is valid. The truth lives in `claim_dev_attempts`.
- **Related**: the `delete-user` edge function was **undeployed** the same day — ACTIVE v38, absent from this repo and from `config.toml`, called by no UI, superseded by `archive-user`, and its `users` hard-delete cascaded 100 FKs (jobs, customers, estimates, prospects, people, clock sessions, reports) into archived-but-**unrestorable** loss (`jobs_ledger.master_user_id` is NOT NULL, so restore blocks). Source preserved at `supabase/archive/functions-removed/delete-user/`.
- **Category**: Security / privilege escalation

#### July 17, 2026

**`20260717120000_bulk_deletion_alerts.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Bulk-deletion alerting.** Everything in v2.695–v2.704 (no self-escalation, 83 tables archived, one-click restore, airtight read-only) assumed *somebody notices* — nothing told you. Adds dev-only `list_bulk_deletion_alerts()`, a read-side aggregate over `deleted_records_archive` (no new capture needed: actor/time/bundle are already recorded). Returns one row per `(actor, time bucket)` exceeding the thresholds.
- **The unit is bundles, not rows**: deleting ONE job archives many rows (measured: minimal job = 5 rows/1 bundle; a real one 15–20+; a real prod bid count-clear was 19 rows/1 bundle). A row threshold would fire on a single legitimate delete. `count(distinct group_key)` = "how many *things*". Rows remain a **second** trigger for one enormous bundle (a customer cascading into 50 projects = 1 bundle, hundreds of rows). Thresholds OR'd.
- **Settings** are read server-side from `app_settings` (`bulk_delete_alert_*_v1`) with `COALESCE` defaults (5 bundles / 200 rows / 60 min / 168 h), which is why this needs a migration rather than being client-only — same reason as `20260618130000_hide_dev_tally_transactions.sql`. A NULL/garbage value falls back rather than silencing the alarm or firing on every delete.
- **Scope**: dev-only via the `WHERE public.is_dev()` idiom (non-devs get zero rows); excludes the caller's **own** deletions (you know what you did — other devs still see your bursts, so a spree is never invisible to everyone).
- **Known limitation (documented in the header)**: fixed time buckets, not a sliding window — a burst straddling a boundary splits and each half may fall under threshold. Accepted: sliding windows cost far more for a heuristic alarm, and a continuing spree trips the next bucket.
- **Category**: Security / monitoring

#### July 17, 2026

**`20260717000000_read_only_all_roles_and_rpc_block.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Make read-only (training) mode airtight so it can be offered for every role.** The toggle promised "every change is blocked" but only enforced RESTRICTIVE RLS — and a table's owner bypasses RLS, so all ~79 mutating `SECURITY DEFINER` RPCs granted to `authenticated` skipped it, none checking `is_read_only()`. **Live, not theoretical:** verified pre-migration on a local stack that a `read_only` master_technician successfully called `delete_ready_to_bill_invoice` (invoice deleted) and `migrate_job_ledger_costs_and_delete` (job deleted) — while the app showed them the amber "changes won't save" banner. Seven such RPCs admit `assistant`, the exact role the toggle already supported.
- **Fix**: table ownership bypasses RLS but **not triggers** — triggers fire inside `SECURITY DEFINER` functions. Adds `block_if_read_only()` + `apply_read_only_stmt_blocks()`, attaching a `read_only_block_stmt` **statement-level** `BEFORE INSERT/UPDATE/DELETE` trigger to every RLS-enabled public table. Closes all ~79 at once **without touching a single function body** — the alternative was rewriting ~268 KB of payroll/billing plpgsql to fix a permissions gap. Same idiom as `apply_read_only_write_blocks()` and the archive sweeps.
- **Safe by construction**: `is_read_only()` is false when `auth.uid()` is NULL, so cron/service-role/anon writes pass untouched (the carve-out the original migration documented). Statement-level ⇒ one indexed lookup per write **statement**, not per row. Also fixes a UX bug: RLS blocked UPDATE/DELETE by silently filtering to zero rows; the trigger raises, so users see why.
- **Passive browsing preserved** — excluded tables: `user_app_activity_daily` / `user_app_activity_page_daily` (the `bump_user_app_activity` heartbeat the original migration carved out), `estimate_customer_events` (anon link-view telemetry), `deleted_records_archive` (written only by its own definer trigger).
- **Self-flag guard**: extends `users_guard_privileged_columns` (v2.695) — you cannot read-only your **own** account. A read-only user's own-row UPDATE is filtered by the restrictive policy and no edge function touches the column, so self-flagging the last dev was a permanent lockout recoverable only by direct SQL.
- **Category**: Security / access control

#### July 16, 2026

**`20260716235000_fix_pay_stub_deductions_cascade_delete.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Fix a pre-existing bug that made any pay stub with deductions undeletable.** `pay_stub_deductions_enforce_gross_tr` is `BEFORE INSERT OR DELETE OR UPDATE` on `pay_stub_deductions`; during the parent's `ON DELETE CASCADE` the `pay_stubs` row is already gone, so the function's parent lookup found nothing and `RAISE`d `pay stub not found for pay_stub_id …`, aborting the whole delete. Same bug shape as `20260619120000_guard_activity_events_on_job_delete`. User-reachable: `People.tsx deletePayStub()` deletes `pay_stubs` directly and relies on the cascade.
- **Fix**: `CREATE OR REPLACE` the function body only (no trigger DDL — the trigger already points at this name and already wires DELETE). When the parent stub is gone, `RETURN OLD` on DELETE instead of raising; keep the `RAISE` for INSERT/UPDATE. Mirrors this table family's own precedent — `validate_pay_stub_payments_vs_net()` does the identical lookup and already returns quietly, which is why the two AFTER-DELETE validators were already cascade-safe. The `v_new_total > v_gross + 0.01` cap is **unchanged**.
- **Not caused by the archive work**: reproduces with the archive trigger dropped; latent since the baseline, found while testing tier-2 coverage. `pay_stub_payments_enforce_total_fn()` has the same shape but its trigger omits DELETE, so it is unreachable — deliberately left alone.
- **Impact**: no client change. Adds `SET search_path = public` (repo hardening convention, zero behaviour change); `SECURITY DEFINER` deliberately **not** added, as that would flip the lookup from invoker to owner and change RLS semantics.
- **Category**: Bug fix / payroll

**`20260716230000_deleted_records_archive_tier2.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Tier-2 archive coverage — 42 → 83 tables.** Phase 1/1.5 covered only the jobs and bids trees; everything else was hard-deleted with no snapshot. Adds customers (→ projects → workflows → steps), estimates, payroll (`pay_stubs` + days/deductions/additional lines/payments, `people_pay_config`, `person_offsets`), time (`clock_sessions`, `hours_reviewed`, `hours_days_correct`), AP (`supply_houses`, `supply_house_invoices`, links), sub labor, purchase orders, the material catalog (`material_parts`, `material_templates` + items/prices), licences and writeups. Tables were selected **from the live catalog** (transitive `ON DELETE CASCADE` closure), not hand-listed — hand-listing from `baseline.sql` is what made Phase 1 miss four bid tables.
- **Also fixes three silent holes**, all found by querying for `covered --NOT NULL FK--> uncovered ON DELETE CASCADE` (the generalised `price_book_versions` blocker from `20260716150000`): deleting a **supply house** or **supply-house invoice** orphaned archived `supply_house_invoice_job_allocations`; deleting a **material template/part** orphaned archived `bids_takeoff_template_mappings`; and **`projects`** being uncovered made project-anchored `reports` archived-but-**unrestorable** (restore nulls the dangling `project_id`, leaving all three anchors NULL and violating `reports_one_anchor`). Note `customers` cascades into `projects` — a customer delete is much wider than it looks, and is now captured as one bundle.
- **Deliberately excluded**: `people_hours` (6 server-side DELETEs, 0 client deletes — *derived* data recomputed from clock sessions; archiving it would churn the archive to protect rows that can just be recomputed). `mercury_transactions`, `service_types`, `users` remain uncovered but each has **zero** client deletes, so no UI path reaches the blocker; `users` additionally FKs to `auth.users`, outside the public-schema sweep.
- **Impact**: `restore_deleted_records` needed **no change** — its insert order is topologically sorted from the live `pg_constraint` catalog, so it picked all of these up automatically. `list_deleted_records` refreshed to label the new kinds (customer/project/estimate/pay stub/supply house invoice/…) via a generic name lookup. No client change.
- **Category**: Security / data-recovery

**`20260716210000_deleted_records_restore_fk_cycles.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Fixes a hang in `restore_deleted_records` (v2.698) — restoring a BID was impossible.** The bids tree has an FK cycle the jobs tree does not: `bids.selected_bid_version_id → bid_versions` (nullable) and `bid_versions.bid_id → bids` (NOT NULL). The topological `depth` CTE recursed with `UNION ALL` guarded only by `d < 50`, so the cycle exploded combinatorially and the function — **including a dry run** — spun until the connection was killed. With the v2.699 UI live, a dev previewing a deleted bid would hang. Even without the hang, no parent→child order can satisfy a cycle.
- **Fix**: identify nullable FK columns that are genuine **cycle back-edges** (child→parent where parent can reach child again, via a reachability closure) and defer only those — insert the row with that column NULL, then re-apply the archived value with a post-insert UPDATE once its target exists. All other edges, nullable or not, still constrain insert order. A path guard backstops any residual cycle.
- **Why the defer is narrow**: deferring *all* nullable FKs would break two ways — `reports.job_ledger_id`/`project_id`/`bid_id` are each nullable but `reports_one_anchor` CHECKs exactly one is non-null (nulling the anchor violates it), and dropping nullable edges from the ordering would stop `reports` following `jobs_ledger`. Neither is in a cycle, so neither is deferred.
- **Gotcha for future edits**: CTE aliases inside this function must not be `r`/`fk`/`t` — those are plpgsql record variables, and plpgsql resolves `r.src` to the variable, failing with `record "r" is not assigned yet` (55000).
- **Category**: Security / data-recovery

**`20260716180000_deleted_records_restore.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Deleted-records archive Phase 2 — restore RPCs (dev-only).** Adds `restored_at`/`restored_by` to `deleted_records_archive`, plus `list_deleted_records(p_limit)` (one row per restorable bundle: kind/label/row_count/tables/who/when; non-devs get zero rows) and `restore_deleted_records(p_group_key, p_dry_run)` → jsonb `{ok, dry_run, inserted, warnings, blockers}`. Mirrors `merge_user_accounts`: inlined dev gate returning `{ok:false, code:'forbidden'}`, top-level `WHEN OTHERS` envelope, and a **real** dry-run that executes then rolls back via a `P0R01` sentinel (counts live in plpgsql vars, so the preview is genuine, not simulated). `P0M01` is merge's sentinel and is deliberately not reused.
- **Impact**: **All-or-nothing.** A dangling reference through a **nullable** column is nulled with a warning (job comes back minus its deleted customer); through a **NOT NULL** column it is a blocker and nothing is committed. Inserts run parent→child in an order **topologically sorted from the live `pg_constraint` catalog** (no FK here is `DEFERRABLE`, so ordering is mandatory; a hardcoded list is what made Phase 1 miss four tables). One synthetic edge is injected because the FK graph can't see trigger-induced ordering: `jobs_ledger_team_members` must precede `job_schedule_blocks`, whose AFTER-INSERT trigger would otherwise pre-create the team-member row our archived row then collides with. `job_schedule_blocks.created_by` (stamped with the restorer by its BEFORE-INSERT trigger) is corrected post-insert. Bundles are collected with a recursive CTE, since grandchildren group under an intermediate parent. No client change — the UI is Phase 2b.
- **Gotcha for future edits**: the topo CTE pins `COLLATE "default"` on `pg_class.relname::text` — `name`'s text collation is `"C"` and mixing it with `unnest(text[])` in a recursive CTE fails with `42P21`.
- **Category**: Security / data-recovery

**`20260716150000_deleted_records_archive_coverage_bids.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Coverage fix for the Phase 1 archive.** Four `ON DELETE CASCADE` children of `bids` were added *after* the baseline and so were missed by `20260716120000`'s table list — `bid_versions` + `bid_payment_schedule_rows` + `price_book_versions` (all `bid_id → bids`) and `price_book_entries` (`version_id → price_book_versions`). Deleting a bid destroyed them **unarchived**. Attaches the existing `zzz_archive_on_delete` / `archive_deleted_record()` trigger to all four (same idempotent DO-block pattern).
- **Impact**: Also unblocks Phase 2 **bid restore**: `bid_count_row_custom_prices.price_book_version_id`, `bid_count_row_submission_hides.price_book_version_id` and `bid_pricing_assignments.price_book_version_id` are **NOT NULL** FKs to `price_book_versions` — with that parent cascading away unarchived, their archived children could never be re-inserted. Archive coverage 38 → **42** tables. `price_book_versions.bid_id` is nullable, so template price books archive as their own bundle while bid-scoped copies group under their bid. No client change.
- **Category**: Security / data-recovery

**`20260716120000_deleted_records_archive.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Trash safety-net — Phase 1 (capture).** High-value rows are hard-deleted and irrecoverable (a `jobs_ledger` delete cascades across ~17 child tables; `bids` across its own tree; PITR is off and is a whole-DB rollback anyway). Adds `public.deleted_records_archive` and a generic `BEFORE DELETE` trigger `archive_deleted_record()` (`SECURITY DEFINER`) that snapshots `to_jsonb(OLD)` of every deleted row of the covered tables, grouped under its top-level job/bid bundle. BEFORE-DELETE + reading only the deleting row avoids the AFTER-DELETE cascade trap (`20260619120000`); fires for all delete paths (direct `.delete()`, delete RPCs, cascade). Covers `jobs_ledger` + its cascade closure, `jobs_ledger_invoices`, `reports`, `bids` + its cascade closure (~38 tables). 90-day auto-purge via `pg_cron`.
- **Impact**: None for callers — capture is transparent and guarded so it can **never block a delete** (text keys, no casts, INSERT wrapped with `RAISE WARNING` on failure). Table is RLS-enabled, **dev-only SELECT**, no client write policy (only the `SECURITY DEFINER` trigger writes). Not in the realtime publication. No client change. **Phase 2 (separate PR)** adds dev-only `list_deleted_records`/`restore_deleted_records` RPCs + a "Recently deleted" Settings UI.
- **Category**: Security / data-recovery

**`20260716090000_guard_users_privileged_columns.sql`** _(apply via `supabase db push` after the file is on `main`)_
- **Purpose**: **Close a self-privilege-escalation hole.** The `"Users can update own profile"` RLS policy checks only row ownership (`auth.uid() = id`), not which columns change, and `authenticated` holds column UPDATE on `public.users` — so any authenticated user could PATCH their own row to `role='dev'` (full admin, incl. the cascading `jobs_ledger` hard-delete) or clear their own `read_only` training flag. Adds a `BEFORE UPDATE OF role, read_only, archived_at` trigger (`users_guard_privileged_columns()`, `SECURITY DEFINER`): only a `dev` may change `role`/`read_only`; `archived_at` is edge-flow-only.
- **Impact**: None for legitimate flows — dev `updateRole`/`updateReadOnly` (authenticated dev) still pass, and service-role edge functions (`archive-user`/`restore-user`/`claim-dev`/`merge-users`) pass because their calls carry no JWT (`auth.uid()` NULL → deny branches skipped, same as `prevent_bid_number_update_by_estimator_primary`). Blocks self-escalation for **every** non-dev role. No client change.
- **Category**: Security / RLS hardening

#### July 15, 2026

**`20260715120000_drop_show_in_cost_matrix.sql`** _(applied via `supabase db push` after the v2.675 client deploy)_
- **Purpose**: **Cost-matrix retirement phase 5.** Drops `people_pay_config.show_in_cost_matrix` after proving it dead: identical to `show_in_hours` for all rows, dual-written since v2.673, unreferenced by the v2.675 client. Recreates `list_people_pay_flags()` without the column (DROP + CREATE, `RETURNS TABLE` shape change; body otherwise per `20260714213000`) before the column drop so no broken window exists.
- **Impact**: None functionally — the "Include in Hours & crew costing" knob is now backed solely by `show_in_hours`. Stale clients that still `.select()` the column 400 on pay-config loads until the `autoUpdate` service worker refreshes them (minutes-scale).
- **Category**: Cleanup / Schema


**`20260715090000_retire_cost_matrix_shares_and_tags.sql`** _(pending — apply via `supabase db push` AFTER the v2.674 client deploys)_
- **Purpose**: **Cost-matrix retirement (phase 4, DB half).** Strips the `is_cost_matrix_shared_with_current_user()` term from every RLS policy that carried it: recreates `people_hours` / `people_crew_jobs` / `people_crew_bids` "select access" and `common_jobs` read (renamed "Pay access can read common jobs") with bodies identical to their current post-sweep definitions (`has_payroll_access() OR is_assistant()` [+ team-lead where present]) minus the share term; drops the standalone shared-user SELECT policies on `people_pay_config` / `people_teams` / `people_team_members`; drops tables `cost_matrix_teams_shares`, `people_cost_matrix_tags`, `cost_matrix_tag_colors` (their policies + the v2.660 grantee trigger die with them); drops `is_cost_matrix_shared_with_current_user()` and `cost_matrix_share_grantee_role_check()`.
- **Impact**: Access only narrows, and only for share holders — the sole existing share belonged to a pay-approved master whose access comes from pay approval. "View costs without pay admin" is the **controller** role's job now. ~20 tag rows discarded (confirmed unused). `people_pay_config.show_in_cost_matrix` stayed through v2.674 and was dropped by `20260715120000` (phase 5).
- **Category**: RLS / Cleanup / Feature retirement

#### July 14, 2026

**`20260714230000_controller_payroll_capability_sweep.sql`** _(applied via `supabase db push`)_
- **Purpose**: **Controller payroll-capability sweep (Phase 3 fix-up).** Controller verification caught a gap: policies written before `has_payroll_access()` existed still gated on `is_pay_approved_master()` directly (people_pay_config manage, cost-matrix/teams family, people_hours_display_order, clock-session pay branches), so a controller could read pay stubs but not wages. Generic rewriters swap `is_pay_approved_master` → `has_payroll_access` in every policy (public + storage) and every function body except `is_pay_approved_master`/`has_payroll_access` themselves (recursion guard); in-migration assertion requires zero leftover policy references.
- **Impact**: Identical behavior for devs/pay-approved masters (`has_payroll_access()` = `is_pay_approved_master() OR is_controller()`); controller gains the full payroll principal. Verified by rolled-back role-simulation: controller reads 21 wage rows + 218 pay stubs, keeps clock powers, `is_dev()` false. **`RECENT_FEATURES.md` v2.663**.
- **Category**: Roles / RLS / RPC / Security


**`20260714210000_add_user_role_controller.sql`** + **`20260714213000_controller_capabilities.sql`** _(applied via `supabase db push` after the client PR merged)_
- **Purpose**: **`controller` role (Phase 3).** "Acts like an assistant, sees like a dev on money": every assistant capability plus payroll access — but not dev admin. Enum value in its own migration (can't add + use in one transaction). Capabilities migration: **`is_controller()`**; **`is_assistant()` redefined as assistant-LIKE** (`role IN ('assistant','controller')`) so every assistant grant from Phases 1–2 extends to controller with one function edit (COMMENT documents the semantics); **`has_payroll_access()`** gains `is_controller()`; users-visibility policy's assistant branch becomes `role = ANY('{assistant,controller}')`; literal role lists gain `'controller'` (`list_people_pay_flags`, `get_man_hours_by_job`, cost-matrix grantee trigger, `handle_new_user` invite list).
- **Impact**: Client companion in the same PR (UserRole type, `isAssistantLike()` helper + sweep of viewer-gate role literals, `usePeopleAccess` controller branch with `canAccessPay`, wage-gate updates, `ROLES` picker). Edge functions `create-user` / `invite-user` `validRoles` gain `'controller'` — **redeploy both** (CI does not deploy edge functions). Type regen after apply. **`RECENT_FEATURES.md` v2.662**.
- **Category**: Roles / RLS / RPC / Security


**`20260714200000_dissolve_assistant_pay_linkage.sql`** _(applied via `supabase db push` after the client PR merged)_
- **Purpose**: **Dissolve assistant pay-linkage (Phase 2).** After the v2.660 lockdown, `is_assistant_of_pay_approved_master()` granted no pay visibility but still gated ~25 operational tables (clock_sessions, people_crew_jobs/bids, people_hours, attendance_incidents, writeups(+templates), common_jobs, vehicles(+possessions/odometer/replacement), housing_units/possessions, person_licenses(+cost lines), contract templates/documents/assignments, storage.objects contract signatures) and 14 clock/HR functions (approve/revoke/restore_clock_sessions, can_edit_clock_sessions_for_user, NCNS, salary-schedule staff fns, time-off, recompute, contract book, license-expiry notify, pay_access_clock_week_fence_bypass). Generic rewriters (pg_policies + pg_get_functiondef, bare-name replace incl. deparsed SELECT-wrapper aliases; public + storage schemas) swap it for `is_assistant()` everywhere — every assistant gets the same clock-management toolset; the week-fence bypass becomes `is_pay_approved_master() OR is_assistant()` so assistants keep historical clock-card corrections. In-migration assertion requires zero leftover references, then the function is dropped; `master_assistants` reverts to pure team structure.
- **Impact**: No client changes (client never referenced the concept). Dry-run validated in a rolled-back transaction incl. Grace-simulation: `can_edit_clock_sessions_for_user` false→true, licenses/writeups visible, pay config + pay stubs still 0 rows. **`RECENT_FEATURES.md` v2.661**.
- **Category**: Payroll / RLS / RPC / Security


**`20260714120000_assistant_pay_lockdown.sql`** _(applied via `supabase db push` after the client PR merged)_
- **Purpose**: **Assistant pay lockdown (Phase 1 of the pay-visibility overhaul).** Assistants must never be able to read what an individual makes, pay-linked or not. (1) New **`has_payroll_access()`** capability fn (dev + pay-approved masters; the planned `controller` role joins here). (2) `people_pay_config` loses the blanket assistant SELECT policy (own-row / cost-matrix-share / pay-master policies remain). (3) `pay_stubs` / `pay_stub_days` / `pay_stub_payments` / `pay_stub_deductions` / `pay_stub_additional_lines` policies rewritten onto `has_payroll_access()` — previously `is_assistant_of_pay_approved_master()` gave a pay-linked assistant full read/write via the API even though the Payroll tab was hidden; `person_offsets` (readable by ALL assistants before) also moves to `has_payroll_access()`. (4) `hours_reviewed` / `hours_days_correct` writes → pay masters + all assistants (clock management, not pay). (5) New **`list_people_pay_flags()`** SECURITY DEFINER RPC (staff-gated; non-wage columns only) keeps Hours/Quickfill/Crew rosters + salaried-hours logic working. (6) New **`get_dashboard_payroll_totals()`** SECURITY DEFINER RPC — org-level due + upcoming aggregates for the Dashboard AP card (assistants keep totals, never per-person rows); SQL mirrors `stubNetPay`/`buildApBucket`/`buildUpcomingPayrollSummary` (parity-verified against the live client: due exact to the cent, upcoming within open-session drift). (7) **`get_man_hours_by_job()`** recreated SECURITY DEFINER (hours only) so salaried credit survives. (8) `cost_matrix_teams_shares` BEFORE INSERT/UPDATE trigger: grantees must be dev/master.
- **Impact**: Client companion in the same PR: `usePayConfig` / Quickfill Hours / Unassigned-field-time / CrewJobsBlock / HoursUnassignedModal / `salaryPayConfigGate` / `teamLabor` read flags via the RPC (wage columns dropped from their selects); `useDashboardFinancials` assistant path uses the totals RPC; Job Summary Team-Labor/profit cells and the Projects day-modal Team-labor row are dev/master-only. Types hand-added to `database.ts` (regen after apply). **`RECENT_FEATURES.md` v2.660**.
- **Category**: Payroll / RLS / RPC / Security

#### July 13, 2026

**`20260713230000_list_user_display_names.sql`**
- **Purpose**: **`list_user_display_names(p_user_ids uuid[])`** — narrow SECURITY DEFINER lookup returning display name + `archived_at` only (no email/role/pay) for explicit ids, any authenticated caller. Dispatch showed "Unknown" for many people under non-dev roles: the `users` SELECT policy hides archived rows from everyone but devs and hides master_technician/dev rows from (e.g.) assistants, so name lookups for schedule-block assignees and job team members came back empty.
- **Impact**: Schedule dispatch name resolution (assignees + job team members). `GRANT EXECUTE TO authenticated`.
- **Category**: Users / RPC / Dispatch

**`20260713210000_tally_badge_respects_sorting_floor.sql`**
- **Purpose**: **`count_unlinked_mercury_transactions_for_tally()`** now applies the global sorting start date (`app_settings.job_tally_min_posted_ymd`, America/Chicago day semantics — clause copied from the stale-count sibling). The Dashboard Tally badge counted the caller's entire unlinked history (99+) while the Tally page hides rows posted before the floor. Body is the `20260709160000` version verbatim plus the floor clause.
- **Impact**: Dashboard Tally badge count matches the Tally page's "Show unlinked" view.
- **Category**: Tally / Banking / RPC

**`20260713190000_jobs_ledger_completeness.sql`**
- **Purpose**: Job completeness (0–100%) marked from the Job Detail modal, with attribution: `jobs_ledger.completeness_pct` (CHECK 0–100), `completeness_marked_by` (FK `users`), `completeness_marked_at`; AFTER UPDATE trigger `jobs_ledger_completeness_to_activity_upd` (SECURITY DEFINER, fires on `completeness_pct` change) logs every change to `job_activity_events` (`completeness_marked`, from → to in `detail`) so the activity panel shows who marked it and when.
- **Category**: Jobs / Schema / Triggers

**`20260713170000_drop_dead_salary_artifacts.sql`**
- **Purpose**: Salaried-area cleanup (audited 2026-07-04): drops `salary_force_close_open_sessions_after_shift()` (superseded — its fragment-close behavior moved inline into `salary_sync_one_user_clock_sessions` in `20260515092032`; zero callers in DB or client) and `clock_sessions.salary_split_derived` (written only by pre-consolidation split logic; never read). Both statements `IF EXISTS` — ensure-gone cleanup, idempotent (the function was already absent from prod; same-name recovered file `20260703194625` is a separate ledger artifact, see July 2–4 above).
- **Category**: Salary / Cleanup

**`20260713153000_bids_bid_due_time.sql`** — `bids.bid_due_time time`: optional time-of-day a bid is due, alongside `bid_due_date`. Wall-clock time exactly as entered; no timezone math (matches `bid_due_date` semantics).

**`20260713120000_time_off_paid_kind_people_employment_dates.sql`**
- **Purpose**: Employment-tab groundwork (schema only; UI + payroll wiring in follow-up PRs). (1) `user_time_off.kind` CHECK widened from `('unpaid')` to `('unpaid','paid')` — salary sync deliberately treats both alike (any time-off row clears the day's non-final `salary_schedule` sessions); the distinction is payroll math: only **unpaid** weekdays subtract from the salaried flat 8h credit (paid is salaried-only by product decision — hourly pay already follows logged hours). (2) `people.start_date` / `people.end_date` (nullable, inclusive dates) + `people_employment_dates_order` CHECK — salaried payroll credit clamps to the employment window (NULL start = no clamping; NULL end = currently employed).
- **Category**: People / Payroll / Schema

**`20260713090000_read_only_training_mode.sql`**
- **Purpose**: Read-only "training mode": `users.read_only` flag + `is_read_only()` helper + **`apply_read_only_write_blocks()`** — adds three RESTRICTIVE policies (`read_only_users_cannot_insert/update/delete`) to every RLS-enabled public table. A flagged user keeps their role's full read visibility (SELECT policies untouched) but every direct client write is denied at the database, regardless of UI gaps. Kept as a callable helper: rerun (or call from a migration) after CREATE TABLE — now a standing repo migration rule (see `CLAUDE.md`). Deliberately out of scope at this stage: service-role writes, postgres-owned SECURITY DEFINER RPCs, anon public accept flows, `storage.objects` — the RPC gap was later closed by `20260717000000_read_only_all_roles_and_rpc_block.sql` (v2.704 statement blocks).
- **Impact**: Toggled from Active Accounts (Manage accounts); the column is role-agnostic so any role can be flagged without another migration.
- **Category**: Security / RLS / Training mode

#### July 12, 2026

**`20260712190000_merge_user_accounts.sql`** + **`20260712191500_merge_user_accounts_fix_text_append.sql`**
- **Purpose**: **`merge_user_accounts(p_survivor, p_absorbed, p_dry_run)`** — dev-only SECURITY DEFINER merge of one user account into another: explicit handling for membership/unique tables (move-if-absent), additive activity aggregates, org pair tables (self-pair cleanup), label slug collisions, roster link, `estimates.accept_notify_user_ids` uuid[]; then a dynamic `pg_constraint` sweep of every remaining FK to `public/auth.users` and a coverage assert (zero leftover references or abort). `p_dry_run` executes fully and rolls back via sentinel, returning per-table counts (dialog preview). The `191500` follow-up fixes `text[] || 'literal'` array-literal parsing with `::text` casts.
- **Impact**: Active Accounts → **Merge users** (via Edge `merge-users`, which also bans the absorbed login). Rules: same role; absorbed archived or never signed in; live account survives.
- **Category**: Users / Admin / SECURITY DEFINER

#### July 11, 2026

**`20260711120000_list_latest_report_completion_pct.sql`**
- **Purpose**: SECURITY INVOKER RPC `list_latest_report_completion_pct(p_job_ids)` — latest valid field-report completion % (0–100) per job, parsed server-side (`reports.field_values` also carries signature data-URLs; never bulk-fetch client-side). New key wins over legacy "Who was on the job?"; latest percent-bearing report wins.
- **Impact**: Jobs → Job Summary **%** column and Quickfill **Complete, no Total Bill**.
- **Category**: Jobs / Reports / RPC

#### July 9, 2026

**`20260709120000_turnaway_report_template.sql`** — Turnaway report template + dispatch plumbing for the tech-side "client not home / site not ready" flow (Job Mode).
**`20260709130000_turnaway_trip_charge.sql`** — `create_turnaway_trip_charge(p_job_id, p_amount, p_reason, p_dispatch_request_id)`: inserts a **non-primary ready_to_bill** `jobs_ledger_invoices` row and bumps `jobs_ledger.revenue` by the same amount (keeps the primary-RTB invariant); per-reason defaults in `app_settings` (`trip_charge_client_not_home`, `trip_charge_site_not_ready`); idempotent per closed dispatch request.
**`20260709150000_help_feedback.sql`** — `help_feedback` table (+ RLS) for /help guide feedback; dev inbox + push via Edge `notify-help-feedback`.
**`20260709160000_payroll_counts_as_linked.sql`** — tally payroll-marked Mercury transactions count as linked in all unlinked counters.

#### July 2–4, 2026

**`20260702160000_modernize_handle_new_user.sql`** — `handle_new_user` (auth.users INSERT trigger) creates the `public.users` row; role from `raw_user_meta_data.invited_role` when modern, else `helpers`; idempotent vs edge-function upserts.
**`20260703160000_sync_last_sign_in_from_auth.sql`** — `on_auth_user_signed_in` trigger copies `auth.users.last_sign_in_at` → `public.users.last_sign_in_at` (one-time backfill; powers Last login + merge/never-signed-in checks).
**`20260703194625_drop_dead_salary_artifacts.sql`** — recovered file to match the prod ledger (PR #193).
**`20260704120000_fix_users_update_policy_recursion.sql`** — users UPDATE policy recursion fix.
**`20260704150000_job_collections_flag.sql`** + **`20260704160000_collections_flag_row_lock.sql`** — `jobs_ledger.collections_at/by/note` sticky flag (not a status; `status='billed' AND collections_at IS NOT NULL`), written only via `set_job_collections_flag()`; row-lock hardening.
**`20260704170000_customer_review_job_hours.sql`** — `list_customer_review_job_hours` RPC for the Bid Board Customer review modal (per-customer estimating/job hours).

### June 2026 (post-baseline)

**`20260605001052_drop_mercury_transactions_realtime.sql`** — drop Realtime CDC on `mercury_transactions` (2026-06-05 connection-pool incident mitigation).
**`20260608070012_add_count_tooling_plans_link_to_bids.sql`** — `bids.count_tooling_plans_link` (CountTooling source view-link captured by Counts import).
**`20260608120000_allow_helpers_working_to_ready_to_bill.sql`** — status-transition allowance tweak for helpers.
**`20260609120000_add_dual_rate_pay.sql`** — dual-rate pay support in pay config.
**`20260610120000_bid_scoped_pricings.sql`** — `price_book_versions.bid_id` + `clone_price_book_version_to_bid` (multiple frozen price-book copies per bid).
**`20260610170000_bid_versions_schema.sql`**, **`20260610180000_bid_version_rpcs.sql`**, **`20260610190000_bid_version_split_and_guards.sql`** — bid versions schema, RPCs, split + guards.
**`20260611130000_pinned_tabs_sort_order.sql`** — `user_pinned_tabs` sort order (pinned pages sync + drag-reorder).
**`20260616045050_add_recompute_people_hours_after_session_edit.sql`** — `recompute_people_hours_after_session_edit` RPC + 14-day backfill (Adjust-times resync; people_hours is incrementally maintained).
**`20260618120000_bid_pricing_user_prefs.sql`** — per-user remembered-default price book (Pricing tab dropdown).
**`20260618130000_hide_dev_tally_transactions.sql`** — `app_settings.hide_dev_tally_transactions` org flag read by the stale-tally follow-up RPC.
**`20260619120000_guard_activity_events_on_job_delete.sql`** — job_activity_events guard on job delete.
**`20260619130000_migrate_costs_allow_billed.sql`** — `migrate_job_ledger_costs_and_delete` 3-arg with `p_allow_billed` (2-arg dropped); reassign-costs-on-delete for billed jobs.
**`20260619140000_add_jobs_ledger_click_number.sql`**, **`20260619150000_click_number_remaining_rpcs.sql`**, **`20260619160000_click_number_remaining_rpcs_2.sql`**, **`20260619170000_next_job_number_suggestion.sql`** — Job Click Number (`jobs_ledger.click_number`, HCP-wins display bake-in across RPCs, `next_job_number_suggestion()`).

### Baseline (June 4, 2026)

**`20250101000000_baseline.sql`** — 847 pre-June-2026 migrations squashed into a single baseline + seed. The originals (including every `2027…`-typo-named file) live in [`supabase/archive/migrations-pre-baseline/`](../supabase/archive/migrations-pre-baseline/).


### May 2026 — "2027"-typo filenames (archived pre-baseline)

#### May 21, 2026

**`20270521120000_bid_count_row_submission_hides.sql`**
- **Purpose**: **Bids** **Pricing** — sparse **`bid_count_row_submission_hides`** (**`bid_id`**, **`count_row_id`**, **`price_book_version_id`**, PK composite; index on **`bid_id`, `price_book_version_id`**). Row present ⇒ omit fixture from **Cover Letter** + **Approval** pricing-grid lists only; totals unchanged. **RLS**: **`can_access_bid_for_pricing(bid_id)`** for pricing-capable roles. **Backfill** from **`bid_pricing_assignments.omit_from_submission_documents`**, then clears that flag on assignments.
- **Impact**: **[`Bids.tsx`](../src/pages/Bids.tsx)** loads/toggles hides; **`computeBidPricingRows`** + **`hiddenSubmissionCountRowIds`** ([`bidPricingRowCalculations.ts`](../src/lib/bidPricingRowCalculations.ts)); PDF/print (**v2.499** in **`RECENT_FEATURES.md`**). **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Bids / Pricing / RLS

**`20270521120100_drop_bid_pricing_assignments_omit_from_submission_documents.sql`**
- **Purpose**: **DROP** **`bid_pricing_assignments.omit_from_submission_documents`** (canonical hides are **`bid_count_row_submission_hides`**). **`duplicate_bid_to_service_type`** updated to **`INSERT`** matching hide rows after count-row map (same **`price_book_version_id`** semantics as source bid).
- **Impact**: Duplicate-bid UX in **[`BidFormModal.tsx`](../src/components/bids/BidFormModal.tsx)** / related flows preserves per-version omit state; regenerate **`src/types/database.ts`**.
- **Category**: Bids / Pricing / functions

#### May 22, 2026

**`20270522120000_schedule_day_email_requests_and_rpc.sql`**
- **Purpose**: **`schedule_day_email_requests`** (pending row per **`recipient_user_id`** + **`work_date`**, **`send_at`** UTC); **`can_access_project_row_for_user`**, **`list_job_schedule_blocks_for_schedule_email`** (mirrors **`job_schedule_blocks`** SELECT using viewer id); RLS (recipients see own rows; **INSERT** self-only for **master_technician**/**assistant** and base **dev** path — **dev → any non-archived recipient** added in **`20270523120000_dev_schedule_day_email_for_other.sql`**); pg_cron **`schedule-day-email-dispatch`** → Edge ([**`EDGE_FUNCTIONS.md`**](EDGE_FUNCTIONS.md)). **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.522**.
- **Impact**: **[`DashboardTeamActiveClockStrip.tsx`](../src/components/DashboardTeamActiveClockStrip.tsx)**, **[`ScheduleDayEmailModal.tsx`](../src/components/ScheduleDayEmailModal.tsx)**; **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Dashboard / Schedule / Email / RLS

#### May 23, 2026

**`20270523120000_dev_schedule_day_email_for_other.sql`**
- **Purpose**: RLS — **`schedule_day_email_requests_insert_dev_any_recipient`** (**`is_dev()`** + non-archived **`recipient_user_id`**); **`schedule_day_email_requests_select_dev`**. **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.523**.
- **Impact**: **[`ScheduleDayEmailModal.tsx`](../src/components/ScheduleDayEmailModal.tsx)** dev **Send to** picker.
- **Category**: Dashboard / RLS

**`20270523140000_agreed_write_down_billed_invoice.sql`**
- **Purpose**: **`jobs_ledger_invoices`** — **`agreed_write_down_note`**, **`agreed_write_down_at`**, **`agreed_write_down_by`** (**`auth.users`**), **`agreed_write_down_previous_amount`**, **`agreed_write_down_stripe_credit_note_id`**. **`apply_agreed_write_down_to_billed_invoice`** (**JWT**, **`billed`** rows **without** **`stripe_invoice_id`**). **`service_apply_agreed_write_down_from_stripe`** (**`service_role`** only; Stripe Edge path after credit note). **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.524**.
- **Impact**: **[`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx)**, **[`AgreedWriteDownModal.tsx`](../src/components/jobs/AgreedWriteDownModal.tsx)**; **[`stripe-invoice-agreed-write-down`](../supabase/functions/stripe-invoice-agreed-write-down/index.ts)**; **[`EDGE_FUNCTIONS.md`](EDGE_FUNCTIONS.md)**. **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Jobs / Billing / Stripe / RPC

### July 2026

#### July 4, 2026

**`20260704140000_tally_payroll_flags_and_rules.sql`** _(applied to prod 2026-07-04 via Supabase MCP `apply_migration`, ahead of client; validated by full-transaction dry-run first)_
- **Purpose**: **Job Parts Tally "mark as payroll" + auto-rules (dev-only).** New tables **`mercury_tally_payroll_flags`** (`mercury_transaction_id` PK, `is_payroll`, `source` manual/rule, `rule_id`; manual rows incl. false tombstones win over rules) and **`mercury_tally_payroll_rules`** (`name`, `criteria` jsonb V1, `enabled`, `sort_order`). Both dev-only RLS (`is_dev()`). RPCs (SECURITY DEFINER, `search_path=public`, dev-gated): **`set_tally_payroll_flag(uuid, bool)`** — RAISE P0001 when the tx has `mercury_transaction_job_allocations` (flag↔splits mutually exclusive → prevents double-counting payroll against clocked labor); **`bulk_apply_tally_payroll_rule_flags(jsonb)`** — insert `source='rule'` flags only where no flag row exists and no job allocations.
- **Impact**: [`JobTally.tsx`](../src/pages/JobTally.tsx) per-row toggle + rules manager; [`tallyPayrollRules.ts`](../src/lib/tallyPayrollRules.ts) preflight; [`mercuryTxRowFromTally.ts`](../src/lib/mercuryTxRowFromTally.ts) `tallyRowIsResolved` honors `is_payroll`. `npm run gen-types:linked` run after apply; no new security advisors. **`RECENT_FEATURES.md` v2.641**.
- **Category**: Tally / Banking / Payroll / RLS / RPC

#### July 3, 2026

**`20260703150000_customers_master_role_heal_and_guard.sql`** _(applied to prod 2026-07-03 via Supabase MCP `apply_migration`, ahead of client; validated by full-transaction dry-run first)_
- **Purpose**: **Customers mastered to non-master users — heal + guard.** JobFormModal's "Create customer from job" inserted `master_user_id = auth user` (the assistant), so 95 customers + their 104 consistently-linked jobs were "mastered" to assistants (the 20260630200000 invariant made new links fail with P0001 and orphan duplicates). Heals by repointing each mis-mastered customer to the assistant's master (`master_assistants`, else the org's single `master_technician`) — the existing #141 cascade triggers move linked jobs/projects automatically. Adds **`customers_master_role_check`** BEFORE INSERT/UPDATE OF `master_user_id` trigger (SECURITY DEFINER, `search_path=public`): the master must be a `dev`/`master_technician`.
- **Impact**: [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx) companion client fix (customer takes the job's master). One-off surgery alongside (not in-migration): deleted 4 reference-free duplicate "Richard Visiko" orphans, linked job 886 to the healed keeper. Post-heal: 0 mis-mastered customers, 0 assistant-mastered jobs, 0 invariant violations. No type regen (no schema change). **`RECENT_FEATURES.md` v2.639**.
- **Category**: Customers / Jobs / Data healing / Triggers

**`20260703130000_dispatch_realtime_publication.sql`** _(applied to prod 2026-07-03 via Supabase MCP `apply_migration`, ahead of client)_
- **Purpose**: **Dispatch inbox live updates restored.** `dispatch_requests` and `dispatch_request_notes` were dropped from the **`supabase_realtime`** publication during the 2026-06-05 connection-incident cleanup, leaving the inbox's `postgres_changes` subscriptions connected but permanently silent — new requests/notes only appeared after a page reload. Idempotent `DO` block re-adds both tables (skips if already present). Both are low-volume (a handful of rows/day), so the connection-pool risk that motivated the trim doesn't apply.
- **Impact**: [`useDispatchInbox.ts`](../src/hooks/useDispatchInbox.ts) realtime channels fire again (no client change needed for that); companion same-tab nudge event shipped in the same PR. No type regen (no schema change). **`RECENT_FEATURES.md` v2.622**.
- **Category**: Dispatch / Realtime

**`20260703120000_user_app_activity_page_daily.sql`** _(applied to prod 2026-07-03 via Supabase MCP `apply_migration`, ahead of client)_
- **Purpose**: **People → Activity** — per-page time dimension. New **`user_app_activity_page_daily`** `(user_id, activity_date, page, active_seconds; PK user+date+page; seconds CHECK 0–86400)`; RLS SELECT mirrors `user_app_activity_daily` (own rows / `is_dev()` / `user_app_activity_viewers` grantees), writes only via the RPC. **`bump_user_app_activity`** dropped + recreated with added **`p_page text DEFAULT NULL`** (body md5-verified against prod before patching; grants re-applied) — one-arg calls from deployed clients keep working; `p_page` trimmed/clipped to 80 chars; zero-second pings skip the page write.
- **Impact**: [`useAppActivityHeartbeat.ts`](../src/hooks/useAppActivityHeartbeat.ts) page-aware bumps; [`appActivityPage.ts`](../src/lib/appActivityPage.ts) page keys; [`PersonActivityDetailModal.tsx`](../src/components/people/PersonActivityDetailModal.tsx) drilldown. `npm run gen-types:linked` run after apply. **`RECENT_FEATURES.md` v2.619**.
- **Category**: People / Activity / Telemetry / RLS

#### July 2, 2026

**`20260702150000_leader_split_week_fence_pay_access_bypass.sql`** _(applied to prod 2026-07-02 via Supabase MCP `apply_migration`, ahead of client)_
- **Purpose**: **People → Payroll → Draft Payroll** — Hours-breakdown day editing on any pay-period day. New helper **`pay_access_clock_week_fence_bypass()`** (`is_pay_approved_master() OR is_assistant_of_pay_approved_master()`; SECURITY DEFINER, `search_path=public`) ANDed into the this-or-last-week (America/Chicago) fence of **`leader_split_clock_session_segments`**, **`leader_split_clock_session_cluster`**, **`leader_replace_clock_session_cluster_mixed`** — bodies re-created verbatim from prod (md5(prosrc)-verified) apart from the one-line fence change each. The **`own_*`** split RPCs stay fenced; the client routes payroll-origin saves through the leader variants. Grants no new capability class (pay-access roles already write `clock_sessions` on any date via role-only RLS).
- **Impact**: [`DashboardMyTimeDayEditorModal.tsx`](../src/components/DashboardMyTimeDayEditorModal.tsx) `saveableRangeOverride` prop + leader-RPC routing; [`DraftPayrollPersonHoursBreakdownModal.tsx`](../src/components/pay/DraftPayrollPersonHoursBreakdownModal.tsx) clickable Date cells; [`People.tsx`](../src/pages/People.tsx) bridge. No type regen (signatures unchanged). **`RECENT_FEATURES.md` v2.597**.
- **Category**: People / Payroll / Clock Sessions / RPC

**`20260702120000_bid_payment_schedule.sql`** _(applied to prod 2026-07-02 via Supabase MCP `apply_migration`, ahead of client)_
- **Purpose**: **Bids → Cover Letter** — **Schedule of Values** (payment schedule). Adds **`bids.include_payment_schedule`** (boolean, NOT NULL DEFAULT false — the per-bid opt-in) and table **`bid_payment_schedule_rows`** `(id, bid_id FK → bids ON DELETE CASCADE, timing text CHECK IN (before_start, before_rough_in, after_rough_in, before_top_out, after_top_out, before_trim_set, after_trim_set), percent numeric CHECK 0–100, sort_order int, created_at)` + index `(bid_id, sort_order)`. **RLS**: one policy per verb, same predicate as the other bid-scoped pricing overlay tables — role ∈ (dev, master_technician, assistant, estimator, primary, superintendent) AND **`can_access_bid_for_pricing(bid_id)`**. Client seeds the 30/30/30/10 default rows on first enable (migration inserts no data; safe ahead of client deploy).
- **Impact**: [`BidsCoverLetterTab.tsx`](../src/components/bids/BidsCoverLetterTab.tsx) (editor + letter wiring), [`coverLetter.ts`](../src/lib/bidDocuments/coverLetter.ts) builders (optional trailing `paymentSchedule` param), [`approvalPdf.ts`](../src/lib/bidDocuments/approvalPdf.ts) (page-4 fetch), new kernel [`paymentSchedule.ts`](../src/lib/bidDocuments/paymentSchedule.ts). **`npm run gen-types:linked`** run after apply. **`RECENT_FEATURES.md` v2.596**.
- **Category**: Bids / Cover Letter / RLS

### June 2026

#### June 30, 2026

**`20260630200000_jobs_ledger_customer_master_invariant.sql`**
- **Purpose**: Invariant — **a job's linked customer must be owned by the job's master** (Stripe billing rejects mismatches with "Customer does not belong to this job master" in `preview-stripe-invoice` / `create-stripe-invoice` / `update-collect-payment-stripe-customer-email`; nothing kept the two in sync, so they drifted). (1) **Backfill**: non-project jobs re-owned to their customer's master ("job follows the customer"); project-linked jobs (master locked to the project owner by `jobs_ledger_project_master_match`) re-point to the unique same-name customer under the job master, else the customer link is cleared for re-pick. (2) **Cascade**: `cascade_customer_master_to_jobs_ledger` AFTER UPDATE trigger on `customers` re-owns directly-linked (non-project) jobs when a customer's `master_user_id` changes — mirrors `cascade_customer_master_to_projects`. (3) **Backstop**: `jobs_ledger_customer_master_match` BEFORE INSERT/UPDATE trigger rejects reintroduced divergence (P0001) — fires only when `customer_id` / `master_user_id` change, so editing unrelated fields on a legacy row is never blocked.
- **Impact**: The billing edge functions stop failing on drifted rows. The new backstop surfaced customers mastered to assistants — healed by `20260703150000_customers_master_role_heal_and_guard.sql` (above).
- **Category**: Jobs / Customers / Data integrity / Triggers

**`20260630190000_connection_monitor_health_checks.sql`**
- **Purpose**: Observability — extend the monitor with a `monitoring.health_checks` table + `checkpoint_activity` view (folded into `sample_connections()`): per-minute checkpoint counters, `io_wait_backends`, and a `sample_duration_ms` **latency canary**. Distinguishes an **infra freeze** (checkpoint stall, sampling gap, conns under ceiling) from **true connection-pool exhaustion**.
- **Impact**: The 2026-06-30 20:34 UTC outage **disproved** the connection-exhaustion theory — the DB froze while idle at 49/90 connections with a 130 s stalled checkpoint (storage/host I/O stall). This captures that fingerprint going forward. See [`SUPABASE_INCIDENT_RUNBOOK.md`](./runbooks/SUPABASE_INCIDENT_RUNBOOK.md) **Phase B2**.
- **Category**: Observability / Incident response

**`20260630180000_connection_usage_monitor.sql`**
- **Purpose**: Observability — a 1-minute `pg_cron` sampler (`connection-usage-sample`) records the live `pg_stat_activity` breakdown into `monitoring.connection_samples` (private `monitoring` schema, **not** exposed by PostgREST). Views `monitoring.connection_breakdown` (per-service classification) + `monitoring.connection_totals` (total vs `max_connections`). 14-day rolling retention. Idempotent; cron scheduling guarded on the `pg_cron` extension.
- **Impact**: Captures *who* holds DB connections at peak so the recurring connection-pool-exhaustion outages (2026-06-05 / 06-24 / 06-30) can be sized with data — `max_connections` bump vs. compute upgrade vs. demand reduction. Analysis queries + interpretation in [`docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md`](./runbooks/SUPABASE_INCIDENT_RUNBOOK.md) **Phase B2**.
- **Category**: Observability / Incident response



**`20260630170000_wrap_noarg_helpers_checklist_instances_rls.sql`**
- **Purpose**: Performance/RLS — wrap the no-arg `STABLE` helpers `is_dev_or_master_or_assistant()` and `can_define_task_style_checklist_items()` in `(select …)` across all four `checklist_instances` policies (SELECT/UPDATE/INSERT/DELETE) so Postgres evaluates them **once per query (InitPlan)** instead of **once per scanned row**. Same proven, semantics-preserving transform as PR #86 on the hot Realtime tables. Row-arg `checklist_item_created_by_auth_user(checklist_item_id)` and the already-wrapped `(select auth.uid())` are left unchanged.
- **Impact**: The "my open instances" read (PostgREST; 2nd-heaviest query on the DB after Realtime WAL CDC) dropped from **76.9 ms / 5,283 buffers → 3.2 ms / 445 buffers** for a staff user under RLS. **Row visibility unchanged** — verified on prod across every policy branch (dev 2424, estimator 1 [created-by], helpers 0, subcontractor 4 [assignee] all match original semantics). Follow-up to the 2026-06-30 connection-pool-exhaustion incident; reduces per-call buffer pressure during concurrency spikes. Applied to prod ahead of `db push` (idempotent DROP/CREATE → safe re-apply).
- **Category**: RLS / Performance / Checklist

#### June 24, 2026

**`20260624160000_mercury_unlinked_count_expr_index.sql`** _(merged in PR #115; applied to prod 2026-06-24)_
- **Purpose**: Add partial expression index `mercury_transactions_unlinked_debit_card_idx` on the IMMUTABLE helper `mercury_debit_card_id_from_raw(raw)` where `duplicate_of_transaction_id IS NULL`. The `count_unlinked_mercury_transactions_for_tally()` family joined on that computed key, forcing a Seq Scan + per-row JSON parse over ~11.4k `mercury_transactions`.
- **Impact**: `EXPLAIN ANALYZE` 363 ms → 6.5 ms warm (~56×); seq scan → index scan. Follow-up to the 2026-06-05 / 06-24 pool-exhaustion incidents.
- **Category**: Materials / Banking / Performance

**`20260624160100_trim_realtime_low_value_publication.sql`** _(merged in PR #115; applied to prod 2026-06-30)_
- **Purpose**: Drop `estimates_thread_notes` + `quickfill_office_arriving_daily_checks` from the `supabase_realtime` publication (11 → 9 tables). Both have a dedicated client channel (removed in the paired PR #115 client edits) with a clean non-realtime refresh path, so dropping them closes an idle CDC channel. `jobs_ledger_thread_notes` intentionally kept (rides shared multi-table channels). Idempotent DO block (drop-if-published).
- **Impact**: Sheds idle Realtime CDC channels; modest connection-pressure reduction. The real ceiling fixes for the recurring outages remain the compute-tier bump + Auth percentage-based connections (Dashboard) — see [`docs/runbooks/SUPABASE_INCIDENT_RUNBOOK.md`](./runbooks/SUPABASE_INCIDENT_RUNBOOK.md).
- **Category**: Realtime / Performance

#### June 8, 2026

**Job activity ledger (Phase 2)** — three migrations:
- **`20260608010000_job_activity_events.sql`** — new append-only **`job_activity_events`** table `(id, job_id, event_type, occurred_at, actor_user_id, summary, detail jsonb, financial)` + indexes `(job_id, occurred_at desc)` and `(event_type, detail->>'source_id')`; RLS via new **`can_read_job_activity(job_id, financial)`** helper (operational = `job_status_events` family incl. team members; financial = `jobs_ledger_payments` family, role-gated). New **`humanize_job_status(text)`** helper and **`list_job_activity_events(p_job_id)`** SECURITY DEFINER reader RPC. **Triggers** (AFTER, SECURITY DEFINER, `set search_path = public`, `source_id`-deduped) on `job_status_events` (single status writer), `jobs_ledger_payments` (ins/del), `jobs_ledger_invoices` (ins + dated-col updates), `jobs_ledger_team_members` (ins/del), `jobs_ledger` (field edits: customer/address/revenue), `jobs_ledger_materials`, `jobs_ledger_fixtures`. Table added to the `supabase_realtime` publication.
- **`20260608010050_split_job_combine_separate_activity.sql`** — `CREATE OR REPLACE` of `split_job_ledger_fixtures_to_new_job` (verbatim) adding two `job_separated` event inserts before the success return.
- **`20260608010100_job_activity_events_backfill.sql`** — idempotent backfill (~3,094 rows) from `job_status_events`, `jobs_ledger_payments`, `jobs_ledger_invoices` (4 milestones), `jobs_ledger_invoice_stripe_email_sends`, `jobs_ledger_team_members`; guarded on `(event_type, detail->>'source_id')` so re-runs and trigger overlap never duplicate.
- **Validation**: the full set was run against prod inside a rolled-back transaction (triggers fired with correct counts; split RPC compiled; backfill = 3,094) before `supabase db push`. **`npm run gen-types:linked`** after apply. **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.595**.
- **Category**: Jobs / Activity ledger / Schema / RPC / Triggers

#### June 7, 2026

**`20260607234914_add_get_man_hours_by_job_rpc.sql`**
- **Purpose**: **Jobs → Stages** — back the new **man-hours applied** card line. New function **`get_man_hours_by_job()`** (`language sql`, `stable`, **`SECURITY INVOKER`**, `set search_path = public`) returns `table (job_id text, person_name text, man_hours numeric)`, one row per `(job_id, person_name)`. Mirrors the canonical [`teamLabor.ts`](../src/utils/teamLabor.ts) kernel: salaried = 8h Mon–Fri, hourly = `people_hours` (last 2 years), each crew day split across that day's `job_assignments` by `pct`. `grant execute … to authenticated`. **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.592**.
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx) Stages board (`loadStagesManHours`, per-job total + per-person hover breakdown). `SECURITY INVOKER` → runs under the caller's RLS, so roles without labor read-access get no rows (line shows `—`). Already applied to prod (the regenerated `src/types/database.ts` includes it, `Args: never`); the migration file lands on `main` to keep history complete. PR #94.
- **Category**: Jobs / Labor / RPC

> **Type-drift reconciliation (not new schema):** `src/types/database.ts` was regenerated from prod (`npm run gen-types:linked`, PR #93) to clear ~169 lines of drift unrelated to feature work — removed the already-dropped `_freeze_crew_lead_bids_backup` / `_freeze_crew_lead_jobs_backup` types (see `20260605212913` above), added the `graphql_public` schema block + the `list_present_mercury_ids` RPC type, and alphabetized the `cost_estimate_*` blocks (column shapes unchanged). No schema change.

#### June 5, 2026

**`20260605225013_make_material_parts_part_type_id_nullable.sql`**
- **Purpose**: **Materials / Bids → Add Part** — make **part type optional**. `ALTER TABLE public.material_parts ALTER COLUMN part_type_id DROP NOT NULL`. The FK to `part_types` and the `idx_material_parts_part_type_id` index both tolerate `NULL` and are unchanged. **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.591**.
- **Impact**: [`PartFormModal.tsx`](../src/components/PartFormModal.tsx) drops the required-part-type guard (relabel **Part Type (optional)** / **No part type**, send `part_type_id || null`); types regenerated so `material_parts.part_type_id` is `string | null`; null-handling fixes in [`Materials.tsx`](../src/pages/Materials.tsx) + [`Duplicates.tsx`](../src/pages/Duplicates.tsx). Applied to prod via the Supabase MCP. **`npm run gen-types:linked`** after apply.
- **Category**: Materials / Bids / Schema

> **Repo reconciliation (not new schema):** five migrations that were applied to prod during the 2026-06-05 RLS/Realtime hardening but were missing their `.sql` files on `main` were recovered into `supabase/migrations/` so `supabase db push` is unblocked (local == remote): **`20260605202851_consolidate_rls_hot_tables_permissive_policies.sql`**, **`20260605210913_wrap_noarg_helpers_hot_tables_rls.sql`**, **`20260605212302_harden_helper_search_path.sql`**, **`20260605212913_drop_backup_tables.sql`**, **`20260605222106_drop_mercury_attribution_allocation_realtime.sql`**. No schema change. See the [migration drift runbook](../AGENTS.md#migration-history-drift-linked-project).

### May 2026

#### May 25, 2026

**`20260525204531_list_unlabeled_mercury_transactions.sql`**
- **Purpose**: Banking **Mercury** **Accounting** — **`list_unlabeled_mercury_transactions(p_limit int default null)`** SECURITY INVOKER RPC. Returns `setof public.mercury_transactions` filtered to rows that have **no** matching `mercury_transaction_drag_sort_assignments` row, ordered `posted_at DESC NULLS LAST, id DESC` (matches the existing master list ordering). `LIMIT p_limit` with `null` default returns all unlabeled rows; PostgREST's project-level cap stays the ultimate ceiling. Anti-join hits the primary key index on **`mercury_transaction_drag_sort_assignments(mercury_transaction_id)`** declared in **`20260502224616_mercury_drag_sort_org_wide_labels.sql`**, so no new index is required. RLS on both tables runs as the caller (existing **dev** / **master_technician** / **assistant** gating on `mercury_transactions` carries through). Single **`grant execute … to authenticated`** completes the migration.
- **Changes**: Single **`create or replace function`** statement plus the grant — re-applying is safe and idempotent. No table / index / RLS / trigger changes.
- **Impact**: **[`Banking.tsx`](../src/pages/Banking.tsx)** splits **`loadRows`** into **`loadAllRows`** + **`loadUnlabeledRows`** + **`loadRowsForActiveView`** (tab-aware dispatcher); the unlabeled-only RPC fires only when (Accounting tab + Hide labeled = on), the default 90% case. Drag Sort, User Review, Category Review, Sorting, and Ledger continue to use the master 15k fetch. **[`BankingMercuryAccountingTab.tsx`](../src/components/banking/BankingMercuryAccountingTab.tsx)** drops local `hideLabeledTransactions` state, lifts it to props, derives `inputIsUnlabeledOnly`, and short-circuits both `loadAssignmentsForList` and the `displayTransactions` filter when the parent already pre-narrowed the input. New optional `onAfterAssignmentChange?` prop fires after each of the four assignment-table mutation flows (`clearRowDragSortLabel`, `handleQuickAssignLabel`, `handleApprove`, `handleApproveAll`) so the unlabeled list shrinks (or grows) in place. **`RECENT_FEATURES.md`** **v2.579**, **`AGENTS.md`** Banking Mercury Accounting row, **`GLOSSARY.md`** Accounting rules entry. **`npm run gen-types:linked`** after **`db push`** so the new RPC is typed (`Args: { p_limit?: number }`).
- **Category**: Banking / Mercury / Accounting / RPC

**`20260525160441_add_drag_sort_internal_transfers_builtin.sql`**
- **Purpose**: Backfill the **Internal Transfers** Drag Sort built-in (**`mercury_drag_sort_labels`**) into existing orgs without requiring a Drag Sort tab visit to trigger client-side seeding via **`ensureDragSortDefaultLabels()`**. New row: **`default_key='internal_transfers'`**, **`name='Internal Transfers'`**, **`schedule_c_line='N/A'`**, **`is_system_default=true`**, **`sort_order=9999`** (parks at the bottom of the sidebar away from Schedule-C-flavored buckets). Mirrors the **`20260520161301_mercury_drag_sort_employee_benefits_builtin.sql`** precedent.
- **Changes**: Single **`INSERT … ON CONFLICT (default_key) DO NOTHING`** statement so re-applying or running alongside the client seeder is safe (the `default_key` UNIQUE constraint is the canonical de-dupe). Per **`mercury_drag_sort_labels_guard_system_fields`** trigger, the row's **`name`** / **`schedule_c_line`** / **`description`** become immutable after insert. No new RLS / RPCs / triggers — covered by the existing **`mercury_drag_sort_labels`** policies + guard. The label is **mutually exclusive with `mercury_transaction_splits`** but that's enforced client-side via UI hard blocks (see **`RECENT_FEATURES.md`** **v2.572**), not via DB trigger.
- **Impact**: Adds the new bucket to every org's Drag Sort sidebar + Accounting tab dropdowns. Counts toward the new **`'internal_transfer'`** key in **[`overheadPartsAccountingBuckets.ts`](../src/lib/overheadPartsAccountingBuckets.ts)** so labeled rows are excluded from the Field Total / Hours modal's Materials total via **`sumMaterialsTotalUsdExcludingInternalTransfer`**. Sidebar rendering picks up the slate accent automatically once **[`dragSortLabelBucketCard.tsx`](../src/components/banking/dragSortLabelBucketCard.tsx)** receives the new **`defaultKey`** prop. Hard blocks in **[`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx)**, **[`BankingMercuryAccountingTab.tsx`](../src/components/banking/BankingMercuryAccountingTab.tsx)**, **[`MercuryTransactionAllocationsModal.tsx`](../src/components/MercuryTransactionAllocationsModal.tsx)** prevent label/split coexistence. Helpers **`INTERNAL_TRANSFERS_DEFAULT_KEY`** + **`isInternalTransfersLabel`** in **[`dragSortDefaultLabels.ts`](../src/lib/dragSortDefaultLabels.ts)** centralize the default-key check. Applied via Supabase MCP **`apply_migration`**; observed `sort_order=270` post-apply because the client seeder's `index * 10` pricing ran before the migration and **`ON CONFLICT DO NOTHING`** preserved the existing row — both values still place the label at the bottom of the list, so no fix needed. **`RECENT_FEATURES.md`** **v2.572**, **`GLOSSARY.md`** **Internal Transfers (Banking Mercury Drag Sort built-in)**, **`AGENTS.md`** Drag Sort row. **`npm run gen-types:linked`** after **`db push`** (no schema column changes; ensures history sync).
- **Category**: Banking / Mercury / Drag Sort / Built-in catalog

#### May 19, 2026

**`20260519214147_add_percent_complete_to_project_workflow_steps.sql`**
- **Purpose**: Optional **0-100 progress estimate** on each workflow stage. Editable from three surfaces with a single source of truth: (1) **Forecast Specific gutter** (`/projects?tab=forecast`, Specific sub-tab) — right-aligned cell inside `StageGutterLabel` with a `%` column header in the sticky gutter header; (2) **Forecast Specific stage detail modal** header — compact **`Complete [N] %`** editor (**v2.559**); (3) **Workflow expanded stage card** — new `Complete: [ N ] %` row directly under the existing Expected dates row. NULL = "not tracked"; clamped 0-100 at the DB layer so ad-hoc SQL writers can't bypass the UI's `parsePercentCompleteInput` helper. Forecast All Stages intentionally does NOT render the column.
- **Changes**: **`ALTER TABLE public.project_workflow_steps ADD COLUMN IF NOT EXISTS percent_complete INTEGER NULL CHECK (percent_complete IS NULL OR (percent_complete BETWEEN 0 AND 100))`** + **`COMMENT ON COLUMN`** documenting the 0-100 semantics. Append-only (no edit to existing migrations, no second file sharing the same `YYYYMMDDHHMMSS` prefix). No new RLS — column inherits existing `project_workflow_steps` policies. No RPCs.
- **Impact**: New helper **[`parsePercentCompleteInput.ts`](../src/lib/parsePercentCompleteInput.ts)** (`parsePercentCompleteInput(raw): number | null` — empty/non-numeric → null, **explicit `0` → null** (the helper treats a 0% estimate as functionally identical to "not tracked," so typing `0` clears the cell on all surfaces), negatives → null (clamp to 0 → null), > 100 → 100, fractional → `Math.round` (and fractionals that round to 0 such as `0.4` also clear); 14 unit tests in **[`parsePercentCompleteInput.test.ts`](../src/lib/parsePercentCompleteInput.test.ts)**). Forecast pipeline: **[`projectsForecastData.ts`](../src/lib/projectsForecastData.ts)** (`ForecastStage.percent_complete: number | null` + explicit `select(...)` column), **[`projectsForecastStageResolver.ts`](../src/lib/projectsForecastStageResolver.ts)** (`ForecastStageInput.percent_complete?` optional for legacy callers; `ResolvedStageBar.percentComplete: number | null` required; resolver passes through as `s.percent_complete ?? null`; +3 unit tests for round-trip / undefined→null / explicit-null pass-through). Shared grids: **[`ProjectsForecastTimelineGrid.tsx`](../src/components/projects/ProjectsForecastTimelineGrid.tsx)** + **[`ProjectsForecastSpecificGrid.tsx`](../src/components/projects/ProjectsForecastSpecificGrid.tsx)** got an optional `gutterHeader?: ReactNode` prop (default = empty spacer, preserving All Stages visuals). Forecast Specific: **[`ProjectsForecastSpecificTab.tsx`](../src/components/projects/ProjectsForecastSpecificTab.tsx)** — `StageGutterLabel` widened with `percentComplete` + `percentEditable` + `onPercentCommit`; uncontrolled input re-keyed off the persisted value; `e.stopPropagation()` on input events; `<PercentColumnGutterHeader />` rendered into the gutter header; `labelGutterWidth` bumped 260 → 300 on both grid call sites; `onCommitPercentComplete(stageId, next)` writes via `withSupabaseRetry(supabase.from('project_workflow_steps').update({ percent_complete: next }).eq('id', stageId))` with a `formatErrorMessage(err)` toast on failure; edit gate `canAlignStages(myRole)`; the optimistic-inserted bar gains `percentComplete: null` to satisfy the new required field. **v2.562** (client-only, no schema change) — gutter `%` commits stamp optimistic **`pendingPercentByStageId`** (merged into **`effectiveResolvedBars`**), call parent **`refreshStages()`** after successful write, and blur focused gutter inputs (`data-forecast-pct="true"`) when **Edit** toggles off. Stage modal: **[`ProjectsForecastSpecificStageModal.tsx`](../src/components/projects/ProjectsForecastSpecificStageModal.tsx)** — header **`Complete [N] %`** editor (**v2.559**). Workflow page: **[`Workflow.tsx`](../src/pages/Workflow.tsx)** — new "Row 2c: Percent complete" rendered under Expected dates inside every expanded stage card; same uncontrolled-input idiom; `updatePercentComplete(step, value)` mirrors `submitExpectedDates` shape (DB write + optimistic `setSteps` merge); edit gate `canManageStages || s.assigned_to_name === currentUserName`. Applied via Supabase MCP **`apply_migration`** (returned `{success: true}`); `npm run gen-types:linked` confirms `percent_complete: number | null` on `Database['public']['Tables']['project_workflow_steps']['Row']` / `['Insert']` / `['Update']`. **`RECENT_FEATURES.md`** **v2.559** / **v2.562**, **`GLOSSARY.md`** **Percent complete (workflow step)**.
- **Category**: Workflow / Projects / Forecast / schema

**`20260519170221_add_project_number_to_projects.sql`**
- **Purpose**: **Auto-assigned `Project #N`** on **`public.projects`** (mirrors the **`bids.bid_number`** pattern). Adds **`project_number TEXT DEFAULT ''`** + index, creates org-global **`projects_project_number_seq`**, backfills every existing row oldest-first via `row_number() OVER (ORDER BY created_at ASC NULLS LAST, id ASC)`, pins the sequence to `MAX(project_number) + 1`, and installs **`set_project_number_if_empty()`** as a **`BEFORE INSERT FOR EACH ROW`** trigger so manually-passed values are honored verbatim and only blanks get auto-filled. Backfill verified: 6 / 6 rows numbered 1–6 in `created_at` order; `projects_project_number_seq.last_value=7, is_called=true`.
- **Changes**: **`ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS project_number TEXT DEFAULT ''`** + **`CREATE INDEX IF NOT EXISTS idx_projects_project_number`** + **`COMMENT ON COLUMN`**; **`CREATE SEQUENCE IF NOT EXISTS public.projects_project_number_seq START 1`**; CTE-driven backfill; **`setval`** to **`MAX + 1`** (regex-guarded `^\s*\d+\s*$` on the existing values so non-numeric entries can't crash the cast); **`CREATE OR REPLACE FUNCTION public.set_project_number_if_empty()`** that fills only when **`NEW.project_number IS NULL OR trim(...) = ''`**; **`DROP TRIGGER IF EXISTS … ; CREATE TRIGGER projects_set_project_number BEFORE INSERT ON public.projects FOR EACH ROW EXECUTE FUNCTION …`**. No new RLS — column inherits existing `projects` policies. The **`BEFORE INSERT`** scope means manual UPDATE renames stay free-text (cleared = stays cleared).
- **Impact**: New helper **[`projectNumberLabel.ts`](../src/lib/projectNumberLabel.ts)** (`formatProjectNumberLabel` / `formatProjectNumberBadge`, both null-safe and trim-safe; 11 unit tests in **[`projectNumberLabel.test.ts`](../src/lib/projectNumberLabel.test.ts)**). Display surfaces wired: **[`EditProjectForm.tsx`](../src/components/projects/EditProjectForm.tsx)** (round 1 = read-only badge in title; round 2 = first-position editable **`Project #`** input + live duplicate warning via `projects.select('id, name').eq('project_number', trimmed).neq('id', projectId).limit(1)` + `payload.project_number = projectNumber.trim()`), **[`Projects.tsx`](../src/pages/Projects.tsx)** (inline muted label next to the project-name `<Link>`), **[`Workflow.tsx`](../src/pages/Workflow.tsx)** (chip text `Project #N · {name}` with `Project: {name}` fallback), **[`Dashboard.tsx`](../src/pages/Dashboard.tsx)** (`SubscribedStep` type extended with `project_number: string | null`, projects loader select widened to `'id, name, project_number'`, in-memory `projectMap` carries `{ name, project_number }`, JSX renders `{formatProjectNumberLabel(sub.project_number) ?? 'Project'}: {sub.project_name}`). Unchanged: `NewProjectForm.tsx` (INSERT omits `project_number`, trigger fills); other surfaces showing project names (Jobs Stages, DetailJobModal, Calendar, ForecastSpecific, People active projects) intentionally untouched. **`RECENT_FEATURES.md`** **v2.557**, **`GLOSSARY.md`** **Project Number**, **`PROJECT_DOCUMENTATION.md`** `public.projects` Key Fields. Applied via Supabase MCP `apply_migration` (local file timestamp predated the `20260519171140` dispatch-requests migration); `npm run gen-types:linked` confirms `project_number: string | null` on `Database['public']['Tables']['projects']['Row']`.
- **Category**: Projects / schema / Sequence + Trigger

**`20260519171140_dispatch_requests_pending_action.sql`**
- **Purpose**: **Dashboard My Schedule → Dispatch task** flow. Adds a stable token to **`dispatch_requests`** that drives in-app action affordances on inbox rows. The first known value is **`'link_job_pictures'`** — *Add a Customer Pictures folder for a job*, surfaced as an **Add Customer Pictures URL** button on the dispatch inbox row that deep-links into **Edit Job** with the **Customer Pictures** input scrolled into view, focused, and flashed. Future tokens can extend the same UX without further schema changes.
- **Changes**: **`ALTER TABLE public.dispatch_requests ADD COLUMN IF NOT EXISTS pending_action text NULL`** (nullable so plain text tasks keep working unchanged) + **`COMMENT ON COLUMN`** documenting the known token. **Partial index** **`dispatch_requests_pending_action_open_job_idx`** on **`(job_ledger_id, pending_action) WHERE pending_action IS NOT NULL AND status = 'open'`** so the per-job dedupe lookup (*do we already have an open `link_job_pictures` request for this job?*) costs a single index seek even as `dispatch_requests` grows. No RLS additions — existing row policies cover the new column. No RPCs.
- **Impact**: **[`Dashboard.tsx`](../src/pages/Dashboard.tsx)** (`submitLinkJobPicturesDispatchRequest` — dedupe SELECT → INSERT → fire `notify-dispatch-request` Edge → toast); **[`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx)** (`jobPicturesLinkHighlight` flag mirrors `fixturesSectionHighlight` pattern — scroll/focus/flash + auto-close `dispatch_requests` after URL save); **[`JobFormModalContext.tsx`](../src/contexts/JobFormModalContext.tsx)** (`OpenEditJobOptions.jobPicturesLinkHighlight`); **[`DispatchInboxSection.tsx`](../src/components/DispatchInboxSection.tsx)** + **[`useDispatchInbox.ts`](../src/hooks/useDispatchInbox.ts)** (row type + select column list + `onLinkJobPictures?` prop + button render); wired from **[`Dashboard.tsx`](../src/pages/Dashboard.tsx)**, **[`Quickfill.tsx`](../src/pages/Quickfill.tsx)**, **[`ChecklistReviewInboxes.tsx`](../src/components/checklist/ChecklistReviewInboxes.tsx)** (all three `DispatchInboxSection` mounts). Edge **`notify-dispatch-request`** unchanged (already tolerates empty `links[]`). **`RECENT_FEATURES.md`** **v2.556**, **`GLOSSARY.md`** **Link Customer Pictures dispatch action**. Applied via Supabase MCP `apply_migration` (local file timestamp predated existing remote migrations); `npm run gen-types:linked` after apply.
- **Category**: Dashboard / Dispatch / schema

#### May 16, 2026

**`20260516162434_drop_crew_lead_inheritance_from_sync_rpcs.sql`**
- **Purpose**: Drop the "skip if **`crew_lead_person_name`** is set" branch from **`sync_crew_jobs_from_clock(p_person_name text, p_work_date date)`** and **`sync_crew_bids_from_clock(p_person_name text, p_work_date date)`**. Both RPCs now always recompute `job_assignments` / `bid_assignments` from approved closed **`clock_sessions`** for that (person, date) and force **`crew_lead_person_name = NULL`** on every `INSERT` / `ON CONFLICT DO UPDATE`. Pairs with **`20260516154601_freeze_crew_lead_inheritance.sql`** (data freeze) to fully retire the inherit-from-crew-lead feature.
- **Changes**: `CREATE OR REPLACE FUNCTION` for both; removed `v_crew_lead` declaration, `SELECT crew_lead_person_name INTO …` lookup, and the `IF v_crew_lead IS NOT NULL THEN RETURN; END IF;` early-exit; `INSERT … VALUES (…, NULL, v_assignments, v_person_id)` and `ON CONFLICT … DO UPDATE SET crew_lead_person_name = NULL, job_assignments = EXCLUDED.job_assignments, person_id = COALESCE(public.people_crew_jobs.person_id, EXCLUDED.person_id)` (mirror for bids). `COMMENT ON FUNCTION …` records the deprecation. **`approve_clock_sessions`** / **`revoke_clock_sessions`** call these RPCs unchanged.
- **Impact**: **[`CrewJobsBlock.tsx`](../src/components/CrewJobsBlock.tsx)** (Crew column / picker removed), **[`peopleHoursUnallocatedRows.ts`](../src/lib/peopleHoursUnallocatedRows.ts)**, **[`payReportAssignmentsBreakdown.ts`](../src/lib/payReportAssignmentsBreakdown.ts)**, **[`draftPayrollPersonBreakdown.ts`](../src/lib/draftPayrollPersonBreakdown.ts)**, **[`crewAssignments.ts`](../src/utils/crewAssignments.ts)**, **[`teamLabor.ts`](../src/utils/teamLabor.ts)**, **[`HoursUnassignedModal.tsx`](../src/components/HoursUnassignedModal.tsx)**, **[`PeopleHoursDayAuditModal.tsx`](../src/components/PeopleHoursDayAuditModal.tsx)**, **[`QuickfillUnassignedFieldTimeSection.tsx`](../src/components/quickfill/QuickfillUnassignedFieldTimeSection.tsx)**, **[`HoursSection.tsx`](../src/components/quickfill/HoursSection.tsx)**, **[`People.tsx`](../src/pages/People.tsx)**, **[`Jobs.tsx`](../src/pages/Jobs.tsx)** — all now read `row.job_assignments ?? []` directly. **`RECENT_FEATURES.md`** **v2.538**, **`GLOSSARY.md`** **Crew lead inheritance (deprecated)**, **`PROJECT_DOCUMENTATION.md`** People **Team Costs Tab**. `npm run gen-types:linked` ran after apply to refresh `src/types/database.ts` with the new function bodies. Applied via Supabase MCP `apply_migration` + `supabase migration repair --status applied 20260516162434 --linked` because the local file timestamp landed before existing remote migrations.
- **Category**: People / Crew Jobs / RPC

**`20260516154601_freeze_crew_lead_inheritance.sql`**
- **Purpose**: Materialize the effective `job_assignments` / `bid_assignments` of every **`people_crew_jobs`** / **`people_crew_bids`** follower row into its own column, then null out `crew_lead_person_name` everywhere. Lets us drop the inherit-from-crew-lead feature without losing any historical hours allocation. Idempotent — safely re-runnable.
- **Changes**: Creates audit backup tables **`public._freeze_crew_lead_jobs_backup`** and **`public._freeze_crew_lead_bids_backup`** via `CREATE TABLE IF NOT EXISTS … AS SELECT …` and snapshots every follower row before mutating; the tables are unprivileged (no RLS enabled, no grants to `authenticated` / `anon`), so only the migration owner / service role can read them. The materialization itself is a single `UPDATE … FROM followers LEFT JOIN leads …` per table: for each `people_crew_jobs` follower (`crew_lead_person_name IS NOT NULL`), resolves the lead on `(work_date, person_name = crew_lead_person_name)` and writes `job_assignments = COALESCE(l.job_assignments, '[]'::jsonb)` (orphans collapse to `'[]'`); mirror for `people_crew_bids` / `bid_assignments`. Same statement nulls out `crew_lead_person_name` on every updated row. A `DO $$ … RAISE EXCEPTION IF count > 0` guard at the end rolls back the transaction if any follower rows are left, and column `COMMENT`s are updated to mark `crew_lead_person_name` deprecated.
- **Impact**: Pre-flight audit captured **116** job follower rows and **29** bid follower rows; post-migration `SELECT COUNT(*) WHERE crew_lead_person_name IS NOT NULL` returns **0** on both tables. **`people_crew_jobs.crew_lead_person_name`** and **`people_crew_bids.crew_lead_person_name`** are now **always `NULL`**. Downstream readers stopped consulting the column in **v2.538** (see paired migration above). A future migration may drop the columns once any external consumers are updated. `RECENT_FEATURES.md` **v2.538**. Applied via Supabase MCP `apply_migration` + `supabase migration repair --status applied 20260516154601 --linked`.
- **Category**: People / Crew Jobs / Data freeze

#### May 15, 2026

**`20260515233801_pay_staff_remove_not_coming_in_for_user_day.sql`**
- **Purpose**: **`pay_staff_remove_not_coming_in_for_user_day(p_user_id uuid, p_work_date date)`** — **`SECURITY DEFINER`** RPC for the **Schedule Dispatch** *Undo Not coming in* flow. Symmetric to **`pay_staff_bulk_insert_user_time_off`** with the **same authz gate** (`is_dev` / `is_pay_approved_master` / `is_assistant_of_pay_approved_master` / `is_assistant`) and **per-target check** (`salary_schedule_staff_or_self_target`).
- **Changes**: Tightly scoped DELETE — only rows where `user_id = p_user_id AND start_date = p_work_date AND end_date = p_work_date AND kind = 'unpaid' AND note = 'Not coming in'` (so PTO and other variants are intentionally untouchable through this path). After delete, runs `sync_salary_clock_sessions_for_user_day(p_user_id, p_work_date)` when `p_work_date = (timezone('America/Denver', now()))::date` so any salary session that was hidden by the time-off entry comes back. Returns JSONB `{ ok, deleted, sync_warning? }` on success / `{ ok:false, message }` on bad args. `REVOKE ALL FROM PUBLIC; GRANT EXECUTE TO authenticated, service_role`.
- **Impact**: **[`ScheduleDispatchUndoNotComingInModal.tsx`](../src/components/schedule/ScheduleDispatchUndoNotComingInModal.tsx)** + **[`removeNotComingInForUserAsStaff`](../src/lib/notComingInTimeOff.ts)** + cell-chip click in **[`ScheduleDispatchHubPage.tsx`](../src/components/schedule/ScheduleDispatchHubPage.tsx)** / **[`ScheduleDispatchJobWeek.tsx`](../src/components/schedule/ScheduleDispatchJobWeek.tsx)**. Table-level RLS DELETE policy on `user_time_off` stays self-only — staff use this RPC, never a direct delete. **`RECENT_FEATURES.md`** **v2.535**. `npm run gen-types:linked` after apply.
- **Category**: Schedule Dispatch / People / Time off / SECURITY DEFINER RPCs

**`20260515102040_bid_estimators_tab.sql`**
- **Purpose**: **Bids → Estimators tab** (`?tab=estimators`, viewable by **all roles**). Creates:
  - **`bid_estimators_extra_users(user_id PK → public.users, added_at, added_by)`** — org-wide augmentation list for the estimators column set. RLS: authenticated read; **dev / master_technician / assistant** insert/delete (inline role check, not `is_dev_or_master_or_assistant()` which now also matches `primary`).
  - **`list_bid_estimators_window_hours(p_user_ids UUID[], p_start_date DATE, p_end_date DATE)`** **SECURITY DEFINER STABLE** → `(user_id, bid_id, work_date, hours NUMERIC)` per-day decimal hours per (user, bid). Filters: **`bid_id IS NOT NULL`**, **`rejected_at IS NULL`**, **`revoked_at IS NULL`**, window-bounded, clamped `COALESCE(clocked_out_at, now())`.
  - **`list_bid_estimators_all_time_hours(p_bid_ids UUID[])`** **SECURITY DEFINER STABLE** → `(bid_id, hours NUMERIC)` lifetime team clock hours per bid (denominator for the per-day cell percentages). Same session filter semantics.
- **Impact**: **[`BidsEstimatorsTab.tsx`](../src/components/bids/BidsEstimatorsTab.tsx)** + **[`BidsEstimatorsExtraUsersModal.tsx`](../src/components/bids/BidsEstimatorsExtraUsersModal.tsx)**; pure helpers **[`bidEstimatorsTab.ts`](../src/lib/bidEstimatorsTab.ts)** (14 tests). **[`Bids.tsx`](../src/pages/Bids.tsx)** wires the tab right of **Bid Costs** in all four primary-tab layout branches. **[`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.531**. `npm run gen-types:linked` after apply.
- **Category**: Bids / Pivot / RLS / SECURITY DEFINER RPCs

#### May 11, 2026

**`20260511015410_bids_working_board_archive.sql`**
- **Purpose**: **`bids.working_board_archived_at`** / **`working_board_archived_by`** (soft-hide from Unsent/Working UI and clock quick picks; **`bid_working_board_placements`** unchanged). **`BEFORE INSERT OR UPDATE`** trigger clears archive when **`bid_date_sent`** is set or **`outcome`** is **`won`/`lost`/`started_or_complete`**. Partial index on **`working_board_archived_at`** where not null.
- **Impact**: **[`Bids.tsx`](../src/pages/Bids.tsx)**, **[`BidsWorkingBoard.tsx`](../src/components/bids/BidsWorkingBoard.tsx)**, **[`BidFormModal.tsx`](../src/components/bids/BidFormModal.tsx)** (**Archive from board** footer — **`RECENT_FEATURES.md`** **v2.518**), **[`BidWorkingBoardArchivedModal.tsx`](../src/components/bids/BidWorkingBoardArchivedModal.tsx)**, **[`fetchWorkingBoardClockBidPicks.ts`](../src/lib/fetchWorkingBoardClockBidPicks.ts)**; **`BIDS_SYSTEM.md`**, **`RECENT_FEATURES.md`** **v2.517** / **v2.518**. **`npm run gen-types:linked`** after **`db push`** (or sync **`database.ts`**).
- **Category**: Bids / schema

**`20260511012922_split_job_ledger_fixtures_to_new_job.sql`**
- **Purpose**: **`split_job_ledger_fixtures_to_new_job`** — **`SECURITY DEFINER`**, source **working** only; no invoices/payments/collect flow; validates fixture + session IDs; **cannot** move **all** fixtures; revenue for moved lines matches app extended Specific Work math; **`INSERT`** new **`jobs_ledger`**, **`UPDATE`** fixtures + optional **`clock_sessions`**, subtract revenue from source, copy **`jobs_ledger_team_members`**; **`GRANT EXECUTE`** **`authenticated`** on full signature (incl. default **`p_clock_session_ids`**).
- **Impact**: **[`JobsCombineSeparateModal.tsx`](../src/components/jobs/JobsCombineSeparateModal.tsx)**, **[`Jobs.tsx`](../src/pages/Jobs.tsx)** — Stages **Combine / Separate** control at the **right** end of the toolbar row (**`RECENT_FEATURES.md`** **v2.516**). **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Jobs / Billing / RPC

**`20260511011751_migrate_job_ledger_merge_target_revenue.sql`**
- **Purpose**: **`migrate_job_ledger_costs_and_delete`** — same repoint/merge/delete behavior as **`20270425120000`**, plus **`UPDATE`** target **`jobs_ledger.revenue`** **`+=`** source **`revenue`** (**`COALESCE`** both to 0) after team-member cleanup and before **`DELETE`** source **`jobs_ledger`**. **`COMMENT ON FUNCTION`** notes revenue merge.
- **Impact**: **[`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx)** migrate dialog + toast (**`RECENT_FEATURES.md`** **v2.515**). No RPC signature change; **`npm run gen-types:linked`** not required.
- **Category**: Jobs / Billing / RPC

#### May 10, 2026

**`20260510215603_quickfill_office_arriving_daily_checks.sql`**
- **Purpose**: **`quickfill_office_arriving_daily_checks`** — **PK** **`(item_id text, work_date)`**, **`checked_at`**, **`checked_by`** (default **`auth.uid()`** → **`users`**). **RLS**: **SELECT**/**INSERT**/**DELETE** for **`is_dev_or_master_or_assistant()`**; **INSERT** **`WITH CHECK`** **`checked_by = auth.uid()`**. **`supabase_realtime`** publication on the table. **`app_settings`**: replaces **`authenticated_update_quickfill_office_arriving_leaving_done`** with **`authenticated_update_quickfill_office_leaving_done`** (**`UPDATE`** only **`key = 'quickfill_office_leaving_done'`**; legacy **`quickfill_office_arriving_done`** row not client-updated).
- **Impact**: **[`QuickfillOfficeSection.tsx`](../src/components/quickfill/QuickfillOfficeSection.tsx)** — **Office Arriving** uses daily checks + **Realtime**; **Office Leaving** still JSON. **`ACCESS_CONTROL.md`**, **`RECENT_FEATURES.md`**. **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Quickfill / RLS / Realtime

**`20260510215023_quickfill_difficult_people_daily_checks.sql`**
- **Purpose**: **`quickfill_difficult_people_daily_checks`** — **PK** **`(item_id, work_date)`**, **`checked_at`**, **`checked_by`** (default **`auth.uid()`**). **RLS**: **SELECT**/**INSERT**/**DELETE** for **`is_dev_or_master_or_assistant()`**; **INSERT** **`WITH CHECK`** **`checked_by = auth.uid()`**. **Removes** from **`quickfill_difficult_people_items`**: **`completed_at`**, **`completed_by`**, completion **CHECK**, partial index, **`quickfill_difficult_people_items_non_dev_update_guard`** trigger/function; **UPDATE** on items **dev-only** (**`quickfill_difficult_people_items_update_dev`** replaces staff update policy).
- **Impact**: **[`QuickfillDifficultPeopleSection.tsx`](../src/components/quickfill/QuickfillDifficultPeopleSection.tsx)** — per–company-day checkboxes (**`denverCalendarDayKey`**); **`ACCESS_CONTROL.md`**, **`RECENT_FEATURES.md`**. **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Quickfill / People / RLS

**`20260510213434_quickfill_difficult_people_items.sql`**
- **Purpose**: **`quickfill_difficult_people_items`** — org-wide Quickfill follow-ups (**`person_id`** → **`people`**, **`action_text`**, **`reason_text`**, **`created_by`**). *(Initial release added **`completed_*`** + non-dev completion trigger; those are **dropped** by **`20260510215023`** in favor of **`quickfill_difficult_people_daily_checks`**.)* **RLS**: **SELECT** **`is_dev_or_master_or_assistant()`**; **INSERT**/**DELETE** **`is_dev()`**; **UPDATE** **dev-only** after **`20260510215023`**.
- **Impact**: **[`QuickfillDifficultPeopleSection.tsx`](../src/components/quickfill/QuickfillDifficultPeopleSection.tsx)**, **[`Quickfill.tsx`](../src/pages/Quickfill.tsx)** **`difficult-people`** **`section_id`**; **`ACCESS_CONTROL.md`**, **`RECENT_FEATURES.md`**. **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Quickfill / People / RLS

#### May 5, 2026

**`20260505231245_list_mercury_drag_sort_label_assignment_counts.sql`**
- **Purpose**: Banking **Mercury** **Accounting** — **`list_mercury_drag_sort_label_assignment_counts()`** returns **`label_id`** + **`assignment_count`** from **`mercury_transaction_drag_sort_assignments`** (**`GROUP BY label_id`**). **`SECURITY INVOKER`** + assignments **SELECT RLS** (banking staff). Labels with zero assignments omit from result (UI treats missing as **0**).
- **Impact**: [`BankingMercuryAccountingTab.tsx`](../src/components/banking/BankingMercuryAccountingTab.tsx); [`AccountingRuleFormModal.tsx`](../src/components/banking/AccountingRuleFormModal.tsx) (**SearchableSelect** ordering). **`npm run gen-types:linked`** after **`db push`** if typings regenerated from remote.
- **Category**: Banking / Mercury / RPC

#### May 4, 2026

**`20260504040116_bulk_accounting_label_suggestions_rpcs.sql`**
- **Purpose**: Banking **Mercury** **Accounting** — **`bulk_approve_accounting_label_suggestions(p_items jsonb)`** (atomic upsert **`mercury_transaction_drag_sort_assignments`** + approve rows in **`mercury_accounting_label_suggestions`**, max **500** per call, banking-staff guard); **`bulk_insert_accounting_label_suggestions(p_rows jsonb)`** (bulk **`pending`** inserts with **`ON CONFLICT … WHERE (status = 'pending') DO NOTHING`**, max **2000** per call). **`SECURITY DEFINER`**, **`SET search_path = public`**, **`GRANT EXECUTE`** **`authenticated`** + **`service_role`**.
- **Impact**: [`BankingMercuryAccountingTab.tsx`](../src/components/banking/BankingMercuryAccountingTab.tsx) **Apply rules** / **Approve all** use RPCs + **`withSupabaseRetry`**; chunking on client when over cap. **`src/types/database.ts`** RPC typings after apply (**`npm run gen-types:linked`** preferred).
- **Category**: Banking / Mercury / RPC

**`20260504011219_mercury_accounting_label_rules_and_suggestions.sql`**
- **Purpose**: Banking **Mercury** **Accounting** tab — **`mercury_accounting_label_rules`** (named rules, **`label_id`** → **`mercury_drag_sort_labels`**, **`enabled`**, **`sort_order`**, **`criteria` jsonb** default **`{"v":1}`**, **`created_by`**); **`mercury_accounting_label_suggestions`** (queue: **`mercury_transaction_id`**, **`rule_id`**, **`suggested_label_id`**, **`status`** **`pending`/`approved`/`rejected`**, **`final_label_id`**, **`resolved_at`**, **`resolved_by`**). **Partial UNIQUE** one **`pending`** row per transaction; **`updated_at`** trigger on rules. **RLS**: banking staff **`dev`**, **`master_technician`**, **`assistant`** (same EXISTS pattern as Drag Sort org-wide tables).
- **Impact**: [`BankingMercuryAccountingTab.tsx`](../src/components/banking/BankingMercuryAccountingTab.tsx); [`accountingLabelRuleMatch.ts`](../src/lib/accountingLabelRuleMatch.ts) (**`resolveAccountingRuleAmountBounds`** — inclusive amount interval, **Min**/**Max** order normalization for **Test** / **Apply**; `accountingLabelRuleMatch.test.ts`; **`RECENT_FEATURES.md`** **v2.486**); [`Banking.tsx`](../src/pages/Banking.tsx) **`?tab=accounting`**; [`bankingDragSortStorage.ts`](../src/lib/bankingDragSortStorage.ts) per-tab hide-labeled key; shared ledger [`bankingMercuryDragSortLedger.tsx`](../src/components/banking/bankingMercuryDragSortLedger.tsx). **`npm run gen-types:linked`** after **`db push`**.
- **Category**: Banking / Mercury / RLS

#### May 2, 2026

**`20260502232908_mercury_transaction_org_notes.sql`**
- **Purpose**: Banking **Notes** panel — **organization-wide** scratch note per **`mercury_transactions`** row (**`mercury_transaction_org_notes`**, PK **`mercury_transaction_id`**, **`body`** ≤ **2000**, **`updated_by`**). **RLS** **SELECT** for **`dev`**, **`master_technician`**, **`assistant`**; **INSERT/UPDATE/DELETE** policies defined but **revoked** from **`authenticated`** on the table (writes via **`upsert_mercury_org_transaction_note`** **`SECURITY DEFINER`**, same role gate; empty body deletes).
- **Impact**: [`MercuryTxNotesDisclosure.tsx`](../src/components/banking/MercuryTxNotesDisclosure.tsx) (**Team note**); [`Banking.tsx`](../src/pages/Banking.tsx); [`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx); [`useMercuryOrgNotesByTxId.ts`](../src/hooks/useMercuryOrgNotesByTxId.ts); [`bankingMercuryNotesSubRowColSpan.ts`](../src/lib/bankingMercuryNotesSubRowColSpan.ts) (`bankingMercuryNotesSubRowColSpan.test.ts`); **`npm run gen-types:linked`** after **`db push`**. **UI** (`RECENT_FEATURES.md` → **v2.475**–**v2.480**): **Edit note** under **Amount**; default **read-only preview** (**v2.476**–**v2.477**); editor polish (**v2.478**); **notes-band grouping** + tight spacing + optional **Drag Sort** **bank \| note** preview (**v2.479**); **Counterparty**-aligned notes sub-row (**spacer `colSpan`** + content cell, symmetric inner padding — **v2.480**); no **Notes** column (**v2.475**).
- **Category**: Banking / Mercury / RLS / RPC

**`20260502224616_mercury_drag_sort_org_wide_labels.sql`**
- **Purpose**: Banking **Drag Sort** — **org-wide** labels and assignments: merge duplicate **`mercury_drag_sort_labels`** (by **`default_key`** for built-ins, by **`lower(trim(name))`** for custom) and duplicate **`mercury_transaction_drag_sort_assignments`** (latest **`assigned_at`** wins per transaction); drop **`user_id`** from labels and assignments; PK **`mercury_transaction_id`** only on assignments; partial **UNIQUE** **`(default_key)`** on labels; RLS for banking staff **without** per-row **`auth.uid()`** ownership; update built-in guard trigger (no **`user_id`**).
- **Impact**: [`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx), [`dragSortDefaultLabels.ts`](../src/lib/dragSortDefaultLabels.ts), [`src/types/database.ts`](../src/types/database.ts); **`ACCESS_CONTROL.md`**, **`GLOSSARY.md`**, **`PROJECT_DOCUMENTATION.md`**, **`AI_CONTEXT.md`**. Drops index **`20260502205309_mercury_drag_sort_assignments_user_tx_idx`** (obsolete).
- **Category**: Banking / Mercury / RLS

**`20260502225320_mercury_drag_sort_default_key_unique_not_partial.sql`**
- **Purpose**: Replace **partial** **`UNIQUE (default_key) WHERE default_key IS NOT NULL`** on **`mercury_drag_sort_labels`** with a **full** unique index on **`default_key`**. PostgREST **upsert** emits **`ON CONFLICT (default_key)`** without the partial predicate, so Postgres could not use **`20260502224616`**’s index — client **`ensureDragSortDefaultLabels`** failed and **`BankingMercuryDragSortTab`** cleared the list. Non-null duplicates still forbidden; multiple **`NULL`** **`default_key`** (custom labels) remain valid. Idempotent **INSERT** of built-in rows **`ON CONFLICT (default_key) DO NOTHING`** for orgs that ended up empty.
- **Impact**: [`dragSortDefaultLabels.ts`](../src/lib/dragSortDefaultLabels.ts) (still **`onConflict: 'default_key'`**); [`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx). **`src/types/database.ts`** usually unchanged.
- **Category**: Banking / Mercury (index + seed)

**`20260502202929_rename_drag_sort_rent_lease_builtin_names.sql`**
- **Purpose**: Banking **Drag Sort** — rename two built-in **`default_key`** rows that shared **"Rent or Lease"**: **`rent_lease_20a`** → **Equipment Lease**, **`rent_lease_20b`** → **Property Lease**. Temporarily disables **`mercury_drag_sort_labels_guard_system_fields_trg`** for the **UPDATE** only.
- **Impact**: [`dragSortDefaultLabels.ts`](../src/lib/dragSortDefaultLabels.ts) (seed catalog match); **`RECENT_FEATURES.md`** **v2.473**
- **Category**: Banking / Mercury (data)

**`20260502205309_mercury_drag_sort_assignments_user_tx_idx.sql`**
- **Purpose**: Index **`mercury_transaction_drag_sort_assignments (user_id, mercury_transaction_id)`** for faster per-user assignment scans (Drag Sort single-query load).
- **Impact**: Performance only; no **`database.ts`** change required.
- **Category**: Banking / Mercury (index)

**`20260502193138_mercury_drag_sort_label_system_defaults.sql`**
- **Purpose**: Banking **Drag Sort** — **`is_system_default`** + **`default_key`** on **`mercury_drag_sort_labels`**; **UNIQUE** **`(user_id, default_key)`** for idempotent built-in labels; **trigger** blocks edits to name / line / description on built-ins. App seeds **Schedule C–style** defaults per user via [`dragSortDefaultLabels.ts`](../src/lib/dragSortDefaultLabels.ts).
- **Impact**: [`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx); **`npm run gen-types:linked`** after **`db push`**
- **Category**: Banking / Mercury

**`20260502191955_mercury_drag_sort_labels_schedule_c.sql`**
- **Purpose**: Banking **Drag Sort** — add **`schedule_c_line`** (optional short text, max **32**) and **`description`** (optional, max **2000**) on **`mercury_drag_sort_labels`**. **RLS** unchanged.
- **Impact**: [`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx); **`npm run gen-types:linked`** after **`db push`**
- **Category**: Banking / Mercury

**`20260502183057_mercury_drag_sort_labels.sql`**
- **Purpose**: Banking **Mercury** **Drag Sort** tab — **`mercury_drag_sort_labels`** (per-user label names + **`sort_order`**) and **`mercury_transaction_drag_sort_assignments`** (composite PK **`(mercury_transaction_id, user_id)`**, FK to label; **ON DELETE CASCADE** from **`mercury_transactions`** and labels). **RLS**: **SELECT/INSERT/UPDATE/DELETE** for **`authenticated`** when **`user_id = auth.uid()`** and **`users.role`** ∈ **`dev`**, **`master_technician`**, **`assistant`** (same gate as other Banking staff mutations).
- **Impact**: [`BankingMercuryDragSortTab.tsx`](../src/components/banking/BankingMercuryDragSortTab.tsx); [`Banking.tsx`](../src/pages/Banking.tsx) **`?tab=drag_sort`**; **`RECENT_FEATURES.md`** **v2.467**; **`PROJECT_DOCUMENTATION.md`** §15; **`ACCESS_CONTROL.md`** Banking row; **`npm run gen-types:linked`** after **`db push`**
- **Category**: Banking / Mercury / RLS

**`20260502070926_contract_tables_assistant_no_delete.sql`**
- **Purpose**: **People → Contracts** — plain **`assistant`** must not **DELETE** from **`contract_templates`**, **`contract_template_documents`**, **`person_contract_assignments`**, or **`person_contract_documents`**. Replaces legacy **`FOR ALL`** policies (**`20260322140000_contracts_rls_all_masters.sql`**) with separate **SELECT** / **INSERT** / **UPDATE** / **DELETE** policies: **DELETE** uses the same role bundle **without** **`is_assistant()`** (**`is_dev()`**, **`is_pay_approved_master()`**, **`is_master_or_dev()`**, **`is_assistant_of_pay_approved_master()`** only).
- **Impact**: **[`RECENT_FEATURES.md`](RECENT_FEATURES.md)** **v2.464**; client **`canDeletePeopleContracts`** + **`ContractBookModal`** **`canDeleteLibraryEntries`**; **`ACCESS_CONTROL.md`** / **`PROJECT_DOCUMENTATION.md`**. Regenerate **`src/types/database.ts`** only if introspection policies matter for your workflow (usually unchanged).
- **Category**: People / Contracts / RLS

#### May 1, 2026

**`20260501205038_fix_checklist_items_rls_recursion.sql`**
- **Purpose**: Eliminate **infinite recursion** between **`checklist_items`** SELECT (assignee **`EXISTS`**) and **`checklist_item_assignees`** / **`checklist_instance_assignees`** policies that subqueried **`checklist_items`** under RLS for **`can_define_task_style_checklist_items()`** callers (e.g. **estimator** saving header **Task** from **Bids**).
- **Changes**: **`checklist_item_created_by_auth_user(uuid)`**, **`checklist_instance_parent_item_created_by_auth_user(uuid)`** — **`SECURITY DEFINER`**, **`SET row_security = off`**, narrow ownership checks; recreate affected **`checklist_items`** SELECT (creator branch before assignee **`EXISTS`**), junction policies, **`checklist_instances`** SELECT/INSERT creator branches; **`GRANT EXECUTE`** **`authenticated`**, **`service_role`**
- **Impact**: **[`RECENT_FEATURES.md`](RECENT_FEATURES.md)** **v2.450**; regenerate **`src/types/database.ts`** when linked schema includes this migration
- **Category**: Checklist / RLS

**`20260501030427_remove_jobs_ledger_payment_and_reconcile.sql`**
- **Purpose**: **`remove_jobs_ledger_payment_and_reconcile(p_payment_id uuid)`** — `SECURITY DEFINER` RPC deletes one **`jobs_ledger_payments`** row, recomputes **`jobs_ledger.payments_made`**, reconciles **`jobs_ledger_invoices`** **`paid`/`billed`** from remaining invoice-linked amounts (ε **`0.0001`**), may move **`jobs_ledger`** **`paid`→`billed`** via **`update_job_status`** when revenue exceeds payments; **rejects** payments tied to **Stripe-hosted** invoices (**`stripe_invoice_id`** non-empty). Roles: **`dev`**, **`master_technician`**, **`assistant`**, **`primary`** with same job-access pattern as other billing RPCs. Frees Mercury allocation capacity when the row had **`mercury_transaction_id`**.
- **Impact**: [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx) **Unlink and remove** (Mercury) + persisted non-Stripe manual removal path; **`RECENT_FEATURES.md`** **v2.436**; **`npm run gen-types:linked`** picks up **`remove_jobs_ledger_payment_and_reconcile`** in **`src/types/database.ts`** once linked schema includes this migration.
- **Category**: Jobs / Billing / RPC

### April 2026

#### April 30, 2026

**`20260430213314_estimates_accept_notify_user_ids.sql`**
- **Purpose**: **`estimates.accept_notify_user_ids`** (`uuid[]`, nullable) — staff to email after **`sent` → `customer_accepted`** (Edge **`accept-estimate`** + **`estimate_accept_notify_filter_eligible_user_ids`**); draft-editable only; post-accept frozen with other estimate fields per **`estimates_protect_after_accept`**.
- **Impact**: [`Estimates.tsx`](../src/pages/Estimates.tsx) **Email when customer accepts**; [`EDGE_FUNCTIONS.md`](EDGE_FUNCTIONS.md) **accept-estimate**; **`PROJECT_DOCUMENTATION.md`** (Estimates); **`RECENT_FEATURES.md`** **v2.434** (UI: notify me + searchable **Also notify**, role-grouped options, default **`NULL`** → self + all **`master_technician`** on load).
- **Category**: Estimates / Email / RLS

**`20260430205318_search_jobs_ledger_service_type_name.sql`**
- **Purpose**: **`search_jobs_ledger`** **`RETURNS TABLE`** adds **`service_type_name`** via **`LEFT JOIN public.service_types`** (canonical trade name for UI pills).
- **Impact**: Unified job/bid search surfaces ([`unifiedJobBidSearch.ts`](../src/utils/unifiedJobBidSearch.ts), Clock In, Layout header search, strip assign, Dispatch/Estimator modals, People Hours audit); regenerate **`src/types/database.ts`**
- **Category**: Jobs / Search RPC

**`20260430203800_restore_pct_complete_on_jobs_ledger_detail_rpcs.sql`**
- **Purpose**: Restore **`pct_complete`** on **`get_jobs_ledger_by_ids`**, **`get_jobs_ledger_by_ids_paid_only`**, **`get_jobs_ledger_by_hcp_numbers`**, **`get_jobs_ledger_by_hcp_numbers_paid_only`** alongside **`service_type_id`** (regression fix after ledger-prefix RPC work).
- **Impact**: [`People.tsx`](../src/pages/People.tsx), job/bid label flows that use those RPCs; regenerate **`src/types/database.ts`**
- **Category**: Jobs / RPC

**`20260430202750_crew_rpcs_service_type_id_for_ledger_prefixes.sql`**
- **Purpose**: Add **`service_type_id`** to job/crew-related RPC result sets where needed for **trade-specific** ledger display prefixes.
- **Impact**: Client formatters keyed by **`service_type_id`** ([`ledgerDisplayPrefixes.ts`](../src/lib/ledgerDisplayPrefixes.ts)); stages/crew loads
- **Category**: Jobs / Bids / RPC

**`20260430201832_service_types_ledger_display_prefixes.sql`**
- **Purpose**: **`service_types.ledger_job_prefix`**, **`ledger_bid_prefix`** (nullable); backfill **Plumbing** `JP`/`BP`, **Electrical** `JE`/`BE`, **HVAC** `JH`/`BH`; replace **`search_jobs_ledger`** (returns **`service_type_id`**, prefix-aware HCP match) and **`search_bids_for_clock`** (returns **`service_type_id`**, prefix-aware bid match).
- **Impact**: [`Settings.tsx`](../src/pages/Settings.tsx) Service types modal; [`unifiedJobBidSearch.ts`](../src/utils/unifiedJobBidSearch.ts), Clock In, Jobs, Bids, Documents, My Time, Edge **`notify-dispatch-request`** / **`notify-estimator-request`**; **`PROJECT_DOCUMENTATION.md`**, **`GLOSSARY.md`**, **`RECENT_FEATURES.md`** **v2.432**
- **Category**: Settings / service_types / Search RPC / RLS unchanged

**`20260430071645_recurring_job_report_include_costs.sql`**
- **Purpose**: Per-recipient **`include_costs`** on **`recurring_job_report_schedule_recipients`** — when true, recurring digest emails add a **Cost** column (**hours × people_pay_config.hourly_wage** matched on **`trim(users.name)` = `person_name`**); missing wage renders **—**.
- **Impact**: **`recurringJobReportCore`**, **`recurring-job-report-preview`** / **`test-send`** (**`include_costs`** body) / **`dispatch`** (**`select include_costs`**); **[`RecurringEmailReportsModal.tsx`](../src/components/jobs/RecurringDigestsPanel.tsx)**; **`EDGE_FUNCTIONS.md`**, **`RECENT_FEATURES.md`**, **`AGENTS.md`**, **`AI_CONTEXT.md`**, **`PROJECT_DOCUMENTATION.md`**, **`ACCESS_CONTROL.md`**
- **Category**: Jobs / Reports / Email

**`20260430064919_recurring_job_report_activity_scope_last_week.sql`**
- **Purpose**: **`calendar_last_week`** on **`recurring_job_report_schedule_recipients.activity_scope`**; **`reporting_window_calendar_week_prior_to_anchor`** (Sun–Sat week **before** the week containing anchor; **`reporting_date`** = that week’s Sunday for dispatch dedup).
- **Impact**: **`recurringJobReportCore`**, **`recurring-job-report-*`**; [`RecurringEmailReportsModal.tsx`](../src/components/jobs/RecurringDigestsPanel.tsx)
- **Category**: Jobs / Reports / Email / RPC

**`20260430063059_recurring_job_report_activity_scope_crew_filter.sql`**
- **Purpose**: Recipient columns **`activity_scope`** (`calendar_yesterday` \| `calendar_today` \| `calendar_week`) and **`crew_filter`** (`all_users` \| `my_team`); **drop **`job_scope`**; backfill from legacy **`job_scope`**; **`reporting_window_calendar_civil_day`**; extend **`reporting_window_for_recurring_job_email`** so **`calendar_yesterday`** matches **`prior_calendar_day`** (day before anchor).
- **Impact**: **`recurringJobReportCore`**, **`recurring-job-report-preview`**, **`recurring-job-report-test-send`**, **`recurring-job-report-dispatch`**, **[`RecurringEmailReportsModal.tsx`](../src/components/jobs/RecurringDigestsPanel.tsx)**; **`EDGE_FUNCTIONS.md`**, **`RECENT_FEATURES.md`**
- **Category**: Jobs / Reports / Email / RPC

**`20260430060716_recurring_job_report_recipient_job_scopes_schedule.sql`**
- **Purpose**: Recipient **`job_scope`** — `member_jobs_only`, `schedule_today`, `schedule_yesterday`, `schedule_this_week` (**drop `all_jobs`**; existing rows migrated to **`member_jobs_only`**); **`reporting_window_calendar_week_containing_anchor`**, optional **`p_anchor_date`** on **`reporting_window_for_recurring_job_email`** for preview anchoring; **`dispatch_log.reporting_date`** comment (week Sunday dedup for weekly scope).
- **Impact**: Edge **`recurringJobReportCore`**, **`recurring-job-report-*`**; [`RecurringEmailReportsModal.tsx`](../src/components/jobs/RecurringDigestsPanel.tsx)
- **Category**: Jobs / Reports / Email

**`20260430054614_recurring_job_report_schedules.sql`**
- **Purpose**: **Recurring Email Reports (Jobs)** — `recurring_job_report_schedules`, `recurring_job_report_schedule_recipients`, `recurring_job_report_dispatch_log`; RLS dev/master/assistant for schedule scope master; trigger for `days_of_week` 0–6; **`user_can_manage_recurring_job_report_scope`**, **`reporting_window_for_recurring_job_email`**; pg_cron **`recurring-job-report-dispatch`** (`*/15`) via `PROJECT_URL` / `CRON_SECRET` vault secrets
- **Impact**: Edge **`recurring-job-report-preview`**, **`recurring-job-report-test-send`**, **`recurring-job-report-dispatch`**; [`RecurringEmailReportsModal.tsx`](../src/components/jobs/RecurringDigestsPanel.tsx), [`Jobs.tsx`](../src/pages/Jobs.tsx) Reports tab
- **Category**: Jobs / Reports / Email / Cron / RLS

#### April 20, 2026

**`20260420234856_person_contract_documents_dashboard_prompt_after_clock_in.sql`**
- **Purpose**: **Dashboard post–clock-in contract reminder** — **`person_contract_documents.dashboard_prompt_after_clock_in`** (staff-set); RPC **`list_my_contract_dashboard_prompts()`** returns unsigned flagged rows for the current user (roster **email** + **name** or **`users.name`** match).
- **Changes**: **`ALTER TABLE person_contract_documents`**; **`CREATE FUNCTION list_my_contract_dashboard_prompts`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx), [`Dashboard.tsx`](../src/pages/Dashboard.tsx), Edge **`get-contract-signing-link-for-self`**; **`RECENT_FEATURES.md`** v2.364
- **Category**: People / Contracts / RPC / Dashboard

**`20260420220523_revert_stripe_oob_invoice_payment.sql`**
- **Purpose**: **Undo Stripe out-of-band** — **`revert_stripe_oob_invoice_payment`** removes **`jobs_ledger_payments`** for the invoice, sets invoice **billed**, recomputes **`payments_made`**, **`paid`→`billed`** via **`update_job_status`** when needed, audit **`stripe_oob_payment_reverts`**, resets **`job_collect_payment_flows`** from **`terminal_completed`** to **`approved_for_terminal`** when **`stripe_invoice_id`** matches.
- **Changes**: **`CREATE TABLE stripe_oob_payment_reverts`** + RLS; **`CREATE FUNCTION revert_stripe_oob_invoice_payment`**
- **Impact**: Edge **`reverse-stripe-invoice-out-of-band-payment`**, [`HostedStripeBillPanel.tsx`](../src/components/jobs/HostedStripeBillPanel.tsx); **`RECENT_FEATURES.md`** v2.362; client refresh after unwind (**`onAfterOobUnwindSuccess`**, **`JobFormModal`** **`refreshEditingJobAndHydratePayments`**) — v2.363
- **Category**: Jobs / Billing / Stripe / RPC

**`20260420164136_person_contract_documents_signing_and_content.sql`**
- **Purpose**: **People → Contracts** — inline **`signing_body_html`**, **`canonical_document_url`**, public signing token fields, signer audit columns, and private Storage bucket **`contract-signer-signatures`** (staff SELECT policy) for digital signing (parallels Estimates acceptance flow).
- **Changes**: **`ALTER TABLE person_contract_documents`**; **`INSERT`** **`storage.buckets`**; **`CREATE POLICY`** **`contract_signer_signatures_select`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx), [`ContractAccept.tsx`](../src/pages/ContractAccept.tsx), Edge **`get-contract-for-signer`**, **`accept-contract`**, **`send-contract-for-signature`**; **`RECENT_FEATURES.md`** v2.346
- **Category**: People / Contracts / Storage / Edge

**`20260420175612_contract_template_documents_book_body_and_tags.sql`**
- **Purpose**: **Contract Book** — **`contract_template_documents.book_body_html`** (nullable library body) and **`tags`** (**`TEXT[]`**, default **`{}`**) for staff-managed default text and labels per template document row.
- **Changes**: **`ALTER TABLE contract_template_documents`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx), [`ContractBookModal.tsx`](../src/components/contracts/ContractBookModal.tsx); **`RECENT_FEATURES.md`** v2.351
- **Category**: People / Contracts

#### April 21, 2026

**`20260421015435_contract_body_book_and_signing_format.sql`**
- **Purpose**: **Contract body format** — **`contract_template_documents.book_body_format`** and **`person_contract_documents.signing_body_format`** (`html`|`plain`, default **`html`**) so staff can store plain text without HTML parsing on public/staff previews.
- **Changes**: **`ALTER TABLE`** both tables + **`CHECK`** constraints
- **Impact**: [`ContractBookModal.tsx`](../src/components/contracts/ContractBookModal.tsx), [`People.tsx`](../src/pages/People.tsx), [`ContractAccept.tsx`](../src/pages/ContractAccept.tsx), [`PersonContractSignedRecordModal.tsx`](../src/components/contracts/PersonContractSignedRecordModal.tsx), Edge **`get-contract-for-signer`**
- **Category**: People / Contracts

**`20260421025157_contract_body_format_allow_markdown.sql`**
- **Purpose**: Extend **`book_body_format`** / **`signing_body_format`** **`CHECK`** to allow **`markdown`** (stored source in `*_body_html` columns; client renders MD→HTML→sanitize).
- **Changes**: **`DROP CONSTRAINT`** / **`ADD CONSTRAINT`** on both tables; **`COMMENT ON COLUMN`**
- **Impact**: [`contractBodyFormat.ts`](../src/lib/contractBodyFormat.ts), [`ContractBodyDisplay.tsx`](../src/components/contracts/ContractBodyDisplay.tsx), contract UI toggles
- **Category**: People / Contracts

**`20260421044527_update_contract_book_entry.sql`**
- **Purpose**: **`update_contract_book_entry`** — atomic **Contract Book** save (library **`book_body_*`**, **`tags`**) plus optional **document name** rename that cascades to matching **`person_contract_documents`** for template assignees.
- **Changes**: **`CREATE OR REPLACE FUNCTION`** **`update_contract_book_entry`** (initial signature without **`canonical_document_url`**)
- **Impact**: [`ContractBookModal.tsx`](../src/components/contracts/ContractBookModal.tsx); superseded by later migrations extending the RPC
- **Category**: People / Contracts / RPC

**`20260421051202_contract_template_documents_canonical_url.sql`**
- **Purpose**: **`contract_template_documents.canonical_document_url`** (optional authoritative Doc/PDF link per library row); RPC signature gains **`p_canonical_document_url`**.
- **Changes**: **`ALTER TABLE`**; **`DROP FUNCTION`** / **`CREATE OR REPLACE`** **`update_contract_book_entry`**
- **Impact**: [`ContractBookModal.tsx`](../src/components/contracts/ContractBookModal.tsx), [`People.tsx`](../src/pages/People.tsx)
- **Category**: People / Contracts / RPC

**`20260421052041_contract_template_documents_updated_at.sql`**
- **Purpose**: **`contract_template_documents.updated_at`** (not null, default now) + **`BEFORE UPDATE`** trigger — drives **Applied version** “latest library row” logic when **`applied_contract_template_document_id`** is null.
- **Changes**: **`ALTER TABLE`**; **`CREATE TRIGGER`** **`update_contract_template_documents_updated_at`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx) (Applied version display)
- **Category**: People / Contracts

**`20260421053133_update_contract_book_entry_sync_signing_to_assignees.sql`**
- **Purpose**: On **Contract Book** save, push library body + canonical URL into **`person_contract_documents`** for all template assignees (bulk sync to signer-facing rows).
- **Changes**: **`CREATE OR REPLACE`** **`update_contract_book_entry`**
- **Impact**: Superseded by **`20260421053919`** (revert — per-assignee signing copies must not be bulk-overwritten)
- **Category**: People / Contracts / RPC

**`20260421053919_revert_update_contract_book_entry_person_signing_sync.sql`**
- **Purpose**: **Revert** bulk sync from book save — person signing text is edited per assignee; **`update_contract_book_entry`** updates library + renames person rows on name change only (no mass **`UPDATE`** of signing fields). **Supersedes** the behavior introduced in **`20260421053133`**.
- **Changes**: **`CREATE OR REPLACE`** **`update_contract_book_entry`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx), [`ContractBookModal.tsx`](../src/components/contracts/ContractBookModal.tsx)
- **Category**: People / Contracts / RPC

**`20260421054257_applied_contract_template_document_id.sql`**
- **Purpose**: **`person_contract_documents.applied_contract_template_document_id`** — optional FK pin to **`contract_template_documents`** for **Applied version** display; **`NULL`** = use max **`contract_template_documents.updated_at`** among assigned templates’ rows with the same **`document_name`**.
- **Changes**: **`ALTER TABLE`** **`ADD COLUMN`** **`REFERENCES`** **`contract_template_documents`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx)
- **Category**: People / Contracts

**`20260421055733_contract_lineage_versions.sql`**
- **Purpose**: **Versioned** person contracts: **`contract_lineage_id`**, **`lineage_version`**, **`supersedes_person_contract_document_id`**; **`create_pending_contract_versions_after_book_save`** inserts a new **`unsent`** row when the latest row in a lineage is **`signed`** and **Contract Book** saved; **`update_contract_book_entry`** calls it after updating the library row.
- **Changes**: **`ALTER TABLE`** / **`DROP CONSTRAINT`** / indexes; **`CREATE OR REPLACE`** **`create_pending_contract_versions_after_book_save`**, **`update_contract_book_entry`**
- **Impact**: [`People.tsx`](../src/pages/People.tsx); **`RECENT_FEATURES.md`** v2.365
- **Category**: People / Contracts / RPC

**`20260419180746_collect_payment_complete_on_invoice_paid.sql`**
- **Purpose**: **Hosted invoice collect payment** — **`complete_job_collect_payment_flow_for_invoice(p_stripe_invoice_id)`** sets **`job_collect_payment_flows`** to **`terminal_completed`** when **`invoice.paid`** matches **`approved_for_terminal`** (**service role**). **`get_collect_payment_certify_payload`** adds **`collect_invoice`** JSON (**billed** **`jobs_ledger_invoices`** row linked from flow: **`hosted_invoice_url`**, **`stripe_invoice_id`**).
- **Changes**: **`CREATE OR REPLACE`** RPCs; **`REVOKE`/`GRANT`** on **`complete_job_collect_payment_flow_for_invoice`**
- **Impact**: [`stripe-webhook`](../supabase/functions/stripe-webhook/index.ts), [`CollectPaymentModal.tsx`](../src/components/jobs/CollectPaymentModal.tsx); **`RECENT_FEATURES.md`** v2.344
- **Category**: Jobs / Billing / Stripe / RPC

**`20260419183243_collect_payment_certify_payload_customer_email.sql`**
- **Purpose**: Certify payload includes **`billing_customer`** (**email** / **name** from **`jobs_ledger`** + **`customers`**) for Step 3 display and **`update-collect-payment-stripe-customer-email`** alignment.
- **Changes**: **`CREATE OR REPLACE`** **`get_collect_payment_certify_payload`**
- **Impact**: [`CollectPaymentModal.tsx`](../src/components/jobs/CollectPaymentModal.tsx); **`RECENT_FEATURES.md`** v2.344
- **Category**: Jobs / RPC

**`20260419201229_collect_payment_return_to_dispatch.sql`**
- **Purpose**: **`return_collect_payment_to_dispatch(p_job_id, p_note)`** — subcontractor moves flow from **`approved_for_terminal`** back to **`pending_dispatch`** with a note; **`certify_mode`** **`returned_from_terminal`** on **`job_collect_payment_flows`**.
- **Changes**: **`ALTER`** **`job_collect_payment_flows_certify_mode_check`**; **`CREATE OR REPLACE`** RPC
- **Impact**: [`CollectPaymentModal.tsx`](../src/components/jobs/CollectPaymentModal.tsx); **`RECENT_FEATURES.md`** v2.344
- **Category**: Jobs / RPC

**`20260419202031_collect_payment_return_set_initiated_by.sql`**
- **Purpose**: **`return_collect_payment_to_dispatch`** sets **`initiated_by_user_id`** to the subcontractor returning the job (queue display).
- **Changes**: **`CREATE OR REPLACE`** **`return_collect_payment_to_dispatch`**
- **Impact**: [`DashboardFieldCollectPaymentQueue.tsx`](../src/components/dashboard/DashboardFieldCollectPaymentQueue.tsx); **`RECENT_FEATURES.md`** v2.344
- **Category**: Jobs / RPC

**`20260419223818_jobs_ledger_invoices_supabase_realtime.sql`**
- **Purpose**: Add **`jobs_ledger_invoices`** to **`supabase_realtime`** publication so the field queue can refresh when invoice rows change (e.g. **`hosted_invoice_url`**, **`stripe_invoice_status`**) without relying on **`job_collect_payment_flows`** updates alone.
- **Changes**: **`ALTER PUBLICATION supabase_realtime ADD TABLE`** (idempotent **`DO`** block)
- **Impact**: [`DashboardFieldCollectPaymentQueue.tsx`](../src/components/dashboard/DashboardFieldCollectPaymentQueue.tsx); **`RECENT_FEATURES.md`** v2.344
- **Category**: Jobs / Realtime

**`20260419231724_collect_payment_payload_invoice_sent_at.sql`**
- **Purpose**: **`collect_invoice`** in **`get_collect_payment_certify_payload`** includes **`sent_to_customer_at`** for Step 3 (“invoice emailed” UX).
- **Changes**: **`CREATE OR REPLACE`** **`get_collect_payment_certify_payload`**
- **Impact**: [`CollectPaymentModal.tsx`](../src/components/jobs/CollectPaymentModal.tsx); **`RECENT_FEATURES.md`** v2.344
- **Category**: Jobs / RPC

#### April 20, 2026

**`20260420021701_job_book_entries_collect_payment.sql`**
- **Purpose**: **Job Book** — org-wide catalog **`job_book_entries`** (**Work** / **Cost** / optional **`service_type_id`**) used on **Collect Payment** Step 1 (and in **Settings** / **Jobs** for maintenance). **RLS**: **SELECT** for all **`authenticated`**; **INSERT/UPDATE/DELETE** for **`dev`**, **`master_technician`**, **`assistant`** only. **`add_collect_payment_fixture_from_job_book`**: **subcontractor** on RTB team job inserts one **`jobs_ledger_fixtures`** row and syncs **`jobs_ledger.revenue`**. **`get_collect_payment_certify_payload`** adds **`job_service_type_id`** (from linked **`bids.service_type_id`**) for client-side catalog filtering.
- **Changes**: **`CREATE TABLE`** **`job_book_entries`**; RLS policies; **`CREATE OR REPLACE`** **`get_collect_payment_certify_payload`**; **`CREATE`** **`add_collect_payment_fixture_from_job_book`** + **`GRANT`**
- **Impact**: [`CollectPaymentModal.tsx`](../src/components/jobs/CollectPaymentModal.tsx), [`JobBookSettingsSection.tsx`](../src/components/settings/JobBookSettingsSection.tsx), [`JobBookEditorPanel.tsx`](../src/components/settings/JobBookEditorPanel.tsx), [`JobBookModal.tsx`](../src/components/jobs/JobBookModal.tsx), [`Settings.tsx`](../src/pages/Settings.tsx); **`RECENT_FEATURES.md`** (v2.342 catalog, v2.343 Step 1 UX); **`ACCESS_CONTROL.md`**
- **Category**: Jobs / Collect Payment / Settings / RLS / RPC

**`20260420051645_pay_stub_additional_lines_source_clock_session.sql`**
- **Purpose**: Link **`pay_stub_additional_lines`** to an originating **`clock_sessions`** row (for example **prevailing wage** top-up). **Partial unique index** on **`(pay_stub_id, source_clock_session_id)`** when **`source_clock_session_id`** is not null.
- **Changes**: **`ALTER TABLE`** **`ADD COLUMN`** **`source_clock_session_id`** **`REFERENCES`** **`clock_sessions(id)`** **`ON DELETE SET NULL`**; **`CREATE UNIQUE INDEX`** **`pay_stub_additional_lines_stub_session_uniq`**
- **Impact**: [`PayStubAdditionalModal.tsx`](../src/components/pay/PayStubAdditionalModal.tsx), [`payStubPrevailingWageLine.ts`](../src/lib/payStubPrevailingWageLine.ts); **`RECENT_FEATURES.md`** v2.345
- **Category**: People / Payroll / RLS (column only; RLS unchanged)

#### April 19, 2026

**`20260419230155_update_job_status_cancel_collect_payment_flow.sql`**
- **Purpose**: **Ready to Bill → Working** (**`update_job_status`**) also **cancels** an in-progress **`job_collect_payment_flows`** row when **`status IN ('draft','pending_dispatch','approved_for_terminal')`** (sets **`cancelled`**, clears dispatch/terminal fields). Return JSON adds **`cancelled_collect_payment_flows`** count.
- **Changes**: **`CREATE OR REPLACE FUNCTION`** **`update_job_status`**
- **Impact**: [`Dashboard.tsx`](../src/pages/Dashboard.tsx), [`Jobs.tsx`](../src/pages/Jobs.tsx) send-back UX; field queue no longer shows **`pending_dispatch`** for that job; **`RECENT_FEATURES.md`** v2.340
- **Category**: Jobs / Billing / RPC

**`20260419161731_job_collect_payment_flows.sql`**
- **Purpose**: **Subcontractor field collect payment** — certify billable lines → staff **Approve for Terminal** → **Stripe Terminal** (PWA). Table **`job_collect_payment_flows`** (status machine, certify/dispatch/Stripe ids); **RLS** (team read, staff read; mutations via **`SECURITY DEFINER`** RPCs only); **Realtime** publication when missing. RPCs: **`get_collect_payment_certify_payload`**, **`submit_collect_payment_certification`**, **`approve_collect_payment_for_terminal`**, **`complete_job_collect_payment_flow_terminal`** (service role). **`list_ready_to_bill_assigned_jobs_for_dashboard()`** gains **`collect_payment_button_variant`** (`default` | `pending_dispatch` | `ready_terminal`).
- **Changes**: **`CREATE TABLE`** **`job_collect_payment_flows`**; policies; triggers; **`CREATE OR REPLACE`** RPCs; **`DROP`/`CREATE`** list RTB RPC with extra column
- **Impact**: [`CollectPaymentModal.tsx`](../src/components/jobs/CollectPaymentModal.tsx), [`DashboardFieldCollectPaymentQueue.tsx`](../src/components/dashboard/DashboardFieldCollectPaymentQueue.tsx), [`Dashboard.tsx`](../src/pages/Dashboard.tsx); Edge **`terminal-connection-token`**, **`create-terminal-collect-payment-intent`** (removed **v2.344** — hosted invoice + **`complete_job_collect_payment_flow_for_invoice`**); **`stripe-webhook`** `invoice.paid` / legacy `payment_intent.succeeded` branches; types; **`RECENT_FEATURES.md`** v2.339, v2.344
- **Category**: Jobs / Billing / Stripe Terminal / RPC

**`20260419154440_list_ready_to_bill_assigned_jobs_for_dashboard.sql`**
- **Purpose**: **Dashboard** **team-scoped Ready to Bill** for **`subcontractor`**, **`primary`**, **`superintendent`**, **`estimator`** — same row shape as **`list_assigned_jobs_for_dashboard()`** but **`jobs_ledger.status = 'ready_to_bill'`** and **`jobs_ledger_team_members`** join on **`auth.uid()`** (does **not** expose org-wide RTB like **`get_jobs_ledger_by_status`**).
- **Changes**: **`CREATE OR REPLACE FUNCTION`** **`list_ready_to_bill_assigned_jobs_for_dashboard()`** **`RETURNS TABLE`** (mirrors assigned RPC columns); **`GRANT EXECUTE`** to **`authenticated`**
- **Impact**: [`Dashboard.tsx`](../src/pages/Dashboard.tsx) team **Ready to Bill** block; types in [`database.ts`](../src/types/database.ts); **`RECENT_FEATURES.md`** v2.338
- **Category**: Jobs / Dashboard / RPC

#### April 16, 2026

**`20260416182749_migrate_legacy_revenue_to_first_fixture.sql`**
- **Purpose**: One-time backfill so **Edit Job** **Job Total** (Specific Work sum) matches legacy jobs that had **`jobs_ledger.revenue`** but no priced **named** fixture rows. Eligible: **`COALESCE(revenue,0) > 0`** and sum of **`round(count × COALESCE(line_unit_price,0), 2)`** over rows with **`trim(name) <> ''`** is **0**. **UPDATE** first fixture per job (**`line_unit_price`**, normalize **`count`**); **INSERT** **`Job total (migrated)`** when no fixtures. Does **not** change **`jobs_ledger.revenue`**.
- **Changes**: **`DO`** block + temp eligible set; **`RAISE NOTICE`** update/insert counts
- **Impact**: [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx) **Job Total** / Stripe multi-line eligibility; **`RECENT_FEATURES.md`** v2.320
- **Category**: Jobs / Billing / Data

**`20260416154325_ncns_when_scheduled_no_clock.sql`**
- **Purpose**: Allow **`record_ncns_and_reject_sessions_for_day`** to record **NCNS** when the subject has **no** **`clock_sessions`** on **`work_date`** but has at least one **`job_schedule_blocks`** row (scheduled, never clocked); **`metadata.scheduled_without_clock`**; duplicate **`attendance_incidents`** same user/day rejected.
- **Changes**: **`CREATE OR REPLACE`** **`record_ncns_and_reject_sessions_for_day(uuid, date, text)`** — early branch before prior “no sessions” error
- **Impact**: [`DashboardMyTimeDayEditorModal.tsx`](../src/components/DashboardMyTimeDayEditorModal.tsx); **ACCESS_CONTROL** NCNS row
- **Category**: People / Attendance / Schedule

#### April 15, 2026

**`20260415222916_add_jobs_ledger_fixtures_unit_price_description.sql`**
- **Purpose**: Optional **unit price** and **per-line description** (**scope**) on **`jobs_ledger_fixtures`** (New/Edit Job **Specific Work**). **`line_description`** is **not** the Bill Customer request-body **`line_description`** override; it **is** combined with **`name`** for each Stripe invoice line when **`create-stripe-invoice`** / **`preview-stripe-invoice`** build multiple lines from billable fixtures.
- **Changes**: **`line_unit_price`** **`numeric(12,2) NULL`**, **`line_description`** **`text NULL`**
- **Impact**: [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx), [`DetailJobModal.tsx`](../src/components/jobs/DetailJobModal.tsx), [`Jobs.tsx`](../src/pages/Jobs.tsx) Billing grid; types
- **Category**: Jobs / Billing

**`20260415222132_drop_bids_count_rows_line_price_description.sql`**
- **Purpose**: Drop **`bids_count_rows.line_unit_price`** and **`line_description`** (revert optional Counts fields; UI/import/CSV and Documents bid-proposal helpers restored without these columns)
- **Changes**: **`ALTER TABLE public.bids_count_rows`** **`DROP COLUMN IF EXISTS`** for both columns
- **Impact**: [`Bids.tsx`](../src/pages/Bids.tsx), [`Documents.tsx`](../src/pages/Documents.tsx), types
- **Category**: Bids / Counts

**`20260415221117_bids_count_rows_line_price_description.sql`**
- **Purpose**: (Historical) Added optional **Unit price** and **Description** on count rows; **current** linked databases after **`20260415222132_...`** no longer have these columns
- **Changes**: **`bids_count_rows.line_unit_price`** **`numeric(12,2) NULL`**, **`line_description`** **`text NULL`** (since dropped)
- **Impact**: None on current schema; keep file for migration history only
- **Category**: Bids / Counts

#### April 14, 2026

**`20260414064105_jobs_ledger_invoice_stripe_email_sends.sql`**
- **Purpose**: Append-only log of successful **`send-stripe-invoice`** emails (one row per send); **SELECT** RLS aligned with **`jobs_ledger_invoices`**; **service role** inserts after invoice row update
- **Changes**: Table **`jobs_ledger_invoice_stripe_email_sends`** (`jobs_ledger_invoice_id`, **`sent_at`**, optional **`stripe_invoice_id`**); index on **`(jobs_ledger_invoice_id, sent_at DESC)`**; **ON DELETE CASCADE** from invoice
- **Impact**: [`send-stripe-invoice`](../supabase/functions/send-stripe-invoice/index.ts), [`StripeInvoiceSendFromStripeButton.tsx`](../src/components/jobs/StripeInvoiceSendFromStripeButton.tsx), types
- **Category**: Jobs / Billing / Stripe

**`20260414031557_ensure_rtb_primary_remainder_and_partials.sql`**
- **Purpose**: Multiple **Ready to Bill** invoice rows per job: **`is_primary_rtb_bundle`** marks the single **remainder** line whose **`amount`** **`ensure_single_ready_to_bill_invoice_for_job`** keeps in sync; **partial** RTB lines stay fixed.
- **Changes**: **`CREATE OR REPLACE`** **`ensure_single_ready_to_bill_invoice_for_job`** — drop “only one RTB” error; primary-only **UPDATE** / **INSERT**; error if &gt; one primary
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx), [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx), [`SendRecordInvoiceModal.tsx`](../src/components/jobs/SendRecordInvoiceModal.tsx); **`GLOSSARY.md`** (primary vs partial RTB)
- **Category**: Jobs / Billing

#### April 9, 2026

**`20260409032340_external_send_channel_stripe_value.sql`**
- **Purpose**: Allow **`jobs_ledger_invoices.external_send_channel = 'stripe`** for finalized Stripe hosted invoices (Edge **`create-stripe-invoice`** sets this with **`sent_to_customer_at`**).
- **Changes**: **CHECK** constraint **`jobs_ledger_invoices_external_send_channel_check`** — allowed values include **`stripe`**; column comment update
- **Impact**: [`create-stripe-invoice`](../supabase/functions/create-stripe-invoice/index.ts), [`SendRecordInvoiceModal.tsx`](../src/components/jobs/SendRecordInvoiceModal.tsx)
- **Category**: Jobs / Billing / Stripe

#### April 8, 2026

**`20260408013952_jobs_ledger_last_work_date_clock_sessions_trigger.sql`**
- **Purpose**: **`jobs_ledger.last_work_date`** — cached **`MAX(work_date)`** of **approved**, non-rejected, non-revoked **`clock_sessions`** for the job; fast Stages/lists
- **Changes**: Column **`last_work_date date NULL`**; **`refresh_jobs_ledger_last_work_date(uuid)`** (`SECURITY DEFINER`); **`touch_jobs_ledger_last_work_date_from_clock_sessions`** + **AFTER INSERT/DELETE** and **AFTER UPDATE OF** **`job_ledger_id`**, **`work_date`**, **`approved_at`**, **`rejected_at`**, **`revoked_at`**; backfill; index **`idx_jobs_ledger_last_work_date`**
- **Impact**: [`database.ts`](../src/types/database.ts), [`DetailJobModal.tsx`](../src/components/jobs/DetailJobModal.tsx), [`limitedJobDetailSnapshot.ts`](../src/types/limitedJobDetailSnapshot.ts)
- **Category**: Jobs / Time

**`20260408014106_rename_estimated_completion_to_last_bill_date_and_fix_rtb_rpc.sql`**
- **Purpose**: Rename job-level bill date to **`last_bill_date`** (manual + future Stripe); **`ensure_single_ready_to_bill_invoice_for_job`** reads **`jl.last_bill_date`** for new RTB invoice **`estimated_bill_date`**
- **Changes**: **`RENAME COLUMN estimated_completion_date TO last_bill_date`**; **`CREATE OR REPLACE`** **`ensure_single_ready_to_bill_invoice_for_job`**
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx), [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx), [`DetailJobModal.tsx`](../src/components/jobs/DetailJobModal.tsx), types
- **Category**: Jobs / Billing

**`20260408124821_bid_working_board.sql`**
- **Purpose**: Bids **Working** tab — per-user Kanban columns and bid card placements (only when user is **`estimator_id`** or **`account_manager_id`** on the bid)
- **Changes**: Tables **`bid_working_board_columns`** (`system_key` **`inbox`** / **`ready`** or custom — **`working`** added in **`20260422001732_bid_working_board_working_column.sql`**), **`bid_working_board_placements`** (`PRIMARY KEY (user_id, bid_id)`); helpers **`user_is_bid_estimator_or_account_manager`**, **`user_owns_working_board_column`**; **RLS** (own rows + assignment + column ownership); dev **SELECT** all; **Realtime** publication
- **Impact**: [`Bids.tsx`](../src/pages/Bids.tsx), [`BidsWorkingBoard.tsx`](../src/components/bids/BidsWorkingBoard.tsx), [`BidBoardNotesPanel.tsx`](../src/components/bids/BidBoardNotesPanel.tsx), [`database.ts`](../src/types/database.ts)
- **Category**: Bids

**`20260422001732_bid_working_board_working_column.sql`**
- **Purpose**: Fixed **Working** system column between **Inbox** and **Ready**; extends **`system_key`** check to **`working`**
- **Changes**: **`DROP`/`ADD`** **`bid_working_board_columns_system_key_check`** (`inbox` / **`working`** / `ready`); per-user backfill: bump **`position >= 1`** by **1_000_000**, insert **`Working`** at **1**, renumber with **`row_number()`** (avoids **`(user_id, position)`** violations during shift)
- **Impact**: [`BidsWorkingBoard.tsx`](../src/components/bids/BidsWorkingBoard.tsx) (three-column bootstrap), [`fetchWorkingBoardClockBidPicks.ts`](../src/lib/fetchWorkingBoardClockBidPicks.ts), [`ClockInOutButton.tsx`](../src/components/ClockInOutButton.tsx), [`database.ts`](../src/types/database.ts)
- **Category**: Bids / Clock

#### April 7, 2026

**`20260407033913_job_schedule_blocks.sql`**
- **Purpose**: Planned per-job work windows (assignee, **`work_date`**, **`time_start`** / **`time_end`** in America/Chicago wall time, **4:00–20:00**) for Jobs **Schedule** modal and Calendar preview/chips
- **Changes**: **`job_schedule_blocks`** (`REFERENCES jobs_ledger`, **`users`** for assignee and **`created_by`**); **`updated_at`** trigger; **`created_by`** default from **`auth.uid()`**; **RLS** aligned with job visibility / team / assignee read; **INSERT/UPDATE/DELETE** for **`dev`**, **`master_technician`**, **`assistant`**, **`superintendent`** with job manage access only
- **Impact**: [`ScheduleJobModal.tsx`](../src/components/jobs/ScheduleJobModal.tsx), [`PreviewJobModal.tsx`](../src/components/calendar/PreviewJobModal.tsx), [`Calendar.tsx`](../src/pages/Calendar.tsx), [`jobScheduleBlocks.ts`](../src/lib/jobScheduleBlocks.ts)
- **Category**: Jobs / Calendar

**`20260407034037_list_assigned_jobs_project_id.sql`**
- **Purpose**: **`list_assigned_jobs_for_dashboard`** adds **`project_id`** so Calendar **Job preview** can map workflow **`project_id`** to team jobs without broad **`jobs_ledger`** reads
- **Changes**: **`DROP`/`CREATE`** same RPC with extra **`project_id`** column in **`RETURNS TABLE`** and **`SELECT`**
- **Impact**: [`PreviewJobModal.tsx`](../src/components/calendar/PreviewJobModal.tsx); types in [`database.ts`](../src/types/database.ts)
- **Category**: Jobs / Calendar

**`20260407052651_job_schedule_blocks_min_duration_30m.sql`**
- **Purpose**: Align DB with client **`JOB_SCHEDULE_BLOCK_MIN_DURATION_MINUTES`** (30 minutes)
- **Changes**: **`CHECK`** on **`job_schedule_blocks`**: **`(time_end - time_start) >= interval '30 minutes'`**
- **Impact**: [`ScheduleDispatch.tsx`](../src/pages/ScheduleDispatch.tsx), [`ScheduleJobModal.tsx`](../src/components/jobs/ScheduleJobModal.tsx), [`jobScheduleOverlap.ts`](../src/lib/jobScheduleOverlap.ts)
- **Category**: Jobs / Calendar

**`20260407061043_job_schedule_blocks_shared_block_group.sql`**
- **Purpose**: **Crew / mirror** schedule legs — multiple assignees share one logical planned window (same times and note)
- **Changes**: **`shared_block_group_id uuid NULL`** on **`job_schedule_blocks`**; partial index **`idx_job_schedule_blocks_shared_group`** where non-null; column comment
- **Impact**: [`jobScheduleBlocks.ts`](../src/lib/jobScheduleBlocks.ts), [`ScheduleDispatch.tsx`](../src/pages/ScheduleDispatch.tsx), [`ScheduleDispatchGrid.tsx`](../src/components/schedule/ScheduleDispatchGrid.tsx), [`ScheduleJobModal.tsx`](../src/components/jobs/ScheduleJobModal.tsx); **`RECENT_FEATURES.md`** v2.257
- **Category**: Jobs / Calendar

**`20260407165443_move_job_schedule_block_group.sql`**
- **Purpose**: Schedule **Dispatch** DnD — move all legs of a **linked** group to a new **`work_date`** in one transaction with per-assignee overlap validation on the target day (**`SECURITY INVOKER`**, **`GRANT EXECUTE`** to **`authenticated`**)
- **Changes**: **`move_job_schedule_block_group(p_job_id, p_shared_block_group_id, p_new_work_date)`**
- **Impact**: [`scheduleDispatchDragEnd.ts`](../src/lib/scheduleDispatchDragEnd.ts), [`jobScheduleBlocks.ts`](../src/lib/jobScheduleBlocks.ts); **`RECENT_FEATURES.md`** v2.258
- **Category**: Jobs / Calendar

**`20260428000741_auto_assign_job_team_member_on_schedule_block.sql`**
- **Purpose**: **AFTER INSERT** on **`job_schedule_blocks`** — add **`assignee_user_id`** to **`jobs_ledger_team_members`** for **`job_id`** (idempotent **`ON CONFLICT DO NOTHING`**); **`SECURITY DEFINER`** so roster INSERT is not gated by unrelated client policies; optional backfill from existing **`job_schedule_blocks`**
- **Changes**: **`ensure_job_team_member_from_schedule_block()`**, trigger **`job_schedule_blocks_ensure_job_team_member_tr`**
- **Impact**: Dispatch / Schedule Dispatch / **`ScheduleJobModal`** — any path that inserts **`job_schedule_blocks`**; assigned team roster for Jobs / Clock / subs visibility
- **Category**: Jobs / Calendar / Dispatch

**`20260428231416_material_po_generator.sql`**
- **Purpose**: **Materials PO Generator** — **`material_po_generator_entries`** (unique **`po_code`** 10000–99999, **`job_ledger_id`**, **`for_user_id`**, **`supply_house_id`**, notes, **`created_by`**); job-scoped **SELECT** **RLS** for dev / master / assistant (aligned with **`jobs_ledger`** visibility); **`insert_material_po_generator_entry`** (**`SECURITY DEFINER`**, random code retries)
- **Changes**: **`CREATE TABLE`** + **RLS** + **RPC**
- **Impact**: [`Materials.tsx`](../src/pages/Materials.tsx) **PO Generator** tab; [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.412
- **Category**: Materials / Ledger / RPC

**`20260428232212_material_po_generator_supply_house_optional.sql`**
- **Purpose**: **`supply_house_id`** nullable on **`material_po_generator_entries`**; **`insert_material_po_generator_entry`** accepts **`NULL`** supply house
- **Changes**: **`ALTER COLUMN`** **DROP NOT NULL**; **`CREATE OR REPLACE`** **`insert_material_po_generator_entry`**
- **Impact**: [`Materials.tsx`](../src/pages/Materials.tsx); Supply Houses invoice **Purchase Order #** warning includes ledger rows with **null** **`supply_house_id`** ([`SupplyHousesTab.tsx`](../src/components/SupplyHousesTab.tsx)); [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.412
- **Category**: Materials / Ledger / RPC

#### April 5, 2026

**`20260405072854_estimate_create_job_rpc.sql`**
- **Purpose**: Staff create a **`jobs_ledger`** row from a **`customer_accepted`** estimate and set **`estimates.job_ledger_id`** in one transaction; idempotent when already linked
- **Changes**: Partial unique index **`estimates_job_ledger_id_unique`** on **`estimates(job_ledger_id)`**; **`create_job_from_estimate`** (`SECURITY DEFINER`, `GRANT EXECUTE` to **`authenticated`**) — enforces **`user_can_access_estimate`** / **`superintendent_can_access_estimate`**, mirrors Jobs owner resolution (project **`master_user_id`** or **`job_owner_override_*`**), optional **`p_customer_id`** and field overrides
- **Impact**: [`Estimates.tsx`](../src/pages/Estimates.tsx) **Create job from estimate**; [`Jobs.tsx`](../src/pages/Jobs.tsx) **Source estimate** strip + **[`CustomerAcceptanceRecordModal`](../src/components/estimates/CustomerAcceptanceRecordModal.tsx)**; [`jobLedgerCustomer.ts`](../src/lib/jobLedgerCustomer.ts), [`resolveEffectiveJobMasterUserId.ts`](../src/lib/resolveEffectiveJobMasterUserId.ts)
- **Category**: Estimates / Jobs

**`20260405101849_count_unlinked_tally_stale_by_age.sql`**
- **Purpose**: Dashboard **stale tally** callout — count unlinked linked-card Mercury rows whose **`posted_at`** Chicago calendar date is **more than `min_age_days`** before today (default **2**), with the same scope as **`count_unlinked_mercury_transactions_for_tally`** (**`job_tally_min_posted_ymd`** floor, no **`mercury_transaction_job_allocations`**)
- **Changes**: **`count_unlinked_mercury_transactions_for_tally_stale(min_age_days integer DEFAULT 2)`** — `SECURITY DEFINER`, `GRANT EXECUTE` to **`authenticated`**
- **Impact**: [`DashboardTallyStaleBanner.tsx`](../src/components/DashboardTallyStaleBanner.tsx), [`Dashboard.tsx`](../src/pages/Dashboard.tsx) (focus refresh with tally unlinked count)
- **Category**: Dashboard / Job Parts Tally

**`20260405211552_tally_stale_staff_followup.sql`**
- **Purpose**: **Dev / master_technician / assistant** Dashboard follow-up for **other people’s** stale unlinked linked-card Mercury transactions (same age/floor/unlinked rules as **`count_unlinked_mercury_transactions_for_tally_stale`**); staff assign splits on behalf of the card owner
- **Changes**: **`staff_can_view_user_for_tally_followup(viewer, target)`** (internal definer helper, not granted to **`authenticated`**); **`list_stale_unlinked_mercury_transactions_for_tally_staff(min_age_days)`** (flat rows with contact + tx fields, **`LIMIT 500`**); **`search_jobs_for_tally_mercury_assign_as_user(p_for_user_id, search_text)`**; **`replace_mercury_job_splits_for_linked_card_as_staff(p_for_user_id, p_mercury_transaction_id, p_rows)`** — `SECURITY DEFINER`, grants where applicable
- **Impact**: [`DashboardTallyStaleStaffBanner.tsx`](../src/components/DashboardTallyStaleStaffBanner.tsx), [`DashboardStaleTallyStaffFollowUpModal.tsx`](../src/components/DashboardStaleTallyStaffFollowUpModal.tsx), **`tallyActAsUserId`** on [`MercuryTransactionAllocationsModal.tsx`](../src/components/MercuryTransactionAllocationsModal.tsx), [`Dashboard.tsx`](../src/pages/Dashboard.tsx)
- **Category**: Dashboard / Job Parts Tally

**`20260405213504_settings_job_counts_by_master.sql`**
- **Purpose**: Dev **Settings → People & accounts** job counts per master without scanning every **`jobs_ledger`** row on the client
- **Changes**: **`list_job_counts_by_master_for_dev_settings()`** — `RETURNS TABLE (master_user_id uuid, job_count bigint)`; **`SECURITY DEFINER`**, **`STABLE`**, **`is_dev()`** gate; `GROUP BY` on non-null **`master_user_id`**; **`REVOKE ALL`**, **`GRANT EXECUTE`** to **`authenticated`**
- **Impact**: [`Settings.tsx`](../src/pages/Settings.tsx) **`loadData`** (dev-only **`withSupabaseRetry`** RPC + parallel dev loaders)
- **Category**: Settings / Performance

#### April 6, 2026

**`20260406155949_tally_staff_list_include_all_unlinked.sql`**
- **Purpose**: Stale tally **staff follow-up** modal — optional **Show all** list (all unlinked linked-card rows) without Chicago calendar **min_age_days** filter; banner/hook still use stale-only
- **Changes**: **`DROP`** single-arg **`list_stale_unlinked_mercury_transactions_for_tally_staff(integer)`**; **`CREATE`** **`(min_age_days integer DEFAULT 2, include_all_unlinked boolean DEFAULT false)`** — when **`include_all_unlinked`**, skip age predicate; **`REVOKE`/`GRANT EXECUTE`** on new signature
- **Impact**: [`DashboardStaleTallyStaffFollowUpModal.tsx`](../src/components/DashboardStaleTallyStaffFollowUpModal.tsx), [`useStaleTallyStaffFollowUp.ts`](../src/hooks/useStaleTallyStaffFollowUp.ts) (**`include_all_unlinked: false`** for counts)
- **Category**: Dashboard / Job Parts Tally

**`20260406024629_estimate_customer_events.sql`**
- **Purpose**: Append-only **customer activity** for Approach A estimates — public link views and successful accept submits
- **Changes**: **`estimate_customer_events`** (`estimate_id`, `occurred_at`, `event_type`, `source`, `client_ip`, `user_agent`, `metadata` **`jsonb`**); **`CHECK`** on **`event_type`** (`public_link_view`, `public_accept_submitted`) and **`source`**; index **`(estimate_id, occurred_at DESC)`**; **RLS** **`SELECT`** aligned with **`estimates`** visibility; **`GRANT SELECT`** to **`authenticated`**; rows appended only via **`service_role`** Edge calls and **`SECURITY DEFINER`** Postgres (see later migrations: trigger + RPCs), not **`authenticated`** direct **`INSERT`**
- **Impact**: [`get-estimate-for-customer`](../supabase/functions/get-estimate-for-customer/index.ts), [`accept-estimate`](../supabase/functions/accept-estimate/index.ts), [`logEstimateCustomerEvent.ts`](../supabase/functions/_shared/logEstimateCustomerEvent.ts); **Customer activity** on [`Estimates.tsx`](../src/pages/Estimates.tsx) detail
- **Category**: Estimates / Edge / Audit

**`20260406025757_log_estimate_customer_event_rpc.sql`**
- **Purpose**: **`log_estimate_customer_event`** — **`SECURITY DEFINER`** insert into **`estimate_customer_events`**; **`GRANT EXECUTE`** to **`service_role`** only (Edge **`rpc`** + optional insert fallback from [`logEstimateCustomerEvent.ts`](../supabase/functions/_shared/logEstimateCustomerEvent.ts))
- **Impact**: [`logEstimateCustomerEvent.ts`](../supabase/functions/_shared/logEstimateCustomerEvent.ts); repeat **`accept-estimate`** (**`alreadyAccepted`**) audit
- **Category**: Estimates / Edge / Audit

**`20260406033952_estimates_audit_customer_accepted_trigger.sql`**
- **Purpose**: Reliable **`public_accept_submitted`** audit when **`estimates.status`** transitions **`sent` → `customer_accepted`** (same transaction as **`accept-estimate`** update)
- **Changes**: **`estimates_audit_customer_accepted_row`** + **`estimates_audit_customer_accepted_trigger`** (`AFTER UPDATE OF status`); copies **`acceptor_ip`**, **`acceptor_user_agent`**, and signature presence into **`estimate_customer_events`**
- **Impact**: [`accept-estimate`](../supabase/functions/accept-estimate/index.ts) (main path relies on trigger, no duplicate Edge insert); **Customer activity** on [`Estimates.tsx`](../src/pages/Estimates.tsx)
- **Category**: Estimates / Audit

**`20260406034514_record_estimate_public_link_view_rpc.sql`**
- **Purpose**: **`record_estimate_public_link_view`** — **`SECURITY DEFINER`** append **`public_link_view`** while the row is still **`sent`**; **`GRANT EXECUTE`** to **`service_role`**
- **Impact**: [`get-estimate-for-customer`](../supabase/functions/get-estimate-for-customer/index.ts) on each successful public **GET** **200**
- **Category**: Estimates / Edge / Audit

**`20260412184127_dedupe_record_estimate_public_link_view.sql`**
- **Purpose**: **`CREATE OR REPLACE`** **`record_estimate_public_link_view`** — skip insert when the same **`estimate_id`**, **`client_ip`**, and **`user_agent`** already have **`public_link_view`** within **5 seconds**; **`pg_advisory_xact_lock(hashtext(estimate_id::text))`** serializes concurrent calls per quote
- **Impact**: Fewer duplicate **Customer activity** rows from double client loads (e.g. React **Strict Mode** remount); [`get-estimate-for-customer`](../supabase/functions/get-estimate-for-customer/index.ts) unchanged
- **Category**: Estimates / Edge / Audit

**`20260412190051_update_estimate_thank_you_body_default.sql`**
- **Purpose**: **`UPDATE`** **`app_settings`** **`estimate_thank_you_body`** — append “We are excited to see you soon.” to the default thank-you paragraph (public accept / thank-you page)
- **Impact**: [`EstimateCustomerThankYou`](../src/components/estimates/EstimateCustomerThankYou.tsx); [`estimateCustomerExperience.ts`](../src/lib/estimateCustomerExperience.ts) builtin default kept in sync in app + Edge
- **Category**: Estimates / Customer experience

**`20260412190601_update_estimate_accept_page_footer_tagline.sql`**
- **Purpose**: **`UPDATE`** **`app_settings`** **`estimate_accept_page_footer`** — replace first-line tagline **Reliable plumbing today** → **Reliable service today** when the old phrase is present
- **Impact**: [`estimateCustomerExperience.ts`](../src/lib/estimateCustomerExperience.ts) **`BUILTIN_ACCEPT_PAGE_FOOTER`** + Edge shared copy; public accept footer via **`AcceptPageFooterBlock`**
- **Category**: Estimates / Customer experience

**`20260412230827_delete_ready_to_bill_invoice_idempotent.sql`**
- **Purpose**: **`delete_ready_to_bill_invoice(p_invoice_id)`** — **`SECURITY DEFINER`** delete **`jobs_ledger_invoices`** only when **`status = 'ready_to_bill'`** and caller has the same job access as the invoice **DELETE** policy; idempotent JSON **`{ ok, deleted?, error? }`** when the row is already gone (safe double-submit)
- **Changes**: **`GRANT EXECUTE`** to **`authenticated`**
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx), [`Dashboard.tsx`](../src/pages/Dashboard.tsx) **Delete draft bill**; [`database.ts`](../src/types/database.ts)
- **Category**: Jobs / Billing

**`20260406173212_stale_tally_staff_job_search_scope.sql`**
- **Purpose**: Stale tally **Assign to jobs** — **`search_jobs_for_tally_mercury_assign_as_user`** uses **`jobs_ledger_row_visible_for_tally_assign(jl.id, auth.uid())`** (staff invoker ledger scope) for **non-subcontractor** card owners; **subcontractor** targets keep **`p_for_user_id`** (team-only) so results stay aligned with **`replace_mercury_job_splits_for_linked_card_as_staff`**
- **Changes**: **`CREATE OR REPLACE`** **`search_jobs_for_tally_mercury_assign_as_user`** — **`CASE`** on whether **`p_for_user_id`** is a subcontractor; updated **`COMMENT`**; **`REVOKE`/`GRANT EXECUTE`**
- **Impact**: [`MercuryTransactionAllocationsModal.tsx`](../src/components/MercuryTransactionAllocationsModal.tsx) (unchanged client); [`DashboardStaleTallyStaffFollowUpModal.tsx`](../src/components/DashboardStaleTallyStaffFollowUpModal.tsx)
- **Category**: Dashboard / Job Parts Tally

**`20260406175808_tally_assign_search_all_jobs_staff.sql`**
- **Purpose**: Stale tally **Assign to jobs** — **`dev` / `master_technician` / `assistant`** invokers can list **any** **`jobs_ledger`** row matching **`search_text`** (still **`LIMIT 50`**) for **non-subcontractor** targets, alongside **`staff_can_view_user_for_tally_followup`**; **subcontractor** targets unchanged (team-only via **`jobs_ledger_row_visible_for_tally_assign`**); other invokers fall back to invoker ledger visibility
- **Changes**: **`CREATE OR REPLACE`** **`search_jobs_for_tally_mercury_assign_as_user`** — three-branch **`OR`** on visibility; updated **`COMMENT`**; **`REVOKE`/`GRANT EXECUTE`**
- **Impact**: [`MercuryTransactionAllocationsModal.tsx`](../src/components/MercuryTransactionAllocationsModal.tsx); [`DashboardStaleTallyStaffFollowUpModal.tsx`](../src/components/DashboardStaleTallyStaffFollowUpModal.tsx)
- **Category**: Dashboard / Job Parts Tally

#### April 8, 2026

**`20260405010252_estimate_customer_experience_defaults_snapshot.sql`**
- **Purpose**: Dev-editable estimate customer copy defaults in **`app_settings`**; per-estimate **`customer_experience_overrides`**; frozen **`customer_experience_sent`** written when **send-estimate-to-customer** sets **`sent`**
- **Changes**: `customer_experience_overrides` / `customer_experience_sent` **`jsonb`** on **`public.estimates`** (object check); **`INSERT`** default **`estimate_*`** `app_settings` keys; extend **`estimates_protect_after_accept`** to freeze both json columns after **`customer_accepted`**
- **Impact**: [`Settings.tsx`](../src/pages/Settings.tsx) defaults; [`Estimates.tsx`](../src/pages/Estimates.tsx) overrides + previews; [`EstimateAccept.tsx`](../src/pages/EstimateAccept.tsx); Edge [`get-estimate-for-customer`](../supabase/functions/get-estimate-for-customer/index.ts) / [`send-estimate-to-customer`](../supabase/functions/send-estimate-to-customer/index.ts); [`src/lib/estimateCustomerExperience.ts`](../src/lib/estimateCustomerExperience.ts)
- **Category**: Estimates / Edge / Settings

#### April 7, 2026

**`20260405003103_estimates_global_estimate_number.sql`**
- **Purpose**: Global sequential **Quote #** on **`public.estimates`** (`estimate_number`), immutable after assignment
- **Changes**: `estimate_number` column + unique index; `estimates_estimate_number_seq` owned by column; `BEFORE INSERT` assigns number; `BEFORE UPDATE` rejects changes to `estimate_number`; backfill existing rows by `created_at`; extend post-accept immutability trigger to treat `estimate_number` like other frozen columns
- **Impact**: Staff URLs **`/estimates/{estimate_number}`** (UUID path still works); list/detail **Quote #** in [`Estimates.tsx`](../src/pages/Estimates.tsx)
- **Category**: Estimates

#### April 4, 2026

**`20260404212052_estimates_approach_a.sql`**
- **Purpose**: **`public.estimates`** — simple customer proposals with public token accept flow (Approach A); distinct from bid **`cost_estimates`**
- **Changes**: `estimate_status` enum; `estimates` table (snapshots, token hash, acceptance audit); `user_can_access_estimate` / `superintendent_can_access_estimate`; RLS for staff; triggers for `updated_at` and post-accept immutability; draft-only updates from authenticated clients
- **Impact**: [`Estimates.tsx`](../src/pages/Estimates.tsx), Edge [`get-estimate-for-customer`](../supabase/functions/get-estimate-for-customer/index.ts), [`accept-estimate`](../supabase/functions/accept-estimate/index.ts), [`send-estimate-to-customer`](../supabase/functions/send-estimate-to-customer/index.ts)
- **Category**: Estimates / Edge

### July 2026

> **Typo-dated headings — this is not real July 2026 work.** Apart from `20260701000000_create_hours_reviewed.sql` (a genuine July 1, 2026 file, live in `supabase/migrations/`), every file in this block has a `202705…`-prefixed "2027"-typo filename from the pre-baseline archive; the real work happened spring 2026 (March–June). In particular, do **not** confuse the phantom "July 13, 2026" heading below with the real July 13, 2026 migrations (`202607…` files) documented near the top of [Recent Migrations](#recent-migrations).

#### July 20, 2026

**`20270520120000_address_geocodes_estimator_map_access.sql`**
- **Purpose**: **`address_geocodes`** SELECT/INSERT/UPDATE/DELETE for **estimator** alongside **dev**, **master_technician**, and **assistant** (Map **`/map`** + Edge **`geocode-one`** / **`geocode-address-batch`** cache writes).
- **Changes**: Replace four **`address_geocodes`** policies with role allowlist **`IN ('dev', 'master_technician', 'assistant', 'estimator')`**; table **`COMMENT`**.
- **Impact**: **`ACCESS_CONTROL.md`** Map footnote; **`PROJECT_DOCUMENTATION.md`** §16; **`RECENT_FEATURES.md`** **v2.451**
- **Category**: Map / RLS

#### July 19, 2026

**`20270519120000_subcontractor_helpers_estimator_checklist_task_definitions.sql`**
- **Purpose**: Header **Task** modal end-to-end for **subcontractor**, **helpers**, and **estimator** — checklist **`INSERT`** / assignees / instances without widening **`is_dev_or_master_or_assistant()`** globally.
- **Changes**: **`can_define_task_style_checklist_items()`**; extend **`checklist_items`** (SELECT **`created_by_user_id`**, mutating policies), **`checklist_item_assignees`**, **`checklist_instance_assignees`**, **`checklist_instances`** — field roles scoped to items they created (**superseded in part** by **`20260501205038`** for recursion-safe ownership checks after policies referenced **`checklist_items`** from junction **`EXISTS`**).
- **Impact**: **[`Layout.tsx`](../src/components/Layout.tsx)** + **[`headerTaskDispatchEstimatorEligible.ts`](../src/lib/headerTaskDispatchEstimatorEligible.ts)** + **[`ChecklistAddModal.tsx`](../src/components/ChecklistAddModal.tsx)**; **`ACCESS_CONTROL.md`**; **`RECENT_FEATURES.md`** **v2.450**
- **Category**: Checklist / RLS / Field roles

#### July 18, 2026

**`20270518120000_list_assigned_jobs_service_type_name.sql`**
- **Purpose**: **`list_assigned_jobs_for_dashboard`** adds **`service_type_name`** (scalar subquery on **`service_types`**) and restores **`job_pictures_link`**, **`service_type_id`** on the recreated function (aligns with post-**`20270507120000`** RPC shape) so the Clock In default job list can show **trade** pills without an extra client fetch.
- **Impact**: [`ClockInOutButton.tsx`](../src/components/ClockInOutButton.tsx); regenerate **`src/types/database.ts`**; **`RECENT_FEATURES.md`** **v2.433**
- **Category**: Dashboard / RPC

#### July 16, 2026

**`20270516120000_salary_sync_close_continuous_fragments_at_t_end.sql`**
- **Purpose**: **Continuous** salary template — after My Time splits the single canonical block into indexed **`salary_schedule`** fragments (`salary_segment_index` 1..N), **`salary_sync`** could leave open rows beyond template **`t_end`**; closes them once **`p_now ≥ t_end`**
- **Changes**: **`CREATE OR REPLACE`** **`salary_sync_one_user_clock_sessions`** — in **`v_mode = 'continuous'`**, **`UPDATE`** open (**`clocked_out_at`** **`IS NULL`**) non-final **`salary_schedule`** rows with **`salary_segment_index IS NOT NULL`** to **`clocked_out_at = t_end`** when **`clocked_in_at < t_end`**, **before** the NULL-index canonical row logic; updated **`COMMENT`** + **`REVOKE ALL`**
- **Impact**: Sync / cron / Clock In strip refresh; see [`SALARY_CLOCK_SESSIONS.md`](SALARY_CLOCK_SESSIONS.md) **Continuous template mode**
- **Category**: Salary / `clock_sessions` / RPC

#### July 15, 2026

**`20270515120000_report_list_rpc_include_coordinates.sql`**
- **Purpose**: Align **`reported_at_lat`** / **`reported_at_lng`** visibility in report **list** RPCs with roles that legitimately see location metadata (supersedes office-only NULL masking introduced in **`20260415120006`** / **`20260415120007`**)
- **Changes**: **`CREATE OR REPLACE`** on **`list_reports_with_job_info`**, **`list_reports_for_job_ledger`**, **`list_my_reports`** — return coordinates for **primary**, **superintendent**, **estimator**; **helpers** / **subcontractor** receive values **only on rows they authored** (`created_by_user_id = auth.uid()`)
- **Impact**: **[`JobReportsModal.tsx`](../src/components/JobReportsModal.tsx)** **`ReportLocationMapsLink`** when list payloads include coords; **`RECENT_FEATURES.md`** v2.418
- **Category**: Reports / RPC / Access control

#### July 14, 2026

**`20270514120000_list_reports_rpc_superintendent_job_anchor.sql`**
- **Purpose**: Superintendent-visible rows from **`list_reports_with_job_info`** / **`list_reports_for_job_ledger`** match **`superintendent_report_job_anchor_allowed`** (same predicate as **`reports`** INSERT policy)
- **Changes**: **`CREATE OR REPLACE`** both RPCs — superintendent branch uses shared anchor helper instead of stricter **`jobs_ledger`**/`project`-only filter
- **Impact**: **View Reports** lists newly saved superintendent reports (parity with Additional Report save); **`RECENT_FEATURES.md`** v2.418
- **Category**: Reports / RPC / Superintendent

#### July 13, 2026

**`20270513120000_superintendent_report_anchor_team_assignment.sql`**
- **Purpose**: Superintendent may anchor **`reports`** to jobs they access via **`jobs_ledger_team_members`** even when **`project_id`** is unset (parity with **`list_assigned_jobs_for_dashboard`**)
- **Changes**: **`CREATE OR REPLACE`** **`superintendent_report_job_anchor_allowed`** — add team-member **`EXISTS`** branch alongside project superintendent link
- **Impact**: Additional Report save on crew-assigned jobs without project link; **`RECENT_FEATURES.md`** v2.418
- **Category**: Reports / RLS / Superintendent

#### July 12, 2026

**`20270512120000_superintendent_report_anchor_row_security_off.sql`**
- **Purpose**: **`superintendent_report_job_anchor_allowed`** must read **`jobs_ledger`** inside **`SECURITY DEFINER`** without caller RLS hiding anchor rows
- **Changes**: **`CREATE OR REPLACE`** function — **`SET row_security TO off`** so **`jobs_ledger`** reads inside **`SECURITY DEFINER`** are not masked by **`jobs_ledger`** RLS during anchor evaluation
- **Impact**: Fixes false negatives when evaluating superintendent report insert eligibility; **`RECENT_FEATURES.md`** v2.418
- **Category**: Reports / RLS / Superintendent

#### July 11, 2026

**`20270511120000_superintendent_reports_job_anchor_security_definer.sql`**
- **Purpose**: **`reports`** INSERT for **`superintendent`** uses **`SECURITY DEFINER`** helper **`superintendent_report_job_anchor_allowed(job_ledger_id)`** instead of inline **`jobs_ledger`** subqueries under **`reports`** RLS
- **Changes**: **`CREATE`** helper + **`CREATE POLICY`** update on **`reports`** INSERT for superintendent role
- **Impact**: Reliable superintendent report submission against **`jobs_ledger`** RLS; foundation for **`20270512120000`** / **`20270513120000`** / **`20270514120000`**; **`RECENT_FEATURES.md`** v2.418
- **Category**: Reports / RLS / Superintendent

#### July 7, 2026

**`20270507120000_dashboard_my_last_report_at.sql`**
- **Purpose**: **Dashboard** assigned / ready-to-bill / superintendent job lists — **`my_last_report_at`** for **Leave Report** schedule reminders (max **`reports.created_at`** per job filtered to **`created_by_user_id = auth.uid()`**)
- **Changes**: **`CREATE OR REPLACE`** on **`list_assigned_jobs_for_dashboard`**, **`list_ready_to_bill_assigned_jobs_for_dashboard`**, **`list_superintendent_jobs_for_dashboard`** — add **`my_last_report_at timestamptz`** column
- **Impact**: [`Dashboard.tsx`](../src/pages/Dashboard.tsx) + [`shouldShowLeaveReportScheduleReminder`](../src/lib/leaveReportScheduleReminder.ts); [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.411
- **Category**: Dashboard / Reports

#### July 6, 2026

**`20270506120000_update_job_status_disallow_helpers_send_to_billing.sql`**
- **Purpose**: **`helpers`** must not move a job **Working → ready_to_bill** via the same path as other team members (**`update_job_status`**)
- **Changes**: **`CREATE OR REPLACE`** **`update_job_status`** — for **Working → ready_to_bill**, the **team-member** branch (`jobs_ledger_team_members`) skips updates when **`auth.uid()`** has **`users.role = 'helpers'`**
- **Impact**: Assigned Jobs UI hides **Send to Billing** for helpers; aligns server with [`ACCESS_CONTROL.md`](ACCESS_CONTROL.md) helpers note; [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.411
- **Category**: Dashboard / Jobs / Access control

#### July 1, 2026

**`20260701000000_create_hours_reviewed.sql`**
- **Purpose**: Add `hours_reviewed` table for **People → Hours** **Review Hours** / hours-reviewed workflow
- **Changes**: Create `hours_reviewed` (person_name, start_date, end_date, reviewed_by, reviewed_at); UNIQUE(person_name, start_date); RLS for dev, pay-approved masters, assistants
- **Impact**: Review Hours modal "Mark as reviewed" checkbox; **Hours reviewed** ledger on **People → Hours**
- **Category**: People / Pay

### April 2026 — "2027"-typo filenames (archived pre-baseline)

#### April 3, 2026

**`20270403101000_salary_sync_cleanup_when_no_template.sql`**
- **Purpose**: When **`salary_work_schedule_templates`** is absent for a user, delete **non-final** `clock_sessions` with **`origin = 'salary_schedule'`** for that `work_date` (same guard as PTO path)
- **Changes**: `CREATE OR REPLACE` **`salary_sync_one_user_clock_sessions`** — replace `IF NOT FOUND` early return with `DELETE` + `RETURN`; update `COMMENT`
- **Impact**: Removing salaried template / switching to hourly + `sync_salary_clock_sessions_for_user_day` clears orphan auto sessions for processed dates; dashboard strip + Pay People cleanup align with `people_pay_config.is_salary`
- **Category**: People / Hours / Dashboard

**`20270403170000_quickfill_layout_app_settings.sql`**
- **Purpose**: Default **`app_settings`** rows for Quickfill section visibility (**`quickfill_hidden_section_ids`** JSON array in **`value_text`**) and Jobs Billing **Min HCP** (**`quickfill_jobs_billing_min_hcp`** in **`value_num`**, default 406)
- **Changes**: `INSERT ... ON CONFLICT (key) DO NOTHING` only; existing **`app_settings`** RLS (authenticated read, dev write) unchanged
- **Impact**: `/quickfill` loads shared layout from the database; dev-only **Active sections** panel updates these keys (replaces per-browser `localStorage`)
- **Category**: Quickfill / Settings

**`20270403180000_salary_split_indexed_segments_overlap_sync_guard.sql`**
- **Purpose**: Correct **My Time / People Hours** behavior when splitting **indexed** `salary_schedule` rows (slots 1–2), and prevent **split-template** sync from INSERTing canonical rows on top of material time that already overlaps each template window
- **Changes**: `CREATE OR REPLACE` **`split_own_clock_session_segments`**, **`split_own_clock_session_cluster`**, **`leader_split_clock_session_segments`**, **`leader_split_clock_session_cluster`** — when parent is `salary_schedule` with **`salary_segment_index IS NOT NULL`**, new segments use **`origin = 'user_punch'`** and **`salary_segment_index NULL`**; continuous parent (`NULL` index) still materializes children as indexed **`salary_schedule`** when `N ≥ 2`; **`salary_sync_one_user_clock_sessions`** — before INSERT for split slot 1 or 2, **`NOT EXISTS`** overlap with any non-rejected/non-revoked session on that day for **`[t_start,t_end)`** and **`[t_start2,t_end2)`**; updated **`COMMENT`** on sync function
- **Impact**: No double **`salary_schedule`** row after splitting an auto segment; cron / per-user sync respects **`user_punch`** (and other) time that already fills the scheduled block
- **Docs**: [`SALARY_CLOCK_SESSIONS.md`](SALARY_CLOCK_SESSIONS.md)
- **Category**: People / Hours / Dashboard

#### April 8, 2026

**`20270408150000_tally_staff_followup_assistant_any_target.sql`**
- **Purpose**: Dashboard / Quickfill **stale tally staff follow-up** — **assistant** role sees **all** target users for Mercury stale-unlinked list and staff assign flows (same scope as **dev** via **`staff_can_view_user_for_tally_followup`**)
- **Changes**: **`CREATE OR REPLACE`** **`staff_can_view_user_for_tally_followup`** — treat **`v_role = 'assistant'`** like dev (**`RETURN true`** for any **`p_target`**); remove previous **`assistants_share_master`** / adopting-master-only branch; updated **`COMMENT`**
- **Impact**: [`useStaleTallyStaffFollowUp.ts`](../src/hooks/useStaleTallyStaffFollowUp.ts), [`DashboardStaleTallyStaffFollowUpModal.tsx`](../src/components/DashboardStaleTallyStaffFollowUpModal.tsx) (`list_stale_*`, `search_jobs_for_tally_mercury_assign_as_user`, `replace_mercury_job_splits_for_linked_card_as_staff`); [`ACCESS_CONTROL.md`](ACCESS_CONTROL.md) stale tally row
- **Category**: Dashboard / Job Parts Tally / Access

**`20270408151000_tally_staff_followup_assistant_adopted_masters_job_team.sql`**
- **Purpose**: Narrow **assistant** stale tally follow-up from company-wide (Option B) to **adopted masters’ job context** (Option A)
- **Changes**: **`CREATE OR REPLACE`** **`staff_can_view_user_for_tally_followup`** — **`dev`** / **`is_dev()`** only for global targets; **assistant** = **`assistants_share_master`** OR adopting **master** OR **`jobs_ledger`** team member on jobs whose **`master_user_id IN (SELECT master_id FROM master_assistants WHERE assistant_id = p_viewer)`**; updated **`COMMENT`**
- **Impact**: Same RPCs as **`20270408150000`**; [`ACCESS_CONTROL.md`](ACCESS_CONTROL.md) stale tally row
- **Category**: Dashboard / Job Parts Tally / Access

**`20270408153000_salary_sync_split_overlap_clock_in_tz_date.sql`**
- **Purpose**: **Split** template mode — **`salary_sync_one_user_clock_sessions`** overlap **NOT EXISTS** for canonical slots **1** / **2** should count sessions whose **clock-in** civil date in the template (or override) **timezone** matches **`p_work_date`**, not only **`work_date`**, so sync does not insert a duplicate empty **`salary_segment_index = 1`** row when **`work_date`** and sync day disagree at a boundary.
- **Changes**: **`CREATE OR REPLACE`** **`salary_sync_one_user_clock_sessions`** — in split-mode slot **1** / **2** overlap predicates, add **`OR (cs.clocked_in_at AT TIME ZONE tz)::date = p_work_date`** alongside **`cs.work_date = p_work_date`**; **`COMMENT`** + **`REVOKE ALL … FROM PUBLIC`**
- **Impact**: [`SALARY_CLOCK_SESSIONS.md`](SALARY_CLOCK_SESSIONS.md); [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.249
- **Category**: People / Hours / Salary sync

**`20270408162000_salary_sync_split_half_open_overlap_semantics.sql`**
- **Purpose**: Document and pin **strict half-open** split-mode overlap for canonical slots **1** / **2** — same predicate shape as **`20270408153000`** (`clocked_in_at < t_close AND t_open < COALESCE(clocked_out_at, p_now)`), with file-level boundary matrix and **`COMMENT ON FUNCTION`** mentioning half-open semantics (adjacent blocks, **`approved_at`** open-row follow-up noted in SQL comments only).
- **Changes**: **`CREATE OR REPLACE`** **`salary_sync_one_user_clock_sessions`** + **`COMMENT`** + **`REVOKE ALL … FROM PUBLIC`**
- **Impact**: [`SALARY_CLOCK_SESSIONS.md`](SALARY_CLOCK_SESSIONS.md) **Half-open intervals** subsection
- **Category**: People / Hours / Salary sync

**`20270408160000_invoice_allocation_lines_for_job_summary.sql`**
- **Purpose**: **Job Summary** tab **Parts Cost** — per-invoice supply-house lines allocated to jobs (not only rolled-up totals)
- **Changes**: **`get_invoice_allocation_lines_for_jobs(p_job_ids uuid[])`** — `RETURNS TABLE` (**`job_id`**, **`invoice_id`**, **`allocated_amount`**, invoice metadata, **`supply_house_name`**, **`pct`**); **`STABLE`**, **`SECURITY DEFINER`**, job visibility matches **`get_invoice_amounts_for_jobs`**; **`GRANT EXECUTE`** to **`authenticated`**
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx) Job Summary **Parts Cost**
- **Category**: Jobs / Materials / Invoices

**`20270408161000_tally_staff_split_save_align_subcontractor_targets.sql`**
- **Purpose**: **Stale tally staff follow-up** — when **dev** / **master_technician** / **assistant** saves Mercury **job splits** for a **subcontractor’s** linked card, allow any **`jobs_ledger`** row the staff search could return (align with **`search_jobs_for_tally_mercury_assign_as_user`**), instead of requiring **`jobs_ledger_team_members`** per job
- **Changes**: **`CREATE OR REPLACE`** **`replace_mercury_job_splits_for_linked_card_as_staff`**
- **Impact**: [`MercuryTransactionAllocationsModal.tsx`](../src/components/MercuryTransactionAllocationsModal.tsx) **`tallyActAsUserId`** save path
- **Category**: Dashboard / Job Parts Tally

**`20270408163000_person_offsets_employee_credit_type.sql`**
- **Purpose**: **`person_offsets`** — **`employee_credit`** type for amounts **owed to** the person (e.g. overpayment held as a pending offset); distinct from **backcharge** / **damage** deductions
- **Changes**: Replace **`person_offsets_type_check`** — **`CHECK (type IN ('backcharge', 'damage', 'employee_credit'))`**; **`COMMENT ON TABLE`**
- **Impact**: [`PersonOffsetFormModal.tsx`](../src/components/pay/PersonOffsetFormModal.tsx), [`People.tsx`](../src/pages/People.tsx) **Offsets** + pay HTML, [`PayStubLessModal.tsx`](../src/components/pay/PayStubLessModal.tsx) (**Employee credit** listed, **Apply** disabled); [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.252
- **Category**: People / Pay

#### April 10, 2026

**`20270410120000_invoice_linked_payments_partial_mark_paid.sql`**
- **Purpose**: **Partial invoice payments** — link **`jobs_ledger_payments`** rows to **`jobs_ledger_invoices`**; **`mark_invoice_paid`** accepts optional **`p_amount`**, **`p_paid_on`**, **`p_note`** (remaining balance when amount omitted); **`mark_job_paid`** same optional fields for whole-job billed payments; **`mark_invoice_paid_from_stripe`** applies **remainder** after prior **`invoice_id`** payments and sets **`invoice_id`** on insert (idempotent if already **paid**)
- **Changes**: **`invoice_id`** on **`jobs_ledger_payments`**; **`DROP`/`CREATE`** RPCs (replace single-arg **`mark_invoice_paid`** / **`mark_job_paid`** with defaulted-args versions)
- **Impact**: [`BilledPaymentConfirmationModal.tsx`](../src/components/jobs/BilledPaymentConfirmationModal.tsx), [`Jobs.tsx`](../src/pages/Jobs.tsx), [`Dashboard.tsx`](../src/pages/Dashboard.tsx), [`stripe-webhook`](../supabase/functions/stripe-webhook/index.ts); [`database.ts`](../src/types/database.ts)
- **Category**: Jobs / Billing

**`20270410130100_drop_duplicate_mark_invoice_paid_overload.sql`**
- **Purpose**: Fix PostgREST **`mark_invoice_paid`** RPC ambiguity when a stray overload **`(uuid, date, text, numeric)`** exists alongside the canonical **`(uuid, numeric, date, text)`** from **`20270410120000`** — **`DROP FUNCTION IF EXISTS`** the duplicate signature only
- **Changes**: **`DROP FUNCTION IF EXISTS public.mark_invoice_paid(uuid, date, text, numeric)`**
- **Impact**: Single **`mark_invoice_paid`** overload; regenerate **`database.ts`** if duplicate union arm disappears
- **Category**: Jobs / Billing

**`20270410130300_stripe_webhook_events_dedupe.sql`**
- **Purpose**: **Stripe webhook dedupe log** — **`stripe_webhook_events`** stores **`stripe_event_id`** (unique) plus payload snapshot for **`invoice.*`**, **`payment_intent.*`**, **`charge.*`**; **`stripe-webhook`** inserts before processing and bails on duplicate
- **Changes**: **`CREATE TABLE`** + indexes; **dev-only** SELECT RLS (`is_dev()`)
- **Impact**: [`stripe-webhook`](../supabase/functions/stripe-webhook/index.ts); Banking **Stripe** → **Data** ([`BankingStripeWebhookEventsPanel.tsx`](../src/components/BankingStripeWebhookEventsPanel.tsx)); [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.284
- **Category**: Jobs / Billing / Dev tooling

#### April 19, 2026

**`20270419120001_ar_bank_allocations_breakdown.sql`**
- **Purpose**: **`list_ar_allocations_for_mercury_transaction`** ( **`jobs_ledger_payments`** linked to a Mercury row, with job/invoice labels); **`CREATE OR REPLACE`** **`list_mercury_transactions_for_bank_payments`** / **`count_mercury_transactions_for_bank_payments`** with **`includeFullyApplied`** only — inadvertently omitted **`returned`** and **`includeHiddenArDeposits`** (restored in **`20270419120002`**)
- **Impact**: [`BankPaymentsModal.tsx`](../src/components/jobs/BankPaymentsModal.tsx) **Applied to jobs** breakdown; list/count filter
- **Category**: Jobs / Banking / AR

**`20270419120002_list_mercury_bank_payments_returned_column.sql`**
- **Purpose**: Restore **`returned`** on **`list_mercury_transactions_for_bank_payments`** and **`includeHiddenArDeposits`** (or legacy **`includeFullyApplied`**) visibility for zero-remainder and **mercury_transaction_ar_returned** rows; align **`count_mercury_transactions_for_bank_payments`** with the same rules (**fixes regression** from **`20270419120001`** dropping the join)
- **Changes**: **`CREATE OR REPLACE`** both RPCs; **`LEFT JOIN`** **`mercury_transaction_ar_returned`**
- **Impact**: [`BankPaymentsModal.tsx`](../src/components/jobs/BankPaymentsModal.tsx); types **`returned`** on list returns
- **Category**: Jobs / Banking / AR

#### April 25, 2026

**`20270425120000_allow_ready_to_bill_migrate_job_ledger_delete.sql`**
- **Purpose**: **`migrate_job_ledger_costs_and_delete`** — allow source **`jobs_ledger.status`** **`working`** or **`ready_to_bill`** (invoices, payments, `payments_made`, collect-payment flow guards unchanged; supersedes **Working**-only check from **`20270424120000_migrate_job_ledger_costs_and_delete.sql`**)
- **Changes**: **`CREATE OR REPLACE FUNCTION`**; updated first billing-guard branch and function **`COMMENT`**
- **Impact**: [`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx) **`billingBlockedForMigrate`**; [`RECENT_FEATURES.md`](RECENT_FEATURES.md) v2.394
- **Category**: Jobs / Billing / RPC

**`20270426120000_checklist_tech_tree.sql`**
- **Purpose**: **Checklist → Roadmap** — groups, per-group tasks, task assignees, prerequisite edges; RLS using **`is_dev_or_master_or_assistant()`** for structure and assignee/staff task completion.
- **Changes**: **`CREATE TABLE`** **`checklist_tech_tree_groups`**, **`checklist_tech_tree_group_tasks`**, **`checklist_tech_tree_task_assignees`**, **`checklist_tech_tree_edges`**
- **Impact**: [`Checklist.tsx`](../src/pages/Checklist.tsx) **`?tab=roadmap`**, [`ChecklistTechTreeTab.tsx`](../src/components/checklist/ChecklistTechTreeTab.tsx)
- **Category**: Checklist

**`20270427120000_checklist_tech_tree_multi_roadmap.sql`**

- **Purpose**: **Checklist → Roadmap** — multiple named roadmaps (`checklist_tech_tree_roadmaps`), **`roadmap_id`** on groups, **`checklist_tech_tree_roadmap_members`** (viewer/editor); backfill **Default** + viewer rows for all non-archived users; RLS helpers **`can_select_checklist_tech_tree_roadmap`**, **`can_edit_checklist_tech_tree_structure_for_roadmap`**, **`is_checklist_tech_tree_staff_or_primary`**.
- **Impact**: Roadmap tab picker and members UI; URL **`?tab=roadmap&roadmap=<uuid>`**
- **Category**: Checklist

### March 2026 — "2027"-typo filenames (archived pre-baseline)

#### March 31, 2026

**`20270331150000_company_calendar_america_chicago.sql`**
- **Purpose**: Unify company calendar (`work_date` “today”, editable week gates, salary “today” RLS, template default timezone) on **America/Chicago**
- **Changes**: `UPDATE` salary templates/overrides from `America/Denver` → `America/Chicago`; `ALTER` default timezone; recreate salary day-override policies; `CREATE OR REPLACE` `salary_sync_one_user_clock_sessions`, `sync_salary_clock_sessions_for_day`, `split_own_clock_session_segments`, `split_own_clock_session_cluster`, `replace_own_clock_session_cluster_mixed`, `leader_split_clock_session_segments`, `leader_split_clock_session_cluster`, `leader_replace_clock_session_cluster_mixed` (`v_tz` + messages)
- **Impact**: Dashboard clock “today”, My Time week range (`dateUtils`), split/replace RPC week windows, Settings salary defaults, Edge `sync-salary-sessions` cron date
- **Category**: Platform / Hours / People

**`20270331160000_users_read_own_people_pay_config.sql`**
- **Purpose**: Allow any authenticated user to **SELECT** their own **`people_pay_config`** row for Settings **Salaried workday** (`SalaryWorkScheduleSettings` loads `is_salary` by `person_name` = `users.name`)
- **Changes**: `DROP POLICY IF EXISTS "Users can read own people pay config row"`; `CREATE POLICY` **FOR SELECT** `USING` (exists `users` row for `auth.uid()` with `btrim(name) = btrim(people_pay_config.person_name)`); `COMMENT ON POLICY`
- **Impact**: Superintendent, primary, estimator, subcontractor (and others not pay-master / assistant / cost-matrix-shared) who are salaried see the workday editor; still no INSERT/UPDATE on `people_pay_config` without pay access
- **Category**: People / RLS / Settings

**`20270331170000_user_time_off.sql`**
- **Purpose**: **`user_time_off`** — per-user time-off ranges (`start_date`/`end_date`, `kind`) for **Calendar** and salary sync
- **Changes**: Create table + index `(user_id, start_date, end_date)`; RLS SELECT (self, `salary_schedule_staff_or_self_target`, team lead), INSERT/UPDATE/DELETE self-only
- **Impact**: Settings **Unpaid time off**; `/calendar` chips when salaried; input for **`salary_sync_one_user_clock_sessions`** time-off skip. **`kind`** became **`unpaid` only** in **`20270331190000`**
- **Category**: People / Calendar / RLS

**`20270331180000_salary_sync_respect_user_time_off.sql`**
- **Purpose**: On company **`work_date`** covered by **`user_time_off`**, delete **non-final** `clock_sessions` with **`origin = 'salary_schedule'`** and skip opening new salary sessions
- **Changes**: `CREATE OR REPLACE` **`salary_sync_one_user_clock_sessions`** with early PTO check + `DELETE` guarded by `approved_at`/`rejected_at`/`revoked_at` null; re-comment + `REVOKE ALL` on function
- **Impact**: PTO days no longer show **On shift** from auto salary sessions after sync
- **Category**: People / Hours / Dashboard

**`20270331190000_user_time_off_unpaid_only.sql`**
- **Purpose**: **`user_time_off.kind`** is **`unpaid` only** (backfill + constraint + default)
- **Changes**: `UPDATE` legacy `kind` → `unpaid`; drop/recreate `user_time_off_kind_check` **CHECK (`kind = 'unpaid')`**; `ALTER COLUMN kind SET DEFAULT 'unpaid'`; column comment
- **Impact**: Settings UI and Calendar labels are unpaid-only; inserts must satisfy constraint
- **Category**: People / Calendar

**`20270331191000_salary_template_exclude_weekends.sql`**
- **Purpose**: Default **Mon–Fri** salary materialization: skip **Sat–Sun** unless a **meaningful** `salary_work_schedule_day_overrides` row exists for that `work_date`
- **Changes**: `salary_work_schedule_templates.exclude_weekends` (NOT NULL DEFAULT true); `CREATE OR REPLACE` **`salary_sync_one_user_clock_sessions`** — after PTO and template load, if `exclude_weekends` and ISO weekend and not meaningful override, `DELETE` non-final `salary_schedule` rows for that day and `RETURN`
- **Impact**: Settings **Weekdays only** checkbox; Calendar **`resolveCalendarWorkday`** matches sync; optional weekend work via **Custom schedule for this date**
- **Category**: People / Hours / Calendar

**`20270331193000_writeups_templates_and_submissions.sql`**
- **Purpose**: **Writeups** — HR-style forms on People (**Writeups** tab; `writeup_templates`, `writeups`, enum **`writeup_disclosure`**)
- **Changes**: Create **`writeup_disclosure`**, **`writeup_templates`** (`schema` JSONB blocks), **`writeups`** (subject/filled_by FK to **`users`**, draft vs submitted, **`answers` JSONB**); RLS staff bundle matching contracts; submitted rows not updatable (draft UPDATE only); draft DELETE for staff, submitted DELETE for dev
- **Impact**: People **Writeups** tab; template builder + list/filter by subject; **Discussed with subject** / **Withheld from subject** on submit
- **Category**: People / RLS

**`20270402100000_salary_sync_continuous_skip_insert_when_split_segments_exist.sql`**
- **Purpose**: Avoid a **second** auto **`salary_schedule`** row at **`t_start`** after a **continuous** session was **split** into rows with **`salary_segment_index` 1..N** (no **`NULL`** index row remains for sync to find)
- **Changes**: **`salary_sync_one_user_clock_sessions`** — in **`v_mode = 'continuous'`**, when no pending **`salary_segment_index IS NULL`** row exists, **skip** INSERTs if **`EXISTS`** pending **`salary_schedule`** rows with **non-null** **`salary_segment_index`** (same non-final guards as elsewhere); updated function **`COMMENT`** + **`REVOKE ALL`**
- **Impact**: **`sync_salary_clock_sessions_for_user_day`**, cron **`sync-salary-sessions`**, and client **`syncSalaryClockSessionsForUserDay`** no longer recreate a duplicate overlapping session after split + sync
- **History hygiene**: Three mistaken **empty** files (`20260403062347`, `20260403062432`, `20260403062639`, duplicate slug) were removed from the repo and those version rows **reverted** on the linked DB via **`supabase migration repair --status reverted`**. This file is the single canonical migration for the behavior above.
- **Category**: People / Hours / Dashboard

**`20270331140000_salary_schedule_and_clock_origin.sql`**
- **Purpose**: Salaried 8h schedule templates, optional day overrides, `clock_sessions.origin` / `salary_segment_index`, and sync RPCs for auto open/close salary sessions
- **Changes**: Tables `salary_work_schedule_templates`, `salary_work_schedule_day_overrides`; unique partial indexes on salary sessions; restrict client INSERT to `user_punch`; `sync_salary_clock_sessions_for_day` (service_role), `sync_salary_clock_sessions_for_user_day` (authenticated); internal `salary_sync_one_user_clock_sessions`
- **Impact**: Settings Salaried workday; Edge Function `sync-salary-sessions`; Dashboard On shift / Off shift
- **Category**: People / Hours / Dashboard

#### March 24, 2026

**`20270324120000_add_last_report_at_to_list_assigned_jobs.sql`**
- **Purpose**: Add last report timestamp to subcontractor Assigned Jobs Dashboard cards
- **Changes**: DROP and recreate `list_assigned_jobs_for_dashboard()`; add `last_report_at TIMESTAMPTZ` to return type (subquery: `MAX(reports.created_at)` for job)
- **Impact**: Subcontractor Dashboard Assigned Jobs cards show "Open X" (time since last report) for "time since last report" display
- **Category**: Dashboard / Reports

#### March 27, 2026

**`20270327120000_user_app_activity_viewers.sql`**
- **Purpose**: Allow dev to grant assistant / master_technician / primary org-wide read on `user_app_activity_daily`
- **Changes**: Create `user_app_activity_viewers` with RLS; trigger restricts `viewer_user_id` to eligible roles; replace `user_app_activity_daily` SELECT policy to include allowlist
- **Impact**: People → Activity tab; dev grant/revoke UI
- **Category**: People / RLS

**`20270327130000_people_labels.sql`**
- **Purpose**: Normalized per-master roster labels and `people_labels` junction (e.g. peer review cohorts); FK integrity trigger
- **Changes**: Create `labels` (`master_user_id`, `name`, `slug`, UNIQUE `(master_user_id, slug)`); `people_labels` (`person_id`, `label_id`); `enforce_people_labels_same_master` BEFORE INSERT/UPDATE trigger; helper functions `user_can_read_labels_for_master`, `user_can_write_labels_for_master`; RLS for `authenticated` (read scope mirrors roster + superintendent adoption; write: dev, owning master, assistant); indexes on `label_id` / `person_id`
- **Impact**: `src/lib/labels.ts` helpers; optional UI to assign labels / filter peers later
- **Category**: People / RLS

**`20270327140000_user_labels.sql`**
- **Purpose**: Assign the same master-scoped `labels` catalog to login users without a `people` row (account-only users)
- **Changes**: Create `user_labels` (`user_id`, `label_id`); `enforce_user_labels_scope_master` BEFORE INSERT/UPDATE trigger (tagged user must be in scope for `labels.master_user_id`: self master/dev, `master_assistants`, `master_superintendents`, or `people` email match); RLS aligned with `people_labels` (join + `user_can_write_labels_for_master`)
- **Impact**: People → Users dev tag UI uses `people_labels` when a roster row exists, else `user_labels`; `setUserLabels` / `fetchUserLabelsForUserIds` in `src/lib/labels.ts`
- **Category**: People / RLS

**`20270328120000_user_tag_org.sql`**
- **Purpose**: Explicit per-login-user tag catalog org (`user_id` → `master_user_id`) for People → Users tags; read-only hints (adoption, jobs) stay in app code
- **Changes**: Create `user_tag_org` (`set_by`, `updated_at`, trigger); RLS dev read/write all, authenticated **SELECT** own row; **REPLACE** `enforce_user_labels_scope_master` to allow inserts when `user_tag_org` matches label master
- **Impact**: `src/lib/tagOrg.ts`; People → Users (dev) Tag org dropdown, signals, Clear override
- **Category**: People / RLS

#### March 29, 2026

**`20270329120000_list_feedback_peer_candidates_shared_labels_final.sql`**
- **Purpose**: Authoritative **`list_feedback_peer_candidates`** implementation: peers sharing at least one **`label_id`** with the reviewer (`user_labels` for reviewer; peers via `user_labels` or `people_labels`). Supersedes roster-based definitions from **`20260628141000`**–**`20260628141700`** on databases that applied those migrations.
- **Changes**: `DROP FUNCTION IF EXISTS` + `CREATE OR REPLACE` with `shared_tag_count`, `UNION ALL`, order and cap 5000; `COMMENT`; `GRANT EXECUTE` to `authenticated`
- **Impact**: Team Feedback peer picker (Settings preview and in-app wizard) uses label intersection only, not master roster union
- **Category**: Team Feedback / RPC

**`20270329140000_team_feedback_submissions_select_own.sql`**
- **Purpose**: Allow submitters to **read their own** `team_feedback_submissions` row after INSERT (PostgREST `insert().select('id')` requires SELECT on returned rows).
- **Changes**: `CREATE POLICY "team_feedback_submissions_select_own"` on `public.team_feedback_submissions` FOR SELECT TO `authenticated` USING (`reviewer_user_id = auth.uid()`). Complements existing dev-only SELECT-all policy.
- **Impact**: Non-dev users can complete team feedback submit flow without **403** on the returning read; dev reporting unchanged
- **Category**: Team Feedback / RLS

**`20270329150000_pay_stub_additional_lines.sql`**
- **Purpose**: **Additional** pay on a stub (quantity × rate per line); **Net Pay** = `gross_pay` − sum(`pay_stub_deductions`) + sum(generated `line_total`); installments stay capped at Net Pay.
- **Changes**: Create `pay_stub_additional_lines` (`line_total` generated as `round(quantity * rate, 2)` STORED); RLS same pattern as `pay_stub_deductions`; replace `validate_pay_stub_payments_vs_net` and `pay_stub_payments_enforce_total_fn` to add additional sum; AFTER trigger on additional lines mirroring deductions validation; update `pay_stub_payments` table comment.
- **Impact**: People **Payroll** tab **Additional** column + modal; Less modal receives **additionalSum** for net; print order Additional → Less → Net Pay
- **Category**: People / Pay Stubs

**`20270329180000_housing_units_and_possessions.sql`**
- **Purpose**: Company housing units and dated user assignments (mirror **vehicles** / **vehicle_possessions**)
- **Changes**: Create `housing_units` (address, rent/utilities/insurance per week); `housing_possessions` (`housing_id`, `user_id`, `start_date`, `end_date` nullable); RLS aligned with vehicles (dev, pay-approved master, assistant-of, assistant)
- **Impact**: People → **Housing** tab; pay report HTML **Housing** block after vehicles when possession overlaps stub period
- **Category**: People / RLS

**`20270329190000_replace_own_clock_session_cluster_mixed.sql`**
- **Purpose**: Dashboard **My Time** editor: replace **N** time-contiguous sessions (mixed **job_ledger_id** / **bid_id**) with **M** segments in one transaction; optional **`job_ledger_id`** / **`bid_id`** per JSON segment (omit or null = no link)
- **Changes**: `CREATE OR REPLACE FUNCTION public.replace_own_clock_session_cluster_mixed(p_session_ids uuid[], p_segments jsonb)`; same auth/week/reject/revoke/approved rollback/DELETE/INSERT/lat-lng pattern as `split_own_clock_session_cluster`, but **no** same-job requirement between rows; **≥ 1** segment (supports merge-to-one-row); **GRANT EXECUTE** to `authenticated`
- **Impact**: `replaceOwnClockSessionClusterMixed` in `src/lib/splitOwnClockSessionSegments.ts`; heterogeneous strips and uncut multi-row time reshapes
- **Category**: Clock / RPC / Dashboard

**`20270329210000_workflow_step_line_items_item_date.sql`**
- **Purpose**: Optional user-entered date on workflow step line items
- **Changes**: `ALTER TABLE public.workflow_step_line_items ADD COLUMN item_date date NULL`; column comment
- **Impact**: Workflow Add/Edit Line Item date field; Line Items For Office Date column; clipboard bulk import sets `item_date` per row
- **Category**: Workflow

### March 2026

#### March 20, 2026

**`20260320120000_add_bid_number_to_bids.sql`**
- **Purpose**: Add short identifier for bids (like HCP for jobs)
- **Changes**: Add `bid_number TEXT DEFAULT ''` to `bids`; index `idx_bids_bid_number`
- **Impact**: Bids page form/list; search_bids_for_clock; clock session displays
- **Category**: Bids

**`20260320120001_search_bids_for_clock_add_bid_number.sql`**
- **Purpose**: Include bid_number in search and return
- **Changes**: Add `bid_number` to `search_bids_for_clock` SELECT and WHERE (ILIKE search)
- **Impact**: Clock In/Update Focus unified search; bid results show B456 format
- **Category**: Bids / Clock Sessions

**`20260320120002_bid_number_auto_generate.sql`**
- **Purpose**: Auto-generate bid_number for new bids; backfill existing
- **Changes**: Create `bids_bid_number_seq`; backfill bids by created_at (oldest first); `set_bid_number_if_empty` BEFORE INSERT trigger
- **Impact**: New bids get next number; Bid # read-only in UI when creating
- **Category**: Bids

**`20260320120004_prevent_estimator_primary_edit_bid_number.sql`**
- **Purpose**: Restrict Bid # editing to dev, master_technician, assistant
- **Changes**: `prevent_bid_number_update_by_estimator_primary` BEFORE UPDATE trigger
- **Impact**: Estimator and primary cannot change bid_number; UI shows read-only for them
- **Category**: Bids / Access Control

**`20260320130000_clock_sessions_pay_insert.sql`**
- **Purpose**: Pay-access can INSERT clock sessions (for split session in People Hours)
- **Changes**: Add RLS policy "Pay access can insert clock sessions" on `clock_sessions` FOR INSERT WITH CHECK (is_pay_approved_master OR is_assistant_of_pay_approved_master OR is_assistant)
- **Impact**: People Hours Edit modal can split sessions by creating two new sessions
- **Category**: Hours / Clock Sessions / RLS

**`20260320140000_add_project_id_to_jobs_ledger.sql`**
- **Purpose**: Link Jobs (billing) to Projects (multi-phase work)
- **Changes**: Add `project_id` (nullable FK → projects, ON DELETE SET NULL) to `jobs_ledger`; trigger `jobs_ledger_project_master_match` (job owner must match project owner when linked); RLS updates for superintendent project-level access; reports policy and `list_reports_with_job_info` for jobs with project_id
- **Impact**: Jobs can optionally belong to a project; Jobs page project selector; Projects page shows linked jobs and "Create Job"; superintendents with project assignment see linked jobs
- **Category**: Jobs / Projects / RLS

#### March 21, 2026

**`20260321120002_create_person_licenses.sql`**
- **Purpose**: Licenses per person (plumber, journeyman, etc.)
- **Changes**: Create `person_licenses` (person_name, license_type, note, date_of_expiry); indexes on person_name and date_of_expiry; RLS same as pay_stubs
- **Impact**: People Licenses tab; expiring-in-30-days section; person-centric expandable table with Add/Edit/Delete
- **Category**: People / Licenses

**`20260321130000_add_cost_to_company_to_person_licenses.sql`**
- **Purpose**: Add optional cost-to-company dollar amount per license (e.g. renewal fee)
- **Changes**: Add `cost_to_company NUMERIC(10, 2) DEFAULT NULL` to `person_licenses`
- **Impact**: People Licenses tab shows Cost to Company column; Add/Edit license modal has Cost to Company ($) input
- **Category**: People / Licenses

**`20260321140000_create_person_license_cost_lines.sql`**
- **Purpose**: Replace single cost_to_company with multiple cost lines per license (amount, note, date)
- **Changes**: Create `person_license_cost_lines` (person_license_id, amount, note, date); RLS same as person_licenses
- **Impact**: Licenses tab Cost to Company column shows sum of cost lines; inline sub-rows for Add/Edit/Delete cost lines
- **Category**: People / Licenses

**`20260321150000_migrate_cost_to_company_to_lines.sql`**
- **Purpose**: Migrate existing cost_to_company to cost lines, drop column
- **Changes**: INSERT one cost line per license where cost_to_company IS NOT NULL; DROP COLUMN cost_to_company
- **Impact**: Existing cost data preserved in person_license_cost_lines
- **Category**: People / Licenses

**`20260321120001_add_supply_house_invoice_to_line_items.sql`**
- **Purpose**: Link workflow step line items to supply house invoices
- **Changes**: Add `supply_house_invoice_id` (uuid, nullable, FK → supply_house_invoices.id ON DELETE SET NULL) to `workflow_step_line_items`; index on supply_house_invoice_id
- **Impact**: Workflow Add Supply House Invoice modal; View Invoice button on linked line items
- **Category**: Workflow / Materials

#### March 24, 2026

**`20260324120000_add_customer_contacts_contact_method.sql`**
- **Purpose**: Optional contact channel on general customer outreach rows (Builder Review / Bid Board customer notes UX parity with bid submission entries)
- **Changes**: `ALTER TABLE customer_contacts ADD COLUMN IF NOT EXISTS contact_method text` (nullable); comment on column
- **Impact**: `CustomerNotesTable` and unified **All notes** on Bid Board can store/display/edit contact method; no new RLS (existing table policies cover the column)
- **Category**: Bids / Customers

#### March 26, 2026

**`20260326120000_estimator_prospects_access.sql`**
- **Purpose**: Estimator Prospects CRM access flag, helper, and RLS alignment with dev/master/assistant
- **Changes**: `users.estimator_prospects_access`; `user_has_prospects_staff_access()`; prospects-related policy updates
- **Impact**: Estimators with flag can use Prospects stack per ACCESS_CONTROL
- **Category**: People / RLS / Access Control

**`20260326120100_jobs_ledger_invoices_billed_at.sql`**
- **Purpose**: Track when jobs ledger invoices become billed (`billed_at`) for aging UI
- **Changes**: Column + trigger `jobs_ledger_invoices_billed_at_fn` / `jobs_ledger_invoices_billed_at_tr`
- **Impact**: Invoice rows record/clear `billed_at` with status transitions
- **Category**: Jobs / Schema

**`20260326120200_list_feedback_peer_candidates_shared_tag_count.sql`**
- **Purpose**: Team Feedback peer RPC — `shared_tag_count` and ordering by shared labels
- **Changes**: `CREATE OR REPLACE` `list_feedback_peer_candidates()` (label intersection / cap)
- **Impact**: Peer picker sorts by shared tags
- **Category**: Team Feedback / RPC

**`20260326120300_restrict_people_insert_dev_master_assistant.sql`**
- **Purpose**: Enforce ACCESS_CONTROL — only dev, master_technician, and assistant can INSERT into `people` (not estimator, primary, etc.)
- **Changes**: Replace `Users can insert own people` WITH CHECK: `master_user_id = auth.uid()` AND (`is_dev()` OR role in master_technician, assistant)
- **Impact**: RLS blocks roster inserts for estimators; People page hides Add + client guard for same roles
- **Category**: People / RLS / Access Control

**`20260326140000_user_dashboard_preferences.sql`**
- **Purpose**: Per-user choice to show dashboard quick-action buttons at the top vs inline with pinned tabs
- **Changes**: Create `user_dashboard_preferences` (`user_id` PK, `quick_buttons_placement` `top` | `with_pins`); RLS own row only; add to `supabase_realtime` publication
- **Impact**: Settings → Dashboard buttons placement; Dashboard layout
- **Category**: Dashboard / Schema

#### March 28, 2026

**`20260328220000_split_own_allow_previous_week.sql`**
- **Purpose**: Dashboard My Time day editor — allow splitting own clock sessions for **last week** as well as the current week
- **Changes**: `CREATE OR REPLACE` `split_own_clock_session_segments`; week gate allows `work_date` in current **or** previous America/Denver Sunday–Saturday week; updated error message and function `COMMENT`
- **Impact**: `splitOwnClockSessionSegments` RPC succeeds for sessions whose `work_date` is in the prior calendar week (Denver)
- **Note (product)**: Historical migrations and RPC week gates still apply wherever those code paths are used; the **Dashboard My Time** UI now only opens **Edit time** for the **current** Denver week (`getDefaultWeekRange()`). Last week on the dashboard is display-only there.
- **Category**: Hours / Clock Sessions / RPC

**`20260328230000_split_own_clock_session_cluster.sql`**
- **Purpose**: My Time editor — replace **several** contiguous same-job/bid sessions with N segment rows in one transaction (one vertical bar UX)
- **Changes**: Create `split_own_clock_session_cluster(p_session_ids uuid[], p_segments jsonb)`; validates order, contiguity, ownership, week gate; approved rollback per removed row; delete all ids; insert segments
- **Impact**: `splitOwnClockSessionCluster` client helper; merged clock clusters can save without orphan overlapping rows
- **Category**: Hours / Clock Sessions / RPC

#### March 29, 2026

**`20260329120000_user_dashboard_goals_and_ack.sql`**
- **Purpose**: Per-user daily goal lines (managed by dev/master/assistant) and per-calendar-day acknowledgment after the “My Roles Goals” gate
- **Changes**: Create `user_dashboard_goals` (`user_id`, `body`, `sort_order`, …); create `user_daily_goals_ack` (`user_id`, `local_date` PK, `completed_at`); RLS — goals SELECT own; dev/master/assistant ALL on goals; ack ALL own rows only
- **Impact**: Settings → per-user goals editor; full-screen overlay after first clock-in of the day when goals exist; Continue writes ack for that calendar day
- **Category**: Dashboard / Schema

**`20260329042321_add_primary_superintendent_to_people_kind.sql`**
- **Purpose**: First-class **Primary** and **Superintendent** rows on `public.people` (same roster/pay pattern as other kinds)
- **Changes**: Extend `people_kind_check` with `primary`, `superintendent`; index `(master_user_id, kind)`; idempotent backfill from `master_primaries` / `master_superintendents` joined to `users` (role match; skip duplicates by master + email/name)
- **Impact**: People → Users: Primaries/Superintendents use `byKind` + Add/Edit/Archive; `allRosterNames` / Pay config / Hours; Jobs and Quickfill roster helpers; Settings dev people table kind labels
- **Category**: People / Schema

#### March 30, 2026

**`20260330021739_jobs_ledger_thread_notes.sql`**
- **Purpose**: Append-only **thread notes** on jobs (`jobs_ledger`), similar to Dashboard Dispatch `dispatch_request_notes`
- **Changes**: Create `jobs_ledger_thread_notes` (`job_id` → `jobs_ledger` ON DELETE CASCADE, `author_user_id` → `users`, `body` 1–2000 chars, `created_at`); index `(job_id, created_at)`; RLS **SELECT** / **INSERT** predicates align with `job_status_events` (same `jobs_ledger` visibility path); `jobs_ledger_thread_note_stats(p_job_ids uuid[])` RPC; add table to `supabase_realtime` publication when missing
- **Impact**: Jobs **Stages** tables: expand column for thread (Central Time display, composer); Workflow linked-job chips: chevron + panel; `useJobThreadNotes` hook
- **Category**: Jobs / Schema / RPC / Realtime

**`20260330023918_extend_thread_note_stats_drop_stage_notes.sql`**
- **Purpose**: Stages **last activity** column reads latest thread preview; remove legacy `stage_notes`
- **Changes**: Backfill `jobs_ledger_thread_notes` from non-empty `jobs_ledger.stage_notes` (author `master_user_id`, skip jobs that already have thread rows); **`DROP FUNCTION`** `jobs_ledger_thread_note_stats(uuid[])` then **`CREATE FUNCTION`** (return type adds `last_note_body`, `last_note_author_name`; `GRANT EXECUTE` to `authenticated`); `ALTER TABLE jobs_ledger DROP COLUMN stage_notes`
- **Impact**: Jobs Stages replaces Stage Notes textarea with read-only latest thread line; RPC drives preview + badges
- **Category**: Jobs / Schema / RPC

**`20260330045018_stripe_jobs_billing_invoice_columns.sql`**
- **Purpose**: Stripe invoices + **record external send** metadata on ledger invoices; webhook-safe mark paid
- **Changes**: **`customers.stripe_customer_id`** (partial unique); **`jobs_ledger_invoices`**: **`stripe_invoice_id`**, **`stripe_invoice_status`**, **`hosted_invoice_url`**, **`external_send_channel`** (CHECK: `housecallpro` \| `physical` \| `stripe_manual`), **`external_send_note`**, **`sent_to_customer_at`** (partial unique on **`stripe_invoice_id`**); **`mark_invoice_paid_from_stripe(p_invoice_id)`** (**SECURITY DEFINER**, same payment/ledger effect as **`mark_invoice_paid`**; **`REVOKE ALL`** from **`PUBLIC`**, **`GRANT EXECUTE`** to **`service_role`** only)
- **Impact**: **Invoice / Update** UI; Edge Functions **`create-stripe-invoice`**, **`stripe-webhook`**
- **Category**: Jobs / Billing / Integrations

**`20260330055116_add_jobs_ledger_invoices_primary_rtb_bundle.sql`**
- **Purpose**: Mark the ensure/Stripe **full-balance** **`ready_to_bill`** line so Stages and Dashboard can show **one** row with the parent job
- **Changes**: **`jobs_ledger_invoices.is_primary_rtb_bundle`** NOT NULL DEFAULT false; partial **unique** index on **`job_id`** WHERE **`status = 'ready_to_bill'`** AND flag true; **`CREATE OR REPLACE`** **`ensure_single_ready_to_bill_invoice_for_job`** sets the flag on **INSERT** and on amount-sync **UPDATE** (Stripe-finalized rows unchanged)
- **Impact**: **`buildReadyToBillStageRows`** / **`buildReadyToBillDashboardUnits`**; manual partial inserts stay **`false`**
- **Category**: Jobs / Billing / UX

**`20260330065236_add_customer_id_to_get_jobs_ledger_by_status.sql`**
- **Purpose**: Dashboard **Ready to Bill** job cards can gate **Invoice / Update** without a second fetch
- **Changes**: **`DROP FUNCTION`** **`get_jobs_ledger_by_status(text)`** then **`CREATE`** with **`customer_id uuid`** in **`RETURNS TABLE`** and **`SELECT`** (Postgres cannot change return row type with **`CREATE OR REPLACE`**)
- **Impact**: **`JobForDashboard`** + billing customer guard on Dashboard; **`npm run gen-types:linked`** after apply
- **Category**: Jobs / Dashboard / RPC

**`20260330150000_team_leader_assignments.sql`**
- **Purpose**: Team leader assignments (leader → member) and scoped access to member clock sessions / crew sync tables
- **Changes**: Create `team_leader_assignments` (unique leader/member pair, no self-pair); helpers `is_team_lead_for_member`, `is_team_lead_for_person_name`, `can_manage_team_leader_assignments`; RLS on assignments; extend `clock_sessions`, `people_hours`, `people_crew_jobs`, `people_crew_bids` policies for team-lead paths; publish `team_leader_assignments` to `supabase_realtime` when missing
- **Impact**: Settings → Team Hours Sharing; **People → Teams** (`?tab=teams`); Dashboard → My Team pending sessions for leaders; team leads without pay access can approve/reject member sessions
- **Category**: Hours / Clock Sessions / RLS

**`20260330160000_team_leader_approve_revoke_rpcs.sql`**
- **Purpose**: Allow `approve_clock_sessions` and `revoke_clock_sessions` for non–pay-access users when they are the team lead for the session’s user
- **Changes**: `CREATE OR REPLACE` both RPCs; per pending session, non–pay callers require `is_team_lead_for_member(auth.uid(), session.user_id)` (fail with access error if not)
- **Impact**: My Team approve/reject/revoke works for leaders who are not Pay Approved masters
- **Category**: Hours / RPCs

**`20260330170000_team_leader_clock_notify_prefs.sql`**
- **Purpose**: Child table for leader-only opt-in to receive notifications when an assigned member clocks in or out
- **Changes**: Create `team_leader_clock_notify_prefs` (`team_leader_assignment_id` UNIQUE FK → `team_leader_assignments`, `notify_enabled`, `updated_at`); RLS — SELECT/INSERT/UPDATE/DELETE when the user is the assignment’s leader or `can_manage_team_leader_assignments()`
- **Impact**: Dashboard My Team → per-member notify toggle; Edge Function `notify-team-lead-clock` (Database Webhook on `clock_sessions`)
- **Category**: Hours / Clock Sessions / RLS

#### March 27, 2026

**`20260327120000_dispatch_group_members_allow_estimator.sql`**
- **Purpose**: Task Dispatch group membership may include estimators as well as assistants (inbox + push notifications)
- **Changes**: `CREATE OR REPLACE` trigger function `dispatch_group_members_enforce_assistant` — allow `users.role` in `assistant`, `estimator`; update table/function comments
- **Impact**: Settings → Task Dispatch group can add estimators; Dashboard dispatch inbox eligibility for estimators in group; header Task Dispatch / Task buttons for estimators are client-side (`Layout.tsx`)
- **Category**: Task Dispatch / RLS / Access Control

**`20260327201115_bid_date_sent_attestation.sql`**
- **Purpose**: Persist mandatory **Bid Date Sent** attestation (modal checkboxes) on `bids`
- **Changes**: Add nullable `bid_date_sent_attested_at`, `bid_date_sent_attested_by`, and `bid_date_sent_ack_{email,phone,honesty}_{at,by}` with FK → `public.users(id)` ON DELETE SET NULL
- **Impact**: New/Edit Bid: changing **Bid Date Sent** opens attestation; save writes columns; clearing sent date clears attestations; UI shows days since sent and acknowledger
- **Category**: Bids / Schema

**`20260327220610_dispatch_request_notes.sql`**
- **Purpose**: Thread notes on Task Dispatch inbox items (Dashboard expand row)
- **Changes**: Create `dispatch_request_notes` (`request_id` FK → `dispatch_requests` ON DELETE CASCADE, `author_user_id` FK → `users`, `body`, `created_at`); index `(request_id, created_at)`; RLS SELECT same visibility as parent `dispatch_requests`; INSERT only when `author_user_id = auth.uid()` and user is dev or dispatch group member
- **Impact**: Dashboard Dispatch inbox: expand task for activity thread (preset notes, Central Time + days ago); **Marked closed** block last from `dispatch_requests` close fields; realtime refresh when notes insert (if replication enabled)
- **Category**: Task Dispatch / Schema

**`20260327225624_dispatch_inbox_note_stats_rpc.sql`**
- **Purpose**: RPC for dispatch inbox cards (note count / last activity per request)
- **Changes**: `dispatch_inbox_note_stats(p_request_ids uuid[])` — aggregates `dispatch_request_notes`; `GRANT EXECUTE` to `authenticated`
- **Impact**: Dashboard dispatch inbox can show thread stats on cards without N+1
- **Category**: Task Dispatch / RPC

**`20260327230557_team_leader_assignment_dashboard_visibility.sql`**
- **Purpose**: Per leader→member link, control whether the leader sees full **My Team** on Dashboard or **Currently clocked in** strip only
- **Changes**: Add `team_leader_assignments.dashboard_hours_visibility` (`'full'` | `'strip_only'`, default `'full'`); trigger `team_leader_assignments_dashboard_visibility_dev_only_trg` + function `team_leader_assignments_dashboard_visibility_dev_only()` — only `is_dev()` may change the column
- **Impact**: Settings → Team Hours Sharing; **People → Teams**; **Leader dashboard** (dev edits); hook/UI omit strip-only members from detailed My Team and pending banner counts; strip unchanged
- **Category**: Hours / Dashboard / RLS

### June 2026

#### June 21, 2026

**`20260621120000_dispatch_request_dismissals.sql`**
- **Purpose**: Per-user dismissals of closed dispatch requests
- **Changes**: Create `dispatch_request_dismissals` (user_id, request_id PK, dismissed_at); RLS SELECT/INSERT own rows; when dismissed, closed request hidden from that user's inbox
- **Impact**: Dispatch inbox: users can dismiss closed requests; other users still see until they dismiss
- **Category**: Task Dispatch / Schema

#### June 22, 2026

**`20260622120000_add_dispatch_closed_note.sql`**
- **Purpose**: Closed note when marking dispatch request closed
- **Changes**: Add `closed_note` (text, nullable) to `dispatch_requests`; required when closing (enforced in app)
- **Impact**: Closing a dispatch request requires user to enter a note
- **Category**: Task Dispatch / Schema

#### June 23, 2026

**`20260623190000_revoke_superintendent_jobs_billing.sql`**
- **Purpose**: Revoke superintendent access to Jobs billing data (jobs_ledger and child tables)
- **Changes**: Drop policies that included `superintendent` and `can_access_project_row`; recreate policies without them on jobs_ledger, jobs_ledger_materials, jobs_ledger_invoices, jobs_ledger_payments, jobs_ledger_fixtures, jobs_ledger_team_members, jobs_tally_parts, job_status_events
- **Impact**: Superintendents can no longer read or modify Jobs Billing tab data; correct ledger is Workflow Line Items For Office. Reports and list_reports_with_job_info unchanged.
- **Category**: Access control / Jobs / RLS

#### June 24, 2026

**`20260624000000_allow_superintendent_send_to_billing.sql`**
- **Purpose**: Allow superintendents to mark jobs Ready for Billing when job is in a project they supervise
- **Changes**: Extend `update_job_status` for `working -> ready_to_bill`: add branch allowing superintendents when job belongs to a project they are assigned to via `project_superintendents` or `master_superintendents`
- **Impact**: Dashboard Superintendent Jobs "Send to Billing" button works for superintendents; job moves to Ready to Bill
- **Category**: Jobs / Access Control

**`20260624000100_fix_cost_estimates_rls_use_helper.sql`**
- **Purpose**: Fix assistants failing to create cost estimates (RLS policy violation)
- **Changes**: Replace inline bid/users subqueries with `can_access_bid_for_pricing(bid_id)` on cost_estimates and cost_estimate_labor_rows (4 policies each)
- **Impact**: Assistants, primaries, superintendents can create and manage cost estimates without RLS recursion; aligns with bid_pricing_assignments pattern
- **Category**: Bids / RLS

**`20260624120000_cost_estimates_rls_drop_users_subquery.sql`**
- **Purpose**: Fix devs/assistants still hitting RLS when adding Bids Counts rows
- **Changes**: Remove redundant `EXISTS (SELECT 1 FROM users ...)` from cost_estimates and cost_estimate_labor_rows policies; use only `can_access_bid_for_pricing` (SECURITY DEFINER)
- **Impact**: Policies no longer fail due to users table RLS; `can_access_bid_for_pricing` already validates role internally
- **Category**: Bids / RLS

#### June 25, 2026

**Root cause**: Postgres truncates policy names to 63 characters. Long descriptive names collided or caused policies to be dropped; only `can_access_bid_for_pricing` used in recreated policies.

**`20260625120000_debug_cost_estimate_check_rpc.sql`**
- **Purpose**: Debug RPC for cost_estimate RLS diagnostics
- **Changes**: Create `debug_cost_estimate_check(p_bid_id)` — returns can_access, auth_id, user_role, bid_exists
- **Impact**: Dev diagnostics; safe to leave in prod
- **Category**: Bids / Debug

**`20260625130000_debug_cost_estimate_policies_rpc.sql`**
- **Purpose**: Debug RPC listing cost_estimates policies
- **Changes**: Create `debug_cost_estimate_policies()` — returns policyname, cmd, qual, with_check from pg_policies
- **Impact**: Dev diagnostics
- **Category**: Bids / Debug

**`20260625140000_cost_estimates_rls_recreate_all.sql`**
- **Purpose**: Recreate cost_estimates RLS with short names to avoid 63-char truncation collisions
- **Changes**: Drop all policies via pg_policies loop; recreate ce_select, ce_insert, ce_update, ce_delete using `can_access_bid_for_pricing`
- **Impact**: Fixes "new row violates row-level security policy" when only DELETE policy remained
- **Category**: Bids / RLS

**`20260625150000_cost_estimate_labor_rows_rls_recreate_all.sql`**
- **Purpose**: Same as above for cost_estimate_labor_rows
- **Changes**: Drop all policies; recreate celr_select, celr_insert, celr_update, celr_delete
- **Impact**: Bids Counts and Pricing tabs work for dev, assistant, estimator, primary
- **Category**: Bids / RLS

**`20260625160000_bid_pricing_assignments_rls_recreate_all.sql`**
- **Purpose**: Same as above for bid_pricing_assignments
- **Changes**: Drop all policies; recreate bpa_select, bpa_insert, bpa_update, bpa_delete
- **Impact**: Bids Pricing tab assignments work correctly
- **Category**: Bids / RLS

#### June 27, 2026

**`20260627120000_restore_rejected_clock_sessions.sql`**
- **Purpose**: Return rejected clock sessions to Pending (clear `rejected_at` / `rejected_by`)
- **Changes**: RLS `SELECT`/`UPDATE` for `is_dev()` on `clock_sessions`; `restore_rejected_clock_sessions(p_session_ids)` — pay/assistant, dev, or team lead for member; `GRANT EXECUTE` to `authenticated`
- **Impact**: People → Hours rejected section can “Return to pending”; dev dashboard org-wide tooling can update sessions via RPC
- **Category**: Hours / Clock Sessions / RLS

### May 2026

#### May 20, 2026 — Superintendent role

**`20260520120000_add_user_role_superintendent.sql`**
- **Purpose**: Add superintendent to user_role enum
- **Changes**: `ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'superintendent'`
- **Impact**: create-user Edge Function can create superintendent users
- **Category**: Access control / Roles

**`20260520120001_create_master_superintendents.sql`**
- **Purpose**: Adoption table for superintendents (masters adopt superintendents)
- **Changes**: Create `master_superintendents(master_id, superintendent_id)` with FKs to users; RLS for devs/masters to manage, superintendents to read who adopted them
- **Impact**: Superintendents get adoption-based access to projects, workflows, jobs, bids
- **Category**: Access control / Adoption

**`20260520120002_add_superintendent_service_type_ids.sql`**
- **Purpose**: Service type filtering for superintendents (like primary_service_type_ids)
- **Changes**: Add `superintendent_service_type_ids UUID[]` to users
- **Impact**: Devs can restrict superintendents to specific service types in Bids and Materials
- **Category**: Access control / Roles

**`20260520120003_superintendent_project_and_adoption_access.sql`**
- **Purpose**: Projects and adoption helpers for superintendent
- **Changes**: Update `can_access_project_row` and `master_adopted_current_user` to include master_superintendents
- **Impact**: Superintendents can access projects/workflows from adopted masters
- **Category**: Access control / RLS

**`20260520120004_workflow_rls_superintendent.sql`**
- **Purpose**: Workflow RLS for superintendent
- **Changes**: Add superintendent to project_workflow_steps and workflow_step_line_items policies
- **Impact**: Superintendents see stages and line items in accessible workflows
- **Category**: Access control / Workflow

**`20260520120005_superintendent_jobs_and_reports_rls.sql`**
- **Purpose**: Jobs and reports RLS for superintendent
- **Changes**: Add superintendent to list_reports_with_job_info, reports, jobs_ledger, jobs_ledger_materials, jobs_ledger_invoices, jobs_ledger_payments, jobs_tally_parts, jobs_ledger_team_members, job_status_events
- **Impact**: Superintendents access Reports, Stages, Billing, Sub Sheet Ledger tabs
- **Category**: Access control / Jobs / Reports

**`20260520120006_superintendent_people_rls.sql`**
- **Purpose**: People RLS for superintendent (Workflow roster only)
- **Changes**: Superintendent can SELECT people where master_user_id IN (adopted masters)
- **Impact**: Superintendents can assign people in Workflow Assign modal
- **Category**: Access control / People

**`20260520120007_superintendent_bids_and_customers_rls.sql`**
- **Purpose**: Bids and customers RLS for superintendent
- **Changes**: Update can_access_bid_for_pricing, superintendent_can_access_bid; add superintendent to bids, bids_gc_builders, bids_count_rows, bids_submission_entries, cost_estimates, cost_estimate_labor_rows, bids_takeoff_template_mappings, bid_pricing_assignments, bid_count_row_custom_prices; customers SELECT and INSERT (for Bids modal)
- **Impact**: Superintendents draft bids (Bid Board, Counts, Takeoff, Cost Estimate, RFI, Change Order, Lien Release); create customers from Bids
- **Category**: Access control / Bids / Customers

**`20260520120008_superintendent_materials_rls.sql`**
- **Purpose**: Materials RLS for superintendent
- **Changes**: Add superintendent to material_parts, material_part_prices, material_part_price_history, material_templates, material_template_items, purchase_orders, purchase_order_items, supply_houses
- **Impact**: Superintendents access Price book and Assembly book (subject to superintendent_service_type_ids)
- **Category**: Access control / Materials

**`20260520120010_create_project_superintendents.sql`**
- **Purpose**: Project-level superintendent assignment
- **Changes**: Create `project_superintendents(project_id, superintendent_id)` with RLS; update `can_access_project_row` to include project assignment
- **Impact**: Devs, masters, and assistants can assign superintendents to specific projects via Workflow page; superintendents gain access via adoption OR project assignment
- **Category**: Access control / Projects / Superintendent

---

### April 2026

#### April 1, 2026

**`20260401052909_mercury_transactions_ledger.sql`**
- **Purpose**: **Banking (dev)**: ledger table **`mercury_transactions`** synced from Mercury API (`sync-mercury-transactions` / **`mercury-webhook`**); **RLS** dev-only **`SELECT`**, no client writes (service role upserts)
- **Changes**: `CREATE TABLE mercury_transactions` (Mercury tx id, account, amounts, status/kind, category JSON, `raw`, `synced_at`); indexes; policies
- **Impact**: [`Banking.tsx`](../src/pages/Banking.tsx) read-only grid; Edge Functions documented in **`EDGE_FUNCTIONS.md`**
- **Category**: Banking / Integrations / RLS

**`20260401195701_mercury_account_nicknames.sql`**
- **Purpose**: **Banking (dev)**: optional friendly labels per **`mercury_account_id`**; **RLS** dev **`SELECT` / **`INSERT`** / **`UPDATE`** / **`DELETE`** (edited from the Banking UI)
- **Changes**: `CREATE TABLE mercury_account_nicknames` (`mercury_account_id` PK, `nickname` 1–120 chars, `updated_at`); dev policies; **`GRANT`** to **`authenticated`** and **`service_role`**
- **Impact**: [`Banking.tsx`](../src/pages/Banking.tsx) account filter labels, sortable grid, nickname management block
- **Category**: Banking / Integrations / RLS

#### April 2, 2026

**`20260402003356_mercury_job_allocation_note.sql`**
- **Purpose**: **Banking** Mercury job splits: optional per-allocation **`note`**; **`replace_mercury_transaction_splits`** persists **`note`** from **`p_rows`**
- **Changes**: **`ALTER TABLE mercury_transaction_job_allocations ADD COLUMN note text`**; **`CREATE OR REPLACE`** **`replace_mercury_transaction_splits`** (insert includes **`note`** via **`NULLIF(trim(elem->>'note'), '')`**)
- **Impact**: [`MercuryTransactionAllocationsModal.tsx`](../src/components/MercuryTransactionAllocationsModal.tsx) positive charge / **$**–**%** UI saves notes; [`Banking.tsx`](../src/pages/Banking.tsx) loads **`note`**
- **Category**: Banking / RLS

**`20260402120000_clock_sessions_sync_crew_assignments_trigger.sql`**
- **Purpose**: Keep **`people_crew_jobs`** / **`people_crew_bids`** aligned when **`job_ledger_id`** or **`bid_id`** changes on an **approved** **`clock_sessions`** row (strip **Assign** / **Change** without a second approve); enable Realtime for crew tables
- **Changes**: Function **`clock_sessions_sync_crew_assignments_after_job_bid()`**; trigger **`clock_sessions_sync_crew_assignments_tr`** **`AFTER UPDATE OF job_ledger_id, bid_id`**; **`PERFORM`** **`sync_crew_jobs_from_clock`** and **`sync_crew_bids_from_clock`** when **`approved_at IS NOT NULL`**, **`rejected_at`** / **`revoked_at`** null, name present; conditional **`ALTER PUBLICATION supabase_realtime ADD TABLE`** for **`people_crew_jobs`** and **`people_crew_bids`**
- **Impact**: [`CrewJobsBlock.tsx`](../src/components/CrewJobsBlock.tsx) **`postgres_changes`** subscription receives writes from approve/sync/trigger; **Quickfill** and **Jobs → Team Labor** refetch automatically
- **Category**: Hours / Clock Sessions / Crew Jobs / Realtime

**`20260401004452_attendance_incidents_subject_select_own.sql`**
- **Purpose**: Let the **subject** of an attendance incident **SELECT** their own row (Calendar NCNS chip)
- **Changes**: `CREATE POLICY "Attendance incidents subject select own"` **`FOR SELECT`** **`USING (subject_user_id = auth.uid())`**
- **Impact**: [`Calendar.tsx`](../src/pages/Calendar.tsx) can load NCNS for signed-in user without staff/team-lead role; staff policies unchanged (ORed)
- **Category**: People / RLS / Calendar

**`20260401190823_can_edit_clock_sessions_option_a_roles.sql`**
- **Purpose**: **Dashboard My Time** — broaden **`can_edit_clock_sessions_for_user`** so **master_technician**, **assistant**, and **superintendent** may use leader **split/replace-day** RPCs for **any** target user (same helper path as dev team-lead)
- **Changes**: `CREATE OR REPLACE FUNCTION can_edit_clock_sessions_for_user` with additional `EXISTS (... profiles.role IN (...))` branches; comment + **`GRANT EXECUTE`**
- **Impact**: Master / assistant / superintendent can merge or split another person’s day in **Edit time** without being that user; documented in **`RECENT_FEATURES.md`** v2.216 and **`ACCESS_CONTROL.md`**
- **Category**: Clock Sessions / People Hours / Access control

#### April 3, 2026

**`20260403051729_mercury_transactions_supabase_realtime.sql`**
- **Purpose**: **Realtime** for **`mercury_transactions`** so **Banking** / **Quickfill Banking sorting** refetch when the ledger changes (e.g. **`mercury-webhook`** upsert or **`sync-mercury-transactions`**)
- **Changes**: Conditional **`ALTER PUBLICATION supabase_realtime ADD TABLE public.mercury_transactions`** when not already published
- **Impact**: [`Banking.tsx`](../src/pages/Banking.tsx) and [`BankingSortingSnapshotSection.tsx`](../src/components/quickfill/BankingSortingSnapshotSection.tsx) **`postgres_changes`** subscriptions (debounced **`loadRows`** / **`loadMercurySnapshot`**)
- **Category**: Banking / Integrations / Realtime

#### April 4, 2026

**`20260404050732_salary_sync_boundary_open_close.sql`**
- **Purpose**: **`salary_sync_one_user_clock_sessions`** — replace per-slot canonical `UPDATE`/overlap INSERT logic with **boundary** open/ close: at each template block end set **`clocked_out_at`** on **all** still-open **`clock_sessions`** for that user/**`work_date`** to that instant (every `origin`; **`approved_at`** does not block); inside each block insert/reopen canonical **`salary_schedule`** only when **no** open exists that day; catch-up closed rows when missing; PTO / no-template / excluded-weekend paths **close remaining opens** at **`p_now`** after deleting non-final **`salary_schedule`** rows; **split** mode deletes orphan NULL-index **`salary_schedule`** rows only; **continuous** skips NULL-index catch-up/open when pending indexed **`salary_schedule`** segments exist (preserves **`20270402100000`** intent)
- **Changes**: `CREATE OR REPLACE` **`salary_sync_one_user_clock_sessions`**; updated **`COMMENT`**; **`REVOKE ALL`** (unchanged surface area)
- **Impact**: Cron **`sync-salary-sessions`** and **`sync_salary_clock_sessions_for_user_day`**; removes split-template **half-open overlap** INSERT guard from sync (see [`SALARY_CLOCK_SESSIONS.md`](SALARY_CLOCK_SESSIONS.md))
- **Category**: People / Hours / Dashboard

#### April 24, 2026

**`20260424161028_mercury_debit_card_auto_assign_user.sql`**
- **Purpose**: **Banking** — optional auto-assignment of Mercury **person**/ **user** on linked-card transactions: switch from **`auto_assign_person_id`** to **`mercury_debit_card_user_links.auto_assign_user_id`** (FK **`public.users`**, same roster as Tally / User Card Link). Replaces trigger logic so **`mercury_transaction_attributions.user_id`** is set for unattributed rows; includes **`backfill_mercury_auto_attributions_for_debit_card`** for staff to backfill a card.
- **Changes**: **`ADD COLUMN auto_assign_user_id`**; **`DROP COLUMN auto_assign_person_id`**; **`CREATE OR REPLACE`** **`mercury_transactions_apply_debit_card_auto_attribution`**; backfill RPC updated for **`user_id`**
- **Impact**: `BankingUserCardLinkModal.tsx` (since folded into [`BankingDebitCardsModal.tsx`](../src/components/banking/BankingDebitCardsModal.tsx)); see **`RECENT_FEATURES.md`** v2.401, **`PROJECT_DOCUMENTATION.md`** §15 Banking
- **Category**: Banking / Integrations

#### April 25, 2026

**`20260425064129_get_invoice_allocation_lines_website_url.sql`**
- **Purpose**: **Job Summary** — **`get_invoice_allocation_lines_for_jobs`** return shape adds **`website_url`** from **`supply_houses`** so the invoice column can open the same Materials / **Open website** URL as the supply house form.
- **Changes**: **`CREATE OR REPLACE FUNCTION`** — **`RETURNS TABLE`** + **`sh.website_url`**
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx) Job Summary **Invoices from supply houses** (and Parts detail table)
- **Category**: Jobs / Materials / Invoices

**`20260425065352_get_invoice_allocation_lines_invoice_link.sql`**
- **Purpose**: **Job Summary** — RPC adds **`invoice_link`** from **`supply_house_invoices.link`** (per-invoice **View** URL in [SupplyHousesTab](../src/components/SupplyHousesTab.tsx)), preferred over the supply house **website** in the client.
- **Changes**: **`DROP` / `CREATE FUNCTION`** — **`i.link`**
- **Impact**: [`Jobs.tsx`](../src/pages/Jobs.tsx) job summary invoice table click target
- **Category**: Jobs / Materials / Invoices

**`20260425120000_add_job_owner_override_robert.sql`**
- **Purpose**: Job owner override so devs (e.g., Robert) can create jobs assigned to another user (e.g., Malachi)
- **Changes**: Insert `app_settings` row `job_owner_override_<robert_id>` = Malachi's user ID (by name matching)
- **Impact**: Jobs page New Job uses override when present; Settings → Jobs & dispatch → Job creation overrides (dev-only) to configure
- **Category**: Jobs / Settings

#### April 23, 2026

**`20260423120001_update_bids_count_rows_order_rpc.sql`**
- **Purpose**: Batch-update sequence_order for Bids Counts drag-and-drop reordering
- **Changes**: Create `update_bids_count_rows_order(p_bid_id uuid, p_ordered_ids uuid[])` SECURITY DEFINER RPC; uses `can_access_bid_for_pricing` for access check; updates sequence_order (0-based) from array index via unnest WITH ORDINALITY
- **Impact**: Counts tab drag reorder persists in one RPC call instead of N sequential updates
- **Category**: Bids / Counts

**`20260423120000_people_crew_bids.sql`**
- **Purpose**: Bid-level team labor (parallel to `people_crew_jobs`); synced from approved clock sessions with `bid_id`
- **Changes**: Create `people_crew_bids` (work_date, person_name, crew_lead_person_name, bid_assignments JSONB); RPC `get_bids_by_ids(p_bid_ids UUID[])`; `sync_crew_bids_from_clock(p_person_name, p_work_date)`; extend `approve_clock_sessions` and `revoke_clock_sessions` to sync bid assignments when sessions have `bid_id`
- **Impact**: Bids Pricing cost breakdown shows "Team Labor (clocked)" when users have clocked in with a bid; `loadTeamLaborDataForBids` powers display
- **Category**: Bids / Hours / Clock Sessions / Crew Bids

#### April 27, 2026

**`20260427120000_fix_approve_clock_sessions_cs_scope.sql`**
- **Purpose**: Fix "missing FROM-clause entry for table cs" error in approve_clock_sessions
- **Changes**: Replace `cs.clocked_in_at` with `v_session.clocked_in_at` in loop body (cs alias is only in scope inside the FOR SELECT)
- **Impact**: Approve button in People Hours and Quickfill Hours works correctly
- **Category**: Hours / Clock Sessions / Bugfix

#### April 26, 2026

**`20260426120000_approve_clock_sessions_composite_return.sql`**
- **Purpose**: Optional fallback if `approve_clock_sessions` returns 404 via REST despite schema reload
- **Changes**: Create `approve_clock_result` composite type; change `approve_clock_sessions` from `RETURNS TABLE(...)` to `RETURNS SETOF approve_clock_result`; same logic, same response shape (array of one row)
- **Impact**: Apply only if PostgREST fails to expose the TABLE-returning version; frontend unchanged
- **Category**: Hours / Clock Sessions / RPC

#### April 22, 2026

**`20260422120000_approve_clock_sessions_crew_jobs.sql`**
- **Purpose**: Auto-create/update `people_crew_jobs` when clock sessions with `job_ledger_id` are approved or revoked
- **Changes**: Add `sync_crew_jobs_from_clock(p_person_name, p_work_date)` helper; extend `approve_clock_sessions` to call it for each (person_name, work_date) with job_ledger_id; extend `revoke_clock_sessions` to call it after each revoke when session had job_ledger_id. Percentages computed from hours; skips when crew_lead_person_name is set
- **Impact**: Approving a session with a job creates/updates Crew Jobs for that person/date; revoking recomputes or removes
- **Category**: Hours / Clock Sessions / Crew Jobs

#### March 22, 2026

**`20260322120000_search_bids_for_clock_security_definer.sql`**
- **Purpose**: Fix bid search returning 0 results for subcontractors and others blocked by bids RLS
- **Changes**: Change `search_bids_for_clock` from SECURITY INVOKER to SECURITY DEFINER; function bypasses bids RLS so subcontractors can search bids for Clock In and Dispatch; filtering by `p_service_type_ids` remains enforced in function logic
- **Impact**: Clock In, Update Focus, Dispatch, Crew Jobs / Bids, Add job or bid search now return bids for all roles
- **Category**: Bids / Clock Sessions / Task Dispatch

**`20260322120005_fix_bid_search_and_j_prefix.sql`**
- **Purpose**: Fix bids still not showing (2-arg overload) and J651/B88 search normalization
- **Changes**: DROP 2-arg `search_bids_for_clock(TEXT, UUID)` overload so frontend calls use the 3-arg SECURITY DEFINER version; `search_jobs_ledger` normalizes "J" prefix (J651 matches hcp_number 651); `search_bids_for_clock` normalizes "B" prefix (B88 matches bid_number 88)
- **Impact**: Bids now appear in search; "J651" finds job 651; "B88" finds bid 88
- **Category**: Bids / Clock Sessions / Search

**`20260322140000_contracts_rls_all_masters.sql`**
- **Purpose**: Allow all masters (not just Pay Approved) to manage contracts
- **Changes**: Update RLS on contract_templates, contract_template_documents, person_contract_assignments, person_contract_documents to include `is_master_or_dev()` in USING/WITH CHECK
- **Impact**: Non-pay-approved masters can manage contract templates and assignments
- **Category**: People / Contracts / RLS

**`20260322170000_fix_projects_rls_recursion.sql`**
- **Purpose**: Fix "infinite recursion detected in policy for relation projects" on /projects
- **Changes**: Add overload `can_access_project_row(project_id, master_user_id, customer_id)` that uses passed values instead of reading projects; add `user_assigned_to_project_as_superintendent` SECURITY DEFINER helper; update projects SELECT policy to use the overload
- **Impact**: Projects page loads without recursion; assigned-steps access path preserved
- **Category**: RLS / Bugfix / Projects

#### April 21, 2026

**`20260421120000_add_subcontractor_service_type_ids.sql`**
- **Purpose**: Subcontractor service type restrictions for Clock In and Task Dispatch
- **Changes**: Add `subcontractor_service_type_ids UUID[] DEFAULT NULL` to `users`; NULL/empty = all types
- **Impact**: Settings Active Accounts Edit/Manual Add; ClockInOutButton; DispatchTaskModal filter bids by allowed types
- **Category**: Access control / Clock Sessions / Task Dispatch

**`20260421120001_search_bids_for_clock_service_type_ids.sql`**
- **Purpose**: Support subcontractors with multiple allowed service types in bid search
- **Changes**: Add optional `p_service_type_ids UUID[]` to `search_bids_for_clock`; when non-empty, filter `WHERE b.service_type_id = ANY(p_service_type_ids)`; backward compatible with `p_service_type_id`
- **Impact**: Clock In, Update Focus, Dispatch modals pass `p_service_type_ids` for restricted subcontractors
- **Category**: Bids / Clock Sessions / Task Dispatch

#### April 20, 2026

**`20260420120000_dispatch_requests_job_bid_reference.sql`**
- **Purpose**: Task Dispatch optional job or bid reference
- **Changes**: `dispatch_requests` adds `job_ledger_id`, `bid_id` (mutually exclusive, FKs with ON DELETE SET NULL), `reference_summary` (client-set denormalized line for inbox/push); `dispatch_requests_guard_update` extended so non-devs cannot change those columns after insert
- **Impact**: Dispatch modal unified job/bid picker; Dashboard inbox and `notify-dispatch-request` can show reference text
- **Category**: Task Dispatch / Schema

#### April 19, 2026

**`20260419120000_dispatch_group_and_requests.sql`**
- **Purpose**: Task Dispatch — subs and all roles can send short messages to a dev-configured group of assistants; separate from checklist
- **Changes**: `dispatch_group_members` (PK `user_id` → `users`, trigger restricts to `role = assistant`); `dispatch_requests` (`from_user_id`, `title`, `links` text[], `status` open/closed, `closed_at`, `closed_by_user_id`); `is_dispatch_group_member()`; update guard trigger for non-dev body edits; RLS on both tables
- **Impact**: Settings (dev) Dispatch group; header Task Dispatch modal; Dashboard Dispatch inbox; Edge Function `notify-dispatch-request` for push without exposing member list
- **Category**: Access control / Notifications

#### April 15, 2026

**`20260415120000_add_location_to_reports.sql`**
- **Purpose**: Optional location capture when reports are submitted
- **Changes**: Add `reported_at_lat`, `reported_at_lng` (both NUMERIC, nullable) to `reports`
- **Impact**: NewReportModal and AdditionalReportModal request geolocation on submit; coordinates stored when permission granted; UI Maps affordance depends on RPC-returned coords (**expanded roles / own-row rules** — **`20270515120000_report_list_rpc_include_coordinates.sql`**, **`RECENT_FEATURES.md`** v2.418).
- **Category**: Reports

**`20260415120005_insert_report_add_location_params.sql`**
- **Purpose**: Allow insert_report RPC to accept optional location params
- **Changes**: Add `p_reported_at_lat`, `p_reported_at_lng` (DEFAULT NULL) to `insert_report` function
- **Impact**: Estimators submitting reports can pass location when available
- **Category**: Reports

**`20260415120006_list_reports_with_job_info_add_location.sql`**
- **Purpose**: Return reported_at_lat/lng in list_reports_with_job_info, role-gated
- **Changes**: Add reported_at_lat, reported_at_lng to RPC return; only dev/master_technician/assistant receive values; others get NULL
- **Impact**: Initial office-role-only masking for coordinates in **`list_reports_with_job_info`** / **`list_reports_for_job_ledger`** payloads. **Expanded**: **`20270515120000_report_list_rpc_include_coordinates.sql`** returns coordinates for **primary**, **superintendent**, **estimator**, and **helpers**/**subcontractor** on **own** rows (see **`RECENT_FEATURES.md`** v2.418).
- **Category**: Reports

**`20260415120007_list_my_reports_add_location.sql`**
- **Purpose**: Same role-gated location columns for list_my_reports
- **Changes**: Add reported_at_lat, reported_at_lng with same conditional as list_reports_with_job_info
- **Impact**: Initial office-role-only masking on **`list_my_reports`**. **Expanded**: **`20270515120000_report_list_rpc_include_coordinates.sql`** returns coords on the viewer’s **own** rows for **helpers** / **subcontractor** as well (**`RECENT_FEATURES.md`** v2.418).
- **Category**: Reports

**`20260415120003_add_checklist_item_links.sql`**
- **Purpose**: URL placeholders in checklist item titles
- **Changes**: Add `links text[] DEFAULT '{}'` to `checklist_items`; links[0] maps to [1], links[1] to [2], etc.
- **Impact**: Add/Edit modal has Links section; ChecklistTitleWithLinks component; Dashboard, Checklist, People display clickable links
- **Category**: Checklist

**`20260415120004_create_checklist_item_assignees.sql`**
- **Purpose**: Multi-assignee support for checklist items; junction table replaces single assigned_to_user_id
- **Changes**: Create `checklist_item_assignees` (checklist_item_id, user_id) PK; RLS for dev/master/assistant/primary + assignees read own; migrate existing data from checklist_items.assigned_to_user_id
- **Impact**: Add/Edit checklist modal uses checkboxes for multiple assignees
- **Category**: Checklist

**`20260415120001_create_checklist_instance_assignees.sql`**
- **Purpose**: Multi-assignee support for checklist instances
- **Changes**: Create `checklist_instance_assignees` (checklist_instance_id, user_id) PK; same RLS pattern; migrate from checklist_instances.assigned_to_user_id
- **Impact**: Dashboard, Checklist, People fetch instances via checklist_instance_assignees
- **Category**: Checklist

**`20260415120002_drop_checklist_assigned_to_user_id.sql`**
- **Purpose**: Remove legacy single-assignee columns; RLS policies updated to use junction tables
- **Changes**: Drop `assigned_to_user_id` from checklist_items and checklist_instances; recreate RLS policies to use checklist_item_assignees and checklist_instance_assignees
- **Impact**: All checklist assignee logic uses junction tables
- **Category**: Checklist

**Note**: April 15 migrations share timestamps with Reports migrations; Supabase runs them in lexical filename order.

#### April 16, 2026

**`20260416000000_add_stage_notes_to_jobs_ledger.sql`**
- **Purpose**: Short note for Stages tab
- **Changes**: Add `stage_notes TEXT` to `jobs_ledger`
- **Impact**: Stages tab Stage Notes column; editable by any user with job access
- **Category**: Jobs / Stages

**`20260416120000_create_user_completed_task_mute_preferences.sql`**
- **Purpose**: User preference to mute completed task push notifications (global)
- **Changes**: Create `user_completed_task_mute_preferences` (user_id PK, muted_until timestamptz); RLS for users to manage own row
- **Impact**: Settings and Dashboard mute modal; send-checklist-notification skips sending when recipient has muted_until > now
- **Category**: Checklist / Notifications
- **Note**: Superseded by April 17 migrations; replaced with per-task `user_checklist_item_mute_preferences`

**`20260416062502_hours_days_correct_authenticated_select.sql`**
- **Purpose**: Let all signed-in users see which `work_date` values are marked correct (company-wide lock)
- **Changes**: RLS policy `FOR SELECT TO authenticated USING (true)` on `hours_days_correct`; INSERT/DELETE unchanged (pay-approved master / assistant)
- **Impact**: Dashboard can hide My Time / strip editors for locked days without widening write access
- **Category**: People / Hours

#### April 17, 2026

**`20260417000000_add_estimated_completion_date_to_jobs_ledger.sql`**
- **Purpose**: Optional estimated completion date for jobs
- **Changes**: Add `estimated_completion_date DATE` to `jobs_ledger`
- **Impact**: Stages tab; Ham mode -1/+1 buttons adjust this date
- **Category**: Jobs / Stages
- **Note**: Renamed to **`last_bill_date`** in **`20260408014106_rename_estimated_completion_to_last_bill_date_and_fix_rtb_rpc.sql`** (April 8, 2026).

**`20260417120000_create_user_checklist_item_mute_preferences.sql`**
- **Purpose**: Per-task mute: user mutes completed-task push notifications for a specific checklist item
- **Changes**: Create `user_checklist_item_mute_preferences` (user_id, checklist_item_id, muted_until) PK; RLS for users to manage own rows
- **Impact**: ChecklistItemMuteModal; inline bell-off icon on Checklist Today, Manage, Dashboard for notification recipients; Settings Muted Tasks list; send-checklist-notification checks per-task mute by checklist_item_id
- **Category**: Checklist / Notifications

**`20260417120001_drop_user_completed_task_mute_preferences.sql`**
- **Purpose**: Remove global mute table; replaced by per-task user_checklist_item_mute_preferences
- **Changes**: DROP TABLE user_completed_task_mute_preferences
- **Impact**: Global mute removed; per-task mute only
- **Category**: Checklist / Notifications

#### April 18, 2026

**`20260418061005_count_mercury_transactions_for_bank_payments.sql`**
- **Purpose**: Dashboard **Unallocated bank deposits** count and Jobs **Bank Payments** parity — same eligibility filter + remainder rules as **`list_mercury_transactions_for_bank_payments`**
- **Changes**: Create **`count_mercury_transactions_for_bank_payments(p_filter jsonb)`** (SECURITY DEFINER; dev / master_technician / assistant / primary)
- **Impact**: [`useArBankUnallocatedCount.ts`](../src/hooks/useArBankUnallocatedCount.ts); [`DashboardArBankUnallocatedBanner.tsx`](../src/components/DashboardArBankUnallocatedBanner.tsx)
- **Category**: Banking / Accounts Receivable / Dashboard

**`20260418063154_ar_sorting_exclude_counterparty_note.sql`**
- **Purpose**: **Accounts Receivable Sorting** — optional case-insensitive substring exclusions on Mercury **`counterparty_name`** and **`note`** (no SQL `LIKE` metacharacters)
- **Changes**: Replace **`list_mercury_transactions_for_bank_payments`** to apply **`excludeCounterpartyContains`** / **`excludeNoteContains`** from **`p_filter`**; align **`count_mercury_transactions_for_bank_payments`** with the same logic
- **Impact**: [`bankingSortingConfig.ts`](../src/lib/bankingSortingConfig.ts); [`BankingSortingConfigModal.tsx`](../src/components/BankingSortingConfigModal.tsx); [`BankPaymentsModal.tsx`](../src/components/jobs/BankPaymentsModal.tsx)
- **Category**: Banking / Accounts Receivable

**`20260418073359_bank_payments_kind_badges_app_settings_doc.sql`**
- **Purpose**: Document **`app_settings.key`** **`bank_payments_kind_badges_v1`** for org-wide Jobs **Bank Payments** Mercury Kind badge JSON (no DDL; no seed row)
- **Changes**: Comment-only migration (`SELECT 1`) so local-only **`localStorage`** fallback stays correct before first dev upsert
- **Impact**: [`bankPaymentsKindBadges.ts`](../src/lib/bankPaymentsKindBadges.ts); [`appSettingsKeys.ts`](../src/lib/appSettingsKeys.ts)
- **Category**: Banking / Accounts Receivable / Settings

**`20260418074400_bank_payments_sorting_config_app_settings_doc.sql`**
- **Purpose**: Document **`app_settings.key`** **`bank_payments_sorting_config_v1`** for org-wide Jobs **Accounts Receivable Sorting** Mercury filter JSON (`BankingSortingConfigV1`; no DDL; no seed row)
- **Changes**: Comment-only migration (`SELECT 1`) so legacy per-user **`localStorage`** fallback stays correct before first dev upsert
- **Impact**: [`bankingSortingConfig.ts`](../src/lib/bankingSortingConfig.ts); [`appSettingsKeys.ts`](../src/lib/appSettingsKeys.ts); [`BankPaymentsModal.tsx`](../src/components/jobs/BankPaymentsModal.tsx); [`useArBankUnallocatedCount.ts`](../src/hooks/useArBankUnallocatedCount.ts)
- **Category**: Banking / Accounts Receivable / Settings

**`20260418120000_create_dev_ignored_checklist_items.sql`**
- **Purpose**: Dev Ignored Tasks section in Recently Completed Tasks
- **Changes**: Create `dev_ignored_checklist_items` (dev_user_id, checklist_item_id, ignored_at) PK; RLS for devs to manage own rows
- **Impact**: Dashboard Recently Completed Tasks split into main section (non-ignored types) and collapsible Ignored section; Ignore/Un-ignore buttons; UNREAD count excludes ignored items
- **Category**: Checklist / Dashboard

**`20260418184112_mercury_transaction_ar_returned_and_include_hidden.sql`**
- **Purpose**: Jobs AR **Bank Payments** — hide “returned” Mercury deposits by default (e.g. bounced cheque still showing as credit); clearer **`p_filter`** key **`includeHiddenArDeposits`**
- **Changes**: **`mercury_transaction_ar_returned`** + RLS; **`set_mercury_transaction_ar_returned`**; replace **`list_mercury_transactions_for_bank_payments`** / **`count_mercury_transactions_for_bank_payments`** ( **`returned`** column; **`includeHiddenArDeposits`** with legacy **`includeFullyApplied`** fallback)
- **Impact**: [`BankPaymentsModal.tsx`](../src/components/jobs/BankPaymentsModal.tsx); [`src/types/database.ts`](../src/types/database.ts)
- **Category**: Banking / Accounts Receivable

#### April 10, 2026

**`20260410130000_primaries_full_bids_access.sql`**
- **Purpose**: Give primaries full, unrestricted access to bids (same as estimators)
- **Changes**: Update RLS policies on bids, bids_gc_builders, bids_count_rows, bids_submission_entries, cost_estimates, cost_estimate_labor_rows, bids_takeoff_template_mappings, bid_pricing_assignments, bid_count_row_custom_prices, customers; add primary to all bid-related policies; update can_access_bid_for_pricing helper; primaries see all customers (for New Bid GC picker)
- **Impact**: Primaries can see all bids, full CRUD, all Bids tabs (Builder Review, Counts, Takeoff, Cost Estimate, Pricing, Cover Letter, Submission, RFI, Change Order, Lien Release)

**`20260410140000_fix_bid_pricing_assignments_primary_rls.sql`**
- **Purpose**: Fix bid_pricing_assignments RLS so primary users can insert (fixes "new row violates row-level security policy" for primaries on Pricing tab)
- **Changes**: Drop and recreate bid_pricing_assignments SELECT/INSERT/UPDATE/DELETE policies to include `primary` in the role list; uses `can_access_bid_for_pricing(bid_id)` helper
- **Impact**: Primary users (e.g. Trace) can assign price book entries and set unit cost overrides on Bids Pricing tab without RLS violation
- **Category**: Bids / RLS

### March 2026

#### March 11, 2026

**`20260311120000_add_monthly_payment_day_to_supply_houses.sql`**
- **Purpose**: Add monthly payment day for supply house Due column
- **Changes**: Add `monthly_payment_day INTEGER CHECK (monthly_payment_day >= 1 AND monthly_payment_day <= 31)` to `supply_houses`
- **Impact**: Supply house list Due column uses `monthly_payment_day` (e.g. "15th") instead of invoice due_date; Edit Supply House form includes "Monthly payment date" field
- **Category**: Materials / Supply Houses

#### March 12, 2026

**`20260312120002_approve_clock_sessions_rpc.sql`**
- **Purpose**: Atomic approval of clock sessions and merge into people_hours
- **Changes**: Create `approve_clock_sessions(p_session_ids UUID[])` RPC; caller must have pay access; upserts hours into `people_hours`, sets `approved_at`/`approved_by` on sessions
- **Impact**: People Hours tab Approve button calls this RPC; cross-midnight sessions attributed to clock-in date; devs excluded from Pay roster
- **Category**: Hours / Clock Sessions

**`20260312130000_add_notes_to_clock_sessions.sql`**
- **Purpose**: Require notes on clock-in ("What are you working on today?")
- **Changes**: Add `notes TEXT NOT NULL DEFAULT ''` to `clock_sessions`
- **Impact**: ClockInOutButton modal requires notes before clock-in; People Hours tab shows notes in pending sessions; edit modal requires notes before save
- **Category**: Hours / Clock Sessions

#### March 13, 2026

**`20260313180000_add_job_ledger_id_to_clock_sessions.sql`**
- **Purpose**: Optional job association for clock sessions (job-level hour reporting)
- **Changes**: Add `job_ledger_id UUID REFERENCES jobs_ledger(id) ON DELETE SET NULL` to `clock_sessions`
- **Impact**: Clock In and Update Focus modals include optional job search/select; sessions store selected job for reporting
- **Category**: Hours / Clock Sessions

#### March 15, 2026

**`20260315120000_add_location_to_clock_sessions.sql`**
- **Purpose**: Optional location capture at clock-in and clock-out
- **Changes**: Add `clock_in_lat`, `clock_in_lng`, `clock_out_lat`, `clock_out_lng` (all NUMERIC, nullable) to `clock_sessions`
- **Impact**: ClockInOutButton requests geolocation on clock-in and clock-out; coordinates stored when permission granted; People Hours pending table shows Location column with links to Google Maps
- **Category**: Hours / Clock Sessions

**`20260315120001_add_rejected_to_clock_sessions.sql`**
- **Purpose**: Reject flow for pending clock sessions (move to Rejected section instead of delete)
- **Changes**: Add `rejected_at` (TIMESTAMPTZ), `rejected_by` (UUID FK → users.id) to `clock_sessions`
- **Impact**: People Hours tab Reject button; `approve_clock_sessions` excludes rejected sessions
- **Category**: Hours / Clock Sessions

**`20260315120002_approve_clock_sessions_exclude_rejected.sql`**
- **Purpose**: Exclude rejected sessions from approval
- **Changes**: Update `approve_clock_sessions` to filter out sessions where `rejected_at IS NOT NULL`
- **Category**: Hours / Clock Sessions

**`20260315120003_revoke_clock_sessions_rpc.sql`**
- **Purpose**: Revoke approved sessions (move back to Pending, subtract hours from people_hours)
- **Changes**: Create `revoke_clock_sessions(p_session_ids UUID[])` RPC; subtracts session hours from `people_hours`, clears `approved_at`/`approved_by`
- **Impact**: Approved Sessions Revoke button in People Hours and Quickfill
- **Category**: Hours / Clock Sessions

**`20260315120004_add_revoked_to_clock_sessions.sql`**
- **Purpose**: Accountability for revoked sessions
- **Changes**: Add `revoked_at` (TIMESTAMPTZ), `revoked_by` (UUID FK → users.id) to `clock_sessions`
- **Impact**: Action column shows "Revoked by [name] at [timestamp]" on Pending rows that were revoked
- **Category**: Hours / Clock Sessions

**`20260315120005_revoke_set_revoked_by_approve_clear.sql`**
- **Purpose**: Set revoked_at/revoked_by when revoking; clear when re-approving
- **Changes**: Update `revoke_clock_sessions` to set `revoked_at`/`revoked_by`; update `approve_clock_sessions` to clear them
- **Category**: Hours / Clock Sessions

### March 2025

#### March 10, 2025

**`20250310120000_normalize_bids_count_rows_sequence_order.sql`**
- **Purpose**: Fix non-deterministic ordering when duplicate sequence_order exists; enables correct Count row ordering
- **Changes**: Data migration; assign unique sequence_order (0,1,2,...) per bid to all bids_count_rows
- **Impact**: Counts tab refetch returns deterministic order; used by drag-and-drop reordering (v2.122)
- **Category**: Bids / Counts

**`20250310120001_optimize_bid_pricing_rls.sql`**
- **Purpose**: Mitigate statement timeout (57014) on Pricing tab when loading bid_pricing_assignments and bid_count_row_custom_prices
- **Changes**: Create `can_access_bid_for_pricing(bid_id UUID)` SECURITY DEFINER helper; recreate RLS policies on both tables to use the helper instead of per-row correlated EXISTS subqueries
- **Impact**: Reduces RLS evaluation cost for bids with many count rows; Pricing tab loads faster without timeout
- **Category**: Bids / RLS

### April 2026

#### April 10, 2026

**`20260410120000_add_group_tag_to_bids_count_rows.sql`**
- **Purpose**: Add optional Group/Tag column to Bids Counts
- **Changes**: Add `group_tag TEXT` to `bids_count_rows`
- **Impact**: Counts tab shows Group/Tag column between Fixture and Plan Page; user can enter optional group or tag per row; Import supports 4-column format (Fixture, Count, Group/Tag, Plan Page)
- **Category**: Bids / Counts

#### April 9, 2026

**`20260409120000_add_get_jobs_ledger_paid_only_rpcs.sql`**
- **Purpose**: Paid-only variants for People Review "Only Count Jobs Marked Paid in Full" checkbox
- **Changes**: Create `get_jobs_ledger_by_ids_paid_only(p_job_ids uuid[])` and `get_jobs_ledger_by_hcp_numbers_paid_only(p_hcp_numbers text[])`; same return types as originals but filter to `jobs_ledger.status = 'paid'` only
- **Impact**: People Review tab uses these RPCs when checkbox is checked; revenue, profit, labor hours, and labor cost exclude non-paid jobs
- **Category**: People / Review

#### April 8, 2026

**`20260408120000_add_unit_price_override_to_bid_pricing_assignments.sql`**
- **Purpose**: Per-bid unit price override in Bids Pricing tab Price Model
- **Changes**: Add `unit_price_override NUMERIC(10,2) NULL` to `bid_pricing_assignments`
- **Impact**: In Price Model, Unit Cost column is editable when a price book entry is assigned; user can override the book price for this bid; Reset button clears override
- **Category**: Bids / Pricing

**`20260408160000_create_get_jobs_ledger_office.sql`**
- **Purpose**: SECURITY DEFINER RPC to fetch the Office job (HCP 000 or `job_name ILIKE '%Office%'`)
- **Changes**: Create `get_jobs_ledger_office()` returning single job row
- **Impact**: HoursUnassignedModal uses this instead of direct `jobs_ledger` access; bypasses RLS for Office job lookup
- **Category**: Database / RLS Hardening

**`20260408170000_create_get_projects_by_ids.sql`**
- **Purpose**: SECURITY DEFINER RPC to fetch project id, name, address by IDs
- **Changes**: Create `get_projects_by_ids(p_ids uuid[])` returning project details
- **Impact**: AddInspectionModal, NewReportModal use this for selected project instead of direct `projects` access
- **Category**: Database / RLS Hardening

**`20260408180000_create_get_jobs_ledger_by_status.sql`**
- **Purpose**: SECURITY DEFINER RPC to fetch jobs by status
- **Changes**: Create `get_jobs_ledger_by_status(p_status text)` returning jobs matching status
- **Impact**: Dashboard, BilledAwaitingPaymentSection use this instead of direct `jobs_ledger` fetches
- **Category**: Database / RLS Hardening

**`20260408180831_bids_materials_model_and_rough_part_lines.sql`**
- **Purpose**: Bid-level Exact vs Rough materials mode and rough takeoff part lines table
- **Changes**: `bids.materials_model`; `bids_takeoff_rough_part_lines` with RLS (short policy names)
- **Impact**: Takeoffs / CE / Pricing rough path; see RECENT_FEATURES v2.280 for catalog price link migration
- **Category**: Bids / Materials

**`20260408192820_rough_takeoff_line_catalog_price_source.sql`**
- **Purpose**: Track which `material_part_prices` row defaulted a rough line’s `unit_price`
- **Changes**: `bids_takeoff_rough_part_lines.source_material_part_price_id` nullable FK to `material_part_prices` ON DELETE SET NULL
- **Impact**: Reset to catalog, save line price to catalog row; cleared on manual unit price override
- **Category**: Bids / Materials

### March 2026

#### March 10, 2026

**`20260310120000_assistants_see_prospect_timer_events.sql`**
- **Purpose**: Allow assistants to see all prospect_timer_events for Prospects Team tab
- **Changes**: Create policy "Assistants can see all prospect timer events" on `prospect_timer_events` FOR SELECT USING (public.is_assistant())
- **Impact**: Assistants can access Prospects Team tab and view per-user cards marked/updated activity
- **Category**: Prospects / Team Tab / RLS

**`20260310180000_add_labor_rate_to_people_labor_job_items.sql`**
- **Purpose**: Per-row labor rate in New Job Labor Specific Work table
- **Changes**: Add `labor_rate NUMERIC(10, 2) NULL` to `people_labor_job_items`; backfill from `people_labor_jobs.labor_rate`
- **Impact**: Each line item in the Specific Work table has its own Rate ($/hr) and Cost; job-level labor_rate kept for Sub Labor table display (set from first row when saving)
- **Category**: Jobs / Sub Sheet Ledger

#### March 9, 2026

**`20260309120000_add_pct_complete_to_jobs_ledger.sql`**
- **Purpose**: Job completeness percentage for Jobs Stages Working section; Value Created = Total Bill × (% complete / 100)
- **Changes**: Add `pct_complete INTEGER CHECK (pct_complete >= 0 AND pct_complete <= 100)` to `jobs_ledger`
- **Impact**: Jobs → Stages → Working shows new column "% Complete / Value Created"; user can enter 0–100; % Complete input above Value Created
- **Category**: Jobs / Stages

#### March 31, 2026

**`20260331020000_create_person_offsets.sql`**
- **Purpose**: Backcharges and damages per person; pending (pay_stub_id null) or applied (linked to pay stub)
- **Changes**: Create `person_offsets` (person_name, type backcharge|damage, amount, description, occurred_date, pay_stub_id nullable); RLS same as pay_stubs
- **Impact**: People Offsets tab; offsets shown on pay reports (applied reduce net pay, pending listed for visibility)
- **Category**: People / Offsets

**`20260331191952_estimator_inbox_group_and_requests.sql`**
- **Purpose**: **Estimator Inbox** — parallel to Task Dispatch: separate group, requests, thread notes, dismissals, and `estimator_inbox_note_stats` RPC
- **Changes**: `estimator_group_members` (assistant/estimator); `is_estimator_group_member()`; `estimator_requests` (mirror dispatch columns + job/bid/location/closed_note); guard trigger; `estimator_request_notes`; `estimator_request_dismissals`; RLS aligned with dispatch; `GRANT EXECUTE` on `estimator_inbox_note_stats(uuid[])`
- **Impact**: Layout purple pencil → send modal; Dashboard **Estimator inbox**; Settings **Estimator Inbox group**; Edge `notify-estimator-request`
- **Category**: Dashboard / Notifications / RLS

**`20260331232529_ncns_reject_day_sessions.sql`**
- **Purpose**: **NCNS** (no-call-no-show) from team **My Time** day editor: record **`attendance_incidents`** and reject all **closed** **`clock_sessions`** for a user **`work_date`**
- **Changes**: Create **`attendance_incidents`** ( **`incident_type`** check **`no_call_no_show`**, **`metadata`** JSONB); RLS (staff bundle + team lead for subject, dev update/delete); **`record_ncns_and_reject_sessions_for_day`** — pay staff or team lead for subject; for **approved** sessions subtract **`people_hours`** (same as **`revoke_clock_sessions`**), sync crew job/bid, then **`rejected_at`** / clear approval; insert incident with **`had_approved_sessions`** in **`metadata`**
- **Impact**: Dashboard **My Time** modal (strip) **NCNS** button; **two-step** confirm when any session was approved
- **Category**: People / Hours / Dashboard / RLS

**`20260321120002_create_person_licenses.sql`**
- **Purpose**: Licenses per person (plumber, journeyman, etc.)
- **Changes**: Create `person_licenses` (person_name, license_type, note, date_of_expiry); indexes on person_name and date_of_expiry; RLS same as pay_stubs
- **Impact**: People Licenses tab; expiring-in-30-days section; person-centric expandable table with Add/Edit/Delete
- **Category**: People / Licenses

**`20260321130000_add_cost_to_company_to_person_licenses.sql`**
- **Purpose**: Add optional cost-to-company dollar amount per license (e.g. renewal fee)
- **Changes**: Add `cost_to_company NUMERIC(10, 2) DEFAULT NULL` to `person_licenses`
- **Impact**: People Licenses tab shows Cost to Company column; Add/Edit license modal has Cost to Company ($) input
- **Category**: People / Licenses

**`20260321140000_create_person_license_cost_lines.sql`**
- **Purpose**: Replace single cost_to_company with multiple cost lines per license (amount, note, date)
- **Changes**: Create `person_license_cost_lines` (person_license_id, amount, note, date); RLS same as person_licenses
- **Impact**: Licenses tab Cost to Company column shows sum of cost lines; inline sub-rows for Add/Edit/Delete cost lines
- **Category**: People / Licenses

**`20260321150000_migrate_cost_to_company_to_lines.sql`**
- **Purpose**: Migrate existing cost_to_company to cost lines, drop column
- **Changes**: INSERT one cost line per license where cost_to_company IS NOT NULL; DROP COLUMN cost_to_company
- **Impact**: Existing cost data preserved in person_license_cost_lines
- **Category**: People / Licenses

**`20260331010000_create_vehicle_replacement_value_entries.sql`**
- **Purpose**: Replacement value entries per vehicle per date (like odometer)
- **Changes**: Create `vehicle_replacement_value_entries` (vehicle_id, replacement_value, read_date, UNIQUE vehicle_id+read_date); RLS same as vehicles
- **Impact**: People Vehicles tab shows Replacement value section with add/delete entries
- **Category**: People / Vehicles

**`20260331000000_create_vehicles.sql`**
- **Purpose**: Fleet vehicle tracking for People page; vehicle CRUD, odometer entries, possession assignments (user + start/end date)
- **Changes**: Create `vehicles` (year, make, model, vin, weekly_insurance_cost, weekly_registration_cost); `vehicle_odometer_entries` (vehicle_id, odometer_value, read_date, UNIQUE vehicle_id+read_date); `vehicle_possessions` (vehicle_id, user_id, start_date, end_date). RLS same as pay_stubs: dev, pay-approved master, assistant_of_pay_approved_master, assistant
- **Impact**: People page gains Vehicles tab (visible when canAccessPay); vehicle info shown on Pay reports for users with possession during pay period
- **Category**: People / Vehicles

#### March 30, 2026

**`20260330000000_common_jobs_get_job_details_rpc.sql`**
- **Purpose**: Fix Common Jobs not showing for assistants when a dev (impersonating) adds a job; assistants could not read job details from jobs_ledger due to RLS (master_assistants visibility)
- **Changes**: Create `get_jobs_ledger_by_ids(p_job_ids uuid[])` SECURITY DEFINER RPC that fetches job details (id, hcp_number, job_name, job_address) for given IDs, bypassing jobs_ledger RLS
- **Impact**: Assign User to Jobs modal uses this RPC instead of direct jobs_ledger query when loading Common Jobs; assistants now see the same Common Jobs list as devs
- **Category**: People / Hours / Crew Jobs / RLS

#### March 7, 2026

**`20250407120001_common_jobs_assistant_rls.sql`**
- **Purpose**: Ensure all assistants (not just pay-approved) can INSERT/SELECT/DELETE common_jobs; fixes assistants' Common Jobs not persisting between sessions
- **Changes**: Drop and recreate common_jobs RLS policies to explicitly include `is_assistant()` alongside `is_assistant_of_pay_approved_master()`
- **Impact**: Assistants (e.g. Taunya) can add and see Common Jobs across sessions
- **Category**: People / Hours / Crew Jobs / RLS

**`20250407120000_common_jobs_allow_duplicates.sql`**
- **Purpose**: Allow the same job to appear multiple times in Common Jobs; broaden access so any user who can open Assign User to Jobs modal can add/remove jobs
- **Changes**: Add `id UUID` column as PRIMARY KEY; drop `job_id` as PK; create index on `job_id`; backfill existing rows with `gen_random_uuid()`
- **Impact**: Users can add the same job to Common Jobs multiple times for quick access; remove deletes by row `id` (not `job_id`); add flow no longer filters out jobs already in list
- **Category**: People / Hours / Crew Jobs

**`20250307120000_create_common_jobs.sql`**
- **Purpose**: Org-wide quick-add jobs for Assign User to Jobs modal (People > Hours)
- **Changes**: Create `common_jobs` table (job_id PK FK jobs_ledger, sequence_order); RLS SELECT for pay access + shared read; INSERT/DELETE for pay access users (dev, pay-approved master, assistant)
- **Impact**: Assign User to Jobs modal shows Common Jobs section above Jobs; display mode shows quick-add buttons; edit mode allows add/remove from shared list
- **Category**: People / Hours / Crew Jobs

#### March 28, 2026

**`20260328000000_pay_stubs_physical_payment.sql`**
- **Purpose**: Track physical payment separately from stub creation; record when a pay stub was actually paid (cash, check, direct deposit)
- **Changes**: Add `paid_at TIMESTAMPTZ` and `paid_by UUID REFERENCES users(id)` to `pay_stubs`; create UPDATE policy for pay access users (same predicate as SELECT/INSERT)
- **Impact**: People → Payroll → Ledger shows Paid column with "Mark as paid" / "Paid [date]" + Unmark; users can record when they physically pay each person
- **Category**: People / Pay Stubs

**`20260328052640_pay_stub_paid_note.sql`**
- **Purpose**: Optional memo when marking a pay stub physically paid
- **Changes**: Add `paid_note TEXT` to `pay_stubs`
- **Impact**: Payroll tab mark-paid flow can store a short note
- **Category**: People / Pay Stubs

**`20260328215252_pay_stub_payments.sql`**
- **Purpose**: Multiple partial physical payments per pay stub (amount + paid date + memo)
- **Changes**: Create `pay_stub_payments` (FK `pay_stubs` ON DELETE CASCADE, `amount` > 0, `paid_at`, memo, created_by); BEFORE INSERT/UPDATE trigger caps sum(amount) per stub to `gross_pay` + 0.01; RLS SELECT/INSERT/UPDATE/DELETE for pay access (same helpers as `pay_stub_days`); backfill one row per stub where `pay_stubs.paid_at` IS NOT NULL
- **Impact**: People → Payroll ledger and Run Payroll use **Record payment**; installments can be removed one row at a time from the payment detail modal; fully paid = sum of installments ≥ gross; print/HTML pay report includes **Physical payments** block
- **Category**: People / Pay Stubs

#### March 29, 2026

**`20260329002111_pay_stub_deductions.sql`**
- **Purpose**: **Less** (deductions) per pay stub—manual lines or offset-linked; **Net Pay** = `gross_pay` − sum(deductions); cap installments at Net Pay
- **Changes**: Create `pay_stub_deductions` (FK `pay_stubs` ON DELETE CASCADE, amount > 0, `source` manual|offset, optional FK `person_offsets`, description, created_by); partial UNIQUE on `person_offset_id`; BEFORE trigger: sum(deductions) ≤ gross; AFTER trigger: sum(`pay_stub_payments`) ≤ Net Pay; backfill one row per `person_offsets` where `pay_stub_id` IS NOT NULL; replace `pay_stub_payments_enforce_total_fn` to use Net Pay; RLS same as `pay_stub_payments`
- **Impact**: Payroll ledger **Less** (click **$0.00** or amount → modal) and **Net Pay**; **Record payment** / trigger vs Net Pay; Run Payroll fully-paid uses Net Pay; print shows **Less** lines + **Net Pay**
- **Category**: People / Pay Stubs

#### March 27, 2026

**`20260327000000_devs_delete_pay_stubs.sql`**
- **Purpose**: Allow devs to delete pay stubs (e.g. to correct mistakes)
- **Changes**: Create RLS policy "Devs can delete pay stubs" on `pay_stubs` using `public.is_dev()`; `pay_stub_days` cascade automatically via FK ON DELETE CASCADE
- **Impact**: People → Payroll → Ledger shows a dev-only delete control (red trash icon); devs can remove erroneous pay stubs
- **Category**: People / Pay Stubs / RLS

#### March 26, 2026

**`20260326000000_fix_cost_estimate_labor_rows_rls_assistants.sql`**
- **Purpose**: Fix 500 Internal Server Error when assistants (or dev/master/estimator) fetch cost estimate labor rows on Bids > Pricing
- **Changes**: Create `is_bid_pricing_user()` SECURITY DEFINER helper; simplify cost_estimate_labor_rows RLS policies to use helper instead of nested users/bids subqueries (avoids recursion)
- **Impact**: Assistant William and other bid-pricing users can load Pricing tab without 500
- **Category**: Bids / RLS

#### March 22, 2026

**`20260322000000_create_inspection_quick_links.sql`**
- **Purpose**: Make inspection quick links editable; replace hardcoded permit portal list with lookup table
- **Changes**: Create `inspection_quick_links` table (id, label, url, sequence_order); RLS SELECT for authenticated, INSERT/UPDATE/DELETE for dev, master, assistant, primary (via `can_manage_inspection_types`); seed 7 links
- **Impact**: Jobs Inspections tab Quick Links section has "Edit Quick Inspection Links" button; links fetched from DB; users who see Inspections tab can add/edit/delete links
- **Category**: Jobs / Inspections

#### March 21, 2026

**`20260321000000_create_inspection_types.sql`**
- **Purpose**: Make inspection types editable; replace hardcoded CHECK with lookup table
- **Changes**: Create `inspection_types` table (name PK, sequence_order); create `can_manage_inspection_types()` helper; seed 8 types; drop `inspections_type_check`, add FK `inspections.inspection_type` → `inspection_types(name)` ON UPDATE CASCADE ON DELETE RESTRICT; RLS SELECT for authenticated, INSERT/UPDATE/DELETE for dev, master, assistant, primary
- **Impact**: Jobs Inspections tab has "Edit Inspection Types" button; Add Inspection modal fetches types from DB; users who see Inspections tab can add/edit/delete types
- **Category**: Jobs / Inspections

#### March 20, 2026

**`20260320000001_search_jobs_for_reports_add_address.sql`**
- **Purpose**: Add address to job search results for Add Inspection and New Report modals
- **Changes**: Alter `search_jobs_for_reports` RPC to return `address` column; jobs_ledger uses `job_address`, projects uses `address`
- **Impact**: Add Inspection job search displays "Suzy Wilson (HCP: 612) - 8201 Wilke Rd. Kingsbury Tx 78638"; New Report modal also receives address in results
- **Category**: Jobs / Inspections, Reports

**`20260320000000_create_inspections.sql`**
- **Purpose**: Add Inspections tab to Jobs page; scheduled inspections linked to jobs (jobs_ledger or projects)
- **Changes**: Create `inspections` table (id, job_ledger_id, project_id, address, inspection_type, scheduled_date, created_by_user_id, created_at, updated_at); CHECK exactly one of job_ledger_id/project_id; CHECK inspection_type in 8 allowed values; RLS for dev, master, assistant, primary (SELECT/INSERT/UPDATE); devs only for DELETE
- **Impact**: Jobs page Inspections tab with quick links to permit portals, calendar, Add Inspection modal; Dashboard "Upcoming inspection (3 days)" for assistants
- **Category**: Jobs / Inspections

#### March 19, 2026

**`20260319000002_insert_report_rpc.sql`**
- **Purpose**: Add `insert_report` RPC (SECURITY DEFINER) to bypass RLS for estimators
- **Changes**: Create `insert_report(p_template_id, p_field_values, p_job_ledger_id, p_project_id)` function; validates `is_estimator()` and inserts with `created_by_user_id = auth.uid()`
- **Impact**: Estimators use RPC instead of direct insert; fixes persistent "new row violates row-level security policy" when policy-based fix insufficient
- **Category**: Reports / RLS

**`20260319000000_fix_is_estimator_search_path.sql`**
- **Purpose**: Fix search_path for `is_estimator()` SECURITY DEFINER function (same pattern as is_assistant, is_master_or_dev)
- **Changes**: `ALTER FUNCTION public.is_estimator() SET search_path = public`
- **Impact**: Ensures is_estimator() resolves public.users correctly when used in reports RLS policy; may fix "new row violates row-level security policy" for estimators
- **Category**: Reports / RLS

#### March 18, 2026

**`20260318000000_estimators_insert_reports_use_helper.sql`**
- **Purpose**: Fix estimators RLS by using `public.is_estimator()` (SECURITY DEFINER) instead of inline EXISTS
- **Changes**: Drop and recreate "Estimators can insert reports" policy; avoids RLS recursion when policy reads users table
- **Impact**: Estimators can submit Job Reports; fixes "new row violates row-level security policy"
- **Category**: Reports / RLS

#### March 17, 2026

**`20260317000000_fix_estimators_insert_reports.sql`**
- **Purpose**: Fix RLS so estimators can insert reports (fixes "new row violates row-level security policy")
- **Changes**: Drop and recreate "Estimators can insert reports" policy on `public.reports` FOR INSERT
- **Impact**: Estimators (e.g. Juan) can submit Job Reports from Dashboard/Jobs
- **Category**: Reports / RLS

#### March 16, 2026

**`20260316000000_create_hours_days_correct.sql`** *(applied)*
- **Purpose**: Mark days as verified in Hours tab; locks that day from further edits for payroll clarity
- **Changes**: Create `hours_days_correct` table (work_date PK, marked_by, marked_at); RLS same as people_hours (SELECT/INSERT/DELETE)
- **Impact**: Hours tab footer has "Correct" checkbox per day column; when checked, that day's hours are read-only; Pay Stubs Generator payments table shows orange rows for days not marked Correct
- **Category**: People / Pay

#### March 15, 2026

**`20260315000000_create_pay_stub_days.sql`**
- **Purpose**: Per-day allocation when pay stubs are generated; enables mismatch detection when hours change after payment
- **Changes**: Create `pay_stub_days` table (pay_stub_id, person_name, work_date, hours_at_time, rate_at_time, paid_amount); RLS same as pay_stubs; backfill existing pay_stubs with daily allocations from current people_hours and pay_config
- **Impact**: Generate flow now inserts pay_stub_days; clicking person name in Payroll ledger opens annual calendar modal (7×52 grid) with green/yellow/orange/gray day status; YTD earned, paid, unpaid totals
- **Category**: People / Pay

#### March 14, 2026

**`20260314000000_create_pay_stubs.sql`**
- **Purpose**: Ledger of generated pay stubs for employees; supports People → Payroll tab
- **Changes**: Create `pay_stubs` table (id, person_name, period_start, period_end, hours_total, gross_pay, created_at, created_by); RLS same as people_hours (is_pay_approved_master OR is_assistant_of_pay_approved_master) for SELECT/INSERT
- **Impact**: People page Payroll tab shows ledger and generator; users can create pay stubs by person and date range; print to PDF; HTML preview from bulk Generate Pay Reports (**View**) and related flows
- **Category**: People / Pay

#### March 13, 2026

**`20260313000000_allow_estimators_insert_reports.sql`**
- **Purpose**: Fix RLS so estimators can create reports (was causing "new row violates row-level security policy")
- **Changes**: Add policy "Estimators can insert reports" on `public.reports` FOR INSERT WITH CHECK (user is estimator AND created_by_user_id = auth.uid())
- **Impact**: Estimators can now submit Job Reports from Dashboard/Jobs; previously INSERT was blocked
- **Category**: Reports / RLS

**`20260313000001_drop_claim_dev_with_code.sql`**
- **Purpose**: Remove deprecated claim_dev_with_code function (dev promotion now via Settings)
- **Changes**: DROP FUNCTION IF EXISTS public.claim_dev_with_code(text)
- **Category**: Database / Cleanup

#### March 12, 2026

**`20260312000000_add_bids_count_tooling_link.sql`**
- **Purpose**: Add Count Tooling link field to bids (counttooling.com URLs)
- **Changes**: Add `count_tooling_link TEXT` column to `public.bids`
- **Impact**: New Bid and Edit Bid modals include "Count Tooling" URL input between Job Plans and Bid Submission; Submission & Followup panel and PDF exports display the link when present
- **Category**: Bids

### February 2026

#### February 21–31, 2026

**`20260309000000_add_address_to_prospects.sql`**
- **Purpose**: Add address field to prospects
- **Changes**: Add `address TEXT` column to `public.prospects`
- **Impact**: Prospects can store and display address in New Prospect modal, Edit modal, Prospect List (desktop table and mobile cards), Convert tab summary, and Cant Reach section; address pre-fills customer form when converting prospect to customer
- **Category**: Prospects

**`20260310000000_prospect_devs_see_timer_events.sql`**
- **Purpose**: Allow devs to see all prospect_timer_events for Prospects Team tab activity tracking
- **Changes**: Add RLS policy "Devs can see all prospect timer events" on `prospect_timer_events` FOR SELECT USING (public.is_dev())
- **Impact**: Devs can view per-user counts of cards marked/updated on the Prospects Team tab
- **Category**: Prospects / RLS

**`20260310000001_create_user_prospect_quick_notes.sql`**
- **Purpose**: Per-user quick note buttons for Prospects Follow Up (e.g. "left voicemail")
- **Changes**: Create `user_prospect_quick_notes` (id, user_id, label, sequence_order, created_at); RLS for users to manage own rows
- **Impact**: Below comments textarea, above saved comments: quick note buttons appear; clicking fills the comments box so the user can then click Didn't Answer or Answered to add with that tag; users can add and delete their own quick notes via "+ Add" and ×
- **Category**: Prospects

**`20260308000000_add_assistants_share_master_to_invoice_insert.sql`**
- **Purpose**: Fix assistants (e.g. Wendi) unable to create invoices on jobs they see via shared masters
- **Changes**: Add `assistants_share_master(auth.uid(), j.master_user_id)` to INSERT policies for `jobs_ledger_invoices` and `jobs_ledger_payments`; drop and recreate both policies
- **Impact**: Assistants with assistants_share_master access can now create invoices; INSERT matches SELECT/UPDATE/DELETE
- **Category**: Jobs / RLS

**`20260307000002_prospect_email_sent.sql`**
- **Purpose**: Track when user has sent an email to a prospect for a given template
- **Changes**: Create `prospect_email_sent` (prospect_id, user_id, template_key, created_at); RLS for users to see/insert own rows
- **Impact**: Prospects Follow Up mail icon shows envelope-check (green) after user clicks mail icon for that template+prospect
- **Category**: Prospects

**`20260306000000_prospect_copy_subject.sql`**
- **Purpose**: Store subject line per prospect copy template per user; dev defaults in app_settings
- **Changes**: Add `subject_text TEXT` to `user_prospect_copy_templates`; add `prospect_copy_*_subject` keys to `app_settings`
- **Impact**: Edit modal includes Subject field; subject supports same placeholders as body; devs set defaults in Settings
- **Category**: Prospects / Settings

**`20260305000000_add_users_phone.sql`**
- **Purpose**: Store user's phone for My Profile and prospect copy template `[user phone number]` placeholder
- **Changes**: Add `phone TEXT` column to `public.users`
- **Impact**: Settings → My Profile; `[user phone number]` in prospect copy templates
- **Category**: Settings / Prospects

**`20260304000000_prospect_copy_templates.sql`**
- **Purpose**: Per-user copy templates for Prospects Follow Up (No Response, Phone followup, Just checking in)
- **Changes**: Create `user_prospect_copy_templates` (user_id, template_key, body_text); RLS for users to manage own rows
- **Impact**: Follow Up copy section with three template buttons; edit modal with placeholder chips; blank-fields modal when copying with missing data
- **Category**: Prospects

**`20260303000001_prospect_calling_locks.sql`**
- **Purpose**: Prevent multiple users from calling the same prospect; support Option D (Hybrid) for Prospects
- **Changes**: Create `prospect_calling_locks` (prospect_id PK, user_id, locked_at); RLS: SELECT (all), INSERT/UPDATE/DELETE (own)
- **Impact**: Follow Up acquires lock when viewing a prospect; others exclude it from their list; lock released on Next/Cant reach/No longer fit or when switching away
- **Category**: Prospects

**`20260303000000_add_mark_job_paid.sql`**
- **Purpose**: Support marking whole jobs (status=billed) as paid; adds remaining amount to payments
- **Changes**: New RPC `mark_job_paid(p_job_id)`: inserts (revenue - payments_made) into jobs_ledger_payments, updates payments_made, sets status to paid
- **Impact**: Jobs page Stages and Dashboard can "Mark Paid" on whole jobs in Billed; mirrors mark_invoice_paid for partial invoices
- **Category**: Jobs

**`20260302000000_create_jobs_ledger_invoices.sql`**
- **Purpose**: Support partial invoices per job; invoices flow through Ready to Bill → Billed → Paid; jobs stay in Working
- **Changes**: Create `jobs_ledger_invoices` (job_id, amount, status: ready_to_bill | billed | paid, sequence_order); RLS mirrors jobs_ledger_payments. RPC `mark_invoice_paid(p_invoice_id)`: inserts payment, updates payments_made, sets job status to paid when fully paid
- **Impact**: Edit Job modal has "Create partial invoice" section; Stages Ready to Bill and Billed show invoices (not jobs); Dashboard Ready to Bill and Waiting for Payment show invoice rows; Mark as Billed, Mark Paid, Send back actions
- **Category**: Jobs

**`20260301000000_create_jobs_ledger_payments.sql`**
- **Purpose**: Support multiple payments per job; total = sum of amounts; Remaining = Total Bill - total
- **Changes**: Create `jobs_ledger_payments` (job_id, amount, sequence_order); RLS mirrors jobs_ledger_materials (dev, master, assistant, primary). Data migration: insert one row per job where payments_made > 0
- **Impact**: New Job and Edit Job modals show Payments Made as add/remove table; jobs_ledger.payments_made kept in sync on save
- **Category**: Jobs

**`20260226220000_add_payments_made_to_jobs_ledger.sql`**
- **Purpose**: Track amount paid to date per job; Remaining = revenue - payments_made
- **Changes**: Add `payments_made NUMERIC(12, 2) DEFAULT 0` to `public.jobs_ledger`
- **Impact**: New Job and Edit Job modals include Payments Made ($) and Remaining ($); Stages/Dashboard use for Remaining display
- **Category**: Jobs

**`20260231000025_create_prospect_timer_events.sql`**
- **Purpose**: Track time spent prospecting per prospect and per user per day
- **Changes**: Create `prospect_timer_events` (user_id, prospect_id, created_at, timer_seconds, button_name); RLS for users to see/insert own events; indexes on user_id, created_at
- **Impact**: Follow Up saves timer when clicking No Longer a Fit, Next Prospect, or Can't reach; Prospect List shows total time per prospect; "my time" modal shows today/yesterday/7 days/lifetime
- **Category**: Prospects

**`20260231000021_search_jobs_ledger.sql`**
- **Purpose**: Search jobs_ledger for Crew Jobs job picker
- **Changes**: Create `search_jobs_ledger(search_text)` RPC; returns id, hcp_number, job_name, job_address from jobs_ledger filtered by HCP, name, address
- **Impact**: Crew Jobs (Jobs Team Labor, Quickfill) use this for job search modal
- **Category**: Jobs / Quickfill / Crew Jobs

**`20260231000020_create_people_crew_jobs.sql`**
- **Purpose**: Store crew lead and job/percentage assignments per person per day for Crew Jobs
- **Changes**: Create `people_crew_jobs` (work_date, person_name, crew_lead_person_name, job_assignments JSONB); RLS same as people_hours
- **Impact**: Jobs Team Labor tab; Quickfill Crew Jobs; crew members inherit crew lead job breakdown. Crew jobs auto-created from approved clock sessions with `job_ledger_id` (see `20260422120000_approve_clock_sessions_crew_jobs.sql`)
- **Category**: Jobs / Quickfill / Crew Jobs

**`20260231000011_fixture_cost_list_and_po.sql`**
- **Purpose**: Support fixture-only entries sent to office for pricing
- **Changes**: Update `list_tally_parts_with_po` to return fixture_cost, part_id (nullable); update `create_po_from_job_tally` to skip entries where part_id is null
- **Impact**: Jobs Parts tab shows editable fixture cost; fixture-only rows don't create PO items
- **Category**: Jobs / Tally

**`20260231000010_add_fixture_sent_for_pricing.sql`**
- **Purpose**: Allow fixture-only tally entries (sent to office for pricing)
- **Changes**: `jobs_tally_parts.part_id` DROP NOT NULL; add `fixture_cost NUMERIC(10,2)` nullable
- **Impact**: Job Parts Tally can send fixture-only entries; office enters cost in Jobs Parts
- **Category**: Jobs / Tally

**`20260231000000_add_bids_submitted_to.sql`**
- **Purpose**: Add Submitted to (name, phone, email) field for bid submission tracking
- **Changes**: Add `submitted_to TEXT` column to `public.bids`
- **Impact**: Edit Bid and New Bid modals include "Submitted to (name, phone, email):" below Bid Date Sent; RFI tab pulls this value for "The bid was submitted to"
- **Category**: Bids

**`20260230000015_primaries_see_adopted_masters.sql`**
- **Purpose**: Allow primaries to see masters who have adopted them in Send task Notify dropdown
- **Changes**: Update `master_adopted_current_user()` to also check `master_primaries` (previously only checked `master_assistants`)
- **Impact**: Primary users (e.g. Trace) can now see their adopting master (e.g. Malachi) in Dashboard Send task Notify list

**`20260230000016_optimize_projects_rls.sql`**
- **Purpose**: Optimize projects RLS to avoid timeouts
- **Changes**: Add `can_access_project_row()` helper; simplify projects RLS policy to use it
- **Impact**: Faster project list loads, fewer RLS evaluation timeouts
- **Category**: Projects / RLS

**`20260230000017_add_job_plans_link_to_jobs_ledger.sql`**
- **Purpose**: Add Job Plans link field below Google Drive in New/Edit Job form
- **Changes**: Add `job_plans_link TEXT` column to `public.jobs_ledger`
- **Impact**: Jobs Billing tab New Job and Edit Job modals now include a "Job Plans" URL input
- **Category**: Jobs

**`20260230000014_add_notes_to_prospects.sql`**
- **Purpose**: Add notes field for Prospect List notes panel
- **Changes**: Add `notes TEXT` column to `public.prospects`
- **Impact**: Prospect List shows split layout with info card and notes textarea; Save/Cancel persist notes
- **Category**: Prospects

**`20260230000013_add_email_to_prospects.sql`**
- **Purpose**: Add email field to prospects
- **Changes**: Add `email TEXT` column to `public.prospects`
- **Impact**: Email shown in Prospect List (table + mobile cards), Follow Up info block, Convert prospect summary; editable in Edit and New Prospect modals; pre-filled in Convert form
- **Category**: Prospects

**`20260230000012_add_note_to_prospect_callbacks.sql`**
- **Purpose**: Add optional note to prospect callbacks for Set Call back modal
- **Changes**: Add `note TEXT` column to `public.prospect_callbacks`
- **Impact**: Set Call back date and time modal has Note field; Follow Up displays note after callback date, e.g. `2/24/26, 9:26 PM (note-contents)`
- **Category**: Prospects / Callbacks

**`20260229000004_add_users_notes.sql`**
- **Purpose**: Allow Masters, Assistants, and Devs to add/edit per-account text on each user in People → Users (column still `notes`; in-product UI since v2.398 labels it **Full name and title** alongside **phone** in the **Full name, title, and phone** modal)
- **Changes**: Add `notes text` column to `public.users`; RLS policy "Masters assistants devs can update user notes" for UPDATE
- **Impact**: People page Users tab shows `users.notes` after contact info when set; pencil (card icon) opens modal to edit `users.notes` and `users.phone`
- **Category**: People / Users / RLS

**`20260228190000_create_user_dashboard_buttons.sql`**
- **Purpose**: Allow users to configure which Dashboard quick-action buttons are visible
- **Changes**: Create `user_dashboard_buttons` table (user_id, button_key, visible); RLS for dev, master_technician, assistant
- **Impact**: Settings → Dashboard buttons section; Dashboard filters buttons by user preferences
- **Category**: Dashboard / Settings / RLS

**`20260228100000_subcontractors_read_jobs_ledger_team_members.sql`**
- **Purpose**: Fix subcontractor "Submit for review" in Job Tally (RLS violation)
- **Changes**: Add policy allowing subcontractors to read their own rows in jobs_ledger_team_members (user_id = auth.uid())
- **Impact**: Subcontractors can now insert into jobs_tally_parts; the INSERT policy checks team membership via jobs_ledger_team_members, which previously blocked subs from reading that table
- **Category**: Jobs / Job Tally / RLS

**`20260226000000_reports_delete_dev_only.sql`**
- **Purpose**: Restrict report DELETE to devs only
- **Changes**: Split reports RLS; devs/masters/assistants/primary get SELECT, INSERT, UPDATE; devs only get DELETE
- **Impact**: Only devs see Delete button on Jobs Reports tab; RLS blocks delete for other roles
- **Category**: Jobs / Reports / RLS

**`20260225000001_reports_to_realtime.sql`**
- **Purpose**: Dashboard Recent Reports updates immediately when a report is added
- **Changes**: Add reports table to supabase_realtime publication
- **Category**: Dashboard / Realtime

**`20260225000000_primary_jobs_tally_parts.sql`**
- **Purpose**: Allow primaries to add parts in Job Tally page
- **Changes**: Add primary to jobs_tally_parts RLS policies (SELECT, INSERT, UPDATE, DELETE)
- **Impact**: Primaries can save tally parts when adding parts to jobs; fixes "new row violates row-level security policy" error
- **Category**: Jobs / Job Tally / Primary / RLS

**`20260224150000_primary_assembly_book_read.sql`**
- **Purpose**: Allow primaries to read assembly types and templates for adopted masters
- **Changes**: RLS policies for material_templates, material_template_items, assembly_types
- **Category**: Materials / Primary / RLS

**`20260224140000_primary_supply_houses_read.sql`**
- **Purpose**: Allow primaries to read supply houses
- **Changes**: RLS policy for supply_houses
- **Category**: Materials / Primary / RLS

**`20260224130000_allow_users_see_primaries.sql`**
- **Purpose**: Allow users to see primaries in task assignee dropdown and similar pickers
- **Changes**: RLS or view updates for users table
- **Category**: Primary / RLS

**`20260224120000_primary_projects_adoption_access.sql`**
- **Purpose**: Primaries see projects from adopting masters (adoption-based access)
- **Changes**: RLS policies for projects
- **Category**: Primary / Adoption

**`20260224110000_primary_bids_adoption_access.sql`**
- **Purpose**: Primaries see bids from adopting masters
- **Changes**: RLS policies for bids
- **Category**: Primary / Adoption

**`20260224100000_primary_bids_bid_board_access.sql`**
- **Purpose**: Primaries can access bid board for adopted masters
- **Changes**: RLS policies for bid-related tables
- **Category**: Primary / Bids

**`20260224000000_add_primary_service_type_ids.sql`**
- **Purpose**: Restrict primaries to specific service types in Materials (like estimator_service_type_ids)
- **Changes**: Added `primary_service_type_ids` UUID[] to users table
- **Impact**: Devs can limit which service types (Plumbing, Electrical, etc.) a primary sees in Materials
- **Category**: Primary / Materials

**`20260223100000_create_master_primaries.sql`**
- **Purpose**: Track which masters have adopted which primaries
- **Changes**: Created `master_primaries` table (master_id, primary_id); RLS for masters and devs
- **Impact**: Enables adoption-based access for primaries (mirrors master_assistants)
- **Category**: Primary / Adoption

**`20260223000000_primary_add_materials_to_jobs.sql`**
- **Purpose**: Allow primaries to view jobs and add materials to jobs_ledger
- **Changes**: RLS policies for jobs_ledger and jobs_ledger_materials (SELECT, INSERT, UPDATE, DELETE for primaries)
- **Impact**: Primaries can add materials to jobs in Jobs Billing tab; Edit/Delete hidden in UI
- **Category**: Jobs / Primary / RLS

**`20260221210002_primary_materials_access.sql`**
- **Purpose**: Allow primaries to read materials (parts, prices, supply houses)
- **Changes**: RLS policies for material_parts, material_part_prices, supply_houses
- **Category**: Materials / Primary / RLS

**`20260221210001_primary_reports_access.sql`**
- **Purpose**: Allow primaries to access reports
- **Changes**: RLS policies for reports table; list_reports_with_job_info RPC
- **Category**: Jobs / Primary / RLS

**`20260221210000_add_user_role_primary.sql`**
- **Purpose**: Add primary role to users
- **Changes**: Extended role enum or users.role to include 'primary'
- **Category**: Primary / Auth

**`20260222160000_tally_parts_po_status.sql`**, **`20260222150000_tally_parts_po_name.sql`**, **`20260222140000_tally_parts_po_link.sql`**
- **Purpose**: Job Tally PO enhancements (status, name, link)
- **Category**: Jobs / Job Tally

**`20260222120000_create_po_from_job_tally.sql`**, **`20260222130000_po_name_include_time.sql`**
- **Purpose**: Create PO from Job Tally; PO name includes timestamp
- **Category**: Jobs / Job Tally / Materials

**`20260222000000_create_jobs_tally_parts.sql`**
- **Purpose**: Job Tally parts table for tallying materials per job
- **Category**: Jobs / Job Tally

#### February 20–21, 2026

**`20260311120000_add_monthly_payment_day_to_supply_houses.sql`**
- **Purpose**: Add monthly payment day for supply house Due column
- **Changes**: Add `monthly_payment_day INTEGER CHECK (monthly_payment_day >= 1 AND monthly_payment_day <= 31)` to `supply_houses`
- **Impact**: Supply house list Due column uses `monthly_payment_day` (e.g. "15th") instead of invoice due_date; Edit Supply House form includes "Monthly payment date" field
- **Category**: Materials / Supply Houses

**`20260220210000_create_external_team.sql`**
- **Purpose**: External Team section in Materials Supply Houses & External Subs tab
- **Changes**: Created `external_team_sub_managers` (person_id, user_id) and `external_team_job_payments` (person_id, note, amount, is_paid); RLS for dev, master, assistant
- **Impact**: Subcontractors (people kind='sub') can have Sub Manager assigned and job payments tracked; unpaid payments contribute to Outstanding total
- **Category**: Materials / External Team

**`20260220200000_create_jobs_receivables.sql`**
- **Purpose**: Jobs Receivables tab for AR tracking
- **Changes**: Created `jobs_receivables` (master_user_id, payer, point_of_contact, account_rep_name, amount); RLS mirrors jobs_ledger (dev, master, assistant; assistants_share_master)
- **Impact**: Assistants enter Payer, Point Of Contact, Account Rep, Amount to Collect; total displayed at top
- **Category**: Jobs / Receivables

**`20260220190000_create_supply_house_invoices_and_po_link.sql`**
- **Purpose**: Supply Houses tab with invoices and PO linkage
- **Changes**: Created `supply_house_invoices` (supply_house_id, invoice_number, invoice_date, due_date, amount, link, is_paid); added `supply_house_id` to `purchase_orders`; RLS for dev, master, assistant
- **Impact**: Per-supply-house invoice tracking; unpaid invoices sum to AP total; POs can be linked to supply house
- **Category**: Materials / Supply Houses

**`20260220180000_create_app_settings.sql`**
- **Purpose**: App-level settings storage
- **Changes**: Created `app_settings` table
- **Impact**: Centralized app configuration
- **Category**: Settings

**`20260219280000_allow_devs_read_user_pinned_tabs.sql`**
- **Purpose**: Allow devs to read user_pinned_tabs for "Pin for" and Unpin All
- **Changes**: RLS policy for devs to SELECT user_pinned_tabs
- **Category**: Dashboard / Pins

**`20260219270001_fix_jobs_ledger_assistant_visibility_rls.sql`**
- **Purpose**: Fix assistants seeing jobs_ledger for their master
- **Changes**: Updated RLS to use assistants_share_master
- **Category**: Jobs / RLS

**`20260219270000_allow_assistants_see_all_jobs_ledger.sql`**
- **Purpose**: Allow assistants to see jobs_ledger entries for their master
- **Changes**: RLS policy for assistants
- **Category**: Jobs / RLS

**`20260219260000_create_cost_matrix_tag_colors.sql`**
- **Purpose**: Tag colors for Cost matrix
- **Changes**: Created cost_matrix_tag_colors table (tag TEXT PK, color TEXT)
- **Category**: People / Pay
- **Note**: If build fails with "cost_matrix_tag_colors" not in types, add the table to `src/types/database.ts` or run `supabase gen types typescript`

**`20260219250000_create_people_cost_matrix_tags.sql`**
- **Purpose**: Cost matrix tags per person
- **Changes**: Created people_cost_matrix_tags table
- **Category**: People / Pay

**`20260219240000_create_jobs_ledger_fixtures.sql`**
- **Purpose**: Jobs ledger fixture tracking
- **Changes**: Created jobs_ledger_fixtures table
- **Category**: Jobs

**`20260219230000_allow_devs_delete_user_pinned_tabs.sql`**
- **Purpose**: Allow devs to delete pins (Unpin All)
- **Changes**: RLS policy for devs to DELETE user_pinned_tabs
- **Category**: Dashboard / Pins

**`20260219220000_add_user_pinned_tabs_to_realtime.sql`**
- **Purpose**: Realtime for Dashboard pins
- **Changes**: Added user_pinned_tabs to supabase_realtime publication
- **Category**: Dashboard / Realtime

**`20260219210000_create_customer_contact_persons.sql`**
- **Purpose**: Customer contact persons
- **Changes**: Created customer_contact_persons table
- **Category**: Customers

**`20260219200000_create_user_pinned_tabs.sql`**
- **Purpose**: Store pins for users (e.g. dev "Pin for")
- **Changes**: Created user_pinned_tabs (user_id, path, label, tab); RLS for own pins, dev manage
- **Impact**: Dashboard shows pinned links; dev can pin AR, Supply Houses AP, External Team, Cost matrix for masters/devs
- **Category**: Dashboard / Pins

**`20260219180000_allow_all_to_see_labor_jobs_in_scope.sql`**
- **Purpose**: Broaden labor jobs visibility
- **Changes**: RLS for people_labor_jobs and people_labor_job_items
- **Category**: Jobs / Labor

#### February 18, 2026

**`20260218000002_add_people_hours_to_realtime.sql`**
- **Purpose**: Enable Realtime for people_hours so **People → Hours** updates when any user changes hours
- **Changes**: Adds `people_hours` to `supabase_realtime` publication (idempotent via pg_publication_tables check)
- **Impact**: When Dev, Master, or Assistant updates hours in **Hours**, all viewers of the **cost matrix** on **People → Hours** see updates automatically without refresh
- **Category**: People / Pay / Realtime

**`20260218000001_schedule_reminder_cron.sql`**
- **Purpose**: Schedule send-scheduled-reminders Edge Function every 15 minutes
- **Changes**: Enables pg_cron and pg_net; creates cron job invoking `/functions/v1/send-scheduled-reminders` with X-Cron-Secret from Vault
- **Prerequisites**: Vault secrets `project_url`, `cron_secret`; Edge Function secret `CRON_SECRET`; pg_cron and pg_net enabled in Dashboard
- **Impact**: Assignees with incomplete tasks receive push reminders at configured times (CST)
- **Category**: Checklist / Notifications

**`20260218000000_add_checklist_reminder_fields.sql`**
- **Purpose**: Per-item scheduled reminders (dev-only)
- **Changes**: Added `reminder_time` (time, nullable) and `reminder_scope` (text, 'today_only' | 'today_and_overdue') to `checklist_items`
- **Impact**: Dev can set reminder time (CST) and scope on each checklist item in Manage tab; send-scheduled-reminders uses these
- **Category**: Checklist

#### February 17, 2026

**`20260217230000_add_material_parts_service_type_name_index.sql`**
- **Purpose**: Reduce disk IO for Materials Price Book queries
- **Changes**: Added composite index `idx_material_parts_service_type_name` on (service_type_id, name)
- **Impact**: Faster parts loading when filtering by service type and ordering by name
- **Category**: Materials / Performance

**`20260217210000_create_cost_matrix_teams_shares.sql`**
- **Purpose**: Share Cost Matrix and Teams with selected masters/assistants (view-only)
- **Changes**: Created `cost_matrix_teams_shares` (shared_with_user_id); `is_cost_matrix_shared_with_current_user()`; RLS for dev manage, shared users SELECT; added SELECT policies for shared users on people_pay_config, people_teams, people_team_members, people_hours
- **Impact**: Dev can grant view-only Cost matrix and Teams access; shared users see Cost matrix and Teams but cannot edit
- **Category**: People / Pay

**`20260217200000_allow_masters_assistants_read_push_subscriptions.sql`**
- **Purpose**: Allow masters and assistants to see push notification status (green dot) in People
- **Changes**: Added RLS policy on `push_subscriptions` for role in (master_technician, assistant)
- **Impact**: Masters and assistants see green dot next to users with push notifications enabled
- **Category**: Notifications

**`20260217070000_checklist_repeat_days_of_week_array.sql`**
- **Purpose**: Support multiple days per week for weekly checklist repeats
- **Changes**: Added `repeat_days_of_week` (integer[]); migrated from `repeat_day_of_week`; dropped `repeat_day_of_week`
- **Impact**: Add/Edit checklist item shows 7 checkboxes (Sun–Sat) instead of single dropdown
- **Category**: Checklist

**`20260217060000_allow_assignees_read_checklist_items.sql`**
- **Purpose**: Allow assignees to read checklist items (for Today/History views)
- **Changes**: RLS policy for checklist_items allowing assigned users to read
- **Impact**: Users can see their checklist items in Today and History tabs
- **Category**: Checklist

**`20260217041500_create_push_subscriptions.sql`**
- **Purpose**: Store Web Push subscriptions for checklist and workflow notifications
- **Changes**: Created `push_subscriptions` (user_id, endpoint, p256dh_key, auth_key); RLS for own subscriptions
- **Impact**: Settings push notifications; send-checklist-notification Edge Function
- **Category**: Notifications

**`20260217050000_create_checklist.sql`**
- **Purpose**: Checklist system for recurring tasks
- **Changes**: Created `checklist_items`, `checklist_instances`; `is_dev_or_master_or_assistant()`; RLS for dev/master/assistant manage, assignees read/update own instances
- **Impact**: Checklist page (Today, History, Manage tabs); repeat types: day_of_week, days_after_completion, once
- **Category**: Checklist

#### February 13, 2026

**`20260213000007_create_people_hours_display_order.sql`**
- **Purpose**: Custom order for people in Hours tab
- **Changes**: Created `people_hours_display_order` (person_name, sequence_order); RLS for pay-access users
- **Impact**: Users can reorder people in Hours timesheet via up/down buttons
- **Category**: People / Pay

**`20260213000006_restrict_show_in_hours_to_dev.sql`**
- **Purpose**: Restrict Show in Hours toggle to dev only
- **Changes**: Added trigger on `people_pay_config` to reject show_in_hours updates from non-dev users
- **Impact**: Only dev can control who appears in Hours tab; defense in depth
- **Category**: People / Pay

**`20260213000005_allow_all_assistants_hours.sql`**
- **Purpose**: Allow all assistants of approved masters to read/write people hours
- **Changes**: Updated people_hours RLS to use `is_assistant_of_pay_approved_master()`
- **Impact**: Assistants of Pay Approved Masters can enter timesheet hours
- **Category**: People / Pay

**`20260213000004_add_show_in_cost_matrix.sql`**
- **Purpose**: Control who appears in Cost matrix and Teams
- **Changes**: Added `show_in_cost_matrix` (BOOLEAN, default false) to `people_pay_config`
- **Impact**: Per-person toggle to include/exclude from Cost matrix and Teams
- **Category**: People / Pay

**`20260213000003_create_people_teams.sql`**
- **Purpose**: Create teams for combined cost tracking
- **Changes**: Created `people_teams` (id, name) and `people_team_members` (team_id, person_name); RLS for pay-access users
- **Impact**: **People → Hours** **Teams** section; add teams, assign people, view combined cost for date range
- **Category**: People / Pay

**`20260213000002_create_people_hours.sql`**
- **Purpose**: Store hours worked per person per day
- **Changes**: Created `people_hours` (person_name, work_date, hours, entered_by); RLS for dev, approved masters, assistants
- **Impact**: Hours tab timesheet; editable for hourly people, read-only for salary (8 hrs/day)
- **Category**: People / Pay

**`20260314000000_create_pay_stubs.sql`**
- **Purpose**: Ledger of generated pay stubs for employees
- **Changes**: Created `pay_stubs` (person_name, period_start, period_end, hours_total, gross_pay, created_at, created_by); RLS same as people_hours
- **Impact**: People → Payroll tab; ledger, generators, print; HTML **View** in bulk modal
- **Category**: People / Pay

**`20260315000000_create_pay_stub_days.sql`**
- **Purpose**: Per-day paid allocation for mismatch detection
- **Changes**: Created `pay_stub_days` (pay_stub_id, person_name, work_date, hours_at_time, rate_at_time, paid_amount); backfill from existing pay_stubs
- **Impact**: Annual calendar modal when clicking person name; green/yellow/orange/gray day status; YTD totals
- **Category**: People / Pay

**`20260213000001_create_people_pay_config.sql`**
- **Purpose**: Per-person pay configuration
- **Changes**: Created `people_pay_config` (person_name, hourly_wage, is_salary, show_in_hours); RLS for dev and approved masters
- **Impact**: **People → Hours** **Review Hours & pay config** block; wage, salary flag, Show in Hours toggle
- **Category**: People / Pay

**`20260213000000_create_pay_approved_masters.sql`**
- **Purpose**: Control access to Pay and Hours tabs
- **Changes**: Created `pay_approved_masters` (user_id); `is_pay_approved_master()` and `is_assistant_of_pay_approved_master()` functions; Settings section to manage approved masters
- **Impact**: Only dev and approved masters see Pay/Hours; assistants of approved masters see Hours
- **Category**: People / Pay

#### February 12, 2026

**`20260212260000_add_job_date_to_people_labor_jobs.sql`**
- **Purpose**: Add optional job date to labor jobs
- **Changes**: Added `job_date` (DATE, nullable) to `people_labor_jobs`
- **Impact**: When set, used for display in Ledger and print for sub; otherwise `created_at` is used
- **Category**: People / Labor

**`20260212250000_add_job_number_to_people_labor_jobs.sql`**
- **Purpose**: Add optional job number to labor jobs
- **Changes**: Added `job_number` (VARCHAR(10), nullable) to `people_labor_jobs`
- **Impact**: Shown in Labor form, Ledger, and print for sub
- **Category**: People / Labor

**`20260212240000_allow_estimators_see_masters.sql`**
- **Purpose**: Allow estimators to see masters in Customer Owner dropdown
- **Root Cause**: RLS blocked estimators from reading master_technician/dev users, causing "No masters found"
- **Changes**: Created `is_estimator()` SECURITY DEFINER function; added SELECT policy for estimators on users where role IN ('master_technician', 'dev')
- **Impact**: Estimators can add customers via Bids modal and select a master as owner
- **Category**: Access Control / RLS

**`20260212230000_allow_viewing_masters_see_sharing_masters.sql`**
- **Purpose**: Allow viewing masters and their assistants to see sharing masters' user rows
- **Root Cause**: "Created by [name]" showed "Unknown" when viewing shared people because users table RLS blocked reading dev/master rows
- **Changes**: Created `can_see_sharing_master()` SECURITY DEFINER function; added SELECT policy on users
- **Impact**: Creator names display correctly for shared people
- **Category**: Access Control / RLS

**`20260212220000_allow_assistants_read_master_shares_for_viewing.sql`**
- **Purpose**: Allow assistants to read master_shares where they assist the viewing master
- **Changes**: Added SELECT policy on `master_shares` for assistants whose master is the viewing_master_id
- **Impact**: Assistants (e.g., Taunya) can see people and labor jobs shared with their master (e.g., Malachi)
- **Category**: Access Control / RLS

**`20260212210000_add_master_shares_to_people.sql`**
- **Purpose**: Add master_shares support to people, people_labor_jobs, people_labor_job_items
- **Changes**: Added SELECT policies for shared access via master_shares and master_assistants; when Dev shares with another Master, both that Master and their assistants can see shared people and labor jobs
- **Impact**: Shared people and ledger visible to viewing master and their assistants
- **Category**: Access Control / People

**`20260212200000_add_is_fixed_to_people_labor_job_items.sql`**
- **Purpose**: Support fixed labor hours (like cost_estimate_labor_rows)
- **Changes**: Added `is_fixed` (BOOLEAN, default false) to `people_labor_job_items`; when true, labor hours = hrs_per_unit (count ignored)
- **Impact**: Labor form supports fixed-rate items
- **Category**: People / Labor

**`20260212190000_create_people_labor_jobs.sql`**
- **Purpose**: Create People Labor and Ledger tables
- **Changes**: Created `people_labor_jobs` (assigned_to_name, address, labor_rate) and `people_labor_job_items` (fixture, count, hrs_per_unit, sequence_order); RLS for dev, master, assistant, estimator
- **Impact**: Labor tab and Ledger tab on People page
- **Category**: People / Labor

**`20260212180000_add_estimator_cost_to_cost_estimates.sql`**
- **Purpose**: Add estimator cost parameters to cost estimates (per-count-type or flat amount)
- **Changes**:
  - Added `estimator_cost_per_count` (numeric(10,2), default 10) to `cost_estimates`
  - Added `estimator_cost_flat_amount` (numeric(10,2), nullable) to `cost_estimates`
- **Impact**: Enables estimator cost in Labor Total on Cost Estimate, Pricing, prints, and PDFs

**`20260212170000_add_service_type_filter_to_parts_price_count.sql`**
- **Purpose**: Make Price Book "Sort by #" respect the selected service type and enable Part Type/Manufacturer filters
- **Changes**:
  - Added optional `filter_service_type_id` (uuid, default NULL) parameter to `get_parts_ordered_by_price_count`
  - When provided, filters results to parts belonging to that service type
- **Impact**: Materials Price Book tab correctly filters by Plumbing/Electrical/HVAC when sorting by price count; Part Type and Manufacturer dropdowns now work
- **Category**: Materials Enhancement / Database

#### February 11, 2026

**`20260211200000_create_counts_fixture_groups.sql`**
- **Purpose**: Configurable quick-select groups for adding count rows in Bids
- **Changes**:
  - Created `counts_fixture_groups` (id, service_type_id, label, sequence_order)
  - Created `counts_fixture_group_items` (id, group_id, name, sequence_order)
  - RLS: All authenticated users can read; only devs can insert/update/delete
  - Seeded Plumbing fixture groups (Bathrooms, Kitchen, Laundry, Plumbing Fixtures, Appliances)
- **Impact**: Fixture quick-adds in Bids Counts are now managed per service type in Settings → Counts Quick-adds
- **Category**: Bids Enhancement / Settings

**`20260211210000_allow_devs_update_delete_people.sql`**
- **Purpose**: Allow devs to edit and delete people entries created by other users
- **Changes**:
  - Added "Devs can update any people" policy (UPDATE using is_dev())
  - Added "Devs can delete any people" policy (DELETE using is_dev())
- **Impact**: Devs can rename, update email/phone/notes, and delete people in Settings → People Created by Other Users
- **Category**: Access Control / Settings

#### February 10, 2026

**`add_fixed_price_to_pricing_assignments.sql`**
- **Purpose**: Add fixed price feature for flat-rate pricing in Bids Pricing tab
- **Root Cause**: Revenue calculations always multiplied price by count, which doesn't work for flat-rate items (permits, delivery fees, one-time charges)
- **Changes**:
  - Added `is_fixed_price` (BOOLEAN, default false) column to `bid_pricing_assignments`
  - Created index on `is_fixed_price` for query performance
  - Added column comment explaining behavior
- **Impact**: Users can now mark pricing assignments as fixed price to bypass count multiplication
- **Behavior**: 
  - Unchecked (default): Revenue = Price × Count
  - Checked: Revenue = Price (ignores count)
- **Category**: Bids Enhancement / User Feature

#### February 8, 2026

**`restrict_supply_house_deletion_to_devs.sql`**
- **Purpose**: Restrict supply house deletion to dev role only
- **Root Cause**: All roles (dev, master, assistant, estimator) could delete supply houses, risking accidental data loss
- **Changes**: Changed DELETE RLS policy to only allow 'dev' role
- **Impact**: Only devs can delete supply houses; UI delete button hidden for other roles
- **Category**: Access Control / Data Protection

**`preserve_price_history_on_deletion.sql`**
- **Purpose**: Preserve all price history records permanently, even after part/supply house deletion
- **Root Cause**: CASCADE constraints deleted historical pricing data when business entities were removed
- **Changes**: 
  - Made part_id and supply_house_id nullable
  - Changed both FK constraints from ON DELETE CASCADE to ON DELETE SET NULL
- **Impact**: Price history is now truly permanent; orphaned records show pricing trends even for deleted items
- **Category**: Database Improvements / Data Preservation

**`fix_price_history_user_deletion.sql`**
- **Purpose**: Allow user deletion when they have price history records
- **Root Cause**: NO ACTION constraint blocked deletion if user had changed_by records in material_part_price_history
- **Changes**: Changed material_part_price_history.changed_by FK to ON DELETE SET NULL
- **Impact**: Users can be deleted smoothly; price history preserved but attribution nulled
- **Category**: Database Improvements / User Management

#### February 7, 2026

**`fix_masters_see_other_masters_recursion.sql`**
- **Purpose**: Fix infinite recursion in "Masters and devs can see other masters" policy
- **Root Cause**: Policy used EXISTS on users table causing infinite loop
- **Changes**: 
  - Created `is_master_or_dev()` SECURITY DEFINER helper function
  - Dropped and recreated policy using the helper function
- **Impact**: Masters can now see other masters without recursion errors
- **Category**: RLS Bug Fix

**`allow_masters_see_other_masters.sql`**
- **Purpose**: Allow masters to see other masters in "Share with other Master" feature
- **Root Cause**: Missing SELECT policy - masters could not query other master_technician users
- **Changes**: Added SELECT policy allowing masters and devs to view all master_technician users
- **Impact**: Initial fix (had recursion bug, fixed by next migration)
- **Category**: Access Control / RLS Bug Fix

**`allow_assistants_update_customers.sql`**
- **Purpose**: Allow assistants to update customer information
- **Root Cause**: Missing UPDATE policy - assistants could SELECT and INSERT customers but not UPDATE them
- **Changes**: Added UPDATE policy for assistants matching INSERT policy logic
- **Impact**: Assistants can now edit customer details for customers owned by masters who have adopted them
- **Category**: Access Control / RLS

**`fix_cost_estimates_rls_for_assistants.sql`**
- **Purpose**: Fix RLS policies to allow assistants to create cost estimates
- **Root Cause**: INSERT policy had flawed logic with redundant/complex nested EXISTS checks
- **Changes**: 
  - Dropped all 4 existing policies (SELECT, INSERT, UPDATE, DELETE)
  - Created simplified policies that only check user role
  - Aligned with bids table access pattern (all dev/master/assistant/estimator users can access)
- **Impact**: Assistants can now create/edit cost estimates without RLS errors
- **Category**: RLS Bug Fix

#### February 6, 2026

**`add_unique_constraint_to_price_book_versions.sql`**
- **Purpose**: Ensure unique price book version names
- **Changes**: Added UNIQUE constraint on `price_book_versions.name`
- **Impact**: Prevents duplicate version names
- **Category**: Data Integrity

**`add_cost_estimate_driving_cost_fields.sql`**
- **Purpose**: Add driving cost calculation fields
- **Changes**: 
  - Added `driving_cost_rate` (NUMERIC(10,2), default 0.70) to `cost_estimates`
  - Added `hours_per_trip` (NUMERIC(10,2), default 2.0) to `cost_estimates`
- **Impact**: Enables automatic driving cost calculation in Cost Estimate tab
- **Formula**: `(Total Hours / Hours Per Trip) × Rate Per Mile × Distance to Office`
- **Category**: Bids Enhancement

#### February 5, 2026

**`create_parts_with_price_count_function.sql`**
- **Purpose**: Server-side sorting by price count
- **Changes**: Created `get_parts_ordered_by_price_count(ascending_order BOOLEAN)` function
- **Returns**: Array of part UUIDs sorted by price count
- **Impact**: Enables sorting all parts by price count (not just current page)
- **Category**: Materials Performance

**`create_supply_house_stats_function.sql`**
- **Purpose**: Supply house statistics and coverage
- **Changes**: Created `get_supply_house_price_counts()` function
- **Returns**: Table of `(supply_house_id, name, price_count)` sorted by count DESC
- **Impact**: Shows pricing coverage stats in Supply Houses modal
- **Category**: Materials Performance

**`update_people_kind_constraint.sql`**
- **Purpose**: Update people table constraints
- **Changes**: Modified CHECK constraint on `people.kind` enum
- **Impact**: Ensures valid kind values (assistant, master_technician, sub)
- **Category**: Data Integrity

#### February 4, 2026

**`create_transaction_functions.sql`**
- **Purpose**: Atomic multi-step operations with rollback
- **Changes**: Created 4 database functions:
  1. `create_project_with_template()` - Atomic project + workflow creation
  2. `duplicate_purchase_order()` - Atomic PO duplication
  3. `copy_workflow_step()` - Atomic step copying with sequence update
  4. `create_takeoff_entry_with_items()` - Atomic takeoff entry creation
- **Impact**: Prevents partial data on failures, better reliability
- **Category**: Database Improvements

**`add_data_integrity_constraints.sql`**
- **Purpose**: Prevent invalid data at database level
- **Changes**:
  - CHECK `purchase_order_items.quantity > 0`
  - CHECK `bids_count_rows.count >= 0`
  - CHECK `material_part_prices.price >= 0`
  - UNIQUE INDEX on `material_template_items(template_id, part_id)` WHERE item_type='part'
  - Updated FK cascading for `projects.master_user_id` (ON DELETE SET NULL)
- **Impact**: Database rejects invalid data before it corrupts system
- **Category**: Data Integrity

**`add_cascading_customer_master_to_projects.sql`**
- **Purpose**: Maintain customer-project master consistency
- **Changes**: Created trigger `cascade_customer_master_to_projects()`
- **Logic**: When `customers.master_user_id` changes, automatically updates `projects.master_user_id` for all customer's projects
- **Impact**: No orphaned projects with wrong master assignment
- **Category**: Database Improvements

**`add_updated_at_triggers.sql`**
- **Purpose**: Automatic timestamp management
- **Changes**:
  - Created reusable trigger function `update_updated_at_column()`
  - Applied BEFORE UPDATE triggers to 20 tables
- **Tables**: bids, customers, projects, material_parts, purchase_orders, workflow_steps, and 14 others
- **Impact**: Eliminates manual timestamp management, ensures consistency
- **Category**: Database Improvements

**`allow_assistants_insert_customers.sql`**
- **Purpose**: Let assistants create customers
- **Changes**: New INSERT policy on `customers` for assistants
- **Logic**: Assistants can create when selecting master who adopted them
- **Impact**: Assistants can add customers for their masters
- **Category**: Access Control

**`add_bids_loss_reason.sql`**
- **Purpose**: Track why bids were lost
- **Changes**: Added `loss_reason` (TEXT, nullable) to `bids` table
- **Impact**: Better bid outcome analysis
- **Category**: Bids Enhancement

**`add_takeoff_book_entry_items.sql`**
- **Purpose**: Support multiple template/stage pairs per takeoff entry
- **Changes**:
  - Created `takeoff_book_entry_items` table
  - Migrated existing `template_id` and `stage` from `takeoff_book_entries` to items
  - One entry can now have multiple (Template, Stage) pairs
- **Impact**: More flexible takeoff book mappings
- **Category**: Bids Enhancement

**`add_takeoff_book_entries_alias_names.sql`**
- **Purpose**: Support alternative fixture names in takeoff book
- **Changes**: Added `alias_names` (TEXT[], default '{}') to `takeoff_book_entries`
- **Impact**: Entries match multiple fixture name variations
- **Category**: Bids Enhancement

#### February 3, 2026

**`add_labor_book_entries_alias_names.sql`**
- **Purpose**: Support alternative fixture names in labor book
- **Changes**: Added `alias_names` (TEXT[], default '{}') to `labor_book_entries`
- **Impact**: Entries match multiple fixture name variations
- **Category**: Bids Enhancement

**`add_bids_outcome_started_or_complete.sql`**
- **Purpose**: Add new bid outcome option
- **Changes**: Updated `bids.outcome` CHECK constraint to include `'started_or_complete'`
- **Impact**: Better tracking of bid lifecycle
- **Category**: Bids Enhancement

#### February 2, 2026

**`add_bids_bid_submission_link.sql`**
- **Purpose**: Track bid submission URLs
- **Changes**: Added `bid_submission_link` (TEXT, nullable) to `bids`
- **Impact**: Link to submitted bid documents
- **Category**: Bids Enhancement

**`add_bids_design_drawing_plan_date.sql`**
- **Purpose**: Track design drawing plan dates
- **Changes**: Added `design_drawing_plan_date` (DATE, nullable) to `bids`
- **Impact**: Project planning timeline tracking
- **Category**: Bids Enhancement

**`allow_masters_see_all_bids.sql`**
- **Purpose**: Update bids RLS for proper access
- **Changes**: Updated SELECT, INSERT, UPDATE, DELETE policies on bids and related tables
- **Impact**: Masters can see and manage bids properly
- **Category**: Access Control

**`create_takeoff_book_versions_and_entries.sql`**
- **Purpose**: Create takeoff book system
- **Changes**:
  - Created `takeoff_book_versions` table
  - Created `takeoff_book_entries` table (before entry_items split)
  - RLS policies for dev, master, assistant, estimator
- **Impact**: Standardized fixture-to-template mappings
- **Category**: Bids Enhancement

**`add_bids_selected_takeoff_book_version.sql`**
- **Purpose**: Link bids to takeoff book versions
- **Changes**: Added `selected_takeoff_book_version_id` (UUID, FK, nullable) to `bids`
- **Impact**: Persist takeoff book selection per bid
- **Category**: Bids Enhancement

**`create_labor_book_versions_and_entries.sql`**
- **Purpose**: Create labor book system
- **Changes**:
  - Created `labor_book_versions` table
  - Created `labor_book_entries` table with hours per stage
  - Seeded "Default" version with sample entries
  - RLS policies for dev, master, assistant, estimator
- **Impact**: Standardized labor hour estimates
- **Category**: Bids Enhancement

**`add_bids_selected_labor_book_version.sql`**
- **Purpose**: Link bids to labor book versions
- **Changes**: Added `selected_labor_book_version_id` (UUID, FK, nullable) to `bids`
- **Impact**: Persist labor book selection per bid
- **Category**: Bids Enhancement

#### February 1, 2026

**`add_bid_pricing_assignments_version.sql`**
- **Purpose**: Link pricing assignments to price book versions
- **Changes**: Added version tracking to bid pricing assignments
- **Impact**: Version-aware pricing assignments
- **Category**: Bids Enhancement

**`create_price_book_versions_and_entries.sql`**
- **Purpose**: Create price book system
- **Changes**:
  - Created `price_book_versions` table
  - Created `price_book_entries` table with prices per stage
  - RLS policies for dev, master, assistant, estimator
- **Impact**: Standardized fixture pricing for margin analysis
- **Category**: Bids Enhancement

**`create_bid_pricing_assignments.sql`**
- **Purpose**: Link count rows to price book entries
- **Changes**:
  - Created `bid_pricing_assignments` table
  - UNIQUE constraint on `(bid_id, count_row_id)`
  - RLS follows bid access
- **Impact**: Persist fixture-to-entry assignments for margin tracking
- **Category**: Bids Enhancement

**`add_bids_selected_price_book_version.sql`**
- **Purpose**: Link bids to price book versions
- **Changes**: Added `selected_price_book_version_id` (UUID, FK, nullable) to `bids`
- **Impact**: Persist price book selection per bid
- **Category**: Bids Enhancement

**`revert_price_book_and_bids_job_type.sql`**
- **Purpose**: Rollback migration (if needed)
- **Changes**: Drops price book tables and `bids.job_type` column
- **Impact**: Allows reverting price book feature
- **Category**: Rollback

**`add_purchase_orders_stage.sql`**
- **Purpose**: Track PO stage association
- **Changes**: Added `stage` (TEXT, nullable) to `purchase_orders`
- **Impact**: Link POs to specific workflow stages
- **Category**: Materials Enhancement

---

## Migrations by Category

### Database Improvements (Infrastructure)

**Automatic Timestamp Management**:
- `add_updated_at_triggers.sql` (Feb 4, 2026)
  - 20 tables with automatic `updated_at` triggers
  - Reusable `update_updated_at_column()` function

**Cascading Updates**:
- `add_cascading_customer_master_to_projects.sql` (Feb 4, 2026)
  - Maintains customer-project master consistency
  - Automatic propagation of ownership changes

**Data Integrity Constraints**:
- `add_data_integrity_constraints.sql` (Feb 4, 2026)
  - 4 CHECK constraints (positive quantities, non-negative counts/prices)
  - 1 UNIQUE INDEX (no duplicate parts per template)

**Atomic Transaction Functions**:
- `create_transaction_functions.sql` (Feb 4, 2026)
  - 4 functions for complex multi-step operations
  - Automatic rollback on failure

### Bids System Enhancements

**Core Bids Features**:
- `create_bids.sql` - Initial bids table
- `add_bids_customer_id.sql` - Link to customers table
- `split_bids_project_name_and_address.sql` - Separate fields
- `add_bids_estimated_job_start_date.sql` (Feb 1-4, 2026)
- `add_bids_gc_contact.sql` - Project contact fields
- `add_bids_estimator_id.sql` - Estimator assignment
- `add_bids_loss_reason.sql` (Feb 4, 2026)
- `add_bids_outcome_started_or_complete.sql` (Feb 3, 2026)
- `add_bids_design_drawing_plan_date.sql` (Feb 2, 2026)
- `add_bids_bid_submission_link.sql` (Feb 2, 2026)

**Takeoff Book System**:
- `create_takeoff_book_versions_and_entries.sql` (Feb 2, 2026)
- `add_takeoff_book_entries_alias_names.sql` (Feb 4, 2026)
- `add_takeoff_book_entry_items.sql` (Feb 4, 2026) - Multiple templates per entry
- `add_bids_selected_takeoff_book_version.sql` (Feb 2, 2026)

**Labor Book System**:
- `create_labor_book_versions_and_entries.sql` (Feb 2, 2026)
- `add_labor_book_entries_alias_names.sql` (Feb 3, 2026)
- `add_bids_selected_labor_book_version.sql` (Feb 2, 2026)

**Price Book System**:
- `create_price_book_versions_and_entries.sql` (Feb 1, 2026)
- `create_bid_pricing_assignments.sql` (Feb 1, 2026)
- `add_bid_pricing_assignments_version.sql` (Feb 2, 2026)
- `add_bids_selected_price_book_version.sql` (Feb 1, 2026)
- `add_unique_constraint_to_price_book_versions.sql` (Feb 6, 2026)
- `add_fixed_price_to_pricing_assignments.sql` (Feb 10, 2026) - Fixed price feature for flat-rate items

**Cost Estimate Enhancements**:
- `create_cost_estimates.sql` - Initial cost estimates
- `create_cost_estimate_labor_rows.sql` - Labor hours table
- `add_cost_estimate_driving_cost_fields.sql` (Feb 6, 2026)
- `fix_cost_estimates_rls_for_assistants.sql` (Feb 7, 2026) - Simplified RLS policies

**Counts and Submission**:
- `create_bids_count_rows.sql` - Fixture counts
- `add_bids_count_rows_page.sql` - Plan page reference
- `create_bids_submission_entries.sql` - Submission tracking

### Materials System Enhancements

**Performance Functions**:
- `create_supply_house_stats_function.sql` (Feb 5, 2026)
  - Function: `get_supply_house_price_counts()`
  - Returns: Coverage statistics per supply house
- `create_parts_with_price_count_function.sql` (Feb 5, 2026)
  - Function: `get_parts_ordered_by_price_count(ascending_order)`
  - Returns: Part IDs sorted by price count
- `20260212170000_add_service_type_filter_to_parts_price_count.sql` (Feb 12, 2026)
  - Function: Added `filter_service_type_id` parameter to `get_parts_ordered_by_price_count`
  - Price Book filters by service type when sorting by price count

**Core Materials**:
- `create_supply_houses.sql` - Supply house management
- `create_material_parts.sql` - Parts catalog
- `create_material_part_prices.sql` - Price book
- `create_material_templates.sql` - Template system
- `create_purchase_orders.sql` - PO management

**Purchase Order Features**:
- `add_finalized_notes_tracking.sql` - Add-only notes for finalized POs
- `add_purchase_orders_stage.sql` (Feb 1, 2026) - Stage association
- `add_purchase_order_to_line_items.sql` - Link POs to workflow line items

**Price Tracking**:
- `create_price_history_trigger.sql` - Automatic price change logging
- `add_price_confirmation_fields.sql` - Assistant price confirmation

### Workflow Enhancements

**Financial Tracking**:
- `add_private_notes_to_workflow_steps.sql` - Private notes field
- `create_workflow_step_line_items.sql` - Line items per stage
- `create_workflow_projections.sql` - Workflow-level projections
- `add_link_to_line_items.sql` - URL field for external references
- `20270329210000_workflow_step_line_items_item_date.sql` - Optional `item_date` on line items

**Action Tracking**:
- `create_project_workflow_step_actions.sql` - Action history ledger
- Tracks: started, completed, approved, rejected, reopened

**Rejection Workflow**:
- `add_next_step_rejection_fields.sql` - Cascading rejection notices

### Access Control and RLS

**Master-Assistant System**:
- `create_master_assistants.sql` - Adoption relationships
- `update_customers_rls_for_master_sharing.sql`
- `update_projects_rls_for_master_sharing.sql`
- `update_project_workflows_rls_for_master_sharing.sql`
- `update_project_workflow_steps_rls_for_master_sharing.sql`
- `update_workflow_step_line_items_rls_for_master_sharing.sql`
- `update_workflow_projections_rls_for_master_sharing.sql`

**Master Sharing**:
- `create_master_shares.sql` - Master-to-master sharing

**RLS Optimizations**:
- `20250310120001_optimize_bid_pricing_rls.sql` - can_access_bid_for_pricing for bid_pricing_assignments and bid_count_row_custom_prices
- `optimize_rls_for_master_sharing.sql` - Helper function pattern to prevent timeouts
- `optimize_workflow_step_line_items_rls.sql` - Can access project via step
- `fix_project_workflow_step_actions_rls.sql` - Can access step for action
- `optimize_workflow_templates_rls.sql` - Evaluates auth functions once per query
- `fix_users_rls_for_project_masters.sql` - Prevents recursion with SECURITY DEFINER

**Role-Specific Access**:
- `allow_assistants_access_bids.sql` - Assistants full bids access
- `allow_assistants_insert_customers.sql` - Assistants can create customers
- `allow_assistants_update_customers.sql` (Feb 7, 2026) - Assistants can edit customers
- `allow_masters_see_other_masters.sql` (Feb 7, 2026) - Masters can view other masters for sharing
- `allow_estimators_access_bids.sql` - Estimators full bids access
- `allow_estimators_select_customers.sql` (Feb 4, 2026) - Estimators SELECT/INSERT customers
- `20260212220000_allow_assistants_read_master_shares_for_viewing.sql` (Feb 12, 2026) - Assistants read master_shares
- `20260212230000_allow_viewing_masters_see_sharing_masters.sql` (Feb 12, 2026) - Creator names for shared people
- `20260212240000_allow_estimators_see_masters.sql` (Feb 12, 2026) - Estimators see masters in dropdown
- `verify_projects_rls_for_assistants.sql` - Assistants see all stages
- `fix_cost_estimates_rls_for_assistants.sql` (Feb 7, 2026) - Simplified RLS for cost estimates

**Customer Management**:
- `add_customers_delete_rls.sql` - Masters can delete own customers

**Dashboard Button Visibility**:
- `20260228190000_create_user_dashboard_buttons.sql` (Feb 28, 2026) - User-configurable quick-action buttons (Job, Job Labor, Bid, Project, Part, Assembly, New Prospect); RLS for dev, master_technician, assistant

**User Notes**:
- `20260229000004_add_users_notes.sql` (Feb 29, 2026) - Add `notes` column to users; RLS for dev, master_technician, assistant to UPDATE; People page shows notes after email with edit icon

### Email and Notifications

**Email Templates**:
- `create_email_templates.sql` - Template storage
- `seed_email_templates.sql` - Default templates
- RLS policies use `is_dev()` function

**Notifications**:
- `add_notification_fields_to_workflow_steps.sql` - Stage notification settings
- `create_step_subscriptions.sql` - User notification preferences

### User Management

**Core User System**:
- `create_users_table.sql` - Public users table
- `create_handle_new_user_trigger.sql` - Auto-create public.users record

**People Roster**:
- `create_people_table.sql` - People without user accounts
- `update_people_kind_constraint.sql` (Feb 5, 2026) - Kind enum validation
- `allow_devs_read_all_people.sql` - Devs see all roster entries
- `20260212190000_create_people_labor_jobs.sql` (Feb 12, 2026) - Labor jobs and items tables
- `20260212200000_add_is_fixed_to_people_labor_job_items.sql` (Feb 12, 2026) - Fixed labor hours
- `20260212250000_add_job_number_to_people_labor_jobs.sql` (Feb 12, 2026) - Job number field
- `20260212260000_add_job_date_to_people_labor_jobs.sql` (Feb 12, 2026) - Job date field
- `20260212210000_add_master_shares_to_people.sql` (Feb 12, 2026) - Master shares for people/labor

---

## Migrations by Feature

### Complete Feature Implementation Sequences

#### Bids System (6 tabs)
1. `create_bids.sql` - Core table
2. `create_bids_count_rows.sql` - Counts tab
3. `create_cost_estimates.sql` + `create_cost_estimate_labor_rows.sql` - Cost Estimate tab
4. `create_takeoff_book_*` → `add_takeoff_book_*` - Takeoff tab
5. `create_labor_book_*` → `add_labor_book_*` - Labor book for Cost Estimate
6. `create_price_book_*` + `create_bid_pricing_assignments.sql` - Pricing tab
7. `create_bids_submission_entries.sql` - Submission & Followup tab

#### Materials System (3 tabs)
1. `create_supply_houses.sql` - Vendors
2. `create_material_parts.sql` + `create_material_part_prices.sql` - Price Book tab
3. `create_material_templates.sql` + `create_material_template_items.sql` - Templates tab
4. `create_purchase_orders.sql` + `create_purchase_order_items.sql` - Purchase Orders tab
5. `create_price_history_trigger.sql` - Price tracking
6. Performance functions - Search and sort enhancements

#### Workflow Financial Tracking
1. `add_private_notes_to_workflow_steps.sql` - Private notes
2. `create_workflow_step_line_items.sql` - Line items per stage
3. `create_workflow_projections.sql` - Workflow-level projections
4. `add_link_to_line_items.sql` - External links
5. `add_purchase_order_to_line_items.sql` - PO integration

---

## Migration Best Practices

- **`CREATE OR REPLACE FUNCTION` starts from the newest definition, not the file that created it.** Grep the function name across every migration first (`grep -ln 'FUNCTION public.<name>' supabase/migrations/*.sql`) and copy the latest body; v2.3680 replaced `list_lien_notice_months` from its birth file and silently undid v2.3412's widening on prod for an hour (v2.3683 restored it).

> **There is no staging and no local Supabase stack.** Every migration runs against **prod** (`yewfzhbofbbyvkvtaatw`) while crews use the app, via `supabase db push` ONLY, after the file is on `main` (or in the PR merging right now). Write every migration as if it executes mid-workday — because it does.

### Writing a Migration

1. **Create the file** with `supabase migration new descriptive_name` (never hand-invent timestamps), and number from `origin/main`'s latest file (`git ls-tree origin/main supabase/migrations/ | tail`), not from your branch.

2. **Start with `SET lock_timeout = '3s';`** — mandatory, CI-enforced (`scripts/check-migrations.sh`) for versions after 2026-07-29. Without it, DDL waiting on a lock queues every query behind it and the whole app freezes; with it, the push fails fast and you retry in a quieter moment.

3. **Make it idempotent and additive** — it hits prod, and re-runnable DDL survives drift recovery:
   ```sql
   -- Good: safe to re-apply
   CREATE TABLE IF NOT EXISTS my_table (...);
   ALTER TABLE my_table ADD COLUMN IF NOT EXISTS new_col TEXT;
   CREATE OR REPLACE FUNCTION ...;
   DROP POLICY IF EXISTS my_policy ON my_table;  -- before re-creating it
   ```

4. **CREATE TABLE migrations must end with all four sweep calls** (CI-checked since v2.6572: `scripts/check-migrations.sh` rule 6 fails a migration after `20261106120000` that creates a table and skips any of them):
   ```sql
   SELECT public.apply_read_only_write_blocks();
   SELECT public.apply_read_only_stmt_blocks();
   SELECT public.apply_digital_twin_write_blocks();
   SELECT public.apply_archived_read_blocks();
   ```
   Miss one and the new table is writable by read-only (training-mode) users or by digital twins, or readable by an archived caller (the seal behind the Away note, v2.6572, `20261106120000_archived_seal.sql`: one restrictive `archived_fence` policy for every command, on `storage.objects` too). All four create only what is missing (the stmt trigger since `20260814185815`, the twin fence since `20261005222937`, the archived fence from its first run), so the call locks just the new table. The flip side: a plain rerun never rebuilds what exists. To change a twin-fence allowance (including an existing table gaining a `bid_id` or `cost_estimate_id` column) or the stmt trigger, ship a one-off migration that drops the affected policies or triggers first, then calls the helper.

5. **Check dependencies and existing data**: verify foreign keys/constraints, and handle existing rows when altering populated columns. A second foreign key between two tables is preceded by a client PR that names the key in every embed of the pair (`jobs_ledger!estimates_job_ledger_id_fkey(...)`), because the API refuses an embed that names none from the moment of the push ([v2.9567](./recent-features/v2.9567.md)).

### Applying and Following Up

1. **Apply with `supabase db push`** — only after the file is on `main` (or in the PR merging right now). Never MCP `apply_migration` / `execute_sql` / dashboard SQL editor (see Key Principles above). Sequence with the client deploy when the change is coupled (usually client first).

2. **Update TypeScript types**:
   ```bash
   npm run gen-types:linked
   ```

3. **Verify alignment**: `npm run check:migration-drift`.

4. **Document**: add the entry to this file's Recent Migrations section and to `docs/RECENT_FEATURES.md`.

### Migration Safety

**Safe Operations**:
- Adding nullable columns
- Creating new tables (with the read-only-block footer)
- Adding indexes
- Creating functions
- Adding RLS policies

**Potentially Breaking**:
- Dropping columns/tables
- Changing column types
- Adding NOT NULL to existing columns
- Changing foreign key cascading

**Destructive Operations**:
- Require explicit confirmation
- Document the forward-migration recovery plan
- Consider data export first

---

## Rollback Procedures

**Rollback = a new forward migration.** The history is append-only: never edit or renumber an applied migration (see Key Principles). To undo a change, write a *new* migration that reverses it and apply it the normal way (`supabase db push` after merge).

```bash
# Create the reverting migration
supabase migration new revert_feature_name

# In the file (idempotent, dependency order):
# - DROP TABLE IF EXISTS ... (reverse dependency order)
# - ALTER TABLE ... DROP COLUMN IF EXISTS ...
# - DROP FUNCTION IF EXISTS ...
```

**Example** — `revert_price_book_and_bids_job_type.sql` (Feb 1, 2026):
```sql
-- Drops in dependency order
DROP TABLE IF EXISTS bid_pricing_assignments;
DROP TABLE IF EXISTS price_book_entries;
DROP TABLE IF EXISTS price_book_versions;
ALTER TABLE bids DROP COLUMN IF EXISTS job_type;
```

### Emergency Path (prod down and the fix cannot wait for a merge)

The **only** sanctioned emergency path (per `CLAUDE.md`): apply via Supabase MCP `apply_migration`, then **immediately, in the same session, rename the new ledger row's `version`/`name` to match the repo filename** — otherwise the server-minted timestamp drifts from the repo and `db push` starts refusing. Afterward: merge the identical file to `main`, run `npm run check:migration-drift`, and document the incident here. Do not hand-insert ledger rows or apply via psql/SQL editor — unledgered and hand-ledgered changes are the drift class that forced the 2026-07-04 full ledger rewrite.

---

## Migration Tracking

### Viewing Applied Migrations

**In Supabase Dashboard**:
- Database → Migrations tab
- Shows all applied migrations with timestamps

**Via SQL**:
```sql
SELECT * FROM supabase_migrations.schema_migrations
ORDER BY version DESC;
```

### Checking Migration Status

```bash
# List all migrations and their status
supabase migration list

# Show migration diff
supabase db diff
```

---

## Related Documentation

- [PROJECT_DOCUMENTATION.md - Database Schema](./PROJECT_DOCUMENTATION.md#database-schema)
- [supabase/archive/README.md](../supabase/archive/README.md) - Migration directory readme

---

## Future Migration Planning

### Planned Enhancements

**Performance**:
- Add indexes on frequently queried columns
- Optimize RLS policies with helper functions
- Consider materialized views for complex queries

**Features**:
- Notification scheduling tables
- Document generation metadata
- Bid comparison analytics tables
- Historical reporting tables

**Data Quality**:
- Additional CHECK constraints for business rules
- Computed columns for derived values
- Audit trigger for sensitive operations

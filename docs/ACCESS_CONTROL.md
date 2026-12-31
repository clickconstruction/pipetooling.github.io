# Access Control and Permissions Matrix

---
file: ACCESS_CONTROL.md
type: Reference Matrix
purpose: Complete role-based permissions matrix and access control patterns
audience: Developers, Security Auditors, AI Agents
last_updated: 2026-12-17
estimated_read_time: 15-20 minutes
difficulty: Intermediate

total_roles: 9
tables_with_rls: "~355 (every public table; audited 2026-09-06)"
access_patterns: "Ownership, Adoption, Sharing"

key_sections:
  - name: "User Roles"
    anchor: "#user-roles"
    description: "Detailed breakdown of all 9 roles"
  - name: "Page Access Matrix"
    anchor: "#page-access-matrix"
    description: "Which roles access which pages"
  - name: "Feature Access Matrix"
    anchor: "#feature-access-matrix"
    description: "Feature-level permissions by role"
  - name: "Data Access Patterns"
    anchor: "#data-access-patterns"
    description: "Adoption, sharing, ownership patterns"
  - name: "Permission Summary"
    anchor: "#permission-summary"
    description: "Roles ranked least to most restrictive"
  - name: "RLS Policy Examples"
    anchor: "#rls-policy-examples"
    description: "Sample policies with explanations"
  - name: "Troubleshooting"
    anchor: "#troubleshooting-access-issues"
    description: "Common access issues and fixes"

quick_navigation:
  - "[Role Comparison](#user-roles) - All roles side-by-side"
  - "[Page Access](#page-access-matrix) - Page permissions table"
  - "[Feature Access](#feature-access-matrix) - Feature permissions tables"
  - "[RLS Examples](#rls-policy-examples) - Policy code samples"

related_docs:
  - "[PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) - RLS patterns section"
  - "[GLOSSARY.md](./GLOSSARY.md) - Access control terms"
  - "[AI_CONTEXT.md](./AI_CONTEXT.md) - Access control overview"

when_to_read:
  - Implementing new RLS policies
  - Debugging access/permissions issues
  - Understanding role capabilities
  - Adding new features with access control
  - Security auditing
---

## Table of Contents
1. [Overview](#overview)
2. [User Roles](#user-roles)
3. [Page Access Matrix](#page-access-matrix)
4. [Feature Access Matrix](#feature-access-matrix)
5. [Data Access Patterns](#data-access-patterns)
6. [Special Relationships](#special-relationships)
7. [Permission Summary](#permission-summary)
8. [RLS Policy Examples](#rls-policy-examples)
9. [Troubleshooting Access Issues](#troubleshooting-access-issues)

---

## Overview

Pipetooling implements comprehensive role-based access control (RBAC) using nine distinct user roles, each with specific permissions tailored to their responsibilities.
(The `user_role` PostgreSQL enum also carries the legacy values `owner` and `master` — predecessors of `dev` and `master_technician` — which no active account uses.)

### Nine User Roles
1. **dev** - System administrators with full access
2. **master_technician** - The leaders (master plumbers): project managers and business owners.
   Labelled **Leader** in the app since v2.2976
3. **assistant** - Office support staff.
   Sees every customer, project, job, bid and estimate (one company, v2.2967 — no adoption needed).
   Manages clock cards, hours, crew, contracts, licenses — but **can never read individual pay** (wages, pay stubs;
   DB-enforced since v2.660).
4. **subcontractor** - External workers assigned to specific tasks
5. **helpers** - Field workers with **the same app routing, RLS parity, and Clock/Dispatch service-type rules as subcontractors**;
   scoped via `helpers_service_type_ids` (same semantics as `subcontractor_service_type_ids`)
6. **estimator** - Bid estimation specialists
7. **primary** - Materials and job reports specialist, **scoped to their own work since v2.2174–2177**: bids they are estimator/account manager/creator of, estimates they created or on jobs they are Account Man for, jobs they are Account Man for;
   reports of the jobs they are the account manager of or listed as superintendent on, and the reports they wrote, since v2.7906;
   Jobs page shows the Reports tab only;
   Dashboard with Recent Reports, My Bids and Send task
8. **superintendent** - Run jobs, manage subcontractors, draft bids (assigned projects only — DB-enforced on every project surface since v2.2836;
   no People page)
9. **controller** - Bookkeeper/financial controller (v2.662): **acts like an assistant everywhere** (client `isAssistantLike()`, DB `is_assistant()` are assistant-LIKE) **plus dev-level financial visibility** — Payroll tab, wages/pay stubs (`has_payroll_access()`), team labor totals, Job Summary labor/profit, Cost breakdown team labor, and the checklist/roadmap **task cost lens** (`checklist_item_costs` RLS `is_dev() OR is_controller()`, migration 20260824235336 — deliberately narrower than `has_payroll_access()`).
   Not dev admin (no user management, impersonation, backups, deletes).
   Policies and functions that list their roles by hand name the controller wherever they name the assistant (v2.3896–v2.3900, from the audit of 2026-09-27: no permissive policy and no function names `'assistant'` without the controller) — a new one does the same, or calls `is_assistant()`.

**Adding a new role?**
See [ADDING_A_NEW_ROLE.md](./ADDING_A_NEW_ROLE.md) for a step-by-step guide.

### Sample accounts (account flag, not a role) — View as

One real user per imitable role (every role but dev), flagged `users.is_sample` (v2.3606):
`sample-<role>@samples.pipetooling.local`, no phone, no pay config, no schedule.
Hidden from
every roster, picker, Person rail, review deck and notification fan-out exactly as digital twins
are (`isActiveRosterPerson` / `activeUsersQuery` drop the flag, and since v2.5515 the thread's **Hand it to** list and the New lane card's team read, and since v2.5539 the two pickers on Settings → Phone and texts, add the same two predicates, and since v2.5738 every one of them adds `is_walk_tester = false` beside `is_sample = false` (`src/lib/people/walkTesterSweep.test.ts` fails CI on one that does not);
the email dispatch functions
filter `is_sample = false`;
the pay lists take the `roster_people` view's verdict — see
*The roster view* below);
their home is Settings → System → *Digital twins & samples* (v2.3705;
`SampleAccountsCard`, `lib/sampleAccounts.ts`), where a dev makes the missing ones (`create-user`
with `is_sample`, which writes no roster row for them) and opens each sample's desk (**Desk** on the
card) to set its switches like anyone's.
A dev **imitates** one to see the page they are on as that role — the real session,
so RLS answers exactly what that role gets.
Not read-only: a sample's writes are ordinary rows
stamped with its own name.
Two saves no press asks for are held while an imitation is on (v2.8176, `isImpersonationSessionActive()` read at each send): the app activity heartbeat (`bump_user_app_activity`, so the person's last seen time and app time stay their own) and the clock button's salary sync (`syncSalaryClockSessionsUnasked`), and Exit takes the flag off only after the session is the operator's again.
The seen marks a page makes with no press are held the same way (v2.8246), so what is new for the person stays new: `markAnswersSeen` (a tagged note's answers), `markBidRequestsSeen`, `upsertBidNotesReadWatermark`, the plan question answers in `usePlanQuestions`, `legal_firm_intake_seen`, the First look's looked stamp, and the day editor's salary sync on an empty day (`useMyTimeSalaryPrefetch`).
The flag is dev-set only (`users_guard_privileged_columns`).
Imitate itself (v2.3606): lands on the page the operator was on, and Exit returns there.
A session swap that Exit finds refused signs that browser out and lands on the sign-in page, never on the page left while still the person (v2.8241, `leaveViewAs` in `impersonationExit.ts`).
The sign-in page then says why in one line above its form, taken from this tab's storage once (v2.8522, `signInNotice.ts`).
Every imitation is on record before its link exists (v2.6290, `20261101175329_user_imitations.sql`, punch list #230): `login-as-user` writes `user_imitations` (who imitated, whom, when) as the service role and opens no imitation it cannot record, since the session it opens carries the person's own JWT;
a dev alone reads the table (`USING (public.is_dev())`), nobody signed in writes it, `anon` holds nothing, and the three fences cover it.
`gmail-mine` reads it to refuse such a session (*Messages, My email* below).
The app activity heartbeat reads it too (v2.8251, `20261122021600_imitated_session_holds_app_activity.sql`): `bump_user_app_activity()` writes nothing when `session_opened_by_imitation()` says the calling session's magic-link sign-in falls from 1 minute before an imitation of the same person to 2 minutes after it, a window of minutes where `gmail-mine` reads back a day, since a wrong hold here would cost a person their own activity.
The four seen marks that are functions read it too (v2.8459, `20261124084500_imitated_session_holds_seen_marks.sql`): `job_note_tags_seen()`, `task_note_tags_seen()` and `bid_mark_requests_seen()` mark nothing and answer 0 for such a session, and `legal_firm_intake_seen()` stamps nothing after its own office check, while a press made in View as still saves as that person.
The door (v2.3608;
the Settings rail's chip and `/settings#view-as` since v2.4041, not the gear menu): **View as…** (dev only, `ViewAsPanel`) — the Roles list backed by the samples with their switch chips, and a People search;
guide *see the app as a role or as a person*.

### The lens's sealed frame (no account, no session) — v2.5960

A frame the lens names (punch list #194;
[GLOSSARY](./GLOSSARY.md), *The lens's sealed frame*) is
not a sign-in.
Its storage is memory seeded with an invented person's session, signed by nobody,
so the real server would refuse it.
Its requests to the Supabase address never leave the page:
the invented world answers them, and its writes vanish on reload.
A frame a sealed screen opens
inside itself (What customers see's previews) is named before it loads and boots sealed too
(v2.6013, punch list #202);
on a customer's sample page its edge-function calls go out as the
anonymous customer's, on the sample token and with no token the frame holds.
The name is a soft gate, not a
lock.
Anyone who names a window sees the invented world, which holds no real row and no secret, so
no role check guards the seal itself.
The Settings tab that names the frames, What everyone sees, is
dev only: `r === 'dev'` in `settingsGroups.ts` and the render gate in `Settings.tsx`.
Its **Who, outside** frames (v2.5970) are not sealed: a customer's page answers from its sample token through the real functions, as What customers see's frames do.

### The walk tester (account flag, not a role) — v2.5727

One hidden account, `walk-tester@walk.pipetooling.local` (*ZZ Walk tester*), role assistant, flagged `users.is_walk_tester` and in training mode (`read_only`), made by the walk kit's `walk` function (punch list #142) and kept between walks: it signs in through `dev-login` (the one account besides a dev and a digital twin that door admits, v2.6652) and presses the Messages loop's three sends at the kit's own address and number, and nothing else (training mode blocks every other write).
Hidden exactly as a sample is: `roster_people`'s two rollups leave it out and `account_kind` says `tester`;
`isActiveRosterPerson` and `REAL_ACCOUNT` drop the flag (`rosterRulePin.test.ts` pins the three);
and a restrictive SELECT policy on `users` (`users_walk_tester_hidden`) shows its row to itself and to devs alone, the floor under every picker.
The flag is the kit's alone (`users_guard_privileged_columns`).
Since v2.5738 every client picker that leaves a sample out leaves the tester out too (`walkTesterSweep.test.ts`), `gmail-sync`'s staff read does the same, and Settings → System → Digital twins & samples shows one read-only line, *Walk tester · training mode · last walk <day>* (the kit's `madeAt` while a kit stands, else the account's last sign-in), or *No walk tester yet*: a hidden account with send rights is never invisible to the owner.
**Its three doors** (v2.5729, `src/lib/walk/kitDoor.ts`): `send-estimate-to-customer`, `quo-send` and `messages-email` read the caller's flags and let the tester through only while a kit exists and the target is the kit's — its estimate at its address, or one of its two channels on its contact (*The walk tester sends to the walk kit only.*);
Job Mode and a file on an email refuse it.
The same read gives the estimate door the account check it never had: a sample, a twin or any other training account cannot send an estimate.

### Supervision (account switch, not a role) — v2.3611

`users.needs_supervision` — **true by default for every helper and sub**, false when the office decides they can run a job;
every other role false (meaningless: office roles and superintendents are not field labour, masters supervise by definition).
Set from People → Users (the Account lens's checkbox and the row menu) and the Person desk by **dev, master, assistant** (`users_guard_privileged_columns`;
never one's own row).
Read, never written, by everything else: **a job-day is covered when someone listed or clocked on it does not need supervision** (`src/lib/people/supervision.ts` — `isSupervisor`, `supervisorsOf`, `coverage`).
Who's where marks every such head *SUP* and an uncovered job or crew *unsupervised*;
Schedule dispatch marks an unsupervised block on the card and in the Add / Edit block modal (v2.3612, a warning, never a refusal);
the Dashboard's **My crew** section (v2.3613, `get_supervised_days_payload` — SECURITY DEFINER, the one window the rule opens on a sub's or helper's sessions: job-days the caller supervised, read-only, no wages) gives supervisors their reports owed and their crew's hours;
the same section's **Rate my crew** (v2.3614) writes `team_member_reviews` rows with `source = 'supervisor'` — INSERT / UPDATE gated in RLS by `supervised_days_with(subject, month) >= 1` (a job-day shared while able to run one), readable by prospects staff beside the office lane;
the last PR (v2.3616) retired the Team leads list: My Team's roster is the crew the viewer supervised this week, the approve controls stay with dev, pay-approved masters and the office, and the modal, the desk's team section and the lifecycle's leader items are gone;
the frozen table and its RLS branches drop in a later release.

`users.charge_standing` (v2.6441, punch list #254) — master · tech · helper · none: what the person counts as when a crew's hour is priced for a customer.
A plain profile field, not a privilege: `users_guard_privileged_columns` does not name it, so the users update policy would admit dev, master, assistant and controller;
the screens let a dev set it, on the person's desk under Access as **Charged as** (`canEditAccount`) and, since v2.6461, for everyone at once in Settings → Jobs, bills and liens → Rates charged by crew → **Who counts as what**, a card only a dev sees (`SettingsJobsTab` renders for dev alone), read-only while that dev views as someone.
It changes no access, only what the rate card prices a day at.
**The screens that price a job's charges read it through `charge_standings()`** (v2.6490, `20261104133000_charge_standings.sql`): one `SECURITY DEFINER` read of `id, name, charge_standing, archived_at` for every login, people who left included, gated as `job_charge_adjustments` is — `is_dev() OR has_payroll_access()` — and refused (`42501`) outside it, never answered with no rows.
The Job Summary's Charges and Premium columns, the Charges window and the charged hours statement all read it, so a person who left prices the same for a dev, the controller and a pay-approved master;
the users select policy (`archived_at IS NULL OR is_dev()`) had shown the archived login to the dev alone, and the controller's Job Summary priced the same job lower by that person's days and called them loginless.
A master not pay-approved sees the column unpriced with the reason.

`job_charge_adjustments` (v2.6445, punch list #254) — the office's adjustments on a job's charges, read and written by `has_payroll_access()` (a dev, the controller, a pay-approved master), the roles that see a job's profit on the Job Summary;
INSERT with `made_by = auth.uid()`, UPDATE for the revert stamp, no DELETE;
the three fences.
The Charges window shows read-only to anyone else who can open the Job Summary.
A charged hours statement (v2.6446, punch list #251, `hours_statements.basis = 'charged'`) carries `with_pay = false` and takes the hours statement's own gate, `can_touch_hours_statement(false)`: a dev or the controller, as v2.6450 draws it.
`job_charge_statements` (v2.6447, punch list #254, PR 2) — the saved Statements of charges, read, inserted (with `prepared_by = auth.uid()`) and updated through `can_touch_hours_statement(false)` — a dev or the controller, the hours statement's own gate as v2.6450 draws it;
the customer copy carries no pay, but the paper is the office's;
DELETE only while a row is a draft;
the three fences.
The Statements of charges section and its window show to the same set (`canMakeHoursStatement`).

### Digital twins (account flag, not a role)

Agent-operated accounts flagged `users.is_digital_twin` (v2.2426;
estimator role only for
now — [DIGITAL_TWINS_PLAN.md](./DIGITAL_TWINS_PLAN.md)).
Two account-level mechanisms ride
on top of the normal role permissions:

- **Training mode** (`users.read_only`) — the tester rung: full role visibility, zero writes.
  Two writes are let through, each its own open row and nothing else: a clock punch (`clock_sessions`) and, since v2.7666, a note to the dev (`help_feedback`, punch list #380), each by a row guard in place of the statement trigger.
  Since v2.8941 (finding 536, `docs/migrations/20261129170223_storage_training_fence.md`) the zero holds for files too: `storage.objects`, which the public schema's sweep leaves out, carries `read_only_users_cannot_insert`, `_update` and `_delete` as restrictive policies for the signed-in role, so a training account adds, replaces and removes no file in any bucket and still reads and downloads, and the service role's writes are untouched.
- **The twin write-fence** (v2.2428, `apply_digital_twin_write_blocks()`): restrictive
  policies on every RLS-enabled table, `(NOT is_digital_twin()) OR (<allowance>)` — a no-op
  for every real user.
  Twins may write only bids they **created or are the assigned
  estimator on** (+ bid-child tables detected by their `bid_id` column, + bid-scoped
  `price_book_entries`, + `help_feedback` INSERT for bug reports).
  Everything else is
  read-only for twins;
  humans can always read AND edit twin work (the review workflow).
  Every CREATE TABLE migration reruns the applier.
  Since v2.4604 it only creates missing
  fence policies (the rerun locks just the new table), so changing an allowance takes a
  one-off migration that drops the affected policies first.

### Database agent roles (Postgres roles, not app roles)

Two `LOGIN NOINHERIT` roles exist for AI agents that write records rather than code.
They are not `users.role` values, never appear in the app, and hold no session (`auth.uid()` is NULL for them).
Each is scoped to one job and one validated SECURITY DEFINER entrypoint;
RLS binds them like any other role, and neither can write a table directly.

| Role | Since | Reads (SELECT + a `<role> reads <table>` policy each) | Writes | Contract |
|---|---|---|---|---|
| **`hr_agent`** | v2.2232, `20260824141540` | `people`, `person_files`, `person_file_entries`, `person_file_revisions`, `person_file_attachments`, `person_reports` | `hr_agent_write(jsonb)` — append entries (append-only by policy), rewrite summary/narrative; direct INSERT on entries/attachments, UPDATE on `person_files`/`person_reports` | [`HR_FILES.md`](./HR_FILES.md) |
| **`cost_agent`** | v2.3196, `20260909161532` | `cost_batches`, `cost_batch_ops`, `mercury_transactions`, `mercury_transaction_job_allocations`, `jobs_ledger`, `jobs_ledger_payments`, `jobs_ledger_invoices`, `jobs_ledger_materials`, `jobs_ledger_thread_notes`, `supply_houses`, `supply_house_invoices`, `supply_house_invoice_job_allocations`, `clock_sessions`, `users`, `people`, `customers` | **None directly.** `cost_batch_apply(jsonb, boolean)` / `cost_batch_revert(uuid, text)` only — five op types, before-image audit, one-shot revert; payments tables unreachable | [`COST_BATCHES.md`](./COST_BATCHES.md) |

Credentials: created without a password by the migration;
set out-of-band (`ALTER ROLE <role> WITH LOGIN PASSWORD '…'`) and kept only in `.env.local` (`HR_AGENT_DB_PASSWORD`, `COST_AGENT_DB_PASSWORD`).
Connect via the session pooler as `<role>.yewfzhbofbbyvkvtaatw`.
Revoking access is `ALTER ROLE <role> NOLOGIN`.
Read-only (training) mode does not apply to them (no session), but every RPC they call still runs the statement/row blocks — which are no-ops without a session — so the guardrails for these roles are the RPC validations and the policy absences, not training mode.
Since v2.5040 neither role holds `PUBLIC`'s EXECUTE.
Each is granted, by name, the policy helpers its reads and writes evaluate:
- `cost_agent`: `is_primary()` and `primary_can_access_job(uuid)`
- `hr_agent`: `is_dev()`, `is_digital_twin()` and `is_read_only()`

A new policy on their tables that calls another helper grants it to them too.

### Dev MCP keys (a dev's agent reads as the dev — no new role)

`dev-mcp` (v2.3640, [`docs/dev-mcp/README.md`](./dev-mcp/README.md)) adds **no role and no policy on business tables**: a key in `dev_mcp_credentials` resolves to a `users` row that must be an active `dev`, the function mints that person's own session, and every read is a GET against the app's API under that session — RLS and `auth.uid()` checks decide what comes back, and PostgREST's read-only GET transaction refuses writes.
Since v2.8432 `check_query_plan` reads the plan of a fixed statement through `dev_query_plan` over that GET door: `SECURITY INVOKER`, so the plan is the dev's own under RLS, open to a dev alone (`is_dev()`), with no SQL taken from the caller, no new role and no new policy.
The one write path (v2.3722) is one hundred and sixty-two verbs, fifty-eight of them POSTing one of twenty-five named RPCs as the dev, twenty-four of them dev-gated and one the app's own `trip_save` (one hundred and sixty-two since v2.9736, one hundred and sixty since v2.9502, one hundred and fifty-eight since v2.9444, one hundred and fifty-six since v2.8257, one hundred and fifty-four since v2.8052, whose statement pair calls the `sub-statement` function as the dev, which reads under the papers window's own RLS and registers through `mint_sub_paper`'s office gate, with no new role and no new policy;
Since v2.8257 `plan_paper_words` → `apply_paper_words` load a paper's words as a draft, with no RPC: a builder's draft or one new Contract Book entry, written as the dev under each table's own RLS, never a publish and never a change to an entry that exists.
Since v2.9444 `plan_job_team` → `apply_job_team` add people to a job's team and take people off it, with no RPC: the rows of `jobs_ledger_team_members`, written as the dev under the table's own insert and delete policies, the write Edit Job's Team row makes, with no new role and no new policy.
Since v2.9736 `plan_claim_by_hand` → `apply_claim_by_hand` set or clear a job's lien claim by hand, with no RPC: the job's one `job_lien_claim_corrections` row, written as the dev under the table's own office policies, the row the Lien desk's claim box saves, with no new role and no new policy.
Since v2.9502 `plan_change_order` → `apply_change_order` make a change order draft on a bid, with no RPC: one `estimates` row, written as the dev under the table's own insert policy, the row the Change order tab's Create draft inserts, with no new role and no new policy.
one hundred and fifty-two since v2.8000, whose standing pair POSTs `dev_engagement_write`, the one door of `person_engagements`, which takes a dev alone and is the door Standing… on People → HR writes through, with no new role and no new policy;
one hundred and fifty since v2.7987, whose `drop_kept_plan` POSTs `dev_kept_plan_decide` and whose kept plans POST `dev_kept_plan_keep`, the two doors of `dev_seat_kept_plans`, each taking a dev alone, with no new role and no new policy;
one hundred and forty-nine since v2.7976, whose case pair POSTs `dev_case_write`, the door the Case view on People → HR writes a case's items and log through, which takes a dev alone, with no new role and no new policy;
one hundred and forty-seven since v2.7974, whose seat pair is `ct-bridge` and `tt-bridge` called as the dev, each a devs-only door, and the Digital twins panel's own update of `counttooling_user_id` on a twin's `users` row under the table's dev update policy, with no new role and no new policy;
one hundred and forty-five since v2.7970, whose archive pair is the Digital twins panel's own update of `revoked_at` on a twin's live `twin_credentials` rows under the table's dev-only RLS and then `archive-user` or `restore-user` called as the dev, each keeping its own role check, and whose rounds pair is the Rounds card's own `robot_rounds_stop`, which takes a dev or the master, with no new role and no new policy;
one hundred and forty-one since v2.7958, whose price matrix pair is the Price it with the robot window's own insert on `bid_price_matrix_requests` and its Take it back, under that table's pricing-sharers RLS, with no new role and no new policy;
one hundred and thirty-nine since v2.7909, whose receipt take-off is the receipt press's own update of `sends` on the filed affidavit's `job_lien_filings` row under the table's own update policy, never the day served, with the file then sent to Drive's trash through `drive-link`'s own trash door, no new role and no new policy;
one hundred and thirty-seven since v2.7939, whose robot book pair is the Pricing tab's own update of an entry's prices on `price_book_entries` under that table's RLS, held to an entry of a book that is `is_robot` with no bid, with no new role and no new policy;
one hundred and thirty-five since v2.7934, whose calibration standard pair is the Digital twins panel's own update of `calibration_standard` on a person's `users` row under the table's dev update policy, a new standard held to a live person who is not a twin, with no new role and no new policy;
one hundred and thirty-three since v2.7918, whose rung pair is the Digital twins panel's own update of `read_only` on a twin's `users` row under the table's dev update policy, held to a row that is a twin, with no new role and no new policy;
one hundred and thirty-one since v2.7900, whose key revoke is the Digital twins panel's own update of `revoked_at` on the key's `twin_credentials` row under the table's dev-only RLS, with `read_twin_keys` reading that table by a column list that never names `token_hash`, no new role and no new policy;
one hundred and twenty-nine since v2.7879, whose twin pair makes a digital twin through the Digital twins panel's own doors as the dev, `create-user`, `ct-bridge` and `tt-bridge` each holding its own dev gate and the twin flags set under the dev's RLS, with no new role and no new policy;
one hundred and twenty-seven since v2.7823, whose task close is the card's own `task_no_longer_applies` called as the dev, the function's own gate holding (the office or a person the task is given to), with no new role and no new policy;
one hundred and twenty-five since v2.7821, whose pay setup pair is told further down, where this section says *Since v2.7821*;
one hundred and twenty-three since v2.7670, whose trip pair saves a trip whole through `trip_save` under `trips_office()` and the dev's RLS, with no new role and no new policy;
one hundred and twenty-one since v2.7687, whose notice numbers are the Lien desk's own update of `sends` on the notice's `job_lien_filings` row under the dev's RLS, no new role and no new policy;
one hundred and nineteen since v2.7592, whose photo of the spot is the Edit window's own two writes, the picture into the private `task-spot-photos` bucket under `can_write_task_spot_photo` and the task's `spot_photo_path` under the dev's RLS, the file staged first in the dev's own folder of `dev-seat-staging`, no new role and no new policy;
one hundred and seventeen since v2.7589, whose task place is the Edit window's own update of the place columns on `checklist_items`, or on `checklist_tech_tree_group_tasks` for a task from a roadmap, under the dev's RLS, with the address read from `address_geocodes` and never written, no new role and no new policy;
one hundred and fifteen since v2.7584, whose given task is the New task window's own rows on `checklist_items`, its assignee tables, `checklist_instances` and `task_criteria` under the dev's RLS, no new role and no new policy;
one hundred and thirteen since v2.7515, whose served copies are the Lien window's own `served_at` and `sends` on the filing's row under the dev's RLS, no new role and no new policy;
one hundred and eleven since v2.7511, whose recorded lien filing is the Lien window's own `job_lien_filings` row and the desk item's mark under the dev's RLS, with its scan staged in the private `dev-seat-staging` bucket a dev reaches only inside their own folder, `docs/migrations/20261117100000_dev_seat_staging_bucket.md`, no new role;
one hundred and nine since v2.7247, whose affidavit draft is the Lien desk pane's own `job_lien_desk_items` row under the dev's RLS, no new role and no new policy;
one hundred and seven since v2.7241, whose box edit and part rename go through `dev_on_site_rename`, the second `SECURITY INVOKER` wrapper, under the dev's own RLS, `docs/migrations/20261114050000_dev_on_site_rename.md`;
one hundred and three since v2.7229, whose notice recorded by hand is the Lien desk form's own `job_lien_filings` rows and its desk items marked sent under the dev's RLS;
one hundred and one since v2.7206, whose last day of work is the Lien window's own PATCH on `jobs_ledger` under the dev's RLS;
ninety-nine since v2.7154, whose sent paper on a bid goes through the Files window's own doors as the dev (`bid-photos`, `drive-link`, the bid's own row under RLS) with one Drive copy made by the intake service account inside the company's Shared Drive, no new role and no new policy;
the same version's `read_drive_folder` reads Drive through that service account on a read-only token, for a dev's own key alone and never through `view_as`, since the service account sees more than any one person;
ninety-seven since v2.6992, whose bid prices are the Pricing tab's own assignments and custom prices under the dev's RLS, with the tab's own SECURITY INVOKER copy of a shared book, no new role and no new policy;
ninety-five since v2.6976, whose bid labor is the Labor tab's own estimate, labor rows and direct cost lines under the dev's RLS, with no new role and no new policy;
ninety-three since v2.6968, whose bid takeoff is the Takeoffs tab's own lines and quoted costs under the dev's RLS, with no new role and no new policy;
ninety-one since v2.6950, whose property record pair writes the record's own row on `customer_addresses` under the dev's RLS;
eighty-nine since v2.6967, whose bid counts are the Count Sheet's own rows under the dev's RLS, with no new role and no new policy;
eighty-seven since v2.6944, whose sub labor pairs write a sheet, its lines and its payments under the Sub Labor screens' own RLS, with no new role and no new policy;
eighty-three since v2.6945, whose bid update is Edit Bid's own PATCH on `bids` under the dev's RLS, with no new role and no new policy;
eighty-one since v2.6940, whose payment and combine pairs go through the screens' own RPCs and rows under the dev's RLS, with no new role and no new policy;
v2.6844's `dev_theme_review_write` keeps proposed theme marks and takes marks off with a reason, `docs/migrations/20261110100000_dev_theme_review_write.md`;
v2.6808's `dev_on_site_move_job` moves a whole job's Materials on site onto another job, `docs/migrations/20261109160000_on_site_move_job.md`;
v2.6682's `dev_legal_event_write` records what already happened on a legal matter through #167's `legal_event_add`;
with v2.6367's eight on-site verbs over `dev_on_site_write`, the one SECURITY INVOKER wrapper, and v2.6426's evidence pair over `dev_person_evidence_write`;
outside that count, v2.6430's report pair `plan_person_report` / `apply_person_report` POSTs the HR queue's own `file_person_report` / `dismiss_person_report` of `20260824170000`, gated `is_dev()` or `hr_agent`, after the seat's own read of the report;
and v2.6582's matter pair `plan_matter_open_person` / `apply_matter_open_person` POSTs the HR file's own `legal_person_matter_open` of `20261105220000`, devs only, after the seat's read of the person and of any matter standing on them) — `cost_batch_apply` / `cost_batch_revert`, `dev_clock_session_write` (clock sessions — the start and the end, the description, the job, the approval — op by op with a dry run, `20261103050000`;
the typed-hours second look and the approval guard hold inside it, and the same migration lets a dev through `approve_clock_sessions` and `recompute_people_hours_after_session_edit`, which read payroll access or an assistant before), `dev_hr_entry_write` (a dry-run wrapper over `hr_agent_write`, `20260922102017`, which names the dev as author), `dev_person_doc_write` (v2.6608, `20261107013000`, devs only, a definer: the summary or the narrative on `person_files` rewritten whole or by section against its own headings, `expect_updated_at` refusing a write over a version saved since, the dev named as author and the archive trigger keeping the prior version — the People → HR editor's Save since v2.6610;
since v2.6613, `20261107040000`, also a named document on `documents` (`person_documents` until v2.6716) by `doc_id` or a new `title`, with `counsel_only` and `archive`), `dev_legal_narrative_write` (v2.4814, a dry-run wrapper over `legal_set_narrative`, `20261007235000`) and `dev_legal_plan_write` (v2.5800, a dry-run wrapper over `legal_plan_add` / `legal_plan_update` / `legal_plan_mark_done`, `20261023195135`) and `dev_legal_document_write` (v2.6004, `20261028010000`, a document onto a matter's Evidence tab: `apply_matter_document` first puts the one object into the private `legal-matter-documents` bucket under `<matter_id>/<id>-<name>` as the dev, which the office cohort's storage policy decides, and the definer refuses the row unless that object is there), `dev_legal_gap_answer_write` (v2.6005, `20261028120000`, one line the attorney reads instead of a packet gap, over `legal_answer_gap` / `legal_clear_gap_answer`), `dev_history_entry_write` (v2.6044, `20261029130000`, a History line on a development as a named robot, `via = 'mcp'`), `dev_legal_statement_write` (v2.6244, `20261031190000`, a sworn statement or an unsworn declaration drafted onto a matter's Timeline), `dev_person_evidence_write` (v2.6426, `20261103060000`;
since v2.6554 with `counsel_only`, a record the seat itself can never read back: every call the seat makes carries `X-Dev-Seat`, and migration `20261106020000`'s restrictive policies on `person_file_evidence` and `person_file_attachments` refuse it such a record and its files, as the agent's attachments policy does for `hr_agent` — a header, not a second password;
a dev signed in reads the row — a piece of evidence on a person's HR file — the record and its files: `apply_person_evidence` first puts each file into the private `hr-files` bucket under `<person>/evidence/<record>/<file>-<name>` as the dev, which the bucket's dev-only policy decides, and the definer refuses the rows unless every object is there;
the dev named as author, append-only like the panel), `dev_hours_statement_write` (v2.6414, `20261103003000`, a signed hours statement made from the server's snapshot with the dev as preparer, marked sent, or its signed PDF filed onto a matter through `dev_legal_document_write`), `dev_person_license_write` (v2.6475, `20261103180000`, devs only (`is_dev()`): a `person_licenses` row added or updated, never deleted;
a later date clears `expiry_dispatch_notified_at`, and it asks `notify_dispatch_license_expiry_if_needed` as the Licenses tab's Save does), `dev_theme_marks_write` (v2.6552, `20261106010000`, devs only: themes from the catalog marked on HR entries, evidence records and a matter's documents and events as the dev, kept or proposed, through the dev-only `legal_theme_marks` table and its trigger) and `dev_bid_write` (v2.6183, `20261030210000`, devs only: `create` inserts a bid as the dev and `set_bid_number_if_empty` numbers it;
`file_plans`, v2.6185, writes `bids.plans_link` and a `bid_plan_sets` row after the seat has filed the PDF into the Shared Drive as the intake service account) — plan first, then apply quoting the plan's hash;
never through `view_as`, and training mode blocks them inside the definer.
Since v2.6792 (punch list #260's seat door) six of the verbs reach the account functions themselves, as the dev's own session, so each function's dev gate decides as it does for the desk: `plan_account` / `apply_account` call `add_worker` (the roster's own RPC — a dev, a master, an assistant or the controller), `invite-user` and `create-user` (dev only: *Create users*), patch `users.name` / `role` / `title` / `phone` under `users_guard_privileged_columns` (a role change is a dev's) and `change-user-email` (dev only);
`plan_login` / `apply_login` call `create-user` with `user_id`, `send-sign-in-email` and `detach-login` (dev only, the attach and detach doors' own refusals: never a sample, a twin, an archived person or the caller's own login);
`plan_password_reset` / `apply_password_reset` call `set-user-password` (dev only) or the sign-in page's own `resetPasswordForEmail` with the anon client, one send per address per ten minutes, never on the caller's own account.
Since v2.7821 two more make one hundred and twenty-five: `plan_pay_setup` / `apply_pay_setup` call `set_pay_config` (payroll access or the service role, which a dev has;
the function writes its own `pay_admin_events` line), patch `people.start_date` / `end_date`, write `salary_work_schedule_templates` and one more `pay_admin_events` line under the pay desk's own RLS, and call `sync_salary_clock_sessions_for_user_day` and `pay_staff_clear_salary_schedule_by_person_name` as the sheet's Pay & schedule does, with the server's own dev check before all of it and no new gate, role or policy.
`get_login_state` is a dev's alone (refused through `view_as`): the users and people rows are read under the dev's RLS, and the auth account's stamps — `invited_at`, `confirmation_sent_at`, `email_confirmed_at`, `recovery_sent_at`, `last_sign_in_at`, `banned_until` — are read by id as the service role, picked by name and never a hash: the fourth thing the seat uses the service role for.
A password an ask carries is never printed back and reaches `dev_mcp_calls` as `(set, not logged)`.
One verb sits outside that grammar (v2.6187): `mint_twin_setup_code` POSTs `twin-setup` as the dev for a ten-minute, single-use setup code (the function's dev-for-any-twin rule and ten codes per ten minutes;
`twin_setup_codes.created_by` keeps who minted it) and never returns a key.
A dev issues keys **only for themself** — since v2.5899 through `dev_mcp_issue_key(text, text)` (`SECURITY DEFINER`, `20261026190000`: the caller a dev, not a twin, not in training mode, refused in words;
the sha256 stored as before and the key itself in Vault, `secret_id`), the old `insert_own` policy still there for a client ahead of the migration;
devs read and revoke all keys (a revoke or a delete drops the Vault secret by trigger) and read the call log `dev_mcp_calls`, which the function (service role) writes and, since v2.5899, `dev_mcp_reveal_key(uuid)` — the caller's **own live** key back from Vault for the card's **Copy**, another dev's key refused like a missing one, each reveal one `reveal_key` row.
No policy reaches Vault.
Settings → Your account → *Dev MCP keys* is dev-only (the tab is everyone's;
the card renders for devs).
Since v2.6565 the seat also reads **the company's own Gmail**: `search_mail` / `read_mail` read every login of the Workspace as that person under the service account's domain-wide delegation with the read-only scope alone, logged on `dev_mcp_calls` with the query and the accounts;
a mailbox outside the Workspace is refused by name, and the token cannot write ([`DRIVE_INTAKE_SETUP.md`](./DRIVE_INTAKE_SETUP.md) → Domain-wide delegation).
Since v2.6568 the seat files what it finds, plan first and apply quoting the hash, never through `view_as`: a file off a mail onto a job's Drive folder through `drive-link`'s `put` as the dev (the Documents tab's own door;
`where` top · plans · pictures · sent · photos), or onto a person's HR file or a matter's Evidence tab through the evidence and document verbs' own plan, hash and refusals (`plan_mail_file` / `apply_mail_file`);
and a whole conversation onto a job's Activity and notes through `gmail-mine`'s own `tag` as the login whose box it is (`plan_mail_tag` / `apply_mail_tag`, the seat door under *Messages, My email*), so every line lands under the same policies the person's press writes under;
since v2.6715 the same verbs land a conversation on a person's HR file instead, one dated `person_file_entries` row per mail with its Gmail id, which `gmail-mine` writes in the name of the dev who tagged, a door the seat's alone;
and since v2.7022 the seat takes a conversation back off its job through `gmail-mine`'s own `untag` as that login (`plan_mail_untag` / `apply_mail_untag`), for a tag the seat made and no other: `gmail-mine` asks `dev_mcp_calls` for an ok `apply_mail_tag` that put the conversation on the job it is on and refuses any other, so a person's own tag stays theirs to untag.

### Access Control Mechanisms
- **Frontend**: Page-level routing restrictions with redirects
- **Backend**: Row Level Security (RLS) policies on all tables
- **Database**: Foreign key relationships enforce data ownership
- **Edge Functions**: Role validation before privileged operations

### Dashboard view — Short or Full per person (v2.7466, `20261117030000_dashboard_view.sql`, punch list #365)

`users.dashboard_view` (`short`, `full`, NULL for full) is written only through **`set_dashboard_view(p_user_id, p_view)`** (SECURITY DEFINER): the leader, a dev and the assistant (`is_master_or_dev()` or `is_assistant()`) for anyone on the People desk, and, since v2.7749 (`20261118070000_dashboard_view_superintendent.sql`, punch list #384), a person for his own row in Settings (`p_user_id = auth.uid()`).
A training account or a twin is refused in words, and so is a target account that is not a `master_technician`, a `dev` or, since v2.7749, a `superintendent`: those three roles take a view (`DASHBOARD_VIEW_ROLES`, and `canSetDashboardView` is the client's copy of who presses a row).
A person reads their own row and the office reads the desk's;
no new policy.
The controller sees the desk's section and presses nothing.

The office's **Waiting on** card (v2.7568, punch list #365, PR 2) is drawn for the assistant and the controller alone (`canSeeWaitingOnLeader`).
It adds no policy and no function: the waivers, the tagged notes and the line budgets are read under the office's own row-level security, and its **Remind** is `notify-lien-approval`, whose gate is the office roles.

The Dashboard's **My numbers** card (v2.9657, punch list #506) is drawn for every role but a helper and a subcontractor (`canHaveMyNumbers`), and lists a number only for a seat whose door opens the number's page (`myNumbersFor` in `lib/dashboard/myNumbers.ts`).
Each door is the page's own: `isStagesOfficeRole` for the Pipeline's two, `canOpenMessages`, `canOpenGcProjects`, `isOwnerOrDev` for the Bridge, People's Hours rule with the pay approval list (`opensPeopleHours`), and for Bids sent (v2.9661) the Bid Board's Health rule, every Bids role but a primary and a superintendent (`opensBidBoardHealth`).
It adds no policy and no function: a tile reads what its page reads under the viewer's own row-level security, and a person's picks are their own rows of `user_dashboard_buttons`.
**Change** (v2.9665) writes those rows under the table's own policy, *Users manage own dashboard buttons*, so a person changes their own picks and no other's, and the sheet lists only what `myNumbersFor` opens to the seat.
So a superintendent and a primary have no card today, since no listed page opens to them.

### My finish date — a person's word on when a job finishes (v2.7807, `20261118110000_job_finish_calls.sql`, punch list #396)

- **`job_finish_calls`** (`docs/migrations/20261118110000_job_finish_calls.md`): one row a saying, never changed.
  A person **writes** his own row on a job he can read, and **reads** his own rows.
  Anyone who can read the job reads what was said on it.
  Both rules ask `jobs_ledger` under the caller's own row-level security, so the table adds no rule about who is on a job.
- `authenticated` holds `SELECT` and `INSERT` alone, so nobody signed in changes or deletes a saying, and `anon` holds no grant.
- It moves neither the planned finish nor the score: no function reads it.
- The read-only blocks, the twin fence and the archived seal stand on the table.

### GC projects — New project, the plans, the questions and the scope book (door 1, v2.4832, `20261008003000_gc_door_1_new_project_team.sql`)

GC mode's first door.
**Who:** `gc_office_team()` — dev · master · assistant · controller · estimator, named in it since door 2 (the same answer as `is_office_or_estimator()`, which door 1 called) — and its client copy `GC_OFFICE_TEAM` / `canOpenGcProjects` (`src/lib/gc/access.ts`;
`access.test.ts` fails when the two lists differ);
the audience lives in those two places, and since v2.5479 in a third, the edge copy `supabase/functions/_shared/messagesTeams.ts` (`MESSAGES_OFFICE_ROLES`, `MESSAGES_TECH_ROLES`), which `access.test.ts` also holds to the client lists.
**Tables:** the twelve New project tables (`gc_projects`, `gc_trade_packages`, `gc_scope_items`, `gc_scope_exclusions`, `gc_scope_book_saved` / `_edits` / `_merges`, `gc_scope_sets`, `gc_plan_sets`, `gc_plan_set_items`, `gc_plan_questions`, `gc_plan_set_sends`) carry one `<table>_team` policy each, every verb, `(SELECT gc_office_team())`;
`anon` has no grant.
Before door 1 they were dev only.
On `gc_projects`, our terms with the customer (O1's nine columns: the signed day, the retainage and its step, late interest, the late finish, the days to pay, the billing job) are the money team's to change since the Owner Billing door: `gc_projects_owner_terms_guard` refuses anyone outside `gc_money_team()` in words, and the service role passes.
**`projects`:** *GC team sees GC projects* lets the team read a GC project's row (an estimator read none: its `master_user_id` is null).
**Writes:** `gc_create_project` is `SECURITY DEFINER` behind the same gate and refuses a training account and a digital twin in words;
a customer named for the first time is filed under `company_owner_user_id()`.
`gc_issue_plan_set`, `gc_record_question`, `gc_answer_question` and `gc_questions_close_on` are `SECURITY INVOKER`, so the table policies are their gate.
Read-only mode and the twin fence cover all twelve tables.
**Functions:** `gc-drive-access` and `gc-plan-question-email` admit the same five roles from the caller's JWT and refuse a `read_only` account and a twin (they write with the service role).
**Page:** `/gc` (`GcProjects.tsx`) and the **Trades \| GC** switch on Bids show to `canOpenGcProjects`;
estimators reach `/gc` through `estimatorAllowedPaths`.
Superintendents, primaries, subcontractors and helpers see nothing.

Each lane adds to its own line below, never to the paragraph above, so two lanes' changes merge on their own:

- **Schedule:** The schedule's 22 tables (`gc_schedule_*` and `gc_rough_schedules`;
  the door migration's own comment says 23) open to its team since the schedule's PR 10 (v2.5114, `20261021000000_gc_schedule_team_door.sql`): `gc_on_schedule_team(project)` lets in the GC office (`gc_office_team()`) and the job's project manager (`gc_projects.project_manager_user_id`), a what-if copy stays its own person's, and the templates take anyone on a GC job's team (`gc_on_any_schedule_team()`).
  The job's superintendent joins in that one helper at Building's door.
  Their one door on `/gc`, the **Schedule** button on each project's card and its window, takes the office's five roles (`canUseGcSchedule` / `GC_SCHEDULE_TEAM` in `src/lib/gc/access.ts`).
  Since v2.9628 `doors.ts` lists 24 tables at the schedule's door, the newest `gc_company_change_receipts`.
  Eleven of the tables stay append-only by privilege, `gc_company_change_receipts` the eleventh since v2.9628, which no policy can open (`GC_SCHEDULE_APPEND_ONLY` in `src/lib/gc/doors.ts`;
  `doors.test.ts` reads every grant).
  Tell the trades' two writes (the schedule's PR 13a, v2.5173, `20261010110000_gc_schedule_tells.sql`): `gc_schedule_record_tells`, the office's record of who it told, is `SECURITY INVOKER`, and writes `gc_schedule_move_tells`, one of the 22 the team door opens, so the team is its gate since PR 10 (the client's **Tell the trades** still shows to whoever may send a trade email, `canTell`);
  `gc_trade_answer_dates`, a company's answer, is granted to the service role only, for `submit-gc-trade-portal` once it has turned a link into its company (the Portal's P5d).
  A trade's four writes from its portal (the schedule's PR 14a, v2.5196, `20261010160000_gc_schedule_trade_writes.sql`): `gc_trade_say_late`, `gc_trade_keep_day`, `gc_trade_set_crew_count` and `gc_trade_mark_lookahead` are `SECURITY INVOKER` and granted to the service role only, for the same submit function (the Portal's P5d-ii);
  each checks the link's company owns the awarded trade on a job being built.
  `gc_trade_weeks_on_closed_jobs()` (v2.9687, `docs/migrations/20261210202000_gc_trade_weeks_on_closed_jobs.md`) answers each company's verified look-ahead weeks on closed GC jobs, in counts only, to the GC office team alone (`gc_office_team()`).
  It is `SECURITY DEFINER`, and anyone else, an archived account and a digital twin get no row and no error.
  Since v2.9692 `/gc` calls it once for the page (`useTradeRecord`, behind `canOpenGcProjects`) for a likely finish, and no trade's portal reads it.

- **Building:** Building's ten tables (`gc_daily_logs`, `gc_punch_items`, `gc_submittals`, `gc_rfis`, `gc_weekly_reports` and their children, `20261008030000`) stay dev only until Building's door, and so do its windows, the **Daily log**, **Punch list** (U3b-ii, v2.5143), **Submittals** and **RFIs** on a building job's card (`canUseGcBuilding` / `GC_BUILDING_TEAM` in `src/lib/gc/access.ts`;
  `access.test.ts` fails when that list and `doors.ts` disagree).
  The Punch list takes Building's gate alone, with no money gate, so Building's door gives it to the schedule's team while Closeout stays the money team's.
  `gc_punch_items` takes no `DELETE` or `TRUNCATE` from `authenticated` (U3b-i, `20261010049000`): an item added by mistake is taken off by `gc_remove_punch_item` and kept.
  The Daily log's **Weekly report** (U7c, v2.5146) takes the same gate.
  Sent from Click Construction, it goes through `gc-customer-email`, whose `weekly` kind reads the report's `gc_weekly_reports` row with the caller's own JWT instead of the money team's list (U7b), so RLS decides who may send it.
  Building's door decides whether reading that row is still enough to email the customer once the schedule's team can, or whether the gate moves to the insert (the row's `sent_by` is the caller) or to an RPC that locks the row.
  U6a's four draw tables (`gc_draws`, `gc_draw_lines`, `gc_sow_line_reports`, `gc_change_order_trade_sends`, `20261010021000`) are Building's too, and the **Draws** window on a building job's card (U6b, v2.5121) takes `canUseGcBuilding` and `canSeeGcMoney`, so Building's door opens it to the money team only.
  The money team reads the four since O9 (the Owner Billing door, below), so its Money and Bill the customer read every trade's work as a dev's do;
  writing them waits on Building's door.
  Bill day's walk (Messages cut 9, v2.5265, `20261012140000`) is Building's too.
  `gc_superintendent_checks` and `gc_bill_day_nothing` are a dev's to write while it is built, through `gc_record_line_check` and `gc_say_nothing_this_period` (`SECURITY INVOKER`, which refuse a training account, a digital twin and anyone but a dev, in words).
  A tap stays as it went, with no UPDATE or DELETE for `authenticated`.
  The money team reads both tables (`_money_read`) and sets the cut-off, `app_settings.gc_bill_day_cutoff_days`, through `gc_set_bill_day_cutoff` and the key-scoped policy `money_team_update_gc_bill_day_cutoff`.
  The **Closeout** window (U6d, v2.5127) takes the same two gates;
  U6c's presses behind it (`20261010041000`) are `SECURITY INVOKER` on the same tables, and `gc_close_job` writes the office's `gc_projects`, so it names the dev in words while Building is built and Building's door gives it to `gc_money_team()`.
  Its punch list read (`gc_punch_items`) is U1's dev-only table.
  `gc-architect-email` reads a submittal or an RFI as the caller, so the same policies decide who may email it to the architect;
  it refuses a training account and a twin.
  An RFI's **Start a change order** is the money team's even after Building's door: `gc_rfi_change_order` refuses anyone outside `gc_money_team()` in words before the RFI's own policy, and the window shows the button to `canSeeGcMoney`.
  `gc_save_daily_log` is `SECURITY INVOKER`, so those dev policies are its gate, and it refuses a training account and a digital twin in words.
  Our own crew's Pipeline job (U8a, `20261010063000_gc_crew_job.sql`): `gc_trade_packages.job_ledger_id` changes only through `gc_link_crew_job`, a dev's while Building is built, and `gc_trade_packages_crew_job_guard` refuses any other signed-in write to it in words, a dev's too, as the award's guard does.
  `gc_crew_on_site` is `SECURITY DEFINER` and returns counts only, never a name, an hour or pay, so it may read `clock_sessions` past that table's policy: a dev's and never a twin's, which Building's door gives to the schedule's team.
  The percent's reads are the Pipeline's own (`list_job_stage_progress`, `list_latest_report_completion_pct`, `jobs_ledger`), read for a dev and the money team (U8b, v2.5153), so a master's or the controller's Bill the customer reads our crew's percent as a dev's does.

- **New project (money):** Money: decision 2 of the New project plan had kept GC projects to dev · master · controller for the budgets and our fee;
  door 1 shows the trades' budgets to the five roles.

- **Owner Billing (Our number):** **Our number** (general conditions, contingency, fee) lives in `gc_project_money` behind `gc_money_team()` — dev · master · controller — and its client copy `canSeeGcMoney` / `GC_MONEY_TEAM` (`src/lib/gc/access.ts`, `access.test.ts` fails when they differ), since the Board's B5-a (v2.4923, `20261008130000_gc_our_number.sql`);
  an assistant or estimator reads no row and writes none.
  Since B5-c (v2.4930) the client reads and writes only `gc_project_money`: the board reads it for `canSeeGcMoney` alone, **Our number** on a project's card shows to that team, and anyone else's board reads each price as the trades alone (*Trades so far*).
  Since O11b (v2.5158) **Our number** also names the Pipeline job general conditions are spent on (`GcGeneralConditionsJob`), the money team's to name through the same policy.
  Money's margin and Closeout read that job's spend, and since O11a (v2.5177) each crew trade's linked Pipeline job's (`loadOwnWorkCosts`), with labor dollars only for `has_payroll_access()` (dev, the controller and a pay-approved leader).
  For anyone else on the money team, general conditions count at their budget, and the line says why, so a missing wage never reads as a real zero.

- **Board:** B6-a (v2.4934, `20261009140000_gc_award_and_sow.sql`) drops the three old columns from `gc_projects`.
  Its award (`gc_award`, which refuses anyone but a dev in words before any write) and the statement of work (`gc_sows`, `gc_sow_lines`, one `_dev` policy each, with the read-only and twin blocks) are written by a dev only until award's door, the owner's call W;
  `src/lib/gc/doors.ts` lists them.
  The money team reads the statement of work since O9 (the Owner Billing door, below), its ESIGN signer's fields with it as on `person_contract_documents`, and its card on the board shows them read only: **Send to their portal to sign** is for `canUseGcBoardWrites` (`GC_BOARD_WRITE_TEAM`, a dev;
  `access.test.ts` holds it to these two doors).
  The award's three columns on `gc_trade_packages` (`awarded_invite_id`, `awarded_by`, `awarded_on`) change only through `gc_award` since v2.5100 (`20261010025000_gc_award_guard.sql`), though the team policy opens the rest of the row: `gc_trade_packages_award_guard` refuses a signed-in person's plain write in words, a dev's too, and passes `gc_award`'s own write, a key's `ON DELETE SET NULL` and the service role.
  Since v2.8434 (`20261124040000_gc_take_award_back.sql`) `gc_take_award_back` is the one other write that passes the guard, under the same `gc.award_write` flag and behind the same door as `gc_award` (a dev until call W, refused in words before any write).
  A training account, a digital twin and an archived caller are refused there in their own words.
  It deletes the drafted statement of work with the award and refuses one that was sent or signed, or that anything stands on.
  A trade partner company's papers (B6-b-i, `20261010009000_gc_papers.sql`) are `person_contract_documents` rows under that table's own policies (the pay roles: a dev, a leader, an assistant, and the controller through `has_payroll_access()`), stored as `gc-company:<id>` so no person-keyed screen lists one, and since v2.5179 the office team reads their states, and only their states, through `gc_company_paper_states` (`20261010120000`: a company's agreement, W-9 and certificate rows, eight columns, never `form_hints`, the answers' PDF or the signer's details, never a person's paper;
  empty for anyone else;
  Building's door widens it to the schedule's team;
  the board's loader reads it since v2.5192, so an estimator's board has the papers too);
  since v2.7977 an estimator also reads a company's agreement row itself, and still only the states of its W-9 and its certificate (punch list #403, under *Agreements* below);
  `gc_paper_sends`, `gc_send_paper` and `gc_record_company_coi` are a dev's until award's door, and a company's signed agreement, W-9 or certificate keeps its promise through the `gc_company_paper_kept` trigger.
  Since v2.8313 (punch list #403, step 5, `20261123020000_sub_company_ground.sql`) `gc_company_paper` is the office's four roles' (`is_office_staff()`: a dev, a leader, an assistant, the controller), where it was a dev's, so each of them makes a company's copy of a Contract Book entry, and an estimator is still refused.
  The company window's **Documents** tab (B6-b-ii) lists the papers for anyone who opens the window, under those policies, and its **Send a paper** and **Record their insurance** are the Board's writes (`canUseGcBoardWrites`, a dev today), as the four functions are.
  Start (B6-c-i, `20261010061000_gc_start_project.sql`): `gc_start_project` refuses anyone but a dev in words before any write until award's door, though `gc_projects` is the office's table, and refuses a training account and a digital twin first.
  Its window, **Get started** on a won job's card (B6-c-ii), shows to a dev only (`role === 'dev'` in `GcProjects.tsx`, as the schedule it reads is), and so does Start's email to each company awarded on the job (`canSendGcTradeEmail`);
  its **Mark it signed** on our contract with the customer is the money team's as well (`canSeeGcMoney`), since `gc_sign_owner_contract` keeps Our number's price by line.
  Our contract to the customer (B6-d-i, `20261010090000_gc_owner_contract_sends.sql`): `gc_owner_contract_sends` and the private bucket `gc-owner-contracts` are a dev's until award's door and then the money team's (`gc_money_team()`), never award's wider audience, since the price by line is our markup.
  `gc_send_owner_contract` refuses anyone but a dev in words, a training account and a digital twin first.
  Column grants keep people to inserting a send's own columns: nobody signed in updates or deletes a send, and only the service role writes the signer's fields, through `gc_customer_sign_owner_contract` (service role only, for the customer portal's submit once it has turned a link into its customer).
  The shared first sign `gc_owner_contract_keep` is `SECURITY INVOKER`, so RLS and `gc_projects_owner_terms_guard` still decide who signs, and `gc_owner_contract_portal_signed_on` is a definer that answers only the money team.
  The customer's window (B6-d-ii) opens to a dev only (`canUseGcBoardWrites` in `GcProjects.tsx`), and its **Send to sign**, **Remind them** and **Send the new price** need Our number read as well (`canSeeGcMoney` and the board's money shown), since a send goes with the price by line.
  Its money (B2b-v-iii, v2.5207) is read for the money team only (`canSeeGcMoney`), from Owner Billing's tables, which are already theirs, and anyone else's window makes no money call;
  **Open the contract** signs a link only for whoever `gc_owner_contracts_select` lets read the bucket (a dev, `canOpenOwnerContractFile`, which `access.test.ts` pins to the policy).
  The customer signs it in their portal (B6-d-iii-a) through `submit-portal-request`'s kind `gc_owner_contract_sign`, which runs `gc_customer_sign_owner_contract` as the service role for the link's own customer only, never through a `gc` view's link, once the file's SHA-256 and their e-sign consent check out;
  `customer-portal` shows them the price as one number, never by line.
  Our contract's email (B6-d-iii-b, `gc-customer-email` kind `contract`) is the money team's, as every bill's is.
  Its send makes the customer's portal link through the Pipeline's `mint_customer_portal_link`, which takes dev, assistant or master, so award's door gives the send a definer step of its own under the send's gate (board-b6d.md, *For award's door*).
  **We sent our bid**, **We won this** and **We lost this** on the project's head write `gc_projects` through `gc_mark_bid_sent`, `gc_mark_won`, `gc_mark_lost` and `gc_bring_back` (`SECURITY INVOKER`, so the office team;
  no money);
  on the page since door 2 (v2.4937), the office team.

- **Messages (contract clauses):** anyone in the office edits a contract clause, and the owner, a controller or a dev approves it (the owner, 2026-10-12, and himself added in v2.6762, punch list #188 row 30, `20261109005500_dev_gates_settings_doors.sql`): `GC_CLAUSE_EDIT_TEAM` (the office team, `GC_OFFICE_TEAM`) and `GC_CLAUSE_APPROVE_TEAM` (dev · master_technician · controller), with `canEditClause` / `canApproveClause` in `src/lib/gc/access.ts` (v2.5247).
  An office edit waits as a proposal on the approvers' Needs you, and `messages-notify` tells the same three of it since v2.6803 (`CLAUSE_APPROVER_ROLES` in `_shared/messagesTeams.ts`, held to `GC_CLAUSE_APPROVE_TEAM` by `access.test.ts`;
  the owner went untold before);
  a dev's or a controller's own edit publishes at once (`src/lib/contracts/approval.ts`).
  The database's copies (v2.5269, `20261012150000_contract_clauses.sql`): the office team reads `contract_clauses` and `contract_clause_proposals` (`gc_office_team()`, `SELECT` only) and nobody writes them but `edit_clause` (the office), `approve_clause_proposal` and `decline_clause_proposal` (`gc_clause_approve_team()`, dev · controller · the owner), each refusing in words and refusing a twin;
  `contract_paper_clauses()` and `contract_clause_apply()` are granted to no API role;
  a signed copy's `clause_versions` is frozen once written.
  The screens (v2.5285): Settings → **Contracts and clauses** (`settings-clauses`) shows to `GC_CLAUSE_EDIT_TEAM` (`settingsGroups.ts`), where Approve and Decline draw for `GC_CLAUSE_APPROVE_TEAM` only, and the Dashboard's **Contracts** Needs you line (`contract-clauses`, `useClauseNeeds`) reads for a dev or a controller only.
  A statement of work's paper is picked by a dev (`gc_set_sow_paper`, the board-write team until award's door) and our contract's by the money team (`gc_set_owner_contract_paper`), each refusing in words once the copy is signed (v2.5309, `20261013000000_gc_clause_papers.sql`).
  A paper's settings list and its read mark are a dev's or the controller's (v2.8014 and v2.8019, `set_paper_settings`, `mark_paper_read`): **Settings list** and **Mark revision N as read by an attorney** draw for `GC_CLAUSE_APPROVE_TEAM` only, each function refuses an archived account, a digital twin and a training account itself, and nobody signed in writes `settings_def`, the read mark or `revision` by hand (`contract_paper_settings_guard`).
  A clause's Only when is part of its change, so the office proposes it and an approver publishes it, as its words.
  Since v2.8808 **Keep its words as a paper** on a published built paper's card draws for the four office roles alone (`isOfficeRole` in `SettingsClausesTab.tsx`), never an estimator, and the kept entry is one more `contract_template_documents` row written under the caller's own policy (`keptPaperIo.ts`), so no function or policy changed for it.

- **Messages (cut 5's morning reminders):** the owner or a dev sets a step Off, Offers or Sends (`messages_nudge_app_sends_v1`, `'offer'` or `true`, v2.5595;
  `master_or_dev_update_messages_nudge_app_sends`), on each step of Settings → Flows and since v2.5720 on Phone and texts' **Reminders the app offers** card (drawn for the owner and a dev only;
  one setting, one io), and since v2.5627 the homeowner flow's Working, Done and Billed Off or Asks in the same setting (**The app and this move**, which the Pipeline's forward move reads for the office team before it opens Tell the customer);
  the run writes `messages_nudge_last_run_v1` as the service role.

- **Messages (flows):** the office team edits the flows in Settings → Flows (v2.5323): `GC_FLOWS_EDIT_TEAM` (the office team, `GC_OFFICE_TEAM`) and `canEditFlows` in `src/lib/gc/access.ts`, the client copy of the flows tables' `gc_office_team()` policies and `flow_save`'s own check (`20261012120000`, `20261013020000`).
  Nobody outside the office sees the tab.

**Door 2, the Board** (v2.4937, `20261009040000_gc_door_2_board_team.sql`): the Project Board, Trade partners (Add a company;
**New to us**, which anyone on the team may approve, the owner's call), Follow up, the Ask window, Compare quotes and carry, the bid outcome strip, the bid tabs and the company window open to the same five roles.
B1's eight tables (`gc_companies`, `gc_company_people`, `gc_company_vetting_forms`, `gc_invites`, `gc_quotes`, `gc_company_contacts`, `gc_trade_promises`, `gc_trade_promise_moves`) and B5-a's `gc_bid_tabs` and `gc_bid_tab_views` carry one `<table>_team` policy each on `gc_office_team()`.
Since v2.8792 (`20261128213100_gc_companies_no_direct_delete.sql`, punch list #449) `gc_companies` carries three in its place, `gc_companies_team_select`, `gc_companies_team_insert` and `gc_companies_team_update`, and the signed-in role holds no DELETE or TRUNCATE on it, so a company leaves the bench through `gc_remove_bench_company` alone.
Since v2.8747 (`20261127165916_gc_bench_one_hold.sql`, punch list #443, finding 338) the hold that keeps a company on the bench is one function, `gc_bench_company_hold`, executable by nobody and called by `gc_remove_bench_company`, and `gc_bench_holds()` reads one row a company with its hold for the office team alone, a training account reading it and a helper, a digital twin and an archived caller reading no row.
Their functions (`gc_add_company`, `gc_vet_company`, `gc_invite_companies`, `gc_office_decline`, `gc_record_promise`, `gc_keep_promise`, `gc_keep_promises`) are `SECURITY INVOKER`, so the policies are their gate (`gc_remove_bench_company`, v2.6749, punch list #153, is the one `SECURITY DEFINER` beside them: `gc_office_team()` in its body, a training account, a digital twin and an archived caller refused first, and any history on the company refused in words);
`gc_take_ask_back` (v2.8440, `20261124050000_gc_take_ask_back.sql`) is the second `SECURITY DEFINER` beside them, behind the same `gc_office_team()` with the same three refused first, since it reads `gc_trade_messages` and `gc_sows`, whose policies are a dev's;
it deletes an ask the company never heard about and writes `gc_asks_taken_back`, which the office team reads and nobody writes by hand (one `FOR SELECT` policy, the write grants revoked, the four fences);
since v2.8490 (`20261124100000_gc_ask_taken_back_answer.sql`) the same function, behind the same door, closes an ask the company did hear about as ours (`declined_why = 'withdrawn'`) and writes one line on the company's call log, and the trade's own lock `gc_trade_ask` (the service role's) refuses a write on such an ask with the key `tookBack`;
`gc_record_promise` and `gc_keep_promises` are granted to `service_role` too, which only the Portal's functions use after checking the trade's link.
The append-only three (`gc_company_contacts`, `gc_quotes`, `gc_trade_promise_moves`) keep no UPDATE or DELETE privilege, and a customer's call log (`gc_customer_contacts`, v2.5195, `20261010150000`) is the same: the office team's one policy, append only, with who logged it taken from the sign-in (INSERT granted on the line's own six columns only);
since v2.5194 the company window's **Log a contact** adds a line of the company's own (no ask) under the same team policy, and since v2.5215 the Follow up sheet's **I sent it** and **Save the call** write the same lines, a customer's into `gc_customer_contacts` and a day for a paper through `gc_record_promise`, for the same office team.
Its email from Click (v2.5226, kind `nudge` through `gc-trade-email`) is a dev's, `canSendGcTradeEmail` against `GC_TRADE_EMAIL_ROLES`, as every trade email is until the portal's door.
Our number stays the money team's (`canSeeGcMoney`, B5-c).
**Stays dev only:** the trade portal links and messages (`gc_trade_portal_links`, `gc_trade_messages`) and the company window's **Their portal** block, until the trade wave.
The **Money** pill, change orders and Owner Billing's tables opened to the money team with Owner Billing's door (below).
Everyone Follow up waits on is a **GC projects** line on the Dashboard's Needs you for the same office team (v2.4941, `canOpenGcProjects`);
since v2.5187 our contract's sends count there only for the money team, as on the page.

**Every GC table's door** is listed in `src/lib/gc/doors.ts` (office, money or dev, its lane, and for a dev-only table what opens it);
`doors.test.ts` reads the migrations and fails CI when a table is missing there or its policy says another door.


**The Owner Billing door** (v2.4943, `20261009050000_gc_owner_billing_money_team.sql`): change orders, **Money** and **Bill the customer** (its functions since v2.4984, its window since v2.4995) open to the money team, `gc_money_team()` (dev · master · controller) and its client copy `canSeeGcMoney`.
Nothing of it opens to assistants or estimators (Owner Billing's decision 2), but for each paper's non-money half on a customer's page: `customer_portal_papers` (v2.5290, `SECURITY DEFINER`) gives the office team the job, number, description, day and answer of our contract's newest send, each change order sent and each pay application sent, with the customer's first outside open, never a dollar or a token, for the read-back (the lead's call (a), 2026-10-12).
O1's seven tables (`gc_owner_contract_lines`, `gc_change_orders`, `gc_owner_pay_apps`, `gc_owner_pay_app_lines`, `gc_owner_pay_reminders`, `gc_owner_interest_bills`, `gc_owner_acceptances`) carry one `<table>_money` policy each, every verb.
Every Owner Billing function (`gc_sign_owner_contract`, `gc_draft_change_order`, `gc_price_change_order` (v2.5320: the money team prices a draft, refused once it went), `gc_draft_time_extension`, `gc_send_change_order`, `gc_answer_change_order`, `gc_draft_change_order_from_request`, `gc_turn_down_change_request`, `gc_owner_contract_now`, `gc_send_owner_pay_app`, `gc_record_certificate`, `gc_remind_customer_to_pay`, `gc_owner_billing_revenue`, `gc_send_owner_interest_bill`, `gc_record_acceptance`, `gc_card_bill_undo`) is `SECURITY INVOKER`, so the policies are their gate (the portal way of `gc_record_acceptance` and, since v2.5025, of `gc_answer_change_order`, `how = 'portal'`, runs only as the service role: `submit-portal-request`, which checks the portal link's customer).
A bill turned to card (v2.5113) is the customer's own press: `gc_card_bill_begin` and `gc_card_bill_finish` are granted to the service role only, for `gc-card-bill`'s portal door, which checks the portal link's customer and the switch, the `app_settings` row `gc_card_bill_on_v1` that the owner and dev flip through the key-scoped policy `master_or_dev_update_gc_card_bill_on` (O8b, v2.5123;
the row since O8c, v2.5125, replacing the env value;
its undo door holds the money team in its body, `GC_CARD_BILL_UNDO_ROLES`, and refuses a training account and a digital twin), and `gc_owner_billing_revenue` and `gc_owner_contract_now` gain the service role's EXECUTE so finish can lay the revenue.
`gc_owner_card_bills` reads to the money team, which may update only its three undo columns, through `gc_card_bill_undo` (refused in words for a training account, a digital twin and anyone off the money team);
nobody signed in inserts or deletes a row;
the billing job and its bills go in under the Pipeline's own policies, which the money team passes (`is_office_staff()`).
Our emails to the customer and the architect go through `gc-customer-email` (v2.4998), which holds the same team in its body (`GC_CUSTOMER_EMAIL_ROLES` in `_shared/gcCustomerEmails.ts`, held to `GC_MONEY_TEAM` by `access.test.ts`) and refuses a training account and a digital twin.
The Monday money email (v2.5024) is the money team's on both sides: `gc_money_monday_email_requests` takes a row only from `gc_money_team()` for a money-team recipient, reads to the requester, the recipient and dev, and lets the requester or the recipient stop a pending one.
Its payload, `get_gc_money_monday_payload()`, runs for the service role only, and `gc-money-monday-email` checks `MONEY_TEAM` for Preview and the test.
The office's notices (O10a, v2.5137, `20261010060000_gc_office_notices.sql`): `gc_office_notices` reads to the money team and takes no write from anyone signed in (the service role writes each notice before it sends), `get_gc_office_notices_due()` runs for the service role only, and a notice that carries money goes to the project manager only when they are on the money team (else the company's owner);
their switch, `gc_office_notices_on_v1`, is the owner's and dev's to flip through the key-scoped policy `master_or_dev_update_gc_office_notices_on`.
The customer's notice 3 days before a bill is due (O12a, v2.5184, `20261010130000_gc_customer_due_notices.sql`) keeps its rows there too (`pay_soon`), `get_gc_customer_due_notices()` runs for the service role only, and its own switch, `gc_customer_due_notices_on_v1`, is the owner's and dev's through `master_or_dev_update_gc_customer_due_notices_on`.
`gc-office-notices` sends it from the same cron (O12b, v2.5186), its Preview and test with `notices: 'customer'` admit the same money team, and Settings shows its switch to dev and the owner beside the office's.
`gc-office-notices` (O10b, v2.5148) sends them from the cron's secret alone, and its Preview and test admit only the money team, never a training account or a twin;
Settings shows the switch to dev and the owner.
General conditions' Pipeline job (O11b, v2.5151, `20261010080000_gc_general_conditions_job.sql`): our number's `gc_project_money.general_conditions_job_id` names the job they are spent on, the money team's to name through `gc_project_money_team` and its fences, so Money's margin can read what they really cost.
Since O5e (v2.5029) the controller reads pay speeds and promises and records a promise (`get_billed_customer_pay_speeds`, `can_read_payment_promises`, `can_write_payment_promises`).
Since O9 (v2.5133, `20261010050000_gc_money_reads_trades.sql`) the money team reads the trades' money, the seven tables a trade's line bills from: the Board's `gc_sows` and `gc_sow_lines`, Building's `gc_draws`, `gc_draw_lines`, `gc_sow_line_reports` and `gc_change_order_trade_sends`, and the Portal's `gc_back_charges`.
Each carries a `<table>_money_read` policy, `FOR SELECT` on `gc_money_team()`, beside its dev policy, so writing stays a dev's until each lane's door, and every draws function still refuses the controller;
`doors.ts` names the reader (`reads: 'money'`).
So a master's or a controller's Money and Bill the customer read what a dev's do, but for the job's schedule.
Both read it (`loadSchedule`, v2.5005) through `gc_on_schedule_team` since the schedule's PR 10 (v2.5114), so a master or a controller sees the job's real late finish.
Get started's **Mark the contract signed** (B6) is therefore the money team's, and the office sees *Waiting on the contract with the customer*.
The schedule's **Ask for the days** hands a draft to the money team rather than making one.
A sent pay application, its lines, reminders and interest bills keep no UPDATE or DELETE privilege beyond O1's two doors.
**Page:** the **Money** pill and lens, **Change orders · N** and **Bill the customer** on a won job's card and their windows (`?changes=`, `?bill=`) show to `canSeeGcMoney`;
neither window mounts for anyone else.
Bill day's **From the trades** on the lens (Messages cut 9, `?billday=`), its **Bill day · N of 7** pill and line on a building job's card, and Settings → Jobs, bills and liens’ cut-off show to the same team.
Its **Nothing this period** and **Put it back** are a dev's while Bill day is built, and its Draws presses show only to a reader the Draws window opens for.
The daily log's **Claims to check** takes the daily log's gate, a dev's until Building's door, which gives it to the superintendent.
An office screen that needs a change order's non-money half (the schedule, Building, the Portal) reads the view `gc_change_orders_office`, there since v2.5156 (`20261010081000`, the schedule's PR 16b-i): no `cost`, `price` or `pct_done`, its owner's rights behind a `security_barrier`, gated on `gc_office_team()` in its own `WHERE`, read only for `authenticated` (every verb revoked, `SELECT` granted back) and nothing for `anon`.
Its `description` and `schedule_words` are the money team's words, shown as typed.
Since v2.9556 (punch list #491, PR 6) the change orders list on a Development page draws a job's GC desk change orders read only: the money team reads `gc_change_orders` with its price, the rest of the office team reads this view with none, and nobody else is asked for (`gcDeskSeatFor`).
Since v2.9569 (PR 6b) the job window's Bill tab draws the same rows by the same gate, and the read leaves only once the Bill tab shows.
Since Messages cut 4b (v2.5280, `20261012180000_change_orders_from_messages.sql`) the office team drafts a change order from a customer's message: `gc_draft_change_order_from_message` is `SECURITY DEFINER`, holds `gc_office_team()` in its body, refuses a training account and a digital twin in words, and returns only the new order's id and number, never a money column.
The table and every other change-order function stay the money team's, so the money team prices the draft and sends it: `gc_send_change_order_to_sign` (`SECURITY INVOKER`) writes `gc_change_order_sends`, which the money team reads and inserts into (no update or delete;
the signer's fields are the service role's), and its file goes in the private bucket `gc-change-orders`, which the money team reads and adds to (no update or delete, never a training account or a twin).
The office view carries the order's `signer_contact_id` and `source_message_id` since then.
Since v2.9656 (punch list #507, PR 1a, `20261210062159_gc_change_order_holds.sql`) an unsigned change order may hold scope lines: `gc_change_order_holds` keeps the lines, and `gc_change_order_hold_lifts` keeps the one row of a change order the office let start unsigned, with the day, the name and the reason.
Since v2.9672 the Change orders window draws **Let it start** and **Remind the customer** for the GC money team alone: the first calls `gc_let_change_order_start`, which refuses anyone else in words, and the second goes through `gc-customer-email`'s kind `change_order`, whose gate is the money team.
Since v2.9674 the Needs you line for a hold about to stop a crew shows to the GC money team alone (`canSeeGcMoney` in `needsYouSources.ts`), though the office team may read a hold: the line's door and both presses are the money team's.
Since v2.9675 `gc-trade-portal` and `customer-portal` read the two hold tables with the service role and hand a trade only whose move it is and the added work's description for its own held lines, and a customer only the planned day of the work their own sent change order holds.
Since v2.9678 (`20261210131700_gc_crew_job_holds.sql`, punch list #507, PR 3b) `gc_crew_job_holds(job ids)` (SECURITY DEFINER, `authenticated`) answers, for a job the caller may read by `can_read_job_activity(job, false)`, the status and description of each unsigned change order that holds a scope line of the GC trade linked to that job and that the office has not let start, and nothing else of it, a training account reading it and a digital twin and an archived caller reading no row.
Since v2.9723 (`20261213012423_crew_job_holds_own_change_orders.sql`, punch list #507, call 5) the same function answers a second leg under the same four gates: an unsigned change order that names the job (`estimates.contract_job_id`, a draft or a sent one) with a line that adds money, or a field write-up handed to the office and not priced yet, its description without the wizard's *Job* and *Phone* paragraphs.
The money team writes `gc_change_order_holds` and `gc_change_order_hold_lifts` through `gc_change_order_holds_money` and `gc_change_order_hold_lifts_money`, every verb on `gc_money_team()`.
The office team reads both through `gc_change_order_holds_office_read` and `gc_change_order_hold_lifts_office_read`, `FOR SELECT` on `gc_office_team()`, since a hold carries no dollar.
Nobody else signed in reads either, `anon` has no grant, and the four fences apply.
A lift stays as written: `authenticated` has no UPDATE, DELETE or TRUNCATE on `gc_change_order_hold_lifts`.
`gc_draft_change_order` takes the lines in its draft's `holds`, each a scope line of the same job, and is otherwise as it was.
`gc_set_change_order_holds` replaces a change order's held lines while it is a draft or sent, and refuses once it is signed or declined.
`gc_let_change_order_start` keeps the lift once, and refuses a blank reason, a change order that holds no line and one that is signed or declined.
`gc_set_change_order_holds` and `gc_let_change_order_start` are `SECURITY INVOKER`, say their refusal in words to a training account, a digital twin and anyone off the money team, and are granted to `authenticated` alone.
Since v2.9660 the Change orders window keeps the ticks through `gc_set_change_order_holds` for the GC money team alone, and that window and the Schedule read both tables under the policies above.

**Messages, cut 1** (v2.5258, `20261012010000_messages_spine.sql`): `contacts`, `contact_channels`, `contact_jobs` and `messages` are the office team's, `gc_office_team()`, one policy a table (the realtime feed on `messages` and `contacts`, v2.5572, reads the same policies).
Signed in, the team reads them and changes them only through `name_contact`, `tie_message` and `set_default_job` (`SECURITY INVOKER`, so training mode and a twin change nothing);
nobody makes a contact, writes a line or marks a STOP by hand, which the seed and, from cut 5, the service role do;
the two doors are `contact_make_for_channel` since v2.6513 (`20261104214829`, `SECURITY DEFINER` behind `follow_up_press`, under an advisory lock: a press on another person's number or address in a message's words makes their contact and its channel as the edge makes an unknown sender's, never a read) and `contact_channel_make_usual` since v2.6699 (`20261108170919`, the same gate: the send window's To chip and Who is this? star a number or an address as the contact's usual, `contact_channels.usual_at`, which the recipient rule reads first;
a number that sent STOP is refused;
the thread gets the gray line;
since v2.6732, `20261108205816`, the gate widens to a tech `messages_tech_can_read` admits to the contact, for the chip on Job Mode's On my way, and `contact_channels_tech_read` lets that tech read the contact's numbers, the refusals keeping `follow_up_press`'s words).
`anon` holds nothing.
Its screens (v2.5308): the **Messages** view on GC projects (its pill a link to `/messages?kind=trade` since v2.5717) and the thread window open to the same five roles (`canOpenGcProjects`, the client's copy of `gc_office_team()`), outside the board's gate.
The emails the app sent show in a thread through `sent_documents`' own read, the office's (`is_office_staff()`), so an estimator's threads show none of them.
**The tech's door** (R5, v2.5419, `20261013190000_messages_tech_door.sql`): `messages_tech_team()` (primary · helpers;
client copy `MESSAGES_TECH_TEAM`) reads a customer's, a lead's or a sub's contact and lines through `contacts_tech_read` and `messages_tech_read` while `messages_tech_can_read()` finds them dispatched to or clocked on one of its jobs this week or last, never a line marked `office_only` and never a write, which goes through `quo-send` as the service role.
A Pipeline job's Job activity shows its calls, texts and emails to the office team and, since v2.5471, to R5's field roles (`canReadJobMessages`): a tech reads the lines tied to a job they worked this week or last through R5's door, never an office-only note, and the link to the thread stays with readers who can open Messages on GC projects.
A tech has no Pipeline, so since v2.5527 primary and helpers (`readsCustomerLinesInJobUpdates`) read the same lines, the customer's side only, under a **Customer** pill in Job Mode's Job updates and the Job detail window, with no link and no reply there;
the office's Job detail stays as it was.
The feed's filter chips follow what the viewer reads on the job (v2.8042): **Reports** and **Billing** are drawn for the office (`isOfficeRole`, the copy of `is_office_staff()`), which passes the money half of `can_read_job_activity(job, true)` and the first leg of `list_reports_for_job_ledger` on every job.
A primary's two chips and a superintendent's Reports chip are asked of the gates themselves, once per job: `can_read_job_activity(job, true)`, `primary_can_read_job_reports(job)` and `superintendent_report_job_anchor_allowed(job)` (`jobActivityChipAccess.ts`, `useJobActivityFilterAccess`).
A helper, a subcontractor and an estimator are drawn neither chip, unless the feed the database handed them holds such a line, as a helper's own report does (`visibleActivityFilters`).
The chips decide nothing about the lines: the feed's reads are unchanged, and every billing line on the trail is `financial`, so `list_job_activity_events` and the table's own policy already keep it from a reader without the money half.
The tech's door's migration also holds `contacts.has_until` (`contacts_has_until_held`, the team's UPDATE on it), the INSERT and UPDATE grant on `messages.office_only` for team lines only, `messages_office_wait_minutes` and `messages_office_hours_v1`, which only the owner or a dev changes (`is_master_or_dev()`), and `notification_history.message_id`.
`tie_message` stamps who tied a line by hand in `messages.tied_by` (R7, v2.5425, `20261013230000`) and stays `SECURITY INVOKER`, the team holding UPDATE on that one column.
Cut 3's reply box writes through functions too: a team note through cut 2's `add_note`, a logged call through `log_call` (v2.5710, punch list #140 PR 7: `SECURITY DEFINER` behind the same `follow_up_press` guard, since a client may insert notes and events only;
it writes our `call` line, the day they gave as a written promise of kind `said`, and leaves the person's call tasks open), and an email through `messages-email`, which asks `gc_office_team()` as the caller, refuses a training account and a twin, and writes the email's line as the service role.
The tech's door also reads the phone's lines for Job Mode's **Message the customer** (v2.5449: `jobModeMessagesOffered` in `messages/jobBox.ts`, the field's `canMessageCustomersFromJobMode`, on since v2.5505 (`JOB_MODE_MESSAGES_ON = true`) now that `quo-send` takes a tech's text) through `quick_replies_phone_tech` (v2.5445, `20261014040000_quick_replies_phone_tech.sql`): the team's customer lines with a `phone_order`, not removed, and never a version or another line.
The push for a reply (R5, v2.5479 and v2.5481, `20261014110000_messages_notify_cron.sql`): `messages-notify` pushes a customer's, a lead's or a sub's reply to whoever has it only on a server-to-server call with `X-Cron-Secret` (`CRON_SECRET`), never for a signed-in caller, and reads with the service role.
Its office is the five office roles (`_shared/messagesTeams.ts`, held to `GC_OFFICE_TEAM`) and its techs `messages_tech_team()`'s two (held to `MESSAGES_TECH_TEAM`).
It sends nothing while `app_settings` `messages_reply_push_on_v1` is off, as it ships;
the owner or a dev turns it on through its own key-scoped policy, `master_or_dev_update_messages_reply_push_on`, and the minute cron `messages-reply-push` posts only while it is on.

The Bridge's weekly email (v2.5883, `20261026120000_bridge_weekly_sheet.sql`, `20261026121000_bridge_sheet_rpcs_service_role.sql`;
the page's first screen since v2.6888): `bridge-weekly-sheet` builds the mail and sends it only on a server-to-server call with `X-Cron-Secret`, reads with the service role, and mails the owner and every dev with a real account at their own address and nobody else (`weeklySendRecipients` over `BRIDGE_ROLES`, the page's audience, since v2.6803;
devs alone before);
the owner or a dev signed in on a real account may ask for a dry run, which sends and writes nothing.
It sends nothing while `app_settings` `bridge_weekly_sheet_on_v1` is off, as it ships;
the owner or a dev turns it on from the Bridge through its own key-scoped policies, `dev_update_bridge_weekly_sheet_on` and `master_or_dev_update_bridge_weekly_sheet_on`, and the Monday cron `bridge-weekly-sheet` posts only while it is on.
Five RPCs the mail reads let the service role through their gate (the pay speeds, the promises, the chase touches, the tally parts, the unattributed count), bodies verbatim;
a signed-in caller's answer is unchanged.
The Scoreboard's place by month (v2.9434, `20261207061500_scoreboard_months.sql`, punch list #466 step 4): `scoreboard_months` is read by the owner and a dev, since its one policy asks `is_master_or_dev()`, the database's side of the page's own gate (`canOpenScoreboard`).
Its rows are written only by `permit-pull`, as the service role, one row a calendar month, and no policy lets a signed-in person write the table by hand.

A Build job's wait (v2.8709, `20261127074500_job_build_waits.sql`, punch list #192 write A): `job_build_waits` is read by whoever reads its job, since its one policy asks `jobs_ledger` under the reader's own policies.
Its rows are written only by `set_job_build_wait`, for the office (`is_office_staff()`: dev, owner, assistant, controller), which stamps who and when on the server and writes one line on the job's Activity.
An archived caller and a training account change nothing, and no policy lets a signed-in person write the table by hand.
The reply push's switch on Settings (v2.5484): **Reply push** on Settings → Phone and texts is the owner's and a dev's (`canSwitchReplyPush`, the client's copy of `master_or_dev_update_messages_reply_push_on`'s `is_master_or_dev()`), and the rest of the office sees no card;
since v2.5540 the same card saves the office's wait, `messages_office_wait_minutes`, under its own owner-or-dev policy (`master_or_dev_update_messages_office_wait`, R5's SQL).
Since v2.5709 (punch list #140 PR 1) the **Office hours** card after it (`OfficeHoursSettingsCard.tsx`) shows the hours to everyone who sees Phone and texts and lets the owner and a dev alone save them (`isOwnerOrDev`, the client's copy of `is_master_or_dev()`;
`master_or_dev_update_messages_office_hours`, the same migration's policy on `messages_office_hours_v1`), the rest reading the line and *The owner or a dev sets the hours.*
A refused update returns no row, changes nothing and says so.
A contact is one of eight kinds (v2.5390, the owner's call of 2026-10-13;
the eighth since v2.5546, `20261015010000_contacts_team_kind.sql`): a customer, a trade partner, an architect, a lead (a `prospects` row once **Add to Prospects** writes one, or the row the Subs run's first text makes one for through `contact_for_prospect` since v2.6032, `20261028220000`: a `SECURITY DEFINER` door of `contact_for_customer`'s shape for the office team on the prospects staff, which finds or makes the row's lead contact named after the card and adds the card's numbers and address as channels where missing, refusing a training account and a twin in words before a write;
else none), a supply house (`supply_houses`, or a rep at one in `supply_house_contacts`), a candidate on the Team hiring board (`team_prospects`), a sub (a `people` row whose kind is `sub`) or a teammate (any other `people` row;
a roster row is never one of the spine's three kinds).
Since v2.5410 (`20261013180000_contacts_seven_kinds.sql`) each new kind points at its record through its own column (`prospect_id`, `supply_house_id`, `supply_house_contact_id`, `team_prospect_id`), on which the team holds UPDATE for `name_contact`, and a lead may point at none.
Since v2.5502 the screens read those records' names through the columns, and `prospects` reads only to `user_has_prospects_staff_access()` (the dev, the owner and the assistants), so to an estimator or a controller a lead shows the name stored on its contact.
`name_contact` refuses a record of another kind, and for a teammate calls `contact_phone_to_roster`, a `SECURITY DEFINER` the office alone may call (`gc_office_team()`), which fills the roster person's blank phone with the number named, since `people` updates are the dev's and the row's own master's.
`follow_up_count` leaves out supply houses and candidates.
The seeds `contacts_subs_from_roster()` and `contacts_from_supply_houses()` are the database's own, and the definer trigger `contacts_keep_thread_on_delete` on `prospects`, `team_prospects`, `supply_houses` and `supply_house_contacts` keeps a deleted record's thread as a number nobody has named.
A candidate's contact, numbers and lines read only to a dev and to someone on the hiring board (`user_has_team_prospects_access()`): one restrictive read policy each on `contacts`, `contact_channels` and `messages` (`*_candidate_door`), through the `SECURITY DEFINER` helpers `contacts_candidates_readable()` and `contacts_candidate_ids()`.
Since v2.8789 (`20261128233000`) `contact_for_team_prospect(p_team_prospect_id)` is `contact_for_prospect`'s door for a candidate: a `SECURITY DEFINER` for the office team (`gc_office_team()`) who may work the card (`user_can_work_team_prospect`: a dev, a holder of the board or a share of the card's column), which finds the card's contact or makes it named after the card with its number and address as channels, and refuses a training account and a twin in words before the first write, so each finds one and never makes it.
Since v2.8794 **Open their thread** on a card in Interview or on a Try-out calls it, drawn for a holder of the board alone, since a share could start a thread and not read it.
The tech's send (v2.5499, `20261014180000_messages_tech_send.sql`): `quo-send` takes Job Mode's text from a tech dispatched to or clocked on the job this week or last (`messages_tech_on_job`, asked as the tech, now the one home of the span `messages_tech_can_read` reads), or from the office team.
A tech finds or makes the job's customer's own contact through `contact_for_job`, a definer that refuses in words anyone off the job and makes nothing for a training account or a twin;
the office keeps `contact_for_customer`.
Both call `contact_find_or_make`, which nobody signed in may run.
The text is made on the server from the phone's line and the record, so a tech sends no words of their own beyond the blanks they type.

**Job Mode's On my way and I'm here** (v2.5573, `20261016020000_on_my_way.sql`): the two stamps on `clock_sessions` (`travel_started_at`, `arrived_at`, the arrival's point) ride the tech's own-row insert and update policies as the clock-in's point does, under the read-only and twin fences.
`set_quick_reply_press(uuid, text)` is the office team's through `quick_reply_caller` (signed out, a training account, a twin and anyone off the office team refused in words), EXECUTE to `authenticated`, revoked from `PUBLIC` and `anon`.
The phone's guess reads the job's point from `address_geocodes`, open to every signed-in user since v2.3131.
The text itself still goes through `quo-send`'s tech path above.

**The Quo connection** (v2.5718, `20261021020000_quo_config.sql`): Quo's API key lives in Vault behind `quo_secret_set` / `quo_secret_get` / `quo_secret_status`, the service role's only (EXECUTE revoked from `PUBLIC`, `anon` and `authenticated`);
the owner (`master_technician`) or a dev, a real account and not read-only, sets it and reads Quo's numbers and members through `quo-config` (403 for anyone else, in words), and `quo-send` and `quo-webhook` read the key as the service role, `QUO_API_KEY` the fallback.
No policy reaches Vault, and the key never comes back to a client: `status` answers its last four characters, when it was saved and by whom.

**The model keys** (v2.5916, `20261026220000_model_config.sql`, punch list #186): a language model's API key lives in Vault behind `model_secret_set` / `model_secret_get` / `model_secret_status` (and `model_secret_name`, which refuses any provider not on its list), the service role's only (EXECUTE revoked from `PUBLIC`, `anon` and `authenticated`);
the owner or a dev, a real account and not read-only, sets it through `model-config` (403 for anyone else, in words), and `report-draft` reads it as the service role, `ANTHROPIC_API_KEY` the fallback.
`report-draft` answers any role that may leave a field report (`canLeaveJobFieldReport`), a real account and not read-only, and writes nothing.
The key never comes back to a client.

**The tech's bio** (v2.5587, `20261016030000_tech_bio.sql`): `user_bio_lines` has one SELECT policy, the row's owner or the office team (`gc_office_team()`), and `authenticated` holds SELECT alone;
every write goes through `edit_bio_line` (the office team through `quick_reply_caller`, so signed out, a training account, a twin and anyone off the office team are refused in words, as is a person with no real account and a bio past 320 characters) or `bio_line_say` (the row's owner only;
refused signed out, a training account, a twin), both SECURITY DEFINER with EXECUTE to `authenticated`, revoked from `PUBLIC` and `anon`;
the three fences cover the table.
`bio_opener` is a definer that reads a person's first name for the opener, EXECUTE to `authenticated` and `service_role`.
`messages.introduces_user_id` is written by `quo-send` as the service role (v2.5590: the bio request has the line's who-may, a tech on the job or the office team, and the sender's own `user_bio_lines` are read as the service role) and read under the messages policies.

**Today's sends** (v2.5595, `20261016040000_nudge_offers.sql`): `nudge_offers` has one SELECT policy, the office team (`gc_office_team()`), and `authenticated` holds SELECT alone, `anon` nothing, both revoked explicitly;
the morning run writes as the service role, and the office writes through four SECURITY DEFINER functions with EXECUTE to `authenticated`, revoked from `PUBLIC` and `anon`: `nudge_offer_make` (the office team through `quick_reply_caller`, so signed out, a training account, a twin and anyone off the office team are refused in words, as are an empty text, no morning, a job that is not there and a number that is not the person's), `nudge_offer_sent` (stamps the row and records the reminder through `nudge_record_sent`;
refused for a text that already went or was put away) and `nudge_offer_dismiss` (not this one, held, stopped, sent elsewhere;
refused for a text that went) and, since v2.6774 (`20261109090000_nudge_send_at.sql`), `nudge_offer_retime` (the office team through `quick_reply_caller`, changing when an office-made text goes;
refused outside 8 AM to 9 PM Central, for a text that went or was put away and for one the app prepared).
The three fences cover the table.
The messages flows bed holds each.

**Call tasks** (v2.5596, `20261016050000_call_tasks.sql`): `call_tasks` has one SELECT policy, the office team (`gc_office_team()`), and `authenticated` holds SELECT alone, `anon` nothing, both revoked explicitly;
the office writes through three SECURITY DEFINER functions with EXECUTE to `authenticated`, revoked from `PUBLIC` and `anon`, each gated by `follow_up_press` (signed out, a training account, a twin and anyone off the office team are refused in words): `call_task_add` (an empty *what* or no day refused;
a second add for the same person, step and job moves the open task), `call_task_done` (*called* with a team note or *skipped*;
refused for a task that is not open) and `call_task_move` (today or later only).
`call_tasks_close_by_call` remains a no-op for older webhook deployments.
The owner and developers can search the company call log through quo_call_log under row policies.
The office reads quo_attention and can settle one task with call_task_done.
Only primary and helpers on the job can request its customer callback through quo_field_callback.
`flow_steps.call_script`, `call_script_es` and `suggest_call` ride the flows' own policies and `flow_save`.
The three fences cover the table;
the messages follow-up bed holds each.

**The customer's say and My way** (v2.5597, `20261016060000_customer_prefers.sql`): `contacts.prefers`, `prefers_how` and `prefers_at` ride the contacts' own policies;
the office writes them through `contact_set_prefers` (SECURITY INVOKER, `follow_up_press`: signed out, a training account, a twin and anyone off the office team are refused in words;
a word that is not text, email or either is refused), and `quo-webhook` writes them as the service role on an EMAIL or TEXT reply.
`tell_customer_prefs` has one policy for every verb, the row's owner (`user_id = auth.uid()`), `authenticated` holds SELECT, INSERT and UPDATE, `anon` nothing;
the three fences cover it.
`nudge_offer_make` keeps its gates with `p_send_on` optional.
The follow-up bed and the flows bed hold each.

**Messages, cut 5's seats** (v2.5335, `20261013040000_quo_seats.sql`): `app_settings` `messages_quo_seats_v1` (which of Quo's workspace users is which of ours) is read by every signed-in user, as `app_settings` is, and changed only by the owner or a dev through its own `UPDATE` policy (`master_or_dev_update_messages_quo_seats`, `is_master_or_dev()`), the shape of cut 2's assign rule.
`quo-send` and `quo-webhook` read it as the service role.

**Messages, cut 5's texts switch** (v2.5440, `20261014160000_messages_texts_on.sql`): `app_settings` `messages_texts_on_v1` ships `'false'`, is read by every signed-in user, and is changed only by the owner or a dev from Settings → Phone and texts → **Send texts** (a card shown to them alone) through its own `UPDATE` policy (`master_or_dev_update_messages_texts_on`, `is_master_or_dev()`), the shape of the seats'.
`quo-send`'s `sendText` reads it as the service role and refuses a person's text or the app's reminder while it is off;
the answer to HELP and a stop's confirmation go either way.

**Messages, cut 3** (v2.5282, `20261012190000_quick_replies.sql`): `quick_replies`, `quick_reply_versions` and `quick_reply_uses` are the office team's, one SELECT policy a table on `gc_office_team()`, and a line marked mine, with its versions and presses, is its owner's alone.
Since R3's SQL (v2.5421, `20261013210000_quick_replies_phone_es.sql`) `edit_quick_reply` also saves the Spanish words and the place on the phone, and only a team line for customers goes on the phone, the lines `quick_replies_phone_tech` reads.
The tables are read only for `authenticated`;
`add_quick_reply`, `edit_quick_reply`, `remove_quick_reply`, `restore_quick_reply`, `press_quick_reply` and, since v2.5638 (`20261019040000_quick_replies_shortcut.sql`), `set_quick_reply_shortcut` make every change and write its version (`SECURITY DEFINER`), refusing in words someone signed out, a training account, a digital twin and anyone off the office team.
`contacts_fold_quick_replies` moves a folded contact's presses for the spine's fold and moves nothing for anyone else outside a trigger;
`quick_replies_seed` is the database's own.
`users.title`, the title under a signature, is granted UPDATE on its own (`users` takes UPDATE column by column) and is each person's own to set under the users table's own-profile policy, and a dev's for anyone.
`anon` holds nothing.

**Bills and estimates in a message** (v2.5643, punch list #127, `20261019050000_estimate_share_links.sql`): `estimate_share_links` (a second link to an estimate per share, its token's SHA-256 only) has one SELECT policy, whoever may read the estimate (the `estimates` policies, through the subquery), and `authenticated` holds SELECT alone, `anon` nothing;
the read-only and twin fences are on it.
Nobody signed in writes it: `share_estimate_link(uuid)` (`SECURITY DEFINER`, EXECUTE to `authenticated`, revoked from `PUBLIC` and `anon`) makes one for a sent or approved estimate for the office team (`gc_office_team()`), refusing in words someone signed out, a training account, a twin, anyone off the office team, and an estimate not there or not sent.
The three public functions that open an estimate from a link read it with the service role.
Since v2.6677 (punch list #281 PR 2, `20261108053000_estimate_short_codes.sql`) they count a lookup that finds no hash against a SHA-256 of the caller's address in `estimate_link_misses` through `estimate_link_miss(p_source_hash)`, the service role alone (`anon` and `authenticated` hold nothing on the table or the function), and answer 429 once a source passes 20 misses in the hour;
a wrong link from the same address still opens.
The code itself is ten letters since the same migration.
The papers the reply box lists (v2.5641) are read under the reader's own policies on `jobs_ledger`, `jobs_ledger_invoices`, `jobs_ledger_payments` and `estimates`.

**Messages, cut 5** (v2.5278, `20261012170000_quo_messages.sql`): the Quo columns on `messages` (`quo_id`, `recording_url`, `transcript`, `summary`, `duration_seconds`, `delivery`, `quo_rev`) read to the office team under the spine's policy, and nobody signed in writes them.
`quo_place_number`, `quo_write_line`, `quo_webhook_claim`, `quo_webhook_release` and `quo_webhook_ids_forget` run for the service role only, the `quo-webhook` edge function.
`quo_webhook_ids` holds nothing for `anon` or `authenticated`.

**Messages, cut 6** (v2.5350, `20261013080000_messages_email_in.sql`): the Gmail columns on `messages` (`gmail_id`, `gmail_thread_id`) read to the office team under the spine's policy, and nobody signed in writes them.
`message_attachments` (a line's files and links) and `gmail_sync_state` (the bids@ reader's place and health) are the office team's to read, `gc_office_team()`, one policy each.
The team writes one column, `message_attachments.paper_answer` (its answer to a paper offer, stamped with who and when by a trigger), under the read-only and twin fences.
The private `message-attachments` bucket is read by the office team and written by the service role only.
`email_place_address` and `email_write_line` run for the service role only, the `gmail-sync` edge function.
The switch, `app_settings` `gmail_sync_on_v1`, ships off;
the owner or a dev turns it on or off from Settings → Phone and texts → **Read bids@** (v2.5380, a card shown to them alone) through its own `UPDATE` policy (`master_or_dev_update_gmail_sync_on`, `is_master_or_dev()`), the shape of cut 5's seats.
`anon` holds nothing.

**Messages, cut 7a** (v2.5372, `20261013110000_drive_links.sql`): `drive_links` (our own link to one file in a job's Drive folder, by the link's SHA-256) is the office team's to read, `gc_office_team()`, one policy.
Nobody signed in writes it: the `drive-link` edge function (7b) makes a link as the service role, and the office cuts one off through `cut_drive_link` (a definer function, the office team, never a training account or a twin).
`drive_link_views` reads the opens back for the office team only, never who opened.

**A link to a few of a job's photos** (v2.9566, `20261208215500_job_photo_shares.sql`, punch list #501): `job_photo_shares` is read by a link's maker and by the office and the estimators, on a job they may open (`can_report_stage_progress`).
Whoever may add a photo to the job makes one as themselves, of that job's own added photos, counted under their own read of `job_photo_notes`.
The insert is refused on a job whose site has secrecy on (`job_site_is_secret`).
The maker, the office and the estimators turn one off, and a signed-in caller can write `cut_at` and nothing else, which a trigger stamps and keeps.
Anyone with the link opens it through the `photo-share` function, which reads with the service role and answers the job's name and each photo's own words, never the address or the taker.
Since v2.9623 the function sends a filed photo only when its Drive file is a picture inside the job's own photo folders, and a bucket copy only from the object named by the photo's own id.
`anon` holds nothing, and the four fences apply.
Since v2.9573 the Job photos window offers **Make a link to 2 photos** to whoever just added photos there, and lists a job's links under **Shared from this job** to those who may read them.
At a secret site the window offers neither that press nor **Share 2 photos**, and it offers neither until the site has been read.
Since v2.9596 **Select** offers the same two presses on photos picked in the grid, to whoever can open the window, under the same hold at a secret site and the table's same insert rule.
Since v2.9606 the window offers **Send 2 photos to a contact…** to the office team alone (`sendOffered` over `jobBoxOffered`, the client's copy of `gc_office_team()`), the people `quo-send` and `messages-email` let send, and to the job's customer alone.
The window holds a secret site: the press is not drawn at a secret site or when the site could not be read, and it is dead until the site has been read.
`quo-send` does not check a site's secrecy, so for a text the window's hold is the only one.
A text's link is a `job_photo_shares` row the sender inserts as themselves under the table's same insert rule.
Since v2.9608 an email carries a job photo as the `jobPhoto` file source of `messages-email`, which reads the photo's `job_photo_notes` row and its picture with the service role, behind the function's own caller gate.
The function takes a job photo only on an email tied to a Pipeline job, and only a row of that job with `added_at` set, so a guessed id of another job's photo is answered as a photo that is not there.
For that source alone the function refuses a job whose site has secrecy on (`job_site_secret_core`, asked as the service role), in the window's own words, and refuses when that read fails.
The function's other file sources do not check a site's secrecy.
The new `message_attachments` columns (`sent_as`, `drive_link_id`, `drive_file_id`) are written by the service role only;
the team still writes only `paper_answer`.
`public_page_views` takes the surface `drive_link`, written by the function, read by a dev as before.
`anon` holds nothing.
The function's office door (7b, v2.5383) takes the office roles' JWT, never a twin;
a training account lists a job's folder and opens a file, the two reads, and is refused putting, linking and saving.
Its open door is the link itself: whoever holds it opens that one file, each open counted, until it ends after 30 days or the office cuts it off.
A Team only file comes through the function and is never shared in Drive.

**Messages, residential R6** (v2.5428, `20261014003000_messages_two_boxes.sql`): `messages.mailbox` (team or bids) and `contact_channels.opted_out_by_box` (a STOP per box) read to the office team under the spine's policies, and nobody signed in writes either: the webhook and the reader write them as the service role.
A fold by the office keeps a STOP to either box through `contact_channels_keep_stops`, a definer that copies one number's STOP onto its other copy and does nothing for anyone off the office team or a twin.
`app_settings` `messages_boxes_v1` (each box's address, number and Quo id, shipped empty) is read by every signed-in user, as `app_settings` is, and changed only by the owner or a dev through its own `UPDATE` policy (`master_or_dev_update_messages_boxes`, `is_master_or_dev()`), the shape of cut 5's seats.
`gmail_sync_state` holds one row per box, read by the office team as before.

**Messages, residential R6's Message-ID** (v2.5504, `20261014170000_messages_rfc_message_id.sql`): `messages.rfc_message_id` holds an email's `Message-ID`, one line each (`messages_rfc_message_id_once`), so one email to both boxes is one line.
It reads to the office team as the rest of the line does.
Nobody signed in writes it: `email_write_line` and `gmail-sync`, as the service role, do.

**Messages, residential R6's Inboxes card** (v2.5495): Settings → Phone and texts → **Inboxes** (`BoxesSettingsCard.tsx`) shows `messages_boxes_v1` to everyone who sees that group (`canSeePhoneAndTexts`) and lets only `canSetAssignSeats`, the owner and a dev, type and save it, the client's copy of `master_or_dev_update_messages_boxes`.
A save that comes back with no row is refused in words (`boxesCardIo.ts`).

**Quickfill Email station, the counted boxes** (v2.5814, `20261024160000_email_box_count.sql`, punch list #159): `email_box_watch` is the app's own list of the mailboxes and labels the `gmail-count` sweep reads under the bids@ reader's delegation with Gmail's metadata-only scope.
A shared box's row (`user_id` null) is read by the office team;
a person's row by that person and by the one lead the owner names (`app_settings` `email_count_lead_v1`), through `email_box_can_see(watch)` (SECURITY DEFINER, stable);
the owner and a dev read every row (the list itself, never a person's threads unless named the lead), add and remove rows, and a person updates their own labels and switch and nothing else, the `email_box_watch_guard` trigger refusing anyone but the owner or a dev a change of the address or whose box it is, and anyone signed in a write of the health columns or `labels_state`, which the count writes as the service role;
`email_box_watch_forget` deletes a box's threads when its switch goes off and a label's threads when the row drops it.
`email_box_threads` (sender, subject and dates per thread, never a body) and `email_box_days` (the trend) are SELECT through the same `email_box_can_see` and written by the service role alone.
The switch `email_count_on_v1` (off), the lead and the limit `email_count_limit_days_v1` are changed only by the owner or a dev (`master_or_dev_update_email_count`).
`anon` holds nothing;
the three fences cover the tables.
The bed `pgtest-email-box-count.sh` holds each rule.

**Messages, My email** (v2.6266, `20261101083844_messages_my_email.sql`, punch list #230 PR 1): `email_tag_threads` (a Gmail conversation a person tagged from their own box onto one job) is read by the office team, `(SELECT gc_office_team())`, one SELECT policy (since v2.6715, `20261108194723`, a conversation the dev seat tagged onto a person's HR file, `person_id`, is a dev's alone to read), and written by nobody signed in: the project's default privileges are revoked, `authenticated` holds SELECT alone, and the `gmail-mine` edge function (PR 2) writes it as the service role.
`email_tag_threads_off` (v2.6751, `20261108223000_my_email_sent_side.sql`, punch list #263 PR B: the conversations a person untagged after the app placed them from their Sent) holds no policy and every grant is revoked from `anon` and `authenticated`: `gmail-mine` reads and writes it as the service role alone, and the four fences cover it;
`email_tag_threads.placed_by_app`, `messages.placed_by_app` and `users.my_mail_sent_read_at` read as their rows read and are written by the function alone.
`messages.mailbox` `mine` and `messages.mail_user_id` (whose box a tagged line came from) read to the office team under the spine's policies, and nobody signed in writes them;
`email_write_line`, the service role's alone, carries the column.
`users.my_mail_on` (on by default) and `users.my_mail_hidden_labels` read as the rest of a `users` row reads and carry no UPDATE grant: each person changes their own through `my_mail_set` (SECURITY DEFINER, the caller's own row alone, refusing anyone not signed in, training mode refused by the `users` statement trigger), closed to `anon`.
The three fences cover the new table.
The `gmail-mine` function (v2.6275, PR 2) lets in only a real account on the office team (`gc_office_team()` asked as the caller;
never a sample, a twin or the walk tester) whose switch is on, in a session no Imitate or View as opened (v2.6290: a magic-link sign-in that follows a `user_imitations` row of the same person, or a failed read of the table, is refused `imitated`), reads that caller's own `users.email` box and no other, and only when it is the address they sign in with (`auth.getUser()`'s, v2.6290), and lets a training account list and open but never tag or untag;
it ties a line the boxes hold through `tie_message` as the caller, and writes the rest as the service role.
Since v2.6568 one door comes before those gates, for the dev seat alone: a `tag` naming `as` (a login's address) is let through only with the `X-Dev-Seat: dev-mcp` header on a `dev`'s own JWT, never a training account, and only for a current login of the Workspace (not a sample, a twin, the walk tester or archived;
since v2.6715 a tag onto a person's HR file, `person`, may read an archived login's box, its entries written as the dev), and then runs the same `tag` — or, with `plan`, its dry run and nothing written — out of that login's box as that person under the same delegation and the same planner, logged `gmail_mine_seat_tag` / `gmail_mine_tag_plan` with the dev and the login;
a person's own press carrying `as` or `plan` is refused.
Its cron door (v2.6279, PR 4: `X-Cron-Secret` alone, which no signed-in caller opens) reads, as each person whose switch is on and who would pass that gate to tag, that person's own box for the conversations they tagged and nothing else, and writes as the service role, a box's line it ties stamped with the tagger.
Since v2.9808 the estimator menu and Job threads link to `/estimator-jobs` for jobs covered by `is_job_people` or a seven-day office link.
The server requires the estimator role for this list and omits billing-only and ZZ jobs.
The shared detail includes up to 50 explicitly shared thread entries and excludes unrelated ledger and time details.
Only waiting and working jobs accept new handoffs.
Office staff and linked estimators can set or retire an entry, while office staff and current team members or workers dispatched for today can reveal it.
The estimator role alone never reveals a saved value.
Office staff manage temporary links.
The new operations refuse archived, training, digital twin and paperwork-blocked callers.
See [the handoff migration](migrations/20261215201849_estimator_job_handoff.md).

The **Job threads** tab, `/messages?tab=jobs` (v2.9709, punch list #498, PR 3), is drawn for everyone the page opens for (`canOpenMessages`), with no migration: each list is read under the reader's own policies, so it changes nothing about who may read a note.
The tab, `/messages?tab=my-email` (v2.6274, PR 3), and its card on Settings → Your account, **My email in Messages**, are the office team's (`canOpenMessages`, `GC_OFFICE_TEAM`), each person reading only their own mail: the function reads the signed-in person's `users.email` alone, so nobody on the team reads another's box through the app, and the card writes only the caller's own row.

**Messages, cut 10's photos** (v2.5457, `20261014070000_photo_saves.sql`): `photo_saves` (a job's tick, *Save every photo on this job to Drive as it comes in*) is the office team's to read, `gc_office_team()`, one policy.
Nobody signed in writes it by hand: the office turns a tick on or off through `set_photo_save` (a definer function, the office team, never a training account or a twin), and the `photo-save` sweep reads it as the service role.
The new mark on `message_attachments.left_in_gmail`, `quo_not_copied`, is written by the quo-webhook as the service role.
`anon` holds nothing.
The tick on screen (v2.5462, `PhotoSaveTick` under a message's Attachments) reads `photo_saves` and presses `set_photo_save` as the signed-in reader, so only the office team turns a job's tick on or off;
outsiders, training mode and twins are refused by the function in its own words (42501), as is a press that names no job (22023), and the toast says those words as written.

**A job's Drive folders** (`job-drive-folders`, v2.6054;
Documents → Where files go, v2.6057;
the tree and its sweep, v2.6284): the function writes Drive, the links and the `app_settings` rows with the service role (four at first;
eight since v2.6601, the Tasks folder's `drive_tasks_folder_id` the newest, read as one set by `_shared/driveSettings.ts`), so its own gate is the whole door.
The press, the check, the settings read and a `sweep` from a person take a staff session of the office roles (dev · master · assistant · controller · estimator);
`set` and the Where files go tab the four without the estimator (`canSetWhereFilesGo`);
never a training account or a digital twin (403).
The cron's `sweep` comes with `X-Cron-Secret`.
Since v2.8681 (punch list #443, row 18) the `trash` body is a dev's alone: it moves a deleted ZZ test job's own folder to Drive's trash, reads the job from Deleted records and never from the caller, and refuses every other role with 403 `dev_only`.
**The company folder** (v2.6309, `drive_company_folder_id`) and **the Fleet folder** (`drive_fleet_root_folder_id`, v2.6556;
`set.fleet`, and `make: 'fleet'`, which has the app make *PipeTooling Fleet* itself, v2.6564, both behind `SETTINGS_ROLES`): set on Where files go by the same four through `set`;
its files list to every office role through `drive-link`'s `list_company` (a training account too, a read), and **Upload a file** on Documents → Company puts into it for dev · master · assistant · controller only (`COMPANY_PUT_ROLES`, `canUploadCompanyFiles`), the owner's word of 2026-11-01;
the estimator reads and opens the folder.
`company_documents` itself is unchanged (read the five, write dev and, since v2.6762, the owner).
**A supply house bill's PDF** (`drive-link`'s `read_bill`, v2.8396, punch list #431): the bill's row is read as the caller, so the `supply_house_invoices` policy decides whose bill it is (dev, leader, assistant, controller), and an estimator, who passes the door's own role check, is answered 403.
It reads only a file inside the bills folder, since the service account can read files the office cannot.
`jobs_ledger.drive_folder_tidied_at` and `drive_folder_hold` (`20261101163412`) read as the rest of the job's row, and the customer profile's folder door (v2.6288) reads `customers.google_drive_link` as the rest of the customer's row.
**The file index** (`file_index`, v2.6319, punch list #240): read through `file_index_select` (the paragraph below;
closed to twins since v2.6396), written by the service role alone — `drive-link`'s `index` and `index_job` from a staff session of the office roles (a training account is refused, since they write our table) and the `file-index-sweep` cron with `X-Cron-Secret`;
`search_file_index` ranks for whoever the policy admits, and a role outside it falls back to Drive's search as before.

**The file index** (`file_index`, v2.6319, the words inside the Shared Drive's files;
closed to twins in v2.6396, `20261102215000`): the office and the estimators read it through `file_index_select`, `(SELECT is_office_or_estimator()) AND NOT (SELECT is_digital_twin())`, and `search_file_index` is SECURITY INVOKER, so the policy decides.
Since v2.7645 (punch list #377) a signed job contract is filed in its job's Drive folder, so an estimator, who cannot read `job_contracts`, reads a filed contract through this index, Find a file and the jobs Shared Drive.
The owner settled that on 2026-11-17 as the card's call 1.
The table `job_contracts` itself stays the four office roles'.
A subcontractor, helper, primary or superintendent reads nothing, a digital twin reads nothing though it is an estimator, and anon is refused.
Only the service role writes (`drive-link`'s `index` and `index_job`, the `file-index-sweep` cron, and since v2.6714 `hr-evidence-drive` and `dev-mcp` through the records pass).
Since v2.6714 (`20261108200000`, punch list #285) the index also holds the words of the files on a person's HR file and a matter's Evidence tab (`source` `hr_attachment` · `matter_document`): `file_index_select` opens those rows to a dev alone (`source = 'drive' OR is_dev()`), the restrictive `file_index_counsel_only_seat` refused the dev seat a counsel-only one until v2.6986, when it began to ask `counsel_only_held_from_seat()`, which answers false, and Find a file's two searches read Drive rows alone.

**Messages, cut 7f's opens** (v2.5483, `20261014120000_portal_opens_since.sql`): `portal_opens_since(surface, entity, since)` answers how many outside opens a trade partner's portal (`gc_trade_portal`, by its company) or a customer's page (`portal`, by the customer) had since a time, and the last, to the office team only: `gc_office_team()` inside the read, a definer over `public_page_views`, which stays a dev's read under its own rule.
Anyone else, and any other surface, reads 0.
A teammate's look and the office's preview are stamped and never counted, and a paper opened on the customer's page is its own `portal_paper` row, not counted either.

**Messages, residential R2's job window** (v2.5443): a job's window offers **Text** and **Email** to its customer beside the crew's note to the office team only (`jobBoxOffered`, the client's copy of `gc_office_team()`), since the reply box writes through Messages' own doors: `contact_for_customer` opens the customer's thread, `messages-email` sends the email, and `quo-send` the text once the phone is switched on.
The note box stays everyone's who could post a note before.

**Messages, cut 4** (v2.5267, `20261012120000_messages_flows.sql`): `flows`, `flow_steps`, `flow_step_history`, `flow_removed_steps`, `flow_fact_wishes`, `contact_step_skips`, `nudge_holds` and `nudge_sent` are the office team's, `gc_office_team()`, one policy a table, with the read-only and twin fences.
Signed in, the team reads them;
edits, adds and removes a flow's steps (never the flows, which the seed makes);
writes history, removals, wishes, notes, skips, holds and sent nudges with the table stamping who and when;
and lifts a skip, a hold or a removal by its day alone, the trigger stamping who.
It may also take a person off the flow (`contacts.off_since`, `off_why`, `off_by`), and its folds of two contacts move these rows through `contacts_fold_flows` (`SECURITY INVOKER`, `UPDATE (contact_id)` granted for it).
A step's note is a team line in `messages` (`step_key`);
a signed-in user inserts a team line (a note or an event) as themselves and no other line (`messages_client_writes_own_team_lines`, the same in cut 2's migration).
The presses run as the caller.
`flow_rows` and `flow_rows_kind` are `SECURITY DEFINER` for the office team only, with days and marks and never an amount;
a trade partner's page comes as the office's preview link, the one place a token appears.
Nobody signed out reaches them.
Since v2.5320 (`20261013020000`), Settings → Flows saves through `flow_save` (`SECURITY INVOKER`, the same team and grants), all of it in one transaction and refused in words when someone saved since;
and Remind now (`nudge_record_sent`) lets the step's standing hold on its job go.

**Messages, cut 2** (v2.5274, `20261012160000_messages_follow_up.sql`): `contact_owed`, `message_promises` and `message_highlights` are the office team's, `gc_office_team()`, one policy a table.
Signed in, the team reads them and changes them, and a conversation's state and who has it, only through the presses: `take_it`, `hand_to`, `set_state`, `mark_owed`, `owed_done` (a team note is what marks it done), `write_down`, `read_question`, `add_note`, `set_back_day`, `back_done`, `highlight` and `unhighlight`, and since v2.5321 `owed_sent_done` (a message we sent them marks what we owe done), and since v2.5710 `log_call` (a call the office made as our line, with the day they gave), and since v2.6202 `mark_notice` and `unmark_notice` (punch list #223 PR 1, `20261031030000_email_left_out_senders.sql`: the sort card's *A notice, not a person*, which write `email_left_out_senders`, the office-read table the bids@ reader checks, as its only writers, `SECURITY DEFINER` behind the same guard, and only for a contact nobody has named with an email channel), and since v2.6222 `start_bid_from_message` and `answer_invitation` (punch list #223 PR 3, `20261031050000_messages_invitation.sql`: the *Bid it?* card's three presses, which insert the bid and its GC row, tie the line and write the answer into `messages.invitation`, `SECURITY DEFINER` behind the same guard), and since v2.6231 `email_put_back` (punch list #223 PR 4, `20261101085132_email_set_aside.sql`: **Put back** on a notice the reader set aside, the one write a person makes on `email_set_aside`, the office-read table `gmail-sync` writes as the service role, `SECURITY DEFINER` behind the same guard), and since v2.6745 `answered_from_own_mailbox` (punch list #207, `20261108224500_answered_from_own_mailbox.sql`: the thread's *I answered, write it down*, which writes the answer an office member sent from their own mailbox as our email line going out with `mailbox 'mine'`, `SECURITY DEFINER` behind the same guard).
They are `SECURITY INVOKER`, `log_call`, `answered_from_own_mailbox`, the two notice presses, the two invitation presses, the put-back and since v2.6509 `bid_log_message_in` (`20261104181239`: the email viewer's *Put it on a bid…* line on `bids_submission_entries`, a definer since the log's INSERT policy admits devs, masters, assistants and estimators and not the controller, who may tie a line;
it needs an email that came in and is on that bid already, `can_access_bid_for_pricing`, a twin on its own bids) the definers among them since a client may insert notes and events only, and each refuses in words first: no sign-in, a training account, a digital twin, anyone off the office team.
Since v2.8268 `write_down_payment` (`20261122024419`, punch list #129) is a definer behind the same guard too, since `message_promises` grants a client no insert: it writes a customer's own line's promise as a payment with its day, or with no day takes that mark back off as just talk.
The one line a person signed in writes by hand is a team note or an event as themselves (the restrictive `messages_client_writes_own_team_lines`);
a text or an email arrives only from the service role, as do the estimate's open, accept and decline event lines since v2.5705 (`get-estimate-for-customer` and `accept-estimate` as the admin client, keyed on `quo_id`), and a call from Quo through it or, since v2.5710, from the office through `log_call`, which writes the call line as its definer.
`hand_to` hands a conversation only to someone on the office team who is not archived (`follow_up_user_known`).
Since v2.7026 (punch list #324, `20261112180000_messages_history.sql`) `messages.history`, the mark on a mail filed for the record, is written by the service role through `email_write_line` and by nobody signed in, since `authenticated` holds no UPDATE on the column;
`set_state`'s Reopen takes it off a thread's mail through `messages_unfile`, `SECURITY DEFINER` behind the same guard.
`follow_up_count()`, the badge, reads 0 for anyone else.
The seats of *Who gets a new message* (`app_settings` `messages_assign_rule_v1`) are the owner's and dev's to set (`master_or_dev_update_messages_assign_rule`).
`anon` holds nothing.

**Who gets a new message, the four kinds with no seat** (v2.5501): a lead's, a sub's, a supply house's and a candidate's new message goes to the **Customers** seat, as a customer's does (`CUSTOMER_SEAT_KINDS` in `followUp/assignSeats.ts`, read by Follow up, the New lane's pick and `messages-notify`).
No setting is added, so the owner and a dev still set the one seat.
A candidate's thread reads only to a dev or the hiring board (`contacts_candidates_readable()`), so its seat may name someone who cannot open it.
Nothing asks the rule for a candidate today, since Follow up leaves candidates and supply houses out and a push skips them.

**Messages, R2's door to a customer's thread** (v2.5437, `20261014020000_contact_for_customer.sql`): `contact_for_customer(customer)` answers a customer's own contact, the one on their `customers` row with no name, and makes it when there is none, kind customer, with `contact_info`'s number and email as its channels.
Nobody signed in inserts a contact, so it is `SECURITY DEFINER` and holds `gc_office_team()` in its body.
It refuses in words anyone signed out, anyone off the office team and a customer not there.
A training account and a digital twin may find a contact, a read, and are refused in words before it makes one.
`anon` cannot run it.
The trigger `contacts_keep_thread_on_customer_delete` (`BEFORE DELETE` on `customers`, the database's own) turns the customer's contacts and those of the people at the customer into numbers nobody has named that keep the name, so a customer with a thread can still be deleted from the screens.
Its door on the screens (v2.5451) is `MessagesButton`, the speech bubble beside a customer's name on Customers, the customer's page, Jobs' rows, the job window and Estimates: drawn for `canOpenMessages` roles only (`useOptionalAuth`, so nothing without a sign-in), it calls the function and opens `/messages?thread=<contact>`;
on the Pipeline's rows and cards (v2.5626) and in the job window (v2.5629) it opens the customer's sheet instead under the same gate, and its waiting dot (v2.5632, `useBoardDots`) is read for those roles only.
The Dashboard's Customers line (`CUSTOMER_MESSAGES_LINE_ON`, on since v2.5451) is the GC office team's, as the GC projects line is.

**Messages, residential R8 · 8** (v2.5426 and v2.5430, `20261014002000_messages_estimate_id.sql` and `20261014005000_estimate_line_from_message.sql`): `messages.estimate_id` reads to the office team as the rest of the line does, and no column grant writes it.
The office team puts a customer's message on their estimate through `draft_estimate_line_from_message`, a `SECURITY DEFINER` that holds `gc_office_team()` in its body and refuses a training account and a digital twin in words.
It saves the line on the job's open draft or a new one and stamps the message in one call.
It gives the office no right over `estimates` it lacked, since all five office roles are inside `estimates_insert` and `estimates_update_draft`.
A new draft takes `job_ledger_id` only while no estimate holds that job.

**Messages, residential R8 · 1** (`20261014140000_sent_copy_stamps.sql`): `sent_copy_stamps(ids)` answers a sent copy's from, opened and paid for its line's small print.
It is `SECURITY DEFINER` over `email_send_log`, a dev's and since v2.6762 the owner's read, and answers only a reader of `sent_documents` (`is_office_staff()`: the dev, the owner, the assistants and the controller), so an estimator reads no rows.
`anon` cannot run it.
### The outbox: a press the phone queued (punch list #163 PR 2, `20261029230000_field_presses.sql`)
- **`field_presses`**: one row per press the phone sent later, keyed by the id the phone minted.
  SELECT for the person, a dev, payroll access and the assistant-like roles;
  INSERT for the person's own rows only (`user_id = auth.uid()`);
  no UPDATE or DELETE;
  `anon` has nothing;
  the three fences apply.
- **`land_field_press(id, kind, pressed_at, payload)`**: `SECURITY INVOKER`, so the clock session it inserts or closes, the note it writes and the report it files (`20261030040000`, PR 3) run under the caller's own `clock_sessions`, `jobs_ledger_thread_notes` and `reports` policies, exactly as the phone's direct writes do;
  an estimator's report goes through `insert_report` as the form's does.
  It widens nothing.
  Refuses with `42501` when nobody is signed in or the id is another person's press;
  answers the first landing's result again on a repeat.
  In training mode the person's own punch lands (v2.1041's rule) while the record is refused by the fences, and the answer says `recorded: false`.

### Typed hours get a second look (v2.4242, `20260930160727_typed_hours_second_look.sql`)
- **The rule**: whoever typed hours onto someone's day cannot approve them, and nobody approves their own hours.
  It lives on `clock_sessions` itself — trigger `clock_sessions_guard_approval` refuses the `approved_at` write, whatever screen or RPC it came from;
  `approve_clock_sessions` skips a held session instead of failing the batch and `approve_clock_sessions_v2` says how many it left (`held_own`, `held_typed`).
  Salary-schedule sessions and writes with no signed-in person (cron, service role, the agent roles) are outside it.
- **Where a clock in was pressed** (v2.9667, punch list #504): People → Hours draws *on the lot* or an amber line on a row of **Clock sessions**, for the roles that open the Hours tab and never on the viewer's own row (`pressLineIsFor` in `src/lib/clock/pressPlaceLine.ts`).
  It adds no policy and no role: the place, the phone's accuracy and the answer are columns of `clock_sessions` the reader's own policy already serves, the job's point is `address_geocodes`, and the person's number for **Call** is `users.phone` under the reader's own policy.
  The reach is `app_settings` `clock_off_lot_miles_v1`, read by every signed-in user and set by a dev alone under the table's own dev policy, on the **Clock in away from the job** card of Settings → Jobs, bills and liens.
  Since v2.9668 the Currently In map draws the same line and counts a pin by it for a dev, the office and a master on the pay approval list (`approvesHoursByRole` in `src/lib/clock/approvesHours.ts`, the list read by `useApprovesHours`), which is narrower than the strip's own approve presses, shown to every master.
  Every other viewer of the map sees each pin count everyone, with no line and no read.
  Since v2.9677 My Team on the Dashboard draws the line too, for a dev, the office and a master on the pay approval list (the section's `canApprove`).
  The approvals queue window and the phone's Who's in draw it for whoever opens them, behind the Hours doors' own gates.
- **Imported sessions** (v2.6425, `import_clock_sessions(p_rows jsonb)`, `SECURITY DEFINER`, EXECUTE to `authenticated`, refused inside unless `is_dev()`): a dev puts days the app never recorded into `clock_sessions` as `origin = 'imported'`, one row a person, a day and a job (a partial unique index makes a rerun skip what is there), unapproved, each note naming its source;
  the insert policies still admit only `user_punch`, so nothing else writes one.
  The typed-hours triggers record only `user_punch`, so an imported row holds nobody;
  a controller or dev approves it through `approve_clock_sessions_v2` as any pending session.
- **What "typed" means**: a signed-in person made time exist on a day that the clock had not recorded.
  Two triggers compare the day before and after each transaction (`clock_sessions_typed_snapshot`, deferred `clock_sessions_typed_record`) and write `clock_typed_entries` — `added` or `trimmed`, who, when, the stretch, the day's total before and after.
  Cutting a punched day into job segments records nothing;
  a real clock-in or clock-out records nothing;
  a worker's own late entry is typed by himself.
- **The second look** (`confirmed_by` / `confirmed_at` on the entry): another approver's approval of a session the typed hours touch, or — for hours typed onto a session that was already approved, which stays approved — `confirm_clock_typed_entry`, refused for the typist and for the person whose hours they are.
- **The switch**: `app_settings.typed_hours_second_look_v1` — `off` (ledger only), `test` (the hold applies to sample accounts and ZZ-named people only) or `on`;
  set by the owner or a dev since v2.6755 (punch list #188 row 9;
  dev-set before).
  The ledger and the second-look record run in every mode.
- **`clock_typed_entries`**: SELECT for whoever may read the person's clock sessions (dev, payroll access, assistant-like, the person);
  no INSERT / UPDATE / DELETE policy — only the definer triggers and `confirm_clock_typed_entry` write it;
  `anon` has nothing.
  Readers: `clock_typed_stamps(ids)` (SECURITY INVOKER) and `list_typed_hours_waiting()` (definer;
  dev, payroll access and assistant-like, empty for anyone else).

### Punch list picks — the board's shared Do / Later / Drop (v2.3559, `20260917120000_punch_list_picks.sql`)

`punch_list_picks` (one row per to-do slug: pick, note, `updated_by` / `updated_at` stamped by trigger from `auth.uid()`): select / insert / update for `is_master_or_dev()` — the same pair `canOpenPunchList` admits to `/punch-list`;
no delete policy (a cleared pick is `''`).
Read-only training mode and the twin write fence apply.
Since v2.8519 (`20261124191500_punch_list_answers.sql`, punch list #438) `pick` may also be `change` and the row keeps `answers_ask`, the card's question as it read when the pick was made.
That migration left the policies unchanged.

### Punch list ticks — a person's claim on a card (v2.8196, `20261121193000_punch_list_ticks.sql`; read by all since v2.8224, `20261122000500_punch_list_claims.sql`)

`punch_list_ticks` (one row per person and card number: the section the card was in when ticked, the build's newest version, and `ticked_at` and `claimer_name` stamped by trigger): insert / update / delete each ask for `user_id = auth.uid()` and `is_master_or_dev()`, and select asks for `is_master_or_dev()` alone.
Every dev and master reads every claim, so the page can say who is working on a card, and a person writes only their own.
`anon` has nothing.
Read-only training mode, the twin write fence and the archived read fence apply.

### Test reports — the job's certified test paper (v2.3298, `20260911175738_job_test_reports.sql`)

`job_test_reports` (hydrostatic / pinpoint / gas) follows the job's own children: **read** dev · master · assistant-like · primary;
**insert / update** dev · master · assistant-like;
**delete** the same set and only while `status = 'draft'` — a sent report is a record.
Every policy also requires `can_reach_job_for_test_report(job_id)` (the `jobs_ledger_fixtures` job predicate: master own, dev, adoption either way, `assistants_share_master`, and a primary on the jobs they account-manage: since v2.7926, punch list #400, the primary leg asks `primary_can_access_job`, `20261119103000_primary_test_papers.sql`, the SQL bed `primary-test-papers`;
before it any primary read every job's paper and its PDF).
The Stages door (`TestReportModal`) and Settings → Jobs, bills and liens → Test reports (the certifier and the paper's text, `app_settings.test_report_settings_v1`) show to dev / master / assistant-like.
**Send** (v2.3301, `send-test-report`): Bearer JWT, the row is read and stamped through the caller's own client, so the same UPDATE policy decides who may send;
the stored PDF lives in the private `job-test-reports` bucket;
the function writes with the service role and the portal door mints signed links.
**Sample mode** (v2.3338, `sample: true`): dev only, and only to the caller's own email — Settings → What customers see → **✉ Email me**.
**Documents → Jobs** (v2.3331, `20260911213000_job_test_report_docs_office_select.sql`): the office set reads the bucket (`storage.objects` SELECT, same role set + `can_reach_job_for_test_report(<path's job folder>)`) so a sent report's child row opens the exact PDF through a client-minted five-minute signed URL;
drafts open the modal.
No client writes.
The Dashboard's `test-reports-ready` card shows to the office set.
**Portal** (v2.3304): `customer-portal` lists only `status = 'sent'` reports on the link's own jobs (owner / GC per audience);
`open-test-report-pdf` (no auth — the link is the capability) re-checks token, revocation, sent status and job membership before minting a five-minute signed link.
Drafts are never visible to a customer.
**Dial B** (v2.3316, `auto-send-test-reports`): pg_cron + `CRON_SECRET`, service role;
sends only when the org switch is on and only PASS drafts with a GC email and a Stripe bill;
stamps `sent_by NULL` and posts the activity line as the job's master.
The switch lives in the same settings row the office set edits.

**Owner of record** (v2.3447 / v2.3450): `list_jobs_owner_to_confirm()` (SECURITY DEFINER) answers dev · master · assistant-like, and — since v2.3450 — the **service role**, for the nightly function;
empty otherwise.
`customer_addresses.owner_confirmed_at / _by` are written through the caller's own client (the existing `customer_addresses` UPDATE / INSERT policies decide who may press **Use** or **Confirm** on the Fix-ups list, Bill Customer's owner line and the Lien desk pane: dev · master · assistant · controller).
**Settings → Jobs, bills and liens → Save owners from the appraisal roll automatically** (`app_settings.owner_auto_confirm_from_roll_v1`, off by default) shows to **dev + master**;
a key-scoped UPDATE policy (`master_or_dev_update_owner_auto_confirm_from_roll`, `is_master_or_dev()`) lets a master flip it, everyone authenticated reads it.
**`owner-confirm-nightly`**: pg_cron + `CRON_SECRET`, service role;
writes property rows and `jobs_ledger.customer_address_id` links only while the switch is on, always with `owner_confirmed_at NULL`, never over an existing owner.
A **public owner** is never drafted on the desk (kernel, not a policy).

**Pay applications** (v2.4490, `20261004145511_job_pay_applications.sql`): `job_pay_applications` — **read / insert / update / delete** dev · assistant-like · master (`is_dev() OR is_assistant() OR role = 'master_technician'`);
nothing locks a saved application.
The AIA G702-G703 window that reads and writes it opens for `isStaffFullJobLedgerDetailRole`.

**Owner record requests** (v2.4544, `lien_owner_record_requests`): **read / insert / update** dev · assistant-like · master (`is_dev() OR is_assistant() OR role = 'master_technician'`);
**delete** dev only.
The Lien desk's *An owner asked for records* window reads and writes it;
the contract check inside it (`file.contractChecked`) is offered to the lien leader only (`isLienLeader`), in the client.

**Sent copies** (v2.4554, `sent_documents` and the private `sent-documents` bucket — [`SENT_COPIES.md`](./SENT_COPIES.md)): **read** the office (`is_office_staff()`: dev · master · assistant · controller), rows and files alike;
**insert** whoever on staff sends (`is_office_or_estimator() OR is_primary() OR is_superintendent()`;
the bucket also refuses a training-mode user and a twin);
**no update** for anyone;
**delete** dev only.
The Documents tab's *Sent from this job* and the Documents page's **Sent copies** tab (v2.4573;
*Sent* until v2.6308) show to the office (`canReadSentCopies`);
`primary` and `estimator` open both places without them.
Pay stubs are never filed here.

**Document builder** (v2.7980, the Documents page's **Document builder** tab, punch list #404): the tab shows to a dev alone (`canUseDocumentBuilder`, one list, `DOCUMENT_BUILDER_TEAM` in `src/lib/documentBuilder/access.ts`).
It is the owner's call of 2026-11-19 that the builders are a dev's for now.
Every other role opens `/documents` without the tab, and a link to `?tab=builder` shows them Estimates.
Its tables are a dev's too (v2.7988, `20261120032253_document_builders.sql` and `20261120034225_document_builder_sheets.sql`): `document_builders`, `document_builder_sheets`, `document_builder_links` and `document_builder_sends` each read by `is_dev()` alone, with no grant to `anon`.
A dev writes `document_builders` and `document_builder_sheets` directly, under triggers that stamp the caller and keep a revision number to one set of words.
`document_builder_links` takes no signed-in write at all, and on `document_builder_sends` a dev may only take a live send off a page, once: the edge functions write both with the service role.
Since v2.8187 taking a sheet off the last trade's page also ends that sheet's link, through the definer trigger `document_builder_sends_close_link`: the one change a signed-in press makes to a link, and only to end it.
Since v2.8884 an open by someone outside also keeps `visitor`, a mark the link's page leaves in that browser, and a try at a link that is off is kept as a row with `tried_closed` (punch list #416, `20261129054500_document_builder_link_visitor.sql`, the two columns of v2.8873): both written by `document-builder-link` alone, and no mark is ever handed to the tab.
`document_builder_link_opens` (v2.8187, `20261121190000_document_builder_link_opens.sql`) is one row an open of a link, read by `is_dev()` alone and written only by `document-builder-link` with the service role: an account by its id, someone with no account by the address, the browser and the device the open carried.
`document_builder_picks` (v2.8851, `20261129052000_document_builder_picks.sql`) is one row a GC's picks sent from a walked builder on their own page, read by `is_dev()` alone and written only by `submit-portal-request` with the service role: no signed-in caller inserts, changes or deletes one.
A dev marks one read through `document_builder_picks_mark_read`, once, and it refuses anyone not signed in, an archived account, a digital twin, a role that is not `dev` and training mode.
`document_builders.gc_picks` (the same migration) says whether a GC may send picks from a builder.
It is false until a dev switches it, under the table's own `is_dev()` update policy.
Since v2.8194 the function writes one on every open and hands the newest twenty back to the builder's link card (`opens`).
Since v2.8005 the tab reads `document_builders` and writes a builder's first draft.
Since v2.8007 a dev also types on the insurance builder's usual sheet, publishes it, marks a revision as checked, and writes and publishes a job's sheet in `document_builder_sheets`, for a job in `gc_projects`.
Since v2.8008 a published sheet opens at `/d/<code>` with no sign-in, through `document-builder-link`: the link's code is the capability, only its hash is kept, and only a dev makes, replaces or switches off a link.
Since v2.8150 a published Sub NDA opens at `/d/<code>` the same way, as a flow to walk with no field and no press that writes: whoever holds the link reads the published revision and can change, save or send nothing.
Since v2.8151 a dev sends the published Sub NDA to a customer who is the GC on a job with us, through `document-builder-send`, which checks its caller as it does for a sheet.
That customer then reads it on the customer portal, on a link that shows the jobs they are the GC on (`gc` or `all`), look only: the page sends back the mark that it was opened and nothing else.
Since v2.8009 a dev sends a published sheet to a trade on its job through `document-builder-send`, which refuses anyone else, a training account, a twin and an archived account itself, and refuses a company whose page was turned off.
A trade reads the sheets sent to it on its own page (`/t/:token`), and nothing of another company's.
Since v2.8024 a dev also types on a walked builder's draft, publishes it as the next revision and marks a revision as read by an attorney, through the same row and the same trigger.

**Agreements** (v2.7617, the Documents page's **Agreements** tab over the `agreements_on_file` view, punch list #376): the tab shows to the office and, since v2.8175, to an estimator to read (`canSeeAgreements`: dev · master · assistant · controller · estimator, where `canActOnAgreements` stays the four).
The view is `security_invoker` and has no policy of its own, so each branch answers under its own table's read: `job_contracts` and `person_contract_documents` the office, `person_contract_documents` since v2.7977 also the estimator for an outside company's paper (an agreement alone until v2.8108, below), `step_commitments` also the estimator, a superintendent on their own jobs and the sub named on the row.
Since v2.7625 GC mode's papers are in it under the same rule: `gc_owner_contract_sends` answers a dev, `gc_sows` a dev, the owner and the controller, and a trade company's agreement the office, so under the **GC projects** chip an assistant sees a company's agreement alone.
No policy changed for it, and nobody reads a paper through it that they could not read before.
Since v2.7932 a waiting staff, sub or partner line carries **Send again** and **Show the signing link** (**Copy the signing link** until v2.9051): both call `send-contract-for-signature` as the reader, which reads the paper under the caller's own policy and refuses one it cannot read.
Since v2.8101 that function also says who may send before it reads the paper: the four roles that write one, never a training account or a digital twin.
`signing_codes` (v2.9071, punch list #458, `20261130210442_signing_codes.sql`) is one row a signing code, read by the four roles that send a paper (`is_office_staff()`) and written only by `signing-code` and `signing-code-open` with the service role: no signed-in caller inserts, changes or deletes one.
`signing-code` makes, ends and witnesses a code, a window's or one to print, for those four roles alone, never an archived account, a training account or a digital twin, in the send's own words (`signingCodeCallerRefusal`).
Since v2.9116 its `tell` action keeps how whoever showed a code is told of a signature, for the same four roles and on a code of their own alone: someone else's code answers 403.
`signing-code-open` is public: the code's token is its only key, it answers only our company, who showed the code and the paper's name, and a code whose maker may no longer send a paper stops working for everyone.
Since v2.9176 (punch list #471, step 3) a walk-up with a name alone is filed by `signing-code-open` under a contact started by that name, and `accept-contract`, public by the paper's own link, takes the email or the mobile at the signing and may fold that one contact into the contact that holds the address, with the service role: only a contact of kind `unknown` with no channel that holds that one paper (`placeSignerReach`).
Since v2.9182 (punch list #471, step 4) an ended code's answer from `signing-code-open` and a dead or expired link's answer from `get-contract-for-signer` carry the company's Phone from Settings' company block, which is the company's public number and never a person's, and still no paper, site or name.
`signing_code_take_seat` is the service role's alone.
Since v2.9078 **Show a signing code** is drawn on a job's Documents tab for the four roles that send a paper (`canActOnAgreements`), and the window reads `signing_codes` and the code's papers under the caller's own row policies.
Since v2.9082 the same press is on a development's page and on Documents → Agreements for the same four roles, and an estimator, who reads that tab, has none.
On the code's list **Take it back** is drawn for a dev and the controller alone (`canTakeBackPapers`, v2.8530), and **I saw these N sign** is whoever showed the code's own press: `signing-code` refuses a witness of someone else's code.
Since v2.9112 **Printed signing codes** is drawn on a job's Documents tab and a development's page for the same four roles (`canActOnAgreements`), its list reads `signing_codes` under the caller's own row policy, and since v2.9136 **End** is drawn on every line for those four roles, since `signing-code` ends a code to print for any caller who may send a paper and a window's code for its maker alone.
Since v2.8348 (punch list #403, the owner's first decision) an outside party's line that is not signed carries **Take back**: one delete of the paper's row as the caller, asking for a party's paper with no job that is unsent or sent, so a signed paper is never removed and the signing link ends with the row.
Since v2.8488 a trade company's own paper that is not signed is taken back through `take_back_company_paper` (`20261124103000`), a definer whose door, since v2.8530 and `20261124214500`, is a dev and the controller (`is_dev()` or `is_controller()`, where it was the leader and a dev), with a training account, a digital twin and an archived caller refused first: it refuses a paper a job requires, one a newer copy replaced and one GC mode is waiting on (an open `gc_trade_promises` row of the paper's kind), and the press is drawn for the same two roles on Documents → Agreements and on People → Contracts.
Since v2.8530 (punch list #403, the answer of 2026-11-24) the press is drawn for a dev and the controller (`canTakeBackPapers`), and no longer for the two roles the library lets delete a paper (`canDeleteFromContractLibrary`, below, unchanged), so the leader has no **Take back**: for an outside party's paper that is the app's own rule, since `person_contract_documents`' delete policy has answered the office's four roles since `20260714200000_dissolve_assistant_pay_linkage.sql`, and no policy changed.
The training-mode blocks, the twin fence and the archived seal hold on it as on every write, and an estimator's delete removes nothing.
Since v2.8352 a party's line that was never sent carries **Send**, the window and the function **Send again** uses, so it is the four roles' under the same rule.
Since v2.7937 **Send a paper** writes a person's copy as People → Contracts' quick send does, under `person_contract_documents`' own write policy, and reads the Contract Book and the roster under theirs.
Since v2.7938 the tab's **Contract library** door opens People's library with one copy of its role rules (`contractLibraryRoles.ts`): the owner and a dev delete, and the controller and a dev see the Forms tab.
Since v2.8933 (punch list #453, first drawn for a dev alone in v2.8911) the tab's **Upload a document** is drawn for the four office roles (`canUploadDocuments`: the owner, an assistant, the controller and a dev), whom migration `20261129164317` lets store a file in the `contract-form-templates` bucket and write an agreement form, and a refusal there reads *Your account may not keep a document here yet.*
Since v2.8929 the tab's list **Uploaded documents** is drawn for the same roles, reads `contract_form_templates`, `contract_template_documents` and `person_contract_documents` under their own policies, and deletes a draft through `contract_form_templates`' delete policy.
Since v2.7726 a person's copy of a paper a job requires is in it with its job, under the same read as every person's agreement: the office.
`primary` and `superintendent` open `/documents` without the tab, and an old link to `?tab=agreements` shows them Estimates.
Since v2.8175 (punch list #403, the owner's call 8) an `estimator` has the tab to read, and an old link to it lands them on it: the kind chips are the ones their role reads (*All*, *Outside companies*, *Work orders*), with no **Send a paper**, no **Contract library**, and no act on a line, and since v2.8668 with **Find by site…**, which narrows the same read by `site_address_key` and, since v2.8961, by `site_development_id` when the picked address is in a development.
Since v2.8388 (the owner's second decision) a signed line's name is a press that opens the signed record for an estimator (`agreementReaderDoor`), and a waiting paper, a work order and a job stay plain words.
A training estimator's lines open nothing, on the tab and on a company's own page (`canOpenSignedRecord`), the default it was built on, which the owner has yet to read: a training account reads the line only.
Their list is what the view answers them under each table's own read, an outside company's papers from `person_contract_documents` and work orders from `step_commitments`, so no policy changed for it.
Since v2.9517 (punch list #439, the owner's nine picks) a picked site has **Copy a link** for every role with the tab, and the link `/documents?tab=agreements&site=<id>` opens the site for those roles alone, each still reading the rows their own role reads.
A role without the tab that opens such a link reads *This link is not for your login* on the Documents page with no ask of the database (`siteLinkRefusedHere`), a reader who owes a secret site's paper is shown nothing of the site until they sign (`site_link_open` answers *owes_paper*), and a training account copies a link that exists and makes none.
Since v2.9541 (finding 1053) the layout's guard leaves a site's link where it was opened (`layoutLeavesReaderHere`), so a helper and a subcontractor, who have no Documents page, read those words too in place of being sent to the Dashboard with none.
A nav link, a pin and a search door still read `isPathAllowedForRole`, which gives those two roles no Documents page.
Since v2.8354 (`20261123083000_agreements_every_party_paper.sql`) the view lists a party's paper of every kind and every state, so their list also holds an outside company's W-9, certificate and paper never sent, rows their policy already read.
Since v2.7977 (punch list #403, `20261120010000_paper_party.sql`, the owner's calls 4 and 7) one more read policy, `person_contract_documents_estimator_outside`, lets an estimator read a paper that is with an outside company: a trade company's own paper (`company_id`), or a party's paper whose contact (`party_contact_id`) is a customer, a person at one, a supply house, a rep, a trade company or a person at one.
Since v2.8108 (`20261120080000_estimator_reads_outside_papers.sql`, the owner's call 9) that is every kind of such a paper, a W-9 and an insurance certificate among them, where v2.7977 opened an agreement alone, and the rule is the function `paper_is_outside_company`.
It opens no paper filed under a person and no party on no list, and a digital twin reads none.
It is a read alone: the four roles still write.
Since v2.8162 the party's own page lists them: a supply house's window has a **Papers** section and the Customer page's **Agreements** card has *Papers with this customer*, each for the four roles and the estimator (`canReadPartyPapers`), and a primary or a superintendent is drawn no section and nothing is read for them.
That list reads `person_contract_documents` itself, every kind and every state, under the reader's own policy, so it changes no policy and an estimator is answered an outside company's papers alone.
An estimator opens a signed paper's record from its name there.
Since v2.8665 (punch list #439) the same gate draws **Papers for this site** on a job's Documents tab, and since v2.8669 on a development's page: the outside companies' papers that name the site, read from `person_contract_documents` under the reader's own policy, so no policy changed for it.
Since v2.8916 a signed paper's name on that list is a press that opens its signed record, for a reader who opens signed records (`canOpenSignedRecord`), and a paper that is out or was never sent has no press.
Since v2.8710 **The proof** and **Make the packet** on a development's page are drawn by that same gate, `canReadPartyPapers`, for the office and an estimator: the packet reads, and its **Print** files a copy under Sent copies by `fileSentCopy`, which that table's own policy decides.
Since v2.8962 the same gate draws **The proof** and **Make the packet** on a lone job's Documents tab, under its **Papers for this site**.
Since v2.9021 **Send to the client…** in the packet's window is drawn for the four roles that send a paper and never for an estimator or a training account (`canSendProof`), and `send-site-proof-email` holds the same four, refuses a digital twin, and reads the recipient from `customer_contact_persons` under the caller's own policy.
Since v2.8715 the packet's **Download** asks `person-paper-pdf` for each signed copy of a paper of words as the caller and, since v2.8914, `open-contract-form-pdf` for a signed form's (`proofCopyFunction`), so each function's own gate decides each one, for a paper of words: the four office roles, and an estimator on a paper with an outside company, never a twin or an estimator in training, whose copies are left out with the function's words, and it files the PDF under Sent copies by `fileSentCopy` as **Print** does, which that table's own policy decides.
Since v2.8693 a development's page draws **Secrecy on this site** for the office and the estimator (`canReadSecrecy`) and its presses for the four office roles alone (`canTurnSecrecy`), the same line the database holds in the functions of `20261127052337_site_secrecy.sql`.
Since v2.9075 (punch list #457, step 9) the press **Build one from settings**, on that panel and under a job's **Add a paper** list, is drawn for a dev alone (`canStartBuiltPaper`), a rule of the screen only: no function of the database changed, and a paper already built keeps its row and its **Settings** press for the office.
Since v2.8694 a lone job's Documents tab draws the same block by the same two rules, and on a job in a development nobody presses: the block reads there, and its presses are on the development's page (`jobSecrecyDoor`).
Since v2.8701 the question under a named site in Send a paper is drawn for the four office roles alone (`secrecyDraws`), and it offers no **Turn it off…**: that press stays on the development's page and a lone job's Documents tab.
Since v2.8813 (punch list #439) **Ask every outside company on this site…** (v2.8817) lists the site's companies from five plain reads under the caller's own row policies (`siteCompaniesIo.ts`: `job_supply_house_accounts`, `bid_rfqs`, `people_labor_jobs`, the GC tables and the companies' own rows), which the four office roles pass, and the press draws for those four alone (`canTurnSecrecy` in `SiteAskPress.tsx`), never an estimator, so no policy changed for it.
Since v2.8962 the press also draws on a lone job's Documents tab for the same four roles, and its window first reads every job's and bid's address under the caller's own row policies (`addressReachIo.ts`: `jobs_ledger`, `bids`, `address_place_answers`), so no policy changed for it.
Since v2.8378 (punch list #403, the owner's second decision, `20261123184149_estimator_reach.sql`) an estimator who is not a digital twin and not in training also reads that record's two other reads for an outside company's paper: the form's layout (`contract_form_templates_estimator_outside`, a form such a paper is filled on) and the signature's image (`contract_signer_signatures_estimator_outside` on `storage.objects`, which asks `estimator_reads_paper`).
A training estimator still reads the paper's row and reads neither, and the four roles read both as before.
Since v2.8388 `open-contract-form-pdf` and `person-paper-pdf` refuse an estimator in training the signed file (`users.read_only`, read by each handler with the role), and a dev, the controller, a pay-approved master and the four roles open theirs in training as before.
Since v2.8108 (calls 10 and 11) an estimator also opens a signed form's PDF, and its scan, through `open-contract-form-pdf` when the paper is with an outside company, a signed W-9 with its whole tax number among them.
That function asks `estimator_reads_paper`, the policy's own rule, as the caller, refuses a digital twin and a signed hours statement itself, and logs the open as every other.
Until v2.8934 an assistant read the row and was refused the file, and a person's signed form opened for a dev, the controller and a pay-approved master alone.
Since v2.8934 the office also opens a signed form that asks for no hidden number, as the lines on `open-contract-form-pdf` below say.
Every function that reads a paper as its caller and then acts with the service role names the roles it takes first (`src/lib/paperCallerReadGates.test.ts`), so this read hands an estimator no send, no link and no write.
`paper_party_contact` finds a party's contact, and makes one when the record has none, for the four roles that send a paper: a training account and a digital twin find one and never make one.
`contacts_fold_papers` moves a party's papers when two contacts fold, as a definer that moves nothing for a caller off the office team, a training account, a digital twin or an archived account.
Since v2.7995 **Who is it with?** sends an outside party's paper as the four roles: it reads customers, the people on file there, supply houses and their reps under their own policies, writes the paper under `person_contract_documents`' own write policy, and a person kept with a company is written under `customer_contact_persons`' or `supply_house_contacts`' own.
Someone on no list is a contact made through `contact_make_for_channel`, the office team's, and named by the sender.
Since v2.7998 **Add to a list** says what such a contact is through `name_contact`, as the caller: a new customer is made in the app's own New customer form, a new supply house and a person kept with a company are written under their own tables' policies, and the paper follows through `contacts_fold_papers` when the contact folds.
Since v2.8419 **Who is it with?** reads who works for which trade company through `person_trade_companies`, which answers the four roles alone, so anyone else's roster shows no company.
Since v2.8998 **Who is it with?** reads `gc_companies` and `gc_company_people` under the GC office team's policy to list trade companies and their people, so a role outside that team is shown none.
Since v2.8419 **Add to a list** makes a trade company through `gc_add_company` and keeps a person at one as a `gc_company_people` row, both under the GC office team's policy, then names the contact through `name_contact` with the kind *trade*.
Since v2.8378 (the owner's second decision, `20261123184149_estimator_reach.sql`) a contact that holds a paper is named by the four roles alone (`is_office_staff()`), where the whole office team named it before and an estimator then read its papers.
The trigger `paper_holder_named_by_office` on `contacts` refuses anyone else signed in who gives a contact on no list a kind or a record, or who makes a contact an outside company's when it was not, through `name_contact` or a statement of their own (`officeNamesPaperHolder`).
`contacts_fold_papers` refuses the same caller a fold that would carry a paper off a contact that is not an outside company's.
An estimator still names a contact that holds no paper, and `contact_holds_paper`, the definer both guards ask, is open to nobody signed in.
Since v2.8388 Messages' **Who is this?** says the refusal in the app's words (`contacts/paperHolderNaming.ts`), where it showed the database's own.
Since v2.8313 (punch list #403, step 5, the owner's calls 3 and 7, `20261123020000_sub_company_ground.sql`) `person_trade_companies` says which trade company a roster person works for, and it is the four roles' to read and to write under one policy (`is_office_staff()`).
Nobody else reads a row of it, an estimator and the person themself among them, and a training account, a digital twin and an archived account write nothing.
Its two doors, `person_trade_company_set` and `person_trade_company_enter`, run as the caller and say so in words to anyone off the four roles.
Since v2.8381 People → Contracts reads those links only for the four roles (`isOfficeRole`), so the company rows and the **Their company** control are drawn for them alone, and anyone else sees the tab as before.
A company the control makes goes through `gc_add_company` as the caller, under `gc_companies`' team policy (`gc_office_team()`).
Since v2.8394 the company's **Send for signature** keeps the signer as a person at the company who gets its contracts under `gc_company_people`' team policy, makes the copy through `gc_company_paper` and names the signer under the paper's own update policy, then calls `send-contract-for-signature`'s company branch with `from: 'office'`, which takes the four roles (v2.8322).
**Enter from paper** makes the copy the same way and marks it signed under the paper's own update policy, so no function is called and nothing is emailed.
A person's paper takes `signing_for` from that link through definer triggers, so no read policy on a paper changes: an estimator reads no person's paper, whether or not it names a company.
Since v2.8013 (punch list #376, `20261120133000_person_paper_reminders.sql`) a waiting staff or sub paper's own reminder switch is a write to its row under `person_contract_documents`' existing write policy, the four roles that send a paper.
The switch for all is the `app_settings` row `person_paper_reminders_v1`, which the owner and a dev change under one update policy on that key, and it ships off.
`remind-person-papers` runs as the service role behind the cron secret and has no caller.
Since v2.8016 `person-paper-pdf` opens the PDF of a signed paper of plain words or clauses for the four roles that send a paper, and only for a row the caller's own policy reads: an archived account is refused.
Since v2.9129 the same function emails a signed agreement's PDF to an address the office gives (`email_to`), for those four roles alone and never a training account or a digital twin (`copyResendCallerRefusal`): an estimator who may open the PDF is refused the email.
An estimator who is not a digital twin opens it too when the paper is with an outside company (`estimator_reads_paper`, asked as the caller), Taunya's call of 2026-11-21, as calls 10 and 11 give them such a company's signed form.
`open-contract-form-pdf` keeps its own gate for a form's PDF: a dev, the controller and a pay-approved master.
Since v2.8934 (punch list #439, the person's yes of 2026-11-29) the office also opens a signed form that asks for no hidden number: an `assistant`, and a `master_technician` who is not pay-approved, when the form's layout has no box marked sensitive and its row keeps no `form_hints`, and never a signed hours statement.
A training account is refused on that road, as an estimator in training is.
The signer's copy is emailed by `accept-contract` as the service role, to the address the paper kept, and to nobody else.

**Hours statements** (v2.6097, `20261030030000_hours_statements.sql`, punch list #212): `hours_statements` — **read / insert / update / delete** through `can_touch_hours_statement(with_pay)`: a dev or the controller (`is_dev() OR is_controller()`, since v2.6450's `20261103063000_hours_statement_payroll_roles.sql` — the paper is payroll data, Diane's call of 2026-11-02;
until then a pay-approved master took any row and an assistant one with the pay left off) for any row, and no one else;
the argument stays for the policies' sake and changes nothing;
the training-mode blocks and the twin fence apply.
The Hours statements section and the window show to the same two roles (`canMakeHoursStatement` in `src/lib/people/hoursStatementAccess.ts`) with *Controllers and devs only* beside the heading, and the pay switch is theirs (`hoursStatementPayAllowed`).
The reads behind the paper are the clock's and the pay tables' own policies.
The signing (v2.6411): `hours-statement-signing` reads the statement through the caller's own client, so the same gate decides who may send it, hand the phone over or file its signed paper (a training account or a twin is refused);
the per-statement form template and the person copy are written as the service role;
`open-contract-form-pdf` keeps its gate (dev · controller · pay-approved master) for every other form and, since v2.6450, refuses a pay-approved master on a signed statement's copy (v2.6411's assistant allowance went with the rule).

**Lien desk** (v2.3405, `20260914180000_lien_desk.sql`): `job_lien_desk_items` — **read / insert / update** dev · assistant-like · master (`is_dev() OR is_assistant() OR role = 'master_technician'`), **delete** dev.
**The bank confirmed the funds** (v2.8632, punch list #435 piece 4): the press on a Payoffs place card is drawn for **dev · master_technician · controller** alone (`canConfirmFunds` in `lienPayoffCard.ts`, the owner's answer of 2026-11-25), a client gate like the Release of record tab's *Release it anyway…*.
**Release it anyway… before a check clears** (v2.8735, punch list #437 call 4): on the Release of record tab the press that lets a release go while its paying check has not cleared is drawn for **dev · master_technician · controller** alone (`canActBeforeCheckClears` in `checkCleared.ts`, the owner's answer of 2026-11-25), and an assistant reads *A leader, a controller or a dev can release it before the check clears.* in its place.
Since v2.8742 the database holds the same three for the two early writes on a check: a trigger on `job_lien_filings` (`job_lien_filings_early_on_check_guard`, migration `20261127164654`) refuses, from any other signed-in caller, a `release_of_record` row that gains `releasedBeforeClearedReason` and any set, change or removal of `fields.fundsConfirmed`, and lets every other insert and update through.
The same list is the one `canConfirmFunds` reads, so every early press on a check that has not cleared names the same three roles, with the controller named by itself and the assistant left out.
**Release it anyway… with money still open** (v2.9264, punch list #477, the owner's words of 2026-12-02): the press is drawn for the office, **dev · master_technician · controller · assistant** (`canOverrideRelease` in `lienReleaseOfRecord.ts`, which is `isOfficeRole`), and opens the prompt with its three boxes, a legal reason and a note (`LienReleaseOverrideWindow.tsx`), and anyone else reads *The office can release it with money still open.* in its place.
It replaces the rule of v2.8740 and of the person's answers of 2026-11-27 and 2026-11-28, which kept that press with a leader, a controller and a dev.
While the job's last check has not cleared the prompt is not offered: an assistant reads *A leader, a controller or a dev can release it before the check clears.*, and the three keep their typed reason.
The money-still-open press is held on the server too: since migration `20261203044629` the trigger of v2.8742 takes a new `release_of_record` row that gains `releasedUnpaidReason` from the office (`is_office_staff`) only when `fields.releaseOverride` carries the caller's own id, the three boxes true, a note, and a reason equal to `releasedUnpaidReason`, and refuses anyone but the three who writes or changes `fields.releaseOverride` any other way.
A leader, a controller and a dev pass the trigger with or without the record, and the screen asks them for it too.

**Whether the Lien desk lists a job for retainage** (v2.9298, `20261203230200_lien_retainage_standing.sql`, finding 873): `lien_retainage_standing(job, days ahead)` is `SECURITY DEFINER` and answers the office alone (`is_office_staff()`: a dev, a leader, a controller, an assistant), the same four `list_lien_retainage_windows` answers.
It hands back the job's id, whether the list holds it and one of five words for why not, and no name, address or amount.
Anyone else gets no row, and the Lien window's Retainage tab then draws no desk door.
The tab's doors to Edit Job are drawn for those four alone (`isLienOffice`).
Test: `npm run test:pg:lien-retainage-standing` (`supabase/tests/lien_retainage_standing/`).
**The releases on the run** (v2.8648, punch list #435 piece 5): the *Releases* card's print press and its two values, *Notarized* and *Copies sent*, are drawn for the lien office alone, **dev · master_technician · assistant · controller** (`isLienOffice`, checked in `LienDeskPage`), a client gate over the row's own update policy, and anyone else on the desk reads the list with no press.
**The returned check's mark** (v2.8662, punch list #435): the press *Hold N releases on the Lien desk* in Accounts Receivable's returned-check case is drawn for whoever may apply a deposit there (`canRecordArPayments`, the office set), the gate of every press in the case, over the release row's own update policy.
The write of **The bank confirmed the funds**, and the write of the day a release was asked for in writing, is the affidavit row's own `fields` on `job_lien_filings` under that table's existing UPDATE policy, with no new role and no new policy.
**Is this public property?**
(v2.7436, `20261116221500_property_lien_public_answer.sql`): the answer on a property record (`customer_addresses.lien_public_answer`) is written only by `set_property_lien_public_answer`, for **dev · master · assistant · controller** (the lien office, `isLienOffice`);
a `'public'` answer puts the ticked jobs on the attorney's list through `set_job_collections_flag`, under that function's own rules.
**Is this job on the lien path?**
(v2.7504, `20261117080000_job_lien_path_answer.sql`): the answer on a job (`jobs_ledger.lien_path_answer`) is written only by `set_job_lien_path_answer`, for the same four roles;
it asks a reason to take a job off the path and to put it back, and can put the job on the attorney's list through the same flag.
**Leave a paper out of the run** (v2.8474, `20261124093000_lien_run_left_out.sql`): `lien_run_left_out` is read by **dev · assistant-like · master**, the roles that read `job_lien_desk_items`, and has no insert, update or delete policy.
Its rows are written only by `set_lien_run_left_out`, for the same roles (the lien office, `isLienOffice`), which stamps who and when on the server and refuses a leave-out with no reason.
**Say a printed lien paper stands** (v2.8595, `20261125210500_lien_print_stands.sql`): `lien_print_stands` is read by **dev · assistant-like · master**, the same roles.
Its rows are written only by `set_lien_print_stands`, for the same roles, which stamps who and when on the server, refuses an answer that names no change, and takes an answer back with a stamp.
The client draws **Leave out**, **Leave out again** and **Put it back** for the lien office alone, with the three presses on a changed paper and **Take back** since v2.8595 and the two doors of **Out the door** since v2.8634;
anyone else who opens the desk reads the checklist.
**A window that has closed** (v2.7801, `LienClosedWindow`): the Board's closed window adds no write and no policy, so its three presses are refused or allowed by the functions they call, *Keep collecting* by `set_job_lien_path_answer`, *Let it go* by `set_job_collections_flag` and `set_job_uncollectible`, *Record it closed* by the insert policy on `job_lien_desk_items`;
the client draws them live for the lien office alone (`isLienOffice`: dev · master · assistant · controller) and dead with *The office answers this.* for anyone else, who still reads the window.
**A lapsed lien's answer** (v2.9201, `LienLapsedWindow`): the write is the affidavit row's own `fields` on `job_lien_filings` under that table's existing UPDATE policy, with no new role and no new policy.
The client draws the bin's press and the window's presses for the lien office alone (`isLienOffice`), and anyone else opens the window from a chip and reads the answer with *The office answers a lapsed lien.*
**The call to counsel** (v2.9207, `LienCounselWindow`): the same write on the affidavit row's `fields` under the same UPDATE policy, with the row's press and the window's press drawn for the lien office alone and the row read by anyone who reads To do.
Since v2.9271 **Take the call back** in `LienCounselCalledWindow` is that same write with the call left out, drawn for the lien office alone, and anyone else opens the list and reads it with *The office can take a call back.*
The approval guard trigger decides who may approve: `approval_mode = 'leader'` requires the caller to be a **master or dev** (an assistant's update is refused with 42501) — and since v2.5082 (migration `20261010020000`) the same guard decides who may **sign**: a newly set `signed_at` needs `signed_by` with role master or dev, and unless the write is under that signer's own sign-in it must say `signed_on_device_of = auth.uid()` with mode `draw`, so the office can never place his name (`signLienDeskItem`) — or, since v2.5788 (migration `20261023150000`), mode `code`: the leader's own **signing code** (four to six digits, set by himself under Settings → Your account through `set_lien_sign_code`, master / dev only;
`user_sign_codes` has no policies and no grants, only its five SECURITY DEFINER functions reach it — since v2.5924 `check_lien_sign_code`, the shared checker that owns the counter writes, EXECUTE revoked from clients, which `sign_lien_release_with_code` goes through) typed on the signed-in user's screen and checked by `sign_lien_desk_item_with_code` (callable by the office set, not in training mode;
five wrong codes lock it fifteen minutes;
its waiver twin `sign_lien_release_with_code`, v2.5924, is callable by dev, master, assistant and controller, since v2.5958 by an estimator on a bid's waiver, not in training mode — the signer a live master or dev, the release unvoided and `issued` or `awaiting_signature`, stamped `signed` in mode `code` with `signed_on_device_of` the caller;
Print for a notary's writes go through the office's own `job_lien_releases` policies, and the bucket's insert policy admits dev, assistant-like or the job's own master under `<release_id>/`, so another master pastes the Drive link instead), which names the verified signer in a transaction-local setting the guard reads, so a client write in mode `code` never passes and the approval it carries is the signer's own;
`lien_sign_code_status` answers the leader himself or the office set with set / locked, never the hash (and, since v2.5958, an estimator about a leader's code, for the Bids tab's code door), `'word'` (the leader's spoken word, recorded by **assistant · controller · dev**) requires a non-empty `word_note` and a `word_channel` (`phone · in_person · text`, or `standing_over · typing` when he is at the desk — v2.3813;
the approver on the row is still the person who recorded it), `'rule'` (the GC's standing rule) is the office's to apply.
The Affidavits list's batch presses — **Redraw N on the short form…** (v2.6867), **Send N for approval…** and **Print N for notarization** (v2.6918) — show to the office set in the client (`isLienOffice`: dev · master · assistant · controller) and write row by row through these same policies and the guard, with no new RPC;
a batch send approves by a GC's rule only where the pane's own **Send for approval ▸** would (`lienAffidavitSubmitOutcome`).
The standing rule itself (`customers.lien_notice_policy`) is written only through `set_customer_lien_notice_policy()` — **master / dev**.
**The pay offer** (v2.4713, `offer_pct` / `offer_by`) is set or changed by **master / dev** only — the same guard trigger refuses anyone else with 42501 and stamps `offer_set_by / _at`;
the service role (the `lien-pay-offer` function) passes.
`list_lien_notice_months()`, `list_lien_affidavit_windows()` (SECURITY DEFINER, v2.3412) and `list_gc_unpaid_months(p_gc_customer_id)` (v2.3470, *Put a GC on notice* — every job with unpaid work under one GC, no lead window;
the modal's three doors show for the same office set, Approve all for master / dev, the spoken word for assistant · controller · dev) return rows only to the same office set — and, for the first two, to the **service role** (v2.3789: the `legal-portal` function reads the Timeline book for counsel's grid);
every other role gets an empty result.
Since v2.8594 (punch list #415) counsel's grid also reads a job's recorded § 53.056 notices through `legal-portal`: the months each covers and, of each send, who it went to, how and on which day, never a mail number, a name or an address.
The Dashboard's `lien-notice-approve` card shows to master / dev;
`lien-notice-draft` to the office set.
The Board at the top of To do (v2.7332) is drawn for everyone who opens the desk;
its leader's press (v2.7334: the one counted press that approves the affidavits waiting on him, on his Awaiting Master approval bin's title line since v2.7708, when his own two bins and their switch were retired) shows to master / dev in the client (`isLienLeader`), counts only the jobs the viewer leads (`lienViewerLeadsJob`) and approves row by row through `approveLienDeskItem` under the same guard, with no new RPC;
a notice is left out of that press, since only his signature approves it.
The Dashboard's Needs you card draws the Board's four numbers for the office set (`isLienOffice`).
Since v2.7785 a stop window's card in *What went out* carries its press (**Print the copies to mail ›**, **Enter the mail number ›**, **Add the receipt ›**, **Enter the owner of record ›**) for the office set alone (`isLienOffice`, through `proofOpeners` in `LienDesk.tsx` and the same check in `LienInstrumentsModal`).
Anyone else reads that card with no press.
Since v2.4160 the Pipeline's **property kind badge** (C / R / ? at the end of every address) opens the same Residential | Commercial switch for dev · master · assistant-like (`PropertyKindBadge`, saving `customer_addresses.property_kind`);
every other role sees the badge alone.
The desk's **Share** (v2.4311) shows to everyone who opens the desk;
its team email (`send-lien-desk-summary`) is sent only by dev · master · assistant · controller who are not training (`read_only`) accounts, to at most five people in those roles with an email, all checked in the function.
Its *Copy the firm's link* reads `legal_portal_links` under the existing office read policy.
**What a supply house told us** (v2.4411, `20261002140000_job_supply_house_words.sql`): `job_supply_house_words` — **read / insert / update / delete** the same set (clearing a word is a delete);
`noted_by` / `noted_at` are stamped by a trigger.
`notify-lien-approval` (v2.4872) answers the office (dev · master · assistant · controller, not archived;
until v2.7445 only the item's drafter, which refused a second office person's send and every reminder) and only while the item is awaiting approval (the To do list's **Remind <leader> of N papers** press of v2.7371 sends through this same call), or, for `kind: 'signature'` since v2.7491, while an approved notice lacks his signature, under the same office gate;
it pushes to the job's master when he holds a leader role, else to every leader but the caller, emails when there is no device, and since v2.7495 texts him the link on a reminder, held by the same switches as any text the app sends;
`kind: 'code_used'` (v2.5791) answers only the screen a code signature was typed on and tells the signer alone.
**`job_lien_affidavit_months`** (v2.7270, `20261114080000`, punch list #356): the months a job's affidavit swears, set by hand with counsel's reason — **read / insert / update / delete** the same office set as `job_lien_claim_corrections` (dev · assistant-like · master);
read on the Lien desk's affidavit pane, the job's Lien window, the batch help sheet and the dev seat's `plan_affidavit_draft`.
**The stand-in month's check** (v2.7280, `20261114120000`, punch list #358): `jobs_ledger.lien_month_checked_month / _at / _by / _by_name` and `lien_month_check_note` — written by the office set the pane shows the presses to (`isLienOffice`: dev · master · assistant · controller) under the job row's own update policies, as the last day of work is;
read wherever the stand-in flag is drawn.
**The desk's later writes add no policy** (v2.7269 · v2.7297 · v2.7353 · v2.7359 · v2.7395): To do's *The paper named … too* door is one UPDATE of `job_lien_filings.months_covered` under that table's own update policy, after a confirm, drawn only for a viewer who may act on the row (the office set or a leader);
a pen signature recorded from a draft or an awaiting notice approves it in mode `word` (`penWordApproval`, channel `in_person`), since the guard holds `leader` to a master or dev, so that door shows to the roles that record his word (assistant · controller · dev);
the run's **Close N paid notices…** sets `voided_at` and `fields.runClosedPaid` on a live `notice_53_056` item row by row through the items' own update policy;
the job's History line for a close (`lien_notice_closed_paid`) is written by the SECURITY DEFINER trigger `job_lien_desk_items_closed_paid_to_activity` (`20261115233000`), since `job_activity_events` takes no client insert, and EXECUTE on both of its functions is revoked from clients;
and `sign_lien_desk_item_with_code` stamps the signer's full name since `20261116110000` (a leader's *Full name and title* up to the first comma, a dev's account name), its callers, its lock and its grant to `authenticated` unchanged.
**Back from the clerk** adds none (v2.7856): it inserts the Lien window's own `job_lien_filings` row as the person signed in, under that table's insert policy (`created_by = auth.uid()`, the office set), and its door is drawn for the office alone.
**Voiding a filed lien adds no policy and opens one move in the guard** (v2.7892, `20261119020000`): the void is still one UPDATE of `job_lien_filings.voided_at` under that table's update policy, and the SECURITY DEFINER trigger `job_lien_filing_void_restores_paper` moves the paper of the record's own kind tied to it back (an affidavit's, and since v2.7911 a § 53.056 notice's, `20261119050000`), with EXECUTE on its function revoked from clients.
`job_lien_desk_items_guard` no longer reads that move as a new approval: for an affidavit paper, and for a notice since v2.7911 (`20261119050000`), `sent` back to `approved` passes for any office role while the filing it was tied to is voided and `approved_at`, `approved_by` and `approval_mode` are untouched.
A `sent` paper with a live filing, and a move that changes who approved, when or how, are still a new approval, so a `leader` approval is still a master's or a dev's alone.
The copies window's writes add none either (v2.7846): a *Mailed* tick is one UPDATE of `served_at` and `sends`, and a changed document number is one UPDATE of `recording_number`, each on the filing's own `job_lien_filings` row under that table's update policy, for the office set that already records a mailing.
**Deleting a voided by-hand notice record adds no policy** (v2.8567): the Lien window's **Delete…** under *Voided by-hand notice records* is drawn for a dev alone (`lienByHandDeleteDrawn`) and refuses a live record, a record on a job that is not a ZZ test job and a record anything points at.
Since v2.8644 (punch list #443, row 1) the delete is `delete_test_lien_notice_record()`, `SECURITY DEFINER` behind `is_dev()`, `job_is_zz_test()` and a count of each of the four things that can point at the record, and it takes the record with the line its insert wrote on the job's Activity in one transaction (migration `20261126071633`).
`delete_test_lien_notice_stray_lines()`, `SECURITY DEFINER` behind `is_dev()` and `job_is_zz_test()`, clears a ZZ test job's `lien_notice_sent` lines whose record is in `job_lien_filings` no more, the lines the direct delete of v2.8567 left.
Both are granted to `authenticated` and revoked from `anon`, `job_activity_events` keeps its read policy and no other, so a direct delete of a line reaches no row, and `job_lien_filings_delete_dev` (`is_dev()`, `20260902164655`) is as it was.
**Putting a voided record back adds no policy** (v2.8680, punch list #443, row 2, migration `20261127024527`): the Lien window's **Put back…** under *Voided records* is drawn for a dev on a ZZ test job alone (`lienUnvoidDrawn`), and it is one call of `unvoid_test_lien_filing()`, `SECURITY DEFINER` behind `is_dev()` and `job_is_zz_test()`, granted to `authenticated` and revoked from `anon`.
The function clears the record's `voided_at` and puts back each desk paper its void moved, and it refuses a live record, a record that applied a paper already on record, a real job, a paper written since the void or touched by a later void, and a record voided before `lien_void_memory_since()` on a job that held a desk paper of its kind by then.
The trigger's function `job_lien_filing_void_restores_paper` now also writes three columns of `job_lien_desk_items` on each paper it moves (`void_of_filing_ids`, `void_prior_sent_at`, `void_stamped_at`), with EXECUTE still revoked from clients, and `lien_void_memory_since()` is revoked from every client role.
Those three columns sit under the table's own update policy like every other column, and nothing reads them but the un-void, on a test job.
**Print the run** (v2.8536): the run's one print on the checklist is drawn for the lien office alone (`isOffice`), as the Board's two prints are;
every other viewer reads the checklist with the Board's prints.
It writes what those prints write: the printed stamp on `job_lien_desk_items` and each job's filed copy in `sent_documents`.

**Certified mail pieces** (v2.5379, `20261013120000_mail_pieces.sql`, the Docsmit train — [`DOCSMIT_LIEN_RUN_PLAN.md`](./DOCSMIT_LIEN_RUN_PLAN.md)): `mail_pieces` — **read / insert / update** the office (`is_office_staff() OR is_dev() OR is_assistant()`) or the master of the piece's job (`jobs_ledger.master_user_id`);
**delete** nobody signed in (revoked from `authenticated`);
the service role, for `mail-send-docsmit` and `mail-poll`, writes the rest.
The Lien desk reads the pieces behind its sent notices (v2.5455) under the same SELECT.
The doors on an envelope that came back (v2.5487, `20261014130000_mail_piece_resolved.sql`: `resend_of`, `resolved_at`, `resolved_note`) and the cost line (v2.5480, `price`) are written only by `mail-send-docsmit`'s `resend` and `resolve` and by `mail-poll`, as the service role after the function's own office check;
no client writes them.
The hourly poll also keeps the account's prepaid balance in `app_settings` `docsmit_credit_balance` / `docsmit_credit_as_of` (v2.5521) as the service role — read by every signed-in user like the other `app_settings` rows, changed by hand only by a dev under the `docsmit_%` policies of `20261013150000`.
The Docsmit connection's secrets (v2.5387, `20261013160000_mail_config.sql`) live in Vault behind `mail_secret_set` / `mail_secret_get` / `mail_secrets_status`, the service role's only: a dev sets and tests them through `mail-config` (403 for anyone else), and no policy reaches Vault.

`company_bank_transfer_details` (v2.3308, the ACH / wire remittance row + check mailing address): **read** dev · master · assistant-like (`is_office_staff()`);
**insert / update / delete** dev · master (`is_master_or_dev()`);
`service_role` for `customer-portal`, which returns the row to the statement page only when `show_on_portal` is on (the link is the capability).
Settings → Company → Bank transfer details shows to dev / master;
the Accounts Receivable modal's 🏦 panel shows to every role that can open the modal and reads through the SELECT policy (primary gets "not entered yet").

### Supply-house bill capture — the fill from a PDF (v2.6088 · v2.6095, `20261030010000_supply_bill_read.sql`, `20261030020000_supply_bill_read_on.sql`)

- **Who fills a bill from its PDF**: the roles that see the Supply houses tab's Add Invoice — dev, master_technician, assistant, controller (`BILL_READ_ROLES`).
  The `bill-read` edge function checks the bearer itself (gateway `verify_jwt = false`), then the role from `users` under `REAL_ACCOUNT` (never a sample, a twin or the walk tester), refuses a `read_only` account (a fill costs money) and every other role with 403, and the switch `app_settings.bill_read_on_v1` with 409 `off` for everyone but a dev;
  it stops at 150 fills in a rolling day.
  The write it leads to is the form's own `supply_house_invoices` insert under the existing office policies;
  the function writes no invoice.
- **`supply_bill_reads`** — **read** `is_office_staff()`;
  **write** the service role only (the function).
  The three fences apply.
- **The switch row** `bill_read_on_v1` — read by every signed-in user with the rest of `app_settings`;
  **update** `is_master_or_dev()`, key-scoped, the line beside the Accounts payable heading.

### House numbers — what each supply house calls a part (punch list #308, v2.6901, `20261111020000_supply_part_codes.sql`)

- **`supply_part_codes`** — **read, insert, update, delete** `may_edit_parts_book()`: `dev`, `master_technician`, `assistant`, `controller`, `estimator`, `primary`, `superintendent`, the roles the `material_part_prices` policies name.
  Nothing for `anon`.
  The four fences apply.
- **`may_edit_parts_book()`** — SECURITY DEFINER, stable;
  `EXECUTE` to `authenticated` and the service role, revoked from `anon`.
- **The doors**: *Their numbers* under a part's prices (Parts Book and Takeoffs) and **House numbers** on the Parts Book, each open to whoever opens that screen;
  the table refuses a write from anyone else.
  **Codes with no part** on the Parts Book (v2.7121, punch list #298) is drawn for the office roles alone, since it reads the bills' lines, which `supply_papers` opens to `is_office_staff()`;
  its writes are the same `supply_part_codes` inserts under the same policy.
- **`price_row_file(p jsonb)`** and **`price_row_take_back(line_id)`** (v2.6903, `20261111040000_price_rows.sql`) — SECURITY DEFINER, `EXECUTE` to `authenticated`, revoked from `anon`;
  each body says the gates a definer passes: signed in, `may_edit_parts_book()`, not `is_read_only()`, not `is_digital_twin()`, not `caller_is_archived()`.
  They are the only way a paper row writes `material_part_prices`, `supply_papers` and `supply_paper_lines` for the parts book roles.
- **Price sheets** (v2.6908, `20261111060000_price_sheets.sql`) — `supply_paper_groups` is read by `may_edit_parts_book()` on papers of kind `quote` or `bid` and written only by `price_sheet_save`, `price_sheet_set`, `price_sheet_line_hold`, `price_sheet_line_part` and `price_sheet_discard`, `price_sheet_take_back` (v2.6911), `price_sheet_group_place` and `price_sheet_group_unplace` (v2.6916), each SECURITY DEFINER behind `price_sheet_gate` (signed in, `may_edit_parts_book()`, not read-only, not a twin, not archived), `EXECUTE` to `authenticated`, revoked from `anon`.
  The four fences apply to the table.
  A sheet the pricing twin read (v2.6923, `supply_papers.robot_request_id`) is written by `twin-mcp put_price_sheet` with the service role, for a request that twin holds;
  the twin reaches no price sheet table through RLS and every filing function refuses a twin.
- **A sheet's fixture on a takeoff** (v2.6916) — the bundle line (`bids_takeoff_rough_part_lines`), the assembly (`material_templates`, `material_template_items`) and its bundle price (`material_template_prices`) are written by the client under the caller's own policies on those tables, as the Add Assembly window writes them;
  the functions only record the placement.
  Nobody places onto a bid they could not edit by hand.
- **The office's low mark on a part** (v2.9647, punch list #503, `20261210024942_part_low_mark.sql`) — `material_parts.low_mark` is read and changed under the parts book's own policies, the seven roles.
  `part_low_marks()` (`20261210025618_part_low_marks_read.sql`) is SECURITY DEFINER with `EXECUTE` revoked from anon, and hands every signed-in seat part id and mark for the marked parts and nothing else of the book.
  A helper and a subcontractor, who read no row of `material_parts`, read the marks through it.
  A caller with no `users` row and an archived caller read nothing, and anon cannot call it.
  Training mode and the twin fence close writes, so both read the marks.
- **Merging two parts** (v2.6921, `20261111120000_merge_material_parts.sql`) — `merge_material_parts(keep, drop)` is SECURITY DEFINER behind `price_sheet_gate`, `EXECUTE` to `authenticated`, revoked from `anon`;
  the bid version lock still refuses a merge that would touch a line in a version someone else locked.
  `material_part_distinct_pairs` is read, inserted and deleted by `may_edit_parts_book()`, with the four fences.
  The page (`/duplicates`) opens to a dev and an estimator.
- **Quote papers** — `supply_papers_price_sheet_read` and `supply_paper_lines_price_sheet_read` let `may_edit_parts_book()` read papers of kind `quote` or `bid` and their lines;
  a bill's paper stays with `is_office_staff()`.

### Supply house bill lines — the paper beside the row (punch list #298, v2.6817 · v2.6819 · v2.6882, `20261109170000_supply_paper_lines.sql`, `20261109210000_supply_paper_save.sql`, `20261110230000_bill_lines_sweep.sql`)

- **`supply_papers`, `supply_paper_lines`, the view `supply_purchase_lines`** — **read** `is_office_staff()`, and since v2.8850 an estimator for a bill or a credit (see *What we buy* below);
  **write** the service role (the edge function `bill-lines-sweep`, v2.6882) and the two RPCs below;
  a quote's paper and lines are also written by `price_row_file` and the price sheet functions, and by `twin-mcp put_price_sheet`, and read by `may_edit_parts_book()` (see *House numbers* above).
  The four fences apply.
- **Materials → What we buy** (v2.7114) reads the view and `supply_part_codes`, `supply_house_invoice_job_allocations`, `material_parts`, `jobs_ledger` and `supply_houses` under their own policies, and is a tab for the office roles and, since v2.8850, an estimator (`materialsTabsFor` in `materialsTabs.ts`).
  The card's call 7 was answered *Estimators too* on 2026-11-25, and `20261129050800_estimator_reads_bill_lines.sql` adds `supply_papers_estimator_purchase_read` and `supply_paper_lines_estimator_purchase_read`: an estimator who is not a digital twin reads a paper whose kind is `invoice` or `credit`, and its lines.
  An estimator still reads no bill's own row, no bill's job, no PO Generator code and no hold, so their page has no Job filter, What to stock has no Jobs column and tells a counter trip by the bill's size alone, and the count of bills not counted is left off.
  A digital twin reads no bill and is told so on the tab.
  Since v2.8917 the press **Use $…** on Price over time's book card is drawn for the office roles alone (`isMaterialsOfficeRole`), narrower than `price_row_file`'s own gate, `may_edit_parts_book()`, which also admits an estimator, a primary and a superintendent.
- **`supply_bill_holds`** (v2.6882), the bills the sweep could not give a paper, each with its reason — **read** `is_office_staff()`;
  **write** the service role only.
  The four fences apply.
  `bill-lines-sweep` itself opens to the cron's secret or a dev's bearer, never to another role.
- **`supply_paper_save(invoice_id, paper, lines)`** and **`supply_paper_accept(paper_id, note)`** — SECURITY DEFINER, `GRANT EXECUTE` to `authenticated`;
  each body says the gates a definer passes: signed in, `is_office_staff()`, not `is_read_only()`, not `is_digital_twin()`, not `caller_is_archived()`.
  The first writes a bill's paper and lines whole (at Save of a bill filled from its PDF, and from the Look window's Save N lines) and decides `check_state` itself from the sums in SQL, never from the client's word;
  the second is *Count it as read anyway*, only on a paper whose state is `off` and with a note that says something, stamping `accepted_by = auth.uid()` and `accepted_at`.
- **The doors**: *Record this bill* / *Not a bill* on a thread write `message_attachments.paper_answer` under the office team's existing policy (the W-9 offer's) and the check `message_attachments_answer_to_an_offer` (v2.6141, migration `20261030080000`, in place of `…_answer_to_a_guess`: an answer stands on a guessed paper or on a file we keep a copy of, never on a link or a file left in Gmail);
  the thread's and the row's doors show only to the office roles while the switch is on.
  Our copy's lasting link (`/files/messages/<attachment>`, `/files/bills/<invoice>`) opens under the office's `message_attachments` and `supply_house_invoices` policies and the bucket's `gc_office_team()` read.
  Since v2.8391 (punch list #431) `/files/bills/<invoice>` also opens a bill with no copy of ours, by going to the Drive link on its row, read under the same `supply_house_invoices` policy.
  The Job Summary's share press, which copies that link, shows to the four roles that policy lets read a bill (dev, leader, assistant, controller) and to nobody else who sees the list.
  Since v2.8399 `/files/bills/<invoice>` is the bill viewer as a page (`BillOpen.tsx`) and no longer leaves the app: the bill is read as the reader, so anyone that policy keeps out reads *This file is not one you can open.* and sees no amounts.
  On the Job Summary the same four roles open a bill in the viewer, and anyone else who sees the list keeps the bill's Drive link in a tab of its own.

### Materials on site — the cages and boxes on a job site (v2.6039, `20261029010000_materials_on_site.sql`)

- **`job_places`**, **`job_containers`**, **`job_container_moves`**, **`job_material_movements`** (the append-only ledger) and **`job_box_photos`** (punch list #209, `docs/migrations/20261029010000_materials_on_site.md`).
  One gate for all five, `on_site_can_touch_job(job_id)`, SECURITY INVOKER on purpose: the caller may read and write a job's materials when they can see the job in `jobs_ledger` under their own RLS (so a primary keeps their job scope and the office its reach) or are on the job's team in `jobs_ledger_team_members` (how helpers and subcontractors reach a job).
  Movements and moves are select + insert only: a wrong press gets a new row, never an edit, with one exception since v2.7212: a typed part's name is fixed by inserting a `job_part_renames` row (read and insert by the same gate, never updated or deleted, `docs/migrations/20261113230000_on_site_part_renames.md`), whose definer trigger sets `part_name` alone on the job's typed ledger rows after the caller's own RLS let the row in.
  Containers allow update (a move, a pin, a retirement, and since v2.7179 an edit of the name, the kind or the where line by the same gate, and since v2.7348 of the box's line, `description`, with no policy of its own;
  since v2.7276 a new or changed name is judged by the `job_containers_name_rule` trigger, `SECURITY DEFINER` so it reads every job of the site: a caller who cannot read the job next door is still held to its names, and the refusal names that job's number, `docs/migrations/20261114100000_box_name_rule.md`);
  a place is insert only but for one column: since v2.7580 a place's `painted_map_id`, the way to it, may be updated by the same gate (`job_places_update`), and the `job_places_guard_way` trigger holds a direct caller to that column and holds the way, from anyone, to a painted map the writer can open on the place's own job or its development (`docs/migrations/20261117180000_place_painted_way.md`, punch list #372);
  a photo row may be updated by the one who took it.
  **The gate says which job;
  since v2.7240 triggers say which columns** (`docs/migrations/20261114013000_on_site_teammate_guards.md`, punch list #344 PR 5), for a direct caller alone (`current_user` is `authenticated` or `anon`;
  the service role and definer functions pass): a new ledger row and a new box move take the caller as `by_user_id`, the caller's own name as `by_name` (a dev's is kept, for the dev seat's agent label) and the server's time where the phone's is ahead, and a ledger row is stamped `recorded_at`, when it reached the office;
  a box photo's `drive_file_id`, `filed_at`, `refile_due_at`, `fail_why` and the status `filed` are the sweep's, its box, job and taker never change, and its `storage_path` is `<a job id>/<its own id>.jpg`;
  a box's `job_id` cannot be changed by a direct update.
  Since v2.7573 a box's pin remembers who set it: `pinned_by` is the caller, never what the phone sent, and `pinned_by_name`, `pinned_at` and `pin_accuracy_m` change only with the pin and go when it goes (`job_containers_stamp_pin`, `docs/migrations/20261117170000_box_pin_remembers.md`, punch list #372).
  **The dev seat writes the same rows through `dev_on_site_write`** (v2.6367, `20261102100000`) **and, for a box's edit and a part's rename, `dev_on_site_rename`** (v2.7241, `20261114050000`): `SECURITY INVOKER`, so these policies, the CHECKs, training mode's blocks and the twin fence decide every insert as they do on the screen;
  gated `is_dev()` first, a training account and a digital twin refused in words;
  every row stamped `<agent_label> · MCP as <dev>` with the dev as `by_user_id`.
- **On the Materials page** (v2.6851, punch list #304): **On site** is a tab for every role that opens Materials (`materialsTabsFor`: the office, estimators, primaries, superintendents).
  The office works the desk there;
  the others get their jobs with boxes as doors to the Tally's On site tab, with no money drawn.
  **Print labels** opens for all of them from the rows this gate lets them read, since a label shows a stencil and a code;
  since v2.6852 the phone's box screen prints a box's label and manifest in the tab for every role on the job, where its two presses used to open `/jobs?tab=materials`, which only the office may open.
- **A site's materials on one screen** (v2.7074, punch list #330): `?site=<development id>` on the On site tab and on Jobs → Materials draws every part across the site's jobs from the rows the desk already read, so the gate above decides it and a job the reader may not touch adds nothing.
  Since v2.7818 the screen's **By person** look, every press and box move on the site by who made it, is offered at the desk's mount to dev, master_technician, assistant and controller alone (`isOfficeRole`), a client gate over rows those roles already read, and the crew's mount never offers it.
- **Who changed a box** (v2.7825, `20261118140000_on_site_box_changes.sql`): `job_container_changes` is read by the on-site gate on the box's job, as `job_container_names` is, and written by its trigger alone.
  `on_site_removed_answers`, a part tie or a site price deleted, is read with `on_site_can_read_ties()` and written by its trigger alone.
  Since v2.9127 a removed price is read by `on_site_can_read_money()` and a removed tie by that helper or `on_site_can_tie_parts()`, so a primary reads no removed price.
- **A watch on one person** (v2.7825, `20261118150000_person_watches.sql`): `person_watches` and `watched_box_opens` are read by devs alone (`is_dev()`), and a dev inserts and updates a watch and never deletes one.
  `on_site_note_box_open(uuid)` is granted to every signed-in caller, writes only for a caller with a live watch and answers nothing either way, so no caller learns from it whether they are watched.
  `person_watch_notices` (v2.7842), the notices a watch sent, is read by devs alone and written by the `watch-notify-dispatch` function with the service role, which answers 401 to any call without the cron secret.
  Since v2.7839 the Person desk draws **Watch on site** for a dev on another person's row, and the By person look marks a watched person's presses for whoever can read the watch, which is a dev.
- **An answer to a press** (v2.7827, `20261118170000_on_site_press_answers.sql`): `job_movement_answers` is read by the office (`on_site_reads_answers()`: dev, master_technician, assistant, controller), a dev inserts one and withdraws one, and nobody deletes one.
  A row with a live taken-back answer is closed to every signed-in read of `job_material_movements` by the RESTRICTIVE policy `job_material_movements_not_taken_back`, a dev's own read included, and `on_site_taken_back_rows(uuid[])` answers those rows to the office alone.
  Since v2.7834 the By person look offers the tick boxes, **Answer N presses…** and the two withdrawals to a dev alone (`canAnswerPresses`), and draws the answers for the office.
  The office and a primary reach it through the desk's site row and read the week's missing money, as on the desk;
  a primary and a superintendent get a site row over their jobs on Materials → On site, with no money and the phone screen as each box's door;
  an estimator gets no site row.
  The site's name is read from `developments` under its own select policy.
  The Development page's **Open the site’s materials** is the office door's alone.
  No new policy, no RPC, and the screen writes nothing.
- **`on_site_part_ties`** (v2.7076, punch list #330, `docs/migrations/20261113040000_on_site_part_ties.md`): a person's answer that two part names on one site are the same part or different, scoped to a development or to one job on no site.
  **Read** by `on_site_can_read_ties(development_id, job_id)`, SECURITY INVOKER: the gate above on the job, or on any job of the development the caller's own `jobs_ledger` RLS shows, so someone on a job's team alone reads no site's answers.
  **Insert** in the caller's own name and **delete** by `on_site_can_tie_parts()`, the roles that read the Materials desk with its money (dev, master_technician, assistant, controller, primary), on a scope they may read.
  No update policy and no update grant.
  The on-site ledger is never changed by an answer.
  Training mode's blocks, the twin fence and the archived caller's block apply.
  Since v2.7078 the same roles tie a typed name to a parts-book part with the same kind of row (**This is a parts-book part**);
  the picker reads `material_parts` under that table's own select policy, and the site's **Worth** is drawn only for the roles that read the desk's money.
- **`on_site_prices`** (v2.7159, punch list #342, `docs/migrations/20261113160000_on_site_prices.md`): a price a person accepted for a row of a site's materials (what a bill paid, typed, or since v2.7216 a parts-book part's price taken without the tie), or the answer that the row is not a part to price, scoped as a tie is.
  A price is money, so **read**, **insert** and **delete** are all held to `on_site_can_read_money()`, the office roles dev, master_technician, assistant and controller since v2.9127, on a scope `on_site_can_read_ties` lets the caller read: a superintendent or a crew member on the job reads nothing.
  Insert is in the caller's own name.
  No update policy and no update grant.
  The on-site ledger and the Parts Book are never changed by an answer.
  Training mode's blocks, the twin fence and the archived caller's block apply.
  Until v2.9127 the three were held to `on_site_can_tie_parts()`, which names primary (`docs/migrations/20261202120756_on_site_ledger_value.md`).
  A primary, the client-side login, reads and writes no site price: a price is what the material cost us.
- **`on_site_multipliers`** (v2.9127, `docs/migrations/20261202120756_on_site_ledger_value.md`): the multiplier the office sets for a site's materials and the reason for it, scoped as a price is.
  The site screen's **Ledger value** tile is the site's Worth times the newest row of the scope.
  **Read** by `on_site_can_read_money()` on a scope `on_site_can_read_ties(development_id, job_id)` lets the caller read.
  **Insert** in the caller's own name and **delete** by `on_site_can_set_multiplier()`, dev and controller, on the same scopes.
  No update policy and no update grant: an answer is undone by deleting its row, and the one before it stands again.
  The tile is drawn on the office's site screen alone (`SiteLedgerValueTile`, where Worth is drawn), with the multiplier a press for a dev or a controller and a plain value for a leader or an assistant.
- **A row's job is its container's** (v2.6808, `docs/migrations/20261109160000_on_site_move_job.md`): a `BEFORE INSERT` trigger on `job_material_movements` and `job_box_photos` gives a new row the job of the container it names (a definer lookup, so it sees a box the caller cannot), and the INSERT policy above then judges the row on that job;
  a press under a job the box has left lands with the box or is refused.
  **No policy lets anyone change a row's job**, and since v2.7240 no direct update of a box or a photo does either (`job_containers_keep_job`, `job_box_photos_guard`).
  A whole job's on-site rows, and since v2.7265 its part renames, its sticker runs and its own job-scoped ties and prices with them (`docs/migrations/20261114070000_on_site_carry_job_renames_ties_prices_runs.md`;
  a tie or a price lands on the target job, or on its site when it is on one), change job through `on_site_carry_job` alone, which no client role may execute: the whole-job combine calls it, and so does the move's body `on_site_move_job_run` (v2.7305, `docs/migrations/20261115040000_on_site_move_job_office.md`), `SECURITY DEFINER` and callable by nobody but its two doors.
  `dev_on_site_move_job` is the dev seat's door, open to an active dev's own session (`is_dev()`), refused in words to a training account and a digital twin, that `plan_materials_move` → `apply_materials_move` POSTs.
  `on_site_move_job` is the office's (the window behind **Move everything on site to another job…** on a job's Materials page and the desk's site row), open to `dev`, `master_technician`, `assistant` and `controller` — the roles `migrate_job_ledger_costs_and_delete` lets combine two jobs — who can open both jobs as the combine reads them, and refused in words to every other role, a training account, a digital twin and an archived caller.
  The counts read through `on_site_job_counts`, SECURITY INVOKER, under the gate.
- **Moving a job's box photo files in Drive** (v2.6927, punch list #297): `photo-save`'s ask `{ refile_box_photos: <job_id> }` is taken from `dev`, `master_technician`, `assistant` and `controller`, the roles `migrate_job_ledger_costs_and_delete` lets combine two jobs (`REFILE_ASK_ROLES`, `_shared/boxPhotoRefile.ts`;
  read from the caller's own `users` row, after `refuseArchivedCaller`), since the app makes the ask for them right after a combine.
  It was dev-only from v2.6885.
  Anyone else is refused in words and loses nothing: the database marks each photo due and the cron's sweep moves the files.
  The strip on a job's screens reads `job_box_photos` under `on_site_can_touch_job`, so whoever sees the job's boxes sees its count;
  only the four roles get the Try again press.
- **Stickers before boxes** (v2.7072, punch list #329, `docs/migrations/20261113020000_box_stickers.md`): **`box_stickers`** is **read** on a box by whoever may touch the box's job, the gate above, and while reserved (on no box yet, `blank` in the code) by whoever may touch the job its run was printed for;
  nobody else lists a reserved sticker, so nobody collects codes ahead of their boxes, and an orphaned run's stickers are the office's (`is_office_staff()`).
  **No client inserts or deletes a sticker, and a client updates one column of it**, `printed_at` (v2.7564, punch list #373, `docs/migrations/20261117140000_sticker_printed.md`): when its strips last came out of the printer.
  That update is a column grant under `box_stickers_update`, the read's own predicate, so whoever reads a sticker writes its mark, and a trigger replaces a direct caller's time with the server's.
  **`sticker_runs`** is read with its job;
  **insert** by the office, a primary or a superintendent (`sticker_can_mint()`;
  the client draws the press for the same roles through `canMintStickers` in `lib/materials/stickerRun.ts`, v2.7272, and dead with the trigger's words for the rest) on a job they can reach, in their own name, the count and the numbers the database's, and since v2.7312 the names a run carries (`names`, each sticker's `box_name`) held by the stamp trigger to the box rule, as many as the stickers and each once (`docs/migrations/20261115050000_sticker_run_names.md`);
  **update** of `job_id` alone, a column grant, by the same roles from a job they reach to a job they reach.
  **`box_sticker_events`** is the one door a sticker changes through, insert only: **read** by whoever may touch a box the row names, **insert** in the caller's own name by whoever may touch every box it names, after a `SECURITY DEFINER` trigger has filled the box the sticker left and refused an act that does not fit;
  a second trigger then moves the sticker.
  **`job_container_names`** is read with its box and written by a trigger alone.
  `mint_sticker_run`, `place_sticker` and, since v2.7406, `place_sticker_range` (a caller of `place_sticker` once a sticker, so whoever may place one sticker may place a range) are `SECURITY INVOKER`, since the gate reads the ledger under the caller's own RLS and would say yes to every job inside a definer.
  `sticker_by_code` and `box_sticker_facts` are `SECURITY DEFINER` reads for a signed-in caller who holds the code or the id: the number, blank / on a box / lost, the box with its name and job, who put it there and when.
  The code is the capability there, as it is for a label signed out, and neither is granted to `anon`.
  Since v2.9450 (finding 991, `docs/migrations/20261207080600_box_reach.md`) `box_reach(box id)` answers one word about a box to a signed-in caller who holds its id: `open`, `out_of_reach`, `shut` or `none`.
  It is `SECURITY INVOKER` and reads the box under the caller's own RLS first, and `box_hidden_kind`, `SECURITY DEFINER`, is the one read past the policies, which answers `shut` to the job's team alone.
  Neither answers the job, the box's name or anything else of the row, and neither is granted to `anon`.
  Training mode's blocks, the digital-twin fence and the archived fence apply to all four tables.
- The phone's **Short** press (v2.6742) writes no on-site row: it inserts the Job Parts Tally's request into **`jobs_tally_parts`** under that table's own insert policy (`is_office_staff()`, or a dev, master, assistant or primary who reaches the job), so a helper or subcontractor on the job's team is refused and the tab says what to tell the office instead.
- The private bucket **`box-photos`** (2 MB a file, images only) holds a shot as `<job_id>/<photo_id>.jpg` until the photo sweep files it in Drive and deletes it;
  its insert and select policies read the job from the path through the same gate.
  Training mode's blocks and the digital-twin fence apply (no `bid_id`, so a twin writes nothing here).
- **A First look's link, no sign-in** (v2.6981, punch list #319, a spike): the `first-look` function reads one look by the SHA-256 of the ten-letter code its link carries, as the service role, and answers who asked, how many files the link holds, what it may take and the office's number and hours.
  It never answers a name, an address, a price or a file.
  The same code lets the page ask for a one-file upload address into the private bucket `first-look-files` after the caps (20 photos, 3 videos, 50 MiB a video, pictures and video only), and the function deletes anything whose first bytes are not one.
  A code that opens nothing counts a miss through the estimate link's guard.
  **The office team asks from a thread and sees what came in on its card**: `mint_first_look` and `stamp_first_look` are theirs (`gc_office_team()`), and they sign a file in the bucket to draw it (`docs/migrations/20261112100000_first_look_thread.md`).
  **The trial desk `/first-looks`, with its own mint and Remove, is the owner's and the developers' alone** (`is_master_or_dev()`, checked in the function;
  the page is gated by `canOpenFirstLooks`).
  `first_looks` and `first_look_files` are read by the office team and written by nobody from the app (`docs/migrations/20261112060000_first_looks.md`).
  **A look with a job is also read by whoever may report on that job** (`can_report_stage_progress`, the gate on the job's own photos: the office, and a field user on the job's team or clocked in on it), on both tables and on the bucket, so the Job Mode card draws what the customer sent (`docs/migrations/20261112130000_first_look_job.md`);
  the look's job is written by a trigger when the estimate that remembers the look gains its job, or by the office team through `set_first_look_job` (`gc_office_team()`, never a training account or a twin), which Book a visit calls.
  A look with no job stays the office team's, **and the people it was asked of**: `ask_tech_first_look` (the office team) reads the assignees of the task the office sent and writes them on the look (`asked_tech_ids`), and each may read that one look, its files and their bytes, and answer it through `answer_first_look` (`docs/migrations/20261112140000_first_look_tech.md`).
  The gate opens for the task's own people, never for a name the caller hands in.
  The page is `/first-look/:id`;
  it has no role gate of its own, since the database answers no look to anyone else.
- **The site's public door, no sign-in and no code** (v2.9698, punch list #499): the `site-ask` function takes a visitor's ask from the company's public site and lands it as a Prospects row, its contact and one line on Messages.
  Its guard is a hidden box, the form's shape and a limit of 5 asks an hour and 20 a day from one address and 60 a day through the whole door, and every refusal happens before any row is written.
  Nothing in the post chooses an owner, a channel, a role or an id: the row's owner is the owner's account, read by role on the server, never a sample account, a training account or a digital twin.
  `site_asks`, which the limit counts, has row security on and no policy, so no signed-in user and no visitor reads or writes a row;
  `site_ask_land` is the service role's alone.
  A developer reads a count and a time, never a row, through `site_ask_counts`.
  `contact_for_prospect` lets the server's own key past its two sign-in gates for this door, and nobody signed in gains anything.
- **The site's second public door, no sign-in and no code** (v2.9729, punch list #499, PR 2): the `site-vendor` function takes a vendor's four boxes from the company's public site and makes one company on Trade partners, not vetted yet, with the moment it applied.
  Its guard is the first door's: a hidden box, the form's shape and a limit of 5 an hour and 20 a day from one address and 60 a day through the whole door, counted apart from a visitor's asks.
  Nothing in the post chooses a vetting, a link or an id, and the office's **Approve**, **Approve up to this** and **Decline** are untouched.
  The door's answer never carries the company's portal link: the link goes by mail to an address on record for that company, and never to an address a stranger typed beside a company's phone.
  A company whose every link the office turned off gets no new link from this door, and a company on record is mailed three times a day at most.
  `site_vendor_land` is the service role's alone, and `gc_companies.applied_from_site_at` is written by it and by nothing a browser sends.
  Since v2.9734 the office's read of the bench leaves a site applicant out until its application is whole (`officeCompanies`, in the client): no policy changes, the row stays the office team's to read, and the line that counts the ones waiting shows for a developer alone.
- **The box page, no sign-in** (v2.6797, punch list #294): the `box-read` function reads one live container by the eight-character code its label's QR carries, as the service role, and since v2.7379 answers the box's name as its label prints it, its kind and the office's own number (the Phone of Settings' company block since v2.7390, the team box's text line before), since v2.7405 the company's own email and the bids box's address where Settings holds them, and nothing the box holds: it selects no place, part, count or photo, and refuses the search and the photo it once served (`?find=`, `?photo=`) with 401 `sign_in` before the database is touched (Taunya's call of 2026-11-15;
  from v2.6797 it answered the place, the newest photo's bytes, the lines with their counts and the day of the last count to anyone with the code).
  Never the job, the customer, a price or a person's name;
  nothing signed-out can write (**Ask for a bid**, the call and the two sheets' **Send a text** and **Send an email** are links that open the phone's own Mail, Messages or dialler, v2.7405), and what is inside and the presses that write are the On site tab's, behind the sign-in and the gate above.
  A code no box carries counts a miss through the estimate link's guard (`estimate_link_miss`, 20 an hour per source), and since v2.7240 a source past the limit is refused on a right code too (`readEstimateLinkLock`, a read that counts nothing and fails open), since v2.7264 before a sticker is read, so a locked source hears nothing of a reserved or lost sticker either;
  a view lands in `public_page_views` as the portals' do.
  Since v2.7072 the code may be a sticker's: one on a box answers that box and no more than a label does;
  a reserved one, on no box yet, answers its number and nothing else, never the run, the job or a person;
  a lost one answers its number and the day.

### Materials → Deliveries — every job's loads by day (punch list #502, v2.9642, no migration)

- **The tab** is for the office roles and an estimator (`materialsTabsFor` in `materialsTabs.ts`).
  A primary and a superintendent do not get it, and `?tab=deliveries` sends them to Parts Book.
- **It reads under the caller's own row policies and adds none** (`deliveryLoadsIo.ts`).
  The delivery waits, what they hold and the bars are the schedule's tables, open to the schedule's team (`gc_on_schedule_team`, → *Schedule* above), so a reader outside that team sees no schedule's load.
  The ordered lines are `bid_procurement_items`, open to whoever may price the bid (`can_access_bid_for_pricing`).
  The job, its stage windows, the submittal rows, the supply houses, their contacts and the jobs' accounts are each read under their own policy, and a row a policy hides is a load with no job, no hold or no rep.
- **Set the day writes two columns and no more**: `gc_schedule_waits.expected_on`, which the schedule's team may write, and `bid_procurement_items.expected_on`, which whoever may price the bid may write.
  A write the policy refuses changes no row, and the tab says the row is gone or not this person's to change.

### A delivery's arrival — `delivery_arrivals` and its press (v2.9650, `20261210031118_delivery_arrivals.sql`, punch list #502)

- **`delivery_arrivals`** is one row a press (`docs/migrations/20261210031118_delivery_arrivals.md`).
  The office roles and an estimator read every row (`is_office_or_estimator`), which is the hour on the Deliveries tab.
  Since v2.9684 the screens call it: the Job Mode card's **It's here** and the arrival sheet for anyone the gate answers, and **It's here** on a row of Materials → Deliveries for whoever has that tab, where an estimator off the job is refused in the function's words.
  Anyone else reads the rows of a job they may take a delivery on (`delivery_can_touch_job`).
  A digital twin reads none, estimator or not.
  Nobody but a dev inserts, changes or deletes a row directly, and `anon` has no grant.
  The four fences apply.
- **`delivery_land_order(arrival_id)`** lands an arrived order's parts in the job's Unsorted place (v2.9699, `docs/migrations/20261210223800_delivery_land_order.md`).
  Only the person who pressed **All of it is here** lands it, and they must still pass the gate.
  A training account, a digital twin and an archived account are refused in words.
  The private writer runs as its owner, so a helper who reads no purchase order still lands one.
  The public function reads the current name under the caller's purchase order policies on every result, including a replay.
  The [shared receipt and movement](./migrations/20261216062415_delivery_inventory_privacy.md) carry no copy of that name.
  Since v2.9700 the arrival sheet calls it after **All of it is here** is kept on an order's load, and never for a wait or a load that came short (`shouldLand` in `deliveryLanding.ts`).
  Since v2.9724 it reads the purchase order picked on the load's lines first (`bid_procurement_items.purchase_order_id`, `docs/migrations/20261213012632_delivery_order_pick.md`).
  The line's own four policies hold the pick, as they hold its typed number.
  Since v2.9751 **Retry inventory** uses the same arrival ID, recipient and current job checks.
  The pending list uses the existing arrival read policy and filters to the signed-in recipient.
  The matching helper and the insert trigger grant no direct access to authenticated or anonymous clients.
- **One gate, `delivery_can_touch_job(job_id)`**, SECURITY DEFINER with row security off.
  It says yes to the same people `on_site_can_touch_job(job_id)` does (→ *Materials on site*): the office on every job, anyone on the job's team list, a primary on a job they are the account manager of, and anyone on its crew or its schedule this week or last or with a clock session of their own on it.
  It says no to a person who still owes the job a paper, a digital twin, an archived account and a caller signed in to nothing.
  It is written out and does not call `on_site_can_touch_job`, which reads `jobs_ledger` under the caller's policies and so says yes to every job inside a function that runs as its owner.
  A change to who reads a job's row in `jobs_ledger` is restated in it, and the bed holds the two functions to the same answer person by person.
- **The three doors run as their owner**, because a helper reads neither a schedule's waits nor a bid's order log.
  `delivery_loads_for_job` answers a job's loads due today or overdue and not in, with no money and no other job's rows, and `[]` to a caller the gate refuses.
  `delivery_arrive` keeps the arrival under the caller's own id, and on **All of it is here** writes `gc_schedule_waits.done_on` or `bid_procurement_items.delivered_on` and no other column.
  `delivery_arrival_set_ticket` writes `ticket_id` on the caller's own arrival, on the company's day of the press, with a ticket the caller took and has not removed.
  Each refuses in words a caller signed in to nothing, a training account, a digital twin, an archived account and a person the gate refuses.
  A training account reads the loads and presses nothing.
- **A wait's job is its project's billing job**, which has no crew, so the press on a wait is the office's today.
  An order's job is the newest job made from the line's bid.
- `EXECUTE` is `authenticated`'s on the four, and nobody's but the owner's on `delivery_order_bid_of_job`.
- **A short load tells the office** (v2.9701, call 502-P4): `notify-job-change`'s kind `delivery_short` takes an arrival's id and no words.
  Only the person who took the delivery in may ask (`delivery_arrivals.by_user`), and only for an arrival answered `short`.
  The told are the office as `is_office_staff` names it (dev, master_technician, assistant, controller), never an archived account, a digital twin or the caller, and a job's primary is not told.
  The function claims `office_told_at` with the service role before it pushes, so a second ask tells nobody.

### Painted maps — lines and places on a job or a development (v2.7202, `20261113220000_painted_maps.sql`, punch list #345)

- **`painted_maps`**, **`painted_map_lines`** and **`painted_map_places`** (`docs/migrations/20261113220000_painted_maps.md`).
  One gate, **`painted_map_can_touch(job_id, development_id, created_by)`**, SECURITY INVOKER on purpose.
  A map on a job is read and added to by whoever passes `on_site_can_touch_job(job_id)` (→ *Materials on site*).
  A map on a development is read by whoever can see the development under its own RLS, or can see a job in it, or is on the team of a job in it (**`painted_map_on_development_team`**, SECURITY DEFINER, yes or no about the caller, closed to anon: a helper cannot read the ledger).
  A map on nothing is its maker's and the office's (`is_office_staff`).
  A line and a place follow their map through an `EXISTS` that reads `painted_maps` under the caller's RLS.
  **A task opens its map** (v2.7340, `20261115063000_task_painted_maps.sql`): `checklist_items.painted_map_id` and `checklist_tech_tree_group_tasks.painted_map_id` point a task at a map, and a second permissive SELECT policy, `painted_maps_select_on_a_task`, opens the map to whoever can read a task that carries it (**`painted_map_on_a_task_i_read`**, SECURITY INVOKER, so the task tables' own policies decide: the office, the task's maker and the people it is given to).
  With the read come the map's standing rules: the reader may add a stroke or a place, and renames, moves and removes nothing.
  **`task_painted_map_guard`**, a trigger on both task tables, refuses a pointer at a map the writer cannot read, so writing a task never opens a map.
- **Who changes what**: anyone who reads a map may add a stroke or a place, signed as themselves (`made_by`, `set_by` must be the caller).
  Changing or removing a stroke or a place is its maker's and the office's.
  Renaming a map, moving it to another home and deleting it are its maker's and the office's, and they must pass the gate for the new home too.
  **A job's own list of places** (v2.7792 the column `painted_maps.job_list`, v2.7795 the screens, punch list #393) is a painted map and has no rule of its own in the database: whoever may paint a map for the job may start its list, and its maker and the office may rename, unmark or delete it.
  Since v2.8195 (punch list #413, `docs/migrations/20261121203000_photo_spot_ground.md`) a second SELECT policy, `painted_maps_select_at_my_address`, reads a job's list to whoever may touch another job at the same customer address: `painted_map_at_my_address(map)` runs as the caller and is true when one of the job ids `painted_list_address_jobs(map)` names passes `on_site_can_touch_job`, and that function and `painted_address_jobs_of(job)` run as their owner, since a helper cannot read the ledger, and answer job ids and nothing else.
  A painted map that is not a list stays its own job's, a job with no customer address shares nothing, and `job_address_place_lists(job)`, what a job's window asks, runs as the caller and names the lists other jobs kept at the address only for a job the caller may touch.
  `note_painted_place_opened(place)` runs as the caller and counts an open on a place the caller can read and did not set, through the owner-run `painted_place_opened_bump`, and the count names nobody.
  The app is narrower than the table on one press: it offers **Throw this list away** to the office team alone (`isOfficeRole`) and offers no rename, since the list holds other people's places.
  **Put it on a job…** (v2.7227) is that move, from no job to a job the mover can open.
- **The bucket `painted-map-photos`** is private.
  Objects are named `<map id>/<file>`, and the policies read the map from `objects.name`, so whoever reads the map reads and adds its photos;
  removing one is its uploader's and the office's.
  Once the map is thrown away (`20261116234500_painted_map_photos_after_the_map.sql`), a file under its id is listed and removed by its uploader and the office and read by nobody else (`painted_map_stands` tells a map that is gone from one the caller cannot read), so a maker who is not office takes their own uploads with the map and a teammate's photo stays until the office removes it.
  Since v2.8678 (punch list #443, row 15, `20261127023116_test_painted_map_keeps_a_copy.sql`) a dev alone throws away a map whose name starts with ZZ through `throw_away_test_painted_map`, which copies the map with its lines, places, links and link opens into `deleted_records_archive` and deletes it, and the app then leaves its photos in the bucket.
  `restore_deleted_records` puts that map back as it stood, for a dev alone, and a task, a roadmap task or a Materials place that carried the map does not get it back.
  Everyone else's **Throw this map away**, and a dev's on a map not named ZZ, is the table's own delete, which keeps no copy.
- **A line is a shape**: `points` holds pairs of numbers, with no time for a point.
  Nothing here records where a person was or when.
- **Walking a line reads the walker's phone and nobody else's** (v2.7220).
  The readings, with their times, stay in that phone's own storage (`pipetooling-painted-walk:<user id>`) until the walk is saved or thrown away, and a day at most.
  No table holds them, no function receives them, and nobody in the office can see a walk in progress.
  What Save writes is the shape above, under the same gate as a line drawn by hand.
- The three tables carry the training blocks, the twin fence and the archived seal.
  Nothing signed-out reads them.
- **Who opened a shared link** (v2.7411, `20261116173000_painted_map_link_visits.sql`): **`painted_map_link_visits`** keeps the name a signed-out reader gave, the device the page was opened on, and where they were when they chose to show it.
  A row is **read by the office and whoever painted the map**, not by everyone who can open the map, and **written by nobody signed in**: the `painted-map-link` function writes it as the service role.
  The map's Share sheet lists these rows under **Who opened it** (since v2.7415);
  a reader the policy gives no rows sees no such list.
- **A shared link** (v2.7223, `20261114010000_painted_map_links.sql`): `/way/<code>` opens one map with no sign-in, through the `painted-map-link` edge function and nothing else (`docs/EDGE_FUNCTIONS.md`).
  The reader gets the map's name, lines and places with their words and photos, and no job, address, name or date.
  **`painted_map_links`** keeps a link's hash and never its code;
  Since v2.8627 (punch list #443, row 14) a dev alone puts an ended link of a map whose name starts with ZZ back through `desk.reopen` on `painted-map-link`, when it is not past its day.
  The function reads the caller's role and the map's name itself, and the table still lets a client only read.
  a row is **read** by whoever reads the map and **written** by nobody signed in (`authenticated` holds `SELECT` alone).
  **Making and ending a link** is the map's maker's and the office's, checked in the function against the caller's own RLS, and refused to an archived account, an account in training and a twin.
  A link ends by itself after ninety days, or on **End this link now**;
  an ended link, an expired one and a wrong code read the same on the page.
  Since v2.7414 the page asks a signed-out reader's name before the map and says what is kept;
  **Show where I am** says the company will see where the reader is, and sends the first point and then the latest to `painted_map_link_visits` through the function.
  Since v2.8105 a rough reading still being waited on is sent to nobody, an area is sent with its margin, and the page then says the company sees only that area.
  The sample page sends nothing.
- **On screen** (v2.7211): the line under the address in the job window's top band, on the Job Mode card and on the On my way sheet (`JobPaintedMapsStrip`), and under a development's address (`DevelopmentPaintedMapsStrip`), reads the maps under this gate, for every role that can open the job or the development.
  It has no role check of its own: a caller the gate turns away gets an empty list and sees only **＋ Paint a map**, and a save they may not make is refused by the database in words.
  In the window, the presses that change a line or the map, and **Share**, show for its maker and for the office (`isOfficeRole`);
  the database holds the same line.
  On the Share sheet, **Text the customer…** (v2.7338, named **Text it…** until v2.7790) shows for the office team alone (`jobBoxOffered`, the roles that write to a customer in Messages) and only on a map that is on a job;
  the text is the customer's box's own send through `quo-send`, so its holds and its roles are that box's.
  The Map page's **Painted maps** chip and Materials on site's map (v2.7228), and the *Painted maps* group in the header's search (v2.7227), read every map the caller can open under this same gate, and a read it refuses is an empty layer or list.
  The **Painted maps** section of a job's Documents tab (v2.7393) and the Documents page's **Painted maps** tab (v2.7409, drawn for everyone who opens the page) have no role check of their own either: row security decides the rows.

### Before we start — what must be true before a stage (v2.7997, `20261120033820_start_checks.sql`, punch list #382)

- **`start_check_bullets`**, **`start_check_marks`**, **`start_check_asks`**, **`start_check_their_days`**, **`start_check_decisions`**, **`start_check_arrivals`** and **`start_check_settings`**, with the company's lists in **`start_check_templates`** (`docs/migrations/20261120033820_start_checks.md`): a stage line's list of what must be true before the crew goes, each yes with how we know it, every ask, every day they gave for ready, Go and Hold, and what the crew found on arrival.
  The desk is **`start_checks_desk(job)`**: dev, master_technician, assistant and controller on every job, an estimator or a primary on a job they have a claim on (`is_job_people`), and a superintendent on their own job.
  The desk **reads and writes** a job's bullets, yeses, asks and days, and reads its decisions and arrivals.
  A primary reads no job's list beyond `is_job_people`.
  The crew is **`start_checks_crew(job)`**: on the job's team, clocked in on it, or a sub who reads it, and never a primary.
  Since v2.8243 a clock-in counts for 14 days, today and the fourteen before it by the session's work day (`docs/migrations/20261122031000_crew_days_start_checks.md`).
  The crew **reads** the bullets on them that are still on the list and their live yeses, and writes through one door alone, `start_check_arrive`.
  A helper on no job, a superintendent on no job, and an estimator or a primary with no claim read nothing.
  A job shut by its papers is shut here too (`job_shut_to_me` in each gate).
- **`start_check_decide(fixture, kind, open_then, hold_until)`** and **`start_check_take_back(decision)`** are the one door for Go and Hold, SECURITY DEFINER, for **`start_checks_may_decide(job)`**: the office and the job's superintendent, who reaches the press from Job Mode's job details since v2.8918 (the job window and the Development page do not open for the role).
  The name on a decision is read from the caller's own row.
  A Hold moves the stage's window in `job_stage_windows` with its length kept, which a superintendent could not write by hand.
  Both refuse a training account, a digital twin and an archived caller themselves.
- **`start_check_arrival_state(job)`** and **`start_check_arrive(fixture, not_as_told)`** are the look on arrival (v2.8110, `docs/migrations/20261120100000_start_check_arrive.md`), SECURITY DEFINER, for the job's crew and its desk.
  The first reads the one stage whose days of ours have come with the bullets on them nobody of ours has seen, since the crew reads no stage window.
  The second keeps the arrival, a yes we saw for each bullet as told in the caller's own name, and on a No takes their word back and inserts one `dispatch_requests` row as a stage check.
  It refuses a training account, a digital twin and an archived caller itself, and a No on a bullet that is not on the list to look at.
  It refuses a second answer at a stage in words that name who answered first (v2.8178, `docs/migrations/20261121150500_start_check_arrive_once.md`), so one person's **Yes, all as told** never replaces another's No.
  Since v2.8238 (`docs/migrations/20261122030000_start_check_arrive_again.md`) it keeps a later No on a bullet we saw as a yes, and an answer to a bullet that is asked about again, each as an arrival of its own.
  Since v2.8368 (`docs/migrations/20261123100000_start_check_arrive_shown.md`) it takes a third argument, the bullets the card showed, and marks those alone, with the same grants and the two-argument call still resolving.
  Both functions read what there is to look at from `start_check_to_look(fixture)`, a definer function nobody signed in may call.
  The crew holds no insert or update grant on any `start_check_*` table, so this function is the only way a crew member writes there.
- **`start_check_windows(job_ids)`** reads our window's two days for the desk, SECURITY DEFINER, since `job_stage_windows` is read by no primary.
  It answers only for a job whose desk the caller is on, and nothing for an archived caller.
- The company's lists are read by everyone signed in and written by the office (`is_office_staff`).
  A site's settings row is read by whoever reads the site and written by the office, and a job's row follows the job's desk.
- The GC's page reads and writes these tables only through `customer-portal` and `submit-portal-request`, as the service role (v2.8018, `_shared/startChecksPortal.ts`).
  It reads a job only when the job's GC is the link's customer, the job shares its stage dates, and the job's own `shows_on_gc_page` is on.
  It shows the bullets on them with the eye on, and never a bullet of ours.
  An answer from the page is held against what the page shows at that moment, and is kept in the customer's name with `source: 'portal'`.
- `anon` holds no grant, and a signed-in person holds only the grants that have a policy.
  The read-only blocks, the twin fence and the archived seal stand on all eight tables.

### Trips — a trip to a site away from home (v2.7655, `20261117234500_trips.sql`, punch list #379)

- **`trips`**, **`trip_people`**, **`trip_jobs`** and **`trip_dismissals`** (`docs/migrations/20261117234500_trips.md`): a trip on a development, or on a job with no development, its people with their days, the jobs its work goes on, and the days somebody said were *Not a trip*.
  One gate names the audience, **`trips_office()`**: dev, master_technician, assistant, controller and primary, the Development page's office door.
  Those five **read and write** every row of all four tables.
  A person on a trip **reads** that trip, who else is on it and its jobs, through **`trip_is_mine(trip_id)`**, a SECURITY DEFINER with `row_security = off` that answers yes or no about the caller (`trips` and `trip_people` would otherwise ask each other).
  A person on a trip writes nothing, a helper on no trip reads nothing, an estimator reads nothing, and `anon` holds no grant.
  A *Not a trip* line is the office's alone and is kept in the keeper's own name (`dismissed_by = auth.uid()`).
- **`trip_save(p, p_dry_run)`** is the one write door, SECURITY INVOKER, so the policies above decide who: a trip saved whole (its fields, its people, its jobs) or not at all, and a dry run that writes nothing.
  It touches the trip's own three tables and no other: no clock row, bill or cost.
- The read-only blocks, the twin fence and the archived seal stand on all four tables.
- **The Trips look** (v2.7661) is drawn for the Development page's office door alone, the same five roles, so whoever sees the look reads its rows.
  An estimator's page has no Trips look and no door to a first trip, and the page never asks for a trip on that door.
- **The phone's acts** (v2.7700, `docs/migrations/20261118030000_trips_phone.md`): the crew gets no write policy on the trip tables.
  **`trip_phone(p)`**, a SECURITY DEFINER, starts a trip, joins one, paints the caller's own today and ends a trip, for a caller that **`trip_crew_on_job(job)`** says is working the job: on its crew or schedule (`helper_on_job`), or clocked in on it today or yesterday.
  It writes the caller's own `trip_people` row, the server's own today and the trip's job link, and no other person's day.
  **`trip_phone_state(job)`** tells that same caller the job's site, their own open trip there, and crewmates' open trips by first name and first day, since a crew member reads no trip row they are not on.
  A training account, a digital twin and an archived caller are refused by the functions themselves, because a definer stands behind the tables' fences.
- **The trip's number** (v2.7703, `docs/migrations/20261118040000_trip_numbers.md`): `trips.trip_number` is handed out by the `trips_take_number` trigger, a SECURITY DEFINER, and held through every update, so no role sets or changes it.
  Since v2.7884 the trigger hands a trip that moves to another home a number there, and no role names that number either (`docs/migrations/20261118233000_combine_carries_job_held_trip.md`).
  **`trip_number_counters`** has row security on, no policy and no grant: nobody reads or writes it but that trigger.
- **Put on a bill** (v2.7756, punch list #391, `docs/migrations/20261118060000_trip_bill_line.md`): `jobs_ledger_fixtures.trip_id` is the trip a line came from, and one function sets it.
  **`trip_put_on_job_line(trip, job, amount, name, words, dry_run)`**, a SECURITY DEFINER, writes one work line for a trip marked Extra, the job's total and one History row, for the four roles that may add a discount to a job: dev, master_technician, assistant and controller.
  A primary reads every trip and may not press, and a crew member on the trip may not either.
  Since v2.7867 the same press sits on a job's Bill tab, in the strip **Extra trips not on a bill**: the strip draws for the five roles that read every trip, on a job in a development, and its press for the same four.
  The caller must read the trip (`trips_office()` or `trip_is_mine`) and the job (`can_read_job_activity`), and the job must be one of the trip's jobs, the job that holds the trip or a job of its site.
  It refuses the GC desk's billing job, whose total is not its lines.
  Since v2.7862 (`docs/migrations/20261118223000_discount_refuses_gc_billing_job.md`) `apply_job_discount` refuses that job too, for every role, and Bill Customer says why in the press's place.
  Since v2.7769 the window leaves that job out, read from `gc_projects` under the GC office door, which the four roles all hold.
  **Open Change orders** on a job held that way is drawn for the GC money team alone (dev, master_technician, controller: `canSeeGcMoney`), since Change orders are theirs, and an assistant is told who writes the change order.
  A training account, a digital twin and an archived caller are refused by the function itself, because a definer stands behind the tables' fences.
  The line is read and changed under the line table's own policies, like any line, and deleting the trip clears the mark and leaves the line.
- **Split in two** (v2.7891, `docs/migrations/20261119010000_trip_split.md`): **`trip_split(trip, from_day, dry_run)`** cuts a trip at a day into two, for the trips office: dev, master_technician, assistant, controller, primary.
  It is a SECURITY INVOKER that writes through `trip_save` twice in one call, so the trips tables' own policies refuse a training account, a digital twin and an archived caller, and a person on the trip who is not in the office cannot split it.
  The press is drawn for the reader who can change the trip.
- **Join with the next** (v2.7963, `docs/migrations/20261119180000_trip_join.md`): **`trip_join(trip, next_trip, dry_run)`** makes a trip and the trip that went out next on the same home one trip, for the trips office: dev, master_technician, assistant, controller, primary.
  It is a SECURITY INVOKER that writes through `trip_save` and deletes the next trip in one call, so the trips tables' own policies refuse a training account, a digital twin and an archived caller, and a person on the trip who is not in the office cannot join it.
  **`trip_join_line(trip, next_trip, move)`** is the one definer step: it reads what the two trips hold of a job's lines and ties a line only the next trip holds to the joined trip, for the trips office and only for a trip and its next trip, and it refuses a training account that asks for the move, a digital twin and an archived caller itself.
  A primary, who cannot put a trip on a bill, can join two trips and so carry a line's tie from one to the other.
  No price, bill or total changes when a tie is carried.
  **`trip_next_id(trip)`** is a SECURITY INVOKER read under the caller's own policies.
- **Deleted trips** (v2.7800, `docs/migrations/20261118100000_trips_deleted.md`): a deleted trip is kept in `deleted_records_archive`, its row, its people and its jobs under the trip's id.
  The people and the jobs are kept only when the trip itself went, so a save that rewrites them and a deleted job that takes its link leave nothing.
  **`trip_deleted_list(site)`**, a SECURITY DEFINER, reads a site's deleted trips that nothing has put back, for the trips office alone: dev, master_technician, assistant, controller and primary.
  A person who was on the trip reads no deleted one, and the archive table itself stays dev-only.
  A digital twin and an archived caller are refused by the function itself, because a definer stands behind the tables' fences.
  Putting a trip back is `trip_save` under the trip's own id, under the trips tables' own policies, so no new write exists.
  Since v2.7963 the list names the trip a deleted one was joined into (`joined_into`), and the fold draws no **Put back** for it.
  Since v2.8127 the save refuses a trip that was joined away, whatever door it comes through, the dev's `restore_deleted_records` included.
  The refusal is a definer trigger on `trips` (`trips_refuse_joined_back`), which reads the trip's newest delete that nothing has put back and refuses the insert in words when that delete carries `joined_into`.
  A trip made again settles its archive rows (`trips_settle_archive`), so the dev's Recently deleted never offers a living trip.
  Since v2.7860 (`docs/migrations/20261118203000_trip_line_tie.md`) the trip's capture keeps the id of the line it held, and the same trigger ties that line to the trip made again, as a SECURITY DEFINER, only when the line is still there and tied to no trip.
- **How far is far** (v2.7888): `app_settings` `trips_far_miles_v1`, the miles from the shop that make a site a trip from home, is read by every signed-in user, as `app_settings` is, and set by a dev alone under the table's own dev policy.
  No key-scoped policy and no migration: the **Trips** card on Settings → Jobs, bills and liens is mounted for a dev, and anyone else's write is refused by the table.

### Stage checklists — the office's questions and the crew's answers (v2.6077, `20261029210000_stage_checklists.sql`)

- **`stage_checklist_templates`** (punch list #164, `docs/migrations/20261029210000_stage_checklists.md`): the company's rows (`job_id` null) **read** by everyone signed in (the crew reads the questions on the phone);
  **insert / update** the office, `is_master_or_dev() OR is_assistant()` (so the controller too), through the job window's Documents tab since v2.6581 (punch list #237 PR 4, `docs/migrations/20261106130000_stage_checklist_company_authoring.md`: the add box's company pick, the take-off with its reason in `retired_why` and `retired_by_name`, the order), where Settings → Jobs, bills and liens → Stage checklists was the editor and is now a read-only mirror;
  **delete** dev only, and the app never deletes: a question taken off is retired, so the answers already given keep their words.
  Since v2.6328 (punch list #237 PR 1, `docs/migrations/20261102050000_stage_checklist_job_items.md`) a row with `job_id` and `fixture_id` is an item added for one job's stage: **read** by whoever may stamp the job's stages, `can_report_stage_progress(job_id)`;
  **insert** by the office set above or by whoever authors on the job, in their own name, `created_by = auth.uid() AND stage_checklist_may_author(job_id)`, through the sheet or, for the office, the job window's Documents tab;
  **update** by the office, or by the adder to retire a live item and nothing else, `created_by = auth.uid()` on a row with `retired_at` null, coming out `retired_at` set and `retired_by = auth.uid()`, and a trigger refuses an adder's update that changes any other column.
  A trigger holds the stage to the job.
  The technician answers and notes;
  they do not add.
  An item counts toward ready like a company question.
  **Who authors** (v2.6347, punch list #237 PR 1b, `docs/migrations/20261102084500_stage_checklist_skips_and_authors.md`) is one function, `stage_checklist_may_author(job)`: the office anywhere, a superintendent on their own job (`superintendent_report_job_anchor_allowed`, the assigned project or the job's team), an estimator on a job they priced (`jobs_ledger.bid_id` to `bids.estimator_id`), never a digital twin.
  The client asks it for a superintendent or an estimator (`canAuthorOnJob`), so they meet no press on a job that is not theirs;
  both have the read-only pane, so the strip's sheet is their door.
  **`reorder_stage_checklist_items(stage, ids)`** (`SECURITY DEFINER`;
  EXECUTE `authenticated`) puts a stage's own checks in order for whoever authors on the job, whoever added them, since an adder's own update is the retire alone;
  the read-only statement trigger fires inside it.
  **`promote_stage_checklist_item(item)`** (`SECURITY INVOKER`;
  the office alone, never a twin) copies a job item's words and photo ask to a new company row with `promoted_from`, retires the job's row and moves the job's answer to the copy, under the office's own policies.
- **`stage_checklist_skips`** (v2.6347): a company question left off one job's stage with who and why.
  **Read** by whoever may stamp the job's stages, `can_report_stage_progress(job_id)`;
  since v2.8881 (punch list #400, `20261129054642_primary_scope_stage_checklist.sql`) the restrictive `primary_scope_stage_checklist_skips` holds a primary to a job whose reports they read, a job they are on the crew or schedule of, or a skip of their own, and the field report's chips ask `report_checklist_skipped(job)` (`SECURITY DEFINER`, behind the same gate), which answers the skipped stage and question pairs alone;
  **insert** by whoever authors on the job, in their own name, `skipped_by = auth.uid() AND stage_checklist_may_author(job_id)`;
  **update** only to put back, on a live row, in the presser's own name, by whoever authors on the job, with `authenticated` granted `UPDATE` on `put_back_at` and `put_back_by` alone;
  **delete** dev only, and the app never deletes: the row closes and stays.
  A trigger holds the stage to the job and the question to a live company row.
  Training mode's blocks and the digital-twin fence apply (no `bid_id`, so a twin writes nothing here).
- **`stage_checklist_answers`**: **read / insert / update** by whoever may stamp the job's stages, `can_report_stage_progress(job_id)` (the stage progress gate of v2.3192: dev, master, assistant, controller, primary, superintendent, estimator, or a field user on the job's team, clocked in on it, or under the sub rule);
  **delete** the office.
  A row's `job_id` is always its stage line's (`stage_checklist_answers_on_stage_job`, v2.6350), so the gate asks about the job the stage is on, whatever job the writer names.
  Since v2.6563 (punch list #237 PR 2, `docs/migrations/20261106040000_stage_checklist_signature.md`) the trigger `stage_checklist_answers_signed_row_locks` holds a signature whole and the signer's own (`signed_by = auth.uid()`, with the printed name, the mode, a drawn mark's path and `signed_answer_hash`, or the write is refused), a take-back the presser's own with its reason (`voided_by = auth.uid()`, `void_why`), and a signed or voided row's pick, note, stamp and signature frozen;
  one live row per stage and question (`stage_checklist_answers_live_idx` where `voided_at` is null).
  Since v2.8881 (punch list #400) the restrictive `primary_scope_stage_checklist_answers` holds a primary to a job whose reports they read (`primary_can_read_job_reports`), a job they are on the crew or schedule of (`helper_on_job`), or a row they answered themself, and the field report writes its photo answer through `report_photo_answers_question` (`SECURITY DEFINER`, behind `can_report_stage_progress`, never a training account, a digital twin or an archived one), so a primary still answers on any job.
  **`stage_checklist_records`** (v2.6571, PR 3, `docs/migrations/20261106050000_stage_checklist_records.md`) are **read** under the same gate, `can_report_stage_progress(job_id)`;
  no policy lets anyone insert or update them — `stage_checklist_record_settle(fixture)` (`SECURITY DEFINER`, called by the settle triggers on the answers, the templates and the skips) files a version and marks a filed one amended, and `amend_stage_checklist_record(record, why)` (`SECURITY DEFINER`;
  EXECUTE `authenticated`) does the same by hand for whoever authors on the job, `stage_checklist_may_author(job_id)`;
  since v2.8881 the restrictive `primary_scope_stage_checklist_records` holds a primary to the same jobs, or a record they filed themself;
  **delete** dev only.
  The private bucket **`stage-checklist-photos`** (2 MB a file, images only) holds a question's photo as `<job_id>/<answer_id>.jpg` until the photo sweep files it in Drive and deletes it, and since v2.6563 a drawn signature's trimmed PNG under `<job_id>/sig/`, read under the same job-folder policy and never swept (the sweep reads `photo_storage_path` alone);
  its insert and select policies read the job from the path through the same gate.
  Since v2.8881 the select policy also holds a primary to the jobs whose reports they read, the jobs they are on the crew or schedule of, and their own uploads.
  Training mode's blocks and the digital-twin fence apply (no `bid_id`, so a twin writes nothing here).
- **A stage check sent to Dispatch** (v2.6360, punch list #245 PR 1, `docs/migrations/20261102113000_stage_check_dispatch.md`): a `dispatch_requests` row with `pending_action = 'stage_check'`, `fixture_id` and `checklist_question_id`, under the table's own policies and nothing new: **insert** by anyone signed in, in their own name (`from_user_id = auth.uid()`), so every role that fills a sheet may send;
  **read** the sender's own rows (the phone's *With Dispatch* chip), a dev and the dispatch group;
  **update / close** a dev and the dispatch group alone, the sender never their own.
  A partial unique index keeps one open request per check per stage.
  The guard trigger lists neither new column, so Dispatch may re-point a request from the context window (PR 2).
  Since PR 2a (v2.6494, `docs/migrations/20261104170000_stage_check_self_close.md`) the request **closes itself** when the check is settled, through `SECURITY DEFINER` triggers that close in the settler's name (their shared close `stage_check_close_settled` is revoked from `PUBLIC`, `anon` and `authenticated`, so nothing but the triggers runs it), so a crew member's answer closes a row they could never update;
  the guard admits it, since it holds the content columns alone.
  Since PR 2b (v2.6495) a note Dispatch writes on an open stage check also pushes the sender (`notify-dispatch-request` mode `replied`: the dispatch group and a dev), the sender reads it under the row through the notes policy's own-request read, and the context window draws **Reply and close** for the dispatch group and a dev but never for the sender of that check, who settles it on the sheet instead.

### Expected hours — a project's target, set in the open (v2.6321, `20261102041411_job_expected_hours.sql`)

- **`job_expected_hours`** (punch list #242, `docs/migrations/20261102041411_job_expected_hours.md`): one row per change, append-only;
  the row with no `cleared_at` is the target the Projects board and the superintendent's phone read.
  **read** the board's roles (`can_read_project_board()`, since v2.6352) and whoever sees the job in the ledger under their own RLS, so a superintendent reads every project's number and its reason;
  **insert / update** `can_set_job_expected_hours()` = `is_master_or_dev() OR is_assistant()` (the leader and the office, the controller through `is_assistant()`) on a job the caller can see, and only through `set_job_expected_hours(job, hours, from_hours, why)` and `clear_job_expected_hours(job)` (`SECURITY INVOKER`, so RLS binds them);
  **delete** dev only, for a mistake.
  The target never changes `job_budgets` or the Costs tab's baseline.
  Training mode's blocks and the digital-twin fence apply.

### Report photos — the camera-first field report (v2.6083, `20261029220000_report_photos.sql`)

- **`report_photos`** (punch list #189 PR 5b, `docs/migrations/20261029220000_report_photos.md`): **read / insert** by whoever may stamp the job's stages, `can_report_stage_progress(job_id)`;
  **update** by the taker only;
  **delete** by the taker only while no report holds the row (a form closed without saving discards its shots).
  The private bucket **`report-photos`** (2 MB a file;
  JPEG, PNG, WebP) holds a shot as `<job_id>/<photo_id>.jpg` until the photo sweep files it in Drive and deletes it with the service role;
  its policies read the job from the path through the same gate, and the taker may delete their own unsaved object.
  Since v2.6219 `stage_checklist_answers.report_photo_id` names a row here when the shot answers a checklist question, and triggers mirror the row's Drive standing onto the answer.
  **`app_settings.report_photo_size`** (`small` · `medium` · `large`) is written by a master or a dev through a key-scoped UPDATE policy (the `gc_card_bill_on_v1` pattern) on Settings → Jobs, bills and liens → Photos.
  Training mode's blocks and the digital-twin fence apply (no `bid_id`).
- **Task cards: lines, ticks and photos** (v2.6592, punch list #273 PR 1, `docs/migrations/20261106230000_task_cards_progress.md`): two gates as functions, **`can_see_checklist_instance(uuid)`** (the office `is_dev_or_master_or_assistant()`, an assignee on `checklist_instance_assignees`, or the card's writer through `checklist_item_created_by_auth_user`: the day row's own read rule) and **`can_work_checklist_instance(uuid)`** (the office or an assignee: its update rule), both `SECURITY DEFINER`, EXECUTE `authenticated`.
  **`task_criteria`** (a Done when… line on a card's definition or on a roadmap task, one of the two): **read** where the parent is readable under its own policies (an item of the caller's that points at the roadmap task counts);
  **insert / update / delete** by `can_write_task_criteria(item, task)`, on a card whoever may write the card (the office, or its writer under `can_define_task_style_checklist_items()`), on a roadmap task whoever `can_edit_checklist_tech_tree_structure_for_roadmap`;
  an insert in the writer's own name.
  **`task_criteria_checks`** (a line's tick on one day row): **read** `can_see_checklist_instance(instance_id)`;
  **insert** `can_work…` in the ticker's own name;
  **update / delete** `can_work…` (an untick deletes;
  the thread's `criterion` events keep the history;
  a reopen clears a day row's ticks through `a_task_percent_keeps_done`).
  **`task_photos`** (a shot at a %, at the finish or on a line): **read** `can_see…`;
  **insert** `can_work…` by the taker;
  **update** the taker;
  **delete** the taker while `filed_at` is null.
  The private bucket **`task-photos`** (2 MB, images, `<instance_id>/<photo_id>.jpg`) reads the day row from the path through the same two gates;
  the taker may delete their own object.
  The thread's insert policy keeps its name and admits `progress` (with its `percent`) and `criterion` beside `comment`, in the actor's own name.
  The `checklist_instances.percent_complete` column rides the day row's existing update policy (the office or an assignee).
  Training mode's blocks, the twin fence and the archived seal apply to the three tables.
- **Task places** (punch list #328, v2.7058 to v2.7067;
  `docs/migrations/20261112220000_task_places.md`, `…230000_roadmap_task_places.md`, `20261113000000_task_spot_photos.md`, `20261113010000_task_place_from_the_spot.md`): a task's place rides on its own row, so whoever reads the task reads the place and whoever edits the task (the office or its maker;
  for a roadmap task, whoever may edit the roadmap) sets or moves it.
  The giver's photo of the spot is in the `task-spot-photos` bucket: **`can_write_task_spot_photo(name)`** is `can_write_task_criteria` read from the object's name, and reading asks the task's own table.
  **`add_task_place_from_the_spot`** lets the office or an assignee (`can_work_checklist_instance`) add a place a task lacks from a phone's reading within 46 m, and refuses a training account, a digital twin, an archived account and any task that already has a place.
  **The way in** (punch list #345 step 5, v2.7342): a place may carry a painted map (`painted_map_id`, → *Painted maps*, *A task opens its map*).
  It is written by whoever may write the task, the database refuses a map the writer cannot open, and the doer's card reads the map under the caller's own RLS with no role check of its own: a map the reader may not open, or one that is gone, leaves the place as it was.
  Since v2.7364 a task may carry a map and no place (the **Map** press;
  a roadmap task since v2.7368), written by the same people under the same guard, and a map painted from that press (v2.7366) is on no job: its maker's and the office's, and whoever reads a task that carries it.
- **Task Mode tools: what the doer may do** (punch list #369, v2.7542;
  `docs/migrations/20261117120000_task_doer_acts.md`): four narrow `SECURITY DEFINER` functions behind one gate, `task_doer_may` (the office or an assignee of the day row through `can_work_checklist_instance`, never a training account, a twin or an archived account): **`task_move_day`** moves a one-time task's due day, **`task_no_longer_applies`** closes a one-time task that is neither a roadmap nor a vehicle task with a reason, **`task_hand_on`** swaps one person for another on the same task (the office may name whose;
  the taker must be able to sign in), and **`task_add_map`** puts a map the caller painted on a task that has none.
  Each writes its own line in the thread (`moved`, `dropped`, `handed`, `map`), kinds no client may insert by hand;
  `stuck`, `unstuck` and, since v2.7551 (`20261117130000_task_skipped_line.md`), `skipped` are inserted like a note, by whoever reads the row.
  The task's maker and the office keep every right they had.
  On the screen **⋯ More** is drawn for whoever holds the task, with only the rows that task allows (`taskMoreChoices`);
  **＋ Add a task for me** and **Follow-up** are drawn for the roles of the header's Task press (`showHeaderTaskChecklistButton`), so never for a superintendent, who may not write a task (v2.7537);
  the office's **Forward** calls `task_hand_on` too since v2.7548, and My Inbox's since v2.7563.
- **The team's week, the Monday email** (v2.6603, punch list #273 PR 5, `docs/migrations/20261106233000_people_week_email.md`): **`people_week_email_requests`** takes a row only in the caller's own name as its own recipient, and only from the office (`is_dev_or_master_or_assistant()`, primaries included) or with `people_user_ids` equal to exactly the caller;
  **read** requester, recipient or a dev;
  **delete** a pending row's requester or recipient, or a dev;
  no client UPDATE.
  Its payload, `get_people_week_payload(uuid, uuid[], date)`, runs for the service role only, and `people-week-email` holds the same office set for Preview and the test, narrowing anyone else to their own week.
  The four fences apply.
- **`uploaded_photos`** (v2.6264, `20261101084330_uploaded_photos_view.sql`, punch list #232 PR 1): a `security_invoker` view that reads `report_photos`, `job_box_photos`, `stage_checklist_answers` (never an answer that names a report photo, the same shot) and `message_attachments` as one shape, newest first, with an inner join on `jobs_ledger`.
  Every branch reads under its own table's policy, so the stage-progress gate holds for report and checklist photos, the ledger-or-team gate for box photos, and the office team and the estimator for a text's or an email's picture;
  the ledger join keeps a primary's or a superintendent's list to their own jobs;
  `anon` reads nothing;
  no table is made, so no fence.
  Documents → **Photos** (v2.6270) reads it for everyone who opens the page, the chips a role cannot use left undrawn.
  Since v2.6359 (punch list #244) a fifth branch, `job`, reads `job_photo_notes` under that table's own gate;
  since v2.6635 (punch list #273, `20261107093000_uploaded_photos_task_branch.sql`) a sixth, `task`, reads `task_photos` under `can_see_checklist_instance` with no job, the card's title as the caption and the joins on the card's tables left, so a title the reader may not see never hides the shot;
  since v2.8215 (punch list #306 PR 9, `docs/migrations/20261121222237_uploaded_photos_bid_branch.md`) a seventh, `bid`, reads a bid's standing photos from `bid_photos` under that table's own gate, so whoever reads the bid reads the row and nobody else does: the office and an estimator on every bid, a primary only on a bid they estimate, manage or made, and a superintendent, a helper and a subcontractor none.
  The `bid` row names the bid and no job, and the branch joins no job, so it tells an estimator nothing about a job.
  A picture a text already carries is left out of the `bid` branch for a reader who can read the text's line and stays in it for a reader who cannot, so each reader sees it once and nobody sees a row their own read of `bid_photos` would refuse.
  The Job photos window lists the photos of the bid a job was won from as *From the bid*, read through the same view, so a crew member with no read of the bid sees the job's photos alone.
  Since v2.8882 (punch list #306 PR 6) the Bid Board draws a **J** camera and a **J** folder beside a bid's own **B** pair once the bid has a job, for whoever reads the bid: the office, an estimator, a primary on their own bids.
  The pair's four facts (the job's id, number, Drive folder link and photo count) come from `bid_board_job_doors` (v2.8863, `docs/migrations/20261129052954_bid_board_job_doors.md`), which answers only for a bid the caller reads, and no `jobs_ledger` policy changed, so an estimator still opens no job.
  Since `20261129155812` the number is the job's HCP number and its Click number, each as the job has it, through the same gate (`docs/migrations/20261129155812_bid_board_job_doors_click_number.md`).
  The J camera opens the Job photos window, which `job-photos` already answers for an estimator.
  That window's rows from `uploaded_photos` still join `jobs_ledger` under the reader's own policies, so an estimator reads a job's photos by file name, without the words.
- **`job_photo_notes`** (punch list #244, `docs/migrations/20261102171500_job_photo_notes.md`, v2.6359): **read / insert** by whoever may stamp the job's stages, `can_report_stage_progress(job_id)`;
  a primary passes that gate on any job, so since v2.7936 (punch list #400, `20261119102000_primary_scope_job_photos.sql`, the SQL bed `primary-scope-job-photos`) the RESTRICTIVE `primary_scope_job_photo_notes` policy and the bucket's read policy hold a primary to their own shot, a job whose reports they read (`primary_can_read_job_reports`) or a job whose crew or schedule they are on (`helper_on_job`);
  **update** (the words, the stage) by the taker, or by the office and the estimator (`is_office_or_estimator`), so the office may fix a photo's description later;
  **delete** by the taker only while `added_at` is null (a window closed without the press discards its shots;
  an added photo stays, Drive is its home).
  Since v2.9623 (`20261209220000_job_photo_notes_filed_by_server.sql`, the SQL bed `job-photo-notes-filed-by-server`) a photo's filing is the server's: the trigger `job_photo_notes_hold_filing` starts a signed-in caller's new row with no `drive_file_id` and no `filed_at`, takes a `storage_path` only at the row's own place, and keeps all three through a signed-in caller's change.
  The photo-save sweep writes them with the service role.
  The private bucket **`job-photo-notes`** (2 MB a file;
  JPEG, PNG, WebP) holds a shot as `<job_id>/<photo_id>.jpg` until the photo sweep files it;
  its policies read the job from the path through the same gate, and the taker may delete their own object.
  The Job photos window (v2.6365) opens for every role from the Pipeline row's camera icon and the phone card's ⋯ sheet, and since v2.6368 from the Job Mode card's Photos line and the job window's Documents tab;
  a field user sees the jobs the gate lets them see (on the team, clocked in, or under the sub rule).
  Training mode's blocks and the digital-twin fence apply.
  Since v2.9708 (punch list #497, PR 1) **Mark it** is offered under a photo the person has just added in the window, so whoever may add a photo may keep a marked copy of their own new one.
  The copy is a `job_photo_notes` row under the same policies, and `marked_of` (v2.9706) adds no gate: the key only refuses a delete of a photo from under its copy.
- **`counter_tickets` · `counter_ticket_pages`** (punch list #295 PR 1, `docs/migrations/20261109190000_counter_tickets.md`, v2.6812): a photo of a supply house ticket or a receipt.
  **Read** by the person who took it, the office (`is_office_staff()`: dev, leader, assistant, controller) and the holder of the card its charge is on (`counter_ticket_charge_is_mine`);
  the pages and the private bucket **`counter-tickets`** (10 MB a file;
  JPEG, PNG, WebP, PDF;
  `<uploader>/<ticket_id>/<page_id>.<ext>`) follow the ticket through `counter_ticket_visible`.
  **Insert / update** by the taker on their own and by the office on any;
  nobody deletes one (`removed_at` hides it).
  The trigger `counter_tickets_guard` holds what a taker may not do: tie a ticket to a charge on another person's card, change the job of or remove a ticket the office has used (`used_at`), or write the office's columns (`used_at`, `paid_other`, `supply_house_invoice_id`).
  In Drive a ticket's pages sit under **Team only › Tickets** in the job's folder, so whoever opens that folder reads them;
  they never land in Customer Pictures.
  For the ticket sheet's first chip (PR 2, v2.6815, `docs/migrations/20261109200000_po_code_read_by_its_person.md`) a person also **reads** the PO codes made for them (`material_po_generator_entries.for_user_id`) and the supply house such a code names;
  every other code and house stays the office's.
- **`receipt_requests` · `receipt_links`, and a receipt link with no sign-in** (punch list #299 PR 1, `docs/migrations/20261113061500_receipt_requests.md`, v2.7101): a receipt asked for on a card charge, one row a charge, and the codes that open it.
  A request is **read** by the office (`is_office_staff()`) and by the holder it names;
  a link, which holds a code's SHA-256 and nothing a reader could open, by the office.
  **Nobody writes either from the app**: no insert, update or delete policy for any role, and no grant for a visitor.
  The `receipt-link` function writes them as the service role, after it has checked the link's ten-letter code (the page at `/r/<code>`, which reads one charge's store, amount, day and the holder's first name, and adds a page to that charge's ticket) or that the caller is the office (**Copy the receipt link**;
  an archived or a training account is refused).
  `receipt_request_ensure` is executable by the service role alone.
  A ticket written through a link carries `source = link` and `match_kind = link` and is read as any `counter_tickets` row.
  **The text** (PR 2, v2.7142, `docs/migrations/20261113140000_receipt_texts.md`): the switch `app_settings` `receipt_texts_v1` is read by every signed-in user and changed by the owner or a dev alone (`master_or_dev_update_receipt_texts`, `is_master_or_dev()`);
  Settings → Phone and texts draws its card for those two roles (`canSwitchTexts`).
  The trigger `receipt_texts_stamp` writes the day it went on from the database's clock and turns a value that does not read into off, for any writer.
  `receipt_texts_due()` and the `receipt-request` function's sweep run for the service role alone (the sweep by `X-Cron-Secret`);
  since v2.8697 the function has one other caller, the office's **Text again**, below;
  the sweep writes the request's text columns, and the Team queue reads them under the request's own policy, so the office sees every charge's line and a holder only their own.
  **The office's items** (v2.7148, `docs/migrations/20261113150000_receipt_requests_office.md`): `receipt_requests_to_chase()` hands the office (`is_office_staff()`, never an archived caller) each open request the text cannot finish, with the charge's store, amount and day, which an assistant does not read on `mercury_transactions`;
  everyone else gets no rows.
  `receipt_requests_set_done(ids, done)` is the office's **Got it** and its Undo, the one write a signed-in person makes to a request;
  a training account, an archived one and every other role are refused (`42501`).
  **Text again** (v2.8697, `docs/migrations/20261127064100_receipt_text_again.md`) is the office's too: the `receipt-request` function reads the caller's JWT, asks `is_office_staff`, refuses an archived caller and a training account with 403, and writes `again_at`, `again_by` and `again_count` as the service role.
  No policy lets a signed-in person write those columns.
  The receipt chip on Banking and Job Summary (v2.7152) is no new permission: it reads `counter_tickets` and `receipt_requests` as the viewer, so the office sees every charge's state, a holder sees their own, and anyone else sees no chip.
- **`users.card_name` · `photo_path` · `photo_crop`, and the bucket `person-photos`** (punch list #313 PR 1, `docs/migrations/20261111200000_person_card_facts.md`, v2.6941): the name on a person's business card, and their headshot with where it sits in its ring.
  **Written** by the person on their own row and by the office on anyone's (dev, master_technician, assistant, controller), through the two policies that already carry a name, a phone and a note;
  the columns are plain profile fields.
  The private bucket **`person-photos`** (2 MB a file;
  JPEG, PNG, WebP;
  `<users.id>/<file>`) is **read and written** by the person in their own folder and by the office (`is_office_staff()`) in every folder, and by nobody else.
  Its write policies refuse a training account and a digital twin themselves.
  `users_photo_path_own_folder` keeps a row from pointing at another person's picture.
- **`in_kind_arrangements` · `in_kind_lines` · `in_kind_line_payments`** (punch list #301 PR 1, `docs/migrations/20261110071633_in_kind_arrangements.md`, v2.6827): a deal where work is paid with something other than money, what was given, and the In kind payments each line wrote.
  **Read** by the office (`is_office_staff()`: dev, leader, assistant, controller).
  A deal is **inserted / updated** by the office in its own name and **deleted** only while no live line stands on it.
  A line and its payments are written by no one directly: `in_kind_line_add`, `in_kind_line_remove` and `in_kind_line_set_cost` (office only, SECURITY DEFINER) write them, and `in_kind_arrangement_set_jobs` writes `jobs_ledger.in_kind_arrangement_id`, which anyone who reads the job reads.
  The screens over them show to the office alone (`isOfficeRole`): the customer page's card, the chip (v2.6845), the Job window's strip and Bill Customer's question (v2.6848).
  Any other role, or a failed read, gets no chip and no question (`useInKindStandings`).

- **`sub_papers` · `sub_paper_acks` · `sub_paper_job_counters`** (punch list #350, `docs/migrations/20261117040000_sub_papers.md`, v2.7474): the register of a sub's papers, what a sub said back, and the per-job counter behind `WS-<job>-<n>`.
  **Read** `sub_papers` and `sub_paper_acks` by the office (`is_office_staff()`), nothing else by policy, and every write privilege is revoked from `anon` and `authenticated`.
  The counters have no policy and no grant.
  A row is written only by `mint_sub_paper` and voided only by `void_sub_paper`, both definer functions that refuse a caller outside the office, a training account, a digital twin and an archived account.
  A sub reads their own papers through the portal's function, which holds the service key.
  Since v2.7569 (punch list #371) that function also writes what a sub answers into `sub_paper_acks`, each row naming its person and its sheet, sending or payment (`docs/migrations/20261117150000_sub_paper_ack_targets.md`).
  Since v2.8273 it can also write a `confirmed` row, a sub's confirm of a work statement, and does not while `SUB_PAPER_CONFIRM_LIVE` is false: the answer is refused as an unknown action, and the office looking at a sub's page is refused as for the other two.
  It reads `sub_papers` and never writes it, so a number is given only by the office.
  A signed-in teammate or a preview of a sub's page cannot answer for the sub.
- **`contractor_mile_reports`** (punch list #500, `docs/migrations/20261210204100_contractor_mile_reports.md`, v2.9690): a contractor's own miles for a pay week, a record that is never part of pay.
  **Read** by a dev and by pay access (`has_payroll_access()`), and by nobody else by policy, so an assistant reads none.
  It has no write policy, and every write privilege is revoked from `anon` and `authenticated`.
  A row is written only by the sub portal's function, which holds the service key, for the person the link names.
  Since v2.9694 that function writes it: one row a week, on **Report miles** or **No miles this week**, for a sub on the pay roster alone, and never for the office looking at the sub's page.
  Since v2.7609 the office marks a sub's note answered through `answer_sub_paper_ack` (`docs/migrations/20261117190000_sub_paper_ack_answered.md`), a definer function for the same office roles that refuses a training account, a digital twin and an archived account.
  It writes three columns and nothing else, and the table stays read only by grant.
  Since v2.7983 the papers window sends a paper by email: its **Send to** press shows for the same office roles (`isOfficeRole`) and not for an account in training, so a superintendent gets none.
  Since v2.8025 the Pay view's and People → Subs' paper presses (*Statement of account…*, *Work statement…*, *Payment record…*) show for the same office roles only, so a superintendent who reaches the Pay view keeps **Print**.
  `send-sub-paper-email` holds the gate itself (the office roles, no training account, no archived account) and sends only to the roster's own address for the person, read under the caller's policies.
  Since v2.8265 the same office roles add or change that address on the send step's To line, a write to `people.email` under the standing *Users can update own people* policy (`is_office_staff()`), so no policy changed.
  A sub's sign-in address stays a dev's on the desk: the To line offers it and never changes it.
- **`sub_payment_sendings` · `sub_credit_entries`** (punch list #347, `docs/migrations/20261114020000_sub_credit_and_sendings.md`, v2.7235): one money movement to a sub, and the credit kept past what their sheets needed.
  **Read / insert** by the office (`is_office_staff()`), nothing else by policy: a credit entry goes with its payment row (`ON DELETE CASCADE`), and the functions do the rest.
  `record_sub_sending` and `apply_sub_credit` are `SECURITY INVOKER`, granted to `authenticated` and revoked from `anon`, so the policies decide;
  the trigger `guard_sub_credit_payment` on `people_labor_job_payments` is `SECURITY DEFINER` so its check reads the entries whoever edits the payment.
  The four fences apply.
  **`sub_payment_bank_matches`** (v2.7239, `docs/migrations/20261114040000_sub_payment_bank_matches.md`), the Mercury line a sub payment left on, is **read, inserted, updated and deleted** by the office (`is_office_staff()`), under the four fences.
  The tick (`checked_at` / `checked_by` / `checked_by_name` on the payment row, v2.7237, `docs/migrations/20261114030000_sub_payment_checked.md`) adds no policy: `set_sub_payment_checked`, `match_sub_payment` and `unmatch_sub_payment` are `SECURITY INVOKER`, granted to `authenticated` and revoked from `anon`, so the payment row's own policies decide, and a match reads `mercury_transactions` as the caller, so a login that cannot read the bank is refused in words.
  The trigger function `clear_sub_payment_check_on_change` is `SECURITY DEFINER`, so an edit to a ticked payment's amount or Date sent clears the tick and deletes the match whoever makes it.
  `convert_sub_overpayment_to_credit` (v2.7420, `docs/migrations/20261116194500_sub_overpayment_to_credit.md`) is `SECURITY DEFINER` and checks `is_office_staff()` itself (`42501` for anyone else), since one call edits the payment, writes the credit entry and puts the tick and the match back.
  `gather_sub_payments_into_sending` (v2.7440, `docs/migrations/20261116213000_sub_gather_sendings.md`) is `SECURITY DEFINER` too, checks `is_office_staff()` itself (`42501` for anyone else), and is granted to `authenticated` and revoked from `PUBLIC` and `anon`.
  On Banking the match is drawn on the Ledger tab alone, the controller's and a dev's (v2.7352), and every read there fails soft.

- **`supply_house_payments` · `supply_house_payment_lines`** (`docs/migrations/20261116230000_supply_house_payments.md`, v2.7450): one money movement to a supply house, and the bills it paid.
  **Read / insert / update / delete** by the office alone (`is_office_staff()`: dev, leader, assistant, controller), the same four roles that write `supply_house_invoices`;
  no other role reads either table.
  `record_supply_house_payment` is `SECURITY INVOKER`, checks `is_office_staff()` itself, is granted to `authenticated` and revoked from `anon`.
  The trigger functions that keep a bill's `is_paid` true to its lines are `SECURITY DEFINER` and revoked from every API role, so the books are kept whoever marks a bill paid.
  The four fences apply.
  **`supply_house_payment_events`** (`docs/migrations/20261117010000_supply_house_payment_moves.md`, v2.7462) is read, inserted and updated by the same four roles and deleted by none;
  `move_supply_house_payment`, `undo_supply_house_payment_move`, `remove_supply_house_payment` and `restore_supply_house_payment` are `SECURITY INVOKER`, each checks `is_office_staff()` itself, granted to `authenticated` and revoked from `anon`.
  So are `match_supply_house_payment` and `unmatch_supply_house_payment` (`docs/migrations/20261117060000_supply_house_payment_bank.md`, v2.7471), and a match needs a login that can read the bank line: `mercury_transactions`' own policies decide that.

### Bid basis exports — the Cover Letter's marked-up plans record (v2.3219, `20260910120000_bid_plan_basis_exports.sql`)

- **`bid_plan_basis_exports`** (one row per CountTooling export the Cover Letter stamped on a bid: file name, sheets, mark totals, the marks snapshot) and **`bids.bid_to_marked_plans`** (the letter toggle).
  RLS mirrors `bid_payment_schedule_rows`: SELECT / INSERT / UPDATE / DELETE for dev, master_technician, assistant, controller, estimator, primary, superintendent **and** `can_access_bid_for_pricing(bid_id)`;
  subs and helpers have no access.
  Both read-only appliers and the digital-twin write fence run (a twin may write rows on its own bids, like every bid-child table).
- The `bid-basis-grant` edge function (v2.3226) reads the bid through the caller's client — bids RLS decides — and mints a CountTooling viewer grant naming the caller;
  see `EDGE_FUNCTIONS.md`.

### Push me hours — the office reads every row (v2.6060, `20261029180000_user_push_hours_office_read.sql`)

`user_push_hours` (v2.6026, `20261028200000`) is each person's own days and hours for pushes: the row's owner for every verb (`user_push_hours_own`), the owner of the company and a dev read every row (`user_push_hours_master_or_dev_read`, `is_master_or_dev()`), the service role reads for the senders.
Since v2.6060 (punch list #141 PR 4) the office team (`gc_office_team()`) reads every row too, SELECT alone (`user_push_hours_office_read`), for the thread's pill on Messages, which says when whoever has a reply is off and when every office member is, and for the Office hours card's coverage line;
the reply push already tells the office that in words (v2.6029).
A tech reads only their own row;
`anon` holds nothing.

### Reply book — the wording the estimators share (v2.4025, `20260928144511_bid_reply_book.sql`)

- **`bid_reply_book_entries`** (Bid Board → Reply book).
  **Read / insert**: the roles that open the Bids page — dev, master_technician, assistant, controller, estimator, primary, superintendent (`can_open_bid_reply_book()`);
  an insert is stamped with the caller as its author;
  a recurring report on any leader's scope is the owner's to schedule too since v2.6758 (punch list #188 row 47;
  `recurring_job_report_schedules` and its recipients admit `is_master_or_dev()`, `20261109003000_dev_gates_dashboard_checklist.sql`).
  **Update / delete** (the author, or the owner or a dev since v2.6758, punch list #188 row 64, `is_master_or_dev()` beside `is_dev()`): the person who posted the reply, or a dev.
  Subs and helpers have no access.
  Both read-only appliers and the digital-twin write fence cover it.

### Materials by stage — the takeoff's stage splits (v2.3671, `20260921163920_bid_takeoff_stage_splits.sql`)

- **`bid_takeoff_stage_splits`** (one stage split per scope: a fixture, a part line / bundle line, or a part inside a bundle — three weights + `source`) and **`bids.include_materials_by_stage`** / **`bids.sov_material_factor`**.
  RLS mirrors `bid_payment_schedule_rows`: SELECT / INSERT / UPDATE / DELETE for dev, master_technician, assistant, controller, estimator, primary, superintendent **and** `can_access_bid_for_pricing(bid_id)`;
  subs and helpers have no access.
  Both read-only appliers and the digital-twin write fence run.
  The company factor is the `app_settings` row `bid_sov_material_factor_v1` (dev writes from Settings;
  all authenticated read).
- **`bid_sov_stage_overrides`** (a typed labor figure and a note per stage) and **`bid_sov_lines`** (the estimator's own schedule lines), with **`bids.sov_shape`** / **`sov_split_labor_material`** / **`sov_letter_total_only`** (v2.4075, `20260928191629_bid_sov_labor_material.sql`): the same RLS as `bid_takeoff_stage_splits` above — the bid-pricing role list **and** `can_access_bid_for_pricing(bid_id)`;
  both read-only appliers and the twin write fence run.
  The company labor share is `app_settings` `bid_sov_labor_share_pct_v1` (dev writes from Settings).

### Count sources — two CountTooling counts on one bid (v2.5517, `20261014210000_bid_count_sources.sql`)

- **`bid_count_sources`** (one row per CountTooling project on a bid: link, token, project name, scope, importer, first and last import) and **`bids_count_rows.source_shares`** (each project's share of a row's count, null = no project).
  All four policies on the table are `can_access_bid_for_pricing(bid_id)`, the count rows' own door;
  the SQL bed `count-sources` holds the writes, the refusals and the three readers.
  A duplicate to another service type carries the shares across.
  PR 1 of 3;
  the review modal's combine face and the tab's writes are v2.5519 (PR 2), Edit Bid's project list PR 3.
  **`bid_count_sources.source_kind`** (v2.6180: `counttooling` · `robot`) names the robot's row, written only by `take_robot_fixtures`.
- **`bid_plan_sets`** (v2.6168, `20261030200000_bid_plan_sets`: one row per set of plans on a bid — name, memo, civil date, Drive link and what `plan-fetch`'s probe last read behind it): **SELECT** for `authenticated` under `can_access_bid_for_pricing(bid_id)`;
  INSERT, UPDATE and DELETE under the same gate for dev, master_technician, assistant, controller and estimator, the roles that fill the bid form's Plans section;
  the three fence appliers run.
  Since v2.6230 a row carries `bid_version_id`, so an adopt moves the retired bid's sets into its version and a locked version's guard (Bid version locks, below) holds its sets too;
  the dev seat's `apply_file_plans` inserts a row as the dev (v2.6185).
  Since v2.7531 (punch list #368) the `bid-plan-set-files` function keeps a mail's files as a set for the same five roles (`docs/EDGE_FUNCTIONS.md` → bid-plan-set-files): it reads the bid, the mail, the set and the file as the caller, and the set's row is the caller's own insert;
  `message_attachments.bid_plan_set_id`, the mark that a file was filed into a set, is written by the service role once the file is in the folder (`docs/migrations/20261117113000_mail_file_bid_plan_set.md`).
- **`bid_photos`** (punch list #306, `docs/migrations/20261110195527_bid_photos.md`, v2.6854: one row per photo on a bid): every policy asks whether the caller can read the bid, with a sub-select on `bids` under the caller's own RLS, so the six roles that read a bid read its photos, a primary only on the bids they estimate, manage or made, and a superintendent, a helper and a subcontractor none;
  `can_access_bid_for_pricing` is not used, since it lets any primary through.
  **Select** by whoever reads the bid;
  **insert** by the same people with `by_user_id = auth.uid()`;
  **update** (the name, the removal stamp) by the adder or the office (`is_office_staff`: dev, master, assistant, controller);
  Since v2.8831 the `bid-photos` function holds its `rename`, `remove` and `restore` to the same people, the adder and the office, on the person's answer of 2026-11-29 to who may remove a bid's photo (`mayChangeBidPhoto`).
  A removal there sends the Drive file to Drive's trash, and a picture adopted from the folder has no adder, so it is the office's.
  Since v2.8848 the photos window draws rename, Remove and Select only for a photo `canChangeBidPhoto` answers for, over the function's own `mayChangeBidPhoto`, and offers a training account none: the client only keeps a press off the screen that the function would refuse.
  **delete** by the adder only while `added_at` is null (a removal is the `removed_at` stamp, and the row stays).
  The private bucket **`bid-photos`** (2 MB a file;
  JPEG, PNG, WebP) holds a shot as `<bid_id>/<photo_id>.jpg` until the photo sweep files it;
  its insert and select policies read the bid from the path's first folder through the same sub-select, and the adder may delete their own object.
  Training mode's blocks, the digital-twin fence (a twin writes on a bid it made or estimates) and the archived fence apply.
  The `bid-photos` function (v2.6856, `docs/EDGE_FUNCTIONS.md` → bid-photos) answers whoever can read the bid through the same read of `bids` under the caller's sign-in;
  its `make` is refused to a training account and a twin, and their `list` adopts nothing.
  The photos row of the bid's **Files** window on the Bid Board (v2.6860;
  one window behind the Links column since v2.6914) reads and writes it for every role that reads the bid;
  a training account sees the photos and a dead **Add photos** with its reason.
  Since v2.6922 the same window sets a bid's links (`drive_link`, `count_tooling_plans_link`, `bid_submission_link`, and `plans_link` from its plan sets field) with one update of `bids`, the column the bid's form writes, under `bids`' own policies and with no gate of its own;
  a set it adds is a `bid_plan_sets` row under that table's roles;
  a write that applies to no row is said as a refusal (`bidUpdateRefused`), and a training account is offered no change.

### Plan sets by part — a part's one set, and our as-builts (v2.6297, `20261101210000_plan_parts_and_sets.sql`, punch list #239)

- **`plan_parts`** (a building or area of a development, or the one part a job outside any development owns: `current_set_id`, who set it and when, `position`) and **`plan_sets`** (one row per set on a part: name, kind, source, the date on the sheets, the day it came, memo, Drive link, the set it replaces or marks up, the job that made an as-built, the probe columns), with **`jobs_ledger.plan_part_id`**: a part is **read** by `authenticated` when its owner is — the development's row under its own RLS, or the job as `on_site_can_touch_job` reads it (the select policy reads the row's own columns, since a policy that calls `plan_part_can_see(id)` on its own table recurses) — **or by a crew member of a job that builds from it or owns it** (`plan_part_crew_can_see(part)`, v2.6604, `20261106234500`, punch list #272: `helper_on_job` over the jobs naming the part, a `SECURITY DEFINER` with `row_security = off`, since `developments_select` admits no crew and the team table hides a helper's own crew row;
  the third branch of `plan_part_can_see` and inline in `plan_parts_select`;
  `developments_select` itself is not widened);
  **inserted** by dev, master_technician, assistant, controller or estimator on an owner they can see;
  **updated or deleted** under `plan_part_can_write(part)` (can see, and one of the five).
  A set is **read** under `plan_part_can_see(part)` (not `SECURITY DEFINER`, so the owner's policies decide);
  **inserted** under `plan_part_can_write`, **or by a crew member on the job for an as-built of ours or a paper** (`kind = 'as_built'` or a paper kind, since v2.6312;
  `plan_set_crew_on_job(job_id, part_id)`, v2.6583, `20261106180000`: `job_id` a job they are on in `jobs_ledger_team_members`, whose `plan_part_id` is that part — a `SECURITY DEFINER` with `row_security = off`, as `helper_on_job` is, since the team table's SELECT policy leaves helpers out and an inline `EXISTS` never saw their own crew row);
  **updated** under `plan_part_can_write`, or by the as-built's own author (`created_by`), whose changed row must pass the same crew rule, so `job_id` and `part_id` move only between jobs they are on that build from the part and never to a job they are not on (v2.6583;
  the SQL bed `plan_sets_author` holds it);
  **deleted** under `plan_part_can_write` or by the as-built's own author.
  `anon` holds nothing, `service_role` all;
  the three fence appliers run.
  The mirror `plan_part_mirror_job_links(part)` and its three triggers are `SECURITY DEFINER`, since an estimator may switch a part's set without the right to update job rows;
  they write only the current set's link onto `jobs_ledger.job_plans_link` of the jobs naming the part.

### Fixture prices in Takeoffs (pilot)

The assigned estimator, dev, master technician, assistant or controller needs pricing access to the open bid and permission to file Parts prices.
The comparison is separate from the Parts book.
Only the search service stages offers for a confirmed product.
Selection runs with the caller's permissions and checks assignment, version, count and the unchanged specification.
Read-only, archived and digital twin accounts cannot file prices.

### Per-bid Robot Review

Suggested answers use only the question or comparison already released to the viewer.
Shared readers can try answers and RFI wording using the shared question alone.
Closing clears the preview without reading private drafts or saving anything.
The assigned estimator retains the answer action.
Quick RFI uses the existing RFI permission and policies on open assigned Beside me bids and excludes read-only and robot accounts.
A suggestion grants no write permission.

Bidding keys cannot mint general ClickTooling sessions, retrieve free-text answers or read a fixture reviewer’s corrections.
Human review remains available through the assigned estimator’s existing controls.
The [sealed worker](migrations/20261231083735_sealed_estimator_inputs.md) receives no review history or previous session.
Fable uses the assigned estimator and Astra release checks, including the training and blind restrictions.
The drawing view reuses released estimates and authorized plan access.
It transfers one matching page and one robot’s geometry through a single-use port to CountTooling.
No session, share link or checkout is created.
A dev can test a fixed fictional PDF without access to an estimator’s review.
Only the service can read the job pricing packet or finish an estimate.
Scheduled pickup requires a matching current Astra plan, a real assigned account and an eligible active bid.
The scheduled request accepts no bid identifier and exposes no estimate.
Only the assigned eligible estimator can read an unpriced takeoff on a current open bid.

Dev, master technician, assistant, controller and estimator can open Robot Review before Counts.
Open assisted question text is shared through `astra_fleet` with active human estimators and devs, plus assistants, controllers and master technicians currently assigned an open human bid.
Read-only, training, robot and archived accounts receive no shared questions.
Eligible readers can ask Astra privately about an open shared question on the verified plan.
Only the requester sees that exchange while the question remains open.
Only the assigned estimator can answer and resume.
Blind, unassigned, reassigned, closed, opted-out and superseded work is withheld.
The Robot Review picker uses the same shared question and Bid Board progress, with additional open estimator questions only for the assigned human.
The picker hides counts for blind or unavailable work.
The read-only recap requires a current assisted run owned by the signed-in eligible estimator.
Its comparisons and decisions stay private to that estimator, including when another estimator can read the shared question.
The shared list grants no access to a draft, prior decisions, answer event or action.
A [question preview](migrations/20261231000946_robot_question_plan.md) and its [optional drawing locations](migrations/20261231032832_robot_question_focus.md) require independent plan access and an exact match to the current question and file.
An answered question can match only the current assisted owner’s own history on that run.

Only the assigned eligible human reads an Astra result through the existing `astra_bid` status gate.
A current assisted run can return saved counts and answer history to that estimator.
Training, blind, stale and reassigned runs withhold these fields.
A matching question event can save one answer and resume the run.
The assigned estimator alone can reopen their own [saved review](migrations/20261230183150_robot_review_return.md).
Private decisions and prior comparisons require a current assisted release even if the caller has an old ticket.
A change of assignment never hands the next estimator someone else’s history.
Only the current assisted owner with the matching held event and open shadow can retry a takeoff from counts.
[Hold details](migrations/20261230184402_astra_hold_detail.md) are fixed field codes with optional row numbers under the same visibility gate.
The linked RFI editor uses its own existing permission check.
The tab filters out robot copies and has no send or worksheet edit action.

### Astra review in Counts (v2.9746)

Only the assigned active human with write access and an eligible open Astra draft can compare or choose a quantity.
The plan fingerprint travels only with a visible draft.
Opening a citation uses the existing plan access check and grants no worksheet or approval rights.
The eligible roles are dev, master technician, assistant, controller and estimator.
The server checks the current draft event, bid ownership, plan revision, selected version and worksheet fingerprint.
The private request snapshot and log have no client table access.
[Migration and rollback](migrations/20261214082811_astra_counts_review.md).

### Robot fixtures — the fixtures the robot found, for the estimator to take (v2.6180, `20261030230000_robot_fixtures.sql`, punch list #221)

- **`bid_fixture_pulls`** (one per read of a bid's set: the human bid, the shell, the run, the set link, the sheet count, the check's summary, the robot's total) and **`bid_fixture_pull_rows`** (each fixture with its backing text, pins, scope flag, check, book entry and unit price;
  the take, the price it landed with, the set-aside and its reason).
  **SELECT** for `authenticated` under `can_access_bid_for_pricing(bid_id)`, the count rows' own door;
  **no INSERT / UPDATE / DELETE policy for anyone**: twin-mcp's `put_fixtures` writes with the service role, and every later change goes through the five SECURITY DEFINER RPCs — `take_robot_fixtures(p_row_ids, p_bid_version_id, p_updates)`, `untake_robot_fixtures(p_pull_id)`, `untake_robot_fixture_rows(p_pull_id, p_row_ids)` (v2.6237, the toast's Undo: only that press's rows), `set_aside_robot_fixtures(p_row_ids, p_reason)`, `put_back_robot_fixtures(p_row_ids)`, `price_robot_fixtures(p_bid_id, p_price_book_version_id)` — each of which checks `can_access_bid_for_pricing` on the pull's bid and refuses on a sent bid.
  A copy moves the take through three SECURITY DEFINER helpers: `robot_fixtures_follow_clone(p_bid_id, p_target_bid_version_id, p_map)` for a new version and `robot_fixtures_follow_adopt(p_source_bid_id, p_target_bid_id, p_new_version_id)` for an adopt (v2.6235), and `robot_fixtures_fold_adopt(p_source_bid_id, p_target_bid_id, p_new_version_id)` (v2.6326), which folds an adopted bid's robot count source into the package's own so one package never carries two — all executable by `authenticated` and none by `anon`;
  each writes only what a caller who can price the bid could reach.
  Both read-only appliers and the digital-twin write fence run.
  **`bids_count_rows.plan_tag`** rides the count rows' policies.
  **`twin_shadow_runs.assisted_at` / `assist_kind` / `fixtures_score`** are written by the RPCs and by `score_locked_shadows`;
  the run's readers are unchanged.
- **The check** (v2.9491, `20261207200100_robot_fixtures_check.sql`, punch list #468 step 2): on a bid set *Beside me* the estimator sees the robot's fixtures by answering every row.
  Her answers are columns on the two tables above, written only by the doors below: `check_opened_at`, `check_opened_by` and `checked_at` on the read, and `check_answer`, `check_count`, `check_answered_at` and `check_answered_by` on a row.
  **`bid_fixture_missed_rows`** (a fixture she says the robot missed) is **SELECT** for `authenticated` under `can_access_bid_for_pricing(bid_id)`, with no INSERT / UPDATE / DELETE policy or privilege for anyone.
  The four doors are SECURITY DEFINER behind `robot_fixture_gate`: `open_robot_fixtures_check(p_pull_id)`, `answer_robot_fixture(p_row_id, p_answer, p_count, p_reason)`, `add_robot_fixture_missed(p_pull_id, p_name, p_count)` and `remove_robot_fixture_missed(p_id)`.
  The Counts tab finds the read through `robot_fixtures_check_pull(p_bid_id)`, a read-only SECURITY DEFINER function that answers the newest read's id and the check's stamps to a caller who can price the bid, and no count, name, price or total.
  Who may check is whoever may price the bid, held further by `robots_beside_refusal(p_bid_id, p_user)`, which no signed-in caller runs directly.
  It refuses a bid set *Blind*, a bid left to a person, a digital twin, a person listed off in `app_settings` `robots_beside_v1`, and a bid that is not a ZZ bid while that row's `liveBids` is off.
  Opening the check stamps the bid's runs `assisted_at`, as taking a fixture does, so the run leaves the gate from the first look.
  All four appliers run on the new table.
- **A run in steps** (v2.9580, `20261209021500_robot_run_in_steps.sql`, punch list #468 step 4): a robot's run on a bid set *Beside me* stops after its fixtures and goes on from her check or from its own step.
  The three doors `robot_fixtures_stop(p_shell_bid_id)`, `robot_fixtures_go_on(p_shell_bid_id)` and `robot_run_hold(p_shell_bid_id)` are SECURITY DEFINER and granted to `service_role` alone, so only `twin-mcp` runs them.
  `robot_check_wait()` answers the wait and is granted to `authenticated` and `service_role`.
  Going on from her check hands the robot her answer to each of its own rows and the rows she says it missed, and no count row, takeoff or price of hers.
  Which bids are stopped is `robots_beside_refusal(p_bid_id, p_user)` answering null for the bid's own estimator.
- **The read rule** (v2.9500, `20261208005400_robot_fixtures_seal.sql`, punch list #468 step 2): the restrictive `SELECT` policy `robot_fixtures_seal` on `bid_fixture_pulls` and `bid_fixture_pull_rows` holds back a read the function `sealed_robot_fixture_pull_ids()` names.
  A read on a person's bid is closed to a signed-in caller until the bid is sent, she opened her check of it, the robot's run is sealed, or a row of it is in her count or set aside.
  The seal is read from the run that wrote the read, from a run on the read's shell, and from the bid's newest run, so the table is never more closed than the Counts tab's own gate.
  A dev reads every read, the service role is held by no row policy, and a robot's read on its own shell is left as it was.
  The page still counts the fixtures before the seal, since `robot_progress` and the doors are SECURITY DEFINER.
  **Test**: `npm run test:pg:robot-fixtures-seal` (`supabase/tests/robot_fixtures_seal/`).
  **Test**: `npm run test:pg:robot-fixtures-check` (`supabase/tests/robot_fixtures_check/`).


### Training — courses with a clock (v2.5565, `20261015060000_training_courses.sql`)

- **A course that is off** is read as a preview by the owner or a dev (`canPreview` in `Training.tsx`;
  the owner since v2.6763, punch list #188 row 71, a dev alone before), so he reads one before he turns it on.

- **`training_courses`** (one row per course the app ships, keyed by the content folder's slug: `enabled`, `required_roles text[]` of user role words, `good_for_months`, `due_soon_days`, `retake_from`, `offered` (v2.5610, `20261018010000`: open to every role, so a role not in `required_roles` may take it with no colour and no clock;
  the Dashboard card's Available row and Settings → Training's **Also open to · Everyone** chip read it;
  no standing, rail chip or Users row does), `updated_by`): SELECT for everyone signed in (the Dashboard card reads the catalog);
  INSERT, UPDATE and DELETE behind `is_dev()` and, since v2.6762 (punch list #188 row 6, `20261109005500_dev_gates_settings_doors.sql`), `is_master_or_dev()`, the policy Settings → Training (v2.5569, a dev's tab) writes through.
  Anon revoked, authenticated granted, the service role everything.
  Seeded `osha-30-refresher`, off, required for helpers, subcontractor, primary, master_technician and superintendent, `intro-to-plumbing` (v2.5610), off, required for helpers, offered, good for 120 months, and `intro-electrical` (v2.5614, `20261018020000`), off, required of nobody, offered, good for 120 months.
  Seeded `intro-hvac` too (v2.8158, `20261121074500`), off, required of nobody, offered, good for 120 months.
  The lessons are not in the database: they ship in the bundle under `src/content/training/<slug>/` (v2.5564).
  The course page `/training/<slug>` is on every listed role's allowed paths (`SUBCONTRACTOR_PATHS`, `PRIMARY_PATHS`, `SUPERINTENDENT_PATHS` and `estimatorAllowedPaths`;
  the office roles pass every route) in [`layoutRouteAccess.ts`](../src/lib/layoutRouteAccess.ts) since v2.5592 (before it, Layout's guard bounced a helper's Start back to the Dashboard);
  the policy, not the route, says who must take a course.
- **`training_lesson_passes`** (`user_id`, `course_slug`, `lesson_key`, `passed_at`, `tries`) and **`training_passes`** (`content_version`, `passed_on`, `passed_at`, `score`, `total`, `answers`): SELECT own rows or `training_office()` (dev, master, assistant, controller);
  INSERT own rows (and UPDATE own lesson passes);
  no UPDATE or DELETE on a pass for `authenticated`.
  **`training_pass_lesson`**, **`training_finish_course`** and **`training_finish_course_once`** run as SECURITY INVOKER under the caller’s RLS and write fences.
  Both final checks refuse a score under the bar.
  The retryable function checks the signed-in user and retake date, serializes submissions per learner and course, and checks the expected previous pass before inserting.
  A replay must match the recorded learner, course, version, score, total and answers.
- **`training_state_for(user)`** (SECURITY DEFINER, authenticated + service_role): the SQL twin of `src/lib/training/trainingState.ts`, own rows for anyone, everyone's for `training_office()`.
  **`training_standings(slug)`**: everyone active who must take the course with their colour, office only;
  samples, twins and archived accounts left out.
  The three fence appliers close the migration.

### Quoted fixture costs on a copy (v2.4413, `20261002130000_bid_copies_carry_costs_prices_one_version.sql`)

- **`bid_count_row_custom_costs`** (a supply house cost applied to a fixture, v2.2655) is written by dev, master_technician, assistant, controller and estimator only: fewer roles than may make a version or a duplicate of a bid (primaries and superintendents may).
  So the copy functions carry the quoted costs only when **`can_write_bid_custom_costs()`** says the caller is one of those five (a `SECURITY DEFINER` read of the caller's role, EXECUTE for authenticated and service_role).
  A primary's or a superintendent's new version or duplicate is made without them, and nothing fails.
  An adopt by one of them leaves the costs under the retired bid, as RLS hides the rows from the UPDATE.
  The adopt's two log lines on `bids_submission_entries` (v2.6250) go through **`adopt_logs_both_bids(p_source_bid_id, p_target_bid_id, p_new_version_id, p_version_name, p_moved)`**, a SECURITY DEFINER helper (EXECUTE for `authenticated` and `service_role`, none for `anon`), because that table's insert policy admits the same five roles while `can_access_bid_for_pricing` lets a primary, a linked superintendent and a bid's creator adopt: it refuses a signed-in caller who cannot price both bids, holds a twin to its own bids (a definer skips the twin fence), and the read-only statement trigger still fires inside it.

### Cost batches — dev-or-agent cost reallocation through two definer RPCs; `cost_agent` role (v2.3196, `20260909161532_cost_batches.sql`)

- **What changed**: job cost can now be moved between jobs as a recorded batch.
  `cost_batch_apply(jsonb, boolean)` and `cost_batch_revert(uuid, text)` are SECURITY DEFINER with the gate inside: a signed-in caller must be a **dev** (`is_dev()`);
  a database-role caller (`auth.uid()` NULL — `cost_agent`, `postgres`) passes.
  EXECUTE to `authenticated` and `cost_agent`;
  revoked from `anon`/PUBLIC.
  The audit tables `cost_batches` / `cost_batch_ops` are dev + `cost_agent` SELECT only — **no INSERT/UPDATE/DELETE policies exist**;
  the functions are the only writers.
  Read-only (training) mode blocks both (the statement/row blocks fire inside definer functions).
  Digital-twin write fences do not bind a definer function;
  the dev gate is what keeps twins out.
- **The dev screens** (v2.6115): the job window's Costs tab lists every cost row on the job and its **Move N rows…** window plans, dry-runs and applies a batch as the signed-in dev through the same two RPCs, with the job's batches and their Revert under the list;
  Banking → **Cost batches** (`?tab=cost_batches`) is the company-wide audit with Revert.
  The panel, the window and the tab are drawn only for `dev` (`useOptionalAuth` / `isDevBanking`), the RPCs refuse anyone else, and the audit tables' SELECT policies keep the lists empty for anyone else.
- **New role `cost_agent`**: `LOGIN NOINHERIT`, no password in git (set out-of-band;
  `COST_AGENT_DB_PASSWORD` in `.env.local`).
  SELECT plus a `cost_agent reads <table>` policy on the planning/audit tables (`mercury_transactions`, `mercury_transaction_job_allocations`, `jobs_ledger`, `jobs_ledger_payments`, `jobs_ledger_invoices`, `jobs_ledger_materials`, `jobs_ledger_thread_notes`, `supply_houses`, `supply_house_invoices`, `supply_house_invoice_job_allocations`, `clock_sessions`, `users`, `people`, `customers`, the two cost tables).
  **No direct write on any table** — the role can only plan and call the RPCs, and the RPCs reach five tables and nothing else;
  no payments table is touchable through them.
  Contract: `docs/COST_BATCHES.md`.

### Ask by link: an account man answers for his GCs without signing in (v2.3985, `20260928045522_gc_word_asks.sql`)

- **Who can ask**: dev · master_technician · assistant · controller — `mint_gc_word_ask()` and `revoke_gc_word_ask()` check the role;
  the `gc-word-ask` function's email mode checks it again from the caller's JWT.
- **Who can read** `gc_word_asks` and `gc_word_ask_answers`: the GC Review cohort — dev · master_technician · assistant · controller · primary.
  The other four roles read nothing.
- **Who can write**: nobody inserts or deletes from the client.
  The office roles may update an answer's **decision only** (`status`, `decided_by`, `decided_by_name`, `decided_at` — a column grant), and only as themselves (`decided_by = auth.uid()`).
  What the account man said cannot be edited;
  the mark the office saves from it is a separate row in `gc_statement_round_marks`, under that table's own policies.
- **The link holder** is not a role.
  The link shows what the named GCs owe and what was last said, and accepts answers for those GCs only;
  it lasts eight days and can be turned off.

### Trade portal: a trade partner company reads its asks without signing in (GC mode, `20261008050000_gc_trade_portal_links.sql`, v2.4916 read, v2.4920 page)

- **Who makes a link**: a dev only until the portal's door.
  `mint_gc_trade_portal_link(company, rotate)` and `revoke_gc_trade_portal_link(company)` are `SECURITY DEFINER` and refuse anyone else in words;
  the company window's **Their portal** on `/gc` calls them and shows only to a dev.
  `gc-trade-email` also makes a company's link on its first email, with the service role, and only a dev can call it until the door.
- **Who reads** `gc_trade_portal_links`, `gc_trade_messages` and the portal's rows of `public_page_views`: a dev only (`is_dev()`).
  Nobody writes them from the client.
- **The link holder** is not a role.
  `/t/<link>` is public;
  `gc-trade-portal` resolves the link with the service role and returns one company's slice, filtered by `TRADE_PORTAL_FIELDS`: never our price to the customer, our budgets or fee, another company or the office's notes.
  Of its work (P4b-i, v2.5044) it reads its own award, statement of work, charges and change requests, another company's award only as `elsewhere`, and of a change order only its part, never the price.
  Of the job (P5c-1, v2.5152), on the trades awarded to it only, it reads the submittals, the RFIs (never their cost, change order or who asked), its punch items, its draws and reports, and the change orders sent to it with their description, never who of ours typed a row.
  Of its own papers it reads where each stands, never a paper's link, body or values, and since P5b-1 (v2.5201) the day it sent its vetting form, never its answers.
  Since v2.9731 (punch list #499) it also reads back the license it wrote in that form and whether its two references are in (`references_in`), never the references themselves nor its other answers.
  Since v2.6746 (punch list #205) it reads its own `gc_trade_files` rows on its projects by name, purpose and Drive link, never the Drive id, the record or the bytes, and since v2.6748 its thread with us (`_shared/gcTradeThread.ts`): the lines on its own contact, a line tied to a project only where it has an invite, the writer by first name only.
  Since v2.4935 its presses write through `submit-gc-trade-portal` (below).
- **What the link holder may write** (v2.4925): only through `submit-gc-trade-portal`, which resolves the link with the service role and calls P2a's `gc_trade_<verb>` functions (`20261008140000_gc_trade_writes.sql`) with the link's company first.
  Those functions are granted to `service_role` alone and refuse another company's rows (`notYours`).
  So are the Building lane's trade verbs, on the trades awarded to the company: since P5c-2 (v2.5154) its kinds `punch_fixed`, `submittal_send` and `rfi_ask` call `gc_trade_punch_fixed` (U3b-i), `gc_trade_submittal_send` (U4a, `20261010005000_gc_submittal_writes.sql`) and `gc_trade_rfi_ask` (U5a), which refuse a trade the company was not awarded (`notOnTrade`, `notYours`) and a job we are not building (`jobNotBuilding`).
  Since P5c-3b (v2.5159) `sow_report`, `unconditional_waiver` and `sign_change` call U6a's `gc_trade_sow_report`, `gc_trade_unconditional_waiver` and `gc_trade_sign_change` (`20261010021000_gc_trade_draws.sql`), which refuse another company's statement of work or draw (`notOnTrade`), a report before it is signed (`sowNotSigned`), a split line (`splitLine`), a waiver before we pay (`notPaidYet`) and a second signature (`alreadySigned`).
  Since P5c-3c-ii (v2.5163) `pay_app` and `final_pay_app` call U6a's `gc_trade_pay_app` and U6c's `gc_trade_final_pay_app`, which refuse the same company and state checks, a pay application with us already (`drawWaiting`), nothing new to bill (`nothingToBill`), and a final one sent or not open yet (`finalSent`, `finalNotYet`).
  A pay application signs its conditional waiver, so `unconditional_waiver`, `pay_app` and `final_pay_app` sit under one flag, `WAIVER_SIGN_LIVE`: off, the function refuses all three as `badRequest` before it reads the link.
  It is on since the owner's call 2 (2026-10-10, v2.5178).
  Its files (P5a-m, v2.5170, `20261010100000_gc_portal_p5a_files.sql`) are kept in `gc_trade_files`, which the office team reads (`gc_office_team()`) and only the service role writes.
  Since P5a-1 (v2.5172) the link holder uploads one through the kind `file`, only for a record its next kind's verb would take (its submittal while it is its move, a trade it signed for, its own open ask), into the job's Drive folder, which is not shared with it.
  Since v2.6746 it also sends a file with one line of its own (`for: 'note'`, no kind after it) on a job past bidding where it signed its statement of work, else `notAwarded`, and since v2.6748 the kind `portal_message` writes a line on its own contact in `messages` (`writeTradeLine`: 20 an hour, a project only where it has an invite, else `notYours`), which the office reads under `messages`' team policy.
  `gc_trade_ask_change`, `gc_trade_submit_quote` and `gc_trade_submittal_send` store a file's https link and tie the company's own uploaded file to its record, never another company's.
  Its own papers (P5b-m, v2.5191, `20261010140000_gc_portal_p5b_papers.sql`) have three verbs, also the service role's alone: `gc_trade_coi` files a certificate only from the company's own upload not yet filed (a certificate's `gc_trade_files` row is on no job), `gc_trade_vetting_form` writes the vetting form only while the company is new (`vetDecided`), a piece at a time since v2.9731 (`20261213023149_gc_trade_application_pieces.sql`), and `gc_trade_paper_open` opens only the company's own master agreement the office sent (`msaNotSent`) or its W-9, copied from the Contract Book's W-9 for subs when it has none, storing the hash of a fresh signing token.
  Since P5b-1 (v2.5201) the kinds `vetting_form` and `paper_link` call the first two;
  `paper_link` mints the signing token itself and hands the verb only its hash, and the page goes to `/contract/accept`, where the company signs as any signer does.
  Since P5d-ii-1 (v2.5206) the link holder also writes its side of the schedule through the schedule lane's 13a and 14a verbs, each the service role's alone with the link's company first: it answers new dates it was told of, says one of its own bars will be late, keeps the day after our push back, gives its crew count for this week or the next two, and marks its own look-ahead until our superintendent checks it.
  Since P5b-2m (v2.5202, `20261010170000_gc_portal_p5b_coi_received.sql`) `gc_trade_coi` files a certificate as `received` (a status only a company's certificate takes), which counts for nothing until a dev marks it good with `gc_mark_company_coi_good` from the company's Documents tab (the owner's "Office looks first").
  Since P5b-2 (v2.5225) the kind `coi` calls it with the link of the company's own upload (the kind `file` for `coi`, into the jobs Shared Drive's **GC trade partners → <company>**, which is not shared with it), and **Mark it good** on the company window's Documents tab shows only to `canUseGcBoardWrites`, as **Record their insurance** does.
  The writes are capped at 10 free-text writes a company an hour, a submittal round, a question while we build and a late notice among them, and the sample token writes nothing.
- **Who emails a company** (v2.4936): `gc-trade-email`, a dev only until the portal's door (`GC_TRADE_EMAIL_ROLES` in `_shared/gcTradeEmail.ts`, and its client copy `canSendGcTradeEmail` in `src/lib/gc/access.ts`;
  `access.test.ts` fails when they differ), then the office team.
  Never a training account or a digital twin.
  A company's own paper for signature is apart from that since v2.8322 (punch list #403, step 5): `send-contract-for-signature`'s company branch takes the four roles that send any paper, a dev, a leader, an assistant and the controller (`COMPANY_PAPER_SEND_ROLES` in `_shared/companySigningSend.ts`, and its client copy `canSendCompanyPaper`), where it took a dev alone.
  It refuses an archived account first, then anyone off the four roles, then a training account and a digital twin.
  Every other email to a trade partner still asks `GC_TRADE_EMAIL_ROLES`, a dev.
  It writes `gc_trade_messages` and, on a company's first email, its link with the service role.
- **Back-charges and change requests** (P4a, v2.5038, `20261010006000_gc_back_charges_change_requests.sql`): `gc_back_charges` and `gc_trade_change_requests` are written by a dev only (`is_dev()`) until the trade wave, with the training-mode and twin blocks;
  `gc_back_charges` is read by the money team since O9 (`gc_back_charges_money_read`), since each draw's net takes off the charges taken.
  The office charges, keeps and drops a charge through `gc_back_charge`, `gc_keep_back_charge` and `gc_drop_back_charge`, `SECURITY INVOKER` under that policy, and each refuses anyone but a dev first, in words (`devOnly`).
  The office answers a request in its two columns through Owner Billing's two verbs (O3b, v2.5055, `20261010014000_gc_change_request_answers.sql`), `gc_draft_change_order_from_request` and `gc_turn_down_change_request`, `SECURITY INVOKER`, which refuse in words a training account, a digital twin, anyone but the money team (`gc_money_team()`, so the answer stays theirs once the trade wave opens the table), then anyone but a dev while the table is dev only.
  The client's grants are those columns only, and it never deletes either record.
  The link holder answers its own charge and asks for a change only through `gc_trade_answer_back_charge` and `gc_trade_ask_change`, granted to `service_role` alone, which refuse another company's charge (`notYours`) and work it did not sign for (`notAwarded`).
- **Signing its statement of work** (P2c-i, `20261010043000_gc_trade_sign_sow.sql`;
  P2c-ii, v2.5138): the link holder signs only through `submit-gc-trade-portal`'s `sign_sow`, which calls `gc_trade_sign_sow`, granted to `service_role` alone, with the link's company first.
  The verb refuses another company's statement of work (`notYours`), one not sent (`sowNotSent`) or signed already (`alreadySigned`), and a company with no signed master agreement of its own (`msaFirst`);
  it writes the status, the day and the signer's five fields and keeps the `sow` promise.
  The function needs the e-sign consent first (`consentNeeded`), keeps a drawn signature in the private bucket `contract-signer-signatures` under `gc-sows/`, and writes the `esign_consents` ledger row (record type `gc_sow`) with the service role, as every signing function does.
  The unconditional waiver and a change it signs (P5c-3b, v2.5159) go the same way, typed only: the consent first, then the ledger row, record type `gc_draw` keyed by the draw or `gc_trade_change` keyed by the change order.
  So does a pay application (P5c-3c-ii, v2.5163), keyed by the draw its verb makes.
  The office never signs for a trade: on `gc_sows` the client may still write those columns under the dev-only `_dev` policy until award's door (call W), when the plan's decision 8 asks the Board to hold the status and the signer's fields to the service role by column grants.

### Customer page: its words, its paper views and its switches per job (Messages cut 8, `20261012130000_portal_customer_page.sql`, v2.5263)

- **Who reads and edits** `customer_page_words` (every sentence of ours on the customer's page, EN and ES, Settings → What customers see → Customer page since v2.5322): the office team (`gc_office_team()`), under one policy.
  On screen the block's Edit and its switches show for the office team out of training mode (`canOpenGcProjects`), so a training account sees them read only.
  Signed in may update `en` and `es` only (a column grant).
  An edit keeps the sentence's `{blanks}`, and who edited and when are stamped by the table's trigger.
  Nobody adds or removes a sentence from the client;
  the keys come from the code's seed.
  Training mode and digital twins edit nothing.
  `customer-portal` reads the words with the service role.
- **Who reads a customer's opens**: `customer_portal_views(customer_ids)` (`SECURITY DEFINER`) answers the office team only, with outside opens only: the page, and each paper (`portal_paper` rows of `public_page_views`: a contract, a change order or a pay application).
  The rows themselves stay dev-only under the table's own policy, and only the service role writes them.
- **Who turns the switches**: `gc_projects.portal_photos_on`, `portal_forecast_on` and `portal_spanish_on` sit under `gc_projects`' team policy, so the office team, from the same block.
  Each starts off;
  Spanish stays off until a native speaker reads the portal's Spanish.
- **Who writes a pay application's line on the page** (v2.5286, `20261012200000_portal_customer_lines.sql`): a sent pay application changes only through its doors, column grants on `gc_owner_pay_apps` under the Owner Billing door's money policy: the architect's certificate, the invoice it was billed on, and the customer's line on its card (`customer_line`, `customer_line_es`, the page's sentence and never the bill's money).
- **Who sees a customer's page as they see it** (Messages cut 8d, v2.5325): whoever opens the customer's window (a dev, `canUseGcBoardWrites`).
  It reads their live link from `customer_portal_links` under that table's own policy and calls `customer-portal` as a staff look (`?preview=1` with the office's session), so no view counts and nothing is written;
  its presses send nothing.
  **Make their link** goes through `mint_customer_portal_link`, as the globe's Create does.
  Since v2.8621 (punch list #443, row 11) a dev alone deletes one turned-off link of a customer whose name starts with ZZ through `delete_test_portal_link()`, `SECURITY DEFINER` behind `is_dev()`, `customer_is_zz_test()` and a count of the GC proposals that name the link.
  The table still has no delete policy of its own, so a direct delete reaches no row (migration `20261126023047`).
- **What their page reads of their thread, and writes to it** (Messages cut 8e, v2.5331): `customer-portal` reads the page's contact's lines with the service role and passes only those between us and them by text, email or their page, on no job but theirs, without who of ours wrote them beyond a first name, a text's subject, the opt-out line, a note's back day or its step (`_shared/gcPortalThread.ts`).
  A team note, an event and a call never leave.
  Their line from the page goes through `submit-portal-request`'s `portal_message` after the link check, as the service role, on that contact and tied only to a GC project of theirs;
  the office reads it under `messages`' team policy as it reads a text.

### Customer ratings: the review ask (`20261026100000_customer_ratings.sql`, v2.5876; `20261026230000_customer_ratings_review.sql`, v2.5934, punch list #185)

`customer_ratings` holds one row per ask: the contact, the job, the name at the ask, the link's plaintext `public_token` (the `job_contracts` pattern: it reaches this one rating alone), who asked and when, the customer's `score` and `words`, and since v2.5934 `opened_at`, `google_pressed_at` and the office's `called_at` / `called_by` / `call_note`.
The office team (`gc_office_team()`) reads it;
no client writes.
`mint_customer_rating(contact, job, name)` makes or reuses an ask (SECURITY DEFINER, office only), `customer_rating_called(rating, note)` records the office's call (SECURITY DEFINER, office only, refusing a training account and a twin in words), and the public `job-rating` function reads and saves by the token as the service role.
The table carries the three fences.
`app_settings google_review_link_v1`, the company's Google review link, is read by every signed-in user and the function, and changed only by the owner or a dev (`is_master_or_dev()`, its own UPDATE policy), on Settings → What customers see → **Reviews** (v2.5946), whose field the tab's other roles read.
The job window's review line and the Needs you line for a low answer show to the office team the table's policy reads for (`canOpenGcProjects`), and **I called** is the office team's, never a training account's.
Since v2.6584 (`20261106210000_rating_credit.sql`, punch list #255) a tech reads their own credited answers through `my_customer_words()` (SECURITY DEFINER on `auth.uid()`: four stars or more, on a job they hold a kept clock session on, the customer's name, stars and words and nothing of the ask) and records Got it in `rating_credit_seen` (own rows: SELECT and INSERT;
a dev reads all and deletes);
`customer_ratings` itself stays closed to techs, and the office's techs line reads `clock_sessions` under the viewer's own policy.
Since v2.6589 (`20261106220000_your_week.sql`) the office picks a person's `users.week_signal` through `set_week_signal()` (SECURITY DEFINER;
`is_master_or_dev()` or `is_assistant()`, a training account or a twin refused in words), records a Rework pair's verdict in `job_callbacks` (SELECT for the leader, the office and the controller;
INSERT, UPDATE and DELETE for the leader and the office), and a tech reads their own Your week through `my_week()` (SECURITY DEFINER on `auth.uid()`: their closed hours with an approved flag, their licenses, the jobs they clocked onto in the last 120 days with each job's target, budget and the crew's hours in aggregate, and the confirmed callbacks among them;
no wages, nobody else's hours by name).
Since v2.6607 (`20261107010000_your_week_email.sql`) that read is `week_card_data(user)`, callable by the service role alone (`your-week-email` builds each person's Monday email with it), and `my_week()` is its wrapper over `auth.uid()`;
the Monday email's switch `your_week_email_on_v1` is a dev's to change (`dev_update_your_week_email_on`).

### Scheduled GC-statement sends readable by the GC Review cohort; statement rows of the email log too (v2.2888, `20260905190000_gc_statement_requests_office_read.sql`)

- **What changed**: `gc_statement_email_requests` SELECT was `requested_by = auth.uid() OR is_dev()` — GC Review's "Scheduled statement sends" box showed a non-dev only their own rows, so an assistant running the round saw no box while two weekly chains ran (journey map J20-F5).
  The policy now reads `requested_by = auth.uid() OR is_dev() OR is_assistant() OR role IN ('master_technician','primary')` — the same cohort the table's INSERT policy already names.
  Additive policy `email_send_log_statement_office_select` lets the same cohort read `email_send_log` rows **only** where `email_type IN ('gc_statement_manual','gc_statement_scheduled')`, for the per-GC "What went out" list's lane + delivery status;
  the rest of the org-wide log stays the owner's and a dev's (the owner since v2.6762).
- **Unchanged**: Cancel (DELETE) stays requester-or-dev and unsent-only;
  there is still no client UPDATE policy;
  the client's `canCancelStatementRequest` mirrors the DELETE rule so non-owners see `by <name>` instead of a Cancel button.
  `get_my_email_schedule()` keeps its requester-or-recipient scoping for the `gc_statement` stream by design.

### `users` readable only by signed-in users (v2.2837, `20260905090000_users_select_requires_session.sql`)

- **What changed**: the roster policy `"Users can select users"` keyed most of its disjuncts on the **row's** role (`role = 'assistant'`, `'estimator'`, `'primary'`, `'helpers'/'subcontractor'`, `'superintendent'`) with no `auth.uid()` term and no `TO authenticated`, so those rows were readable with the anon key alone (journey map J24-N1, live-proved 2026-09-04).
  The policy now reads `FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL AND (<the same disjuncts, controller widening included>))`.
- **Unchanged**: which rows each signed-in role sees — own row;
  dev sees all incl. archived;
  masters see masters;
  everyone sees assistant/controller/estimator/primary/helpers/subcontractor/superintendent rows;
  estimators see master/dev;
  plus the `master_adopted_current_user` / `can_see_sharing_master` branches.
  Service-role edge functions bypass RLS;
  public pages reach `users` only through SECURITY DEFINER RPCs.
- **Companion client changes (same PR)**: `/accept-invite` offers the set-password form only to a session that arrived through the invite link (`src/lib/acceptInviteState.ts`;
  any other live session sees "You're already set up — sign in"), and the self-service `/sign-up` route is gone — accounts are created by invitation (`invite-user`) or by a dev (`create-user`) only.
  Server-side self-signup (`disable_signup`) was closed in the Supabase dashboard on 2026-09-03.
  Since v2.8670 the sign-in page offers **Continue with Google** while the project's Google provider is on: the Auth server links it to the login whose address matches, so it opens the same `users` row and role, and with sign-ups closed a Google address that matches no login gets no account (`src/lib/signInGoogle.ts`).

### A users row need not be a login; adding a person makes one (v2.6511 / v2.6514, punch list #260)

- **What changed**: `users_id_fkey` (`users.id → auth.users.id`) is gone (`20261104190000_users_login_attached_at.sql`).
  A row in `public.users` is a person;
  `users.login_attached_at` says whether a sign-in is attached, and `users.email` may be NULL for a worker with no login (`users_login_has_email` requires one when a login is attached).
  `handle_new_user` lands on the existing row when the auth account is created with its id (GoTrue's admin create takes `id`), and `on_auth_user_deleted` detaches instead of deleting the row and its clock sessions.
  Every policy that compares `auth.uid()` to a row is unchanged in meaning: a worker with no login is never the caller, so an "own rows" policy never grants them anything, and they appear only on the row side, where the dev's, the controller's and a team lead's policies read them as any teammate's rows.
- **Adding a person** (`add_worker(name, kind, email, phone, notes, start_date)`, `20261104200000_add_worker.sql`, `SECURITY DEFINER`, EXECUTE to `authenticated`): a signed-in caller `is_office_staff()` admits — dev, master, assistant, controller, the roles the People insert policy admits — makes the users row (role from the kind, `login_attached_at` NULL, every flag its default) and the People record linked to it in one transaction;
  refused with `42501` otherwise, and with the reason for a blank name, a kind outside the roster kinds (`dev` included) or an address another users row holds.
  Every add in the app goes through it (People → Users → Add to roster, Hire with no email, the Hiring board, the step form, the sub-sheet form, the work-order assembler, Banking's pickers).
  The users insert policy still admits a dev alone from the client;
  the function is how a master or an assistant makes the whole person.
- **Attaching a login** (v2.6518): dev only, through `create-user` with `user_id` — the auth account is created on the person's id and `handle_new_user` stamps the row;
  the desk's *Access & account* **Login** row, the Users tab's ⋯ *Attach a login*, the Hire form's end (*Attach a login* when the hire made no login) and the roster form's *Also attach a login* box (v2.6789;
  the three doors open the desk with the Attach form already up through `PersonDeskOpenArgs.flow: 'attach_login'`) are the doors, and `invite-user` refuses an address that belongs to a no-login row so the person is never made twice.
  Until a login is attached the desk hides Training mode, Sign-in, a dev's Ways in row and the Sites rows;
  since v2.6519 Change… on the address writes the app's copy alone for such a row, Archive sends the row's id (`archive-user` takes `user_id`), and `archive-user`, `restore-user` and `merge-users` ban or unban only where a login stands.
  The pickers that hand someone an app task, a pin or an imitation ask `activeUsersQuery` for `withLogin` and list only people who can sign in;
  every roster, crew, approval and pay list still lists everyone.
- **The record holds its row** (v2.6530, `20261104230000_people_have_a_users_row.sql`): the trigger `people_needs_users_row` refuses a signed-in insert or unlink of a People record that leaves `account_user_id` NULL, while a write with no caller (service role, migration, bed fixture) may;
  `people_account_user_id_fkey` is `ON DELETE RESTRICT`, so a users row with a record is archived, never deleted.
- **A login can be taken away** (v2.6532, punch list #266): dev only, through `detach-login` by the row's id — the auth account goes, `on_auth_user_deleted` clears `login_attached_at`, the person and every row that points at them stay;
  refused for the caller's own account, a sample or twin, or a person with no login.
  The desk's Sign-in row has *Remove the login…* with a confirm that names what goes and what stays.
- **A row made by mistake can be deleted** (v2.6789): `delete_fresh_person(user_id, dry_run)` (`20261109110000`, `SECURITY DEFINER`, EXECUTE to `authenticated`) deletes a users row with no login and its People record in one transaction, with the pay row and workday template the Hire form wrote.
  Who: the archive set — a dev, the controller or a pay-approved master — never in training mode, never one's own row;
  refused for a login (or an `auth.users` row of the same id) and for a sample or twin.
  Every foreign key into `users(id)` or `people(id)` is counted first and any row that points at the person is a hold, answered instead of deleting (the record's own `employment_stints` row, written from its dates, is not one — v2.6798);
  the doors (the desk's Status row *Delete…*, the Users row's ⋯ *Delete…*) run the dry run, then the typed confirm `Delete <name>`, or name the holds and offer *Archive instead*.
  A client still deletes neither table.
  Since v2.8677 (punch list #443, row 12, migration `20261127022551`) the same function, behind the same gate, first copies a test person's users row and workday template into `deleted_records_archive` under the People record's id, and answers `copy_kept`.
  A test person is one whose `users.name` or `users.card_name` starts with ZZ, and anyone else is deleted as before with no copy of the users row.
  `restore_deleted_test_person(p_group_key, p_dry_run)`, `SECURITY DEFINER` behind `is_dev()` and the same ZZ rule read off the copy, puts the users row, the People record, the pay row and the workday template back in one transaction, and refuses in words a person who is on the roster already, an email another person holds, a pay row that stands under the name and a People record that stands.
  It is granted to `authenticated` and revoked from `anon`, it adds no policy, and a client still writes `deleted_records_archive` through no door of its own.
- **Unchanged**: `is_dev()`, `has_payroll_access()`, `charge_standings()` and every other gate read the caller's row by `auth.uid()`;
  the three hide flags (`is_sample`, `is_digital_twin`, `is_walk_tester`) are not widened to a person with no login, who is a real worker on every roster and picker;
  `roster_people.has_login` reads the column, so the pay rollups and crew pickers are as before.

### `email_templates` readable by all authenticated users (v2.2658, `20260902184612_email_templates_authenticated_read.sql`)

- **What changed**: `email_templates` was dev/owner-read only (baseline).
  The email-wording system (v2.2656–v2.2660) has *browsers* compose two customer emails — the signed lien release and the hazmat fee notice — and any assistant can trigger those sends, so their clients must read wording overrides before composing.
  New policy `email_templates_authenticated_read` grants **SELECT to all authenticated users**.
- **Unchanged**: writes stay dev/owner-only, and the read-only training fences + digital-twin write fences remain attached.
  The table holds wording only (subject/body text with `{{var}}` tokens) — no secrets, no customer data — which is why the broad read is safe.
- Server-side senders never needed the policy (service-role reads via `_shared/emailWordingServer.ts`).

### Subcontractors can author estimates — Quick Estimate groundwork (v2.2292, `20260825190000_quick_estimate_groundwork.sql`)

- **What changed — call this out**: `estimates` previously had **no subcontractor access at all**.
  v2.2292 adds `subcontractor` to the **outer role arrays only** of `estimates_insert` / `estimates_select` / `estimates_update_draft`, so a sub can create and edit their own drafts (the Quick Estimate field wizard).
  The inner broad-visibility arrays are unchanged: a sub passes only through `user_can_access_estimate` — rows they created / own as `master_user_id` (`resolveEstimateMasterUserId` maps subs to themselves) — never the whole ledger, and they gain no delete rights.
- New `estimate_field_photos` table (wizard photos): select mirrors estimate visibility, insert author-only onto accessible drafts, delete author-or-dev;
  read-only training blocks applied.
  Bytes live in the private `estimate-field-photos` bucket (out-of-band, signed-URL reads).

### Banking attributors — scoped non-card attribution capability (v2.1308, `20260802220000_banking_attributors_substrate.sql`)

`banking_attributors` (dev-granted, dev-managed;
self-readable so the client can gate UI) lets specific users work the **unattributed non-card queue** (ACH/wire/check money-out Mercury transactions) with **no other Banking access**.
The queue UI lives on **Moneyfill** (`/moneyfill`, dev + controller — moved off Quickfill in v2.1378), so in practice holders are dev/controller;
the capability remains the data-access gate regardless of role.
**Since v2.1380 the controller role auto-holds it**: a `users` statement trigger (`20260804100000`) inserts `auto_role_grant = true` rows for active controllers and revokes them on demotion/archive;
manual dev grants (`auto_role_grant = false`) are never touched by the sync.
What a holder can do — all via SECURITY DEFINER RPCs gated `is_dev() OR is_banking_attributor()`, EXECUTE revoked from `anon`:

- **See**: `list_unattributed_noncard_mercury_transactions` / `count_…` — minimal fields only (posted date, amount, kind, counterparty, memo).
  No account ids, balances, card data, or resolved transactions.
- **Do**: `attributor_allocate_transaction_to_job` (100% to one job — the one-tap office-overhead path;
  preserves the splits-sum-to-amount invariant), `attributor_flag_transaction_payroll` (contract-labor ACHs;
  same invariant + `source='manual'` semantics as the dev-only `set_tally_payroll_flag`), `resolve_noncard_transaction_attribution` / `unresolve_…` (`card_bill_payment` / `not_an_expense_other` marks in `mercury_transaction_attribution_resolutions`).

Mutual exclusions are enforced RPC-side: job splits ⟂ payroll flag ⟂ resolution.
Both new tables are RLS-enabled and carry the read-only (training mode) blocks.

### Subcontractors can read their OWN sub sheets — first sub money access (v2.1211, `20260801190000_sub_own_row_labor_reads.sql`; hotfix v2.1225, `20260802010000_fix_labor_rls_recursion.sql`)
- **What changed — call this out**: `people_labor_jobs`, `people_labor_job_items`, and `people_labor_job_payments` previously had **no subcontractor policies at all** — a sub could not see their own balance or payment history.
  v2.1211 adds **SELECT-only, additive** sub policies: this is the first time the subcontractor role can read any sub-labor money data.
- **Scope**: own rows only.
  On `people_labor_jobs`: the caller is an account-linked assignee of the sheet, OR (legacy fallback) the caller's trimmed `users.name` matches a segment of `assigned_to_name` (`' | '`-separated).
  Items/payments follow the parent via an EXISTS on the readable `people_labor_jobs` row.
  Office policies untouched;
  subs still cannot write anything.
  The read is the whole row, so since v2.7176 a sub's own API read can see a payment's `method` / `method_ref`, which `sub-portal` does not select or draw.
- **Hotfix (v2.1225)**: the original junction-based policy recursed — `people_labor_jobs`'s new policy queried `people_labor_job_assignees`, whose own `plja_select` policy queries `people_labor_jobs` back (42P17), breaking every Sub Labor ledger read for everyone.
  `20260802010000` replaces the junction EXISTS with SECURITY DEFINER helper **`user_is_assignee_of_labor_job(uuid)`** (evaluates the assignee link without invoking RLS);
  same intended grants, name fallback unchanged.

### Sub work orders: `step_commitments` (v2.1208, `20260801150000_step_commitments.sql`; anchors v2.2785 / v2.2814; superintendent scope v2.2844)
- Three anchors: a workflow step (`step_id`), a Sub Labor sheet (`labor_job_id`, v2.2785), or a job (`job_id`, v2.2814).
  Every policy routes through **`can_access_sub_work_order(step_id, labor_job_id, job_id)`** (`20260905050035`, superintendent branch `20260905120000`):
- **`job_stage_windows`** (v2.2927): a job line item read as a stage with a window.
  Select: dev / master / assistant / controller / estimator / superintendent.
  Insert / update / delete: the office set (dev / master / assistant / controller / estimator).
  `step_commitments.stage_window_id` points at the stage an order fulfils;
  the order's own policies still gate the order.
- **`job_watchers` / `job_watcher_notices`** (v2.2932): who hears by email when a sub reports on a job.
  `job_watchers` select: office set + superintendents + your own rows;
  insert / update / delete: office set, or your own row.
  `job_watcher_notices` select: office + your own;
  written only by the service role (`submit-sub-portal`).
  - step-anchored → `can_access_project_via_step(step_id)` (dev/master/adopted-office/shared;
    superintendents only on assigned projects since v2.2836);
  - sheet- or job-anchored → the office set (dev, master_technician, assistant, controller, estimator), **or** a superintendent whose job it is: `superintendent_can_access_sub_work_order(labor_job_id, job_id)` → `superintendent_report_job_anchor_allowed(job)` (assigned project via the strict 1-arg `can_access_project_row`, or `jobs_ledger_team_members`), resolving a sheet's job via `job_id`, the sheet's `project_id`, or its `job_number` ↔ `hcp_number`.
    Before v2.2844 this branch admitted `superintendent` by role literal — every superintendent saw and could edit every non-step work order in the company.
- **SELECT**: the helper above, **OR** the sub's own rows (`people.account_user_id` link first, trimmed-name match on `display_name` as fallback).
- **INSERT**: the helper **AND** an office role — dev, master_technician, assistant, controller, estimator.
- **UPDATE**: the helper **AND** the office set plus superintendent (client limits supers to offered → accepted;
  the DB grants row access, not transition logic).
  Because the helper scopes superintendents per row, a superintendent can edit only work orders on their own jobs/projects.
- **DELETE**: the helper **AND** dev/master_technician only — money records cancel via status, not deletion.
- **`create_sheet_for_work_order(commitment_id)`** (v2.2819;
  gate v2.2920): the service role (`submit-sub-portal` after a sub signs) and the office set pass up front;
  a **superintendent** passes only once the row is loaded and `superintendent_can_access_sub_work_order(labor_job_id, job_id)` says the job is theirs — the v2.2844 rule.
  Before v2.2920 the RPC admitted `superintendent` by role literal with no row gate.
- New table: ends with both read-only sweep calls (training-mode users blocked).

### `settle_step_commitment` RPC (v2.1210, `20260801170000_settle_step_commitment_rpc.sql`)
- **Who**: dev, master_technician, assistant, controller, estimator — SECURITY DEFINER with an inlined role gate plus a `can_access_project_via_step` row gate on the commitment's step;
  `FOR UPDATE` lock prevents double-settlement.
  `EXECUTE` is granted to `authenticated` but the in-body gate is the boundary.
- **What**: settles an accepted work order into a `people_labor_jobs` sub sheet (dry-run preview via rollback sentinel).

### `respond_to_work_order` RPC — sub own-person gate (v2.1216, `20260801220000_work_order_dispatch.sql`)
- **Who**: only the person the work order is addressed to — SECURITY DEFINER with a hard own-person gate (`people.account_user_id = auth.uid()` on the commitment's `person_id`;
  no role branch, no office override).
  Offered-status only;
  declining requires a reason.
- **What**: accept/decline a `step_commitments` work order;
  accept fills empty step expected dates and flags mismatches.
  No policy changes — table RLS above still governs direct reads/writes.

### Developments (v2.1198, `20260801100000_developments_on_jobs.sql`)
- New `developments` table (named groups of jobs) with RLS mirroring the `customers` table: **SELECT** for the owning master, dev, adopted assistant-likes (`master_assistants` is role-agnostic — covers controller), share viewers (`master_shares`), plus the blanket estimator/primary/superintendent branch;
  **INSERT/UPDATE** owner/dev/adopted assistant-likes;
  **DELETE** owner/dev only.
  Ends with both read-only sweep calls (new table).
  `jobs_ledger.development_id` is a nullable FK (ON DELETE SET NULL) covered by existing `jobs_ledger` policies.
- **`list_development_overview(p_development_id uuid)`** (v2.6053, `20261029170000_list_development_overview.sql`): SECURITY DEFINER for `gc_office_team()` (dev, master_technician, assistant, controller, estimator), anyone else refused.
  One jsonb with the development's bids and jobs (number, name, status, stage, plans state, people), the jobs' stage moves and crews, and **no money column** (never a bid's value, a job's revenue, payments, bill date, percent or collections note).
  Since v2.7496 it also hands each bid's promised schedule (`schedule_start`, `schedule_end`, `schedule_open_ended`) and each job's `first_work_date`, dates with no money in them, for the Plans look's By date view (`docs/migrations/20261117070000_bid_schedule_and_set_sheets.md`).
  The Development page's read for a role with no `jobs_ledger` SELECT, the estimator;
  the office keeps its direct reads.
  `REVOKE` from PUBLIC/anon, `GRANT EXECUTE` to authenticated.

### Electronic-signature consent ledger — office read, function write (v2.3118, `20260908030946_esign_consents.sql`)

`esign_consents` holds the exact ESIGN / Texas UETA consent words a signer saw (version, language, clause text) plus name, method, time, IP and device, one row per signature from the public signing functions.
**SELECT**: `is_master_or_dev() OR is_office_or_estimator()` (dev · leaders · assistant · controller · estimator).
**No client write policy** — only `accept-estimate`, `accept-contract`, `sign-job-contract`, `sign-bid-room`, `sign-owner-records`, `submit-gc-trade-portal`, `submit-portal-request` (a GC-mode customer's `gc_owner_contract`) and `submit-sub-portal` insert, with the service role.
`record_type` is held by `esign_consents_record_type_check`, whose newest restatement must list every kind a function writes (`src/lib/esignConsentKinds.test.ts`, v2.7924).
Subs, helpers, primaries and superintendents do not read it;
the signed rows they can already see keep their own `signer_consented_at`.

### Signed form PDFs — dev, controller, pay-approved master (v2.2798, Contract Forms)

A Contract Book entry can be a **form** (an uploaded PDF the signer fills on the page;
`contract_form_templates`, written by a dev or the controller since v2.6761 — punch list #188 row 60, `canUseFormStudio`, with `contract_form_pdf_opens` readable by the controller too — and read by the office).
Since v2.8930 (punch list #453, `20261129164317_office_marks_agreement_forms.sql`) the owner and an assistant also insert and update a form whose paperwork type is *agreement* and delete one that is still a draft, and the four office roles read the `contract-form-templates` bucket, store a new file there, and replace or remove a file unless a form of another paperwork type stands on it, which stays a dev's and the controller's.
After signing, the flattened PDF in the private `contract-form-pdfs` bucket is the only place the form's **sensitive** answers (SSN / EIN) exist;
the row keeps `form_values` (non-sensitive) and `form_hints` (last four).
The row stays readable to the contracts roles as before.
**Opening the PDF** goes only through `open-contract-form-pdf`: `dev`, `controller`, or a `master_technician` present in `pay_approved_masters`;
since v2.8108 an `estimator` too, for a paper that is with an outside company and no other (punch list #403, above under Documents → Agreements);
since v2.8934 an `assistant` and a `master_technician` who is not pay-approved too, for a form that asks for no hidden number (no sensitive box in its layout, no `form_hints` on its row) and no other;
each open is logged in `contract_form_pdf_opens`, which a dev and the controller read and nobody signed in can write, and since v2.8108 the link is handed over only once that line is kept.
Since v2.8323 (punch list #403, the owner's fourth decision of 2026-11-22, `20261123030000_form_pdf_opens_outlive_paper.sql`) a line of that log outlives its paper: deleting a paper empties the line's link and leaves the line, with the paper's name and who it was with kept on it, and who reads the log is unchanged.
No client-side storage policy exists on that bucket.
The template bucket `contract-form-templates` has five storage policies since v2.8930: devs manage, and the four the office's roles hold (above);
the signer page receives a 15-minute signed URL from `get-contract-for-signer`.

**Enter from paper** (v2.2801): `contract-form-paper-entry` lets dev · master_technician · assistant · controller key a hand-filled form into a person's row as signed on paper (the roles that may insert person copies);
it files the scan alongside the flattened PDF in `contract-form-pdfs`.
Opening the scan goes through `open-contract-form-pdf` with `which: 'scan'` — the same dev / controller / pay-approved-master gate and the same `contract_form_pdf_opens` log.
Since v2.8934 the scan follows the gate's office rule as the PDF does.

**Two-party forms** (v2.2802): `complete-contract-form-office` lets dev · master_technician · assistant · controller fill a form's `party: 'office'` boxes on the filed PDF and flatten it (the I-9's Section 2), provided the row is readable under their own RLS.
The signer never sees office boxes;
`office_values` stores only non-sensitive office answers.

### Papers before a job opens (v2.7641, `20261117220000_job_required_papers.sql`; the office's section v2.7646; the prompt v2.7652; the database lock v2.7659, `20261118010000_job_papers_lock.sql`; the lists v2.7665; the sub's page v2.7675)

**The database lock** closes a job to a helper, a subcontractor, a superintendent or an estimator who still owes it a paper.
`job_shut_to_me(job)` is true for them and false for the prompt-only roles (`job_papers_prompt_only()`: dev, master technician, assistant, controller, primary), who meet the prompt alone.
The restrictive policy `job_papers_fence` (`TO authenticated`, every command) sits on `jobs_ledger`, `jobs_ledger_thread_notes`, `jobs_tally_parts`, `job_stage_windows`, `file_index`, `messages`, `painted_maps`, `step_commitments` and, since v2.9604, `job_change_receipts`.
`helper_on_job`, `subcontractor_can_read_jobs_ledger_row`, `can_report_stage_progress`, `on_site_can_touch_job`, `superintendent_report_job_anchor_allowed` and `superintendent_can_touch_job_thread` answer false for a job shut to the caller.
Since v2.9912 (`20261227011500_job_reads_once.sql`, the SQL bed `job-reads-once`) the two crew read policies on `jobs_ledger` ask a set once per statement, `helper_on_jobs()` and `subcontractor_readable_jobs()`: each is every job its row function answers true for, a shut job left out, and a change to a row function is a change to its set.
Since v2.9913 (`20261227063000_on_site_reads_once.sql`, the SQL bed `on-site-reads-once`) the twelve read policies that called `on_site_can_touch_job(job)` ask a set once per statement as well, `on_site_jobs()`: every job that function answers true for, worked out as the caller, as that function is.
The write policies on those tables still call `on_site_can_touch_job(job)` on the row being written, and a change to it is a change to `on_site_jobs()`.
Both crew sets ask `jobs_shut_to_me()` once where they asked `job_shut_to_me(job)` for every team row and schedule block, and name the same jobs.
Since v2.9915 (`20261227090000_schedule_bank_customers_reads_once.sql`, the SQL bed `schedule-bank-customers-reads-once`) six read policies on `job_schedule_blocks`, `mercury_transactions` and `customers` call `is_office_staff()`, `is_dev()` and `is_assistant()` inside a scalar subquery, once per statement.
The crew's read policy on `customers` asks a set, `customers_on_my_schedule()`: every customer `user_has_schedule_block_for_customer(customer)` answers true for, and a change to one is a change to the other.
`job_schedule_blocks` and `jobs_ledger_team_members` stay readable, so a locked person's list can show the job's number and a lock.
Since v2.8692 (punch list #439, piece 4, `20261127052337_site_secrecy.sql`) a required paper may be one a site wrote (`job_required_papers.site_secrecy_id`), and for such a row one signature a person covers every job of the site, and a subcontractor's login is neither asked nor shut out (`site_paper_covers_user`).
`site_secrecy` is read by the office and the estimator (`is_office_or_estimator`) and written by nobody but `site_secrecy_turn_on`, `site_secrecy_turn_off` and, since v2.9060, `site_secrecy_set_details` (a site's code name and its contact, a name and a phone), which the four office roles call and a digital twin, an archived account and a training account do not.
Since v2.9516 `site_links` keeps the id a link to one site's papers carries: nobody reads or writes it directly, `site_link_make` answers a site's id to the accounts with the Agreements tab, and `site_link_open` answers one of four states, with nothing of a secret site for a reader who owes its paper.
`site_secrecy_preview` is the office's too.
**The lists and the service key** (v2.7665, `20261118020000_job_papers_lists.sql`): `search_jobs_ledger`, `list_assigned_jobs_for_dashboard`, `list_superintendent_jobs_for_dashboard` and `list_jobs_for_tally` answer a job shut to the caller with its number alone, and `list_reports_with_job_info` leaves its reports out.
A locked job is found by its number and never by its name, its address or its development.
`job_shut_to_user(job, user)` and `jobs_shut_to_user(user)` ask the lock about a named person and run for the service role alone.
**What a GC reads about a job's papers** (v2.8503, `20261124160000_job_papers_gc_page.sql`): `job_papers_gc_page(job ids)` runs for the service role alone, for the `customer-portal` function, and only for the jobs a link's customer is the GC on.
It answers a count over the office's own roster and each sub business by name, and a helper's, a crew member's or an office person's name only on a paper the office set to show every signer by name.
**What the GC sees** (v2.8533, `20261124170000_job_paper_gc_view.sql`): `job_paper_set_gc_view(required paper, view)` is the office's alone, never a twin, an archived account or training, and the row keeps who set it and when.
Under the count alone the function sends no business, and it sends the signers only under every signer by name, so what the setting hides never reaches the page.
**A GC's proposal** (v2.8553, `20261125023655_job_paper_gc_proposals.sql`): `job_paper_propose` runs for the service role alone, for the `submit-portal-request` function, and holds the job to the link's customer as its GC.
It refuses picks that loosen any topic or change nothing, and it writes `job_paper_proposals` and never the paper.
`job_paper_proposal_decide(proposal, take, why)` is the office's alone, never a twin, an archived account or training, and a take saves through `job_paper_set_settings` under that function's own rules.
The office reads `job_paper_proposals` and writes it only through that function, and no other role reads a row.
A GC's picks from a walked builder go through the same door since v2.8860 (punch list #404, step 10): `submit-portal-request` kind `builder_picks`, from a GC's or a merged link only.
The function holds the picks to the link's own customer's live send, to the revision that is live, and to a builder whose `gc_picks` a dev switched on, and it writes `document_builder_picks` with the service role and nothing else.
The Needs You line for a waiting proposal (v2.8558, the source `jobPaperProposals`) is the same office set's, and it reads the table under that policy, so no other role has the line.
**The GC's own form** (v2.8571, `20261125180000_job_paper_gc_own.sql`): `job_paper_set_gc_own(required paper, own)` is the office's alone, never a twin, an archived account or training, and the row keeps who set it and when.
It refuses a paper that is not a form, and a check on the table holds the mark to a form whatever writes the row.
`job_papers_gc_page` answers a job that requires a marked form to the same service role alone, with the count and each sub business and never a signer by name.
The GC's page gets a settings list with names and plain words only: the lines the office reads beside a choice never leave the portal function.
The roster's body is `job_papers_roster_now`, granted to nobody, and `job_papers_roster` stays the office's alone.
**A job's sample** (v2.8506, `open-job-paper-sample`) opens with no login for the GC on that job alone: the portal link must show their GC jobs, and the paper must be one that job requires now.
It carries a made-up job and signer, and every other paper answers one refusal.
The edge functions that read a job with the service key ask them through `_shared/jobPapersLock.ts`: `plan-set-files`, `drive-link`, the four push functions and `schedule-share-dispatch`.
A person locked out of a job gets no push that names it, and their schedule email shows its number and time only.
The guard fails open: a read that fails reads as not locked, so a notice on a job that requires nothing is never stopped.
**A sub with no login** (v2.7675) has no row security behind them: their page is read and written with the service key behind a link, so `sub-portal` and `submit-sub-portal` are the lock for that person.
Both ask `job_papers_for_person(job, person)` through `_shared/subPortalJobPapers.ts`, and a job is shut to the sub while one of its papers is not signed.
For a shut job the page's read hands back the job's number, its days and the sub's own money, and holds back the address, the job's name, the scope lines, the notes, the payment memos and the plans link.
Every press on a shut job's sheet or work order is refused in words, and `sign_job_paper` starts a paper only for a job the sub has work on.
This guard fails closed: a job whose papers cannot be read is held shut on the sub's page, since nothing else stands behind it.
A sheet with no job link belongs to no Pipeline job and is not held back.
**The prompt** (`JobPapersGateModal` over `useJobsClosedToMe`) is drawn in place of the job window for anyone who owes a paper, every role, the office too.
It shows the job's number and the papers' names and nothing else of the job.
No clock starts on a job the caller owes a paper on: the picker, Job Mode's On my way and the job change all open the prompt instead.
**Lists** hide a closed job's name, address, customer and note from every role but the office and the primary (`useJobsLockedInLists`, `jobPapersPromptOnlyRole`): Job Mode's card, the crew's schedule, the calendar and the clock-in picker show its number and a lock.
The office's and a primary's lists keep showing the job, by the owner's call: for them the prompt at the job and the Needs you line are the lock.
From the prompt the office can open the job's papers and who has signed, so a paper can come off without signing it first.
`get-contract-signing-link-for-self` mints a link for a job's paper only for the roster person it was made for, matched by `people.account_user_id`.
The section **Papers before this job opens** on the job window's Documents tab and the chip in the job's head are drawn for the office roles alone (`isOfficeRole`: dev, master technician, assistant, controller).
`job_required_papers` holds the papers a job requires of everyone who opens it.
The office (dev, master technician, assistant, controller) reads it through `is_office_staff()`.
It has no write policy and no write grant: rows are written only by `job_papers_require`, `job_paper_set_settings`, `job_paper_remove` and the setters of a row's marks (`job_paper_set_basis`, `job_paper_set_gc_view`, `job_paper_set_gc_own`), all office only.
Since v2.8679 (punch list #443, row 10) a dev alone deletes one taken-off paper of a ZZ test job through `delete_test_job_required_paper()`, `SECURITY DEFINER` behind `is_dev()`, `job_is_zz_test()` and a count of each of the four things that can point at the paper: a person's copy, a GC proposal made on it, a GC proposal taken as it and a later revision (migration `20261127023400`).
`list_test_job_removed_papers()`, behind the same two checks, reads a test job's taken-off papers with those four counts, for the folded line **Taken-off papers** that a dev alone reads under the section on a ZZ test job (`removedPapersDrawn`).
Both are granted to `authenticated` and revoked from `anon`, and the table's writes stay revoked, so a direct delete is still refused for everyone.
A job's settings for a paper built from settings (v2.8145) are the office's to set and never a digital twin's: `job_paper_set_settings` also refuses an archived account and a training account itself, and `job_paper_clauses`, the job's paper as the database reads it, answers the office and the service role alone.
Once a copy is signed nobody changes that row's settings, the database's owner included (`job_paper_settings_locked`).
The office's change after that signature, tighter or looser, makes a new row that everyone signs again (v2.8182).
`job_paper_set_basis` moves a required paper's basis in place: the office alone, never a digital twin, an archived account or a training account.
The job's settings page (v2.8184) is drawn for whoever sees **Papers before this job opens**, and every press on it is one of these functions, so the database decides who may set a job's settings.
Everyone must sign, the office too: `job_closed_to_me(job)` is true for any signed-in user who has not signed every live paper on the job, and false for the service role.
The signer is the roster person tied to the login (`people.account_user_id`), never a name match.
A login tied to no roster person reads as owing and cannot start a paper.
`job_papers_mine(job)` hands any signed-in user the job's number and its papers' names, and nothing else of the job.
`job_paper_start` makes the caller's own copy.
Only the office or the service role makes one for someone else.
`job_papers_roster(job)` is office only.
`job_papers_for_person` and `job_paper_job_number` run for the service role alone.
The policies on `person_contract_documents` are unchanged: a person never reads their own paper's row, only the functions' answers and the signing page.
A training-mode account cannot sign, since starting a paper is a write.

### A change on a job: the receipts (v2.9604, `20261209190000_job_change_receipts.sql`, punch list #494)

`job_change_receipts` holds one row for each person a change on a job was for: the words they were told, what became of the push, and when they pressed **I saw it**.
A person reads their own rows.
The office and the estimators read every row (`is_office_or_estimator`), which is the office's line of who was told and who has seen it.
A primary and a superintendent read their own rows alone.
The one write a signed-in caller has is `seen_at` on their own row, and a trigger stamps it with the database's time and keeps the first press.
Every other write is the sender's, with the service role.
Since v2.9622 the office and the estimators may ask the sender to tell a job's people of a signed change order they just put on a job (`notify-job-change`, which reads the record itself and takes no words).
Since v2.9625 the same people may ask it of an owner's change order they recorded as signed and of an RFI's answer they recorded on the GC desk, and since v2.9638 the people told are the project's superintendents, its project manager and the person of ours who asked an RFI, whose row names the project (`project_id`) and no job.
Since v2.9629 anyone signed in may ask it to tell the people a move of theirs on the schedule changes a day for, and the function tells only of a move the schedule's own ledger holds under the caller's name.
The table carries `job_papers_fence`, so a person who still owes the job a paper reads none of its rows until they sign, and a row with no job passes the fence since v2.9638 (`20261210012000_job_change_receipts_project.sql`).
`anon` holds nothing, and the four fences apply.

### A change on a job: a trade company's receipt (v2.9628, `20261209223000_gc_company_change_receipts.sql`, punch list #494)

`gc_company_change_receipts` holds one row for each trade company told of a change on a GC job: a signed change order or an answered RFI, the day it was told, and when the company pressed **We saw it**.
The schedule's team for the job reads and adds rows (`gc_on_schedule_team`: the GC office and the job's project manager), through `gc_record_change_tells`, which runs as its caller.
That verb reads the change order and the RFI under the caller's own policies, so while Building's records are a dev's only a dev finds a change to tell.
Since v2.9643 the schedule's **Tell the trades** calls it, once for each change after `gc-trade-email` sent the change's email or answered that it went before, so only whoever may send a trade email writes a row (`GC_TRADE_EMAIL_ROLES`, a dev today).
Nobody signed in edits or deletes a row.
**We saw it** is `gc_trade_saw_change`, the service role's alone, called by the trade portal's function for the company its link turned into, and the first press stands.
A company reads its rows through that function and never through a policy.
Since v2.9635 the press is the `saw_change` kind of `submit-gc-trade-portal`, and `gc-trade-portal` hands the company only its receipts not yet pressed, on its own projects, each with the words its email already carried.
`anon` holds nothing, and the four fences apply.

### Contract documents: type/expiry/identity columns (v2.1213, `20260801200000_contract_doc_types_expiry.sql`)
- `person_contract_documents` gains `doc_type` (agreement|coi|w9|license|other, default agreement), `expires_at`, and `person_id` (FK `people`, resolver backfill + `contract_docs_set_person_id` trigger).
  **No RLS changes** — column-additive;
  existing contract-document policies govern who sees the new compliance fields.

### claim-dev is break-glass only (v2.706, `20260717150000_claim_dev_break_glass.sql`)
- **What**: the "Enter code" form (Settings → Advanced) promotes to dev **only when no usable dev exists** (`role='dev' AND archived_at IS NULL AND read_only=false`).
  A `read_only` or archived caller is refused even then — a frozen account never escalates.
  Previously it promoted **any** non-subcontractor role instantly, bypassing the v2.695 self-promotion guard (service-role ⇒ `auth.uid()` NULL ⇒ guard early-returns).
- **Enforcement**: `claim_dev_attempt(uuid, boolean)` — `SECURITY DEFINER`, **`REVOKE`d from `authenticated`, granted only to `service_role`**, so the claim-dev edge function is its sole caller.
  Race-free via `pg_advisory_xact_lock`.
- **Audit**: every attempt lands in `claim_dev_attempts` (append-only;
  **dev-only SELECT**;
  no client write policy).
  Repeated refusals raise a dev dashboard alert.
  Refusals are **opaque to the caller** by design — a correct-code-but-refused response would be a code oracle.
- **Removed**: `delete-user` (undeployed 2026-07-17) — its `users` hard-delete cascaded 100 FKs into archived-but-unrestorable loss.
  Use `archive-user` (bans + soft-archives, reversible).

### Bulk-deletion alerting (v2.705, `20260717120000_bulk_deletion_alerts.sql`)
- **Who**: **dev-only**.
  `list_bulk_deletion_alerts()` is `SECURITY DEFINER` with the `WHERE public.is_dev()` idiom — a non-dev gets zero rows.
  Surfaced as a self-gating Dashboard notice;
  thresholds configured in a dev's **Bulk-deletion alert** block on **Settings → Data & recovery**.
- **What**: a read-side aggregate over `deleted_records_archive` (no new capture).
  Flags one `(actor, time-bucket)` per burst where `count(distinct group_key) >= bundles` **OR** `count(*) >= rows`.
  Counts **bundles** (whole jobs/bids/customers), because one job delete archives ~20 rows and a row-only threshold would fire on every ordinary delete.
- **Scope**: **excludes the caller's own deletions** by design — other devs still see your bursts, so no spree is invisible to everyone.
  Thresholds live in `app_settings` (`bulk_delete_alert_*_v1`, all-read/dev-write) and are read server-side so the notice and its numbers cannot disagree.

### A held check — the record (v2.9344, `20261204140200_held_check_tables.sql`)
- **What**: `held_checks` and `held_check_lines` keep a check that is held for its bills until the bank makes it good (punch list #437, piece 3).
  Nothing reads them to chase a bill or release a lien yet.
  Since v2.9351 (`20261204171800_held_check_accounts_receivable.sql`) Accounts Receivable reads them: `list_mercury_transactions_for_bank_payments` and `count_mercury_transactions_for_bank_payments` leave out a deposit under a live hold, `apply_mercury_bank_payment_allocations` refuses a deposit under a live hold, and it and `mark_invoice_paid` refuse a payment past what a live hold leaves open on a bill, for every caller those four already answer.
  Since v2.9348 (`20261204141600_held_check_count.sql`) the count writes a held check's payments with nobody signed in, from a trigger on `mercury_transactions`, a trigger on `held_checks` and the daily `count_held_checks()`, which answers a `dev` and the service role alone.
  `count_held_check_now()` is `master_technician`, `controller` and `dev` only, with a typed reason.
- **Who reads**: a line is read by whoever reads its bill, since its policy asks the bill table (`jobs_ledger_invoices`) under the caller's own rules.
  So office staff (`is_office_staff()`) read every line and a `primary` reads the lines on the bills of their own jobs.
  A check is read by office staff and by whoever reads one of its lines.
- **Who writes**: nobody at the table, which has no write policy and grants `authenticated` `SELECT` alone.
  `hold_check_for_bills()`, `let_held_check_go()` and `pair_held_check()` are office staff only, SECURITY DEFINER, revoked from `anon`.
  `_held_check_deposit_refusal()` is revoked from every client role.
  The SQL bed `held-check` reads each of these back.
- **Who sees the screens** (v2.9350): the Dashboard's **Checks** card inside Money in, the held checks' line of Needs you (source `heldChecks`, `needsYouSources.ts`) and the hold's window draw for office staff alone (`isOfficeRole`), the four the three functions answer, and read nothing for anyone else.
  Payoffs on the Lien desk reads the live holds on its jobs' bills under the reader's own policies, and a seat that may not read them sees its liens as before.

### Checks that came back — the case (v2.4320, `20261001230000_ar_returned_check_cases.sql`)
- **What**: `mercury_transaction_ar_returned` grows into the case of a returned check (source, reason, opened, closed, replaced by).
  Its four existing RLS policies (the AR roles) are unchanged.
- **Who**: `list_ar_return_cases()` — dev, master_technician, assistant, controller, and the service role (the notifier), and no longer `primary` since v2.7931 (punch list #400, `20261119104000_primary_money_desks.sql`);
  revoked from `anon`.
  `open_ar_rejected_check_cases()` — service role only (the hourly `ar-returned-checks`, `X-Cron-Secret`).
  The opening trigger function is revoked from every client role.
  `set_mercury_transaction_ar_returned` keeps its roles, without `primary` since v2.7931, and now refuses to untick a check the bank returned.
  **v2.4325** adds the case's writes — `take_returned_check_off_jobs()` (every payment on the deposit off its job in one transaction, each through `remove_jobs_ledger_payment_and_reconcile` and its own role and job checks), `close_ar_return_case()`, `reopen_ar_return_case()` — for the same roles (five until v2.7931 took `primary` out, four since), revoked from `anon`.
  **v2.4328** adds `list_ar_returned_check_payers()` (the jobs and bills each returned check touched, for the pay history) for the same roles and `primary`, which v2.7931 left on it because the Bill tab of a primary's own job draws its returned-checks warning from it.
  Since v2.8859 `list_ar_returned_check_payers()` answers a primary only the checks on the jobs of their own jobs' payers (`primary_payer_job_ids()`).
  **v2.4902** adds the unbanked check cases: `open_ar_unbanked_check_cases()` for the service role only (the hourly `ar-returned-checks`);
  `close_ar_unbanked_check_case()` and `reopen_ar_unbanked_check_case()` for the same four roles, revoked from `anon`;
  the table `ar_unbanked_check_cases` read by those roles through RLS and written only by those functions and the closing triggers on `jobs_ledger_payments`.
  **v2.4950** adds the Stripe cases: `record_ar_stripe_case()` for the service role only (`stripe-webhook`);
  `close_ar_stripe_case()`, `reopen_ar_stripe_case()` and `put_back_lost_dispute_bill()` (a lost dispute's payment off its job and its bill back to be billed again, in one transaction) for the same four roles, revoked from `anon`;
  the table `ar_stripe_cases` read by those roles through RLS and written only by those functions and the closing triggers on `jobs_ledger_payments` and `jobs_ledger_invoices`.
  Since v2.8566 the app calls a reopen (`reopen_ar_return_case`, `reopen_ar_stripe_case` or `reopen_ar_unbanked_check_case`, by the case's source) from one press, **Reopen…** under **Closed cases** in Accounts Receivable, drawn since v2.8588 for the same four roles on a case of any job closed as settled another way or not coming, and until then for a dev alone on a ZZ test job's case (`arCaseReopenDrawn`, `arCaseReopenProblem`).
  Since v2.8615 `reopen_ar_return_case()` itself reopens only a case closed as settled another way or not coming, as its two siblings always did, and refuses a replaced case with its reason (migration `20261126020832`).
  **v2.5033** adds the returned check fee (`20261010003000_ar_returned_check_fee.sql`): `list_ar_return_case_fees()` and `add_ar_return_case_fee()`, `SECURITY DEFINER`, for the same four roles, revoked from `anon`;
  the press refuses a training account and a digital twin in words first.

### Bids marked for a teammate (v2.4297, `20261001170000_bid_mark_requests.sql`)
- **What**: `bid_mark_requests` — one person marks a bid for another with a note;
  open until the receiver says Done or Not for me, or the sender takes it back.
- **Who**: both people must open the Bids page (`user_opens_bids()`: dev, master_technician, assistant, controller, estimator, primary, superintendent;
  active accounts) and never the same person.
  SELECT only for the sender and the receiver (`from_user_id` / `for_user_id = auth.uid()`), no dev exception;
  no INSERT / UPDATE / DELETE policy — writes go only through the definer functions `mark_bid_for()` (the sender), `bid_mark_requests_seen()` / `bid_mark_requests_close()` (the receiver, their own open rows), `bid_mark_request_take_back()` (the sender, open rows).
  `user_has_push_device(uid)` answers only yes / no, and only to a Bids user.
  The push `notify-bid-mark` accepts only the request's sender and writes its own text.
  Read-only (training) accounts cannot mark.

### Bid marks — a person's own flags on bids (v2.4287, `20261001001500_bid_marks.sql`)
- **What**: `bid_marks` (`user_id`, `bid_id`, `marked_at`), one row per (person, bid) — "hold a row to mark it" on the nine bid workflow tabs and the Bid Board.
  Says nothing about the bid and changes no count.
- **Who**: the person only — SELECT / INSERT / DELETE each `user_id = auth.uid()`, no UPDATE policy, `anon` nothing.
  There is no cross-person read, dev included.
  Read-only (training) accounts cannot mark (`apply_read_only_*`).

### Bulk hours alert (v2.4281, `20260930233154_bulk_hours_alerts.sql`)
- **Who**: whoever approves hours — `list_bulk_hours_alerts()` is `SECURITY DEFINER` with `WHERE is_dev() OR has_payroll_access() OR is_assistant()`;
  anyone else gets zero rows.
  Surfaced as the red **Hours added in bulk** item on the Dashboard's Needs You card (snooze / dismiss like the deletion notice);
  thresholds on the **Settings → People & teams → Bulk hours alert** block, the owner's with a dev since v2.6755.
  Since v2.8893 that block's title and **Assistant hours visibility**'s carry no *(dev)*, and `ownerCardNames.test.ts` fails when a card the owner opens draws it.
- **What**: a read-side aggregate over `clock_typed_entries` (`kind = 'added'`, the typed-hours ledger below), one `(typist, time-bucket)` per burst with at least `bulk_hours_alert_days_v1` distinct **(person, day)** pairs — days, not sessions.
  **Look at them** opens the approvals queue on *Typed by hand* narrowed to that typist (`&typist=`).
- **Scope**: **excludes the caller's own typing** by design — everyone else who approves hours sees it, so no burst is invisible to everyone.
  A worker's own late entries count like anyone else's.
  Hours typed straight into the Hours grid (`people_hours`) are not seen — no typist or time on the row.

### Read-only (training) mode — any role, DB-enforced (v2.704, `20260717000000_read_only_all_roles_and_rpc_block.sql`)
- **Who**: a **dev**, a controller or a pay-approved master flags any user from People → Users → Account (the Training box) or the person desk's **Training mode** row (the Active Accounts window that held it retired in v2.4348).
  Available for **every role** as of v2.704 (previously assistant/controller only;
  the `users.read_only` column was always role-agnostic).
  **Nobody can flag their own account** — a read-only user cannot clear the flag themselves, so self-flagging was an unrecoverable lockout.
- **At the invite moment** (v2.2872;
  since v2.4348 both ways are **+ Hire**: *Email them a link* and *Set a password now*, and since v2.9424 a dev's third choice there, *Make a link, send no email*, which makes the login through `invite-user` with `send_email: false` and shows the link to the dev who pressed): the form carries a **Start in training mode (read-only)** checkbox;
  `invite-user` / `create-user` accept `read_only?: boolean` and write it on the `public.users` upsert, so the account is flagged before its first sign-in.
  Service-role writes pass `users_guard_privileged_columns` (`auth.uid()` IS NULL) — no migration.
  The same PR removed the dialogs' `master_technician` default (role is an explicit choice;
  Send/Create disabled until chosen), put the Desk-style confirm on the Active Accounts role select, and made every role label come from one helper (`src/lib/roleLabels.ts` + its `_shared` twin — the email says "as a Helper", never "as a Master_technician").
- **What it blocks**: everything.
  Enforcement is two-layered — the RESTRICTIVE RLS policies from v2.693 (`read_only_users_cannot_insert/update/delete` on 228 tables) **plus** a statement-level `read_only_block_stmt` trigger (`block_if_read_only()`) on every RLS-enabled public table.
  The trigger is what closes the `SECURITY DEFINER` gap: a table's owner bypasses RLS, so ~79 mutating definer RPCs (e.g. `mark_invoice_paid`, `delete_ready_to_bill_invoice`, `migrate_job_ledger_costs_and_delete`) previously ran **unblocked** for a flagged user.
  Triggers fire inside definer functions, so they no longer do.
- **What it does not block** (by design): writes with no JWT — cron, service-role and edge functions (`is_read_only()` is false when `auth.uid()` is NULL) — and the passive-browsing telemetry tables `user_app_activity_daily`, `user_app_activity_page_daily`, `estimate_customer_events`.
- **Clock in/out carve-out** (v2.1066, `20260728235607_read_only_allow_own_clock_punch.sql`): a read-only user can still punch their **own** `clock_sessions` rows — trainees work real hours and payroll needs them.
  The restrictive INSERT/UPDATE policies on that one table allow own-row `user_punch` writes, and the blanket statement trigger is replaced there by row-level `block_if_read_only_clock_row()`: own rows only, approval columns (`approved/rejected/revoked _at/_by`) frozen so a read-only user with pay access cannot self-approve, DELETE only for the salary-sync's own unapproved `salary_schedule` rows.
  Everything else — other people's sessions, `people_hours`, approvals, all other tables — stays blocked.
- **Quick add** (v2.3655, `add_quick_time(p_minutes, p_note, p_ended_at)`, `SECURITY DEFINER`, EXECUTE to `authenticated`): gated inside to the roles in `app_settings.quick_add_roles_v1` (Settings → People & teams → Quick time add, v2.3677;
  **assistant · controller · estimator · dev** when unset), not archived, not a twin, not salaried (unless `record_hours_but_salary`), and — unlike the punch carve-out above — **not read-only**: a trainee's real hours are their punches;
  a self-reported block is not something training mode grants.
  The `quick_add_minutes` mark is the RPC's: `clock_sessions_guard_quick_add` refuses a direct insert carrying it, refuses the owner changing it or stretching the entry past its length, and lets a dev, a pay-approved master or an assistant correct **someone else's** entry (never their own — an assistant both uses the door and approves hours).
  Service-role writers are not bound.

### Archived (the seal) — any role, DB-enforced (v2.6572, `20261106120000_archived_seal.sql`; punch list #256 PR 7)
- **Who**: every signed-in caller whose `users.archived_at` is set — `caller_is_archived()`, one primary-key lookup in the shape of `is_read_only()` (about 5 microseconds a call).
  Until v2.6587 no such caller could sign in at all (`archive-user` bans the login);
  since the Away note (PR 8) a login with a note on is not banned, so the seal is what decides what a signed-in teammate who left can reach: one screen, and nothing behind it.
- **What it blocks**: everything but one RPC, in four locks.
  `archived_pre_request()` is `pgrst.db_pre_request` on `authenticator`, refusing every API request from an archived caller with sqlstate `PT403` except `/rpc/my_away_note` (a request with no caller passes);
  `apply_archived_read_blocks()` puts one restrictive `archived_fence` policy for every command on every RLS-enabled public table — reads as well as writes, since realtime obeys the read policies — and the same fence on `storage.objects`, so files close too;
  and every edge function that reads the caller and switches to the service role calls `refuseArchivedCaller` before the service role does anything for them (v2.6579 swept the call into all 104 such functions, `npm run check:edge-archived-guard` in CI;
  [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md) → *The archived guard*).
  The client reads the role read's `PT403` as `archivedCaller` and draws the Away page in place of everything (`App`'s `ArchivedCallerGate`;
  [GLOSSARY.md](./GLOSSARY.md) → *Away note*).
- **What it does not block**: a request with no caller — cron, the service role, migrations, a bed fixture — and the one RPC, `my_away_note()` (v2.6587, `20261106140000_away_notes.sql`), which answers the caller's own first name, note, day left, the office address setting and the office line, null for anyone else.
  `away_notes` itself is read by the people who may archive and written by nobody but the service role (the `away-note` function;
  the table has no write policy at all), so the Needs you **Away** line (v2.6590) reads rows for a dev, the controller or a pay-approved master and none for anyone else — the same answer the archive gate gives.
  People → Users' **See what they see** (v2.6846) is that same read by those same people, drawn as the person's page: no session is made for the person, so the seal is neither used nor lifted.
- **The fourth fence call**: every CREATE TABLE migration ends with `SELECT public.apply_archived_read_blocks();` beside the two read-only blocks and the twin fence, and `scripts/check-migrations.sh` rule 6 fails one after `20261106120000` that skips any of the four (`CLAUDE.md`).
  The probe `npm run test:pg:archived-seal` (`supabase/tests/archived_seal/`, in `scripts/sql-beds.txt`, so the SQL beds run it on every PR that touches a migration) proves the structure and the locks: every RLS table and `storage.objects` fenced, the gate set, the helper closed to the API, an active dev reading and updating where the archived one reads no row of any table and updates nothing, the gate on a table, a view, GraphQL and every RPC `authenticated` may call, the one pass to the note and the pass for no caller.

### Privileged `users` columns are DB-guarded (v2.695, `20260716090000_guard_users_privileged_columns.sql`)
- **What**: A `BEFORE UPDATE OF role, read_only, archived_at, is_sample, needs_supervision, team_prospects_access, trial_prospect_id, estimator_prospects_access, is_walk_tester, login_attached_at, clock_carries_past_midnight` trigger (`users_guard_privileged_columns()`) on **`public.users`** blocks self-privilege-escalation.
  Since v2.6511 `login_attached_at` (whether a sign-in stands behind the row, punch list #260) is the auth triggers' and the service role's alone: any signed-in write is refused.
  Only a **`dev`** may change **`role`**, **`is_sample`**, **`team_prospects_access`** or **`estimator_prospects_access`**;
  a dev, controller or pay-approved master may change **`read_only`** (never their own row, except a dev — v2.2713);
  a dev, master or assistant may change **`needs_supervision`** (never their own row, except a dev — v2.3611);
  a dev, master, assistant or controller may change **`clock_carries_past_midnight`** (never their own row, except a dev), the switch on a person's desk that has the app open a new session at 12:00 AM for a person on the clock at 11:59 PM;
  **`archived_at`** is changeable only by the archive/restore edge flow;
  **`trial_prospect_id`** belongs to a dev or a Hiring-board holder (never their own row, except a dev — v2.3627);
  **`is_walk_tester`** is the walk kit's alone (v2.5727: no signed-in user, a dev included, changes it;
  the kit's `walk` function sets it as the service role, and a restrictive INSERT policy keeps it off any row a signed-in user inserts).
- **Why**: The `"Users can update own profile"` RLS policy checks only row ownership (`auth.uid() = id`), not which columns change, and `authenticated` holds column UPDATE on the table.
  Without the trigger, any authenticated user could PATCH their own row to `role='dev'` (full admin, incl. the cascading `jobs_ledger` hard-delete) or clear their own training-mode `read_only` flag.
  The role hierarchy in this document is only a real security boundary because of this guard.
- **Unaffected**: a dev's role and training-mode writes from the person desk (authenticated dev;
  the Active Accounts window that also made them retired in v2.4348), and service-role edge functions (`archive-user`, `restore-user`, `claim-dev`, `merge-users`) — the latter carry no JWT, so `auth.uid()` is NULL and the deny branches are skipped.

### Deleted-records archive is DB-captured, dev-only (v2.696, `20260716120000_deleted_records_archive.sql`)
- **What**: A `BEFORE DELETE` trigger (`archive_deleted_record()`, `SECURITY DEFINER`) snapshots the full deleted row (`to_jsonb(OLD)`) of high-value tables into **`public.deleted_records_archive`** — `jobs_ledger` + its ON DELETE CASCADE closure, `jobs_ledger_invoices`, `reports`, and `bids` + its cascade closure (**83 tables** as of v2.702 — jobs and bids trees plus customers→projects→workflows, estimates, payroll, time, supply houses/AP, sub labor, purchase orders, the material catalog, licences and writeups;
  **plus `people` (roster) + its cascade in v2.710**) — grouped by the top-level job/bid, with `deleted_by`/`deleted_at`.
  Fires for all delete paths (direct `.delete()`, delete RPCs, cascade);
  guarded so it never blocks a delete.
  Rows auto-purge after 90 days (`pg_cron`).
  Since v2.7800 a trip is kept too, and the trips office reads a site's own deleted trips through a function of its own (see *Trips*, **Deleted trips**).
- **Access**: The archive table is **dev-only** — RLS `SELECT USING (public.is_dev())`, and **no** INSERT/UPDATE/DELETE policy (only the `SECURITY DEFINER` trigger, owned by postgres, writes it).
  Not in the realtime publication.
- **Voided test bills** (v2.8682, `20261127024428_voided_test_bills.sql`, punch list #443, row 7): **`public.voided_test_bills`** holds one row a voided bill of a ZZ test job, beside the archive's copy of the bill's row and not in place of it.
  **Read** by a dev alone, through `voided_test_bills_select_dev` (`(SELECT public.is_dev())`).
  **Written** by nobody signed in: `authenticated` holds `SELECT` alone, `anon` holds nothing, and there is no INSERT, UPDATE or DELETE policy.
  The `void-stripe-invoice-for-revert` edge function writes it as the service role, right before it deletes the bill, and only for a job whose name or stored customer name starts with ZZ.
  Who may void a bill is unchanged, and a bill of a real job leaves no row.
  A dev reads the rows under the folded line *Voided test bills · N* at the foot of Bill Customer on that job, where nothing can be pressed (`BillCustomerVoidedTestBills`).
  A row goes with its job and nothing else removes one.
- **Restore (v2.698, `20260716180000_deleted_records_restore.sql`)**: two **dev-only** RPCs — `list_deleted_records(p_limit)` (restorable bundles;
  a non-dev gets zero rows) and `restore_deleted_records(p_group_key, p_dry_run)` → `{ok, dry_run, inserted, warnings, blockers}`.
  Both `SECURITY DEFINER` with an inlined `role = 'dev'` gate (`EXECUTE` is granted to `authenticated`;
  the gate, not the grant, is the boundary).
  Restore is **all-or-nothing** with a real dry-run preview: a dangling **nullable** FK is nulled + warned, a dangling **NOT NULL** FK is a blocker and nothing commits.
  Restored bundles are stamped `restored_at`/`restored_by` and drop off the list.
- **UI (v2.699)**: **Settings → Data & recovery → Recently deleted (dev)** — lists restorable bundles and drives the two RPCs. the block is dev-gated inside `SettingsDataTab` (`isDev`;
  since v2.6766 the `settings-data` group also opens to the controller and the owner for their own blocks);
  the RPCs enforce dev independently, so the UI gate is convenience, not the boundary.
  Since v2.8688 a deleted ZZ test job's entry there offers **Send its Drive folder to the trash…** to a dev, and `job-drive-folders` enforces dev itself for that body (403 `dev_only`).
  Since v2.8677 a person's bundle that holds a copy of the users row goes to `restore_deleted_test_person` in place of `restore_deleted_records` (`restoreFunctionFor`), which gates on `is_dev()` itself (see *A row made by mistake can be deleted*).

### Bid history is DB-captured, read with the bid (v2.4598, `20261007040000_bid_changes.sql`)
- **What**: An `AFTER INSERT/UPDATE/DELETE` row trigger (`record_bid_change()`, `SECURITY DEFINER`) on the seventeen tables that hold what people type on a bid (`bid_changes_tables()`) writes each real change into **`public.bid_changes`**: who (`auth.uid()`), when, the columns, old and new values, and the row's name, count row and version.
  Punch list #73;
  nothing reads it until the History pane.
- **Access**: **SELECT** `is_dev() OR EXISTS (SELECT 1 FROM bids …)`.
  Whoever can read the bid under their own `bids` policies reads its history.
  A primary sees only the bids they are on;
  a superintendent sees none.
  A deleted bid's history is a dev's alone (no foreign key, so it stays).
  **No** INSERT/UPDATE/DELETE policy, and those privileges are revoked: only the trigger writes it.
  Not in the realtime publication.
- **Put back** (v2.4954, `put_back_bid_change`, SECURITY INVOKER): the History window's Put back writes a change's old value under the caller's own policies on that table, so only someone who can edit the bid can put a value back (the owner, 2026-10-08);
  a read-only user and a digital twin are held by their usual fences.
  The ledger records the put back as the caller's change, tagged `put-back`.
  `EXECUTE` for `authenticated`.
  **A removed row** (v2.5079, migration `20261010017000`): `list_bid_removed_rows` and `restore_bid_removed_row` (SECURITY DEFINER) read the delete archive for one bid and put one of its rows back, only for someone `can_edit_bid` admits, the bids update policy as one check (its roles, a primary's own bids, not training mode, a twin's own bids).
  The archive's own read stays dev-only, and a whole bid stays the dev's restore.
  **Undo a whole action** (v2.5098, no new function): offered only when `can_edit_bid` says yes, and every write goes through the two functions above or, for a row the action added, a plain delete by id under the presser's own RLS on that table, tagged `put-back`, from archived tables only.

### The bids of the day: the beat by bid and the kept list (v2.8605, `20261125223610_bid_day_ground.sql`)
- **What**: two tables under the Clock out sheet's list of the day's bids (punch list #445).
- **`user_bid_activity`** holds the seconds a bid was in front while the person was at work on it, one row a person, a bid, a Bids tab and a five-minute bucket.
- It follows the Activity tab's rule and goes no wider: the person reads their own rows, the owner and a dev read every row, and so does anyone on `user_app_activity_viewers`.
- No client writes it: `bump_user_bid_activity()` writes it as the caller, never raises, and writes nothing under View as, in training mode or for a digital twin.
- Since v2.9633 the takeoff tool's server writes it too, through `takeoff-beat` and the service-only `bump_takeoff_tool_activity()`, for the person and the bid it names by its own ids.
- That door holds the bridge secret and no JWT, and it writes nothing for a digital twin, a person in training mode or an archived person.
- **`bid_day_entries`** holds the list a person left at clock out, one row a person, a company day and a bid, kept or taken off.
- It is read by whoever may read the person's clock sessions: the person, a dev, payroll access and the office (`is_assistant()`, so the controller too).
- A person writes only their own rows, for today or yesterday by the company's day, on a bid they can read, and no one deletes a row.
- **`save_my_bid_day()`** and **`get_my_bid_day()`** are `SECURITY INVOKER`, so both run under the caller's own row policies and an archived caller reads nothing.
- **The owner's answer** (2026-11-25, asked by name before the push, relayed by the managing session): asked *Do the three picks stand, and may #9878's migration be pushed after it merges?*, the owner said "Yes, push it".
- The three picks: the kept list is read by the person, a dev, payroll access and the office, and not by a lead.
- The trace is read by the person, the owner, a dev and only those on the Activity tab's viewer list, so the office does not read it unless granted.
- The trace is kept with no end date.
- **The beat's sender** (v2.8609): `useBidActivityBeat` in `Layout.tsx` sends for the bid in front, the one in the Bids page's address or, since v2.9490, the one open in the Bid window on the Bid Board or Followup (`bidInFrontOf`), only while the person pressed, typed or scrolled in the last five minutes, and sends nothing while View as is on.
- **The stretches kept with the list** (v2.9160, `20261202123544_bid_day_entries_seen.sql`): `bid_day_entries.seen` holds where in the day each kept bid was seen, as five-minute pairs the person hands in at clock out.
- It is read by whoever reads the row, so the office reads when a bid was in front for the bids a person kept, and for no other bid.
- The trace itself (`user_bid_activity`) is read by nobody new.
- **The owner's answer** (2026-12-02, relayed whole by the managing session): asked on 2026-12-02 whether the office may read when in the day each kept bid was in front, and shown the pick *Yes: the times of the kept bids ride with the kept list* beside his answer of 2026-11-25, the owner typed "h3 its pick" in the managing session.
- It narrows his pick of 2026-11-25 for kept bids alone: the office still does not read the trace, and reads the times of the bids a person kept, as the person handed them in.
- **Asked again before the migration merged** (2026-12-02, typed in the next run's managing session): to *may the office read what time of day each kept bid was in front?* the person typed "Yes, H3 stands".
- **Read by whoever can read the bid** (v2.9287, `20261203080345_bid_day_read_by_bid.sql`): a second read rule, `bid_day_entries_select_by_bid`, lets anyone who can read a row's bid read that row, whole, with its times of day.
- It asks `bids` under the caller's own policies, so a primary reads only the rows of their own bids, and a lead, a helper and a superintendent, who read no bid, read no row by it.
- Writes are unchanged, and the trace (`user_bid_activity`) is read by nobody new.
- **The person's answers** (2026-12-03, pressed in the `hours` thread's question windows): to *who should see another person's bids on a bid's page and the Schedule?* they pressed "Everyone who opens the page", and to *should the new read keep the times of day a bid was open with the office only?* they pressed "No, show everyone".
- These widen the picks of 2026-11-25 and 2026-12-02 above, which kept the list and its times of day to the person, a dev, payroll access and the office.
- **Test**: `npm run test:pg:bid-day` (`supabase/tests/bid_day/`).
- **The Schedule's read** (v2.9289, `20261203173245_schedule_bid_days.sql`, punch list #469 step 6): `list_schedule_bid_days()` is `SECURITY DEFINER` and answers, to the five roles the Schedule page opens for and never to a person who has left, the kept bids of a person with an office block that day as a number, a name, changed or added, and one tab.
- It hands out no size and no time of day, and through it a superintendent reads those numbers and names though they open no bid (the person's answer *Count and labels*, 2026-12-03).
- **The time said for a bid added by hand** (v2.9299, `20261203221937_bid_day_said_seconds.sql`): `bid_day_entries.said_seconds` is written by the person alone through `save_my_bid_day()`, only on a row whose source is `person`, and is read by whoever reads the row.
- **What a person says of a quiet stretch** (v2.9631, `20261209233000_bid_day_said_stretches.sql`, punch list #475): `bid_day_said_stretches` is written by the person alone, for their own last seven days, through `save_my_bid_day_stretch()`, which is `SECURITY INVOKER` and refuses under View as, in training mode and for a digital twin.
- It is read by the person, a dev, pay access and the office, and not by a reader of the row's bid, since a stretch on no bid has no bid to read by.
- **A bid's hours** (v2.9302, `20261203231056_bid_hours_read.sql`, punch list #475 step 3): `list_bid_hours()` runs as its caller, keeps the bids the caller reads from `bids` under their own rules, and answers each person's hours on them a day, split from office days and clocked straight on, with no dollars, no wage and no time of day.
- It reads through `app_private.bid_hours_core()`, which is `SECURITY DEFINER`, does not ask who its caller is and sits in a schema the API does not serve, so `app_private` is never added to the API's schemas.
- The core refuses a request whose path names it, a digital twin is answered nothing, and `app_private` holds no table and no function open to `PUBLIC` or `anon`.
- Since v2.9308 the pages draw it: whoever can open a bid reads who spent how long on it, on the History window's **On the clock** chip and on the Labor tab's **Bid labor recorded** line, as hours with no dollars.
- The dollars of those hours are worked out in the page and drawn only for a dev, a master technician and the controller (`canSeeBidCostDollars`), so an estimator reads hours and no wage.
- Through it a person who can open a bid reads a teammate's hours on that bid, which before were read by a dev, a person with pay access, the controller and an assistant (the person's answer *A read function*, 2026-12-03).
- **Test**: `npm run test:pg:bid-hours` (`supabase/tests/bid_hours/`).
- **A robot's own copy of a bid** (v2.9338, `20261205050700_robot_copy_seal_until_on_record.sql`, punch list #468 step 1): the restrictive `SELECT` policy `robot_copy_seal` on `bids_count_rows`, `bid_pricing_assignments` and `bids_submission_entries` holds back the rows of a copy whose bid has no `bid_date_sent` and whose run is not scored, read once a statement from `sealed_robot_copy_ids()`.
  A dev reads every copy, a digital twin reads its own (`created_by` or `estimator_id`), and an estimator, assistant, controller, master technician or primary reads a copy's rows once the bid is sent or the copy's run is scored, which a recorded best effort does before the send.
  The copy's own `bids` row and its `bid_audits` row stay readable, and anon cannot run the function.
  Since v2.9499 a workflow tab opened on a sealed copy says so above its content (`SealedRobotCopyLine`), by one read of `sealed_robot_copy_ids()` that changes no permission.
  The first try, v2.9331 (`20261204105800_robot_copy_seal.sql`), closed a copy until the bid was sent and was taken back the same day by v2.9339 (`20261204121600_robot_copy_seal_taken_back.sql`), since a best effort opens the robot's envelope before that.
  **Test**: `npm run test:pg:robot-copy-seal` (`supabase/tests/robot_copy_seal/`).
- **A bid's way with the robots** (v2.9488, punch list #468 step 2): `bids.robot_way` is written by whoever may write the bid, under the `bids` policies as they stand, with no new policy.
  Who is offered *Beside me* is `app_settings` `robots_beside_v1`, read by every signed-in user, as `app_settings` is, and written only by a dev under the table's own dev policy.
  The row is a setting of what the screens offer, never a fence: a later step's server check holds *Beside me* to the people and the bids it names.

### Stripe out-of-band payment unwind (v2.362, refinements v2.363)
- **Who**: **`dev`**, **`master_technician`**, **`assistant`**, and **`primary`** with the same job-access pattern as **`mark_invoice_paid`** (RPC **`revert_stripe_oob_invoice_payment`** enforces this).
- **Where**: **Hosted Stripe bill** panel (**`HostedStripeBillPanel`**) when the ledger invoice is **Paid** — **Undo out-of-band payment** issues a Stripe **credit note** (no card charge on the invoice) and reverts the ledger row to **Billed**.
  **v2.363**: optional **`onAfterOobUnwindSuccess`** refreshes **Edit Job** **Payments received** and **Bill Customer** success-screen job snapshots so **`jobs_ledger_payments`** removals match the form without reopening the editor.
- **Audit**: Staff with job access may **`SELECT`** **`stripe_oob_payment_reverts`**;
  **`dev`** has full table access.

### Edit Job payment unlink (`remove_jobs_ledger_payment_and_reconcile`, v2.436)
- **Who**: **`dev`**, **`master_technician`**, **`assistant`**, and **`primary`** — RPC enforces role + the same job-access **`EXISTS`** pattern used by other billing RPCs (e.g. **`mark_invoice_paid`**).
  **`superintendent`** and other roles do not receive **`EXECUTE`** on this function.
- **Where**: **Edit Job** → **Billing** → **Payments received** — **Mercury** **Unlink and remove**, and removing persisted **non-Mercury** rows tied to **non-Stripe** **`jobs_ledger_invoices`** (after confirm).
- **Stripe-hosted invoices**: RPC **rejects** when the payment’s **`invoice_id`** points at an invoice with non-empty **`stripe_invoice_id`**;
  UI hides **Unlink** in that case.
  Use Stripe / out-of-band reversal flows for hosted invoice payments.

### Accounts Receivable close-out books the label (`close_out_ar_deposit`, v2.4363)
- **Who**: the AR roles of `set_mercury_transaction_ar_closed` — office staff (`is_office_staff()`), and no longer `primary` since v2.7931 (punch list #400: the bank payments desk, returned checks and disputes, the pay speed lines and the GC review week take no job and no screen of a primary's opens them, so the role came out of each list, `20261119104000_primary_money_desks.sql`, the SQL bed `primary-money-desks`);
  `ar_deposit_booking` (the read) the same.
  Both SECURITY DEFINER.
  The tables behind them (`mercury_transaction_ar_closed`, `mercury_transaction_ar_returned`, `mercury_transaction_ar_close_labels`) answer office staff alone at the table too since v2.8109, which took `primary` out of their nine policies (`20261120090000_primary_money_desk_verbs.sql`).
- **What it widens**: for the one deposit being closed out, it writes the Banking label and may **approve that deposit's own waiting rule match** — an assistant cannot Approve on Banking → Accounting (`bulk_approve_accounting_label_suggestions` is dev · master · controller).
  Labels otherwise stay office-staff writes;
  Reopen takes off only a label the close-out chose (`mercury_transaction_ar_close_labels`).
- **Book it as Income** (`ar_book_applied_deposit_income`, v2.4369): the same AR roles may write Income over any label on a deposit that paid a bill;
  the replaced label is kept in `mercury_transaction_ar_income_labels.previous_label_id` and goes back when the last payment leaves.

---

## User Roles

**Edit Job → Collections** (v2.9970) uses the Pipeline office gate for dev, master technician, assistant and controller.
The database checks the active writer, job scope and financial access on preview and confirmation.
Read-only, archived, sample, walk tester and twin identities cannot commit.
A dispute respects reviewed claim selections, existing case links and firm release limits.
The action grants no portal or mailbox access.

### dev (Developer/Administrator)

**Purpose**: System administration and full control

**Access**: Everything

**Special Permissions**:
- Create, edit, and delete users
- **Archive / restore accounts** (the person desk since v2.4348;
  the Active Accounts window's dialogs retired): **Archive…** opens End employment for pay roles, which asks what happens to the account's customers;
  **Restore** on the desk or under People → Users → Archived → Logins, and **Bring back…** in Restore's place when the roster row has an end date (v2.6523);
  since v2.6587 **Leave a note…** on an archived desk's Status row (the same three roles) writes the Away note through `away-note`, and `archive-user` skips the ban for a login with a note on, so that teammate signs in to the one screen the seal leaves them (→ *Archived (the seal)*);
  since v2.6723 People → Users lists them under **Away** above Archived, where the same three roles read the notes and **Edit the note…** and **Bring back…** sit in the row's ⋯ menu, Bring back… coming out onto the row on the day back (v2.6863);
  archiving an already-archived account reports "already archived (date)" (409).
  Devs can also archive **any** roster person on People → Users, not just ones they created (v2.652)
- **Merge users** (v2.652;
  the person desk's **Merge a duplicate…** since v2.4346, the person whose desk it is survives): absorb one account into another — same role required;
  absorbed must be archived or never signed in;
  live account survives;
  dry-run preview;
  `merge_user_accounts` RPC + `merge-users` Edge (absorbed login banned).
  Dev-only end to end
- **Jobs → Crew P&L** (tab key `teams-summary`, v2.656): per-person labor-vs-billing profit rollup — the owner's and a dev's since v2.6757 (punch list #188 row 1;
  dev-only before);
  assistants, the controller and superintendents are redirected with *Crew P&L is for the owner*
- Impersonate other users ("imitate" function;
  cannot impersonate devs)
- Manage system templates
- Set user passwords
- Access all edge functions
- Delete any resource
- Export all data
- Claim dev role via Settings (enter promotion code from DEV_PROMOTION_CODE secret)
- Manage Pay Approved Masters (**Settings → People & accounts**);
  only dev can change Show in Hours per person
- Manage **Task Dispatch** group in **Settings → People & teams**: choose which **assistants** receive dispatch pushes and see the Dispatch inbox on Dashboard — the owner's too since v2.6755 (punch list #188 row 10), with the **Estimator Inbox** group (`is_master_or_dev()` on both member tables, `20261109001000_dev_gates_people_tab.sql`)
- ~~Manage **Team leads**~~ — retired v2.3616: who supervises whom is read off the schedule and the clock (`needs_supervision`;
  My Team's roster = the crew the viewer supervised this week).
  The list (`team_leader_assignments`) and every RLS / RPC branch that read it were dropped in v2.5088 (migration `20261010022000`).
- **Dashboard → Rejected sessions (all users)**: org-wide rejected clock sessions for review (same delete as People → Hours)
- **Dashboard → Clock strip — Email schedule** (`ScheduleDayEmailModal`): **dev** may queue a dispatch-schedule email for **any non-archived user** (`schedule_day_email_requests`;
  RLS **`schedule_day_email_requests_insert_dev_any_recipient`**), and so may the rest of the office since v2.6758 (**`schedule_day_email_requests_insert_office_any_recipient`**);
  other staff may queue **only for self**.
  The window's preview reads under the same rule (**Job schedule blocks** below, *The schedule emails' reads*).
  See **`RECENT_FEATURES.md`** (e.g. v2.523).
- **People page tab groups** (v2.2811): six top-level tabs — People, Pay, Paperwork, Fleet & Housing, Review (the owner or a dev since v2.6757, punch list #188 row 2;
  the header's Review icon the same;
  a dev's before), Feedback (dev) — each with a second row of the old tabs as views.
  **No permission changed**: a group appears when any of its views would have appeared as a tab (`visibleTabGroups` in `src/lib/people/peopleTabGroups.ts`), and every view keeps its render gate and `?tab=` key.
  Counts: dev 6 groups / 18 views;
  controller 4 / 13;
  pay-approved master 4 / 12;
  assistant 4 / 8;
  plain master 2 / 5.
- **People → Person** (`?tab=person`, v2.2710): the Person Desk as a page for the same office set;
  no URL gate (the Scoreboard async-role pattern), render-site gated by `canOpenPersonDesk`.
- **People → Review → Scoreboard** (v2.6666, punch list #234 PR 4): the superintendents against their baselines for a month, for a **dev, anyone with payroll access or, since v2.6757, the owner** (`canSeeScoreboardTab`;
  dev-only sample until v2.6666, v2.1312).
  Its read `superintendent_scores` lets labor dollars, and since v2.6779 the roster's loaded rate the labor kept is priced at, out only with `has_payroll_access()`;
  the share it pays is the owner's card on Settings → People (`superintendent_bonus_v1`, master + dev write).
- **People → Review → Scores** (v2.7325, punch list #360 PR 1): the field score and the estimator score against the hurdle, behind the same gate (`canSeeScoreboardTab`);
  since v2.7365 (PR 4) the read is made by the edge function `team-scores` as the service role, which checks the same gate itself (`mayReadTeamScores`: a dev, the owner, `has_payroll_access()`) and answers with hours and dollars by job and no wage, and the browser makes the read under the reader's own policies only while that function is not deployed (since v2.7370 a request the browser could not make reads as not deployed too);
  the hurdle's target (`scorecard_hurdle_v1`) is set in Pricing rules → **The score's target** (v2.7361, PR 3, opened from a bid's Pricing tab since v2.8781) by the owner or a dev (`canSetHurdleTarget`;
  `master_or_dev_insert_scorecard_hurdle` and `master_or_dev_update_scorecard_hurdle` on `app_settings`), read by everyone with the Bid Board, and since v2.7369 (PR 5) the function's `mine` view answers any real account with the estimating score of the bids that name them as estimator or account manager, the hurdle as one figure: the Bid Board's **Your score** row for an estimator, an assistant or a controller, and the closeout chip on a won bid's row (the gate's people read everyone's through the `bids` view).
- **Person Desk gate widenings** (v2.2713): archive / restore (`archive-user`, `restore-user`) and training mode (`users.read_only`, guarded by `users_guard_privileged_columns`) admit **dev, controller, or a pay-approved master** — never on your own row for non-devs.
  Role changes stay dev-only.
  `person_file_summary_counts(person_id)` gives office roles an HR-file existence line (count + last write, no content).
- **Employment stints** (v2.6481, `20261103203000`): `employment_stints` keeps every stretch a roster person worked.
  It has one SELECT policy: a stint is readable by whoever can read its `people` row (`EXISTS` over `people`, so the roster's RLS decides).
  `authenticated` holds no INSERT, UPDATE or DELETE.
  The only writer is the `SECURITY DEFINER` trigger `people_stints_follow_dates` on `people.start_date` / `end_date`, so every path that writes those dates keeps the stints.
  The three fence calls are applied.
  `restore-user`'s `restore_roadmap: false` (same gate as Restore) discards the person's parked open roadmap rows before the restore.
- **Person Desk** (v2.2701): the per-person drawer opened from a name on People → Users / Subs (or `?person=`) for **dev / master_technician / assistant / controller** (`canOpenPersonDesk`).
  It **adds no permissions** — every row reuses its surface's gate (`src/lib/people/personDeskGates.ts`): account rows (role, sign-in email, training mode, archive/restore) dev-only;
  team-lead links office roles, Full/Strip dev;
  hours rows `canAccessHours || canAccessPay`;
  portal/compliance the sub-portal RPC gates.
  Locked rows stay visible with a `dev only` tag.
  A viewer in training mode sees a banner and no live buttons.
  The header's *No pay setup* gap is judged only for a viewer with pay access (`canAccessPay`, v2.9513, finding 1029): anyone else reads no pay rows, so the header draws no pay gap and no **Set up pay** for them.
- **People → HR** (`?tab=hr`, dev-only, v2.2221;
  the person file since v2.6392): per-person HR files — curated Summary/Narrative (`person_files`, devs manage;
  since v2.6608 written through the dev-only definer `dev_person_doc_write`, the People → HR editor's Save since v2.6610) + named documents (`documents` + `document_revisions`, v2.6613 as `person_documents` / `person_document_revisions`, the old names kept as views since v2.6716 made it the one documents table for people and matters: on a person's rows dev SELECT/INSERT/UPDATE, **no DELETE** — `archived_at` retires a row;
  the view `person_document_index` runs `security_invoker`, so the table's policies decide what a reader sees) + append-only raw log (`person_file_entries`, dev SELECT/INSERT only, **no UPDATE/DELETE policies**) + the links that say which entry or record corrects or completes which (`person_file_amendments`, v2.6969: dev SELECT/INSERT, UPDATE held by its guard to the withdrawal stamps, no DELETE;
  since v2.8727 `anon` holds no privilege on it, and since v2.8739 the signed-in role SELECT alone: the HR tab and the dev seat write through the dev-gated definer `dev_hr_entry_write`, and a statement sent straight at the table is refused before its guard can answer where an id stands;
  the dev seat's fence on a link that touches a counsel-only record stands open since v2.6986) + plans kept for a yes (`dev_seat_kept_plans`, v2.7122: dev SELECT only, no INSERT, UPDATE or DELETE grant;
  the dev-gated definers `dev_kept_plan_keep` and `dev_kept_plan_decide` are the only writers;
  a plan with a file's bytes or counsel-only material is refused;
  `hr_agent` holds no grant and nothing files it to Drive) + a person's standing over time (`person_engagements`, v2.7111: dev SELECT only, no INSERT, UPDATE or DELETE grant;
  the dev-gated definer `dev_engagement_write` is the only writer;
  `hr_agent` holds no grant) + a case's open items and log (`person_case_items`, dev SELECT alone since v2.8727, when the signed-in role's INSERT and UPDATE were revoked: the dev-gated definer `dev_case_write` is the only writer, and a statement sent straight at the table is refused before its guard can answer whether a number stands;
  `person_case_log`, dev SELECT/INSERT only;
  `person_file_counters`, dev SELECT, written by nobody but the numbering functions;
  v2.7106) + evidence records (`person_file_evidence`, dev SELECT/INSERT only, no UPDATE/DELETE;
  the Drive stamps are the service role's through `hr-evidence-drive`, which checks `is_dev()` itself;
  a `counsel_only` record and its files, v2.6554, are kept from `hr_agent` by restrictive policies, and were kept from the dev seat's `X-Dev-Seat` calls until v2.6986, when those policies began to ask `counsel_only_held_from_seat()`, which answers false — the dev-mcp paragraph above).
  All policies gate on `is_dev()`;
  no other role can read a row.
  The Timeline's other sources (contracts, licenses, write-ups, attendance) are read under their own policies, so the file shows a dev what each tab would.
  Convention + schema: `docs/HR_FILES.md`
- **People → Feedback** (`?tab=feedback`, dev-only;
  v2.2824, refreshed v2.2835): team feedback admin (**`TeamFeedbackDevSettingsBlock`**) — a status strip (On/Off switch persists to **`team_feedback_settings.enabled`**, due/rated/words counts, **Try the deck**, gear), **one people table** (Deck state chip · crew bars over office · gap chip · words count;
  filters Clocks out / Due now / Has words / Everyone) with a **person drawer** (lanes, crew notes, their words, dev-only **Who rated**, **Reset cycle**), the **Open words** feed (writer name dev-only, device-local Unread), and a gear drawer for settings + retired questions.
  Settings → People & accounts holds only a pointer here.
  Same surface as **Settings → People & accounts → Team feedback**.
  **Crew ratings are anonymous to everyone but dev**: `team_member_reviews` rows with `source='crew'` are SELECT-able only by dev and their writer;
  the office reaches them only through `crew_review_aggregates()` (averages + rater count, months with 2+ raters).
  Any signed-in account may write crew rows about someone else (the clock-out deck).
- Delete reports (Jobs Reports tab);
  masters, assistants, primaries cannot delete reports
- Jobs **Reports tab** — **Recurring Email Reports**: configure org digest schedules and recipients (optional per-recipient **include costs**, which emails wage-derived dollar amounts for clocked people to that recipient).
  **`user_can_manage_recurring_job_report_scope`** and Edge **`recurring-job-report-*`**;
  see **`RECENT_FEATURES.md`** v2.425, **`EDGE_FUNCTIONS.md`**, **`PROJECT_DOCUMENTATION.md`** (Jobs Reports tab)

**Use Cases**:
- System maintenance and troubleshooting
- User account management
- Template creation and management
- Data exports and backups

---

### master_technician (Leader)

**Purpose**: Project and business management

**Access**:
- Dashboard, Customers, Projects, People, Jobs, Calendar, Bids, Materials, **Roadmap** (v2.2916), Settings (limited)

**Permissions**:

**Customers**:
- Create (automatically becomes owner)
- View own customers and shared customers
- Edit own customers (including changing master owner)
- Delete own customers

**Projects**:
- Create (owner matches customer owner)
- View own projects and shared projects
- Edit own projects (cannot change owner - tied to customer)
- Delete own projects

**Workflows**:
- Full access to own workflows
- Create, edit, delete stages
- Assign people to stages
- See private notes
- Manage line items and projections
- See financial totals

**People**:
- Create people in roster (including **Primary** and **Superintendent** `people` rows for pay/hours parity;
  primary / superintendent scoping still comes from `master_primaries` / `project_superintendents`)
- Adopt assistants (grants them access to customers/projects)
- Share with other masters (grants assistant-level access)
- View people they created and people shared with them (via master_shares)
- Jobs page — Stages tab: Billed Awaiting Payment section with Total by Name modal;
  **Combine / Separate** (toolbar **right**, after **Total by Name**) — **[`JobsCombineSeparateModal`](../src/components/jobs/JobsCombineSeparateModal.tsx)** (**`RECENT_FEATURES.md`** **v2.516**);
  RPCs enforce staff + job access
- Jobs page — Stages tab: **expected-payment chips + Payment forecast** (v2.1924–v2.1925) readable by dev / master / assistant-like / primary (the Bill tab of a primary's own job draws its expected-pay dates from them, which is why v2.7931 left these reads and `can_read_payment_promises()` open to the role;
  `get_billed_customer_pay_speeds`, which the controller reads too since v2.5029 and the Customers list once per load for its *pays in* caption since v2.5767, hidden with the rest of the money by `moneyHiddenByRls`, and the Development page's Money look reads it cut to the site's own payers since v2.6739, through `get_customer_pay_speeds(p_customer_ids)`, a SECURITY INVOKER wrapper whose gate is the parent's;
  `list_job_promised_pay_dates`);
  since v2.8859 (punch list #400, `20261129052438_primary_own_payers.sql`) a primary reads these two, the promises with their records, the pay calendar, a bill's accepted day and a bill's own due day for the payers of their own jobs alone, the customer and the GC of every job `is_job_people` says yes to (`primary_own_payer_ids()`, `primary_payer_job_ids()`, `primary_reads_payer`, `primary_reads_invoice_payer`), and `can_read_payment_promises()` no longer names the role;
  **mark promised date** (v2.1926, `set_job_promised_pay_date`) and **Fix bill lines** (v2.1933, `create_billed_shell_invoice`) writable by dev / master / assistant-like only — primary reads but cannot write.
  The same two role sets are named as SQL gates in v2.3280 (`can_write_payment_promises()` / `can_read_payment_promises()`;
  both name the controller too since v2.5029, GC mode's O5e) for the **payment promise record** (`job_payment_promises`: `add_job_payment_promise` / `void_job_payment_promise` write, `list_job_payment_promises` / `list_payment_promise_records` read).
  The **pay calendar** (v2.7024, punch list #323, `payer_pay_calendars`) rests on the same two gates: read by RLS through `can_read_payment_promises()`, written only by `set_payer_pay_calendar` behind `can_write_payment_promises()`;
  the day a payer accepted a bill (v2.7036, `invoice_payer_acceptances`, `set_invoice_payer_accepted_on`) and one bill's own due day (v2.7341, `invoice_due_days`, `set_invoice_due_day`) are gated the same way;
  terms as a number of days after the bill (v2.7343, `payer_pay_calendars.days_after`) are a column of the same table, saved by the same `set_payer_pay_calendar`, so no gate moved.
  Neither gate names the estimator, and neither was widened for one: both also guard the promises, the paid claim and the accepted day, and `set_payer_pay_calendar` is `SECURITY DEFINER`, so a digital twin, an estimator by role, is kept out by the role gate alone.
  Since v2.7201 an estimator instead writes the winning GC's pay terms on the job draft a won bid sends to Dispatch, or sends them on their own once the job is open (`pending_action = 'pay_terms_from_bid'`), under `dispatch_requests`' own policies (insert in their own name;
  the office reads a request that carries a bid);
  the roles above check them and save, in New Job, on the job's Pay calendar row or from the Dispatch row.
  The client hides the estimator's line from a twin;
  the twin fence would let one file such a row for a bid it made, and a row is never a calendar without an office press.
  Since v2.5646 (punch list #129, `20261019060000_job_people.sql`) the three writers (`add_job_payment_promise`, `void_job_payment_promise`, `set_job_promised_pay_date`) and the per-job read `list_job_payment_promises_for(job)` — and since v2.5648 `add_job_payment_claim`, the paid claim (`20261019080000_paid_claim.sql`), and since v2.5649 the thread's read `list_customer_money_strip(customer)` (`20261019090000_customer_money_strip.sql`, the customer's jobs the caller is a person of, with their money and words), and since v2.5650 `list_paid_claims()` (`20261019100000_paid_claims_read.sql`: every live paid claim for the promise readers, their jobs' for the job's people, with what landed on the job since the day named), and since v2.5651 `list_my_money_strip()` (`20261019110000_my_money_strip.sql`: the signed-in person's own jobs, the bids they estimated or account-manage and the jobs they account-manage, with their money) — also open to **the job's people**, `is_job_people(job)`: the office, or an estimator or primary who is the job's account manager (`jobs_ledger.account_manager_user_id`), the estimator or account manager of the bid the job came from (`bids.estimator_id` / `bids.account_manager_id` through `jobs_ledger.bid_id`) or, since v2.6694 (`20261108100000_job_people_estimate_author.sql`, the owner's call of 2026-11-08), the author of the signed estimate the job came from (`estimates.created_by` on a `customer_accepted` estimate whose `job_ledger_id` is the job and that is not a change order — the mark `auto_create_job_from_signed_estimate` leaves;
  wherever the office sees the job's people that author wears a red **E** chip, `EstimateAuthorChip.tsx`, whose press opens the estimate);
  a helper on the team, a primary on another job and a stranger stay refused, and the company-wide `list_job_payment_promises` keeps its role gate (NULL to an estimator).
  Nothing on `jobs_ledger`'s policies changes for it.
  The portal's self-promise (v2.3283) writes through `add_customer_payment_promise`, which is **service-role only** — no authenticated role can call it;
  the portal capability token is the customer.
  **Who pays** (v2.3345: `jobs_ledger.bill_to_party`, `jobs_ledger_invoices.bill_to_party`, `customers.billing_email`) rides each table's existing policies — the office roles that can edit a job or a draft invoice set the rule, and the three billing edge functions read it with their existing user/service clients.
  **Bills also go to** (v2.3358: `customer_contact_persons.gets_bill_copies`, `jobs_ledger.bill_copy_other_party`, `jobs_ledger_invoices.copy_emails`) rides the same three tables' policies — whoever can edit a contact, a job or a draft invoice sets who is copied.
  **Payment terms** (v2.3285, `customers.payment_terms` / `_note` / `_set_by` / `_set_at`) ride the customers table's own policies;
  the UI offers the control (Edit customer, Customer review `set terms…`, the New Bid / New Job bar's *Terms* button) to dev / master / assistant-like only, and every role that can open New Bid or New Job sees the bar
- **Customer portal links** (v2.1982–v2.1991): mint/rotate/revoke via `mint_customer_portal_link` / `revoke_customer_portal_link` — dev / master / assistant-like (the 🌐 globe next to customer names on Customers, Pipeline, Job Detail, Edit Job;
  hidden for other roles;
  since v2.2907 its tint is its state — faint = never minted, blue = live, red = turned off — from the one kernel `src/lib/portal/portalGlobeTint.ts` the sub globe shares).
  The portal page itself is public-by-token (`/portal?t=…`), scoped to that customer's bills only.
- **Sub portal links** (`20260902210000_sub_portal_links.sql`): `mint_sub_portal_link` makes or rotates a sub's link for dev / master / assistant-like alone, the roles `SubPortalGlobeButton` draws for.
  Since v2.9697 the person desk's **Portal** row reads **No link yet**, **On** or **Off** from the globe's own state (`deskPortalRow.ts`), and offers **Create their link** to those same roles, with the words alone for anyone else.
- Jobs page — Labor tab: Add labor jobs per person (fixture rows, job #, date, labor rate)
- Jobs page — Sub Sheet Ledger tab: View all labor jobs;
  Edit and Delete (own jobs);
  shared jobs show "Created by [name]"
- Jobs page — **Reports tab** — **Recurring Email Reports**: same as dev (schedules, recipients, optional **include costs** in digest emails)
- **Hours** tab (dev, Pay Approved Masters, and all assistants — assistants see hours/rosters but **no wage data**;
  pay-config flags arrive via `list_people_pay_flags()`, wage columns are RLS-blocked for them since v2.660): Shared **week / date range** (assistants are clamped to a rolling window — default **3 weeks**, current + two back, `app_settings.assistant_hours_window_weeks_v1`, dev-set at Settings → People & accounts, 0 = unlimited;
  devs/controllers/pay-approved masters never limited — v2.1592;
  since v2.4271 the same floor fences what an assistant *types*: `assistant_hours_window_floor()` and the `clock_sessions_window_fence` trigger refuse a session inserted, or moved, onto an earlier day, and the Add / Edit clock session pickers stop at it);
  **section jump** row;
  **Dashboard**-style clock strip (its Previous-day navigation clamps to the same assistant window — v2.1593);
  pending / approved / rejected sessions;
  timesheet grid;
  **Review Hours & pay config** (modal + **Hours reviewed** ledger + pay settings for dev and Pay Approved Masters);
  **Due by Team**;
  **Teams**.
  Legacy **`?tab=pay`** opens **Hours**.
  (The **Cost matrix** grid, trade tags, and the **Share Cost Matrix and Teams** view-grant retired in v2.673–v2.674 — “see costs without pay admin” is the controller role now.)
- Payroll tab (a dev, the controller and Pay Approved Masters only — assistants have no pay-stub access at the UI **or** DB level since v2.660;
  the Dashboard AP card shows them org-level totals via `get_dashboard_payroll_totals()`): three views — **Pay run**, the table of generated pay reports with a search by person name, then **Balances** and **Payments**, whose switch only the controller and a dev see (v2.6757, `canSeePayrollViews`);
  **Paid to date** / **Balance** from **`pay_stub_payments`**;
  **Record payment** (partial installments);
  **Generate Pay Reports** bulk modal (includes **Partial** / fully paid counts) and single-person generator;
  **Print** from ledger row;
  **View** (HTML preview) from a ledger row and from Draft Payroll;
  delete a pay report, the controller's and a dev's (v2.6765, `isControllerOrDev`);
  **Balances** (the dev-only Ledger until v2.3317) is the per-person running-balance journal incl. `person_offsets`;
  **Draft Payroll** — **Cash Due**, clickable **Hours** breakdown (**v2.514**, **`RECENT_FEATURES.md`**), grey row **View**, and the same delete, for the controller and a dev
- **People → Users → Team leads modal**: retired v2.3616 (see *Supervision*)
- **People → Overhead** (`?tab=overhead`): daily **approved, closed** clock labor $ on the configured **office** job (**`app_settings`**) + **bid** time;
  the owner or a dev sets the office **`jobs_ledger`** id (v2.6757, punch list #188 row 56, `20261109002500_dev_gates_people_page.sql`;
  a dev alone before).
  Masters must be in **`pay_approved_masters`** (same gate as Hours / Payroll — the underlying `clock_sessions` RLS and `people_pay_config` wages require it, so a non-approved master would only see a silently-zero tab)

**Bids**:
- [Estimating workflow and Bid Costs](./BIDS_SYSTEM.md#role-access), including dollar amounts
- Create, edit, delete bids
- Manage takeoff/labor/price book versions

**Materials**:
- Full CRUD on parts, prices, supply houses
- **Supply Houses**, **Held for suppliers** (v2.2652: per-job customer-paid vs supply-house-owed rollup;
  labelled *Job Accounts* until v2.3641, tab key still `job-accounts`), and **PO Generator** tabs: supply house invoices (AP);
  PO Generator ledger (**`material_po_generator_entries`**, dev/master/assistant-like — the mint `insert_material_po_generator_entry` and, since v2.3718, `set_material_po_generator_stated_need`, which changes a row's `notes` and nothing else, share one gate: dev, master and assistant-like (the controller since v2.3900) with access to the row's job)
- Create and manage templates
- Create and manage purchase orders
- View price history

**Settings**:
- **People & accounts** (in-page jump `settings-people`): roster, invites, role changes.
  (Adopt / share controls are gone — one company, v2.2967;
  the grant tables are filled automatically by `sync_company_access_grants()` until Phase 4 retires them.)
- Change own password
- No user management
- Pin Billed Awaiting Payment, Supply Houses AP, Sub Labor Due, Internal Team labor to masters/devs dashboards (**Dashboard & alerts** → Dashboard Page Pins) — the owner's since v2.6753 (punch list #188 row 18;
  a dev's alone before), with the pin bar's **Pin for someone** (row 32)

**Edge Functions**:
- Can call `login-as-user` (impersonate assistants/subs;
  cannot impersonate devs)

---

### assistant (Assistant)

**Purpose**: Support masters with customer and project work

**Access**:
- Dashboard, Customers, Projects, People, Jobs, Calendar, Bids, Materials, Prospects, **Roadmap** (v2.2916)
- **Settings** (via gear menu): Change password, push notifications, Dashboard buttons, **Dashboard Page Pins** (Page pins card only—manage own pins, Clear all, Remove per pin).
  Does NOT see dev-only sections (Pin Billed, Internal Team labor, Supply Houses AP, Sub Labor Due, user management, email templates, etc.).
  The PAGE_ACCESS table in Settings is a reference display;
  assistants can navigate to Settings.
- **Blocked**: Templates

**Permissions**:

**Adoption Requirement**:
- Must be adopted by a master to access their data
- Can be adopted by multiple masters (many-to-many)
- Only sees customers/projects from masters who adopted them

**Customers**:
- View customers from adopted masters
- Create customers (must select adopting master as owner)
- Edit customers from adopted masters
- Cannot delete customers

**Projects**:
- View projects from adopted masters
- Create projects (owner matches customer owner)
- Edit projects from adopted masters
- Cannot delete projects

**Workflows**:
- **Can see ALL stages** in accessible workflows (not just assigned)
- Use action buttons (Set Start, Complete, Re-open) only on assigned stages
- Cannot edit/delete/assign stages
- Cannot see private notes
- **Can view and edit line items** (but cannot see financial totals)
- Cannot see projections
- Cannot see Ledger Total or Total Left on Job

**People**:
- View people they created and people shared with their master (via master_shares)
- Jobs page — Stages tab: Billed Awaiting Payment, Total by Name modal;
  **Combine / Separate** (toolbar **right**) — same **dev** / **master_technician** / **assistant** / **controller** gate as **Job Book** (**v2.516**)
  **Addresses that look alike** (tools menu, under **Combine / Separate**) — the same office gate, with its answers in `address_place_answers` written by the office (`is_office_staff`) and read by the estimator beside them (**v2.8529**)
  The job form's question about a typed address at the same spot as one on file (**v2.8640**) is asked of those four roles alone (`mayAnswerPlace`), and its answer is a row of the same table under the same policy.
  **Fix the spelling…** in that window writes `jobs_ledger.job_address` and `bids.address` under those tables' own policies, and a row the reader may not change stays in the window with its reason (**v2.8542**).
- Jobs page — Labor tab: Add labor jobs per person
- Jobs page — Sub Sheet Ledger tab: View labor jobs (own and shared);
  Edit/Delete own jobs;
  shared jobs show "Created by [name]"
- **Hours** tab (**all** assistants since **v2.661** — pay-master adoption confers nothing): timesheet, sessions, grid, **Hours reviewed** / day-correct markers;
  rosters and salaried-hours flags come from the wage-free **`list_people_pay_flags()`** RPC.
  **Never any wage data**: `people_pay_config` wage columns, pay stubs, and `person_offsets` are RLS-blocked for assistants (**v2.660**), (the cost-matrix view-share mechanism retired entirely in v2.674)
- **No Payroll tab** (**v2.660**): assistants have no pay-stub access at the UI or DB level.
  The Dashboard AP card shows them **org-level totals only** via **`get_dashboard_payroll_totals()`** (one aggregate row, never per-person)
- **People → Users → Team leads modal**: retired v2.3616 (see *Supervision*)

**Bids**:
- [Estimating workflow and Bid Costs](./BIDS_SYSTEM.md#role-access) in hours for assistants
- Can create customers via "+ Add new customer" in Bids (must select master)
- Manage bids, counts, takeoffs, cost estimates, pricing

**Materials**:
- Full access (same as master/dev)
- Manage price book, templates, purchase orders;
  **Supply Houses**, **Held for suppliers**, and **PO Generator** tabs
- Confirm prices on POs

**Special Features**:
- Can be shared with by masters (receives access to shared masters' data)
- Shared access is assistant-level (view-only, no private notes/financials)

**Jobs**:
- Team tab (was Team Labor, v2.2974): Hidden from assistants and superintendents.
  Actions (v2.2978: link / pick job / split day / add session / not coming in / move to plan;
  v2.2981: Looks right) render for dev, master and controller (a controller passes the `clock_sessions` select/update policies through `has_payroll_access()` — the 2026-07-14 capability sweep rewrote them;
  verified v2.3057, the v2.2962 "adopted assistant" caveat was read from stale migration text);
  each writes to `clock_sessions`, `job_schedule_blocks`, time off, or `team_board_acks` (read any signed-in user;
  write `is_master_or_dev() OR is_controller()`), never to the crew split
- **Crew Jobs / Bids block — retired** (v2.2986;
  it left the Jobs tab in v2.2974 and Quickfill in v2.2986).
  Its job: putting a job on a person's hours, is the Team board's actions, People → Hours' assign window and the day audit (all session-first).
  Person/days with approved job/bid-anchored clock sessions are locked everywhere with a "⏱ from clock" badge (the sync RPCs recompute those days on approval, so manual edits would be overwritten).
- **Reports tab** — **Recurring Email Reports**: schedules and recipients with optional **include costs** (same product as dev/master;
  **`user_can_manage_recurring_job_report_scope`**)

**Prospects**:
- **Research** (v2.6782, punch list #292, `20261109070000_permit_research.sql`): the permit ledger (the Permits tab, `/prospects?tab=permits`;
  `?tab=research` until v2.6787) reads to `user_can_research_permits()` — `is_office_staff()` or any estimator, flagged or not — on `permits`, `permit_verdicts`, `permit_pulls` and `permit_lookups` (the kept owner and company lookups, `20261109130000_permit_lookups.sql`: a researcher reads them and only `permit-lookup` writes them, as the service role) (since v2.6894 every Permits policy names it inside a scalar subquery, `20261111013000_permit_policies_once.sql`, so it runs once per statement and not once per row;
  who it lets in is unchanged);
  a researcher inserts their own verdict (`decided_by = auth.uid()`) and may insert `source = 'file'` permit rows;
  the feeds write as the service role through `permit-pull` (cron secret, or a researcher's JWT for Pull now).
  `layoutRouteAccess` opens `/prospects` to every estimator and the page keeps the calling deck behind `estimator_prospects_access`;
  Pursue (Approach them until v2.6830) writes a `prospects` row under the prospects-staff policies — since v2.6907 of kind `customer` for a general contractor, the permit in its notes or, on a reused lead, a `prospect_comments` row, else of kind `gc_lead` with a `prospect_jobs` row — so an estimator without the flag cannot make the lead (the sheet shows the refusal's reason).
  Since v2.6835 (punch list #302, `20261110090000_permit_skim.sql`) the same researchers read `builders` and `builder_marks`, insert and update a builder row in their own name (`updated_by = auth.uid()`) and insert their own mark (`marked_by = auth.uid()`);
  `permit_set_builder_keys` runs as the service role alone.
  Since v2.6866 (punch list #307) the same people see two blocks in a bid's Edit window, drawn only for `canResearchPermits` roles and read through `bid_site_permits` under the same row security: **This site** under the address and **What we can see about** the GC under its card.
  Since v2.6872 the same people may answer who a permit's name is, under a bid's site permit and since v2.6963 on a builder's sheet on Builders, where a take-back is one more insert: `builder_customer_answers` reads and inserts to `user_can_research_permits()`, an insert only as oneself, with no update or delete.
  The same `canResearchPermits` roles alone see the Bid Board's permit chips on its rows (v2.6870, `permitChips` from `Bids.tsx`) and the customer page's **Permits** tab, with the **Names on permits** line on Profile that opens it (v2.8302, where the names were a card on Profile from v2.6886).
  Any other role's strip has no such tab, and `?tab=permits` reads as Profile for it (`parseCustomerTab`).
  Since v2.7941 the same roles read the news on **Followup → Permit news** (`?tab=permit-news`), where the red count and the first list are the reader's own bids (`isMyBid`) and **Everyone's** lists the rest.
  A superintendent is turned away from that lens with the other office lenses, and a primary by its own allowlist.
  Since v2.9934 the same readers can see `bid_plumbing_labels` for human plumbing bids they can read.
  The assigned estimator, account manager or a dev can save labels.
  Any permit reviewer can label an unassigned bid.
  Only a dev can import evidence with `seed_bid_plumbing_labels`.
  Existing labels survive a repeat import.
  Estimating Insights uses this same read and edit scope for bid_project_references (v2.9956).
  No client role may delete a reference.
  Since v2.7940 the same people may say whether a permit on a bid's address is that bid's job: `bid_permit_answers` reads and inserts to `user_can_research_permits()`, an insert only as oneself, with no update or delete, and a take-back is one more insert.
  Since v2.7982 the same people may answer a builder Market's call list offers: `builder_call_answers` reads and inserts to `user_can_research_permits()`, an insert only as oneself, with no update or delete, and **Put back** is one more insert (the list itself, v2.7993).
  Since v2.9498 the same people may say that two names on permits are one company: `builder_name_answers` reads and inserts to `user_can_research_permits()`, an insert only as oneself, with no update or delete, and a take-back is one more insert.
  Since v2.9501 the press is on a company's page under Prospects → Permits → Builders: **Fold in another name**, then **Same company** or **Not them**, and **Take back** on a name folded in.
  Since v2.8118 what was looked up about a builder is kept in `builder_lookups`, read by `user_can_research_permits()` and inserted only by a dev account under its own name (`is_dev()`), with no update or delete.
  Since v2.8118 a press on a looked-up fact (**Checked**, **Wrong**, **Not right**, **Put back**) is one insert into `builder_lookup_checks` by anyone who reads permits, as oneself, with no update or delete (the Ask for block, v2.8121).
  Since v2.9223 (punch list #464, `20261202202715_permit_sheet_changes.sql`) the same people read `permit_sheet_changes`, the changes kept on the sheet of what we want, and insert one in their own name (`changed_by = auth.uid()`) dated as it is kept, with no update or delete, and an undo is one more insert.
  Since v2.9442 (punch list #464 step 4, `20261207064514_permit_research_notes.sql`) the same people read `permit_research_notes` and `permit_research_runs`, the research note a robot writes for a permit and the log of each run, and only the `permit-research` function writes either, as the service role.
  Since v2.9607 the same function also writes `permit_lookups` rows of kind `parcel`, as the service role and with `looked_up_by` null, for the lots it asks the county for each morning.
  Who may read `permit_lookups` does not change.
  The State roll tab (`/prospects?tab=roll`, v2.8198, punch list #411) is not theirs: it opens to `users.team_prospects_access`, the Hiring switch itself, through `user_can_read_license_roll()` on `license_roll`, `license_roll_changes`, `license_roll_pulls`, `license_roll_counties`, `license_roll_left_off` and `license_roll_notes`.
  A shared Hiring column does not open the State roll.
  Its **Our own** view (v2.8233) is drawn only for a person who also passes People → Licenses' gate (`canAccessLicenses`), and it reads and writes `person_licenses` under that table's own policy, so it reaches no one the Licenses tab does not.
  Its **Everyone** view and the person's sheet (v2.8390) are drawn for every Hiring holder, and a row's **One of ours** tag only for one who also passes `canAccessLicenses`.
  The sheet's **On permits we hold** block (v2.8785) is drawn only for a Hiring holder who also passes `user_can_research_permits()`, asked before the read, since `permits` answers a reader it is closed to with zero rows and no error.
  Nobody signed in writes a roll row: `license-roll-pull` writes with the service key, and the tab's **Pull 4 files** press runs it under the caller's JWT after the same gate and the archived-caller guard.
  The gate opens three writes to a person.
  A county: a Hiring holder adds a `license_roll_counties` row as themself (`added_by`) or removes one (v2.8159), and no screen offers it yet.
  A note (v2.8380): a Hiring holder inserts a `license_roll_notes` row, stamped with their own id, name and time by its trigger whatever the client sent, and deletes only a note they wrote, with no update.
  Leave off (v2.8380): `license_roll_leave_off()` writes the `license_roll_left_off` row and deletes the person's roll rows by number and by name and ZIP, behind the same gate, and refuses a training account, a digital twin, an archived caller and a person who holds one of our own licenses.
  **Put back on the list** is a delete of the left-off row by a Hiring holder, under the restrictive fences.
  Which names are us on a plumbing permit (v2.6959) is not theirs to say: the list is the owner's with a dev, the *Company → Our names on plumbing permits* row of the Settings table below.
- **Three kinds of prospect** (v2.5559, `20261015040000_prospect_kinds.sql`): `prospects.kind` (customer · gc_lead · sub) and each kind's facts (`source`;
  `trades`, `max_miles`, `lang`;
  `company_role`, `customer_id`;
  the links `converted_customer_id` → `customers`, `converted_gc_company_id` → `gc_companies`) ride the table's existing policies, as do v2.5600's person columns (`is_person`, `contact_title`, `contact_phone`, `ok_to_text`, `maps_url`, `license`, `also_reach`;
  `ok_to_text` is enforced by `quo-send`, which reads the prospect as the service role and refuses with 403 a contact tied to a prospect and not to a customer, v2.5606;
  a ZZ company hidden from a non-dev is a view rule, not RLS, v2.5583) — `user_has_prospects_staff_access()` on every verb, so the Jobs to GC and Subs lanes open to exactly who the customer deck opens to.
  `prospect_jobs` (a GC lead's jobs) mirrors them: select, insert, update and delete behind `user_has_prospects_staff_access()`, anon revoked, authenticated granted, the service role everything, the three fence appliers run.
  Add to the bench ✓ writes `gc_companies` through `gc_add_company` (SECURITY INVOKER: the caller's own right to add a company, as on Trade partners) and Asked us ✓ through Add customer (the caller's `customers` INSERT policy, and since v2.5603 `customer_contact_persons`' for the person), so a Prospects-only account that may not add a company sees the bench's own refusal in the window.
  The Subs lane's strip and double warning (v2.5560) read the GC board (`gc_projects`, `gc_companies`, the asks) under those tables' own policies, fail-soft: a Prospects account the GC tables refuse sees the lane without the strip and without the warning.
  The Jobs to GC lane (v2.5561) reads `prospect_jobs` under its own policies (the prospects staff), the Project Board's counts and the customer list fail-soft the same way (since v2.5579 New Prospect reads every lane's prospects and the customers on every kind, fail-soft, for the one double line);
  **Send the owner back to Prospects** on a lost GC project's card shows to the prospects staff (`canAccessProspectPipeline(role, false)`: dev, master, assistant, controller) and writes `prospects` + `prospect_jobs` as the caller, so the table's own INSERT policy decides.
- **The Subs board's pins and priority** (v2.5809, `20261024010000_prospect_trade_ranks.sql`): `prospect_trade_ranks` (a card dragged by hand in one trade's column) rides `user_has_prospects_staff_access()` on every verb like `prospect_jobs`, anon revoked, authenticated granted, the service role everything, the three fence appliers run;
  `prospects.priority` (Call first · Normal · Later) is a column on `prospects` under its existing policies.
  The record itself (answers, hit or miss, new to us, often silent) is computed from `prospect_comments` on load and never stored.
  The ask on landing (v2.5810) writes `gc_invites` through `gc_invite_companies` as the caller, the Board lane's own door, so a Prospects-only account that may not ask sees that refusal in the toast and the landing stands.
- **Qualifications** (v2.5812, `20261024030000_trade_levels.sql`): `trade_levels` (a level from 0 to 3 a trade for a candidate on the hiring board or a sub on the roster, never both) rides `user_has_prospects_staff_access()` on every verb, the three fence appliers run.
  That gate is wider than the hiring board's `user_has_team_prospects_access()`, so a Prospects account without the Hiring switch can read a candidate's levels by id, though not the card that names them.
  The license and the home (`license`, `license_asked`, `location`, `location_lat`, `location_lng`) are columns on `team_prospects` and `people` under their existing policies.
- Activity tab (formerly "Team";
  under the top-level Customers tab): Visible to dev and the assistant-like roles (`isAssistantLike`);
  shows last 30 days of prospect activity (User | Cards Marked | Cards Updated)
- **Hiring** tab (top-level, v2.709/v2.712/v2.714;
  labelled "Team" until v2.1253, URL key still `?tab=team`): prospective-hires board (`team_prospects` + `team_prospect_roles`) — **per-user**: requires `users.team_prospects_access` (dev-set in the person desk's Extra access row, default off for everyone including devs) on top of prospects staff access;
  enforced by `user_has_team_prospects_access()` in RLS and guarded against self-granting by `users_guard_privileged_columns` (the guard was lost between 2026-09-03 and v2.3627, which restored it).
  **Holding the board is also the one way a non-dev makes a login** (v2.3627): *Try out* on a helper column's card calls `create-user`'s `trial_prospect_id` door — a `helpers` account built from the card the caller can see, nothing chosen by the caller — and sets `users.trial_prospect_id` (a trial helper;
  a dev or a board holder may change it, never the person's own);
  Hire / Pass end it through `end_team_prospect_trial()`, and archiving the login stays with `archive-user`'s own gate.
  **A trial helper's verdicts** (`team_prospect_trial_verdicts`, v2.3650) are the one Hiring table a non-holder writes: INSERT / UPDATE of one's **own** row only, and only while `can_give_trial_verdict()` holds — the card is on trial, the day is today or yesterday, and the caller could run a job the helper worked that day (the Supervision rule, `trial_helper_supervisors()`: a master, or a helper / sub with `needs_supervision` off, listed or clocked on the same job and day).
  SELECT: a board holder or a dev reads every verdict by name;
  a leader reads their own;
  no DELETE.
  The leader never sees the card itself — only what `trial_helpers_i_led_today()` returns (name, day, job).
  **The office reads the other way through `team_prospect_trial_tally()`** (v2.3715, SECURITY DEFINER, gated inside on `is_dev()` or `user_has_team_prospects_access()` — `[]` for everyone else): the helper's days from `clock_sessions` and `job_schedule_blocks`, who the rule would have asked each day, and every verdict by name — because a board holder cannot read the clock or call the rule.
  *Keep trying* writes `team_prospects.trial_deferred_at / _by` through the board's ordinary UPDATE policy.
  **The column share** (v2.3798, `team_prospect_role_shares`): a full holder shares one role column with an account that has prospects staff access but not the switch — one row per column and person, made or removed by the board (INSERT with `shared_by = auth.uid()`, DELETE, no UPDATE;
  readable by the board, a dev, or the person).
  `user_hiring_shared_role_ids()` (empty without prospects staff access, so a share to a helper or customer account grants nothing) joins the hiring policies beside the switch: a share reads its column and that column's cards while `status IN ('active','calling','trial')` (a dev reads every column's name, never its cards, for the desk's *Hiring columns shared with them* line), may INSERT a card on Screen in it and UPDATE a card that is on Screen or Interview before and after (edit, rank, *Talked today*, Advance, back to Screen), and is refused everything else by RLS — Hire, Passed, *Keep trying*, a move to another column, a delete, a rename, a hired or passed card, another column, the Hire and Review stages.
  `user_can_work_team_prospect(card)` (a dev, the board, or a share on the card's column) gates `create-user`'s Try out door and the trial-verdicts SELECT;
  `team_prospect_trial_tally()` reads for a share on the card's column.
  `end_team_prospect_trial()` keeps its board-only gate on purpose — Hire and Pass are the office's.
  A full holder makes and removes shares from the column header's ⋯ → *Share with…* (v2.3802;
  the list is `shareableAccounts()` — prospects staff without the switch), and a dev reads the columns an account holds on the person desk's Extra access row.
  **The share holder's tab** (v2.3805): the Prospects page opens the Hiring pill, the **Hires** pill since v2.8776, for anyone with a share (`useMyHiringShares`) and renders the board `shared` — Screen / Interview / Try-out only, `hiringTabPowers()` withholding every office control (Passed, Advance to Hire, Hire / Pass / Keep trying, Delete, Merge, Add role, the column ⋯, Unsorted, the Passed bucket, Sources);
  the rest of the trimming is the policies returning only the shared columns' cards.
  A share never turns `team_prospects_access` on
  - **Cold landing** (v2.8767, punch list #450): `/prospects` with no `?tab=` lands on **Overview** for everyone, through `resolveProspectsLanding` (`src/lib/prospects/prospectsLanding.ts`);
    an address that names a prospect or asks for New Prospect still opens the calling deck, for a person who holds it.
    Overview draws a funnel when the viewer holds one of its doors, and a step behind a door they do not hold as words with no count and no press: `canAccessFollowUp` for the deck's steps and Subs, `canResearch` for Jobs' first two steps, `canOpenHiring` for Screen and the talking step, the Hiring switch itself for the State roll and Hire.
    Nothing about access changes — each read runs under the tables' own row policies.
    Note the Layout nav still shows "Prospects" to estimators only with `estimator_prospects_access`, so an estimator holding Hiring alone has no nav entry to the board;
    since v2.6782 the nav reads **Permits** for an estimator without the flag (`/prospects?tab=permits`).
  - **Hire → roster hand-off** (v2.2910, J25-F4/F5): the `people` INSERT the modal performs is available from every Hire card ("Add to roster"), not only in the moment after the hired transition;
    the kind list is `HIRE_ROSTER_KINDS` — every `people_kind_check` value except `dev` (`controller` is not in the DB CHECK and is deliberately not offered).
    Same RLS as before (the caller's `people` INSERT policy;
    `master_user_id` = raw `auth.uid()`, preserve-quirk #13).
  - **Onboarding items** (v2.2910, J25-F6): the owner or a dev sees ⚙ Onboarding settings and the Team review weights (since v2.6763, punch list #188 row 61, `canEditOnboarding`;
    `team_onboarding_items` and the two weight keys take `is_master_or_dev()`, `20261109006000_dev_gates_pages_quickfill.sql`;
    the dev alone before), so only they see the "No onboarding items defined yet" empty state;
    other Hiring holders see the hire list with no legend when no items exist.
- Hiring → Review stage (v2.948;
  copy said "Team → Review" until v2.2910): `team_member_reviews` (monthly ratings of current team members) rides the same gates — SELECT for `user_has_prospects_staff_access()`, INSERT/UPDATE/DELETE only own rows (`reviewer_user_id = auth.uid()`);
  RPC `list_team_member_recent_jobs()` returns zero rows without prospects access

---

### subcontractor (Subcontractor/Sub)

**Purpose**: External workers assigned to specific stages

**Service Type Filtering**:
- Devs can restrict a subcontractor to specific service types (e.g., Plumbing only, Electrical only) for Clock In and Task Dispatch job/bid association
- Set via `subcontractor_service_type_ids` on the user record when creating or editing a subcontractor
- **NULL or empty array** = subcontractor sees all service types when associating with jobs/bids
- **Non-empty array** = subcontractor sees only bids matching those service types in Clock In and Dispatch modals
- Configurable in Settings → Manual Add User (when role is subcontractor) or Edit User (when editing a subcontractor)

**Access**:
- Dashboard, Calendar, Checklist, Settings, Tally
- **Blocked**: Customers, Projects, People, Jobs, Bids, Materials, Templates

**Permissions**:

**Severe Restrictions**:
- Can only see stages where `assigned_to_name` matches their name
- Cannot see stages they're not assigned to
- Cannot access any management pages
- Navigation: Dashboard, Calendar, Checklist, Settings, Tally
- In Settings: Cannot edit own name;
  the People & teams tab is not shown (the office's since v2.6755, punch list #188 rows 12 and 22;
  its Pay Approved Leaders and team feedback blocks a dev's)

**Dashboard**:
- View only assigned stages
- Set Start on assigned stages
- Complete assigned stages
- Cannot see private notes, line items, or projections

**What They Cannot Do**:
- Cannot create, edit, or delete anything
- Cannot assign people
- Cannot view customer or project information
- Cannot access materials or bids
- Cannot see other stages in same project
- No access to financial information, **except** (v2.1211/v2.1225): read-only access to their **own** sub sheets — `people_labor_jobs` rows naming them plus those sheets' items/payments (see "Subcontractors can read their OWN sub sheets" above), and their own `step_commitments` work orders (accept/decline via `respond_to_work_order`)

**Use Cases**:
- External plumbers assigned to specific work
- Limited visibility for security
- Task-based access only

---

### helpers (Helper)

**Purpose**: Same product experience as **subcontractor** — field/crew users with limited navigation, assigned workflow stages only, Clock In and Dispatch filtered by **`helpers_service_type_ids`**, and **`people.kind` = `helper`** for off-roster roster rows.

**Access and permissions**: Treat as **subcontractor** everywhere in this document unless a feature explicitly lists only **subcontractor**, or names helpers apart, as Messages' tech's door and Job Mode's **Message the customer** do (primary and helpers, never a subcontractor) — the **`helpers`** enum value is included for parity (routing: `Layout` / `SUBCONTRACTOR_PATHS`, `isSubcontractorLikeRole()`, RLS/RPC batches, Edge guards, Settings manual add/edit).

**Service type filtering**: Configure via **`helpers_service_type_ids`** on `users` (Settings when role is **helpers**), not the subcontractor column.

**Dashboard Assigned Jobs**: **Send to Billing** (Working → Ready to Bill) is **hidden** on the dashboard card;
**`update_job_status`** rejects that transition on the plain team-member path for **`helpers`** (same UX intent as subcontractors not billing from this surface — **`RECENT_FEATURES.md`** v2.411, migration **`20270506120000_update_job_status_disallow_helpers_send_to_billing.sql`**).

**Tagged job notes** (v2.7385, `20261116100000_jobs_ledger_note_tags.sql`;
open to the team since v2.7407): `jobs_ledger_note_tags` has one read policy and no write policy.
The tagged person and the tagger read their own rows, and anyone else reads a tag when they can read its note.
Rows are written only by `job_note_post_tagged` (the note under the writer's own policies, the tags through the definer `job_note_tags_write`), `job_note_tag_done` and `job_note_tags_seen`.
**Who can be tagged, and who can tag** (`job_note_people`): dev, master technician, assistant and controller on any job, and the job's master, crew and this week's or last week's dispatch when their role is helpers, superintendent or primary.
Never a subcontractor, an estimator, an archived person, a digital twin or an account in training mode.
Sample and walk-tester accounts are offered only to a dev or to another such account.
The client's gate is `canTagInJobNotes` (`src/lib/jobs/noteTags.ts`): the same seven roles see the @ button, the count above Jobs and the Needs you line.

**Tagged task notes** (v2.7570, `20261117160000_task_note_tags.sql`;
open to the team since v2.7576): `task_note_tags` has one read policy and no write policy.
The tagged person and the tagger read their own rows, and anyone else reads a tag when they can read its note in the task's thread.
Rows are written only by `task_note_post_tagged` (the note under the writer's own policies, the tags through the definer `task_note_tags_write`), the answering trigger on `checklist_instance_events`, `task_note_tag_done` and `task_note_tags_seen`.
Since v2.8626 (punch list #443, row 13) a dev alone deletes a comment on a day of a task whose title starts with ZZ, through `checklist_instance_events_delete_dev` and the `DELETE` grant (migration `20261126030238`), when no tag names it as its answer.
The same migration lets a dev delete a note on a ZZ test job through `jobs_ledger_thread_notes_delete_dev`, under the same rule, and Deleted records keeps the note.
**Who can be tagged on a task, and who can tag** (`task_note_people`, read for one day row): whoever gave the task and whoever has that day row, whatever their role but subcontractor or estimator, then dev, master technician, assistant and controller.
A primary, a helper or a superintendent is on the list only when the task is theirs, so a tag never opens a task to someone new.
Never an archived person, a digital twin or an account in training mode, and a sample or walk-tester account only for a dev or another such account.
The client's gate is `canTagInTaskNotes` (`src/lib/jobs/noteTags.ts`), the seven roles of `canTagInJobNotes`: they see the @ button, the count on Checklist and the Needs you line, and a caller the task's list refuses gets a plain note box.

**Job thread notes** (v2.5526, `20261014220000_helper_on_job_thread_notes.sql`): a helper or a subcontractor on a job's crew (`jobs_ledger_team_members`) reads and posts its `jobs_ledger_thread_notes`, Job Mode's **Something else** note among them, and so does one with a schedule block on it this week or last.
The field branch of both policies asks the SECURITY DEFINER `helper_on_job(job)`, since `jobs_ledger_team_members`' SELECT policy hides a helper's own crew row and the old in-policy check never saw it.
The branch's own dispatch check (a block on any day) stays as it was.
Since v2.9715 (finding 1081, `20261211203542_change_order_note_no_price.sql`) the note `apply_estimate_to_job` leaves on that thread names the paper and what changed and carries no amount, since the crew reads it and a teammate reads no money.

**The job's own row** (v2.7375, `20261116020000_jobs_ledger_crew_reads.sql`): the same `helper_on_job(job)` opens the job's `jobs_ledger` row to a person on its crew, so a helper, a superintendent or an estimator reads the customer, the status and the plans before their first clock-in there.
Until then the row opened to a field role only through a clock session of their own on the job, or through the subcontractor's team-or-schedule rule.
Read only, and the whole row: it holds the job's revenue, which the window still does not draw for a helper or a subcontractor (`showJobDetailJobTotal`).

**Our lead, for a subcontractor** (v2.7380, `20261116040000_job_lead_contact.sql`): a subcontractor's job window shows who runs the job for us and their number, never the customer's number or email (Taunya, 2026-11-15).
`job_lead_contact(job)`, a SECURITY DEFINER read, answers the first master technician on the job's team, else the first superintendent, to a caller on the job's crew or in the office.
The rule is the screens' (the job window and Job Mode's details card, both through `showsOurLead` in `src/lib/jobs/jobWindowCrewPhone.ts`), not the database's: the job's row, which a subcontractor on the crew reads, still holds the customer's number.

**Your pay, for a subcontractor** (v2.7399, `20261116123000_my_sub_sheets_on_job.sql`): `my_sub_sheets_on_job(job)`, a SECURITY DEFINER read, hands a signed-in account its own sub labor sheets on one job (the roster person tied to the account, through `people_labor_job_assignees`), with their items, payments and the person's own portal address.
It is what their portal already shows them;
nothing of anyone else's is returned, a payment's memo does not travel, and the sheet tables stay the office's.
The window's **Open your portal** is drawn only while the person has a live portal link (v2.7417), since a short address outlives a revoked link.

---

### estimator (Estimator)

**Purpose**: Bid estimation and material pricing specialist

**Access**:
- Dashboard, Materials, Estimates, Bids, **Map** (`/map`), Calendar, Checklist, Settings, Tally, Prospects (if enabled)
- **Customers** (`/customers`): list, search, notes, create (master required), edit **basic fields** (name, address, contact, customer type, date met).
  **Advanced** (customer owner), **merge**, and **delete** are not available in the UI;
  DB blocks changing **owner** (`master_user_id`) and **Stripe** (`stripe_customer_id`) on save.
  - **What the list actually reads for an estimator** (v2.2910, journey-map J34-adj4;
    code-level RLS recheck, no live impersonation): `Customers.tsx` reads no role — every row renders the same markup for every role the route admits, so what differs is what RLS returns.
    Estimators read **customers** (blanket estimator branch), **customer_contacts** (role array includes estimator), **bids** (full bid access) and **estimates** (their scope).
    They read **zero** `jobs_ledger`, `jobs_ledger_invoices` and `jobs_ledger_payments` rows — those SELECT policies' role arrays are dev / master_technician / assistant / primary (plus sub, team-lead and own-clock-session branches), see also "Opening a job" below — and `projects` only via a `project_superintendents` / assigned-step row (`can_access_project_row` has no estimator branch), i.e. effectively none.
    Consequence: job counts, open-job chips, open balances and the paid / billed / unbilled rail come back empty for estimators.
    The rail now says **"money not shown for estimators"** instead of rendering $0 (the only role read on the page: `moneyHiddenByRls(role)`);
    the job / project chips simply do not render at 0.
    `CustomerDetail.tsx` still reads no role — its Jobs / Invoices tabs are empty-by-RLS for estimators.
- **Blocked**: Projects, People, Jobs, Templates.
  **People** (v2.2920, journey map J32-N5): `estimatorAllowedPaths` used to admit `/people` — a two-tab roster with every address — while this matrix said ❌;
  the route and both nav entries (desktop icon, mobile menu) are now off for estimators
- **Superintendent Jobs section + map pins** (v2.3144, `20260908050000_superintendent_dashboard_jobs_assigned_only.sql`): `list_superintendent_jobs_for_dashboard()` returns waiting/working jobs on **assigned projects only** (`project_superintendents`), plus a trailing `status` column.
  Until v2.3144 the RPC kept the `master_superintendents` adoption branch that v2.2836 removed from the project helpers — adoption is company-wide (v2.921), so every superintendent's Dashboard list, and the v2.3131 **Your jobs on a map** card fed by it, showed every project-linked job in the company, at any status
- **Opening a job** (v2.2848): from Estimates / Customers, a job opens the **read-only Job Detail pane** (`resolveJobWindowMode('estimator') === 'read-only'`), not the tabbed Job window — estimators are outside the `jobs_ledger` SELECT policy's role array, so the window's edit form fetched null and closed itself.
  **Making one** (v2.5659): estimators are outside the `jobs_ledger` INSERT policy too, so a won bid's Job block and the Job accounts lens give them **Send to Dispatch** (a job draft on the `open_job_from_bid` request's `pending_payload`) in place of New Job, and read the jobs a bid opened through `list_bid_jobs_opened(bid_ids)` (`20261020090000_job_draft.sql`, `SECURITY DEFINER`, the office and estimators, number and name only);
  the Dispatch inbox's **Open the job** opens New Job with the draft for the office, and only for it (`canCreateJobFromBid`, v2.5670): an estimator who is a Dispatch member sees the draft but no button

**Service Type Filtering**:
- Devs can restrict an estimator to specific service types (e.g., Electrical only, Plumbing only)
- Set via `estimator_service_type_ids` on the user record when creating or editing an estimator
- **NULL or empty array** = estimator sees all service types (Plumbing, Electrical, HVAC) — backward compatible
- **Non-empty array** = estimator sees only those service types;
  Bids and Materials tabs/selector show only allowed types
- RLS policies enforce access at query time;
  frontend hides disallowed service type tabs
- Configurable in Settings → Manual Add User (when role is estimator) or Edit User (when editing an estimator)

**Permissions**:

**Bids (estimator)**
- Estimators can open the estimating workflow and see [Bid Costs](./BIDS_SYSTEM.md#bid-costs-tab) in hours.
- The dev-only robot Queue and Console are unavailable to estimators, and so is the link to the Day book on Estimators (see [Bids role access](./BIDS_SYSTEM.md#role-access) and the [route tests](../src/lib/bids/bidsTabAccess.test.ts)).
- Create, edit, and delete bids
- Enter counts, map templates, calculate costs
- Manage price book assignments;
  on the **labor book** (one per trade, v2.3597 — `laborBookRights` in `lib/bids/laborEntryProvenance.ts`): override entries under their own name, add and delete entries, reset their own overrides to the robot's numbers, and *propose* a calibration (Book vs jobs) that a dev or master technician confirms — dev and master reset anything and Set;
  assistant and controller read the book and its chips only (RLS on `labor_book_entries` stays open to the tab's roles;
  the gate is the UI)
- Track submissions and outcomes
- Can see all customers in GC/Builder dropdown (RLS SELECT permission)
- **`day_book_queue_snapshots`** (v2.3736): SELECT for dev and controller;
  no INSERT / UPDATE / DELETE policy — only `record_day_book_queue` (SECURITY DEFINER, dev · controller) writes it;
  `anon` has nothing.
- **`schedule_block_events`** (v2.3726): SELECT for dev, payroll access (`has_payroll_access()`) or `actor_user_id = auth.uid()`;
  no INSERT / UPDATE / DELETE policy — only the SECURITY DEFINER triggers on `job_schedule_blocks` write it;
  `anon` has nothing.
- **All roles** (v2.913): any user can READ a customer whose job has a `job_schedule_blocks` row assigned to them (SECURITY DEFINER `user_has_schedule_block_for_customer()` + `customers` SELECT policy) — powers the Job Mode Customers tab for subcontractors/helpers
- **Can create new customers** via "+ Add new customer" modal or **Customers** page:
  - Must assign Customer Owner (Master) - sees all masters and devs in dropdown (RLS policy `allow_estimators_see_masters`)
  - RLS allows INSERT when `master_user_id` set to valid master
- **Can edit existing customers** from **Customers** page or edit modal: UPDATE RLS + trigger forbid changing `master_user_id` or `stripe_customer_id`

**Materials - Full Access**:
- Same permissions as master_technician **except** the **Held for suppliers** and **PO Generator** tabs are **hidden** in the UI (restricted URLs redirect—same pattern as primaries for those tabs).
  Since v2.3167 the **Supply houses** tab is theirs too, rendering the **Directory** pane alone (houses, reps, phone, website, prices on file, last price request) — never the office's accounts-payable pane (invoices, aging, balances).
  Tab access is the [`materialsTabsFor(role)`](../src/lib/materials/materialsTabs.ts) kernel;
  house / rep writes are the SQL predicate `can_manage_supply_house_directory()` (dev, master_technician, assistant, controller, estimator — `20260908184533`).
  An estimator with `estimator_service_type_ids` set starts the directory's trade chips on those trades and sees houses that serve one of them or are untagged (`supply_house_service_types`, v2.3173;
  same reader / writer split)
- Price book management (parts, prices, supply houses)
- Template creation and editing
- Purchase order management
- Price history viewing

**Takeoff/Labor/Price Books**:
- Full CRUD on all book versions and entries
- Same access as master_technician

**What They Cannot Do**:
- Cannot access ongoing project management
- Cannot view or edit workflows
- Cannot assign people to stages
- Cannot change **customer owner**, **Stripe** link, **merge**, or **delete** customers
- No user management (can change own password via Settings)

**Use Cases**:
- Dedicated estimators who only handle bids
- Separation of estimation from project execution
- Can create and edit customers within the limits above (no owner/Stripe/merge/delete)
- Focused interface for bid workflows

**Layout Behavior**:
- Navigation shows: Dashboard, Materials, Estimates, Bids, **Customers**, **Messages** (v2.5446), Prospects (if enabled), Calendar, Checklist (desktop inline nav);
  **mobile** — **Dashboard** is the **first row inside the hamburger menu** (not the icon strip beside the menu);
  remaining items and **gear** shortcuts (Documents, Materials, Checklist, **Map**) match [`Layout.tsx`](../src/components/Layout.tsx)
- Attempts to access blocked pages redirect to `/bids`

---

### primary (Primary)

**Purpose**: Materials and job reports specialist.
**Scoped to their own work (owner rule 2026-08-23, v2.2174–2177;
since v2.5655, punch list #129, the SECURITY DEFINER paid verbs too — `mark_job_paid`, `mark_invoice_paid`, `remove_jobs_ledger_payment_and_reconcile` — each holding a primary to `is_job_people(j.id)` in the job's own check, `20261019120000_primary_paid_verbs.sql`, which held `apply_mercury_bank_payment_allocations` and `record_job_tip_from_deposit` the same way until v2.8109 took the role out of both, since they are the bank payments desk's verbs and no screen of a primary's calls them (`20261120090000_primary_money_desk_verbs.sql`);
since v2.7921, punch list #400, the money verbs that pass missed too — `apply_agreed_write_down_to_billed_invoice`, `delete_billed_invoice_on_send_back`, `delete_marked_paid_invoice_without_payment`, `delete_ready_to_bill_invoice`, `revert_stripe_oob_invoice_payment`, `move_jobs_ledger_payment` on both jobs and the paid to billed leg of `update_job_status` by the same clause, and `apply_estimate_to_job` and `create_job_from_estimate` by `primary_can_access_estimate`, `20261119100000_primary_money_verbs.sql`, the SQL bed `primary-money-verbs`;
since v2.7929 the money reads that ran as the owner too: `can_read_job_activity` in both halves (the job's activity feed with its money lines, a job account's name, its supply house accounts), `get_invoice_amounts_for_jobs`, `get_invoice_allocation_lines_for_jobs`, `list_tally_parts_with_po`, and `get_payment_line_items` with its bulk shape, each asking `is_job_people` in place of the role alone or the `master_primaries` row, while a primary on the job's crew still reads the plain activity lines (`20261119101000_primary_money_reads.sql`, the SQL bed `primary-money-reads`))** — enforced by RESTRICTIVE `primary_scope_*` RLS policies that only bite for `primary` (helpers `is_primary()`, `primary_can_access_bid/job/estimate()`;
migrations `20260823171344_primary_scope_bids`, `20260823171822_primary_scope_estimates`, `20260823172141_primary_scope_jobs`):
- **Bids**: only bids where they are the estimator, the account manager, or the creator (`bids.estimator_id` / `account_manager_id` / `created_by`), across the whole bids family (versions, pricing, counts, takeoff, cost estimates, submissions).
  The Bid Board adds the same filter client-side.
- **Estimates**: only estimates they created (`created_by` — the "created and sent" proxy;
  there is no `sent_by`) or that hang off a job they are Account Man for.
- **Jobs**: only jobs where `jobs_ledger.account_manager_user_id` is them (+ all job child tables).
  The Jobs page shows the **Reports tab only** (`Jobs.tsx` `primaryTabs = ['reports']`;
  deep links rewrite).
  **Reports are scoped since v2.7906** (the owner's word of 2026-11-19;
  `20261119040000_primary_scope_reports.sql`, the SQL bed `primary-scope-reports`): a primary reads a report when its job names them as account manager (`primary_can_access_job`) or lists them as superintendent, or when they wrote it.
  A job lists its superintendent through its project: `project_superintendents`, or `gc_projects.superintendent_user_id`.
  A report on a project alone opens to that project's listed superintendent, and a report on a bid alone to the bid's own primary (`primary_can_access_bid`).
  The one predicate is `primary_can_read_report(job, project, bid, author)`, read behind `NOT is_primary()` by the RESTRICTIVE `primary_scope_reports` policy (every direct read, the invoker functions and the realtime feed) and by `list_reports_with_job_info`, `list_reports_for_job_ledger`, `list_reports_for_bid` and the newest-report percent in `list_job_crew_position`, each SECURITY DEFINER.
  A report's photos follow: `primary_scope_report_photos` on `report_photos` and the `report-photos` bucket's read policy open a primary's own shot or a job whose reports they read (`primary_can_read_job_reports`).
  Since v2.7936 (punch list #400) the same rule, with the crew's claim beside it (`helper_on_job`: on the job's team, or on its schedule this week or last), holds a primary's read of `job_photo_notes` and their files, of a first look tied to a job (`first_looks_select_job_team`, and through it `first_look_files` and the `first-look-files` bucket), of every column of `list_job_crew_position` and of the `job-photos` edge function.
  The stage checklist tables and `list_job_stage_progress` stay open to a primary on any job, because the photo checklist of a field report reads them before it writes them.
  `list_my_reports` is the caller's own and is untouched, and so is the New-report job picker (`search_jobs_for_reports`).
  The two office-picked email streams (`report_email`, `report_digest`) and the push on a new report follow the same rule since v2.7914: each asks `reports_open_to_user(user, report ids)` about the recipient it names (service role only, `20261119060000_primary_reports_named_user.sql`), so a primary the office subscribes is sent only the reports they read in the app.
  An outside address is narrowed only when it is a primary's own account address (`reports_open_to_address`).
  The digest's crew time (hours, clock notes, optional cost) goes to a primary only for the jobs whose reports they read, as account manager or listed superintendent (`report_jobs_open_to_user`).
  The rule's one body is `primary_user_can_read_report(user, job, project, bid, author)`, which `primary_can_read_report` asks about `auth.uid()`.
- **Documents**: the page is a ledger view over jobs/estimates/bids, so it inherits the scoping;
  the Jobs tab adds an explicit Account-Man filter.
- Materials adoption via `master_primaries` is unchanged, but adding materials to a job now requires being its Account Man (the `jobs_ledger_materials` rows are scoped).

**Access**:
- Dashboard, Materials, Jobs (Reports tab only), Bids (Bid Board, RFI, Change Order, Lien Release — `PRIMARY_BIDS_TABS` in [`bidsTabAccess.ts`](../src/lib/bids/bidsTabAccess.ts);
  a link to any other tab says so and lands on the board, and the board's Last contact date is read, not clicked;
  create/edit/delete — **their own bids only**), Estimates (**their own only**), Documents (**their jobs only**), Calendar, Checklist, Settings
- **Blocked**: Customers, Projects, People, Quickfill, other Jobs tabs (Sub Sheet Ledger, Crew P&L)

**Service Type Filtering**:
- Devs can restrict a primary to specific service types in Materials via `primary_service_type_ids` on the user record (like `estimator_service_type_ids`)
- **NULL or empty array** = primary sees all service types
- **Non-empty array** = primary sees only those service types in Materials

**Master-Primaries Adoption**:
- Primaries are adopted via the `master_primaries` table — **auto-maintained company-wide since v2.921** (`sync_company_access_grants()` seeds every live dev/master × primary pair;
  the former Settings → Sharing and Adoption UI was removed in v2.922)
- Primaries appear in task assignee dropdown when adopted by the viewing user's master

**Permissions**:

**Materials - Full Access**:
- Same as estimator/master_technician (subject to primary_service_type_ids if set)
- **UI**: **Supply Houses**, **Held for suppliers**, and **PO Generator** tabs hidden (restricted URLs redirect)
- Price book management (parts, prices, supply houses)
- Template creation and editing
- Purchase order management
- Price history viewing

**Jobs - Reports tab only**:
- **Reports tab**: View the reports of their own jobs and the ones they wrote via `list_reports_with_job_info` RPC (v2.7906;
  a line over the list says so, `reportsScopeLine`);
  SELECT, INSERT, UPDATE on those reports (delete restricted to the owner and devs, behind the typed word DELETE since v2.6765).
  New-report job picker (`search_jobs_for_reports`, SECURITY DEFINER) still offers every job, and a report they write on any job stays theirs to read.
- Sub Sheet Ledger, Crew P&L hidden (`Jobs.tsx` primary gate;
  `?tab=` deep links rewrite to `reports`)
- The Jobs page has no Billing tab since v2.8698 (punch list #190, decision 5), for any role.
  An old `?tab=billing` link passes the role gates first, so an office role lands on the Pipeline with one line saying so, and a primary or a superintendent lands on Reports (`retiredJobsTab` in `lib/jobs/jobsPageTabs.ts`).
- Direct `jobs_ledger` reads (Edit Job, Documents → Jobs) return only Account-Man jobs (v2.2177)

**Dashboard**:
- Recent Reports section, listing and counting only the reports the primary reads (v2.7906;
  the card's counts are the list the database answers);
  **primary** defaults **collapsed** and does **not** auto-expand when reports are unread (**`RECENT_FEATURES`** **v2.494**)
- **My Bids** section (estimator/account-manager bids);
  title **My Bids (`n`)** after load;
  **primary** defaults **collapsed** at every width, a phone included since v2.7905, with **New Bid** beside the heading while folded (**`RECENT_FEATURES`** **v2.494**)
**Unallocated bank deposits** — **Dashboard** blue banner uses **`canRoleSeeArBankUnallocatedDashboardBanner`** (**dev** + **assistant** only;
**master_technician** does not — **`RECENT_FEATURES`** **v2.497**).
**Quickfill** / **`/accounts-receivable`** still use **`canRoleSeeArBankUnallocatedOrgNudge`** (**dev**, **master_technician**, **assistant**;
excludes **primary**).
**Bank Payments** / AR on **Jobs → Stages** is not a primary's: their Jobs page is the Reports tab alone, since v2.7931 `count_mercury_transactions_for_bank_payments` and the other bank payments reads refuse the role, and since v2.8030 the client gates (`canRoleUseArBankCount`, `canRecordArPayments`) leave it out too, so their page never asks, and since v2.8109 the desk's two paying verbs (`apply_mercury_bank_payment_allocations`, `record_job_tip_from_deposit`) and the policies of its three tables (`mercury_transaction_ar_returned`, `mercury_transaction_ar_closed`, `mercury_transaction_ar_close_labels`) refuse the role as well
- Send task form (create and assign checklist tasks)
- ChecklistAddModal ("detail send") available when canSendTask is true

**What They Cannot Do**:
- Cannot access Customers, Projects, People
- Cannot access any Jobs tab other than Reports, and no money desk (bank payments, returned checks and disputes, the GC review week) since v2.7931
- No Quickfill
- No user management (can change own password via Settings)

**Use Cases**:
- Field staff who manage materials and submit job reports
- Users who need to send tasks without full project visibility

**Layout Behavior**:
- Navigation shows: Dashboard, Estimates, Jobs, Bids, **Roadmap** (v2.2916) ([`Layout.tsx`](../src/components/Layout.tsx));
  other allowed routes (Materials, Documents, Calendar, Checklist, Roadmap, Settings, Tally, Help — `PRIMARY_PATHS` in [`layoutRouteAccess.ts`](../src/lib/layoutRouteAccess.ts)) are reachable directly or via the gear menu.
  No Prospects access.
- Attempts to access blocked pages (e.g. Projects, Workflow) redirect to `/dashboard`.
  `/workflows` left `PRIMARY_PATHS` in v2.2836: the `project_workflow_steps` SELECT policy had no primary branch, so the page was always empty for a primary and nothing in the app linked to it (journey map D3).
  **v2.2920** (`20260906010000_role_sweep_predicates`, journey map J31-N4) adds that branch — a primary reads a step when `can_access_project_via_step(id)` passes (adopted by or sharing the project's master) **or** `step_assignee_matches_user(...)` names them — so Dashboard **Assigned Stages** (`get_assigned_steps_for_dashboard`, RLS-bound) is no longer structurally empty;
  re-adding the route is a separate nav decision.

---

### superintendent (Superintendent)

**Purpose**: Run jobs, manage subcontractors, and draft bids.
Same access as assistants for projects, but only those they are assigned to (`project_superintendents`) — enforced by every project-access helper since v2.2836 (`20260905100000_project_access_assigned_superintendents.sql`);
before that, the 3-arg `can_access_project_row` the `projects` policy calls still granted through `master_superintendents` adoption, which v2.921 made company-wide, so every superintendent read every project.

**Access**:
- Dashboard, Projects, Workflow, Jobs, Bids, Materials, Calendar, Checklist, Settings, Tally
- **Blocked**: Customers (direct), People, Templates, Prospects
- **Jobs tabs**: Reports, Sub Sheet Ledger (hide Team Labor, Crew P&L, Stages)
- **[Bids navigation](./BIDS_SYSTEM.md#role-access)** — By builder is the only Followup view.
  The board shows Last contact as a date without a link, and By builder omits View submissions.
- **Customers**: Create from Bids modal only (like estimator)
- **Assign people**: Yes (Workflow) — superintendent can assign subcontractors to stages
- **Write someone up**: since v2.8157 (punch list #410) a superintendent sends a field report about a person through `land_person_report`, as a leader and a dev do, never about themselves, and reads only their own rows of `person_reports`, while the queue and the HR file stay a dev's.
  Since v2.8172 a write-up's photos (`person_report_photos` and the private `person-report-photos` bucket, gated by `can_write_someone_up()`) are the writer's own to add, read and drop until the write-up is sent, a dev reads all, and nobody else reads a row or a file ([`HR_FILES.md`](./HR_FILES.md)).

**Service Type Filtering**:
- Devs can restrict a superintendent to specific service types via `superintendent_service_type_ids` on the user record (like `primary_service_type_ids`)
- **NULL or empty array** = superintendent sees all service types
- **Non-empty array** = superintendent sees only those service types in Bids and Materials

**Project-Level Superintendent Assignment (Required for Project Access)**:
- Devs, masters, and assistants assign superintendents to specific projects via the Workflow page (Assigned Superintendents section)
- `project_superintendents(project_id, superintendent_id)` table;
  RLS uses `can_access_project_row` for assigners
- On a project that has a `gc_projects` row, the GC office team (`gc_office_team()`) reads, adds and removes rows too, by three policies of its own (v2.9649, `20261210030300_gc_office_names_gc_project_superintendents.sql`).
  A GC project has no owning master, so `can_access_project_row` answers no for it and the assigners' policies refused everyone (finding 1084).
- Superintendents gain access **only** via project assignment.
  Adoption (`master_superintendents`) grants no project access — true in code since **v2.2836** for all of: `projects` (3-arg `can_access_project_row` takes the `project_superintendents` branch before any adoption check), `project_workflows` (`can_access_project`), `project_workflow_steps` (`can_access_project_via_workflow` → `can_access_project`), `workflow_step_line_items` CRUD and step-anchored `step_commitments` (`can_access_project_via_step`), and step actions (`can_access_step_for_action`).
  Each helper branches on `role = 'superintendent'` before consulting `master_adopted_current_user`.

**Master-Superintendents Adoption** (roster scope, not a project grant):
- Superintendents are adopted via `master_superintendents` — **auto-maintained company-wide since v2.921** (see `sync_company_access_grants()`)
- What adoption still does for a superintendent: sight of the adopting masters' accounts (`users` SELECT via `master_adopted_current_user`), their `people` roster (assign pickers), Dispatch/schedule blocks, bids helpers.
  Project access is via `project_superintendents` only — and since v2.3144 the Dashboard job list follows the same rule (see **Dashboard** below).

**Permissions**:

**Dashboard**:
- Recent Reports section (v2.2599) — `list_reports_with_job_info` scopes rows to reports on their assigned projects (`can_access_project_row` / `superintendent_report_job_anchor_allowed`);
  no email-settings gear (office roles only)
- **The score on his project's card** (v2.6666, punch list #234 PR 4): `superintendent_scores` (SECURITY DEFINER) answers a superintendent his own rows alone — hours under the baseline, days against the plan and his bonus — never a wage, a labor dollar or another superintendent's row;
  the office's rows carry the dollars only with payroll access.
- Field controls parity (v2.2635): **Update % done** on their own My Schedule cards (`set_job_pct_from_field` already authorizes schedule-block assignees) and the **clickable last-activity → job-activity modal** on Team Ready to Bill rows (RPC's team-membership gate applies) — both previously sub-like-only render gates
- Who worked section (v2.2602) — `get_crew_day_payload` scopes the day's clock sessions / schedule blocks / field reports to jobs on their assigned projects (same predicate as reports);
  office roles see company-wide.
  Hours only, no pay data.
  Since v2.2617 office-role people fold behind "Show office staff" by default (per-device preference) for superintendent viewers only
- **Schedule board** (v2.2892, journey map Tier-2 #23): `job_schedule_blocks_select` still scopes the read to assigned projects (+ own row, adopted masters), but the board now shows what it hides — the hub calls `schedule_hidden_block_counts(p_start, p_end)` (`20260905200000`;
  SECURITY INVOKER outer + SECURITY DEFINER `_schedule_total_block_counts` inner;
  gate `is_superintendent() OR is_master_or_dev() OR is_assistant()`) and draws an anonymous grey **busy** placeholder per hidden block (count + hours only — no job, no times), and Expected Manpower reads the true total first ("83 person-hours · 38 on your projects").
  Superintendents can still add/move/delete blocks on the jobs they see (`job_schedule_blocks` write policies unchanged).
  **Time off: NO** — `pay_staff_bulk_insert_user_time_off` / `pay_staff_remove_not_coming_in_for_user_day` gate on dev / pay-approved master / assistant-like;
  the client mirrors that with `canWriteTimeOff(role)` (`lib/scheduleDispatchEditRoles.ts`), so the `off` button, undo chip, and picker "not coming in" option do not render for this role.
  Office roles never call the RPC (no behavior change).
- Who worked email — **NO access since v2.2615** (briefly allowed in v2.2603): superintendents can neither schedule nor receive the `crew_day` stream — the ✉ hides on their card, and the INSERT policy + dispatcher roles are office-only (owner decision: the dashboard is their window)
- **Collect Payment** (v2.2637): the field collect flow's Collect button on Team Ready to Bill rows — the three collect RPCs (`get_collect_payment_certify_payload` / `add_collect_payment_fixture_from_job_book` / `submit_collect_payment_certification`, migration `20260902152109`) and the two collect edge fns widened their role gates to include superintendent, keeping the `jobs_ledger_team_members` requirement and the office approval step (`approve_collect_payment_for_terminal`, office-only) unchanged
- **Job thread notes** (v2.2647): superintendents can SELECT and INSERT `jobs_ledger_thread_notes` (Post note / Arrived / Leaving in the job activity panel) on jobs where they have project access, are a team member, or are a dispatch schedule assignee — additive policies gated by `superintendent_can_touch_job_thread()` (migration `20260902165836`).
  Previously both baseline branches excluded them: the office branch's team-member check sits inside a caller-RLS `jobs_ledger` EXISTS (supers have no `jobs_ledger` SELECT policy), and the field branch is helpers/subcontractor-only
- **Opening a job** (v2.2848): tapping a job anywhere (Dashboard Superintendent Jobs / Assigned Jobs rows, Workflow chips) opens the **read-only Job Detail pane** — `resolveJobWindowMode('superintendent') === 'read-only'` — with the thread-notes panel above.
  Not the tabbed Job · Edit · Bill window: its embedded edit form's full `jobs_ledger` fetch is refused by RLS and used to close the window ~1 s after opening.
  No per-project **+ Create Job** link (Projects rail, Workflow) — the `jobs_ledger` INSERT policy refuses superintendents (`canCreateJobsLedgerRow`)

**Workflow**:
- Can see all stages in accessible workflows (like assistant)
- Can assign people to stages (Assign button visible)
- Can see private notes
- Cannot see projections or Ledger Total

**Jobs**:
- Reports, Sub Sheet Ledger tabs only (no Stages)
- Team and Crew P&L tabs hidden

**Bids**:
- Draft flow includes Bid Board, Counts, Takeoffs, Labor, RFI, Change Order and Lien Release.
- The [route tests](../src/lib/bids/bidsTabAccess.test.ts) list all allowed views, including Unsent/Working and Estimators.

**Materials**:
- Price book and Assembly book (subject to superintendent_service_type_ids if set)
- Supply houses, **Held for suppliers**, **PO Generator**, Templates & PO, Purchase Orders tabs hidden (like primary).
  Since `20260908184533` (v2.3167) primaries and superintendents can no longer insert / update / delete `supply_houses` or `supply_house_contacts` rows (the baseline arrays admitted them;
  their only door was the Parts Book "Price coverage" modal, retired by PR 3 of the supply-house-directory to-do);
  reads are unchanged

**What They Cannot Do**:
- No People page (only enough access to support Workflow assignment)
- No Customers page (create from Bids modal only)
- No Pricing, Cover Letter, Submittals or Followup → By status in Bids

**Layout Behavior**:
- Navigation shows: Dashboard, Projects, Workflow, Jobs, Bids, Materials, Calendar, Checklist, Settings, Tally
- Attempts to access blocked pages redirect to `/dashboard`

### controller (Controller)

**Purpose**: Bookkeeper/financial controller — process wages without dev keys (v2.662, Phase 3 of the pay-visibility overhaul)

**Access**:
- **Everything an assistant can do** — the DB's `is_assistant()` and client's `isAssistantLike()` are assistant-LIKE (`assistant` OR `controller`), so every assistant capability (clock cards, hours, crew grids, dispatch, contracts, licenses, vehicles, housing, write-ups) applies automatically
- **Plus the full payroll principal** via `has_payroll_access()` (v2.663 sweep): `people_pay_config` wages (read/write), the entire pay-stub family, `person_offsets`, People → **Payroll** / **Employment** / **Pay Stubs** tabs with pay-config editing, Hours-tab teams/due totals, unredacted Dashboard financials, Jobs → Job Summary **Team Labor**/profit, Job Detail profit band and Cost breakdown team labor, Projects day-modal team labor
- **Not dev admin**: no account management (role, name, email, password, merge on the desk are dev-only), no imitation, no backups, no dev-only deletes, `is_dev()` stays false
- **Opening a job** (v2.2920, closing the v2.2848 gap): the tabbed **Job window** (Job · Edit · Bill) and the per-project **+ Create Job** link, exactly like an assistant.
  Migration `20260906010000_role_sweep_predicates` added controller beside assistant on every `jobs_ledger`-family policy (SELECT / INSERT / UPDATE / DELETE on `jobs_ledger`, `_fixtures`, `_team_members`, `_invoices`, `_materials`, `_payments`, `_invoice_stripe_email_sends`);
  `isStaffFullJobLedgerDetailRole` and `canCreateJobsLedgerRow` widened in the same PR.
  Between v2.2848 and v2.2920 the controller got the read-only pane because those baseline policies gated on literal role arrays that `is_assistant()` never reached
- **Banking** (v2.3305): **controller and above** — the controller is the one assistant-like role that opens Banking;
  plain assistants lost the link, route, page, Needs You card and Banking-only data on 2026-09-11 (`20260911183606_banking_controller_and_above`, `src/lib/bankingAccess.ts`).
  Earlier (v2.2920): the data layer first matched the shell.
  The eleven Mercury tables whose policies spelled out `dev / master_technician / assistant` (label rules + suggestions, drag-sort labels + assignments, org notes, duplicate dismissals, attributions, job allocations, debit-card links, supply-house links, AR returned) read **`is_banking_staff()`** (= `is_master_or_dev() OR is_assistant()`), sixteen Banking RPCs (`replace_mercury_transaction_splits`, `list_users_for_banking_attribution`, `upsert_mercury_org_transaction_note`, the accounting-label bulk RPCs, …) admit controller, and both Banking edge functions (`mercury-reconcile`, `get-mercury-account-balances`) list controller in `ALLOWED_ROLES`.
  Before this a controller opened the assistant Banking shell over data that refused them (empty queues, refused splits, 403s)
- **Prospects** (v2.2920): `user_has_prospects_staff_access()` includes controller, matching the client `canAccessProspectPipeline`
- **People roster kind** (v2.2920): `people_kind_check` accepts `'controller'`, matching `PersonKind` and the Users-tab kind picker

**Matrices below**: read the **assistant** column for a controller, then add the pay/financial surfaces above — controller is not broken out as its own column.

---

## Page Access Matrix

> **Reading the 7-column matrices**: all matrices in this document show 7 role columns.
> **helpers** reads as the **sub** (subcontractor) column, and **controller** reads as the **assistant** column *plus* the payroll/financial surfaces listed in the controller section — neither is broken out as its own column.

> **The go-anywhere index is not a second copy of this matrix** (punch list #181, v2.5900): every door in `src/lib/search/doors.ts` carries a gate that calls the helper the page itself uses (`isPathAllowedForRole`, `getZonedSettingsGroups`, `canOpenBids` + `bidsTabOpenFor`, `canOpenPunchList`, the `can*` helpers), and `doors.test.ts` fails when a door opens for a role the route guard would bounce.
> Widen or narrow a door in its helper, never in the index.
> Who gets the box at all (v2.5933, `src/lib/fieldJobLookup.ts`): the office the full search, helpers and subs their read-only job lookup with the guides for their role, and the estimator, the primary and the superintendent the doors alone, with no job, bid, estimate or customer read;
> in Task Mode no role gets the box.
> A guide's **Go there** draws only when the route guard admits its path, the viewer sees the Settings tab it names and no door with that same link is shut for them (`thereOpenFor`);
> the punch list's rows load only for `canOpenPunchList`.

| Page | dev | master | assistant | sub | estimator | primary | superintendent |
|------|-----|--------|-----------|-----|-----------|---------|-----------------|
| **Dashboard** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Customers** | ✅ | ✅ | ✅ | ❌ | ✅ limited | ❌ | ❌ |
| **Customer Hub** (`/customers/:id`, v2.1775–v2.1780) | ✅ | ✅ | ✅ | ❌ | ✅ (route allowed as a `/customers` subpath; sees the same money strip/tabs — mirrors the CustomerProfileModal precedent) | ❌ | ❌ |
| **Development page** (`/developments/:id`, v2.6040) | ✅ | ✅ | ✅ | ❌ | ✅ (`/developments` in the estimator's list; the role has no `jobs_ledger` read, so since v2.6053 the page takes the pieces through `list_development_overview`, a definer read for `gc_office_team()` with no money column, and draws no dollar, no Money look and no Job window for the role; History's tied mail, v2.7479, is read under `messages`' own policies for the roles that open Messages, so the estimator reads there what Messages shows them) | ❌ | ❌ |
| **Questions on a bid, a job or a development** (`estimator_requests` / `dispatch_requests` with a reference, v2.6047) | ✅ | ✅ | ✅ | own only | ✅ (`gc_office_team()` reads a request that carries a reference) | own only | own only |
| **Projects** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ assigned only (RLS, v2.2836) |
| **Workflow** | ✅ | ✅ | ✅ limited | ❌ | ❌ | ❌ (route dropped v2.2836; since v2.2920 the steps SELECT policy has a primary branch — adopted/shared project via `can_access_project_via_step`, or the step's assignee — so a primary's Dashboard **Assigned Stages** fills, but the route stays off pending a nav decision) | ✅ limited, assigned projects only (RLS, v2.2836) |
| **People** | ✅ | ✅ | ✅ limited | ❌ | ❌ | ❌ | ❌ |
| **Jobs** | ✅ | ✅ | ✅ limited | ❌ | ❌ | ✅ Reports tab only (`Jobs.tsx` `primaryTabs`); job rows limited to Account-Man jobs (v2.2177), reports to their own jobs' and their own (v2.7906) | ✅ Reports + Sub Ledger |
| **Dispatch** (`/schedule-dispatch`) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ week grid (same `job_schedule_blocks` rules; **+ → Linked copy** / **Linked** crew rows; DnD reassign **solo** legs only) |
| **Banking** | ✅ full Mercury (Ledger + **By spender** + **By category** (User Sort and Drag Sort until v2.9745) + **Accounting** + **Card Review** (`?tab=card_review`; the old `user_review` key is a read-only alias since v2.2899) + **Category Review** + **Reconciliation** + **Cost batches** (`?tab=cost_batches`, dev-only, v2.6115: every cost batch with Revert; the move itself is made from the job window's Costs tab) + Configuration + sync); RLS SELECT on **`mercury_transactions`** + nicknames; org-wide **`mercury_drag_sort_labels`** / **`mercury_transaction_drag_sort_assignments`** (Drag Sort / Accounting approvals); **`mercury_accounting_label_rules`** / **`mercury_accounting_label_suggestions`** (**Accounting** tab, banking-staff RLS); **Stripe** segment (a dev's and the controller's since v2.6761, punch list #188 row 51; dev-only before): **Invoices** (`jobs_ledger_invoices` + job embed, rows without **`stripe_invoice_id`** highlighted) and **Data** (`stripe_webhook_events` webhook log) | ✅ the staff tabs, without the controller's Ledger and Stripe (`canAccessBanking` = dev / master_technician / controller — [`src/lib/bankingAccess.ts`](../src/lib/bankingAccess.ts), v2.3305) | ❌ **since v2.3305 — Banking is controller and above.** A plain assistant has no gear-menu link, is bounced off `/banking` by the route guard, never sees the label-approvals Needs You card, and the Banking-only data refuses the session (`is_banking_staff()`, the Accounting-tab RPCs, nickname edits, both Mercury edge functions). **Controller ✅**: **User Sort** + **Drag Sort** + **Accounting** + **Card Review** + **Category Review** + **Reconciliation** and, since v2.6761, **Ledger** with its **Configuration** and the **Stripe** segment (no sync); read **`mercury_transactions`** + nicknames; edit `mercury_debit_card_nicknames`; rules/suggestions/approvals per banking-staff policies. Assistants keep the shared Mercury data the Jobs board, Job Parts Tally and AR read (`is_office_staff()` policies + the `mercury_transactions` assistant SELECT) | ❌ | ❌ | ❌ | ❌ |

Only a dev and the controller see the Banking **Stripe** segment (v2.6761, punch list #188 row 51;
`stripe_webhook_events` SELECT admits `is_controller()`, `20261109005000_dev_gates_banking_tally_forms.sql`);
a master's deep link with `product=stripe` normalizes to Mercury **By spender**.
The same PR (rows 52–54) gives the controller the **Ledger** tab and its sorting **Configuration** (`isBankingAdmin` in `Banking.tsx`), the **Account nicknames** (`mercury_account_nicknames` insert and update), **Import CSV** and **Manual accounts** (`canAccessBanking` on the page;
`import-manual-transactions` and `manage-manual-account` admit the controller) and the two Accounting switches (`canFlipAutoApprove`;
the two keys' UPDATE admits `is_controller()`).
**Cost batches** and **Sync / Backfill from Mercury** stay a dev's.

**Banking is controller and above since v2.3305** (`20260911183606_banking_controller_and_above`): `is_banking_staff()` is dev / master_technician / controller.
The Banking-only tables (accounting label rules + suggestions, org notes, duplicate dismissals, reconcile runs, card ↔ user links — read whole only by Banking staff;
the office roles see each card charge's holder through the definer read `list_card_charges_window` (v2.4594, `20261005212106_card_charges_window`;
since v2.4611 a card refund, which Mercury files as `kind = 'other'` with the card still on it, counts too — `20261005235207_card_charges_window_refunds`) behind People → Spending and the Tally team queue, as the Team purchases RPCs already showed them for their circle;
its payroll marks keep `has_payroll_access()`, so without it a charge settled by a payroll mark alone is left out, as the Team purchases queue leaves it out), category-tag management (reading the tags widened to `is_office_staff()` in v2.4106, `20260929001119_category_tags_office_read`, so an assistant sees fuel on a job;
editing them stays here), nickname edits and the Accounting-tab RPCs narrow with it;
the shared Mercury tables the Jobs, Tally and AR pages read (drag-sort labels + assignments, attributions, job allocations, supply-house links, AR returned) gate on `is_office_staff()` — the same set as before — and the `mercury_transactions` assistant SELECT stays for the Jobs board's bank-deposit matching.
Both Banking edge functions dropped assistant from `ALLOWED_ROLES`.
(v2.2920, `20260906010000_role_sweep_predicates`, had first aligned the data layer with the shell so the controller stopped opening an assistant shell over data that refused it.)

Mercury **Person** attribution (job splits modal): staff use **`list_users_for_banking_attribution`** (**SECURITY DEFINER**, same dev/master/assistant/controller gate as **`replace_mercury_transaction_splits`**) for the user picker;
**`mercury_transaction_attributions`** may store **`user_id`** or legacy **`person_id`** (not both).
| **Calendar** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Bids** | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ board + RFI / Change Order / Lien Release only, no analytics (v2.3066) | ✅ limited |
| **GC projects** (`/gc`, v2.4832 — GC mode door 1; `canOpenGcProjects` ↔ `gc_office_team()`; the **Trades \| GC** switch on Bids is its door) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Messages** (`/messages`, v2.5446 — residential R2; `canOpenMessages` = `GC_OFFICE_TEAM`, since the spine's tables open to `gc_office_team()` alone; **Messages** in the header is its door; estimators reach it through `estimatorAllowedPaths`; the **Finish switching Messages on** line and card at its top, v2.5712, punch list #140 PR 2, draw for the owner and a dev alone, `isOwnerOrDev`, and only read the eight switches' `app_settings` rows) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Estimates** | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ limited (project-linked super visibility) |
| **Materials** | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ limited |
| **Templates** (`/templates`; the owner since v2.6763, punch list #188 row 70: `workflow_templates` update and delete for `is_master_or_dev()`, `20261109006000_dev_gates_pages_quickfill.sql`; a dev's alone before) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Settings** (the **How fast a change ships** tab, v2.6399: dev · master · assistant · controller · estimator, `canSeeShipPace` = `GC_OFFICE_TEAM`, reading the `app_settings` row `ship_pace_v1` the `ship-pace` cron writes as the service role; a dev's **Read GitHub now** asks `is_dev()` in the function) | ✅ | ✅ limited | ✅ limited | ✅ limited (`/settings` is in `SUBCONTRACTOR_PATHS`; account, appearance, guides, release notes, My Reports) | ✅ limited | ✅ limited | ✅ limited |
| **Map** (`/map`) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Prospects** (`/prospects`) | ✅ | ✅ | ✅ | ❌ | ✅ the Permits tab (v2.6782), the Identify and Decide steps under Jobs since v2.8772, and Overview (v2.8767); the calling deck if `estimator_prospects_access` granted | ❌ | ❌ |
| **Quickfill** (`/quickfill`) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Moneyfill** (`/moneyfill`, v2.1378 — dev, the owner and the controller since v2.6763, punch list #188 row 68, `canOpenMoneyfill`; dev + controller only before; assistants are excluded, `Moneyfill.tsx` redirects them to `/dashboard`) | ✅ | ✅ | ❌ (controller ✅) | ❌ | ❌ | ❌ | ❌ |
| **The Bridge** (`/bridge`, v2.2677 — the owner's and a dev's since v2.6763, punch list #188 row 69, dev only before; `Bridge.tsx` redirects every other role to `/dashboard`; its one table, `bridge_calls` — the week's call on the weakest link, v2.5233, `20261011000000_bridge_calls.sql`, which the page stopped reading and writing in v2.7105 (punch list #334) — is RLS through `is_dev()` and, since `20261109006000_dev_gates_pages_quickfill.sql`, `is_master_or_dev()`, as is the `bridge_weekly_sheet_on_v1` switch with the three write fences; the cash floor, the typed cash on hand and the accounts left out of cash (`bridge_cash_floor_usd_v1`, `bridge_cash_on_hand_v1`, `bridge_cash_accounts_out_v1`) save for the owner too since v2.6964 (`20261112013000_bridge_cash_keys_owner.sql`, insert and update through `is_master_or_dev()`), a dev alone before, and so does the list of what the page leaves out (`bridge_left_out_v1`) since v2.7095 (`20261113050000_bridge_left_out_key_owner.sql`, the same shape); from v2.6864 (`20261110213000_bridge_moves_reach_people.sql`) until v2.7105, when the call came off the page, any signed-in account read the moves of the standing call that carry its own id, and stamped one done, through `bridge_my_moves()` and `bridge_mark_my_move_done()`, two SECURITY DEFINER functions dropped by `20261113100000_drop_bridge_move_functions.sql` (v2.7115)) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **The Scoreboard** (`/scoreboard`, v2.9310, punch list #466: the owner's and a dev's, `canOpenScoreboard` in `scoreboardAccess.ts` through `pageGate`, the one line the Bridge's row of tabs reads to draw its tab since v2.9329, and `Scoreboard.tsx` redirects every other role to `/dashboard`; the page writes nothing, and its one read, `scoreboard_permits`, runs as the caller, so `permits_select` decides the rows) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **A GC's margin report** (`/customers/:id/margin-report`, v2.9362, punch list #485: the owner's and a dev's, `canOpenMarginReport` in `src/lib/gcMargin/marginReportAccess.ts` through `pageGate`, and every other role, the controller included, is sent to `/dashboard`; the **Margin report** press on the company's page, and since v2.9565 on a builder's row in Bids → By builder and in a GC's opened row in GC Review, draws for the same two and nobody else; the page reads `jobs_ledger` with its bills and payments and the Job window's cost sources under their own policies, the figures of the profit band those two roles already read, and it makes no new call on the database and writes nothing; since v2.9553 it takes our own crew's wages on those jobs off both margins, and that line is pay: `fetchGcMarginCrew` asks `has_payroll_access()` first, so of the two roles that open the page a dev and an owner approved for pay see the wages, read under their own policies from `people_crew_jobs`, the recorded hours, `people_pay_config` and `pay_stub_days`, and an owner not approved for pay sees the report with no wage counted and words that say why; since v2.9563 the cost of bidding their work is the same: `fetchGcMarginBids` asks `has_payroll_access()` first, then reads the GC's `bids`, `bid_gcs`, `bids_gc_builders` and `people_crew_bids` under the reader's own policies) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **The Console** (`/console`, v2.9321, punch list #463: the owner's and a dev's, `isOwnerOrDev` through `pageGate`, and `Console.tsx` redirects every other role to `/dashboard`; the page writes nothing, and its reads are Prospects → Overview's own and, since v2.9324 to v2.9341, the Dashboard's, Bids' and Accounts Receivable's own counts for nine lines of the Market, Sales, Build and Collect bands, with *Sign the paper* reading Documents → Agreements' own count since v2.9357 (`countAgreementsWaitingOrThrow` over `agreements_on_file`), each run as the caller, so a step behind a door the caller does not hold on Prospects is words with no count) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Partnerships** (`/partnerships`, v2.1880 — **dev only**; partner deal config per [`PARTNERSHIPS_PLAN.md`](./PARTNERSHIPS_PLAN.md); `Partnerships.tsx` redirects every other role to `/dashboard`; tables are dev-only RLS — partner-facing surfaces read config via SECURITY DEFINER RPCs, never directly) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Checklist** (`/checklist`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Roadmap** (`/roadmap`, v2.2916 — the planner as its own page; `PRIMARY_PATHS` admits it, `canOpenRoadmap` is the door) | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Punch list** (`/punch-list`, v2.3558 — the [to-do board](../to-dos/README.md) loaded from `virtual:punch-list` by [Vite](../vite.config.ts); [`canOpenPunchList`](../src/lib/todos/punchListAccess.ts) is the door, a refused link lands on Today; since v2.9256 its tab in the Bridge's row of tabs is drawn by the same door, and the Bridge's by `isOwnerOrDev`, `src/lib/bridge/sisterPages.ts`) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Partner statement** (`/my-statement`, v2.2157 — the partner's own statement page, the customer portal's sibling on paper; self-gating through the `get_my_partner_*` RPCs: a caller with no live partnership sees a quiet "no partner statement" note. Partners can be sub-like OR `estimator` accounts (Bryan is an estimator), so the path is in the sub-like, estimator, and (v2.2179) primary allowlists; the nav's Statement link (v2.2165, `useIsPartner`) shows only when `get_my_partner_summary` says the caller is a partner; devs reach the same view through Partnerships → "View as …") | ✅ (lens / own) | — | — | ✅ partners only | ✅ partners only | ✅ partners only | — |
| **Tally** (`/tally`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Documents** (`/documents`) | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ (hidden since PR #275 (2026-07-13); restored v2.2181 now that rows are scoped to Account-Man jobs) | ✅ |
| **Accounts Receivable** (`/accounts-receivable`) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Bills sent** (`/bills-sent`, v2.7049 — punch list #327: every bill that left, read from `sent_documents`; `BillsSent.tsx` waits for the role, then sends any role outside `canOpenBillsSent` to `/dashboard`; the set is the table's own readers, `is_office_staff()`, so the controller opens it too; since v2.7053 `bill_send_marks(p_ids)`, a definer read gated by the same `is_office_staff()`, answers each copy's last delivery event from `email_send_log`, whose own policies still keep a bill's row from the assistant and the controller; since v2.7057 **Say how it went…** inserts a `bill_by_hand` row through `sent_documents_insert_staff`, so the four roles that open the page can file it and a training-mode account is refused by the table's fences, and since v2.8564 a dev alone reads **Delete this record…** on a by-hand record of a test bill, through `sent_documents_delete_dev`; since v2.7166 the form's list of ways is `bill_hand_ways`, read and written by the same `is_office_staff()`, deleted by a dev alone (since v2.8561 from **Delete…** under *Taken off*, drawn for a dev alone, for a taken-off test way no bill was recorded with), under the same fences, and since v2.7167 the four roles change it from the form: **＋ Add a way** and **Edit list**; since v2.8333 the page reads the payment rows of the bills on it from `jobs_ledger_payments`, which `is_office_staff()` reads under that table's own SELECT policy, so who has paid and how needs no new rule; since v2.8343 the second view, By day paid, reads the same table by day and asks `get-stripe-payouts` for the next payout, whose own role gate is these four; since v2.8493 it also reads the bank deposits on no bill through Accounts Receivable's own lists, `list_mercury_transactions_for_bank_payments`, `list_unlinked_payments_for_bank_payments` and `list_ar_return_cases`, each of which answers these four roles alone, and draws **Open deposits** to `/accounts-receivable` only for a role `canRoleSeeArBankUnallocatedOrgNudge` lets in) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **In kind** (`/in-kind`, v2.6836 — punch list #301; `InKind.tsx` waits for the role, then sends any role outside `isOfficeRole` to `/dashboard`; its press is in Accounts Receivable's header; tables under *`in_kind_arrangements`* above) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Legal desk** (`/legal-desk`, v2.5894 — punch list #182: the desk as a page; `LegalDeskPage.tsx` waits for the role, then sends any role outside `canManageCollections` to `/dashboard`; `/jobs?tab=stages&legal=…` redirects here) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Lien desk** (`/lien-desk`, v2.6777 — punch list #182: the desk as a page; `LienDeskPage.tsx` waits for the role, then sends any role outside `isStagesOfficeRole` to `/dashboard`; `/jobs?tab=stages&liendesk=…` and `?ownerrecords=` redirect here) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Projects board** (`/projects-board`, v2.6330 — punch list #242; `ProjectsBoard.tsx` waits for the role, then sends any role outside `canSeeProjectsBoard` to `/dashboard`; the **Projects** press beside Forecast shows to the same set; since v2.6352 every role reads one definer read, `list_project_board`, gated by `can_read_project_board()`: hours per person per day and the money as a whole percent, no labor dollar; a day's dollars come only from a payroll viewer's own read, `has_payroll_access()`) | ✅ | ✅ (a dollar on a day if pay-approved) | ✅ (the controller too; the assistant reads hours, no dollar on a day) | ❌ | ❌ | ❌ | ✅ reads the whole board in hours and percents; sets nothing (`canSetExpectedHours` is dev, master, assistant, controller); since v2.7885 his Dashboard's **Projects** bar and his pace card's **All projects** lead him there |
| **Help** (`/help`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **A kept file's link** (`/files/:source/:id`, v2.5363, Messages cut 6, `FileOpen.tsx`: outside the layout, so no path list applies and the file's own read decides; `/files/messages/<id>` reads `message_attachments` and signs our copy on the `message-attachments` bucket under `gc_office_team()`, `/files/drive/<job key>:<Drive file id>` (v2.5467, cut 7d) asks `drive-link`'s office door to `open` it, which admits the office roles, refuses a twin and checks the file is in that job's Drive folder; and anyone else reads *This file is not one you can open.*) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |

Route access for the restricted roles above comes from the per-role allowed-path lists in [`layoutRouteAccess.ts`](../src/lib/layoutRouteAccess.ts) (`SUBCONTRACTOR_PATHS`, `PRIMARY_PATHS`, `SUPERINTENDENT_PATHS`, `estimatorAllowedPaths`);
dev / master_technician / assistant-like (assistant, controller) pass every route.
Since v2.2325 these lists are the single source of truth (Layout's redirect guard, the Dashboard pin-chip filter, and the dev "Pin for someone" validation all call `isPathAllowedForRole`), and every entry matches its root **plus subpaths** (`/estimates` also admits `/estimates/:id`;
the `'/'` entry matches only itself).
Prospects additionally gates per page: staff (dev / master_technician / assistant / controller) or estimator with `estimator_prospects_access` — dev-set in Settings → Active accounts, and guarded against self-granting by `users_guard_privileged_columns` since v2.3628 (the DB gate `user_has_prospects_staff_access()` has matched that list — controller included — since v2.2920);
the **Team** tab further requires per-user `users.team_prospects_access`.
Checklist and Tally feature access still varies by role (see the feature matrices below).

*\* **Map**: **dev**, **master_technician**, **assistant** (and the **controller**, who reads the assistant column), and **estimator** — page **`/map`**;
**[`layoutRouteAccess.ts`](../src/lib/layoutRouteAccess.ts)**, **`Layout.tsx`**: desktop **pin** when `canShowMapNav`;
**narrow** hides pin → **Map** under **gear**;
**`address_geocodes`** RLS: read / insert / update for every signed-in user since **`20260908035852`** (v2.3131 — the Dashboard **Your jobs on a map** card), delete for the five `/map` roles, dev / master_technician / assistant / controller / estimator (**`20270520120000_address_geocodes_estimator_map_access.sql`**;
the controller since **`20260927220000_controller_policies_the_rest.sql`**, v2.3898);
**`address_geocode_misses`** RLS (v2.8473, punch list #408): read / insert / update for every signed-in user, the same reach as `address_geocodes`, and no delete for anyone (**`20261124091500_address_geocode_misses.sql`**);
Since v2.8623 (punch list #443, row 16) a dev alone deletes a miss by hand, through `address_geocode_misses_delete_dev` and the `DELETE` grant (migration `20261126024719`), from the **Kept map addresses** block and only when no record holds its street line.
The four fences still hold a read-only account, a twin and an archived caller back from that delete.
a point saved to `address_geocodes` deletes its miss through the definer trigger `address_geocodes_clears_miss`, and the server stamps `checked_at` on every write;
Edge **`geocode-address-batch`** (primary load chunks, every signed-in role) / **`geocode-one`** (**Review geocodes** Google refresh, Settings default-label, the Edit Job **On the map** line — the five `/map` roles, controller included since v2.4974;
the line itself reads `isPathAllowedForRole(role, '/map')`).
**`court_areas`** (v2.4768, `20261007110000`): read for every signed-in user (the **Precincts** chip, v2.4807), write `is_office_staff()` (dev · master · assistant-like);
the **Court areas** mode and its **Classify now** show to the same cohort (`canDrawCourtAreas`), so an estimator sees the precincts but draws none.
**Subcontractor**, **primary**, and **superintendent** are redirected away from **`/map`** when it is not an allowed route.
The doors into it outside the nav read the same rule, `isPathAllowedForRole(role, '/map')`: Followup → By builder's **Bid map** and the Who's in map's *Open the full map ›* (v2.4897).*

### Redirection Rules

**Subcontractors**: Any page except Dashboard/Calendar/Checklist/Settings/Tally/Help → `/dashboard`.
On those allowed routes, **Task Dispatch**, **Ask estimating** (the purple estimator-request button — titled "Estimator Inbox" before v2.2918), and **Task** (checklist add) in the header behave like other roles that pass [`headerTaskDispatchEstimatorEligible.ts`](../src/lib/headerTaskDispatchEstimatorEligible.ts) (`helpers` matches — see **helpers** section above).

**Estimators**: Any page except Dashboard/**Map**/Materials/Estimates/**Documents**/Bids/**GC projects** (`/gc`, v2.4832)/**Customers**/Calendar/Checklist/Settings/Tally/Help/Prospects (if enabled) → `/bids` (People dropped v2.2920)

**Primary**: Any page except Dashboard/Materials/Estimates/Documents/Jobs/Bids/Calendar/Checklist/Settings/Tally/Help → `/dashboard`;
Jobs shows the Reports tab only (`Jobs.tsx` `primaryTabs`);
Bids shows Bid Board, RFI, Change Order, Lien Release;
Projects and Prospects hidden

**Superintendent**: Any page except Dashboard/Projects/Workflow/Jobs/Dispatch/Bids/Materials/Estimates/**Documents**/Calendar/Checklist/Settings/Tally/Help → `/dashboard`;
Jobs shows Reports, Sub Sheet Ledger;
Bids limits [estimating and Followup views](./BIDS_SYSTEM.md#role-access);
Materials shows Price book and Assembly book;
People and Customers pages blocked

**Assistants**: Can access most pages but see filtered data

### In-page role gates say something (v2.2882, [`roleGate.ts`](../src/lib/roleGate.ts) + [`useRoleGate.ts`](../src/hooks/useRoleGate.ts))

The route guard above bounces silently by design for sub-like roles (J24-F8).
Every **in-page** gate — a tab, a deep-link param, a report a role can't open — follows one convention instead of a silent `setSearchParams(…, { replace: true })`, a flag-gated render branch that returns nothing, or an RPC refusal string rendered verbatim:

1. **Decide through the kernel.**
   `roleGateRedirect({ from, role, surface })` returns `{ to, toTab, landingLabel, toast, quiet }`.
   Add a `RoleGateSurface` (subject + audience + landing) rather than an ad-hoc rewrite;
   the landing is always a same-page tab the role can open.
2. **Say it once, then land.**
   `useRoleGate(role, userId).bounce(surface, from)` toasts `"<subject> is for <audience> — you're on <landing>."` (e.g. *Crew P&L is for the owner — you're on Reports.*), records `ui_nav_clicks` `control = 'role_gate_redirect'` / `target = <refused link>`, and hands back the decision;
   the caller applies its own navigation.
   `quiet` (subcontractor, helpers) lands with no toast — keep it that way.
3. **Refusals from the server read as refusals.**
   A gated report that still reaches an RPC the role can't call renders `roleGateRefusalMessage(error)` → *You don't have access to this report.* for `42501` or a `P0001 … not allowed`, never the PostgREST message.
4. **Gate after access resolves.**
   Flags loaded async (`usePeopleAccess().accessResolved`) start false — a URL gate that reads them on mount bounces a dev's cold deep link.
   Set the tab, let the flag-gated render site wait, gate once resolved.
5. **A page waits for the role before it decides** (v2.5507, `pageGate` in `roleGate.ts`).
   `useAuth`'s `loading` can end before the users row lands (its 4 s watchdog lets a slow role read go;
   since v2.6198 a role read that never reached the server — status 0, or the engine's `TypeError` with no code — is read again every 5 s and never settled as null, so a lost signal keeps the same person's role, name and flags on screen, while another person's session clears them at once), and a null role read as a refusal bounced every hard load of Messages to the Dashboard: a typed link, the reply push's link, the bubble's new tab.
   `pageGate` waits while auth loads and while a signed-in person's role has not landed, opens for a role the page lets in and sends any other away;
   Messages shows *Loading…* while it waits, GC projects and Bridge render nothing, and Map has waited on a null role since v2.833.

Converted so far: Jobs Crew P&L / Team Labor / off-strip tabs (primary, superintendent), Jobs `?stagesMoney=1` + the Weekly money movement modal's load error, People Payroll / Employment / Offsets / Hours, Bids office tabs (superintendent).
The dead `primary` branch in the Accounts Receivable gate is gone (primaries never reach the Pipeline board).
Imitate lands on `roleHomePath(role)`.

---

## Feature Access Matrix

### Dashboard

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| View dashboard | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Your jobs on a map** card (v2.3131, [`DashboardJobsMapCard`](../src/components/dashboard/DashboardJobsMapCard.tsx), above Assigned Jobs): pins for the viewer's team-assigned waiting/working jobs (`list_assigned_jobs_for_dashboard`) plus, for superintendents, waiting/working jobs on their **assigned** projects (`list_superintendent_jobs_for_dashboard`, assigned-only + status since v2.3144) — nothing beyond what those RPCs already return; coordinates from `address_geocodes` (readable by every signed-in user since `20260908035852`) + `geocode-address-batch` (any active account); pin → the role's usual job window (`resolveJobWindowMode`), Directions → Google Maps | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Job Mode** (header gear-menu toggle; replaces top of Dashboard with focused **Leave Report** / **Next Job** card driven by today's `job_schedule_blocks` and the open `clock_sessions` row; per-user `localStorage` — **on by default for subcontractor / helpers, off by default for every other role, explicit off stored as `'0'` (v2.2877, `isJobModeEnabled`)**; on a phone every role but the estimator switches it on the mode row above the header (v2.8332, `modeRowOfferedToRole`), which took the place of the one-time Dashboard card, and past a phone's width, and for the estimator at every width, it is a row of the gear menu's mode list (v2.8373, `gearModesRows`); **[`canLeaveJobFieldReport(role)`](../src/lib/canLeaveJobFieldReport.ts)** gates visibility of the toggle — same predicate as the existing **Leave Report** flows so every role that can file field reports can use Job Mode; **Hand the phone to the customer to sign** on the clocked-in job's card (v2.4159) is narrower — `canHandThePhone(role)`: dev · master · primary · superintendent · estimator; **Message the customer** (v2.5449) is narrower still, primary and helpers only and never a subcontractor, and is on since v2.5505 (the tech's door under Messages); **`RECENT_FEATURES.md`** **v2.545**) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Dispatch Mode → PO tab** (header gear menu → **PO tab** while Dispatch Mode is on; [`dispatchModePoRoleAllowed`](../src/lib/dispatchModePoToggle.ts) admits the roles `insert_material_po_generator_entry` allows; per-device `localStorage`, on by default for assistant-like roles and masters, off for dev; **controller** since v2.5011, the owner's call of 2026-10-09, before which it was the one assistant surface a controller lacked) | ✅ (off by default) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Configure dashboard buttons (Job, Job Labor, Bid, Project, Part, Assembly, New Prospect) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Task Dispatch (**header**: send `dispatch_requests`; optional job/bid reference — recipients are **Dispatch group** members on Dashboard, not the sender) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ask estimating (**header** purple button, `HEADER_ASK_ESTIMATING_LABEL`: send `estimator_requests`; same “send vs inbox” split as Task Dispatch — the office **Estimator Inbox** card is a different surface) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Dispatch inbox (Dashboard, Quickfill, Checklist Review: open requests, mark closed; **`dispatch_group_members`**, **dev** bypass in [`useDispatchInbox`](../src/hooks/useDispatchInbox.ts); narrow card layout **v2.452**; **Customer waiting** rows — Call / Text / Lower priority / Raise priority, v2.3247 — same set: RPCs `set_request_priority` + `log_request_call` are SECURITY INVOKER behind the table's UPDATE policy) | ✅ | ❌ | If in Dispatch group | ❌ | ❌ | ❌ | ❌ |
| Estimator inbox (Dashboard, Checklist Review: open requests, mark closed; **`estimator_group_members`**, **dev** bypass in [`useEstimatorInbox`](../src/hooks/useEstimatorInbox.ts); narrow layout **v2.452**; portal **bid** requests land here as **Customer waiting** rows since v2.3246 — Call / Lower / Raise for the same set, v2.3247) | ✅ | ❌ | If in Estimator group | ❌ | If in Estimator group | ❌ | ❌ |
| My Team (pending clock sessions for assigned members; approve/reject/assign job) | ✅ if leader | ✅ if leader | ✅ if leader | ✅ if leader | ✅ if leader | ✅ if leader | ✅ if leader |
| **My Time** **Edit time** (clock strip): leader **split/replace-day** RPCs — **`can_edit_clock_sessions_for_user`** (**`20260401190823`**) treats **master_technician**, **assistant**, and **superintendent** like the dev team-lead path for **any** target user (broad edit capability on those RPCs) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| NCNS from team **My Time** day editor (clock strip): **`record_ncns_and_reject_sessions_for_day`** rejects all **closed** sessions for that **`work_date`** when any exist, inserts **`attendance_incidents`**; if **no** sessions but assignee has **`job_schedule_blocks`** on that date, inserts incident only (**`scheduled_without_clock`** in **`metadata`**); duplicate NCNS same day rejected; **approved** hours removed from **`people_hours`** when sessions exist; **two-step** UI confirm (payroll + trust) when any session was approved; UI shown for **dev / master / assistant** with clock strip scope only | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Copy day job mix** on Dashboard **Clocked in today** (**Mix** toggle, **`CopyDayJobMixModal`**, **`leader_replace_clock_session_cluster_mixed`**): same strip roles as **My Team / Company** — **dev / master_technician / assistant** only | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Email schedule** (strip **Email schedule** → **`ScheduleDayEmailModal`**): one-off dispatch-blocks email for strip day; any office role may choose **Send to** another user since v2.6758 (punch list #188 row 36, `is_office_staff()` on the insert, `20261109003000_dev_gates_dashboard_checklist.sql`; a dev alone before) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Stale tally staff follow-up** (Dashboard blue banner + modal — same stale/unlinked Mercury rules as personal stale banner; rows limited to users allowed by **`staff_can_view_user_for_tally_followup`**: **dev** any target; **master_technician** self, adopted assistants, or users on **master’s** jobs as team members; **assistant** adopting masters, same-master assistants via **`assistants_share_master`**, or users on **jobs** whose **`master_user_id`** is any master who adopted the assistant; **`list_stale_unlinked_mercury_transactions_for_tally_staff`** / **`replace_mercury_job_splits_for_linked_card_as_staff`** / **`search_jobs_for_tally_mercury_assign_as_user`**) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Unallocated bank deposits** banner (**Dashboard** tally row only; **`canRoleSeeArBankUnallocatedDashboardBanner`**; navigates **`/accounts-receivable`**) — **not** shown to **primary** (their Jobs page is the Reports tab alone, and since v2.7931 the bank payments reads refuse the role) | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Unallocated bank deposits** banner (**Quickfill** **Warnings** when that section is shown; **`canRoleSeeArBankUnallocatedOrgNudge`**; same **`/accounts-receivable`** navigation) — **not** shown to **primary** (**`RECENT_FEATURES`** **v2.494**; Dashboard vs master split **v2.497**) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Money in** bar under the Financials cards (punch list #191, v2.5955, [`DashboardMoneyInStrip`](../src/components/DashboardMoneyInStrip.tsx)): the cards' own gate (`showFinancials`; the assistant column includes controller); its reads are RPCs and tables these roles already read (`list_unlinked_payments_for_bank_payments`, `list_mercury_transactions_for_bank_payments`, `list_ar_return_cases`, `mercury_transactions` SELECT via `is_assistant()`), plus the edge function `get-stripe-payouts`, whose own gate admits dev · master_technician · assistant · controller — not Banking's `is_banking_staff()`; a chip's Banking door shows only to `canAccessBanking` roles | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **My Bids** (Dashboard collapsible; **My Bids (`n`)** after load) | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| Rejected clock sessions (org-wide, review/delete; the Dashboard notice is the pay-approved owner's too since v2.6758, punch list #188 row 33) | ✅ | ✅ If Pay Approved | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Notes to the dev inbox** (Help feedback until v2.7658; it also lists the wrench's notes, punch list #380) on the Teams inbox card and the Checklist review inboxes (`useHelpFeedbackInbox`; the owner or a dev since v2.6758, punch list #188 row 34; `help_feedback` SELECT and UPDATE for `is_master_or_dev()`, `20261109003000_dev_gates_dashboard_checklist.sql`) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **My inbox → Forward** and **Recently completed**, and Checklist → Today's **Forward** and **Upcoming** (office work since v2.6758, punch list #188 row 35, `isOfficeRole`; a dev's alone before; the card's Overdue rows drew **Forward** for every role until v2.7965) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |

**Header vs Dashboard inbox**: **Subcontractor** and **helpers** share the **header** buttons with office roles via [`headerTaskDispatchEstimatorEligible.ts`](../src/lib/headerTaskDispatchEstimatorEligible.ts) but they **do not** see Dashboard inbox cards unless they have a row in **`dispatch_group_members`** / **`estimator_group_members`** (unusual).
Sending does not imply inbox access.

### Calendar

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| **NCNS** on own days: read **`attendance_incidents`** where **`subject_user_id = self`** (Calendar badge / day modal); policy `"Attendance incidents subject select own"` | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| **Salary schedule (green)**: **`scheduled`** chips / modal workday only when **`work_date` > today**; **unpaid time off (`time_off`)** purple chip **all dates** | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| **Recorded time** on Calendar: aggregate own **`clock_sessions`** in visible month (toggle) | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |

### Checklist (`/checklist`)

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| **Roadmap page** (`/roadmap`, v2.2916 — was a dev-only tab here): the header **Roadmap** entry + the page are for `canOpenRoadmap` — the RLS edit set (`is_checklist_tech_tree_staff_or_primary`); off in Task Mode for everyone. Sub-like / estimator / superintendent deep links land on Today with the #29 sentence (`roleGate` surface `roadmap`; helpers quiet). Old `?tab=roadmap` links redirect. The **GOALS** strip lives on this page now (it left Review). | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| Dashboard / Quickfill **"roadmap tasks need a person"** card (`kind: 'roadmap'`, v2.2916) — the office's since v2.6758 (punch list #188 row 37, `canSeeRoadmapNeedsYou`; a dev's alone before, though the page had widened) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Checklist → **History edit mode** and Review's acts for others (mark done, Delete, Edit / Forward, add for a person, and since v2.7697 **See <first name>'s Task Mode**, a look at that person's Today that writes nothing): the owner or a dev since v2.6758 (punch list #188 row 65, `canEditHistory` / `canActForOthers`; a dev's alone before) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Task cost lens** (`canSeeTaskCosts`, Review and the Roadmap; `checklist_item_costs` RLS): dev, controller and, since v2.6758 (punch list #188 row 66, `20261109003000_dev_gates_dashboard_checklist.sql`), the owner — not `has_payroll_access()` | ✅ | ✅ | ❌ (controller ✅) | ❌ | ❌ | ❌ | ❌ |
| **Roadmap** tab (tech tree): **see** a roadmap row (`can_select_checklist_tech_tree_roadmap`) | ✅ all | ✅ all | ✅ all | ✅ if member **or task assignee** | ✅ if member **or task assignee** | ✅ all | ✅ if member **or task assignee** |
| **Roadmap**: **create** roadmap, **delete** roadmap | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Roadmap**: **edit graph** (groups/tasks/edges) — `can_edit_checklist_tech_tree_structure_for_roadmap` | ✅ | ✅ | ✅ | ✅ if **editor** | ✅ if **editor** | ✅ | ✅ if **editor** |
| **Roadmap**: **Members** modal — add/remove, **viewer** / **editor** (`can_manage_checklist_tech_tree_roadmap_members`) | ✅ | ✅ | ✅ | ✅ if **editor** | ✅ if **editor** | ✅ | ✅ if **editor** |
| Header **Task** (global modal — add checklist item + assignees + instances on allowed routes) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |

**v2.2261** (`20260825001101_roadmap_read_for_task_assignees.sql`): being an **assignee of any task** in a roadmap now also grants **select** on its structure (roadmaps/members/groups/tasks/edges) — powers the stage-context chip on field roles’ task cards.
Read-only;
edit capabilities unchanged.

**RLS notes** (v2.408, [`20270427120000_checklist_tech_tree_multi_roadmap.sql`](../supabase/archive/migrations-pre-baseline/20270427120000_checklist_tech_tree_multi_roadmap.sql)): **Dev**, **master_technician**, **assistant**, and **primary** bypass membership for **select** and **structure** (see all roadmaps).
**Subcontractor**, **estimator**, **superintendent** (and anyone not in that bypass set) need a row in **`checklist_tech_tree_roadmap_members`** for each roadmap they can open.
Migration backfill adds **viewer** on the **Default** roadmap for all non-archived users, so everyone typically retains access to that graph;
additional named roadmaps are visible only to bypass roles or invited members.

**Task modal CHECKLIST RLS** ([`20270519120000_subcontractor_helpers_estimator_checklist_task_definitions.sql`](../supabase/archive/migrations-pre-baseline/20270519120000_subcontractor_helpers_estimator_checklist_task_definitions.sql)): **`can_define_task_style_checklist_items()`** allows **subcontractor**, **helpers**, and **estimator** to insert/update/delete checklist definitions only when **`created_by_user_id = auth.uid()`** (and related assignee/instance rows for those items);
staff paths still use **`is_dev_or_master_or_assistant()`** unchanged.
[**`20260501205038_fix_checklist_items_rls_recursion.sql`](../supabase/archive/migrations-pre-baseline/20260501205038_fix_checklist_items_rls_recursion.sql)** adds **`checklist_item_created_by_auth_user(uuid)`** and **`checklist_instance_parent_item_created_by_auth_user(uuid)`** (**`SECURITY DEFINER`**, **`SET row_security = off`**) so junction/instance policies do not query **`checklist_items`** under RLS recursively (**RECENT_FEATURES.md** v2.450).

### Quickfill (`/quickfill`)

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| **Schedule** section — read-only per-user day row (**`DispatchAddBlockTimeRange`**, same window as Add schedule block); roster + **`job_schedule_blocks`** for selected **`work_date`**; link to **`/schedule-dispatch`** with **`week`**, optional **`day`** / **`jobId`**; **`quickfill_section_marks.section_id` = `schedule`** (shown only for **dev**, **master_technician**, **assistant**, **superintendent** — same gate as **`sectionWouldRenderOnPage`** in **`Quickfill.tsx`**) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| **Prospects** — active prospect warmth counts (0–3 and 4+); **Open Prospects** to **`/prospects?tab=prospect-list`**. **Team (last 30 days)** for **dev** / **master_technician** / **assistant** — **line chart** (**`recharts`**, **Y** = **Marked + Updated** per day; same data as **Prospects → Team**, which stays **per-day tables**). Shown when **`canAccessProspects`** in **`Quickfill.tsx`**. **Estimator** only when **Settings** grants **`estimator_prospects_access`** (warmth + CTA; no Team sub-block) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **Missing job info** (`no-customer-stages`) — **[`useQuickfillStagesJobsWithoutCustomer`](../src/hooks/useQuickfillStagesJobsWithoutCustomer.ts)**; **Open list** (no linked customer) + **No customer pictures** (**working**, empty **`job_pictures_link`**); **union** metric; same empty–Stages-search rules as **Jobs → Stages** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Property kinds** (`property-kinds`, v2.4727) — **[`useQuickfillPropertyKinds`](../src/hooks/useQuickfillPropertyKinds.ts)**; one row per unpaid property with no kind (Waiting → Collections, never paid); the pick is the Pipeline badge's write (**`savePropertyKind`** / **`linkJobPropertyAndSaveKind`**) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Percent complete** (`percent-complete`, v2.5764) — **[`useQuickfillPercentComplete`](../src/hooks/useQuickfillPercentComplete.ts)**; one card per open job whose ticked stages or paid money disagree with its % done; **Save** is the Pipeline box's write (a `jobs_ledger_thread_notes` row + `jobs_ledger.pct_complete`, the row's own policies); **Dismiss for one week** writes **`quickfill_item_snoozes`** (select / insert / update / delete for **`is_dev_or_master_or_assistant()`**, the section marks' gate) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Difficult people** — **`quickfill_difficult_people_items`** (template) **`quickfill_difficult_people_daily_checks`** (**`work_date`** + **`item_id`**, company calendar): the office (dev, master_technician, assistant-like) **adds** / **edits** / **deletes** template rows since v2.6763 (punch list #188 row 67, `canEditTemplate`, `is_office_staff()` policies in `20261109006000_dev_gates_pages_quickfill.sql`; dev only before); **master_technician** / **assistant** **SELECT** + **INSERT**/**DELETE** on daily checks (check/uncheck today). **Section** **`difficult-people`** visible only for **dev** / **master_technician** / **assistant** (not **estimator**). | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Unassigned field time** (`quickfill_section_marks.section_id` = `unassigned-field-time`, **v2.537**; **v2.3051** a count card per company week linking to Jobs → Team `?teamWeek=&teamExceptions=1` — the day list and per-row day audit are gone) — per (person, work_date) cells where paid field-type time has no crew attribution; mirrors **`derivePersonTeamSummary`** math (`fieldHours = max(0, dayHoursRaw − overheadOnDay)`, subtract crew + sub-labor). **`sectionWouldRenderOnPage`** gate in **[`Quickfill.tsx`](../src/pages/Quickfill.tsx)** + in-component gate in **[`QuickfillUnassignedFieldTimeSection.tsx`](../src/components/quickfill/QuickfillUnassignedFieldTimeSection.tsx)** (dev / assistant / **master_technician** must also be in **`pay_approved_masters`** — same as Hours / Pay). Reads **`people_pay_config`**, **`people_hours`**, **`people_crew_jobs`** + **`people_crew_bids`**, approved-closed **`clock_sessions`** (in window) + **`overhead_office_job_ledger_id_v1`** (**`app_settings`**); writes via existing **`PeopleHoursDayAuditModal`** (crew assignments + **`approve_clock_sessions`**). No new RLS / RPCs. | ✅ | ✅ (when in **`pay_approved_masters`**) | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Office Arriving** / **Office Leaving** — checklist templates in **`app_settings`** (**`quickfill_office_arriving_items`** / **`quickfill_office_leaving_items`**; edited by the office since v2.6763, punch list #188 row 67, key-scoped `is_office_staff()` policies; a dev alone before). **Arriving** checkboxes: **`quickfill_office_arriving_daily_checks`** (**`item_id`** text + **`work_date`**, company calendar; **INSERT**/**DELETE** for **`is_dev_or_master_or_assistant()`**, **INSERT** **`checked_by = auth.uid()`**). **Leaving** done state: **`quickfill_office_leaving_done`** JSON only (**`app_settings` UPDATE** policy allows that key, not **`quickfill_office_arriving_done`**). **Realtime** on **`quickfill_office_arriving_daily_checks`** where enabled. | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Assistant Dailys** (v2.2285) — shared any-assistant daily duties (moved from one assistant's personal recurring checklist). Template in **`app_settings.quickfill_assistant_dailys_items`** (edited by the office since v2.6763, punch list #188 row 67, a key-scoped `is_office_staff()` policy; dev-edited before); checks in **`quickfill_assistant_dailys_daily_checks`** (**`item_id`** text + **`work_date`**, company calendar; one shared check per item per day, **`checked_by`** records who; **SELECT**/**INSERT**/**DELETE** for **`is_dev_or_master_or_assistant()`**, **INSERT** **`checked_by = auth.uid()`**). Not in the realtime publication — refreshes on visibilitychange. Since v2.5884 (punch list #180) a box a dev marks `reads` is satisfied by a sibling station's `quickfill_section_marks` row today, or lists `user_time_off` for the next 14 days: that table's **SELECT** shows every row to a dev, an assistant and a pay-approved master and only their own to anyone else, so the station reads it for those roles and tells another role to ask, then tick. Section visible for **dev** / **master_technician** / **assistant** / **controller**. | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Email**, **Messages** (the Texts station until v2.6098, folded into Messages; its lanes read for `canOpenMessages`, anyone else keeps the note alone) — textarea + mark with note history (the **Physical inbox** left this shape in v2.5818, see the deck's row below); **mark** / **`quickfill_section_marks`** **UPSERT**: dev / master / assistant only (**RLS**). **Physical inbox** inline Task / Task Dispatch / Estimator buttons use the same role gates as [`Layout.tsx`](../src/components/Layout.tsx); subcontractor/helpers do not reach this surface because **`/quickfill`** is not an allowed path | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Physical inbox papers** (`office_inbox_papers`, v2.5815, punch list #158) — the clarify deck's rows: one per paper in the tray, its state, the press that took it off the deck and the task or request it made; select / insert / update / delete for **`is_dev_or_master_or_assistant()`**, the section marks' gate the deck (v2.5818) reads and writes them through `useOfficeInboxPapers`; its Task and Ask doors keep the header's own role gates | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |

### Settings (selected)

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| **Most recent emails sent** (Settings → Notifications, v2.1338): org-wide outbound email log (`email_send_log`, SELECT for `is_dev()` and, since v2.6762 — punch list #188 row 31, `20261109005500_dev_gates_settings_doors.sql` — `is_master_or_dev()`; fed by `resend-webhook` + dev-triggered `sync-resend-emails`; since v2.2888 the GC Review cohort — master, assistant/controller, primary — may read the two GC-statement `email_type`s only, for GC Review's per-GC "What went out" list, not this page) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Training** (`?tab=settings-training`, v2.5569; the owner since v2.6762, punch list #188 row 6: `training_courses` insert, update and delete for `is_master_or_dev()`), **Usage** (`?tab=settings-usage`, v2.2342; the owner since v2.6762, row 7: the four `usage_*` readouts restated with `is_master_or_dev()`) and **Company documents** ⚙ manage on Settings → Company and Documents → Company (v2.941; the owner since v2.6762, row 16: `company_documents` insert, update and delete for `is_master_or_dev()`, `canManage` on the section) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **People → Scoreboard** (`?tab=scoreboard`; the owner or a dev since v2.6757, punch list #188 row 3, `canSeeScoreboardTab`, with the controller and a pay-approved leader as punch list #234 left it; **People → Scores**, `?tab=scores`, v2.7325, behind the same gate) and **Users → Tags** (the switch and the tag org panel; the owner or a dev since v2.6757, row 57, `canUseUsersTags`; `user_tag_org` admits `is_master_or_dev()`, `20261109002500_dev_gates_people_page.sql`) | ✅ | ✅ | ❌ (the Scoreboard ✅ for the controller) | ❌ | ❌ | ❌ | ❌ |
| **People & teams** (`?tab=settings-people`; the office's tab since v2.6755, punch list #188 rows 8–13 and 22; `isOfficeRole` in `doorRoles.ts`): the owner holds **Quick time add**, **Typed hours: a second person approves**, the **Task Dispatch** and **Estimator Inbox** groups, **Assistant hours visibility**, **Bulk hours alert**, **Team review cadence** and the **Find duplicates…** pointer (`is_master_or_dev()` on the nine `app_settings` keys and the two group tables, `20261109001000_dev_gates_people_tab.sql`), and since v2.8013 **Paper reminders by email** (`person_paper_reminders_v1`, one update policy for `is_master_or_dev()`, `20261120133000_person_paper_reminders.sql`); the office holds **Additional People** (edit and delete a person with no login, `is_office_staff()` where `account_user_id IS NULL`); the controller holds the **Sub portal pay schedule** (row 22, `sub_pay_run_day` and `sub_pay_explainer` for `is_dev() OR is_controller()`); **Pay Approved Leaders** (the `check_show_in_hours_dev_only` trigger), **Role visibility**, the team feedback block and **Themes on the record** stay a dev's (rows 86, 87, 102). | ✅ | ✅ | ✅ (controller too; the pay schedule is the controller's alone) | ❌ | ❌ | ❌ | ❌ |
| **Jobs, bills and liens — who sees which card** (since v2.6756, punch list #188 rows 19–21, 23–26; `jobsBillingGroups.ts` mounts each card for its audience, the key-scoped policies in `20261109002000_dev_gates_jobs_billing.sql`): the owner — **Hide the HCP field** (19), **Default labor rate** and **Turnaway Trip Charges** (20), **Collections law firms** (26, with the Legal desk's **Firms…**); the office — **Manage developments**, **Job address city line breaks**, **Property county suggestions** (21); the controller — **Physical invoice: company on PDF**, the two **footer presets**, **Bill Customer memo presets** (24), **Uncollectible: the accountant's list** (23) and, under Data & recovery, **HCP reconcile** (25; the tab opens to the controller for that card alone). A dev alone keeps **Company owner account** and **Re-assign jobs** (88), **Rates charged by crew**, **Markup on materials** and **Docsmit** (90), and since v2.7888 **Trips**, how far is far. | ✅ | ✅ (his cards) | ✅ (the office's cards; the controller the books' too) | ❌ | ❌ | ❌ | ❌ |
| **Bids & materials — who sees which block** (since v2.6764, punch list #188 rows 27–29; the tab opens to dev · estimator · master_technician): the estimators with a dev — **Prospect copy**, **Line item catalog**, **Takeoff, Labor, and Price Book Names**, **Counts quick-add names** and **Bid cover letter defaults** (row 27; the prospect copy and cover letter keys take `is_dev() OR is_estimator()`, `counts_fixture_groups` and `counts_fixture_group_items` the estimator's writes, `20261109006500_dev_gates_bids_catalogs.sql`; the catalog RPC and `fixture_types` admitted the estimator already); the owner with a dev — **Estimate customer experience defaults**, **Public estimate terms** (row 28) and the **Bid Board value rule** (row 29), keys for `is_master_or_dev()`; a dev alone — **Service types** (row 89) and the part and assembly type deletes (row 76). | ✅ | ✅ (his blocks) | ❌ | ❌ | ✅ (the estimators' blocks) | ❌ | ❌ |
| **Bids → Estimators → cost mode** and the board health's **estimator labor** (since v2.6764, punch list #188 row 63, `isOwnerOrDev`; a dev's before) and the **Lost summary's labor** (owner or dev already) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **What customers see** (`#settings-what-customers-see`, v2.2758; office since v2.3507): every page and email anyone outside the company gets, rendered with sample data; sample tokens are anon-reachable fixtures, nothing there writes, so training-mode users see it too. `canSeeWhatCustomersSee` in `settingsGroups.ts` is the one gate (tab list + render). | ✅ | ✅ | ✅ (controller too) | ❌ | ❌ | ❌ | ❌ |
| **What the team sees** (`#settings-what-the-team-sees`, v2.4142): every email a user could get, as one person's week — samples built in the browser, the digests' real previews over live rows. The owner or a dev since v2.6753 (punch list #188 row 4; the open call of v2.4142 answered); **What everyone sees**, which shared the block, stays a dev's. | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Emails & reports** (`?tab=settings-emails`, v2.1321; the owner since v2.6753, punch list #188 row 5): the streams' recipient lists, the report schedules' on/off and their recipients, the two signed-agreement switches. The streams' seven `app_settings` keys, `recurring_job_report_schedules` and its recipients, and `get_global_email_schedule()` admit `is_master_or_dev()` (`20261109000500_dev_gates_settings_tabs.sql`); `isOwnerOrDev` in `doorRoles.ts`. | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Company → Office address** (v2.2088; the owner since v2.6753, #188 row 14): `app_settings.office_address_v1`, insert, update and delete for `is_master_or_dev()` (`20261109000500`). | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Company → Our names on plumbing permits** (v2.6959, punch list #307): the names a city lists that are us, `app_settings.permit_our_names_v1`, insert and update for `is_master_or_dev()` (`20261112003000_permit_our_names_policy.sql`; `isOwnerOrDev` mounts the card). Everyone signed in reads the row, and the permit lines that use it show to `canResearchPermits` roles alone. | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Company → The company on our secrecy papers** (v2.9081, punch list #457, step 2): the company's legal name and who a secrecy paper from outside the company goes to first, `app_settings.secrecy_company_legal_name_v1` and `secrecy_outside_paper_goes_to_v1`, insert and update for `is_master_or_dev()` (`20261130170707_secrecy_company_paper_values.sql`; `canSetCompanyPaperValues` draws the presses). The card is mounted for the office's four roles (`canReadCompanyPaperValues`), and an assistant and the controller read the two values with no press. | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Company → Map default view** (v2.2088; the office since v2.6753, #188 row 15): `app_settings.map_default_view_v1`, insert, update and delete for `is_office_staff()` (`20261109000500`); `isOfficeRole` in `doorRoles.ts`. | ✅ | ✅ | ✅ (controller too) | ❌ | ❌ | ❌ | ❌ |
| **Your account → Everyone's salaried workday** (the pointer to People → Users → Pay, v2.3705; the owner since v2.6753, #188 row 17) | ✅ | ✅ | ❌ (a salaried assistant sees their own workday only) | ❌ | ❌ | ❌ | ❌ |
| **Your account → Your card and footer** (v2.6943, punch list #313): a person's own email footer and business card, with their photo. The card shows for every role but a subcontractor. The writes are the database's call (`20261111200000_person_card_facts.sql`): a person their own row and photo folder, the office anyone's | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| **People & teams → Card and footer looks** (v2.6951, punch list #313): which looks of the card and the footer the team is offered, and the default, and under them which sizes of the card (v2.6956). Two `app_settings` rows, `card_looks_v1` and `card_sizes_v1`; any signed-in person reads them, and the owner or a dev writes them since v2.7139: insert and update for `is_master_or_dev()` on the two keys (`20261113130000_card_looks_keys_owner.sql`), and `approvesCardLooks` (`lib/brandKit/access.ts`, `isOwnerOrDev`) mounts the card and gates its Settings search row; a dev alone before, on both sides. A person's own picks (`users.card_look`, `20261111220000_card_looks.sql`; `users.card_size`, `20261111230000_card_sizes.sql`) are written like the card's other facts: by the person, and by the office for a teammate | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Your dashboard → pin money cards for others** (Billed, Internal team labor, Supply houses AP, Sub labor due, `#settings-page-pins`; the owner since v2.6753, #188 row 18) and the pin bar's **Pin for someone** (v2.2325; the owner since v2.6753, #188 row 32): `user_pinned_tabs` any-row select, insert and delete for `is_master_or_dev()` beside the dev's three (`20261109000500`). | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Dev doors** (`/settings?tab=settings-dev-doors`, v2.5882): the card *Only devs and the controller see these* — every door that opens only to a dev, to a dev and the controller, or to the owner or a dev, each a link with who may open it beside it and one line of what it is. The list is `src/lib/settings/devDoors.ts`; its test holds every link to a route and every row to a gate still in the code. Read-only, it changes no gate. The audit with a gate / role / confirm recommendation per door is punch list #188 (`to-dos/dev-gates/README.md`), which also lists the gates this doc does not record. Dev-only in `settingsGroups.ts`. | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Difficulty criteria** (`/settings?tab=settings-difficulty-criteria`, v2.7275, punch list #357): the scales a GC is rated on, their rungs and sentences, as versions — `difficulty_criteria_versions`: every signed-in role reads (the GC's card, the Workbench and the master's sheet read the published version from PR 2), `is_dev()` inserts, updates and deletes; the guard refuses a change to a published row. Dev-only in `settingsGroups.ts`. | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **How they are to work with** (the GC's difficulty rating on `/customers/:id`, v2.7279, punch list #357): `gc_difficulty_ratings` — every signed-in role reads (the chip on the Bid Board and the Workbench), `gc_difficulty_can_rate()` inserts since v2.7468 (`is_office_staff()` before; a rating is written once, never updated), `is_dev()` deletes; the card draws for `isOfficeRole` and the estimator, the save for whoever the published price list's `raters` name, one answer in the client (`difficultyCanRate`, v2.7301) and in the database (`gc_difficulty_can_rate()`): a dev always, an assistant and a controller under `office`, the owner under `master`, an estimator under `estimator`, nobody else; version 2 names all three (version 1 named the office and the masters). The training, twin and archived fences still refuse the row. | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| **The master's sheet and the ask at the end of a job** (Bid Board → the GC's chip or **Rate them**, and a job's window, v2.7358, punch list #357): the sheet is the card's rating through the same gates and `difficultyCanRate`; `gc_difficulty_asks` — a person reads and inserts their own rows (the rating that answered the ask, or *Not now*), `is_office_staff()` reads all, `is_dev()` deletes; `gc_difficulty_open_asks()` is `SECURITY INVOKER` and returns the jobs the caller is the master on (a dev: ZZ test customers too), so only the owner role and a dev are ever asked, and since v2.7468 the ask draws only while `difficultyCanRate` lets them rate. | ✅ | ✅ | the sheet | ❌ | the sheet | ❌ | ❌ |
| **The site, picked on a bid** (Bids → Pricing under the difficulty chip, and *On this bid* on the master's sheet, v2.7360, punch list #357): `bid_difficulty_picks` — every signed-in role reads, `is_bid_pricing_user()` inserts and updates (the guard holds each pick to a bid-scope scale's rung under a published version), `is_dev()` deletes. **What the rating did** on `/customers/:id` draws with the rating's card; the hours on the jobs are read for `isOfficeRole` only. | ✅ | ✅ | ✅ | ❌ | ✅ (no job hours) | ❌ | ❌ |
| **Pricing rules** (a bid's Workbench on Bids → Pricing through `PricingRulesDoor` since v2.8775; on the Bid Board's tools row from v2.7301 to v2.8781, with the same window and the same gates; punch list #357): `difficulty_price_versions`, what a GC's points cost on a bid, versioned — every signed-in role reads (the GC card's rater gate and Paying rule, the Workbench's lines), `is_master_or_dev() OR is_controller()` inserts, updates and deletes; the guard refuses a change to a published row; the sheet edits for `difficultyCanEditPrice` (dev, owner, controller), reads for the rest of the board. **`bid_difficulty`** (the lines a bid was priced with): every signed-in role reads, `is_bid_pricing_user()` writes — whoever may price the bid; `stamp_bid_priced_margin` takes the difficulty cost and, since v2.7370, keeps the count of the bid's labor rows and of those with hours beside the margin (`bids.priced_labor_rows_total`, `priced_labor_rows_with_hours`; its arguments unchanged). Since v2.7361 the sheet also holds **The score's target** (People → Review → Scores, above). | ✅ | ✅ | read (the controller ✅) | ❌ | read | ❌ | read |
| **What everyone sees** (`#settings-what-everyone-sees`, v2.5963, punch list #194): every screen of the app, as every role and in every state, drawn by the real app in sealed frames on an invented company. The sealed frames hold no real session and send nothing to the database; the **Who, outside** frames (v2.5970) are unsealed, the customer's pages answering from their sample tokens through the real functions, as What customers see's do; the tab itself writes nothing; dev only, as the owner asked. | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Contracts & terms** (`#settings-contracts`): every contract text a customer accepts or signs and every notice they receive — since v2.4108 an index of rows that open into cards. Same gate as What customers see (`canSeeWhatCustomersSee`); *Read it as the customer sees it* (v2.4098) opens the same anon-reachable sample fixtures What customers see does, so nothing there writes. The tab reads `app_settings` and the customer documents of the Contract Book and writes nothing itself; a Book document's **Edit the wording** saves through `update_contract_book_entry` (its own role gate), and each door to an editor on another tab opens for the audience that editor is mounted for (`settingsDoorOpens` in `customerContractCatalog.ts`, v2.6803): the estimate's terms and defaults for the owner, the bid cover letter for the estimators, invoice footers for the controller, test reports for the office, a dev for all — everyone else reads who edits it. The wording's history (`contract_text_versions`) is read by the same three roles and written by triggers only; a review (`contract_text_reviews`) is marked by the same three and removed by whoever marked it, or a dev. | ✅ | ✅ | ✅ (controller too) | ❌ | ❌ | ❌ | ❌ |
| **A removed paper's kept record** (`person_contract_documents_removed`, v2.8981): a copy of a paper that was sent or signed and then taken back or deleted, with its words, who it went to and its days. **SELECT** for the four roles marked here, narrower than the copies' own read (payroll access and an estimator on an outside company's paper do not read a removed copy); written by a trigger on the delete and by no client. A copy's `applied_text_version_id` is set by a trigger too. | ✅ | ✅ | ✅ (controller too) | ❌ | ❌ | ❌ | ❌ |
| Team leads (leader → member links) — **retired v2.3616**, dropped v2.5088; My Team's roster is the crew the viewer supervised this week, approve controls for dev / pay-approved masters / the office only | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Job Book** (`job_book_entries`): **SELECT** all **authenticated** (e.g. **Collect Payment** Step 1 catalog); **INSERT/UPDATE/DELETE** **dev** / **master_technician** / **assistant** only (**Settings → Job Book**) | ✅ | ✅ | ✅ | ✅ read | ✅ read | ✅ read | ✅ read |
| **People → Contracts, Delete on a person's paper** (v2.8984): a paper never sent and one that waits, for whoever could delete there before (`canDeletePeopleContracts`). A signed or a received paper has no Delete for anyone: the screen keeps it. | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

### Customer Management

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| View customers | ✅ All | ✅ Own | ✅ Adopted | ❌ | ✅ `/customers` + Bids | ❌ | ❌ |
| Create customers | ✅ | ✅ | ✅ Must select master | ❌ | ✅ Bids modal + Customers page | ❌ | ✅ Via Bids modal |
| Edit customers | ✅ | ✅ Own | ✅ Adopted | ❌ | ✅ Basic fields only | ❌ | ❌ |
| Delete customers | ✅ | ✅ Own | ❌ | ❌ | ❌ | ❌ | ❌ |
| Change customer owner | ✅ | ✅ Own | ❌ | ❌ | ❌ | ❌ | ❌ |
| Merge two customers | ✅ | ✅ | ✅ Both customers have an owner | ❌ | ❌ | ❌ | ❌ |
| Quick Fill | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |

**Merge two customers** is the database's rule, not the screen's alone.
`merge_customers` and `preview_merge_customers` are SECURITY DEFINER and carry no role test in their own lines: each calls `assert_caller_can_merge_customer_pair` once it holds the two rows.
That function lets a dev or a leader through, lets an assistant or a controller through when both customers have an owner (`master_user_id`), and answers everyone else *Not allowed to merge customers*;
the Edit Customer window shows the press to the same four roles (`showMergeUi` in `EditCustomerForm.tsx`).
A caller in training mode is stopped at the merge's first write by the read-only statement trigger, a digital twin is an estimator and is refused by role, and an archived caller's request never reaches the function.
The `merge-customers` bed holds the refusals: nobody signed out, an estimator, and an assistant in training mode.

### Project Management

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| View projects | ✅ All | ✅ Own | ✅ Adopted | ❌ | ❌ | ❌ | ✅ Assigned only |
| Create projects | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Edit projects | ✅ | ✅ Own | ✅ Adopted | ❌ | ❌ | ❌ | ❌ |
| Delete projects | ✅ | ✅ Own | ❌ | ❌ | ❌ | ❌ | ❌ |
| View stage summary | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |

### People Management

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| **Users → a row's menu → Card and footer…, and Cards and footers** (v2.6943, punch list #313): a teammate's business card and email footer, with their photo, and the whole team at once. Shown to the roles that open *Edit name, title & phone*; the database lets the same roles write a teammate's row and photo folder (`is_office_staff()`), a controller among them | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| View people (own + shared) | ✅ All | ✅ Own + shared | ✅ Own + shared | ❌ | ❌ | ❌ | ❌ (Workflow roster only) |
| Create people | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Edit/delete people | ✅ | ✅ Own | ✅ Own | ❌ | ❌ | ❌ | ❌ |
| Jobs — Labor tab: Add jobs | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Jobs — Sub Sheet Ledger: View jobs | ✅ | ✅ Own + shared | ✅ Own + shared | ❌ | ❌ | ❌ | ✅ Adopted |
| Jobs — Sub Sheet Ledger: Edit/delete jobs | ✅ | ✅ Own | ✅ Own | ❌ | ❌ | ❌ | ❌ |
| Hours tab (timesheet; Review Hours, pay config, Due by Team, teams — former Pay merged — see `PROJECT_DOCUMENTATION.md` §5) | ✅ | ✅ If Pay Approved | ✅ (hours/rosters, no wage data) | ❌ | ❌ | ❌ | ❌ |
| Payroll tab (ledger, generators, print; view in bulk modal; Draft Payroll drilldown/print v2.514; the **Balances** and **Payments** views beside the pay run are the controller's and a dev's since v2.6757, punch list #188 row 55, `canSeePayrollViews` — a dev's alone before) | ✅ | ✅ If Pay Approved (the pay run only) | ❌ (v2.660 — UI **and** DB: pay-stub family is `has_payroll_access()` only; the controller ✅ with the two views) | ❌ | ❌ | ❌ | ❌ |
| Vehicles tab (fleet board, ledger, odometer, hand-offs, service log, problem reports — v2.1644–48; the machines board above the trucks since v2.6557, punch list #270; **Check-in settings** and **Wheels** are the owner's and a dev's since v2.6757, punch list #188 row 59, `canSetFleetRules`, with `vehicle_checkin_settings_v1` for `is_master_or_dev()` — a dev's alone before) | ✅ | ✅ If Pay Approved | ✅ (v2.1650 — split off the pay gate) | ❌ | ❌ | ❌ | ❌ |
| Housing tab (units CRUD, weekly rent/utilities/insurance, possessions) | ✅ | ✅ If Pay Approved | ❌ (tab hidden — see note below) | ❌ | ❌ | ❌ | ❌ |
| Offsets tab (backcharges, damages, apply to pay stub) | ✅ | ✅ If Pay Approved | ❌ (v2.660 — UI **and** DB: `person_offsets` is `has_payroll_access()` only) | ❌ | ❌ | ❌ | ❌ |
| Licenses tab (license type, note, date of expiry per person; since v2.6424 the expired ones first with the days since, then the thirty-day strip; since v2.6630 the morning sweep `license_expiry_notices_sweep()` files the Dispatch notice for every license inside the window a Save never asked about, runnable with no session or by a dev, anyone else refused in words; since v2.6626 `license_targets` — one row a person and trade: the class worked toward, the board's number, the hours before the clock and their source — is read by the row's own teammate or the Licenses audience and written by the audience alone, under the four fences, `20261107050000`) | ✅ | ✅ If Pay Approved | ✅ | ❌ | ❌ | ❌ | ❌ |
| Licenses tab — **Hours log** (per-person approved hours by job + board CSV, v2.767): `SECURITY DEFINER` RPC **`list_user_license_hours_log`** gates dev / assistant-like / Pay-Approved master and raises otherwise (never silently partial); hours only, no wages. The **logbook** (`/logbook/:userId`, v2.6472) opens for the same audience (`canAccessLicenses`) over the same RPC. Its **Edit** and **Add a license** (v2.6473) write `person_licenses` under the tab's own policy, so they reach no one the Licenses tab does not | ✅ | ✅ If Pay Approved | ✅ | ❌ | ❌ | ❌ | ❌ |
| **My logbook** (`/my-logbook`, v2.6483): a teammate's own logbook once the Licenses audience pressed **Show … this logbook** (`logbook_shares`, written by that audience only); read through `my_logbook()` on `auth.uid()` alone, NULL until shown; no license edits. The path is on every restricted role's list in [`layoutRouteAccess.ts`](../src/lib/layoutRouteAccess.ts) since v2.6502 (before it, Layout's guard bounced a helper, primary, superintendent or estimator home), and the phone dock's More sheet lists it as the gear menu does | ✅ If shown | ✅ If shown | ✅ If shown | ✅ If shown | ✅ If shown | ✅ If shown | ✅ If shown |
| **Where the app knows I was** on `/my-logbook` (v2.9669): the signed-in person's own clock presses with the place each kept, read from their own `clock_sessions` rows under the table's row policy, shown or not, and never drawn on a teammate's `/logbook/:userId` | ✅ Own | ✅ Own | ✅ Own | ✅ Own | ✅ Own | ✅ Own | ✅ Own |
| **Hours statements** (the job window's Documents tab and the person's desk Hours, v2.6097, punch list #212): the window, Save a draft and Print; since v2.6411 Send for signature…, Sign here now, File a signed scan… and Open the signed PDF, and since v2.6413 the Legal desk's Evidence tab (Ask <name>…, Add to evidence); payroll data, a dev's and the controller's alone since v2.6450 (`can_touch_hours_statement`), the section tagged *Controllers and devs only*; since v2.6661 a sheet paper's **Company** field writes `hours_statements.labor_company`, so a sub's attestation names their company | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Statements of charges** (the job window's Documents tab, v2.6447, punch list #254): the window, Save the statement and Print, Print and Open on a row; the customer copy carries no pay, but the gate is the hours statement's (`can_touch_hours_statement(false)`: a dev or the controller) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **The standings every charge reader shares** (`charge_standings()`, v2.6490, punch list #254): every login's Charged as, people who left included, for the Job Summary's Charges and Premium columns, the Charges window and the charged hours statement; `is_dev() OR has_payroll_access()`, refused otherwise | ✅ | ✅ If Pay Approved | ❌ (controller ✅) | ❌ | ❌ | ❌ | ❌ |
| Contracts tab (templates, assignments, document status per person) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Writeups tab (`?tab=writeups`): custom form templates, writeups about a subject user, Discussed vs Withheld disclosure; submitted rows immutable; the owner or a dev deletes a submitted one behind the typed word DELETE since v2.6765 (punch list #188 row 79, `20261109007000_dev_gates_typed_confirm_deletes.sql`; dev-only before); **unified list** also shows **read-only** NCNS rows from **`attendance_incidents`** (same RLS as incidents); legacy `?tab=contracts&contracts_sub=writeups` redirects to `tab=writeups` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Activity tab (first-party app usage: org-wide UTC table; the owner or a dev grants assistant / primary since v2.6757, punch list #188 row 58, `20261109002500_dev_gates_people_page.sql`: `user_app_activity_viewers` and `user_app_activity_daily` admit `is_master_or_dev()`) | ✅ + manage grants | ✅ + manage grants | ✅ if granted | ❌ | ❌ | ✅ if granted | ❌ |
| Day book tab (what each office person and estimator got done per day, from actor-stamped records — v2.3542, estimators v2.3727; estimators have no door into People themselves (route dropped v2.2920), their rows are read by the roles below; `get_day_book_payload` enforces the same gate server-side; **devs and controllers only since v2.3732 — the owner's decision 2, 2026-09-22 — the rest is refused, the tab, the Who worked line and the link on Bids → Estimators hidden**; under People → Review since v2.9833, when its tab on Bids was retired) | ✅ everyone, with amounts | ❌ | ❌ (controller: ✅ everyone, with amounts) | ❌ | ❌ | ❌ | ❌ |
| Who's where tab (`?tab=whos_where`, v2.3607 / v2.3609): the week as crews (heads clustered by who shared a job, the lead read off the schedule — a crown, not a button) and, on a strip tap, the day as job islands with a head per person (solid = clocked in at the minute under the scrubber, hollow = listed but not clocked in) with the lanes below; nothing written, the Team leads list untouched. Reads `clock_sessions` + `job_schedule_blocks` under their existing SELECT policies, no wages; assistants floored by `assistant_hours_window_weeks_v1` like Hours | ✅ | ✅ | ✅ (controller too) | ❌ | ❌ | ❌ | ❌ |
| Spending tab (`?tab=spending`, v2.4602): card spend by person for a period — card spend, ⛽ fuel, on jobs, not on a job, Company cards, Not tied to anyone — read through `list_card_charges_window` (definer, `is_office_staff()`); *Put on a job* opens the Assign window and saves through the Team purchases write for a held card (the holder's circle, `staff_can_view_user_for_tally_followup`; the button is not drawn where it would refuse) or Banking's write for any other card; the Payroll column and the payroll-marked charges only with payroll access (`has_payroll_access()`) | ✅ | ✅ (payroll-marked charges only when pay-approved) | ✅ (controller too, with the Payroll column; a plain assistant gets no payroll-marked charges) | ❌ | ❌ | ❌ | ❌ |
| Utilization tab (`?tab=utilization`, v2.6708): each person's drawn week (`person_available_hours`, v2.6707) against recorded `clock_sessions` by pay week — bars, days over 8 h, hours outside the drawn week, the verdicts; Set hours / Change writes an answer for anyone (INSERT policy: the clock's readers, stamped with the caller). Hours only, never a wage; gate `canOpenHoursTab` (= the roles that read other people's sessions); assistants' week chips capped by `assistant_hours_window_weeks_v1` | ✅ | ✅ pay-approved only | ✅ | ✅ (controller too) | ❌ | ❌ | ❌ | ❌ |
| **Team leads** modal (Users tab) — **retired v2.3616**; the `team_leader_assignments` table was dropped in v2.5088 | — | — | — | — | — | — | — |
| **Overhead** tab (`?tab=overhead`): daily **approved, closed** clock labor $ — **office** job from **`app_settings`** **`overhead_office_job_ledger_id_v1`** (dev configures) + **bid** time; hours × **`people_pay_config.hourly_wage`** (office/bid time uses **`office_hourly_wage`** for dual-rate people, matching payroll) | ✅ | ✅ If Pay Approved | ❌ | ❌ | ❌ | ❌ | ❌ |

**Payroll / Housing / Offsets (assistants):** since the v2.660–v2.663 pay-visibility overhaul, these tabs are hidden from assistants (`canAccessPay` in **`usePeopleAccess.ts`** is dev / controller / Pay-Approved-master only).
**Payroll** and **Offsets** are also blocked at the DB — the pay-stub family and **`person_offsets`** require **`has_payroll_access()`** (migration **`20260714120000_assistant_pay_lockdown.sql`**).
The day pay is counted from (`app_settings.pay_counting_start`, punch list #467) is read by every signed-in role and changed by a dev or the controller alone, through the key-scoped policy `dev_or_controller_update_pay_counting_start` (migration **`20261201231000_pay_counting_start.sql`**).
**Housing** table RLS still admits plain **assistant** (v2.661's **`20260714200000_dissolve_assistant_pay_linkage.sql`** rewrote the old master-linked checks to `is_assistant()`), but no assistant-visible UI reads those tables — the grant is latent.
**Vehicles** left this bundle in v2.1650 (owner decision): the tab is gated by the new **`canAccessVehicles`** (dev / controller / Pay-Approved master / **assistant**), matching the `is_assistant()` table RLS that had been latent since v2.661.
Master adoption confers nothing: `is_assistant_of_pay_approved_master()` was dropped in v2.661.

**Working hours (v2.8345, punch list #429):** a person's working hours are a `set` row on `person_available_hours`, a week with a start and an end for each day in 15-minute blocks.
`set_working_hours(user, days, from, reason, dry_run)` is the one door that writes one, a definer that refuses anyone who is not a **dev** or the **controller** (`is_dev()`, `is_controller()`).
For a salaried person the door writes `people_pay_config.salaried_week_hours` in the same transaction and adds a `pay_admin_events` line, and a change to a day's length starts this week and needs a reason, as does, since v2.8607, a take-off that puts the standard week back (migration `20261125225108_working_hours_take_off.sql`).
The table's insert policy takes `kind = 'answer'` alone, so nobody signed in, a dev included, writes a set row straight to the table.
An answer is written as before: by the person, or for anyone by a dev, an assistant, the controller or a pay-approved master.
`working_hours_on(user, day)` is a security invoker, so it answers what the caller may already read.
Migration `20261123075925_working_hours_door.sql`.
**A wage changed on a screen leaves a line (v2.8629, punch list #389):** `people_pay_config_log_change`, a deferred `CONSTRAINT TRIGGER` on `people_pay_config`, writes one `pay_admin_events` line of action `set_pay_config` at the end of any transaction that changes a pay column (the wage, the office wage, `is_salary`, `record_hours_but_salary`, `show_in_hours`, `salaried_week_hours`), with the changed columns, the row before and after, `payload.by = 'screen'`, a reason that says a screen changed it and no reason was asked, and `auth.uid()` as the actor.
A door that wrote its own `set_pay_config` line for the person in the same transaction (`set_pay_config`, `set_working_hours`) gets no second line.
The trigger is a definer, so the screens' own upsert (Bring back, the hire and end windows, the desk's Pay section, People → Pay's cells) needs no insert right on the log, and who reads the log does not change.
Migration `20261126033215_pay_config_log_screen_changes.sql`.
Since v2.8353 a change to `people_pay_config.salaried_week_hours` is a **dev**'s or the **controller**'s, held by the trigger `people_pay_config_week_dev_or_controller`.
A pay-approved owner still changes a wage, and a new pay row on the default week is made by anyone who may make one.
The **Working hours** row on a person's sheet (*Pay & schedule*) is changed by a dev or the controller, and an owner with pay approval reads it locked.
**Edit pay setup** shows the seven hour boxes to a dev or the controller for a person with no working hours, and one worked-out line otherwise.
An answer is refused while the person's working hours are in force, their own and the office's, by `has_working_hours(user)` in the table's insert policy.
The person reads their working hours at the foot of **My Time** on the Dashboard, with no press.
Migration `20261123082812_working_hours_lock.sql`.
Since v2.8357 the usual day of a workday schedule (`salary_work_schedule_templates`) is written by a **dev** or the **controller** alone, by the table's insert and update policies.
The person, pay staff and a team lead still read it, and the person and pay staff may still delete it.
A custom schedule for one date (`salary_work_schedule_day_overrides`) is unchanged: the person's own for today, pay staff's for any day.
The **Workday schedule** window shows the usual day with its fields off to anyone else, and **Hire** saves a salaried hire's workday only for a dev or the controller.
Migration `20261123093000_working_hours_schedule_lock.sql`.

**Vehicle holders (any role, v2.1648):** whoever currently holds a company vehicle (open `vehicle_possessions` row) gets scoped self-service via the `holds_vehicle()` policies (migration `20260814183650_vehicle_holder_access.sql`): SELECT on their vehicle + its readings/service events/problem reports + own possessions, INSERT odometer readings (`created_by = auth.uid()`), and INSERT problem reports (`reported_by = auth.uid()`).
Surfaced as the Dashboard **My Vehicle** card (below My Time).
No UPDATE/DELETE — office management stays with the office pool above.

**Machines (punch list #270, `20261106030000_machines.sql`, v2.6555–v2.6557):** a machine is a `vehicles` row with `kind = 'machine'`, under the vehicles policies above (the office pool writes it;
a holder reads it).
Every signed-in role can open a machine label at `/m/:code` (v2.9739).
The existing vehicle read determines whether the check opens.
Only a writable office login gets the form to add an unknown machine.
Its templates and questions (`machine_templates`, `machine_check_questions`) read to anyone signed in and are written by masters, devs and assistants (devs alone delete a template;
the card that edits them, Settings → Jobs, bills and liens → **Machine templates**, shows to the same three, `dev-master-office` in `lib/settings/jobsBillingGroups.ts`, v2.6561, and retires a template to inactive rather than deleting it).
A check (`machine_checks`) is inserted by its own `by_user_id`, read by anyone signed in, updated by its author or the office, deleted by a dev;
its photos (`machine_check_photos`, bucket `machine-check-photos`, objects owned by the taker) are inserted and, while the sweep has not filed them, updated and deleted by the taker alone (the update since v2.6578, `20261106173757_machine_check_photos_update_policy.sql`;
until then the table had no update policy, the phone's `storage_path` write was refused silently and no machine photo filed), read by anyone signed in;
the sweep writes `drive_file_id`, `filed_at` and `fail_why` as the service role.
A machine on a job's day (`machine_assignments`) is written by the office, and the crew on the job may answer it through `can_report_stage_progress`;
the block editor writes it (v2.6560) and since v2.6573 may also add the machine itself, ours or a rental, under the vehicles policies above (`addMachine`, `saveRental`), as **+ Add a machine** on the board does with Ours or Rental since v2.6586.
A held machine's **Run it anyway** on the fleet card stamps `machine_checks.run_anyway_*` in the presser's name under the check's update policy (v2.6559).

**The trucks' rate on Bids (v2.5039, `20261010008000_fleet_truck_rate.sql`):** `fleet_truck_rate_per_field_hour(p_today)` is a `SECURITY DEFINER` read behind `is_office_or_estimator()` (dev · master · assistant · controller · estimator) that returns one aggregate, every vehicle's insurance + registration + service + wear ÷ the crew's field hours over 90 days, with its totals and truck count, and never a vehicle's own figures.
It is how an estimator, who reads no fleet table, sees the Bids crew-rate card's *trucks $X/field h*.
Revoked from `anon`;
no write.

**Contracts (assistants):** **assistant** may use the tab but **cannot delete** person documents, packets (contract templates), Contract library documents, or remove packet checklist documents on save (**`canDeletePeopleContracts`** in **`People.tsx`** — **dev** and **master_technician** only;
since v2.1411 the surfaces are the **Contract library** modal's Documents/Packets tabs and the **Assign packets** modal).
**Unassign** (behind each assigned packet's ⋯ menu) is limited the same way (DB **DELETE** on contract tables excludes plain **assistant** — migration **`20260502070926_contract_tables_assistant_no_delete.sql`**).

### Workflow Management

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| View all stages | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| View assigned stages only | - | - | - | ✅ | - | - | - |
| Create/edit/delete stages | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Assign people | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Set Start (assigned) | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| Complete (assigned) | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ |
| Approve/Previous work incomplete | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| Re-open | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| View private notes | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| View/edit line items | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ |
| View financial totals | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View/edit projections | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

### Bids System

For the complete navigation rules, including controller access, see [Bids role access](./BIDS_SYSTEM.md#role-access) and [route tests](../src/lib/bids/bidsTabAccess.test.ts).

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| View bids | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Create/edit bids | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Edit bid number | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Delete bids | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Bid Board tab | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Followup → By builder | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| RFI tab | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Change Order tab | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Lien Release tab | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Lien Release tab — send an UNCONDITIONAL out (v2.5893: Copy for email / Print / Download PDF on an unconditional form; `BID_LIEN_WAIVER_SENDER_ROLES` in [`bidLienWaiver.ts`](../src/lib/bids/bidLienWaiver.ts) — controller passes too; every other role drafts it and sees the leader hold line; since v2.5958 a paper the leader's code signed opens its outputs for anyone who sees it) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Lien Release tab — the waiver recorded on the bid, Already on this bid (v2.5958, migration `20261027020000`: a `job_lien_releases` row with `bid_id` and no job, minted when a paper goes out or is signed. The office's own policies cover every row (controller too); an estimator reads, makes and updates a bid's waivers only, never a job's, and the `job_lien_releases_estimator_guard` trigger holds his row to the paper he made, unsigned, but for the leader's code. Any other role's print or copy still goes out, unrecorded) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Lien Release tab — **Sign with his code** on a held unconditional (v2.5958, board 3; `BID_LIEN_WAIVER_CODE_DOOR_ROLES`: the held assistant and estimator. The leader at the screen types his code; `sign_lien_release_with_code` admits an estimator on a bid's waiver only, never a job's, never a twin or training mode, with the signer still a live master or dev; `lien_sign_code_status` answers an estimator about a leader's code. Dev, master and controller are never held, so they never see the door) | ❌ | ❌ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Counts tab | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| Takeoffs tab | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| Labor tab | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| Pricing tab | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Cover Letter tab | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Submittals tab (v2.3466) | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Followup → By status | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| Manage book versions | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |

### Materials System

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| View price book | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Edit parts/prices | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| Create/edit supply houses | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| Delete supply houses | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Create templates | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| Draft POs | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| Finalize POs | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ❌ |
| Confirm prices | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| View price history | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |

### User Management

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| Create users | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Delete users | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Set user passwords | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Impersonate users | ✅ | ✅ Limited (Settings) | ✅ Limited (Settings) | ❌ | ❌ | ❌ | ❌ |
| Impersonate from People (dev-only) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Adopt assistants | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Adopt superintendents | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Share with masters | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Change own password | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

**Invite as user** on a People → Users row's ⋯ menu shows only to a dev since v2.4877 (`invite-user` refuses anyone else — *Only devs can invite users*);
the person desk's *No login* gap reads *Ask a dev to invite* for every other role.
Since v2.9262 both the row's press and a dev's *No login* banner on the person desk open the invite window (`InviteAsUserModal`), which draws the email before the send.
Since v2.9293 the row's press is offered only on a roster row with no `users` row behind it (finding 871): a row whose account is archived is already a person, and an invite would make a second one.
Its restore of an archived roster row and its save of a changed address are the Users tab's own writes on `people`, so no role gains anything.

### Data Export

| Feature | dev | master | assistant | sub | estimator | primary | superintendent |
|---------|-----|--------|-----------|-----|-----------|---------|----------------|
| Export projects | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Export materials | ✅ | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Export bids | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| Cleanup orphaned prices | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## Data Access Patterns

**Private pricing strategy.**
`bid_price_decisions` uses `is_bid_pricing_user()` and the parent bid's visibility.
Dev, master technician, assistant, controller and estimator may read.
Their writes are append-only for a matching human price on that bid and version.
Digital twins and archived users are excluded.
The read-only fence also applies.
Other roles, including superintendent, primary, helpers and subcontractor, have no access.
Private follow-up notes in `bid_estimate_followups` have the same role and bid restrictions and must match the submitted amount and date.
The share package, print and proposal builders receive no reason text or follow-up notes.

> **One company (v2.2967 → v2.2972).**
> The ownership / adoption / sharing patterns described in this section and in "Special Relationships" are **historical** for office roles: every office role passes every helper and policy outright (see "One company (v2.2967)" at the end of this document), `master_user_id` is provenance only, and the client no longer picks an owner (`company_owner_user_id()` / `src/lib/companyOwner.ts`, v2.2972).
> The field, primary, superintendent and customer-side branches below are still exactly how those roles are scoped.

### Job schedule blocks (`job_schedule_blocks`)

**SELECT**: Users who are the **assignee**, or who can see the parent **`jobs_ledger`** row via the same visibility family as **`jobs_ledger_thread_notes`** (master, dev, primary, adoption, superintendent/project access, **team** membership).

**INSERT / UPDATE / DELETE**: **`dev`**, **`master_technician`**, **`assistant`**, **`superintendent`** only, with **job manage** access matching office/superintendent rules (not subcontractors, not team-only).

**Self-scheduling (v2.1568)** — table RLS above is unchanged;
**all roles** get five SECURITY DEFINER RPCs instead: `search_jobs_for_self_schedule` (identity fields of any waiting/working/ready_to_bill/billed job — a deliberate, owner-approved read widening;
no money fields), `self_schedule_add_block` (block for **yourself** only;
the job joins your crew either way, since `job_schedule_blocks_ensure_job_team_member_tr` adds every new block's assignee to the crew — `p_join_crew` stays on the RPC but the window sends true and says *This job joins your crew* since v2.6066), `self_move_schedule_block` (any block **assigned to you**;
moving a dispatch-created block stamps `field_moved_at`/`field_moved_from`, unlinks you from a crew group, and posts a job thread note, except for the block `running_late_move` names (v2.5431) — the office Schedule shows a "moved by tech" badge), `self_remove_schedule_block` (**only blocks you created**;
dispatch-created visits cannot be removed from the field), and `running_late_move` (v2.5431: several of **your own** blocks on one day in one call through `self_move_schedule_block`, plus a `running_late` job activity line and a `dispatch_requests` note from you).
`request_field_job` (all roles) creates a real Waiting job owned by the earliest active master (customer kept as text fields), name-only fixtures, a block for the requester, and a `review_field_job` dispatch request.
Training-mode (`read_only`) users are blocked by the v2.704 statement triggers inside all of these.

**Linked rows**: Optional **`shared_block_group_id`** (UUID).
Rows sharing a non-null value are edited as one logical block (times + note) in UI;
each leg remains a normal row for RLS (assignee still scopes read where applicable).

**Calendar / Preview**: Assignees see their blocks;
**`list_assigned_jobs_for_dashboard`** includes **`project_id`** for mapping workflow context to team jobs on the Preview modal.

**The schedule emails' reads** (v2.7925, `20261119070000_schedule_reads_ask_who_calls.sql`): `list_schedule_blocks_for_share` and `list_job_schedule_blocks_for_schedule_email` run as their definer and answer the SELECT rule above about a named person, so each asks `schedule_read_gate` who is calling before it reads.
The service role with no login reads both for anyone, which is how `schedule-share-dispatch` and `schedule-day-email-dispatch` read.
A signed-in caller reads both for himself.
The office (`is_office_staff()`) also reads the day's email for anyone, the roles that may send it to another user.
Anyone else is refused with `42501`, and the public key holds neither function.
Each read answers for the named person whoever asks it: the office leg names the roles of `is_office_staff()` and asks them of that person, so the office's preview lists what the person's email will hold.
A primary named as the viewer or the recipient reads the blocks assigned to him and the blocks of the jobs he is the account manager of, the table's rule for him written inline (punch list #400, family 7).

### Master-Assistant Adoption

**Pattern**: Masters grant assistants access to their customers and projects

> **v2.921 — grants are automatic.**
> `sync_company_access_grants()` (+ a `users` trigger on role/archived_at changes) keeps `master_assistants`, `master_primaries`, `master_superintendents`, and `master_shares` filled with every eligible live pair, so all four tables behave as company-wide role-based access.
> The Settings → Sharing and Adoption UI was removed in v2.922.
> The tables and the policies that consult them are unchanged.

**Mechanism**: `master_assistants` table (many-to-many)

**RLS Policy Example**:
```sql
-- Assistant can see customer if master adopted them
EXISTS (
  SELECT 1 FROM master_assistants
  WHERE master_id = customers.master_user_id
  AND assistant_id = auth.uid()
)
```

**Tables Using This Pattern**:
- `customers`
- `projects`
- `project_workflows`
- `project_workflow_steps`
- `workflow_step_line_items`
- `workflow_projections`

**Benefits**:
- Flexible: One assistant can work for multiple masters
- Selective: Masters control which assistants see their data
- Scalable: Many-to-many relationship supports large teams

### Master-Master Sharing

**Pattern**: Masters grant other masters assistant-level access

**Mechanism**: `master_shares` table (many-to-many)

**RLS Policy Example**:
```sql
-- Master B can see Master A's customer if A shared with B
EXISTS (
  SELECT 1 FROM master_shares
  WHERE sharing_master_id = customers.master_user_id
  AND viewing_master_id = auth.uid()
)
```

**Access Level**: Assistant-level (view-only, no private notes/financials)

**Tables Using This Pattern**:
- Same as master-assistant adoption
- `people`, `people_labor_jobs`, `people_labor_job_items` (viewing master and their assistants see shared people and labor jobs;
  shared people show "Created by [name]")
- Shared masters have same restrictions as assistants

**Use Cases**:
- Collaboration between masters
- Backup coverage when master unavailable
- Training new masters

### Ownership Pattern

**Pattern**: Resources have an owner (user_id or master_user_id)

**Mechanism**: Foreign key to `users.id`

**RLS Policy Example**:
```sql
-- User can see their own resources
master_user_id = auth.uid()
```

**Tables Using This Pattern**:
- `customers` (master_user_id)
- `projects` (master_user_id)
- `purchase_orders` (created_by)
- `people` (master_user_id)
- `people_labor_jobs` (master_user_id)

**Cascade Behavior**:
- Projects inherit customer owner (automatic)
- Cannot change project owner (tied to customer)
- Deleting customer cascades to projects (optional CASCADE)

---

## Special Relationships

### Dispatch PO "Other" buckets — any-authenticated writes (v2.955)

`dispatch_po_other_items` (Dispatch Mode → PO picker demotion flags) deliberately lets **any authenticated user** SELECT/INSERT/DELETE: the table is pure company-wide categorization (a row = "this person/supply house lives under Other"), there is no UPDATE path, and moving an item back is the undo — no destructive action exists.
This is the app's loosest write policy;
do not copy it for tables holding real data.

### Project Owner Follows Customer

**Rule**: `projects.master_user_id` always matches `customers.master_user_id`

**Enforcement**:
- Frontend: Project owner not selectable (auto-set from customer)
- Database: Trigger `cascade_customer_master_to_projects()` maintains consistency

**Migration**: When customer owner changes, all their projects update automatically

### Assigned Person (No User Required)

**Rule**: Stages can be assigned to names, not just users

**Pattern**: `assigned_to_name` field stores plain text name

**Flexibility**:
- Can assign to users (matches name from `users` table)
- Can assign to roster entries (matches name from `people` table)
- Can assign to any name (even if no account exists)

**Access Control**:
- Assistants/subs can only act on stages where `assigned_to_name` matches their name
- Masters/devs can act on any stage

### Estimator Customers (create and limited edit)

**Special Case**: Estimators have **Customers** page access for everyday fields, not full customer admin.

**Mechanism**:
- **SELECT RLS**: Estimators see all customers (dropdowns + `/customers` list)
- **INSERT RLS**: Allowed when `master_user_id` is set to a valid master (dev or master_technician)
- **UPDATE RLS**: Policy **Estimators can update customers**;
  **`BEFORE UPDATE` trigger** `customers_estimator_update_immutable_fields` on `public.customers` (function **`enforce_customers_estimator_update_immutable_fields`**) rejects changes to `master_user_id` or `stripe_customer_id` when the caller is an estimator
- **DELETE**: Not granted;
  UI shows no delete for estimators
- **UI**: No **Advanced** (owner), **merge**, or **delete** in edit modal
- **Merge**: refused by the database too ([Customer Management](#customer-management))

**Workflow (Bids)**:
1. Estimator opens "+ Add new customer" modal in Bids
2. Selects master from dropdown (all masters shown)
3. Fills customer details
4. Saves - customer created with selected master as owner
5. New customer automatically selected as bid's GC/Builder

**Workflow (Customers page)**:
1. Open `/customers`, search, add or edit in modal
2. Saves update only **basic** columns;
   owner and Stripe stay fixed

**Benefits**:
- Estimators can maintain customer records without project/workflow access
- Ownership and billing identifiers stay protected

---

## Permission Summary

### By Complexity (Least to Most Restrictive)

1. **dev**: Full system access
2. **master_technician** (Leader): Full business access (one company, v2.2967)
3. **controller**: Assistant-level access everywhere plus full payroll/financial visibility (`has_payroll_access()`)
4. **assistant**: Conditional access (depends on adoption)
5. **superintendent**: Assigned projects only — `project_superintendents`, enforced by RLS on projects/workflows/steps/line items/step work orders since v2.2836 (run jobs, draft bids, no People/Customers pages)
6. **estimator**: Focused access (bids + materials only)
7. **primary**: Focused access (materials + job reports only)
8. **subcontractor**: Minimal access (assigned stages only)
9. **helpers**: Minimal access (same as subcontractor, scoped via `helpers_service_type_ids`)

### By Use Case

**Full System Management** → dev

**Business Operations** → master_technician

**Bookkeeping / Payroll Processing** → controller

**Operational Support** → assistant

**Field Supervision (assigned projects)** → superintendent

**Bid Estimation** → estimator

**Materials & Reports** → primary

**Task Execution** → subcontractor / helpers

---

## Related Documentation

- [PROJECT_DOCUMENTATION.md - Authentication & Authorization](./PROJECT_DOCUMENTATION.md#authentication--authorization)
- [PROJECT_DOCUMENTATION.md - User Roles](./PROJECT_DOCUMENTATION.md#user-roles)
- [EDGE_FUNCTIONS.md](./EDGE_FUNCTIONS.md) - Edge function role requirements
- [BIDS_SYSTEM.md](./BIDS_SYSTEM.md) - Bids system access details

---

## RLS Policy Examples

### customers Table

```sql
-- SELECT: View own customers, adopted customers, shared customers
CREATE POLICY "Users can view accessible customers" ON customers
FOR SELECT USING (
  master_user_id = auth.uid()  -- Own customers
  OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'dev')  -- Devs see all
  OR EXISTS (  -- Assistants see adopted masters' customers
    SELECT 1 FROM master_assistants
    WHERE master_id = master_user_id AND assistant_id = auth.uid()
  )
  OR EXISTS (  -- Masters see shared masters' customers
    SELECT 1 FROM master_shares
    WHERE sharing_master_id = master_user_id AND viewing_master_id = auth.uid()
  )
  OR EXISTS (  -- Estimators see all customers (for dropdowns)
    SELECT 1 FROM users WHERE id = auth.uid() AND role = 'estimator'
  )
);
```

### project_workflow_steps Table

```sql
-- SELECT: Assistants see all stages in accessible workflows
-- Subcontractors only see assigned stages
CREATE POLICY "Users can view accessible workflow steps" ON project_workflow_steps
FOR SELECT USING (
  EXISTS (  -- Can access parent project
    SELECT 1 FROM project_workflows w
    JOIN projects p ON w.project_id = p.id
    WHERE w.id = workflow_id
    AND (
      p.master_user_id = auth.uid()
      OR EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'dev')
      OR EXISTS (
        SELECT 1 FROM master_assistants
        WHERE master_id = p.master_user_id AND assistant_id = auth.uid()
      )
    )
  )
  OR (  -- Subcontractors: only assigned stages
    EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'subcontractor')
    AND assigned_to_name IN (SELECT name FROM users WHERE id = auth.uid())
  )
);
```

---

## Troubleshooting Access Issues

### User Can't See Expected Data

**Check**:
1. Verify user role in `public.users` table
2. Check `master_assistants` for adoption relationships
3. Check `master_shares` for sharing relationships
4. Verify resource ownership (`master_user_id` fields)

### 403 Forbidden Errors

**Common Causes**:
1. User lacks required role for operation
2. Resource owned by different master
3. Missing adoption/sharing relationship
4. RLS policy blocking access

**Debug**:
```sql
-- Check user role
SELECT role FROM users WHERE id = auth.uid();

-- Check adoptions
SELECT * FROM master_assistants WHERE assistant_id = auth.uid();

-- Check shares
SELECT * FROM master_shares WHERE viewing_master_id = auth.uid();
```

### Edge Function Access Denied

**Check**:
1. Authorization header present and valid
2. JWT token not expired (sign out/in to refresh)
3. User has required role for function
4. Service role key configured (for admin functions)

## Bid Board views (v2.9743)

[Open bids](BIDS_SYSTEM.md#ai-mode) (AI mode) requires Bids, Counts and Pricing access.
Dev, master technician, assistant, controller and estimator use their existing trade and bid permissions.
The focused tabs retain their usual save permissions.
Drawing access goes through the signed-in plan-fetch service.

Only dev sees [Button history](BIDS_SYSTEM.md#button-history) and reads individual presses under the existing `ui_nav_clicks` select policy.

The Bid Board offers **Consolidated** alongside Classic to dev, master_technician, assistant, controller and estimator with Pricing and Followup access.
Other roles keep their existing access.
The Consolidated header uses the same bids, reports and existing action permissions.
The progress button opens the existing robot status dialog.
The plan preview uses the read-only viewer.
Personal choices stay in this browser.
No new database permissions.

## Robot question RFIs (v2.9749)

Writable human dev, master_technician, assistant, controller and estimator users may draft from an open estimator question on its bid.
Astra requires the assigned estimator and current waiting event.
The invoker function uses the existing bid, queue and ledger policies.
The modal grants no new access to other roles, archived accounts, read-only logins or digital twins.

## Bid Board job chips (v2.2741)

The J#### chip in the Bid Board's Links column (the job made from a bid's signed proposal) renders only for `dev`, `master_technician`, `assistant`, and `controller` — the roles that can open Jobs.
Estimators, primaries and superintendents never see it;
the `jobs_ledger` lookup is skipped for them (`canSeeBidBoardJobLinks`).

## Signed agreements stream (v2.2743)

Default recipients of the "<who> signed $…" email (customer accepted an estimate / GC signed a bid-room proposal) are every active, non-twin `dev`, `master_technician`, `assistant`, and `controller`, filtered to the estimate master's org scope — except masters, who always receive (v2.2748);
an explicit list in `app_settings.signed_agreements_notify_recipients_v1` replaces the default.
Editing the card (recipients, auto-create switches) writes `app_settings`, which is dev-only under RLS.
The auto-create RPC runs as the estimate's `master_user_id`, so the job owner rules are theirs.

## SECURITY DEFINER RPCs and the anon key (v2.2954)

Supabase's defaults granted `EXECUTE` on every new function to `PUBLIC` and `anon`, so whoever held the publishable key (it ships in the client bundle) could call any RPC.
Since v2.5040 (`20261010027000`), `anon` holds EXECUTE only where it is granted by name.
A new function postgres creates gets `authenticated` and `service_role` in `public`, and its owner alone anywhere else.
A `SECURITY DEFINER` body runs as its owner and bypasses RLS, so **the body is the whole boundary**: if it does not check the caller, the anon key gets the owner's view.
The 2026-09-06 audit found 28 such RPCs answering or reachable with no session (the paid jobs ledger, the job / bid searches, customer hours, the roster);
`20260906180000_revoke_anon_rpc_exposure.sql` revoked them.
The three CREATE TABLE sweep helpers (`apply_read_only_write_blocks`, `apply_read_only_stmt_blocks`, `apply_digital_twin_write_blocks`) slipped that audit;
since v2.4686 (`20261006160500`) only the migration owner and the service role can call them.

Rules for every RPC, existing or new:

- **Gate inside the body, as an allow-list.**
  `WHERE public.is_dev()`, `auth.uid() = …`, `IF NOT (is_dev() OR is_banking_staff()) THEN RAISE …`.
  A deny-list (`NOT EXISTS (… WHERE id = auth.uid() AND role IN ('helpers','subcontractor'))`) passes when there is no session at all — that is exactly how `search_jobs_for_tally_mercury_assign` leaked.
- **A signed-out caller → `GRANT EXECUTE ON FUNCTION … TO anon;` by name** in the migration that creates it, with a line in the next rule.
  No other function needs a revoke, since the defaults no longer grant `PUBLIC` or `anon` (v2.5040).
  - Service-role-only RPCs still revoke `authenticated` (precedent: the Stripe webhook pair, `20260730160048`;
    `claim_dev_attempt`).
  - A function another role calls is granted to that role by name: one outside `public`, a database agent role's policy helper, a bed's helper.
  - A `DROP` and `CREATE` starts from the defaults, so it re-grants what anon or an agent role needs.
- **Anon holds exactly two** (v2.5040):
  - `get_hazmat_notice_by_token(uuid)`, an exact-token lookup.
    It is the one call a signed-out page makes (`/hazmat-notice`).
  - `list_my_contract_dashboard_prompts()`, which is gated on the session inside.
    Only signed-in pages call it.
  
  Everything else a public page reads goes through an edge function with the service role.
  Adding a third is a deliberate choice recorded here.
- **Verify like the audit did**: `POST /rest/v1/rpc/<name>` with the anon key and no `Authorization` bearer of a user — the correct answers are `401 42501` (revoked) or zero rows / `P0001` (gated).
  Rows back means a hole.

## One company (v2.2967)

Phase 1 of [`ONE_COMPANY_PLAN.md`](ONE_COMPANY_PLAN.md): the office is one company at the database.
`master_user_id` no longer decides who sees a customer, project, job, bid or estimate, and assistants are no longer adopted per master — every office role (`is_office_staff()`: dev, master/leader, assistant, controller) passes the shared predicates (`master_adopted_current_user`, `assistants_share_master`, `can_see_sharing_master`, `master_shared_current_user`, the `can_access_project*` family, `user_can_access_estimate`).
The owner-equality triggers on `jobs_ledger` are no-ops and `apply_estimate_to_job` / `create_job_from_estimate` no longer refuse across owners.
New rows are stamped with `company_owner_user_id()` — a settings row (`app_settings.company_owner_user_id`), never a hand-picked person.
Since v2.2984 every existing row is filed under it too (Phase 4 backfill), and since v2.2987 `master_assistants` / `master_shares` are **views** computed from `users` (every live dev/master × every live assistant, controller or estimator;
every dev/master × every other) — the synced tables were renamed `retired_*` and dropped the same day (v2.2999).
Any function or policy that still names the pair gets the office-wide answer by rule.

Unchanged: superintendents (assigned projects only, v2.2836), primaries (`master_primaries`, customer-side), helpers / subcontractors (`jobs_ledger_team_members`), estimators (own rows + service types), the customer / GC / sub portals, and `pay_approved_masters` (pay access stays a grant).
The "Ownership, Adoption, Sharing" sections above describe the pre-v2.2967 shape and are rewritten in Phase 3, when the client stops picking owners and the role copy says "leader".

## Tally payroll rules (v2.6761, punch list #188 row 62)

The rules that decide which card charges count as payroll (`mercury_tally_payroll_rules`, the **Payroll rules** window on Tally → Transactions and **Create a rule** from a transaction) are the controller's with a dev since v2.6761 (`canEditPayrollRules` in `JobTally.tsx`;
`dev_all_payroll_rules` and `bulk_apply_tally_payroll_rule_flags` admit `is_controller()`, `20261109005000_dev_gates_banking_tally_forms.sql`).
**Apply now** and the auto-apply switch inside the window run for the same two roles since v2.6803 (`canEditTallyPayrollRules`).
Marking a transaction payroll stays payroll access (`canMarkTallyPayroll`, v2.3837).

## Gates kept (v2.6767, punch list #188 rows 80–124)

On 2026-11-08 the owner took every recommendation of the dev-gates audit (`to-dos/dev-gates/README.md`).
These 45 doors keep their gate;
each line names the risk it guards, so a gate that was never argued for now has its reason here.
Rows 92–96, 100, 104, 109, 114, 118 and 120 are already the owner's and are listed so the map is whole.
The Dev doors card (`src/lib/settings/devDoors.ts`) lists each with its link.
Row 97's signal is held by the database too since v2.8532: on the private Realtime channel `force-reload` anyone signed in hears it and only a dev sends it (`20261124215500_global_reload_dev_only.sql`).

| # | Door | Who | The risk it guards |
|---|---|---|---|
| 80 | Settings rail → **View as…** · `/settings#view-as` | dev (not while imitating) | imitation is a real session as another person, with their writes |
| 81 | Settings → Your account → **Dev MCP keys** · `/settings#settings-dev-mcp-keys` | dev | a key lets a coding agent read the app as the dev |
| 82 | Settings → Your account → **Export all backup** (the title's trailing icon) | dev | a full JSON pull of the company's data |
| 83 | Settings → **Data & recovery**: JSON backups, **ZZ test jobs**, **Kept map addresses**, **Today's goals check**, **Labor burden factor** (read only), **Recently deleted**, **Bulk-deletion alert** · `/settings?tab=settings-data` | dev | restores rows across 86 tables and pulls every table; rows 74 and 77 are the two sweeps inside worth a confirm |
| 84 | Settings → **Email templates & testing** (Open Templates, dispatch phone, Tally minimum date, workflow email test, notification and email templates, report review, Easter eggs) | dev | test sends, template HTML and the catalog: plumbing |
| 85 | Settings → **Digital twins & samples** (fleet admin, sample accounts, the walk tester) | dev | mints robot keys and sample accounts |
| 86 | Settings → People & teams → **Pay approved leaders** (and Show in Hours) | dev | grants wage visibility; the trigger enforces it, so a client change alone would not open it |
| 87 | Settings → People & teams → **Role visibility** | dev | what each role can see is the permission map itself |
| 88 | Settings → Jobs & billing → **Company owner account**, **Re-assign jobs** | dev | refiles every row under another account; one-company plumbing |
| 89 | Settings → Bids & materials → **Service types** | dev | each type carries the ledger prefix the job numbers hang on |
| 90 | Settings → Jobs & billing → **Docsmit** | dev | secrets in Vault and the switch that sends certified mail |
| 91 | Settings → Advanced → **Email domain monitoring** | dev | DNS and the mail provider's dashboards |
| 92 | Settings → Phone and texts → **Send texts**, **Who gets a new message**, **Quo connection**, **Company phone seats**, **Inboxes**, **Read bids@**, **Mail the app counts**, **Reply push**, **Office hours**, **Reminders the app offers** · `/settings?tab=settings-phone-texts#…` | owner or dev | already the owner's; the risks are the company number, Quo's key and the reply push |
| 93 | Settings → Flows → **a step's app reminder** (Off / Offers / Sends) | owner or dev | already the owner's |
| 94 | Settings → Company → **Defaults for everyone**, **Bank transfer details** | owner or dev | already the owner's; the remittance details are what customers pay to |
| 95 | Settings → Jobs & billing → **Save owners from the appraisal roll**, **GC pay by card**, **the office's notices**, **the customer's notice before a bill is due** | owner or dev | already the owner's switches |
| 96 | Settings → Your account → **Your signing code** · `/settings#settings-lien-sign-code` | owner or dev | the code signs lien notices on anyone's screen |
| 97 | Settings → Advanced → **Global Reload** (the gear menu until v2.8527) | dev | makes every other open copy of the app reload, after a window that asks first |
| 98 | Settings → Your dashboard → **Ignored task types** | dev | a dev's own dashboard filter, nobody else's |
| 99 | **Partnerships** · `/partnerships`; Job window → **Partner split panel** | dev | partner deal terms and profit-share posts; nobody in the office runs them |
| 100 | **Punch list** · `/punch-list` | owner or dev | already the owner's; the board names unbuilt work and open decisions |
| 101 | People → **HR** · `/people?tab=hr`; the person desk's **Records** row; End employment → **Note to HR file**; Needs you → **HR reports pending** | dev | confidential HR files, held by RLS |
| 102 | People → **Feedback** · `/people?tab=feedback` | dev | anonymity promised to the crew |
| 103 | People → Review → **Day book**; the link on Bids → **Estimators**; the Who worked line · `/people?tab=day_book` | dev and controller | the owner's decision 2 of 2026-09-22 stands until he says otherwise |
| 104 | People → **Payroll**, **Offsets**, **Employment**, **Housing** · `/people?tab=pay_stubs` | dev, controller, pay-approved owner | already a role (pay approval); the Tally pay bar reads the same gate |
| 105 | People → Users → **Invite as user**, and the same press on the person desk's *No login* banner (v2.9262); Hire → **Send the invite** | dev | makes a login; the edge function holds the line |
| 106 | People → **Imitate** (drawn only on a person whose login is attached, v2.7813), and since v2.7786 the **View as <first name>** line in the Task Mode look window on Review (`lookOffersViewAs`, punch list #381); the person desk's **account rows** (role, sign-in email, password, access flags) and **Merge a duplicate…** | dev | a role change or a merge is not undone by a confirm |
| 107 | Person desk → the **Sites** rows (v2.8667; the lone **CountTooling** row before it): a seat made, retired or brought back on CountTooling and on TakeoffTooling, and **Role there** (CountTooling's overseer, lead and admin; TakeoffTooling's user, admin or dev), over `ct-bridge` and `tt-bridge` | dev | a sister site's seat and its role there are a dev's to issue, and both bridges answer devs only |
| 108 | Legal desk → **Mark attorney-ready**, **Pull back** · `/jobs?tab=stages&legal=1` | dev | his own call of 2026-09-11; if he reopens it, a typed confirm for himself is the shape |
| 109 | Lien desk → the **leader's acts** (Sign and approve, Hold, Standing rule, the affidavit and retainage panes, GC on notice) | owner or dev | already the owner's; the leader approves what the office wrote |
| 110 | Accounts Receivable → **Mercury filter…** (the sorting window, the kind badges) | dev | the matching rules behind every unlinked payment |
| 111 | Banking → **Sync from Mercury**, **Backfill from Mercury** | dev | pulls from the bank's API; a double run makes duplicates |
| 112 | Pipeline → **ZZ test jobs** switch and the ZZ sweep | dev | test residue only a dev makes |
| 113 | Bids → Robots → **Queue**, **Console** (the rounds, the keys, Stop the rounds); the **envelope door**; **Show robot notes**; orphan shells; the Audits' problem links | dev (Stop the rounds: dev or master in the RPC) | the robots' admin and support views |
| 114 | Bids → Labor book → **reset any override**, **Set** | owner or dev | already the owner's; Set rewrites the book against the jobs |
| 115 | GC projects → **Award and draft the statement of work**, **Take the award back…**; **Get started** · `/gc` | dev | *award's door* is a planned door, the owner's call W in `src/lib/gc/doors.ts`; opening it is that decision, not this list |
| 116 | GC projects → **email a trade partner** (invitations, answers, the SOW email, draw and closeout emails); the company window's **Their portal**, **Papers**; the trade card's **Send to their portal to sign**; the **customer window**, **send our contract**, **Open the contract file**; Messages → **file a paper from an email** | dev | each names the door it waits on (the portal's, award's); the trade wave opens them together |
| 117 | GC projects → **Building**: Daily log, Punch list, Submittals, RFIs, Draws, Closeout, the schedule's Pull work in · `/gc?log=`, `?punch=`, `?submittals=`, `?rfis=`, `?draws=`, `?closeout=` | dev | Building is still being built; its door is one list and one migration when it is |
| 118 | Messages → **Finish switching Messages on** · `/messages` | owner or dev | already the owner's; the switches are rows 92 and 93 |
| 119 | Needs you → the owner-or-dev cards (**lien waivers wait for your signature**, **lien notices to approve and sign**, **robots made no round**) and the dev-only cards (**robots have work waiting**, **Collections accounts await your review**, **claim-dev attempts**, **bulk delete**) | owner or dev; dev | each card follows its door's gate (rows 108, 109, 113, 83) |
| 120 | Dashboard → **HR report** card, **Overhead** card, the **My Team pending** banner | owner or dev; dev or pay-approved owner | already the owner's |
| 121 | Dashboard → stale Tally follow-up → **hide dev transactions** | dev | a dev's own purchases |
| 122 | Quickfill → **Active sections (dev only)** panel | dev | hides and reorders every office member's stations |
| 123 | The GC tables' policies: the Board's award lane, the Portal lane, the Building lane (`src/lib/gc/doors.ts`) | dev | they open with the doors in rows 115–117, by the test that holds them |
| 124 | The dev MCP's write verbs (`cost_batch_apply`, `dev_hr_entry_write`, `dev_legal_plan_write`, the matter narrative) | dev, or the `cost_agent` / `hr_agent` roles | agents' verbs, not doors in the app |
| 125 | People → Users → the **Sites** lens (v2.8657): each person's seat on CountTooling and on TakeoffTooling, read over `ct-bridge` and `tt-bridge` | dev | both bridges are devs-only doors, and the lens reads and changes nothing |
| 126 | Person desk → the **Ways in** row (v2.8671): whether a password is set and whether Google is linked, and **Unlink Google**, over `dev_login_ways` and `dev_unlink_google` | dev | how a person signs in is a dev's to read and to change, and both functions refuse anyone else |

## Typed confirms (v2.6765–v2.6766, punch list #188 rows 72–79)

A door the owner opened wider keeps a pause: the window names a word and the press waits until it is typed (`typedWordMatches` in `src/lib/typedConfirm.ts`;
`useTypedConfirm` over the shared prompt window;
a wrong word toasts *That was not …, so nothing changed.*).
Each act stays reversible or audited (Recently deleted, `deleted_records_archive`).

| Door | Who | The word | The database |
|---|---|---|---|
| **Delete a supply house** (`/materials`, row 72) | dev · master_technician · assistant · controller | the house's name | `can_manage_supply_house_directory()` admitted the office already |
| Jobs → Reports → **delete a report** (row 73) | dev · master_technician | DELETE | `reports` delete for `is_master_or_dev()` (`20261109007000_dev_gates_typed_confirm_deletes.sql`) |
| People → Payroll → **delete a pay report** (row 78) | dev · controller | the period's last day, month/day | `pay_stubs` delete for `is_controller()` |
| People → Write-ups → **delete a submitted write-up** (row 79) | dev · master_technician | DELETE | `writeups` delete of a submitted row for `is_master_or_dev()` |
| Settings → Data & recovery → **Draft bills on paid jobs**, Retire (row 74, v2.6766) | dev · controller | the job's number (a Retire is one bill) | `delete_ready_to_bill_invoice` admitted the controller already |
| **Duplicate materials** (`/duplicates`, row 75, v2.6766; the estimator's route list gains the path) | dev · estimator | the part's name, as the page already asked | `material_parts` delete admitted the estimator already |
| Settings → Bids & materials → **Delete** and **Remove all unused** part and assembly types (row 76, v2.6766) | dev · estimator | the type's name, or the count for Remove all unused | `part_types` and `assembly_types` delete admitted the estimator already |
| Settings → Data & recovery → **Link jobs to their bids** (row 77, v2.6766) | dev · master_technician | the match count, for Link all | `snapshot_job_budget_from_bid` (`can_write_job_budget`) admitted the owner already |

## Pipeline money doors (v2.6759, punch list #188 rows 39, 40, 44, 45)

The owner reads Team labor and profit on every job, so the Pipeline's wage-derived doors that were a dev's and the controller's open to him too;
the kernels are `canSeeStagesMoneyCharts`, `canTunePaySpeeds` and `canSetPaySpeedNoCountDate` in `src/lib/jobs/stagesRoleGates.ts`, and the database side is `20261109003500_dev_gates_pipeline_money.sql`.

| Door | Who | Where it is decided |
|---|---|---|
| **Weekly money movement** (row 39) | dev · master_technician · controller | `stagesSectionToolsMenu.ts` `canOpenWeeklyMoney`; `Jobs.tsx` `?stagesMoney=1` bounce (an assistant lands on the board with *Weekly money movement is for the owner and the controller*); `get_weekly_money_movement_payload` restated with `is_master_or_dev()` |
| **Billed aging chart**, **Paid profit chart**, the overview's **Collected** door (row 40) | dev · master_technician · controller | `canSeeStagesMoneyCharts`; `get_billed_aging_costs` and `get_paid_profit_stats` restated with `is_master_or_dev()` |
| **Pay speeds → Exclude from pay-speed math** (row 44) | dev · master_technician · controller | `canTunePaySpeeds`; `pay_speed_exclusions` insert and delete admit `is_controller()` beside the dev and the master |
| **Pay speeds → Data health ⚙ No Count Date** (row 44) | dev · controller | `canSetPaySpeedNoCountDate` (`canSetNoCountDate` through the forecast windows; was `isDev`); `pay_speed_no_count_date_v1` insert, update and delete for `is_dev() OR is_controller()` |
| **Contract coverage floor** (row 45) | dev · master_technician | `PipelineContractCoverageCard` `canEdit`; `job_contract_floor_cents_v1` for `is_master_or_dev()` |

## Billing notifications and the office's small doors (v2.6760, punch list #188 rows 41–43, 46, 48–50)

| Door | Who | Where it is decided |
|---|---|---|
| **Ready to Bill**, **Paid** and **Paid in Full notifications** windows (row 41) and **Estimate accepted notifications** (row 42) | open: dev · master_technician · controller; edit the recipients: dev · controller | `canOpenBillingNotifications` in `stagesRoleGates.ts` (the Pipeline's ⚙ buttons, the Section tools menu, Estimates' ⚙); `canEditRecipients = isControllerOrDev(authRole)` in the two windows; the six recipient keys take the controller's `INSERT`/`UPDATE` (`20261109004000_dev_gates_notifications_misc.sql`) |
| **GC Review → Standing copies** (row 43) | dev · master_technician · assistant · controller | `canEditStandingCopies` on `JobsGcReviewModal` (`isStagesOfficeRole`); the office deletes an unsent `repeat_weekly` request anyone wrote |
| **Open in Stripe Dashboard** on Collect payment, the Billed bill view and Documents (row 46) | dev · controller | `isControllerOrDev(role)` in the three windows |
| **Workflow → Projections** and **Projects → Forecast specific money** (row 48) | dev · master_technician · controller | `canEditProjections` in `Workflow.tsx` (was `isDevOrMaster`), `canSeeMoney` in `ProjectsForecastSpecificTab`; since v2.6803 both and the read (`useWorkflowProjections`) are `canSeeProjections`; `workflow_projections` admitted `is_office_staff()` already for select, insert and update, and its delete admits the controller since `20261109150000_workflow_projections_controller_delete.sql` |
| Job window → **Email the paid-in-full report** (*Send paid-in-full email* until v2.7271; row 49) | dev · master_technician · assistant · controller | `isOfficeRole(authRole)` in `DetailJobModal`; `paid-job-email`'s `SENDER_ROLES` (the recipient's variant still follows `DETAILED_ROLES`) |
| Dispatch settings → **Travel hints** (row 50) | dev · master_technician · assistant · controller | `canSetTravel = isOfficeRole(role)` in `DispatchSettingsModal`; `travel_hints_config_v1` and `dispatch_note_requirement_config_v1` take the office's `INSERT`/`UPDATE` |

## Job Summary overhead dials (v2.3259)

The overhead allocation Job Summary charges from (`app_settings.overhead_allocation_v1`: smoothing window · carry share · idle cap · open definition) is **one org-wide setting**.
Reads: every authenticated role, through the existing "Authenticated users can read app settings" policy — but the chip that names the constants sits behind the pay lockdown (`showMoney`: dev, master/leader, controller), like every overhead figure.
Writes: the owner or a dev since v2.6759 (punch list #188 row 38;
dev only before) — the ⚙ dials and *Use for everyone* render for `isOwnerOrDev(authRole)` on the client, and a key-scoped `is_master_or_dev()` policy on `overhead_allocation_v1` (`20261109003500_dev_gates_pipeline_money.sql`) admits him at the database beside the dev's.
A dev's exploration of other settings is per device (localStorage) and never changes what anyone else sees.

## Legal desk and legal matters (v2.3293, v2.3313)

**Mail monitoring** (v2.9945).
Only an active developer owning an open account archive can review or change watches.
The worker checks the owner, open state, job payer and current source at lease and commit.
Links require both archives.
Imported files require the local grant.
The cron credential cannot be supplied by a user to the desk RPC.

**Legal Desk workspace** (v2.9940).
The Legal Desk workspace uses existing permissions.
Active developers manage claim jobs and private searches with separate matter and source checks.
Read-only and archived sessions cannot print and file copies, change jobs, adjust bills or reply through the workspace.
Previewing a packet changes no access.
The MCP workflow lookup requires the developer’s own login.

**Claim jobs** (v2.9928).
Only an active developer may use `legal_claim_jobs` for readable jobs with the same linked payer on an open office account.
An existing private archive requires its current owner.
Staff can see selected claim jobs while the archive choices and change log remain restricted.
A saved selection grants no mailbox or firm access.

**Restricted matter communications** (v2.9767, v2.9923).
An active developer can preview one job and start a private archive from Communications on an open account.
A new account starts Under review, visible to Legal Desk staff.
An existing account keeps its stage, including In house or With the firm.
Only the active developer who owns the archive with current job and source permissions can collect, search and file private copies.
A stage change never shares archived messages or private exhibits with the firm, the job or other staff.
Closure blocks access and preserves the records.
See [matter review](dev-mcp/MATTER_REVIEW.md).
The office can read and append job_issue_entries for a job it can read through can_read_job_activity(job_id, true) (v2.9766).
The two shared job reviews check the actual active office reader, financial job access and row policies again per request.
Only developers can include company mail or inspect its attachments.
The private job_review_memory table is denied to client roles and to generic MCP reads.
These entries stay outside job thread notes, counsel packets and client portals.


The ⚖ Legal desk, a page at `/legal-desk` since v2.5894 whose doors are the Pipeline's Collections tier, the stage bar and the ☰ Section tools menu (v2.5750;
links to the page since v2.5936, punch list #182), the ⋯ tools menu's row under the Lien desk (v2.5990, gated `legalDeskEligible` = `canManageCollections`, with no wait for Collections rows), the Lien desk's door and the Dashboard's law-firm lines, is visible to the Collections managers — **dev, master_technician, assistant, controller** (`canManageCollections`;
the same pool `set_job_collections_flag` and, since v2.4782, `set_job_uncollectible` gate — the Uncollectible mark on a Collections job, punch list #94).
The `legal_*` tables are office-read through `legal_office_can_read()` (the same four roles) and never readable by anon;
the firm's portal (PR 3) reads them through the service role.
Since v2.8481 a referred job reaches the firm with its last day of work set by hand and the reason it was saved with, never who set it (`MATTER_JOB_COLUMNS`).
**A matter on a person** (v2.6543, `legal_matters.kind = 'person'`, the HR file's Matter view) is a dev's alone: restrictive `_person_dev_only` policies on `legal_matters`, `legal_matter_jobs`, `legal_matter_entries`, `legal_matter_documents` and `legal_matter_gap_answers`, and since v2.6966 `_person_matter_dev_only` on `documents` and `document_revisions`, where the words of a matter's text document and its prior versions are kept (all through `legal_matter_is_person`), refuse its rows to the other three roles on every verb, and `legal_person_matter_open` is `is_dev()`-gated;
the portal still serves it to a firm only once released.
The desk's *Probably a subcontract* note (v2.5840, punch list #166) writes `jobs_ledger` through the same four roles' existing update policy: **Set the GC** sets `gc_customer_id` and lets the `jobs_ledger_customer_gc_distinct` trigger clear the customer slot;
**Ours with the owner** stamps `owner_contract_confirmed_at / _by` (migration `20261025130000`).
Since v2.7683 **Read** on a matter's text document carries copy presses (**Copy the letter**, a piece by its heading and **Copy everything as text**, over `src/lib/legal/letterCopyText.ts`) for whoever reads the row, the same four roles, with no new permission and no edit right needed, and a counsel-only paper has none.
Since v2.7694 **Keep its words as text** on a row's ⋯ menu and a counted **Keep N as text** beside the filters (`src/lib/legal/keepAsText.ts`, `keepLegalMatterDocumentAsText`) turn a text file put on a matter before v2.6716 into a text document, for the same four roles where the matter takes edits, with no new permission and no policy.
Its two writes are the ones a fresh text file already makes under `legal_office_can_read()`, the `documents` insert and the `legal_matter_documents` update.

| Act | Who | Entry point |
|---|---|---|
| Curate: hold a timeline entry back from counsel with a reason (everything else goes, v2.4680), ask a dev to review, write the account down (the header's **Write it down…** panel since v2.5760, every open bill through the agreed write-down, a refused one held) | dev · master_technician · assistant · controller | `legal_matter_save_review`, `legal_close_matter`, the agreed write-down |
| Sign off or decline a settlement ask the firm made under the office's floor before v2.6170 (punch list #218) retired it (v2.4643; the floor editor and the ready sheet's field are gone, and `legal_set_settlement_floor` keeps no caller) | dev · master_technician · assistant · controller | `legal_answer_settlement` |
| Record the attorney's read of how a case tries — easy or hard, the costs to try it, the months to a judgment, why — as a note entry the firm reads on its portal (punch list #218 PR 2, v2.6173) | dev · master_technician · assistant · controller | Fees & steps → **How this case tries** → **Record the read…** / **Change the read…** (`legal_set_counsel_read`, gated `legal_office_can_read()`; refused once the matter is closed). The firm's own read comes through `submit-legal-portal` kind `read`; the office acknowledges it on the matter's table. |
| **Mark attorney-ready (= release to the firm)**, pull back (with a required reason the firm reads, v2.4645) | **dev only** | `legal_mark_attorney_ready`, `legal_pull_back` |
| Close a firm end (settled · uncollectible · dismissed; since v2.4794 the uncollectible end marks the matter's Collections jobs Uncollectible); accept a firm step that would move the stage back (v2.4645) | dev · master_technician · assistant · controller | `legal_close_matter`, `legal_set_stage` |
| Undo a fee, cost or note the office wrote, with a reason the firm reads (v2.4648; the firm undoes its own fees, costs and unapplied payments through its portal) | dev · master_technician · assistant · controller | `legal_void_entry` |
| Put a document on a matter for the firm (a title and one line on what it shows), hold one back with a reason, remove one (v2.4810), say whose paper it is (**Whose paper…** on the row's ⋯, `whose`, v2.6108; the column v2.6106, `20261030050000_legal_matter_documents_whose.sql`); a `.md` or `.txt` is kept as a text document whose words the desk's **Read**, the portal and the seat's `search_case` read (v2.6716, punch list #288); mark one **counsel-only** on the Add form's tick or the row's ⋯ (v2.6720, `20261108230000_matter_document_counsel_only.sql`: `legal_matter_documents.counsel_only`, mirrored on the text document's `documents` row) | dev · master_technician · assistant · controller | Legal desk → Evidence → Documents for the firm; `legal_matter_documents` (RLS `legal_office_can_read()`, no delete) and the private `legal-matter-documents` bucket (the same roles, under a matter's folder); a text document's words in `documents` (the one documents table for people and matters, `20261108210000_shared_documents.sql`: the office roles read, add and change the rows with a `matter_id`, devs every row, no delete), pointed at by `text_document_id`; the firm reads them through 15-minute links `legal-portal` mints and the text in the payload. **Counsel-only, what it binds**: the firm's own logins still read the document on the portal, with a lock, since counsel is who it is for; the printed packet leaves it out; the dev seat (`X-Dev-Seat`, `request_is_dev_seat()`) was refused the row and its words by restrictive policies and told the count (`matter_counsel_only_count`) until v2.6986, and reads them since through `counsel_only_held_from_seat()`, which answers false (the owner's word, "for now"); `hr_agent` has no policy on either table. **The limit**, as on the HR file: a dev signed in as themself reads it; the flag binds the seat, the agent and the print, it is not a second password |
| Keep the people on a matter (v2.6705, punch list #174): add, edit, take off, seed from the record; each with a use for letters (letters · copies · never, with the reason) — and the proceedings beside the claim (v2.6726): add, edit, remove, each with its agency, reference, a contact from the people, status, Evidence documents and a keep-out hold that takes those documents out of the claim table's picker; the firm reads the proceedings on its portal through `legal-portal` (the contact's name and role, never the note), never the people | dev · master_technician · assistant · controller | Legal desk → Account → People on the matter and Beside the claim; `legal_matter_people` and `legal_matter_proceedings` (RLS `legal_office_can_read()`, no client write) through `legal_matter_person_save` / `_remove` / `legal_matter_people_seed` and `legal_proceeding_save` / `_remove` (`SECURITY DEFINER`, the same gate; a closed matter refuses); the final demand letter on the Lien desk reads the list for its To |
| Ask a worker who clocked on one of the account's jobs for a signed hours statement, and put a signed one's PDF on the matter as a document (v2.6413, punch list #212 PR 4; since v2.6660 a sub on the job's sheets too, **Ask <name>… on the sheets**, read from `people_labor_jobs` by the sub's login, the window picking the sheet kind) | whoever may make a statement: a dev or the controller since v2.6450 (`canMakeHoursStatement`; the payroll roles and an assistant for the hours-only paper until then); the statements' own policy decides what the band lists, so the other roles see none, and since v2.6633 the line tells them only a dev or the controller can read the statements instead of *Nothing signed here yet* | Legal desk → Evidence → *Proof the work happened* → **Signed statements** under each job (`LegalEvidenceStatementsBand.tsx`): **Ask <name>…** opens the Hours statement window; **Add to evidence** copies the signed PDF through `open-contract-form-pdf` into `legal_matter_documents` by the desk's own add and ties the statement to it (`hours_statements.matter_document_id`, the statement's own update policy) |
| Put an email conversation on the account's jobs on a matter from Messages, one `.eml` per email (v2.6276, punch list #230 PR 5; the desk pulls, a tag in Messages never writes to a matter) | dev · master_technician · assistant · controller | Legal desk → Evidence → **From the job's messages…**, drawn with the upload's gate on an open matter. It reads `messages`, `message_attachments`, `contacts`, `contact_channels` and the `message-attachments` bucket (a tagged line's raw copy under `mine/`) as the office team (`gc_office_team()`), and `sent_documents` with the `sent-documents` bucket as the office; it writes through `addLegalMatterDocument`, each row naming its line in `legal_matter_documents.source_message_id` (migration `20261101130407`), whose ⋯ **The line in Messages** opens `/messages?thread=<contact>&at=<line>` |
| Write the narrative for the firm, the office's account of a matter in markdown (v2.4812) | dev · master_technician · assistant · controller | Legal desk → Narrative; `legal_set_narrative` (stamps who and when; makes the matter first through `legal_matter_save_review` when the account has none) |
| Answer a packet gap with one line and an optional Evidence document on the same matter, edit or clear it (v2.5920) | dev · master_technician · assistant · controller | Legal desk → *Before this goes to an attorney* → **Answer…**; `legal_answer_gap` (makes the matter when the account has none, refused once closed, never moves the stage) and `legal_clear_gap_answer` (a hard delete, closed matters included), both gated `legal_office_can_read()`; `legal_matter_gap_answers` is office-select only, with no direct writes; the firm reads the answers through `legal-portal` with `answered_by_name`, never the user id |
| Type the claim's lines on a matter — materials left on site, damages, interest, attorney fees, other — each with an amount, its basis and an Evidence document of the same matter; edit or remove one (v2.6679, punch list #171) | dev · master_technician · assistant · controller | Legal desk → Account → **The claim** → **＋ Add a claim line** / **Edit**; `legal_claim_line_save` (makes the matter when the account has none, refused once closed) and `legal_claim_line_remove` (sets `removed_at`), both gated `legal_office_can_read()`; `legal_matter_claim_lines` is office-select, closed by the four fences (`20261108070000`). The open bills and the retainage held rows are read from AR and the job, never stored. Since v2.6696 the firm reads each line on its portal and in its print (`legal-portal` sends `claimLines` under the service role, a held document's id cut), and its demand reads the claim. Since v2.6697 a line can be marked **Settlement only** on the same form (`p_settlement_only`, `20261108123000`): claimed in an offer, not in the demand — out of How much?, the firm's demand and the printed packets, inside the claim bar and What each path nets. |
| Run a case in house (stage `in_house`) with one line of why, leave it, log an offer made or received with the day it expires, move an offer's status, hold an offer from counsel, undo one (v2.5847, punch list #172; the owner's call: an office role, not a dev) | dev · master_technician · assistant · controller | Legal desk header → **Run it in house…** / **Back to review** (`legal_set_in_house`, `legal_leave_in_house`, gated `legal_office_can_read()`; refused while the firm has the matter or once closed); Fees & steps → **Offers** (`legal_offer_add`, `legal_offer_set_status`, `legal_void_entry`; a hold under `held_overrides` key `offer:<id>`). In house **Question for counsel…** (an ordinary office ask, kind `question`) opens before any release; **Mark attorney ready** stays a dev's. The firm never sees the stage; offers travel to the portal as entries once the matter is released. |
| Plan what happens next on a matter, change a planned step, mark one done, hold one from counsel with a reason, undo one the office wrote (v2.5800) | dev · master_technician · assistant · controller | Legal desk → **Timeline** (`LegalTimelinePanel.tsx` over `src/lib/legal/legalTimeline.ts`: every entry and every document for the firm on one dated line around today — `legal_matter_entries` kind `plan`, `occurred_on` the day planned for, `meta.notes` / `done_at` / `done_by` / `source`); `legal_plan_add`, `legal_plan_update`, `legal_plan_mark_done` (gated `legal_office_can_read()`; the matter is made first when the account has none), a hold under `held_overrides` key `plan:<id>` through `legal_matter_save_review`, `legal_void_entry`. The **firm** reads the same line on its portal minus the held steps, plans a step there and undoes its own (`submit-legal-portal` kind `plan` / `void`, `via_portal`, source `firm`; never changes or marks done an office step; a firm's planned step never lands on Needs You); a **dev's agent** plans, changes and marks steps through the dev MCP's `plan_matter_plan_item` / `apply_matter_plan_item` (`dev_legal_plan_write`, `is_dev()`, source `mcp`). Since v2.5842 (punch list #170) a planned step may name the lien clock deadline it serves (`p_deadline_key` on `legal_plan_add` / `legal_plan_update`, the five-argument signatures dropped); the deadlines themselves are read from the packet on both sides and stored nowhere. Since v2.5836 (punch list #167) the same four roles **record what happened**: `legal_event_add` writes kind `event` on the day it happened (never ahead of `app_today()`), with notes and the matter's live Evidence documents in `meta`; a hold under key `event:<id>`; `legal_void_entry` undoes it. The firm reads events minus the held ones and never writes one. Since v2.6209 (punch list #220) the same four roles **swear a statement**: `legal_statement_add` / `_update` / `_print` / `_sign` write and move kind `statement` rows (the day it is about never ahead of `app_today()`; the signed copy a live Evidence document of the matter; the text frozen once signed), a hold under key `statement:<id>`, `legal_void_entry` drops a draft, and `app_settings.office_county` is theirs to change under a key-scoped UPDATE policy. The firm reads statements minus the held ones and never writes one; since v2.6244 a **dev's agent** drafts one, or changes a draft, through the dev MCP's `plan_matter_statement` / `apply_matter_statement` (`dev_legal_statement_write`, `is_dev()`, source `mcp`, tagged *dev MCP* on the Said lane) and never prints, signs or files it. `/legal-desk?account=<key>&tab=timeline` opens on the tab (the old `?legal=<key>&legalTab=timeline` redirects there). |
| Give a planned step an owner, a date type and a reminder, and read every open step across the matters (v2.9824) | dev · master_technician · assistant · controller; a person's matter, a dev alone | Legal desk → **Actions** (`/legal-desk?view=actions`) and the Timeline's plan form; `legal_action_save` and `legal_action_feed`, both gated `legal_office_can_read()` and closed to an archived caller. The save refuses a matter that is closed or written down, and an owner who is not an active office person with a login. The firm reads none of the three. |
| Add or edit a collections law firm (name, handling person, email, fee model), and color the Texas counties each firm covers | dev · master_technician (the owner since v2.6756, punch list #188 row 26; dev only before) | Settings → Jobs, bills and liens → Collections law firms (plural since v2.5756, punch list #144: a card per active firm, **Add a firm**, and the county map whose **Save counties** writes `legal_firm_counties` — one live row per county until v2.6227, since then one per firm per county with at most one first call per county, every door (the picker, **Firms…**, and the firm window's **Extend coverage…** since v2.6221) saving through `legal_save_county_coverage` (`is_master_or_dev()` since v2.6756, `is_dev()` before; every county read before any is written, a stale county refused, nothing written on a refusal); owner-or-dev insert/update (`20261109002000_dev_gates_jobs_billing.sql`), no delete; the office roles read the table; since v2.5758 the map also reads the billed jobs, `legal_matters`, `address_geocodes` and `customer_addresses.county` to draw today's cases as dots, reads only), or the Legal desk's firm window from the firm's name in its header (v2.4711; the window is read only for the office roles), or since v2.5792 **Firms…** on the desk, the same Settings block in a window over it for the owner or a dev (`legal_firms` insert/update policies; `canEditFirm` in `LegalDeskPage.tsx`). **Replace with a new firm…** in that window calls `legal_replace_firm` (v2.4712, dev only): it retires the old firm, revokes its link and adds the new one in one transaction, and refuses while an account is still with the old firm; since v2.6233 (punch list #222) it shows only for a firm that covers no county — a firm with counties hands them to another firm or a new one through the window's **Hand off counties…** (`legal_hand_off_counties`, dev only: the receiver becomes first call there, a live matter never moves, the giver retired with it only when nothing is left) and is retired as its own step through **Retire this firm** (`legal_retire_firm`, dev only: never with a county, a live matter, or as the only firm). Several firms may be active at once since v2.5756 (the one-active index from v2.4641 is dropped); since v2.5792 the desk releases to the firm that covers the account's venue county (`lib/legal/firmForAccount.ts`, the office's switch on a two-county account), to the one active firm while no county is colored, and holds **Mark attorney ready** when no firm covers the county. |
| Read the firm's answers to Start here (v2.4821) | dev, master_technician, assistant, controller | The Legal desk's firm window; opening it stamps them read (`legal_firm_intake_seen`, `legal_office_can_read()`). The firm writes them only from its portal (`submit-legal-portal`, kind `intake`). |
| See the "N Collections accounts await your review" Needs You card | dev only | Dashboard |
| Keep the catalog of themes on the record: add a theme, edit its words, retire or bring one back, keep one the agent proposed (v2.6545, punch list #269 T1); the marks under a theme are a dev's too, and `hr_agent` reads both tables and inserts a proposed row only | **dev only** (`is_dev()` on `legal_themes` and `legal_theme_marks`, no delete policy) | Settings → People & teams → Themes on the record |

Owner decision 2026-09-11: only a dev releases;
the office asks with a note.
A wider pool is one `CREATE OR REPLACE` on `legal_mark_attorney_ready`.

**The firm's portal** (v2.3319): `legal_portal_links` is office-read, every column but the token (hash-only at rest since v2.4647, migration `20261006072618`: the raw column is held empty, each live key sits in Vault;
the service role reads the firm's own through `legal_portal_link_token` / one by id through `legal_portal_link_token_by_id` for the emails, and since v2.4750 the office reads every live key back through `list_legal_portal_links`, the window's list);
the links — the firm's own and one per person at the firm since v2.4750 (`purpose`) — are created/rotated/turned off by the Collections managers (`create_legal_portal_link`, `rotate_legal_portal_link`, `revoke_legal_portal_link_by_id`;
the older `mint_legal_portal_link` / `revoke_legal_portal_link` still work on the firm's own;
since v2.4756 create and rotate take the address the office picked, checked by `legal_portal_address_problem`, and `legal_portal_misses` — wrong keys by caller IP, read and written only by the service role through `legal_portal_guess_gate` — throttles a guesser at ten misses an hour;
since v2.8225 the same count, under a key for the person and a key for the firm, holds the confirmation emails `submit-legal-portal` sends to three per person and twenty-four per firm an hour);
the same roles email it to the firm (`legal-send-firm-link`, v2.4624: JWT checked in the handler, then `legal_office_can_read`;
the function reads the token from Vault, never the office).
The office previews the portal by firm id, signed in (`/legal?firm=<id>&preview=1`;
`legal-portal` checks `legal_office_can_read()` on the caller's own session).
The public page (`/legal?t=`) has no session — the token is the capability — and the `legal-portal` function reads through the service role, returning only with-firm matters and only the entries the office marked to counsel.
Since v2.4755 it also reads `users` (name, phone, role) for the real, unarchived assistants and controllers under the service role and sends the firm the office number, the assistants' first names and each controller's own phone (`officeContacts`, `_shared/legalOfficeContacts.ts`);
no email addresses.
Since v2.6549 it also sends each matter's themes (`legal_themes`, `legal_theme_marks`, dev-only tables read through the service role): the kept marks on the documents and entries that travel, as words and counts, never a why, a who or a proposal;
the firm cannot mark.

**The firm's acts** (v2.3322): `submit-legal-portal` writes `legal_matter_entries` rows (`via_portal = true`) under the service role — fees, costs, steps, questions, payments received — only on matters with the token's firm and in the with-firm set.
The office (the same four roles) answers, applies and acknowledges them from the desk;
the firm cannot mark anything paid or touch a job.

**The firm's emails** (v2.3325;
every office event since v2.4649): `legal_firm_recipients` and `legal_notification_queue` are office-read, and the queue is written only by triggers, which since v2.6283 queue every office act and only while the firm has the matter (`released_at` set;
a pull-back clears it), the dispatcher reading each digest line's source again so the firm reads nothing the portal hides (`legalDigestShows`);
since v2.8228 the dispatcher claims its rows before it sends through `legal_notify_claim_events` and `legal_notify_claim_digest`, which only the service role may call;
the firm manages its people through `submit-legal-portal` (service role);
confirm and unsubscribe are public token links on `legal-notify-dispatch`.
The office's two overrides — `legal_firm_set_paused`, `legal_firm_recipient_remove` — are the Collections managers'.


## Job accounts at a supply house (v2.3423)

`job_supply_house_accounts` (one row per job × house: requested · open · not needed) is **readable by anyone who can read the job's operational activity** — `can_read_job_activity(job_id, false)`: dev, the job's master, adopted / shared assistants, a primary who is one of the job's people (`is_job_people`, since v2.7929, punch list #400: before it any primary passed, and with money lines too), and the crew on the job's team — because the field reads the status at the counter (PR 2's strip).
**Writes:** the office (`is_office_staff()`: dev, master_technician, assistant, controller) inserts, updates and deletes any status;
any job reader may insert a `requested` row attributed to themselves (`requested_by = auth.uid()`) — the field's one-tap ask.
Marking an account opened or not needed is office-only, and so are **Change this…** and **Take the mark off** on a not-needed chip's sheet (v2.7345, the client's `isOfficeRole`;
the field reads the sentence and neither press);
who marked it not needed and when (`not_needed_by`, `not_needed_at`, v2.7356) is stamped by the table's trigger, never taken from the client, and the marker's name reaches every job reader through `list_job_account_strip` (`docs/migrations/20261115230000_job_account_not_needed_stamp.md`).
`supply_houses.job_accounts` and `supply_house_contacts.role / phone` follow their tables' existing office (+ estimator) write predicates;
a new policy lets **every authenticated user read unarchived `job_accounts` contacts** (name + phone for the Call button) while other contacts stay office + estimator.

The strip's read is the RPC **`list_job_account_strip(uuid[])`** (v2.3424) — `SECURITY DEFINER` with the same gate inside (`can_read_job_activity(job, false)`), so the crew sees the houses that expect an account and each house's job-accounts rep without a direct `supply_houses` read;
`authenticated` + `service_role` may execute, never `anon`.
The field's ask writes a `dispatch_requests` row as themselves (`dispatch_requests_insert`: `from_user_id = auth.uid()`);
closing it from the errand card is the inbox's existing closer set (dispatch group members and dev).

The evidence rule (v2.3430) — `list_job_account_evidence_gaps()` / `count_job_account_evidence_gaps()`, the Needs You card, the Pipeline *No job account* chip and the Held for suppliers *Bought, no account* filter — is gated inside on `is_office_staff()` (dev, master_technician, assistant, controller);
every other role gets the empty answer, and the RPCs are never executable by `anon`.
The move window's Needs You line (v2.5723) reads `count_supply_house_move_window()` under the same gate — the zero row for every other role.

## Job accounts from the bid (v2.3451)

`supply_house_invoice_move_requests` (punch list #132 PR 3, `20261020130000`: the asks to a house to move a still-current charge onto a job account, and their confirmations) is **office-only on all four verbs** — `is_office_staff()`: dev, master_technician, assistant, controller — the same hands that work Accounts payable.
The emailed ask itself is sent by the `request-job-account-move` edge function (same role set, training accounts refused), which writes the ask rows with the service role, attributed by `requested_by`.

Estimators get the job-account tools on **jobs opened from a bid** only, through `estimator_can_reach_job_account(job_id)` (`is_estimator()` and `jobs_ledger.bid_id` set): they read and write `job_supply_house_accounts` rows for such jobs (so an estimator may mark an account opened or not needed — the owner's call, 2026-09-14), read the send log for them and insert their own send rows (`supply_house_job_accounts.bid_id`), call `list_job_account_strip` and `job_account_job_identity` for them, and read `list_bid_job_account_strip` for any bid (office set or estimator).
They still read no `jobs_ledger` row, no invoice, and no balance — the money side of job accounts stays office-only.
Since v2.5647 (punch list #129, `20261019070000_bid_money_strip.sql`) **the job's people** (`is_job_people`: the office, the job's account manager, the bid's estimator or account manager and, since v2.6694, the author of the signed estimate the job came from) read the money of the newest job opened from a bid through `list_bid_money_strip(p_bid_ids)` — the job's customer columns, its bills, its payments and its live promises, as rows the client's bill-truth and promise kernels take — SECURITY DEFINER, no entry for a bid whose job they are no person of;
still no `jobs_ledger` row of their own.

## Submittals (v2.3460 · v2.3464 · v2.3465 · v2.3485 · v2.3487 · v2.3528 · v2.3543 · v2.3544)

The Submittals tables are **pricing-side data on the bid**: `bid_specified_products` (the plan schedule's specified product per tag, v2.3460), the four reason / lead-time columns and `product_status_override` on `bid_quote_lines` (v2.3460 / v2.3464), `bid_submittals` and `bid_submittal_items` (the revisions and their rows, v2.3465), and the private `bid-submittals` storage bucket.
One audience for all of them, the RFQ store's: **dev · master_technician · assistant · controller · estimator** (`is_pricing_sharer()`), on bids `can_access_bid_for_pricing(bid_id)` admits — read and write alike (`can_access_submittal(id)` walks an item to its revision's bid;
the bucket policies key on the first path folder being the bid id).
**primary and superintendent** never reach them (they never reach Pricing);
**subcontractor and helpers** have no Bids access at all.
The review room (v2.3485: `bid_submittal_rooms` · `bid_submittal_people` · `bid_submittal_events`, helper `can_access_submittal_room`) has the same office audience — rooms and people read/write, events read + insert.
**`send-submittal-room-link`** (v2.5026) reads the person as the caller, so the same policies decide who may email a link;
it refuses a training account and a digital twin, then, with the service role, mints a missing personal token and inserts the `link_sent` event.
Nobody outside the company touches the tables or the bucket directly: the room page reads through `get-submittal-room` (the room's or a person's token is the credential;
service role behind it;
a staff session or `?preview=1` never counts as a view) and downloads through `open-submittal-pdf`, which mints a 300-second signed link server-side — the `open-test-report-pdf` pattern.
Anyone with the room link can read;
deciding needs an identified person (`submit-submittal-review` `identify` — self-asserted name and email, decision 6) whose `may_decide` is true, on the newest shared revision (v2.3487).
The office never answers as the GC there (v2.4599): the function refuses identify, ask and decide from a verified session of any role that opens Bids, or with `?preview=1`;
the office enters a GC's answer from the tab, under its own name.
Read-only training mode and the twin write fence cover every table (all three appliers run in each migration).
**The procurement log (v2.4083, `20260928204228_bid_procurement_log.sql`)**: `bid_procurement_items` (per submittal tag or a hand row — ordered, PO, the house's expected date, delivered, note) and `bid_procurement_updates` (a sent update's snapshot, changes and line, who / to whom) carry the bid-pricing role list **and** `can_access_bid_for_pricing(bid_id)` for every verb, like `bid_payment_schedule_rows`;
both read-only appliers and the twin write fence run.
Released and required are derived on the client, never stored.
**`bid_submittal_takeoff_choices`** (v2.4107, `20260929015024_submittal_takeoff_choices.sql`;
the estimator's ticks in Choose from the takeoff) carries the same role list **and** `can_access_bid_for_pricing(bid_id)` for every verb;
both read-only appliers and the twin write fence run.
- `bid_submittal_messages` (v2.3528): pricing sharers read on rooms of bids they can price and insert `office` / `system` entries;
  outsiders' asks are written by `submit-submittal-review` under the service role, token-validated, five an hour per person.
- `bid_submittal_tasks` (v2.3544): pricing sharers select, insert and update on bids they can price (the office queues a robot task, confirms or cancels it);
  the twin never reaches it through RLS — `twin-mcp` claims, writes `result` and flips the status with the service role.
  Both read-only appliers and the twin fence run on the table.
  `bid_specified_products` rows a robot wrote read `source = robot` and stay out of the picks and the compare until `confirmed_at` is set by a pricing sharer.

### Robot rounds (v2.5733, punch list #142)

Only active human dev writers see the pickup switch or can call set_astra_pickup successfully.
The server checks the Console’s personal permission before revealing a result.
Automatic pickup needs no estimator.
Only the assigned human can open its work.
A trainee can compare after sending, with no approval or adoption through that comparison.

Assigned dev, estimator, master technician, assistant and controller users can request an Astra count on an eligible saved plumbing bid set to Beside me.
Only the current owner can move or undo an active queue ticket.
Operators see status without draft access on other bids.
Read-only, archived and digital twin accounts cannot request or reorder manual counts.

`robot_agents()` (the Console's status rows, which name robot keys) and `robot_rounds_stop()` (**Stop the rounds** / **Start again** on one key) answer only a `dev` or a `master_technician`, checked inside the SECURITY DEFINER functions;
everyone else gets no rows or a refusal.
`robot_progress()` and `robot_run_signals()` (v2.5732, the bar on the bid and *Read the run*) answer the bid roles — dev, master, assistant, controller, estimator — and select no money column.

## Development page (v2.6040+)

- The page itself opens for every signed-in office role;
  an estimator reads it with no money (`readDoor.ts`, v2.6053).
- **The Photos look (v2.6371, punch list #247)**: the row reads `uploaded_photos` scoped to the site's jobs and bids, a `security_invoker` view, so each photo table's own policy and the ledger's scope decide what the reader sees — the office sees every source, a text's picture only where `message_attachments` lets the role read it (`canSeeMessagePhotos`);
  the view joins each job photo to its job under the reader's own rules, so an estimator, who has no `jobs_ledger` read, sees only the text and email pictures on the site's jobs and bids (the live walk of 2026-11-03), and since v2.6469 the estimator's look says the crews' photos are for the office rather than *Nothing filed yet*.
  No new gate.
- **Costs on the Jobs & bids table (v2.6215)**: dev and controller only (`canSeeSiteCosts`, `src/lib/developments/siteCosts.ts`) — each job's parts buckets and sub labor as one figure, the same number the Job window's profit band shows.
  Masters, assistants and estimators see no Costs column.
- **The Change orders look (v2.9549, punch list #491)**: a change order's amount draws for a dev or a controller alone (`canSeeSiteCosts`), in the list, the site's sum, the count tile's card and History.
  Every other reader of the page sees each row, its state and its days with no amount.
  Since v2.9579 **Bill it** and the door to a bill are offered by the office door alone (`canBill` in `siteChangeOrders.ts`), so an estimator, who has no Job window, keeps a row's words with no press.
  The group *From the GC desk* is gated apart, by `gcDeskSeatFor` over the view `gc_change_orders_office`, written above.
- **The Scoreboard on the Money look (v2.6407, punch list #250)**: dev and controller read all nine columns (`scoreboardColumnsFor(canSeeSiteCosts(role))`, `src/lib/developments/scoreboard.ts`) — hours, days, labor, subs, parts, overhead, earned, cost and profit — and the overhead day share reads the job day ledger as the Job window's Burn does;
  a master or an assistant reads Hours · Days · Earned, no wage and no cost, through the office door's own `jobs_ledger` reads and the clock's rows under their policies (`people_pay_config` is closed to the role, so a wage would read $0, and the column is not drawn);
  an estimator keeps the one line with no money.
  Since v2.6457 an open job lists its rows: dev and controller every kind with its dollars, the card holders read through `mercury_debit_card_user_links` and `mercury_debit_card_nicknames` (and the card id alone out of `mercury_transactions.raw`) under their own policies, and who sent each bill and booked each payment;
  a master or an assistant the people alone with hours and days (`scoreboardMembers` with `seesCosts` false), the roster's `people.account_user_id` read only to find the viewer's own row.
  `people_crew_jobs` and `people_hours_recorded` are closed to a master without payroll approval (`is_pay_approved_master`), so for that reader the board takes the hours from `get_man_hours_by_job` (definer, dev · master · assistant · controller) and leaves Days out.
  Since v2.6467 the line under *Right now* follows the same split (`scoreboardHeadline(model, seesCosts)`): the full board names a job's cost or profit, the leader's board speaks in hours and earned dollars, so no cost reaches a leader through it.
  Since v2.6534 **Print cost summary** under the board is drawn for a dev or a controller alone (`canSeeSiteCosts`) and prints only what the board's own reads returned, a read still out as a dash.
  Since v2.6558 the cuts by part of the site and by person and the window this month or 90 days (`scoreboardCuts.ts`) draw for the same readers: the person cut carries labor dollars for dev and controller alone, and the window is offered only where the clock's days read, so a master on the man-hours fallback keeps the whole-life board.
- **The Timeline on the Money look (v2.6493, punch list #257)**: dev and controller only (`canSeeSiteCosts`);
  the third view chip is not drawn for any other role, and a device that remembered the view for another role opens on the money.
  It draws from the cost rows the Costs column reads and the clock's rows the Scoreboard reads, and for the fuel split reads `mercury_category_tags`, `mercury_category_tag_members` and `mercury_transaction_drag_sort_assignments` once for the site under the reader's own policies (a refused read leaves the fuel on the card line and the chart says so);
  since v2.6499 the value line reads `reports` and `job_pct_events` by job id under the same policies the Job window's chart reads them (a refused read leaves the value line off and the chart says so);
  since v2.6498 the amber band reads the job day ledger as the Scoreboard's Overhead does, through one session cache, so the two views charge one ledger.
  No new gate.
- **The material location report** (v2.6533, punch list #268): the Development page's Jobs & bids look offers **Print the material location report** to the office door alone (`developmentDoorFor`, the roles with a `jobs_ledger` read).
  The window reads `job_places`, `job_containers` and `job_material_movements` over the site's job ids under the tables' own gate, `on_site_can_touch_job(job_id)` (→ *Materials on site*), so a job the reader may not touch returns no row and prints nothing;
  an estimator, who comes in the overview door with no `jobs_ledger` read, never sees the press.
  No new policy, no RPC.
  Since v2.7079 its **By part** reading also reads the site's `on_site_part_ties` under that table's own select policy (→ *Materials on site*), and `?report=materials` opens the window only for the office door.

## Bid version locks (v2.6234)

- A version has an owner (`bid_versions.owner_user_id`: who made or adopted it).
  The owner may lock it (`locked_by`);
  then only the holder, a dev or a master writes its counts, takeoff, prices, CountTooling projects and plan sets, and only they may rename it or turn the lock.
  Enforced by database triggers (`bid_version_write_guard`, `price_book_version_write_guard`, `bid_versions_lock_guard`), so an import or a paste cannot write through it;
  since v2.8324 `bid_versions_lock_guard`, `document_builder_sends_guard` and `gc_difficulty_ratings_guard` let a row through when a customer merge alone moves it (`customer_merge_moves_only`: the merge's transaction flag `app.merging_customers` up and the row changed in its customer column alone);
  the service role's fenced robot verbs are not kept out.
  Off by default;
  reads, sends, adopts and copies never blocked.


# Documentation index

> One-stop map of every doc in this repo: what it's for and when to read it. Entry order for agents: [`../CLAUDE.md`](../CLAUDE.md) (hard rules) → [`../AGENTS.md`](../AGENTS.md) (login, constraints) → [`AI_CONTEXT.md`](./AI_CONTEXT.md) (overview) → the specialist doc for your task (below). Every doc under `docs/` has exactly one row here: a new doc adds its row, a retired doc removes it, a doc whose purpose or status changes amends its row (`../CLAUDE.md` → *Amend, don't add*).

## Reading order for a new agent

1. [`../CLAUDE.md`](../CLAUDE.md) — hard rules (migrations, deploy tracks, conventions). Loaded automatically in Claude Code.
2. [`../AGENTS.md`](../AGENTS.md) — dev login, the two agent write roles, non-negotiable constraints, migration-ledger repair.
3. [`AI_CONTEXT.md`](./AI_CONTEXT.md) — project overview: systems, concepts, file map, patterns, starter glossary.
4. The specialist doc for your task — the tables below.
5. [`recent-features/`](./recent-features/) — one `v2.NNNN.md` fragment per PR since the 2026-08-20 cutover; [`RECENT_FEATURES.md`](./RECENT_FEATURES.md) is the frozen archive before that (grep it, never read it top-to-bottom; ~21k lines). Between them, the history of any surface you're touching. Unfinished work lives in [`../to-dos/`](../to-dos/README.md) and on the in-app Punch list.

## Reference

| Doc | Purpose |
|---|---|
| [`PROJECT_DOCUMENTATION.md`](./PROJECT_DOCUMENTATION.md) | Full technical reference: schema, pages, features. Documents the core tables in depth; feature sections carry the rest. §20 is GC mode (`/gc`; every GC table's door is `src/lib/gc/doors.ts`). |
| [`ACCESS_CONTROL.md`](./ACCESS_CONTROL.md) | Authoritative role/permission matrices for all 9 roles, plus the database agent roles. Prefer this over role notes in other docs. |
| [`ADDING_A_NEW_ROLE.md`](./ADDING_A_NEW_ROLE.md) | Step-by-step checklist for adding a role. |
| [`GLOSSARY.md`](./GLOSSARY.md) | Domain terms, abbreviations, feature names. |
| [`COUNSEL_MEMO_GC_ON_NOTICE_2026-09-22.md`](./COUNSEL_MEMO_GC_ON_NOTICE_2026-09-22.md) | Counsel's memo on the § 53.056 packet and the collection path when a GC goes dark — the letters, letter two, the § 53.057 retainage notice, the owner's three questions and the piles the Lien desk implements. |
| [`recent-features/`](./recent-features/) | One `v2.NNNN.md` fragment per PR since 2026-08-20 — the home for per-feature detail (pairs with `src/content/releaseNotes/v2.NNNN.ts`). |
| [`RECENT_FEATURES.md`](./RECENT_FEATURES.md) | Frozen 2026-08-20: the pre-cutover changelog, one entry per PR. Grep only. |
| [`migrations/`](./migrations/) | One `.md` fragment per migration since 2026-08-20 (format in its `README.md`). |
| [`MIGRATIONS.md`](./MIGRATIONS.md) | Frozen 2026-08-20: pre-cutover migration history, the baseline-squash story, best practices and rollback notes. Pair with `npm run check:migration-drift`. |
| [`EDGE_FUNCTIONS.md`](./EDGE_FUNCTIONS.md) | Reference for every Supabase Edge Function (deploy is manual — `../CLAUDE.md`). |
| [`dev-mcp/README.md`](./dev-mcp/README.md) | The MCP server a dev's coding agent reads the app through — as the dev, GET-only: connect, the verbs, what the door refuses, the call log. |
| [`dev-mcp/SERVER_NOTES.md`](./dev-mcp/SERVER_NOTES.md) | What each version of that server added and why, oldest first. A new version adds its note here, not to the function's source. |
| [`twins/HANDOFF.md`](./twins/HANDOFF.md) | The digital-twins program as it runs: what is live, the gates, day-to-day operation, open threads. The rest of `twins/` is what the robots read (briefs, guides, kickoffs — bundled into twin-mcp); the MCP servers' addresses and naming are in [`../to-dos/mcp-servers.md`](../to-dos/mcp-servers.md). |
| [`BILLING_FLOWS.md`](./BILLING_FLOWS.md) | Billing system map: job lifecycle, invoices/break-offs, the three billing channels, Stripe test/live plumbing, payments, send-backs, cleanup — plus the live-test safety brief. |
| [`MESSAGES_ARCHITECTURE.md`](./MESSAGES_ARCHITECTURE.md) | Messages system map: the contact spine, the thread and its slots, Follow up, the flows and the morning run, the channels (Quo texts, email in and out, the portals, push, files), who sees what, the switches and crons, the live test recipe, deploy, what is open — pointers into the code and the plans. |
| [`WALK_KIT.md`](./WALK_KIT.md) | The walk kit (punch list #142): `npm run walk` runs the Messages loop on prod end to end on the company's own inbox and number, prints what landed where with times, and cleans up, from any checkout and every night from GitHub Actions; the flags, the owner's-presses and fallback walks, what it touches and leaves, the SQL to read it yourself. |
| [`ANDROID_EMULATOR.md`](./ANDROID_EMULATOR.md) | The Android emulator: a device shaped like a Galaxy S23+ on Android 17 that a session drives with `scripts/android-emulator.sh` (open a page, look, tap, type, rotate, the console, a sign-in link that is never printed), what to install, and what only a real phone proves. |
| [`PAY_RECONCILE_AGENT.md`](./PAY_RECONCILE_AGENT.md) | Pay sends: the five SQL functions an agent records/links/splits/files through, `npm run pay:backfill`, the reading rules (Tristen via Taunya, "Week − 500", client-direct), and the Postgres test bed. |
| [`REPORT_SUBSCRIPTIONS.md`](./REPORT_SUBSCRIPTIONS.md) | The Report Subscriptions system: streams, request tables, cron dispatchers, fresh-at-send builds, My Email Schedule — and the checklist for adding a stream. |
| [`BIDS_SYSTEM.md`](./BIDS_SYSTEM.md) | Bids navigation, role access, workflow and schema. |
| [`CONTRACT_FORMS.md`](./CONTRACT_FORMS.md) | Contract Forms: a Book entry that is an uploaded PDF with dev-placed entry boxes the signer fills as the real page; FormSchema reference, agent draft→preview workflow, out-of-band storage. |
| [`HR_FILES.md`](./HR_FILES.md) | Dev-only People → HR employee files: schema, access model, the `hr_agent` writing convention. |
| [`COST_BATCHES.md`](./COST_BATCHES.md) | Cost batches: the audited, reversible entrypoint for moving job cost — the two RPCs, the `cost_agent` role, the agent convention. |
| [`CREW_PNL_DATA_FLOW.md`](./CREW_PNL_DATA_FLOW.md) | Crew P&L inputs/transforms/outputs + incident log (partial-data failures). |
| [`SALARY_CLOCK_SESSIONS.md`](./SALARY_CLOCK_SESSIONS.md) | Salaried auto-session sync behavior. |
| [`TIME_AND_ZONES.md`](./TIME_AND_ZONES.md) | Company timezone rules (`APP_CALENDAR_TZ`), instants vs wall-clock. |
| [`WORKFLOW_FEATURES.md`](./WORKFLOW_FEATURES.md) | Workflow page: stage management, line items, financials. |
| [`PRIVATE_NOTES_SETUP.md`](./PRIVATE_NOTES_SETUP.md) | Notes-for-Office + line items + projections on workflow steps. |
| [`E2E_SMOKE.md`](./E2E_SMOKE.md) | Playwright Tier-1 smoke suite: coverage, auth, extension rules (read-only, structural, non-gating). |
| [`SESSIONS.md`](./SESSIONS.md) | Advisory parallel-session ledger on GitHub (`refs/claims/*`): claim `v2.NNNN`/migrations/punch-list numbers (`npm run claim`), session cards, `npm run sessions` board with collisions, `--brief` for agents on other machines. |
| [`HELP_MEDIA_PLAN.md`](./HELP_MEDIA_PLAN.md) | Help-guide screen recordings: the standing conventions + the shortlist with capture scripts. |
| [`HELP_SHARE_CARDS.md`](./HELP_SHARE_CARDS.md) | Help-guide share pages and cards (`/g/<slug>/`): what a texted link shows, what the author gets right, how to check. |
| [`TEAM_FEEDBACK_RETIRED_QUESTIONS.md`](./TEAM_FEEDBACK_RETIRED_QUESTIONS.md) | The scripted questions the Team Feedback wizard asked before the crew deck replaced it; kept so the wording is never lost. |
| `../src/content/help/*.md` | User-facing help guides (ship with features — `../CLAUDE.md`). |
| `../src/content/training/<slug>/` | Training courses as markdown (`course.md` with the stated `lessons` and `minutes`, the lessons with their `{{figure:…}}` lines, `final-bank.md`), parsed by `src/lib/training/courseContent.ts` (the figures by `figures.ts`, drawn from `src/components/training/figures/`; the trade words' first use by `tradeTerms.ts`), whose test is the gate (Glossary *Training · course · pass*). |

## Runbooks and one-time setup

| Doc | Purpose |
|---|---|
| [`DB_FREEZE_RUNBOOK.md`](./DB_FREEZE_RUNBOOK.md) | App looks "database down": lock-pileup vs instance-stall triage (`/db-freeze` runs it). Read BEFORE restarting anything. |
| [`MAIL_BACKFILL.md`](./MAIL_BACKFILL.md) | Filing old mail from the office's mailboxes onto Pipeline jobs, for the record: the run's commands, its never-tag list and what it may never do. |
| [`runbooks/AGENT_APP_CRASH_INVESTIGATION.md`](./runbooks/AGENT_APP_CRASH_INVESTIGATION.md) | Ordered checklist for "why did the app crash" (503s, timeouts). |
| [`runbooks/SUPABASE_INCIDENT_RUNBOOK.md`](./runbooks/SUPABASE_INCIDENT_RUNBOOK.md) | Deep Supabase incident inspection (CLI + Dashboard logs). |
| [`runbooks/CLICKPLUMBING_SENDER.md`](./runbooks/CLICKPLUMBING_SENDER.md) | Customer email from billing@clickplumbing.com, with replies to office@: the Resend DNS records, the Google Workspace alias, the order of steps, the checks and the flip PR with its 57-function deploy. |
| [`TROUBLESHOOTING.md`](./TROUBLESHOOTING.md) | White screen, RPC 404s, sign-in, load problems. |
| [`REMOTE_SCHEMA_INSPECTION.md`](./REMOTE_SCHEMA_INSPECTION.md) | Obsolete incident snapshot; kept for its generic schema-inspection queries only. |
| [`DOMAIN_CUTOVER.md`](./DOMAIN_CUTOVER.md) | The pipetooling.com → clicktooling.com cutover: exact steps, with the old domain kept as a path-preserving redirect. |
| [`DRIVE_INTAKE_SETUP.md`](./DRIVE_INTAKE_SETUP.md) | One-time Google service-account setup for the `drive-intake` edge function. |

## Architecture maps (page decomposition)

Start at [`PAGE_DECOMPOSITION_PLAYBOOK.md`](./PAGE_DECOMPOSITION_PLAYBOOK.md) — the method for breaking down god components, the current large-file inventory and the seams that span maps. Each map below is the per-surface state/coupling/extraction picture for one file or cluster; its `covers:` front matter names the files it maps.

| Map | Surface |
|---|---|
| [`APP_SHELL_ARCHITECTURE.md`](./APP_SHELL_ARCHITECTURE.md) | `src/App.tsx` (route table + providers) + `Layout` |
| [`BIDS_TABS_ARCHITECTURE.md`](./BIDS_TABS_ARCHITECTURE.md) | `src/pages/Bids.tsx` (per-tab state/coupling, extraction status) |
| [`BIDS_BOARD_FORM_ARCHITECTURE.md`](./BIDS_BOARD_FORM_ARCHITECTURE.md) | `BidsBidBoardTab` + `BidFormModal` |
| [`BIDS_TAKEOFF_TAB_ARCHITECTURE.md`](./BIDS_TAKEOFF_TAB_ARCHITECTURE.md) | `BidsTakeoffTab` |
| [`BIDS_PRICING_LABOR_TABS_ARCHITECTURE.md`](./BIDS_PRICING_LABOR_TABS_ARCHITECTURE.md) | `BidsPricingTab` + `BidsLaborTab` + `useBidPricingEngine` |
| [`BIDS_DOCUMENT_TABS_ARCHITECTURE.md`](./BIDS_DOCUMENT_TABS_ARCHITECTURE.md) | `BidsCoverLetterTab` + `BidsSubmittalsTab` + `BidsBuilderReviewTab` |
| [`BID_SUBMISSION_FOLLOWUP_TAB_ARCHITECTURE.md`](./BID_SUBMISSION_FOLLOWUP_TAB_ARCHITECTURE.md) | `BidSubmissionFollowupTab` |
| [`BIDS_AUDITS_TAB_ARCHITECTURE.md`](./BIDS_AUDITS_TAB_ARCHITECTURE.md) | `BidsAuditsTab` (the 🤖 Audits lens: questions, queue, open card) |
| [`SUBMITTAL_PROCUREMENT_PANEL_ARCHITECTURE.md`](./SUBMITTAL_PROCUREMENT_PANEL_ARCHITECTURE.md) | `SubmittalProcurementPanel` (Submittals step 8: the procurement log as orders, with its calendar) |
| [`JOBS_TABS_ARCHITECTURE.md`](./JOBS_TABS_ARCHITECTURE.md) | `src/pages/Jobs.tsx` (tab router + the page side of the Pipeline) |
| [`JOBS_STAGES_TAB_ARCHITECTURE.md`](./JOBS_STAGES_TAB_ARCHITECTURE.md) | `JobsStagesTab` + its table/row sub-files |
| [`LIEN_DESK_ARCHITECTURE.md`](./LIEN_DESK_ARCHITECTURE.md) | `LienDesk` (the Lien desk, a page at `/lien-desk` since punch list #182) |
| [`TX_COUNTY_MAP.md`](./TX_COUNTY_MAP.md) | The Texas county map file (`public/geo/tx-counties.json`): its Census source and license, how to regenerate it, how the Legal desk reads it |
| [`LIEN_RELEASE_MODAL_ARCHITECTURE.md`](./LIEN_RELEASE_MODAL_ARCHITECTURE.md) | `LienReleaseModal` (the Release of Lien window: six steps, draft, mint, signature, send) |
| [`GC_REVIEW_MODAL_ARCHITECTURE.md`](./GC_REVIEW_MODAL_ARCHITECTURE.md) | `JobsGcReviewModal` (GC statement rounds and sends) |
| [`JOBS_JOB_SUMMARY_TAB_ARCHITECTURE.md`](./JOBS_JOB_SUMMARY_TAB_ARCHITECTURE.md) | `JobsJobSummaryTab` (presentational cost-rollup ledger) |
| [`JOB_FORM_MODAL_ARCHITECTURE.md`](./JOB_FORM_MODAL_ARCHITECTURE.md) | `JobFormModal` (form sections; save-engine deep-dive) |
| [`JOBS_MODALS_ARCHITECTURE.md`](./JOBS_MODALS_ARCHITECTURE.md) | `JobsSubLaborFormModal` + `DetailJobModal` + `JobsCombineSeparateModal` |
| [`SEND_RECORD_INVOICE_MODAL_ARCHITECTURE.md`](./SEND_RECORD_INVOICE_MODAL_ARCHITECTURE.md) | `SendRecordInvoiceModal` ("Bill Customer", three billing channels) |
| [`AR_PAYMENT_MODALS_ARCHITECTURE.md`](./AR_PAYMENT_MODALS_ARCHITECTURE.md) | `BankPaymentsModal` + `CollectPaymentModal` (money-in modals) |
| [`PEOPLE_TABS_ARCHITECTURE.md`](./PEOPLE_TABS_ARCHITECTURE.md) | `src/pages/People.tsx` |
| [`PEOPLE_REVIEW_TAB_ARCHITECTURE.md`](./PEOPLE_REVIEW_TAB_ARCHITECTURE.md) | `PeopleReviewTab` (the owner's and a dev's Review analytics) + the Team Summary drilldowns and popup builder |
| [`PEOPLE_CONTRACTS_OVERHEAD_TABS_ARCHITECTURE.md`](./PEOPLE_CONTRACTS_OVERHEAD_TABS_ARCHITECTURE.md) | `PeopleContractsTab` + `PeopleOverheadTab` |
| [`PEOPLE_VEHICLES_TAB_ARCHITECTURE.md`](./PEOPLE_VEHICLES_TAB_ARCHITECTURE.md) | `PeopleVehiclesTab` (the fleet board) |
| [`DASHBOARD_SECTIONS_ARCHITECTURE.md`](./DASHBOARD_SECTIONS_ARCHITECTURE.md) | `src/pages/Dashboard.tsx` (section-based) + `DashboardFinancialsSection` + the Needs You builder `dashboardNeedsYou.ts` |
| [`MY_TIME_DAY_EDITOR_MODAL_ARCHITECTURE.md`](./MY_TIME_DAY_EDITOR_MODAL_ARCHITECTURE.md) | `DashboardMyTimeDayEditorModal` (shared clock-day editor) |
| [`CLOCK_SURFACES_ARCHITECTURE.md`](./CLOCK_SURFACES_ARCHITECTURE.md) | `DashboardTeamActiveClockStrip` + `ClockInOutButton` |
| [`CALENDAR_PAGE_ARCHITECTURE.md`](./CALENDAR_PAGE_ARCHITECTURE.md) | `src/pages/Calendar.tsx` |
| [`ESTIMATES_TABS_ARCHITECTURE.md`](./ESTIMATES_TABS_ARCHITECTURE.md) | `src/pages/Estimates.tsx` (the router and the detail page's wiring) + its engine `useEstimateDetailData` + the list `EstimatesListPage` |
| [`DOCUMENTS_PAGE_ARCHITECTURE.md`](./DOCUMENTS_PAGE_ARCHITECTURE.md) | `src/pages/Documents.tsx` (the four ledgers + Search) |
| [`SENT_COPIES.md`](./SENT_COPIES.md) | Sent copies: the record of every send with the copy as it went (`sent_documents`, `src/lib/sent/`), the plan and what is wired |
| [`WORKFLOW_PAGE_ARCHITECTURE.md`](./WORKFLOW_PAGE_ARCHITECTURE.md) | `src/pages/Workflow.tsx` (region-based) |
| [`PROJECTS_FORECAST_TABS_ARCHITECTURE.md`](./PROJECTS_FORECAST_TABS_ARCHITECTURE.md) | `ProjectsForecastSpecificTab` + its stage modal + `ProjectsJobHistoryDayModal` |
| [`MATERIALS_TABS_ARCHITECTURE.md`](./MATERIALS_TABS_ARCHITECTURE.md) | `src/pages/Materials.tsx` + `SupplyHousesTab` |
| [`BANKING_TABS_ARCHITECTURE.md`](./BANKING_TABS_ARCHITECTURE.md) | `src/pages/Banking.tsx` + the Accounting and By category (Drag Sort) tabs + `MercuryTransactionAllocationsModal` |
| [`PROSPECTS_TABS_ARCHITECTURE.md`](./PROSPECTS_TABS_ARCHITECTURE.md) | `src/pages/Prospects.tsx` + `TeamProspectsTab` |
| [`CHECKLIST_TABS_ARCHITECTURE.md`](./CHECKLIST_TABS_ARCHITECTURE.md) | `src/pages/Checklist.tsx` + `ChecklistTechTreeTab` |
| [`QUICKFILL_ARCHITECTURE.md`](./QUICKFILL_ARCHITECTURE.md) | `src/pages/Quickfill.tsx` (section framework) + `QuickfillScheduleSection` |
| [`JOB_TALLY_ARCHITECTURE.md`](./JOB_TALLY_ARCHITECTURE.md) | `src/pages/JobTally.tsx` |
| [`MATERIALS_ON_SITE_ARCHITECTURE.md`](./MATERIALS_ON_SITE_ARCHITECTURE.md) | Materials on site (punch list #209): the ledger of what is in a job's cages and boxes — `src/lib/materials/onSite*.ts`, the On site tab, Jobs → Materials, the five tables, the dev MCP's `read_on_site` and plan → apply verbs, the gaps |
| [`SCHEDULE_DISPATCH_ARCHITECTURE.md`](./SCHEDULE_DISPATCH_ARCHITECTURE.md) | `ScheduleDispatchHub` + `ScheduleDispatchHubPage` |
| [`SETTINGS_TABS_ARCHITECTURE.md`](./SETTINGS_TABS_ARCHITECTURE.md) | `src/pages/Settings.tsx` + `SettingsDashboardTab` |
| [`SUB_PORTAL_ARCHITECTURE.md`](./SUB_PORTAL_ARCHITECTURE.md) | `src/pages/SubPortal.tsx` (the public sub portal) |
| [`TWIN_MCP_SERVER_ARCHITECTURE.md`](./TWIN_MCP_SERVER_ARCHITECTURE.md) | `supabase/functions/twin-mcp/index.ts` (the twin MCP server) |

## Plans

A plan's own status line (top of the file) is the one place its progress is recorded; leftovers that outlive a plan go to [`../to-dos/`](../to-dos/README.md). A plan stays here after it ships because the fragments link to it — its row just says so.

| Plan | Purpose | Status |
|---|---|---|
| [`MESSAGES_SWITCH_ON_HANDOFF_2026-10-14.md`](./MESSAGES_SWITCH_ON_HANDOFF_2026-10-14.md) | Switching Messages on: where Quo stands (texts in live since 2026-10-14, every switch still off), the owner's presses in order, and the Quo facts that matter (the live webhook is API-made id 43696, how to rotate its key, never a settings-page webhook). | open: the switch-on is the owner's |
| [`MESSAGES_BUILD_PLAN.md`](./MESSAGES_BUILD_PLAN.md) (its parent [`MESSAGES_PLAN.md`](./MESSAGES_PLAN.md) holds the why and the owner's decisions; both moved from `spike/gc-mode` 2026-10-14, the prototypes and mock-ups stay there) | GC Messages, cuts 1–10: every call, text and email with a trade partner, an architect or a GC project's customer in one thread per person, Follow up, the flows read from facts, quick replies, Quo texts, the bids@ reader, files out, the customer page, Bill day, the phone; §3 the data, §5–6 the kernels and functions, §7 the owner's decisions, §8 what is left out, §11 the lead's ledger of wave 2 (what merged in what order and the rules the queue taught). The map is [`MESSAGES_ARCHITECTURE.md`](./MESSAGES_ARCHITECTURE.md). | shipped: wave 1 2026-10-12, wave 2 complete 2026-10-14 03:08 UTC (150 PRs); live walk 2026-10-14 with three fixes v2.5514–v2.5516; the owner's open decisions in its §7 |
| [`MESSAGES_RESIDENTIAL_BUILD_PLAN.md`](./MESSAGES_RESIDENTIAL_BUILD_PLAN.md) (with [`MESSAGES_RESIDENTIAL_HANDOFF_2026-10-13.md`](./MESSAGES_RESIDENTIAL_HANDOFF_2026-10-13.md) and [`MESSAGES_LIVE_WALK_2026-10-14.md`](./MESSAGES_LIVE_WALK_2026-10-14.md) beside it; moved from `spike/gc-mode` 2026-10-14) | Messages for the company's own customers: the GC Messages spine extended to residential customers, leads, subs, supply houses and candidates — `/messages` with Follow up's lanes (New, Needs a reply, We owe them) and Sort all, the thread window and its reply box, the job window's Note · Text · Email, Job Mode's **Message the customer** and the tech's quick replies, the two inboxes, the reply push, the Settings cards under Phone and texts (R0–R9, 68 PRs v2.5389–v2.5504, then the live test's seven fixes to v2.5528). Its homes on main: GLOSSARY **Messages · thread · contact** and its build list, ACCESS_CONTROL's Messages lines, PROJECT_DOCUMENTATION §22, EDGE_FUNCTIONS (quo-send, quo-webhook, gmail-sync, messages-email, messages-notify), the guides under Messages in `src/content/help/`. | shipped 2026-10-13; tested live 2026-10-14; the owner's open calls in its §7, the after-live items in its §9 |
| [`PUNCHLIST_HANDOFF_2026-11-08.md`](./PUNCHLIST_HANDOFF_2026-11-08.md) | The punch-list pool's hand-off of 2026-11-08: the day's deploys brought current, the migrations to push as their PRs merge, the open PRs and the sessions working them, and what the owner picked and pressed that day |
| [`PUNCHLIST_HANDOFF_2026-10-10.md`](./PUNCHLIST_HANDOFF_2026-10-10.md) | The punch-list lead's hand-off of 2026-10-10: what the evening pool shipped (52 PRs, four migrations), the one walk still owed, the owner's decisions and the night's gotchas. | handed off 2026-10-10 |
| [`PUNCHLIST_HANDOFF_2026-10-09.md`](./PUNCHLIST_HANDOFF_2026-10-09.md) | The punch-list lead's hand-off of 2026-10-09: tonight's anon-revoke window, the owed pushes and the required-check PATCH in order, open PRs, where every card stands after the owner's two decision sittings, as a table of what is left to build and who has it tonight and a table of what waits, the owner questions filed, the gotchas. | handed off 2026-10-09 |
| [`PUNCHLIST_HANDOFF_2026-10-08.md`](./PUNCHLIST_HANDOFF_2026-10-08.md) | The punch-list lead's hand-off of 2026-10-07/08: the owed pushes and deploys in order, open PRs, where every card stands, the owner questions filed, the gotchas. | done except where the 2026-10-09 hand-off says otherwise |
| [`DOCSMIT_LIEN_RUN_PLAN.md`](./DOCSMIT_LIEN_RUN_PLAN.md) | One certified-mail door (a vendor-agnostic `mail_pieces` table, an edge function per provider, an hourly poll), opened first on the Lien desk's run through the Docsmit API, then delivery driving the collections cadence. | draft, not yet agreed as a whole (the run window's shape approved 2026-10-12); built on main through 2026-10-14: PRs 1–5 (v2.5375, v2.5379, v2.5381, v2.5382, v2.5384, v2.5454), 6a and 6b through its credit line (v2.5385, v2.5455, v2.5480, v2.5482, v2.5487, v2.5521), 8 (v2.5388) and 9 (v2.5387), with the v2.5475 price fix; the standing-rule cron (7), the rest of 6b (the mailed date in the Months grid, the owner call on delivery) and the callback receiver left |
| [`ESTIMATOR_TWIN_PIPELINE_PLAN.md`](./ESTIMATOR_TWIN_PIPELINE_PLAN.md) | Umbrella plan for the plans-to-proposal estimator-twin pipeline: five waves across PT/CT/twin-mcp/harness, each ending in a live test gate. | in progress (`twins/HANDOFF.md` runs the program) |
| [`DIGITAL_TWINS_PLAN.md`](./DIGITAL_TWINS_PLAN.md) | Role-impersonating agent accounts: per-role briefs, app directory, twin identity in the schema, write fence. | in progress |
| [`RFI_LOOP_PLAN.md`](./RFI_LOOP_PLAN.md) | Cross-app RFI loop: persisted `bids_rfis` queue, CT canvas flags, the internal question lane, ct-bridge auto-pull. | in progress (status log inside) |
| [`PRICE_MATRIX_PLAN.md`](./PRICE_MATRIX_PLAN.md) | The robot price matrix: a pricing twin reads supply-house quote PDFs, structures them as kits + option groups, hands back a best-price compare. | shipped 2026-09-11 (PRs 1–6) |
| [`SUPPLY_HOUSE_RFQ_PLAN.md`](./SUPPLY_HOUSE_RFQ_PLAN.md) | Supply-house RFQs: shared quotes store, paste-back, per-part compare, the quote-link lane, the outside (hand-sent) lane. | shipped; the price-requests loop closed 2026-09-17, its open calls in `to-dos/owner-decisions-pending.md` |
| [`RFQ_ROUND2_PLAN.md`](./RFQ_ROUND2_PLAN.md) | The owner's post-lane-B RFQ build list, sequenced. | awaiting go |
| [`TAKEOFFS_REFRESH_PLAN.md`](./TAKEOFFS_REFRESH_PLAN.md) | Bids → Takeoffs refresh: Old / One at a time / Sheet behind pills, shared substrate, the book that learns, retirement criteria. | complete 2026-09-18 (PR 9 retired Old) |
| [`CONTRACT_FORMS_PLAN.md`](./CONTRACT_FORMS_PLAN.md) | Contract Forms build plan: schema/kernel → Form Studio → fill-on-page signing → staff record → the W-9. | complete 2026-09-07 (PRs 1–10; the last publish step landed with the lien waivers) |
| [`PER_GC_BID_PLAN.md`](./PER_GC_BID_PLAN.md) | Per-GC bids: contacts-ledger foundation, per-GC Won/Lost, bid→job winning-GC flow, `bid_gcs`. | phases 1–4 shipped; the retirement was punch list #7 until the owner's cut of 2026-10-26 retired it (#6192) |
| [`RUN_SUBS_PLAN.md`](./RUN_SUBS_PLAN.md) | Running subcontractors through Projects: person-id step assignment, step commitments, settlement into Sub Labor, sub-facing money view. | phases 0–4 shipped; open items in its *Explicitly out of scope* section |
| [`PERSON_IDENTITY_PLAN.md`](./PERSON_IDENTITY_PLAN.md) | Staged migration off name-text identity onto `people.id` keys; Combine-people context. | phases A–D shipped; phase E was punch list #8 until the owner's cut of 2026-10-26 retired it (#6192) |
| [`FRAGILITY_REMEDIATION_PLAN.md`](./FRAGILITY_REMEDIATION_PLAN.md) | Stripe-mode, payments_made-invariant and person-identity workstreams, with status log. | A–B shipped; C continues in `PERSON_IDENTITY_PLAN.md` |
| [`WEEKLY_MONEY_PLAN.md`](./WEEKLY_MONEY_PLAN.md) | Weekly Money Movement report, the Moneyfill weekly-close queues, the weekly_money email stream. | shipped; phase 6 was punch list #11 until the owner's cut of 2026-10-26 retired it (#6192) |
| [`PARTNERSHIPS_PLAN.md`](./PARTNERSHIPS_PLAN.md) | Partnerships: agreements, profit shares, the partner ledger. | shipped; the off toggles were punch list #6 until the owner's cut of 2026-10-26 retired it (#6192) |
| [`ONE_COMPANY_PLAN.md`](./ONE_COMPANY_PLAN.md) | One company: the master-scoping retirement, phases 1–5c. | complete 2026-09-06 |
| [`JOBS_BOARD_SCOPED_LOAD_PLAN.md`](./JOBS_BOARD_SCOPED_LOAD_PLAN.md) | Jobs board scoped loading, PRs 0–5. | complete 2026-08-19 |
| [`APPLY_PICKS_TO_COSTS_DECISION.md`](./APPLY_PICKS_TO_COSTS_DECISION.md) | The apply-picks-to-costs decision record. | decided + shipped 2026-09-02 |

## Maintenance rules (how these docs stay fresh)

- **Amend, don't add** (`../CLAUDE.md` → Working conventions): when a fact changes, edit the sentence that holds it. A new bullet, section or row only when the fact has no home yet — then exactly one. A rule carries at most one clause of reason; the incident behind it stays in the fragment that fixed it.
- **Per-feature detail goes in the PR's `recent-features/v2.NNNN.md` fragment only** (plus the one matching specialist doc). Entry docs (`AGENTS.md`, `AI_CONTEXT.md`, this index) are lean routers — no feature detail, version numbers or component inventories.
- **Surface layer**: every doc's first ~30 lines are a self-sufficient summary — what this is, when to read it, where the depth lives — readable via `Read limit=30`.
- **Density**: one fact per bullet; no paragraph longer than ~10 lines; long enumerations become tables or lists. Greppability and partial reads are what make depth-on-demand work.
- **Route, don't restate**: a shallower layer links to the deeper home with at most one hook sentence — never a compressed restatement that can drift on its own. Each fact has exactly one home; every other mention is a link.
- **One `last_updated` stamp per doc**, in frontmatter, section *names* only — never line numbers.
- **Docs ship with features**: `recent-features/v2.NNNN.md` fragment + release note per PR, `migrations/<version>_<slug>.md` per migration, `EDGE_FUNCTIONS.md` section per function, help guide per user-facing flow (`../CLAUDE.md`).
- Migration files cited in docs may live in `supabase/archive/migrations-pre-baseline/` — history was squash-baselined at `20250101000000_baseline.sql` (2026-06-04); "2027"-dated filenames there are typos from spring 2026.

last_updated: 2026-12-17

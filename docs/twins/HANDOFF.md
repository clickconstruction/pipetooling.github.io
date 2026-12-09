# Digital twins & MCP — operator handoff

---
file: HANDOFF.md
type: Handoff / State of the program
purpose: Everything a new operator needs to take over the digital-twins program — what is live, the fleet roadmap and its gates, how to run it day-to-day, where the secrets live, and the prioritized open threads
audience: The incoming twins operator (a dev), AI agents
last_updated: 2026-11-20
key_sections:
  - name: "What is live today"
  - name: "The fleet roadmap & gates"
  - name: "Where the program stands (2026-09-04)"
  - name: "Day-to-day operation"
  - name: "Secrets & access"
  - name: "Open threads, prioritized"
  - name: "Gotchas that will bite"
---

Read `DIGITAL_TWINS_PLAN.md` first for the locked owner decisions (estimator-only,
one-directional fence, assignment-is-the-grant) and `ESTIMATOR_TWIN_PIPELINE_PLAN.md`
for the plans-to-proposal build (every wave-table engineering item is BUILT as of
2026-08-30); this doc is the *current state* on top of both. `LEARNING_PLAN.md`
(2026-09-06) is the forward build list: the program's scarce resources are the
estimator's hours and her corpus, and every planned item optimizes one of the two.

## What is live today (all in prod)

- **Twin identity & fence**: `users.is_digital_twin` (PT) / `profiles.is_digital_twin`
  (CT); 🤖 banner; RESTRICTIVE write-fence policies (a twin writes only bids it created
  or is assigned — assignment IS the grant), the no-send trigger ("digital twins draft
  only: sending and outcomes are human acts"), per-twin revocable credentials
  (`twin_credentials`), `?as=twin:<role>[:n]` dev-login alias.
- **twin-mcp** (`https://mcp.clicktooling.com/twin`, the `mcp-router` Worker in front of
  `…/functions/v1/twin-mcp`) — 54 tools (the live `tools/list` is the
  count), in six families: *session + bundled docs* (`mint_session` signs into PT, CT or
  TT), *work-state reads*, *pipeline writes inside the fence*, *confidence runs*
  (backtests and shadows, each with a dispatcher), the *pricing twin*'s verbs and the
  *submittal robot*'s. `docs/EDGE_FUNCTIONS.md` → twin-mcp lists every verb by family and
  is the authoritative reference. A seat gate runs before any verb: `users.twin_kind`
  decides — a pricer key is refused every bid verb and a bid robot the pricer's; the
  submittal robot's four answer to either seat.
  Blindness is structural: `open_backtest`/`open_shadow` copy logistics only — counts,
  pricing, `bid_value`, `outcome` are never selected.
- **The Bids robot lens group** (🤖, between Bid Board and Followup):
  **Robot Board** (v2.2500; a mirror of the human board since v2.3222 — one row per
  human bid with a robot run, status before send, robot number / ours / delta after;
  ZZ shells list nowhere and open from the row), **Audits** (v2.2516–19, staff — the
  audit cockpit: name-matched diff, one-tap verdicts, sealed-shadow hold), **Scoreboard**
  (v2.2560, dev — per-axis Gate-B cards and pills; the run ledger moved into the mirror).
  **Queue** (v2.2542, dev — requested/ready robot-able bids + backtest candidates by axis,
  v2.2594) keeps `?tab=robot-queue` and opens from the **Console** (v2.3224, dev — the
  operator's desk: the Claude Desktop setup command + kickoff, the Claude Code handoff, the
  queue door, the robots' operator-lane questions, the run ledger); the Shadows lens
  (v2.2544) folded into the mirror. **The envelope** (v2.3222): the scored shadow
  opens for the estimator the moment the bid saves with value + sent date — verdicts and
  answers land in the same tables as from Audits. Dashboard: the Needs-you card
  carries a "robot bids waiting on your audit" item for dev+estimator (v2.2573).
- **The audit loop** (`FEEDBACK_LOOP.md`): twin opens an audit at pipeline end →
  human judges each difference with verdict tags (`[verdict:teach|record|ok]`) →
  twin digests every note into doctrine/books/code/bid_only/**reference_quality**
  (the robots file repair tasks on OUR bad records) and posts "Learned: …" receipts.
- **Reference grading** (v2.2545, `referenceGrade.ts`): A/B/C/D/X by field presence
  (blind-safe); quality flags (round value, weak loss, uncategorized, stale) computed
  at unseal; only clean A/B references count in gate denominators.
- **Census/placement toolkit** (harness-side): `scripts/twin-census/` T1 vector census +
  T2 path census + T3 template matcher + T4 auto-scorecard kernel; `takeoffPlacement.ts`
  coordinate kernel; PLACEMENT.md is the vision-model manual and the doctrine ledger
  (BT-17..19 slate banked 2026-09-01).
- **The TakeoffTooling leg** (v2.3082, electrical bids only): a third seat per twin
  (`@twins.takeofftooling.local`, minted over `tt-bridge` / `mint_session app:'takeofftooling'`),
  the `import-manifest` agent door behind `tt_finish_costing`, `get_tt_guide`,
  `get_work_state.tt_manifest` (priced rows), and `paste_counts` cost fields. TakeoffTooling's
  side (twin flag, credentials, bridge, door, explode kernel) ships in its repo; its SQL
  (`supabase/003_takeoff_twins.sql`) and four functions need deploying, and PipeTooling needs
  the four `TT_*` / `TAKEOFFTOOLING_*` secrets. No electrical reference bid exists yet — the
  incoming estimator's first three bids are the reference set (see the Electrical Fleet plan).
- **Drive intake**: `file_plans` → Shared Drive "PipeTooling Jobs" folder + plan PDF
  upload + bid stamps (see `DRIVE_INTAKE_SETUP.md`).
- **Fleet admin**: Settings → System → Digital twins (dev-only) — mint (also `plan_twin` →
  `apply_twin` on the dev seat, v2.7879), tokens (listed and revoked from the dev seat too,
  `read_twin_keys` and `plan_twin_key_revoke`, v2.7900), rungs (moved from the dev seat too,
  `plan_twin_rung`, v2.7918),
  CT/TT-seat status (a held seat made again from the dev seat too, `plan_twin_seat`, v2.7974),
  Archive (also `plan_twin_archive`, v2.7970), the calibration standard (set from the dev seat too,
  `plan_calibration_standard`, v2.7934); the fresh-key card carries **Copy Desktop
  setup command**. Running and watching moved to Bids → 🤖 Robots → **Console** (v2.3224).
- **A run in steps (v2.9580, punch list #468 step 4, server 1.13.0)**: on a bid beside its estimator
  the fixtures are the first write after the plans. `put_fixtures` answers `stop: true` and the
  session ends. A later round's `next_shadow` hands the shell back once her check is in or the wait
  ran out, and `get_fixtures_check` is then the first call. `ct_finish_takeoff`, `paste_counts` and
  `lock_shadow` refuse until the run has gone on. The rounds Mac carries the new kickoff only after
  **Set up on this Mac** is pressed again; the server holds the order either way.
- **Robot fixtures, the ground (v2.6180, punch list #221, PR 1 of five)**: after `paste_counts` a
  round calls `put_fixtures` once — every fixture tag with its backing text, pins, check and the
  robot's price — landing in `bid_fixture_pulls` / `bid_fixture_pull_rows` under the human bid.
  Six RPCs (`take_robot_fixtures`, `untake_…`, `set_aside_…`, `put_back_…`, `price_…`) are the
  estimator's doors; `score_locked_shadows` writes `twin_shadow_runs.fixtures_score` at send and
  a run she took fixtures on reads `assisted_at` and leaves the gate (v2.6237). The window, the shade,
  the stage strip and the assisted chip shipped as v2.6188–v2.6237 (`to-dos/robot-fixtures/README.md`). The
  rounds Mac's `round.md` is written once by *Set up on this Mac*: press it again there to carry STG-5b.

## The fleet roadmap & gates

The trust ladder for letting robots estimate for real (previously recorded only in
session artifacts; this is its doc home):

- **Gate A — backtests** (MET 2026-08-31): re-estimate decided historical bids blind;
  three consecutive within ±5% on distinct sets (BT-12 −2.6% / BT-13 +4.6% /
  BT-14 +3.5%). Backtest slates keep running as doctrine reps (BT-6..BT-19 so far;
  structured scores in `twin_run_scores`, v2.2560).
- **Phase 1 — Shadow (current)**: live bids become the test stream. A shadow opens
  before the human number exists, locks a sealed blind total, and auto-scores when
  the reference sends (`twin_shadow_runs`, v2.2539). The seal is API-enforced —
  staff cannot read a sealed total (anchoring risk).
- **Gate B — per axis**: 5 consecutive scored runs within ±8% on a project-type axis
  (kitchen/occupied, small TI, institutional, …). Kernel `confidenceBoard.ts`;
  denominators take only clean grade-A/B references.
- **After Gate B** (per axis, owner decision): the twin's number graduates from
  practice to a draft the owner prices from — the two human gates (takeoff review;
  price-and-send) never delegate.

## Where the program stands (2026-09-04)

- **The audit loop closed for the first time.** Wendi finished seven audits on
  2026-09-04 (b405–b409, b411, b418): 16 answers, 6 row notes, 4 one-tap teach
  verdicts. Every lesson is banked in `PLACEMENT.md` (scope-call standards, "Ask like
  a junior estimator", pricing model, footage, reference protocol); the receipts and
  the interceptor book re-mirrors landed the same evening as the twin (`FEEDBACK_LOOP.md`
  → Current state). Three of her answers were "idk" — to questions written in twin
  vocabulary.
- **Seven audits were unpriceable**: the BT-16..19 slate (b422, b424–b429) opened
  audits with no PipeTooling count rows, so the tab showed draft $0 / −100% and drew
  a "we will not do this for free" note. STG-5 is now a pre-flight gate
  (`FEEDBACK_LOOP.md` step 0); those seven still owe their paste.
- **A shadow was audited unsealed**: b418 and b419 were opened before v2.2543 stamped
  `twin_source_bid_id`, so the tab could not hold them; Wendi audited b418 (live, unsent
  Tune 5 Brownsville) in the open. The six unstamped bids were paired by hand the
  same day (SQL in the v2.2795 fragment); b418's scorecard is auditor-exposed.

### As of 2026-09-01

- Fleet: `twin-estimator-1` at **rung 2** (fenced writer), CT seat linked. Missions
  M1–M3 PASS, M4/M6 series through M6-v8 + M5/M5b run (see `missions/estimator.md`
  results table — the M-series found real bugs every run).
- **Phase 1 · Shadow, Gate B 0/8 axes.** Scoreboard pills: **24 audits pending (the
  bottleneck)**, 4 shadows awaiting score, 8 scored runs. Axis states: kitchen/occupied,
  mid-size TI, small TI at 1/5; institutional BLOCKED (district wage-tier multiplier —
  question on the b422 audit); proto/auto-service BLOCKED (untraced-footage regression);
  bank-branch, franchise-oil-change, vet-clinic awaiting score.
- **Backtest supply** (v2.2594 Queue section): 108 gate-eligible A/B references exist
  (54 more flagged), **all unclassified** — assigning `bids.backtest_axis` is how they
  surface under the axes that need them. (Reference survey 2026-08-31: 132 Tier-A
  of 344 decided bids.)
- Pending owner ruling: question 836b6c22 (small-TI residual + Tune 5 proto package —
  recorded, deliberately not applied).

## Day-to-day operation

Two dev-only pages (v2.3224). **Settings → System → Digital twins** is fleet admin: mint a
twin, issue a token (shown once — the same card offers **Copy Desktop setup command**),
revoke a token to cut one partner off, flip rungs, set the calibration standard, and since
v2.5741 **Archive** a twin that is done (its live keys are revoked first; its runs, shadows
and bids stay) — it moves to the *archived* fold under the fleet, where **Restore** brings it
back with no key. Seat numbers count archived twins, so the next mint never reuses an email. **Bids →
🤖 Robots → Console** is the operator's desk: the Desktop setup command and kickoff, the
Claude Code handoff, the queue door, the robots' operator-lane questions, and the runs
ledger (sign-ins, reports, heartbeats).

**The rounds (v2.5735, punch list #142; the agent since v2.5752).** A Mac that stays on makes a round every five minutes: the **Robot rounds agent**, a per-user LaunchAgent (`~/Library/LaunchAgents/com.clicktooling.robot-rounds.plist`, `StartInterval` 300) that **Set up on this Mac** installs with *This Mac makes the rounds* ticked (and, since v2.7962, `scripts/twin/install-rounds.ts` from a shell, off the key and the round text `redeem_setup_code.py --rounds` leaves) and that runs the Claude Code CLI headless (`claude -p`, `--permission-mode dontAsk`, the connector from `~/Library/Application Support/ClickTooling/mcp.json`) with the round text `kickoffs/rounds-operator.md` — no Code session, no mode, no question; the log is `~/Library/Logs/ClickTooling/rounds.log`, the uninstall `launchctl bootout gui/$UID/com.clicktooling.robot-rounds`, and Console → *Run the robots* → **Copy the round** makes one round by hand in a Code session (the kernel `src/lib/bids/roundsLaunchAgent.ts`; the Claude Code routine it replaced was refused by Auto mode on 2026-10-22). A round checks in (`heartbeat` idle, `round: true`), leaves when a round of its key already holds a bid (`get_assignments` → `shadow.hold`, the server's word on each shell since v2.5753) or when the Console pressed **Stop the rounds**, else works one shell to the lock with a heartbeat every five minutes, one submittal task, and a price matrix when the Mac holds `twin-pricer-mcp`. **One rule** decides which live bid a robot takes (v2.5753, `supabase/functions/_shared/shadowEligibility.ts`): the Queue's Requested / Ready / Held lists, the Console's counts, the Dashboard's *Robots have work waiting*, `get_shadow_queue`, `next_shadow`'s claim order and the round's check-in all read it, and the check-in carries the server's `ready` count and the bids it passed over with the reason, which the Rounds card prints as its **Queue** line. A voided shell no longer blocks a re-claim (one *live* run per bid): a bid a person took back with *Leave this one to me* and then let the robot into again is claimed by the next round. The Console's **Rounds** card (v2.5733) shows each key alive, quiet or asleep; the Dashboard says when no round has come for fifteen minutes (v2.5734). The hourly weekday routine below stays for a checkout that is not that Mac.

The working loops, in the order a day usually runs:
1. **Audits first** — the Dashboard card / Audits tab; verdicts + answers unblock
   everything downstream. Finished audits get digested by the twin next session.
2. **Score shadows** — `score_shadows` (any twin session) whenever reference bids have
   gone out; the Scoreboard shows what moved.
3. **Feed the queue** — the Dashboard's Needs You card says when there is one (v2.3287, devs; since v2.5734 it also says *The robots have not made a round since …* to the owner and devs when no key has called for fifteen minutes, and *The robot is blocked on bNNN* to the bid roles when a plans ask waits — punch list #142):
   *Robots have work waiting* — bids wanting a shadow + matrices queued, oldest ages, first of each;
   amber when a matrix went quiet or a request is a week old). Console → Open the queue: paste kickoff prompts for
   requested/ready live bids (shadows) and for backtest candidates on hungry axes;
   classify unclassified references while you're there. The Console's **Copy Code
   kickoff** (v2.4231) is the attended path: one prompt for a Claude Code session (the
   Claude app's Code tab) that works `next_shadow` serially and reads each plan set itself
   — `get_plan_pages` with `embed: true` lands the pages as files it can open
   (`kickoffs/code-operator.md`). **Copy chat kickoff** (v2.3207, `kickoffs/desktop-operator.md`)
   is the fallback for claude.ai or a phone: a chat can open neither the staged links nor
   the inline PDFs, so a person drags each plan PDF in. **Set up on this Mac** beside them
   is the one-time connector setup — one Terminal command, so the person never edits
   Desktop's JSON by hand (the 2026-09-09 first run died on a config with no `mcpServers`
   block) — and the Code tab loads the same connector.
   Answer **Operator questions** on the Console while you're there — a blocked robot
   parks the machine problems (sandbox, fence, unreadable file) in that lane.
3b. **Price matrices** (v2.3270, `docs/PRICE_MATRIX_PLAN.md`) — a second seat, **Twin Pricer 1**
   (`twin-pricer-1@…`, `users.twin_kind = 'pricer'`), that never bids: it claims the estimator's
   "Price it with the robot" requests (Bids → Pricing → Supply house prices ▾), reads the quote
   PDFs behind the bid's Price-requests links, writes robot quotes as kits + option groups, and
   hands back picks with reasons plus estimator-lane asks. Console → Run the robots → **Pricing
   robot** column has its kickoff (`kickoffs/pricing-operator.md`); Queue lens → **Price
   matrices** lists open requests with a per-request prompt. Its key is refused every bid verb.
   **Set up on this Mac** (v2.3277) is how a person connects Claude Desktop to it without ever
   holding the key: Robot scoreboard → Pricing robot (estimators) or Console / Settings (devs) mints a
   10-minute one-time code wrapped in a Terminal command; the command redeems it at `twin-setup`,
   which mints the key server-side and the command writes it straight into Desktop's config,
   restarts Desktop, and puts the kickoff on the clipboard. Since v2.5742 the command brings its own
   Node (the Mac's own 18+, else a checksummed `v24` from nodejs.org unpacked under
   `~/Library/Application Support/ClickTooling/node`, no admin password), writes the connector by
   absolute paths, never ends the Terminal's shell on a miss (one plain line instead, said once since
   v2.5744), skips the restart when pasted into Claude Code, and leaves a copy of the kickoff in
   `last-kickoff.md` in the same ClickTooling folder. Same door exists for the estimator
   robot on the Console (devs only).
3c. **Submittal reads** (v2.3544, `docs/twins/submittals.md`) — the office queues a task from
   Bids → Submittals (*Ask the robot…*: read the fixture schedule, file a house's cut sheets
   by tag, read a reviewer's redlines); a bid-robot session works the queue with
   `get_submittal_guide` → `next_submittal_task` → `put_submittal_result` →
   `finish_submittal_task`, and a person confirms every row on the tab. No kickoff doc or
   Console column yet — the prompt is "work the submittal queue", nothing more.
4. **Missions** — "run M<N>": the agent fetches the mission via `get_mission` and files
   `submit_report`; score against `missions/estimator.md` (the MCP bundle deliberately
   excludes verification sections).

## Secrets & access

Unchanged since 2026-08-28: per-twin tokens minted in the panel are the day-to-day
path; the master `TWIN_LOGIN_SECRET` (fleet kill switch) and CT bridge secret live as
function secrets with readable copies only in the owner's main-checkout
`.env.twin.local`. CT ref `hrqxvfydmvtvwhvefmqc` (migrations via Supabase MCP); PT
`yewfzhbofbbyvkvtaatw` (migrations only via `db push` after merge — CLAUDE.md).
Google Drive service account: `DRIVE_INTAKE_SETUP.md`.

## Open threads, prioritized

0. **Round 2 — the fresh-robot re-bid of Wendi's decided bids** (kickoff:
   `docs/twins/kickoffs/2026-09-05-wendi-blind-rebid.md`): wave A = 18 references no
   robot has seen (blind), wave B = the 14 already backtested, via `open_backtest(round: 2)`
   (six of them are no longer blind — the doctrine docs quote their values; scored as
   regression, not gate). Scores land through `score_backtest`; audits open with STG-5
   pasted. Compare on the Scoreboard against the BT-6..19 rows.
1. **Paste STG-5 counts on the seven $0 audits** (b422, b424–b429) so the next audit
   pass can judge them — one `paste_counts` call per bid since v2.2864 (the verb enforces
   total-equals-lock); the 2026-09-04 digest itself is done.
2. **Audit throughput** — 15 pending after the pass; every blocked axis and undigested
   note waits on it. (The cockpit's one-tap verdicts exist; the backlog is human hours.)
3. **Unblock the two blocked axes** — answer the b422 wage-tier multiplier question
   (institutional); resolve the proto/auto-service site-scope question.
4. **Classify the backtest candidates** (Queue lens) so backtest slates draw from demand
   instead of judgment — 26 unambiguous ones written 2026-09-06, 67 ambiguous left for a
   dev's judgment; the **holdout set** (v2.2942, target 20–25 references) still needs the
   owner's picks on the same lens (`LEARNING_PLAN.md` items 6 and 11).
5. **Owner ruling on 836b6c22** (small-TI residual + Tune 5 package doctrine).
6. **Wendi's LIVSTE takeoff to CT cloud** — M4/M6's reference diff has been blocked on
   it since 08-30; the review-gate walk needs it too.
7. **The comparison's fixtures and equipment line misreads two kinds of row** (data point for the counting guide, 2026-10-22; nothing changed without the owner). Shell b500 for b497 Lone Star Market read 1,626 against our 193. The robot's 1,626 is its travel row (count 1,500 = 50 mi × 30 job days, the travel rule) plus 126 real fixtures and equipment; our 193 is 106 fixtures and equipment, 86 fittings our takeoff names `T` and `Y` (`2IN T WATER`, `4IN Y WASTE`) and our travel row (count 1). `classifyCountRow` (`src/lib/bids/robotBidComparison.ts`) knows only `90/45/tee/ell/wye/coupling` and puts every other row in the fixtures bucket. Like for like: 126 vs 106, the robot about a fifth heavy. The rule-shaped note is in `PLACEMENT.md` → Reference protocol at unseal, without the bid's numbers so b497 stays blind for a backtest. Owner's call: give travel its own class, and read `T`/`Y` as fittings. The 30 job days behind the robot's travel row (≈20 fixtures, 18 connections, 9 gas drops) is a second question for the same sitting.
8. **Standing earlier threads**: metrics hygiene (`AND NOT is_digital_twin` as twins
   touch more surfaces), pooled seats if the fleet grows, other roles (Phase 2) only
   by explicit owner decision.

## Gotchas that will bite

- **`briefs.ts` is generated.** After editing anything in `docs/twins/`, run
  `node scripts/build-twin-mcp-briefs.mjs` and redeploy `twin-mcp` (and `twin-setup` when a
  kickoff changed — the same run writes `_shared/twinKickoffs.ts`), or agents keep
  reading the old docs. Missions bundle only the verbatim mission text — scorer
  sections stay out.
- **Function secrets apply on cold start** — redeploy after `supabase secrets set`.
- **Re-run the fence after CREATE TABLE**: every CREATE TABLE migration ends with
  `SELECT public.apply_digital_twin_write_blocks();` plus the two read-only appliers. It
  only creates missing fence policies, so a changed allowance needs a one-off migration
  that drops the affected policies first. Fence spot-probe via `?as=twin:estimator:1` after every push. Known gap
  (M5, question 5170bb88): `cost_estimate_labor_rows` has no `bid_id` column, so the
  fence denies twin labor writes and the Labor tab swallows the 403 — open pipeline
  work.
- **twin_runs note formats are parsed** by `twinConsoleDisplay.ts` — change what
  twin-login/twin-mcp write and you update the kernel + tests.
- **Scoring stays outside the MCP** — never hand a twin the verification sections;
  and the shadow seal is the same doctrine for humans: a sealed robot number visible
  pre-send could anchor the estimate.
- **The blind rule is structural but also behavioral**: kickoff prompts carry bid
  number + axis only. Never paste a reference's value/outcome into a twin session
  that will run it.

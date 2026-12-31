# Bids System Documentation

---
file: BIDS_SYSTEM.md
type: System Documentation
purpose: Bids navigation, workflows, book systems, and integrations
audience: Developers, Estimators, AI Agents
last_updated: 2026-12-26
estimated_read_time: 30-40 minutes
difficulty: Intermediate to Advanced

system_components:
  - "Board navigation by role, including Robots and Followup groups"
  - "Per-bid workflow from Counts through Pricing, Submittals and other documents"
  - "3 Book Systems: Takeoff Book, Labor Book, Price Book (Price Book templates are cloned into bid-scoped Pricings)"
  - "Bid Versions: named per-bid variants (takeoff + pricing facets)"
  - "Integration with Materials (PO creation)"

key_sections:
  - name: "Overview"
    anchor: "#overview"
    description: "System purpose and workflow summary"
  - name: "Bid Board Tab"
    anchor: "#bid-board-tab"
    description: "Main bid list, search, and management"
  - name: "Counts Tab"
    anchor: "#counts-tab"
    description: "Fixture quantity entry with number pad"
  - name: "Takeoff Tab"
    anchor: "#takeoff-tab"
    description: "Map counts to assemblies, create POs"
  - name: "Labor Tab (cost estimate)"
    anchor: "#labor-tab-cost-estimate"
    description: "Materials + labor + driving costs"
  - name: "Pricing Tab"
    anchor: "#pricing-tab"
    description: "Compare costs to price book, margins"
  - name: "Cover Letter Tab"
    anchor: "#cover-letter-tab"
    description: "Generate proposal documents"
  - name: "Submission & Followup Tab"
    anchor: "#submission--followup-tab"
    description: "Track bid outcomes and follow-ups"
  - name: "RFI Tab"
    anchor: "#rfi-tab"
    description: "Generate RFI documents"
  - name: "Change Order Tab"
    anchor: "#change-order-tab"
    description: "Generate change-order documents"
  - name: "Lien Release Tab"
    anchor: "#lien-release-tab"
    description: "The four § 53.284 waiver forms from a bid, recorded on it, signed by the leader's code"
  - name: "Database Schema"
    anchor: "#database-schema"
    description: "All bids-related tables"

quick_navigation:
  - "[Bids workflow](#workflow) - Steps and purpose"
  - "[Book Systems](#takeoff-tab) - Assembly libraries"
  - "[Database Tables](#database-schema) - Schema reference"
  - "[Materials Integration](#integration-with-materials) - PO creation"

related_docs:
  - "[PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) - Database schema details"
  - "[ACCESS_CONTROL.md](./ACCESS_CONTROL.md) - Estimator and Primary role access"
  - "[GLOSSARY.md](./GLOSSARY.md) - Bids terminology"

prerequisites:
  - Understanding of plumbing estimation process
  - Familiarity with stages: Rough In, Top Out, Trim Set
  - Basic understanding of materials and labor costing

when_to_read:
  - Working on bids features
  - Understanding bid workflow
  - Implementing book systems
  - Debugging bids issues
---

## Table of Contents
1. [Overview](#overview)
2. [Bid Board Tab](#bid-board-tab)
3. [Builder Review Tab](#builder-review-tab)
4. [Bid Costs Tab](#bid-costs-tab)
5. [Estimators Tab](#estimators-tab)
6. [Counts Tab](#counts-tab)
7. [Takeoff Tab](#takeoff-tab)
8. [Labor Tab (cost estimate)](#labor-tab-cost-estimate)
9. [Pricing Tab](#pricing-tab)
10. [Bid Versions & Pricings](#bid-versions--pricings)
11. [Cover Letter Tab](#cover-letter-tab)
11½. [Submittals Tab](#submittals-tab)
12. [Submission & Followup Tab](#submission--followup-tab)
13. [RFI Tab](#rfi-tab)
14. [Change Order Tab](#change-order-tab)
15. [Lien Release Tab](#lien-release-tab)
15½. [Bid history](#bid-history)
16. [Database Schema](#database-schema)
17. [Integration with Materials](#integration-with-materials)

---

## Overview

The Bids system is a comprehensive bidding and estimation tool for plumbing contractors. It provides a complete workflow from initial fixture counts through pricing, cost estimation, and bid submission tracking.

> **Refactoring / decomposing `Bids.tsx`?** See [`docs/BIDS_TABS_ARCHITECTURE.md`](./BIDS_TABS_ARCHITECTURE.md) — a per-tab coupling/refactor map (state, memos, handlers, supabase tables, extraction status, and a recommended extraction order). This file (`BIDS_SYSTEM.md`) covers feature/workflow/DB behavior; the architecture map covers internal structure.

Bids now carry an **optional `project_id`** (FK → `projects`, `ON DELETE SET NULL`) alongside the historical free-text `project_name`. It links a bid to a Project for the Projects-card **Bids pill** ([`Projects.tsx`](../src/pages/Projects.tsx)); it is set via the New/Edit Bid modal's **Project** picker ([`BidFormModal.tsx`](../src/components/bids/BidFormModal.tsx), with a one-tap "Suggested" link when `project_name` exactly matches a project) or pre-filled by the `/bids?newBid=true&project=<id>` deep link from a project card's "+ Bid" segment. Nothing else keys off it — `project_name` remains the display/grouping field everywhere. Since **v2.6019** (punch list #208) bids also carry an optional **`development_id`** (FK → `developments`, `ON DELETE SET NULL`; migration [`20261028170000_bids_development_id.sql`](./migrations/20261028170000_bids_development_id.md)): the **Development** picker sits beside Project on the Edit tab's Links row ([`BidFormDevelopmentPicker.tsx`](../src/components/bids/BidFormDevelopmentPicker.tsx) over [`useDevelopmentPicker.ts`](../src/hooks/useDevelopmentPicker.ts), the field in `useBidEditForm` / `bidFormPayload` / `bidUpdatePrune` so it rides the autosave diff), the Bid window and the Bid Board row show the house line, the board searches and filters by it ([`bidBoardDevelopment.ts`](../src/lib/bids/bidBoardDevelopment.ts)), New Job from a won bid copies it with the customer and the address (`useJobFormImport`), and the **suggestion by address** ([`notInIt.ts`](../src/lib/developments/notInIt.ts), [`useDevelopmentAddressSuggestion.ts`](../src/hooks/useDevelopmentAddressSuggestion.ts)) offers *Put it in <name>* on Edit Bid and Edit Job when a saved record with no development shares its address with members of one. Pricing, the cover letter and the robots read nothing from it. GLOSSARY → *Development*.

### Key Features
- **Navigation** — [Bids.tsx](../src/pages/Bids.tsx) groups routes into controls. For example, `?tab=call-queue` and `?tab=permit-news` open different views under **Followup**. [bidsLenses.ts](../src/lib/bids/bidsLenses.ts) builds the Followup and Robots controls for each role. Some keys also preserve old links, such as `robot-shadows` opening `robot-board`.
- **Three book systems** (Takeoff, Labor, Price) for standardizing estimates
- **Bid Versions** — named per-bid variants, each owning its own takeoff materials and optional pricing (see [Bid Versions & Pricings](#bid-versions--pricings))
- **Automatic cost calculations** including driving costs
- **Margin analysis** comparing costs to revenue
- **Submission tracking** with follow-up management

### Role Access

[bidsTabAccess.ts](../src/lib/bids/bidsTabAccess.ts) defines who can open the page (`canOpenBids`), the recognized URL keys (`BIDS_TABS`) and the per-bid workflow (`BID_WORKFLOW_TABS`). `resolveBidsTabRoute` resolves aliases before applying role checks. See the [route tests](../src/lib/bids/bidsTabAccess.test.ts) for the full matrix and the [lens tests](../src/lib/bids/bidsLenses.test.ts) for visible controls.

- `dev`, `master_technician`, `assistant`, `controller` and `estimator` can open the estimating workflow and [Bid Costs](#bid-costs-tab). Only `dev` can open the robot Queue and Console.
- `primary` can open Bid Board, RFI, Change Order and Lien Release only.
- `superintendent` can open Bid Board, Robot Board, Audits, Scoreboard, Unsent/Working, Estimators, Counts, Takeoffs, Labor, RFI, Change Order and Lien Release. By builder is the only Followup view for this role.
- `helpers` and `subcontractor` cannot open `/bids`.

These rules cover navigation. Database policies and functions determine what data each person can read or change.

### Unsent/Working tab (Kanban)
- **UI label**: **Unsent/Working** (URL **`?tab=working`** unchanged). Inbox-only count badge on the tab.
- Per-user columns in **`bid_working_board_columns`** and **`bid_working_board_placements`** (**`MIGRATIONS.md`**: `20260408124821_bid_working_board.sql`, plus **`20260422001732_bid_working_board_working_column.sql`** for fixed **`system_key` `working`**). Default system columns: **Inbox**, **Working**, **Ready for Submission**; users add **custom** columns (nullable **`system_key`**) as needed. **Working** column shows a muted hint **shows on clock** (bids placed there appear as **Clock In** / **Update Focus** / clock-out review quick picks after Dispatch schedule jobs — [`fetchWorkingBoardClockBidPicks.ts`](../src/lib/fetchWorkingBoardClockBidPicks.ts), [`ClockInOutButton.tsx`](../src/components/ClockInOutButton.tsx); **archived** bids are excluded). Cards: bids where the current user is **Estimator** or **Account Man**; unplaced bids appear in **Inbox**. UI: [`BidsWorkingBoard.tsx`](../src/components/bids/BidsWorkingBoard.tsx).
- **Archive** — **Archive from board** in the **Edit Bid** modal footer (next to **Delete bid**) hides the bid from the kanban, inbox badge, clock quick picks, and Bid Board **Unsent / Working Bids** while **keeping** its **`bid_working_board_placements`** row. Eligibility uses the **saved** bid row in the database (Estimator/Account Man rules in [`workingBoardArchiveEligibility.ts`](../src/lib/workingBoardArchiveEligibility.ts)), not unsaved form edits. **Bid Board** **Archived** opens [`BidWorkingBoardArchivedModal.tsx`](../src/components/bids/BidWorkingBoardArchivedModal.tsx) (**Un-archive**). **`bids.working_board_archived_*`** cleared when the bid is sent or **outcome** is terminal (**`20260511015410_bids_working_board_archive.sql`**; **`RECENT_FEATURES.md`** **v2.517** + **v2.518**).

### Workflow
1. **Bid Board** - Create and manage bids
2. **Counts** - Enter fixture/tie-in counts per stage
3. **Takeoffs** - Map counts to material assemblies
4. **Labor** (cost estimate) - Calculate material and labor costs with driving expenses
5. **Pricing** - Compare costs to price book and analyze margins
6. **Cover Letter** - Generate proposal documents with inclusions/exclusions
7. **Followup → By status** - Track bid submissions and outcomes
8. **RFI** - Generate Request for Information documents
9. **Change Order** - Generate change-order documents (see [Change Order Tab](#change-order-tab))
10. **Lien Release** - The four § 53.284 waiver forms from a bid, recorded on it, signed by the leader's code

The **Followup** group includes **By builder** (per-customer call-queue cards), **Call queue** (the calls to make as one list), **By status** (outcome tables), **Why we lost** (loss-reason call mode), **Waiting to hear** (recent pending-bid chase with per-GC recipient expansion, v2.1990/v2.1992/v2.1995), **Job accounts** (the won jobs' supply-house accounts), **Money** (the won jobs' open money for the job's people, v2.5651) and **Permit news** (what the city filed on the addresses of the reader's undecided bids, answered a card at a time, v2.7941).

**Unsent/Working** (per-user kanban), **[Bid Costs](#bid-costs-tab)** (hours or dollars by role) and **[Estimators](#estimators-tab)** (each person's week on bids) sit outside the per-bid workflow.

Multi-GC sends are recorded in **`bid_gc_recipients`** (v2.1994, Edit Bid "Also sent to" row + version-GC sync) and expand the followup queues per GC.

---

## Bid Board Tab

Classic keeps working and pending bids separate from site history. In Classic table rows, the robot line sits below the bid number shortcuts. The opt-out message and its inline return action open the same sheet in one button. Phone cards keep separate targets. Working and pending rows show review details with the project and decision buttons beneath the due date. Cards keep details and controls together. Personal filters under `bid-visibility:<user>` apply to unsent and pending rows. With Active off, unrelated outcomes, map and health disappear. A direct link can still reveal its target. Classic combines the selected Active, Parked and Archived views before applying development and activity filters. At least one stays on. Saved single views carry forward and the former All setting selects all three. Clear filters preserves the selection and grouping. The house supports inclusion and exclusion. A single included site uses `?development=`. The clock compares the last bid edit or followup entry to a strict company-day cutoff. Calendar months clamp to the last valid day. A review decision alone preserves the earlier activity date.

`BidDecisions` writes to the shared bid with the original updated_at, sent date and outcome as preconditions. A send transition, final outcome or adoption retires the hold. A pending hold pauses Call queue, Waiting to hear, and promised call reminders while preserving the submission ledger. The existing bid policies and a trigger guard review changes. Dev, assigned estimator or account manager can act. A pause keeps Clock In available. Only the existing archive stamp removes the pick. Due reviews stay parked, appear in both Human board views except when only Archived is selected and count toward Mine for the selected person. At seven days overdue the existing manager roles (owner and dev) see them in Mine too. Reminders are in-app only. Development Jobs & bids folds unpaired parked rows separately.

### AI mode

The **Human / AI mode** switch on the second header row starts in Human, and each device remembers it for each person (`src/lib/bids/aiModePlace.ts`).
The address carries it too: `mode=ai`, and with a tab and a `bidId` it names the bid open over the board, so a reload comes back to it.
Plans is no tab of the page, so `tab=plans` is AI mode's own, and someone without AI mode gets the bid on the board instead.
Opening a bid adds one entry to the browser's history, and moving between its tabs adds none, so *Back to board*, Escape and the browser's Back all close it.
While a tab is saving, all three wait (`src/lib/holdBack.ts`, installed in `main.tsx` before the router).
The board stays drawn under an open bid, so the page keeps its scroll, and the press that opened the bid gets the focus back.
Up to 1,050 px wide there is no room for a bid's details beside the list, so a press on its name opens them as a sheet over it (`AiBidSheet.tsx`).
The address names them, `details=<bid>`, and they open and close as a bid does: one entry in the history, and **Close**, Escape, a press beside the sheet and the browser's Back all go back to the bid's row.
*Next bid* moves the sheet along and adds no entry, and the way back is then the row of the bid it shows.
The sheet stays drawn under a bid opened from it, so *Back to board* returns to the sheet first.
Beside the list the first bid always shows its details and is marked, and where the details are a sheet no row is marked until someone picks one.
A link to a bid picks it on the board and clears a search or a filter that hides it.
A link to a bid the board leaves out, or to a development, *Pricing rules*, a person's breakdown or the lost summary, opens Human for that visit and changes nothing the device remembers.
AI mode shows open people bids for the selected trade, excluding archived bids, adopted bids, twin copies and ZZ test projects.
A sent bid that still owes another GC its letter stays, by the rule Team board reads (`gcLettersOwed`).
Five filters sit over the list, one on at a time: **All**, **Needs you**, **Robot working**, **Past due** and **My bids** (`aiFilters` and `inFilter` in `src/lib/bids/aiBoard.ts`).
*Needs you* is the first group's own rule, *Past due* is every bid whose date has gone by whatever its group, and *My bids* is the page's `isMyBid`: the estimator, the account manager or a bid someone marked for you.
Each count is what a press would show, so the search and the estimator narrow it first, and the count over the list says how many of the open bids are on screen.
The filter on before a person presses one is `startingFilter`: **My bids** for an estimator, **All** for everyone else.
A link straight into a bid that starting filter hides, or into its details, widens it to **All**, so the way back finds the row.
When the search or the estimator matches bids that only the filter hides, the empty list offers *Show all matching bids*, which widens the filter and keeps the words typed, and *Clear filters* is left for when nothing matches.
The browser tab keeps the search, the estimator, the filter and the picked bid for each person (`useAiListPlace`), so a reload and a visit to another page come back to them.
A row shows the GC, the address, the amount and how late the bid is in words (`aiDue`), with the date under them, and each of the six steps by name.
The search takes the words in any order and reads the project, the bid number, the GC, the estimator and the address (`matchesSearch`).
A row stacks by the width of the list, not of the window (`@container` in `aiBoard.css`), because the details beside it take room.
The first group, *Needs your attention*, collects estimator questions, work that waits on a person and bids the robot cannot start.
A sealed price, a bid in line for a robot and a trade no robot bids are not in it.
Each of its rows says why in one line (`nextStep` in `src/lib/bids/aiBoard.ts`).
The **Next step** button names one thing and opens it.
It takes the first that applies: an open question, what stops the robot (*Add plans* opens Edit Bid on the plans field), what Astra waits for (`astraAsks`), a letter still owed, then the next step of the bid flow on its own tab.
A missing or past deadline is the next step only when nothing else is left.
The other groups use the Central calendar date.
A read that fails is named in a box over the list, with its reason, and a lost signal offers Retry (`src/lib/bids/aiBoardReads.ts`).
Four reads are told apart there: the robot's questions, the robot's work, Astra's work and the steps on file.
Each hook hands back where its read stands (`ReadState`), and a failed read keeps the rows it had, except Astra's status and the steps, which go blank.
*Needs you* prints its count only when the first three have answered, and *Robot working* only when the robot's and Astra's work have.
**Refresh** reads the bids, the files and all four again.
The board reads the same Astra status and bid flow facts as the human view.
Checks mean a link or record exists.
They never approve a step or start a run.

A stage opens one native tab for the selected bid inside a full screen workspace.
The tab menu keeps the bid, version controls and ordinary saves.
**Back to board** is its one way back, so `Bids.tsx` hands a tab no `onClose` there and the tab draws no × of its own.
Escape does the same, also after a press on an empty area, and a window over the bid takes the key first (`useAiOverlayKeys`, which the sheet shares).
After typing, the first Escape goes to **Back to board** and the second closes the bid.
On a phone `.aiTabBody` carries the page's two gutters, which `bidDetailCardStyle` takes back.
The tab, the sheet index, the drawing and the details sheet leave the room `--tell-the-dev-reach` asks for.
Up to 760 px wide Plans folds its links and its sheet index behind one button, **Sheets**, in the row of page arrows, and picking a sheet folds them again.
They stay in sight where the bid has no Drive drawing to make room for.
Plans carries the Plans panel's own tools (`BidPlanTools.tsx`, drawn by `BidPlansPanel` and `AiBidPlans` alike): the box, the answer, **Ask the robot to look**, the schedules, the notes and the questions on the bid.
Its sheet list stays AI mode's own, starts open and narrows while the words typed name a sheet (`sheetsNamed`).
`planToolsFor` in `Bids.tsx` is the one place that says who may write there and whether the robot's own number is sealed, for both views.
A bid with no drawings offers **Add plans**, which opens Edit Bid on the plans field.
Plans uses the signed-in plan-fetch function for the primary Drive set.
The function can update readability, probe time and the probe note.
A set nobody has read is read once in the browser, and its words are saved for everyone (`usePlanPages`), as in the Plans panel.
The drawing and that read share one download of the set (`src/lib/bids/planSetReader.ts`).
Other links open externally.
Returning to the board keeps the search, the estimator and the filter, and reloads the progress facts.

### Button history

**Bid Board → Button history** reads the latest 500 recorded presses for a chosen bid or for page actions without a bid.
The reader groups by account and visit and orders each visit by its sequence number, even if inserts finish in reverse.
People numbers are local to this result. Times use the browser clock displayed in Central time.
The recorded sent date comes from the bid. Check the saved changes or send records for outcomes.

- **Collection.** React click capture in `Bids.tsx` covers the page and its React portals. A row or picker supplies `data-click-bid` ahead of the open bid. A new form has no bid yet. A fresh page mount or account starts a visit on its first recorded press. Training and View as are excluded.
- **Control names.** `scripts/bidButtonTags.ts` tags native buttons, links, summaries, checkbox and radio controls and button roles in Bids JSX at build time. Add `data-bid-action="Area/action"` for a specific meaning or a fixed set of variants in a loop. A repeated row can share a control name. Never include live content. Shared components outside Bids need explicit tags. Typing, drag gestures and keyboard shortcuts without a click are outside this record.
- **Storage.** The existing `ui_nav_clicks` row stores the account and role. Control `bid_button` groups by `tab/source/action` in Usage. The dev-only raw row holds a synthetic `from_path` with bid UUID or dash, visit UUID, step number and client milliseconds. A step gap can be another bid or a lost event. No retries or offline queue. The viewer excludes its own controls.

### Purpose
**Automatic Astra pickup** (v2.9752) is a dev switch on the Bid Board. On each idle check the worker can claim one ready plumbing bid, including an unassigned bid, after manual work. The estimator visibility slider controls access to questions and counts. Choose later and Show me at the end withhold the result until sending or an allowed change to Bid beside me. A changed plan or fixture book starts a fresh automatic count. See [the pickup migration](migrations/20261214174501_astra_auto_pickup.md).

**Robot pipeline** (v2.9747) opens from all three views. The assigned estimator can opt a saved plumbing bid into Beside me and request a test bid, the counts first and since v2.9760 the takeoff and the price after them. Astra uses server positions across the queue, including private work. Pickup and finish times are recorded at claim and draft completion. Existing robot estimates use claim and lock times. Team filters intersect owner or stage with robot status.

**Estimating Insights** (v2.9956) uses the Consolidated plumbing bids visible to the caller.
The row and expanded comparison reuse BidLabelDesk and PlumbingHistoryContext.
Confirmed permit matches take precedence over the team's reported references.
Unverified manual entries do not contribute shares.
The history sample uses bid_value even when the board shows agreed_value.
Win rate excludes no-bids and missing send dates.
Filters apply to the overview, type breakdown, scatter plot and PinsMapFrame.

**Consolidated** (v2.9939) is an optional layout of BidTeamBoard for the same roles. The upper strip reads BidFlow and the lower strip reads the existing RobotLine bar. Unavailable stages remain neutral. The Tools column stacks file links under estimating shortcuts on the collapsed row (v2.9941). Above the phone layout, Park and Archive sit underneath the expand chevron (v2.9943). The narrower Actions column gives project names more space. A group with parked bids reserves room for Reactivate, Extend and Archive. Visibility starts with the Classic settings and the same review actions apply to working and pending bids. Since v2.9952, Consolidated saves its own list, member, grouping, filters and section choices by user in browser storage. The bookmark controls opt-out and reset. More board tools holds the view switch. Search matches the authorized board input before visibility, stage and member filters, opens the existing bid window and never persists the query. Selecting Parked or Archived opens Pipeline. The map uses the current list. Personal waits and Pass retain their Team board scope.

**Team board** opens by default when the view switch is available (v2.9748). The browser remembers Classic, Team board or Consolidated under the existing per-account key. A link to a bid keeps Classic open for that visit without changing the saved choice. It shares the board's trade, development, search, marks, archive exclusions and role checks. Worklist groups the outgoing bids, including separate GC letters still to send. A personal Pass hides a row only in Worklist. **Sent bids** (v2.9762) shows one row per bid with a recorded sent date, newest first, across all outcomes. A partly sent bid with a separate letter outstanding stays in both lists. Worklist searches offer a shortcut to sent matches. The board keeps the search and team member selection when switching lists. Pipeline retains all stages. Followup owns the call queue.

The five estimating shortcuts sit above the human progress strip. A second, purple strip opens the existing robot status dialog through the board's status callback. Preview looks for a likely plumbing floor plan in the indexed main set. The sheet index and the original file controls remain available. Go, Pass and waits are browser-local by account and bid. A change in stage invalidates them. The board adds no server fields or notifications.


Central hub for viewing and managing all bids. Provides high-level overview of bid status, values, and outcomes.

### Features

#### Service Type Filtering
- **One picker** ([`TradePicker`](../src/components/bids/TradePicker.tsx) over [`tradePicker.ts`](../src/lib/bids/tradePicker.ts)) stands above all tabs (Bid Board, Counts, Takeoffs, etc.): a button with the trade on screen, its icon and an arrow, and a menu of the trades under it. Other docs call it the trade pill, and Materials draws the same one
- **Displays** every service type the person may see, in the Settings order, each with its icon ([`TradeIcon`](../src/components/icons/TradeIcon.tsx): drops, bolt, fan, and a hammer for a type with none of its own). A person with one trade reads a plain label
- **Picking a trade** reads its bids, closes the open bid and drops `bidId` from the address. The tab stays, and the pick is not remembered
- **Filters all tabs**: When a service type is selected, all bid-related tabs show only bids of that type
- **Required field**: All bids must have a service type assigned
- **Management**: Devs can add/edit/reorder service types in Settings
- **Price book modals close**: When switching service types, any open price book modals (version form, entry form, delete modal) are automatically closed
- **Persistent New Bid button**: A New Bid button is always visible on the right side of the service type filter row (in line with the trade picker). Opens the New Bid modal. The picker is dimmed and off on Builder Review.

#### Robot's line (punch list #468, step 3)
- A live bid on the human Bid Board says its robot in one line of words and a bar of five below the bid number in the Classic table, in place of the ring and its key: kernel [`robotLine.ts`](../src/lib/bids/robotLine.ts) (`robotLine`, `robotLineBar`, `robotLineOpens`, `robotLineTime`), view [`RobotLineView`](../src/components/bids/RobotLineView.tsx), built for every bid by `robotLineFor` in [`useBidRobotLayer.ts`](../src/hooks/useBidRobotLayer.ts) from `robotRowState`, the `robot_progress()` row, the bid's way and her finished check (`useRobotFixturesChecked`, `bid_fixture_pulls.checked_at`, for bids set Beside me alone). A decided bid has no line and keeps the glyph with its reference grade. Chips over the board ([`RobotLineChips`](../src/components/bids/RobotLineChips.tsx)) count the bids in each state and narrow the board to one; the lit chip is one more thing `bidsEmptyWords.ts` names when it hides a pile's rows. The same line is drawn on the bid's Working board card, at the head of the bid's tabs and, for a run that is under way, on its Robot Board row: [`BidRobotLine`](../src/components/bids/BidRobotLine.tsx) mounts it with its presses wired, and the head of the tabs ([`BidWorkflowTabTitleWithPreview`](../src/components/bids/BidWorkflowTabTitleWithPreview.tsx)) reads it from the page through [`BidRobotLineContext`](../src/contexts/BidRobotLineContext.tsx). The bid's steps, six boxes with her standing over the robot's ([`robotSteps.ts`](../src/lib/bids/robotSteps.ts), drawn by [`RobotStageStrip`](../src/components/bids/RobotStageStrip.tsx)), unfold from the pill on the Counts head and stand at the top of the status sheet, which takes them from `robotStepsFor` in the layer; a box's robot part is the bar's part for that step, so the two never disagree. The section below describes the mark's states, which the line now says in words.

#### Robot icon (v2.3202)
- Before the bid number on every human row until punch list #468's step 3, and since then only on a row that wears its reference grade, the states below left to the status sheet: **the robot is on it** (outline queued · solid working · 🔒 sealed · green ✓ scored) or **the robot needs something** (amber `?` / question count); sent and decided rows wear the A–X reference grade; opted-out and non-plumbing bids show a muted glyph. Kernel [`robotRowState.ts`](../src/lib/bids/robotRowState.ts) reads the bid row, its shadow run (`list_shadow_runs()`, latest per reference bid number), open estimator-audience `twin_questions`, and `list_reference_presence()` (sent + decided since `20260909202455`). Clicks: [`RobotStatusSheet`](../src/components/bids/RobotStatusSheet.tsx) (timeline, Robot Board door, **Front of the line next batch** → `robot_requested_at`), [`RobotNeedsSheet`](../src/components/bids/RobotNeedsSheet.tsx) (gaps + fixes — the plans folder's four cards first when a bid has no plans and **Find** saves the link onto the bid, v2.4165; copy the robots' address, answer questions; the board's *N bids waiting on plans → Add the plans* line, `plansWaitingBids`, opens the Robot Board), the comparison modal (scored), the grade modal. The **?** beside the **Bid #** header and the key it opened (`RobotIconKeyModal`) left with the Bid Board's ring in v2.9529. GLOSSARY → *Robot icon (Bid Board)*; the earlier request/withdraw click (v2.2542) is retired.

#### 🤖 Robots group (v2.2527; mirror + envelope v2.3222)
- The [Robots group](../src/lib/bids/bidsLenses.ts) between Bid Board and Followup includes **Robot Board** (`?tab=robot-board`), **Audits** (`?tab=audits`), **Scoreboard** (`?tab=robot-scoreboard`; every audit role since v2.3221 — `canWorkRobotAudits` — rewritten in plain words by [`robotScoreboard.ts`](../src/lib/bids/robotScoreboard.ts): job types instead of axes, *N of 5 in a row*, a *Your part* strip from `robotRowState`, live-bid runs with the sealed-envelope stepper, practice runs; devs keep the operator notes behind a toggle) — plus the dev-only **Console** (`?tab=robot-console`, v2.3224; [`BidsRobotConsoleTab`](../src/components/bids/BidsRobotConsoleTab.tsx)): the operator's desk — the setup command (`buildDesktopSetupCommand`, [`desktopKickoff.ts`](../src/lib/bids/desktopKickoff.ts)), the Claude Code kickoff with the chat kickoff beside it, the hourly routine's handoff prompt, requested / ready / held counts with a door to the Queue, the fleet at a glance, the robots' operator-lane questions ([`TwinOperatorQuestionsCard`](../src/components/bids/TwinOperatorQuestionsCard.tsx)) and the run ledger ([`TwinRunsLedger`](../src/components/bids/TwinRunsLedger.tsx)), all moved out of Settings → Digital twins, which keeps mint / keys / rungs / endpoints / the calibration standard. The dev **Queue** keeps `?tab=robot-queue` and opens from the Console; since v2.5753 its Requested, Ready and Held lists, the Console's counts and the Dashboard's *Robots have work waiting* read the one rule the dispatcher claims by ([`robotQueue.ts`](../src/lib/bids/robotQueue.ts) over [`_shared/shadowEligibility.ts`](../supabase/functions/_shared/shadowEligibility.ts)), and the Console's Rounds card adds a **Queue** line from the round's own check-in: the bids it passed over and why; `?tab=robot-shadows` (the v2.2544 Shadows lens) redirects to the Robot Board. Landing: Audits when work is pending, else the Robot Board.
- **Robot Board is a mirror of this board** (v2.3222): kernel [`robotMirror.ts`](../src/lib/bids/robotMirror.ts), lens [`BidsRobotMirrorTab`](../src/components/bids/BidsRobotMirrorTab.tsx). One row per HUMAN bid with a robot run, in the same five sections (`getSubmissionSectionKey`), a six-pill strip in plain words (bids with a robot run · live plumbing bids shadowed · sealed, waiting on your number · need something from a person · audits waiting · kinds of job earned first drafts, a door to the Scoreboard for roles that have it — v2.3225), and a robot column: `queued` / `working` / `sealed` before send (status only — `list_shadow_runs` NULLs the money and the kernel never reads a live shell's draft), the robot's number, ours and Δ after (`scored` from `twin_shadow_runs` / `twin_run_scores`; `audited` = audit filed and priced but no ledger row, draft total on a sent bid only). Newest run leads, earlier rounds fold. Doors: **Review now** (envelope, audit waiting), **Open audit** (`focusAuditId` on the Audits lens), **Compare**, **Robot bid b###** (the shell's Counts tab). The ZZ shells list nowhere; the row's footer names shells that pair to no bid. **Ours** is two numbers once a recorded best effort and the sent value differ (v2.3234): *$148,200 → $151,400 · +$3,200 after the reveal*; a live bid with a record shows *best effort 9/10 · not sent yet*, and a run scored against the record shows the robot's number before send. The strip adds *N bids moved after the robot's envelope · $X* when any did.
- **Every live bid lists, not only the ones with a run** (v2.3225): `buildRobotMirror` takes `rowStateFor` — the Bid Board icon's own kernel (`robotRowState` over `robotRowInputFor`) — and lists each unsent, undecided, non-archived, non-ZZ bid with no run as `needs` (amber `?` / question count; the row reads the first blocking gap and its fix; door **Paste the plans →** / **Share the plans →** / **Answer →** opens the robot needs sheet), `queued` (**Robot status** opens the status sheet) or `off` (opted out / not plumbing, muted). Rows order robot activity first, then needs by due date, then queued, then off (`compareMirrorRows`). The unsent header counts the person-blocked rows. A sealed run on a bid sent without a value carries **Add bid value →** (Edit Bid with the value focused — the trigger scores it the moment a value lands). A sealed run names its teacher before send (`vs Grace · practice teacher`) so nobody expects a practice run to gate. A scored row's **where the delta lives** expands into the v2.2935 waterfall (both takeoffs priced through `loadPricedTakeoffRows`, `diffTakeoffs` + `diffWaterfall`) and the robot's `self_assessment` from its audit. Live eligibility (`isShadowEligibleLiveBid`) now rejects decided bids and working-board-archived bids — before this the strip counted never-sent lost leads with plans as "live with no robot yet" (19 of 21 on 2026-09-10).
- **The envelope at send** (v2.3222): kernel [`robotEnvelope.ts`](../src/lib/bids/robotEnvelope.ts), modal [`RobotEnvelopeModal`](../src/components/bids/RobotEnvelopeModal.tsx). `Bids.tsx` → `offerRobotEnvelope(bidId)` after every write that records a send (Edit-tab autosave with `bid_date_sent` / `bid_value`, explicit save, the per-GC roll-up, the Cover Letter's Mark sent today via `onBidSentRecorded`): re-reads the row, finds the scored shadow, applies `envelopeRefusal` (sent with a value · run scored · viewer in `ROBOT_AUDIT_ROLES` · the bid's estimator or a dev · once per session) and opens: KPIs, waterfall, `pickEnvelopeRows` (six, by dollars), one-tap verdicts and question taps writing through the Audits lens's inserts, **Finish audit** / **Later** / **Full audit**. A later `bid_value` change on that bid posts a `[robot review]` revision note (`robotReviewRevisionNote`). Dev door: `/bids?envelope=<bid number>`.
- **Best effort before the envelope** (v2.3234; migration `20260910210000_bid_best_efforts.sql`, [`docs/migrations/20260910210000_bid_best_efforts.md`](./migrations/20260910210000_bid_best_efforts.md)): on the **Cover Letter**, between the proposed amount and Mark sent, [`BidBestEffortCard`](../src/components/bids/BidBestEffortCard.tsx) (kernel [`bestEffort.ts`](../src/lib/bids/bestEffort.ts)) records the letter's amount as *the number we would send right now* into `bid_best_efforts` — one row per bid, insert-only (first record wins), staff-readable, closed to twin accounts. The insert trigger scores the bid's locked shadow against it (`score_locked_shadows` prefers the record; `twin_shadow_runs.reference_kind`), the record leaves a `[best effort]` ledger note and stamps the bid reviewed, and `onBestEffortRecorded` opens the envelope (`envelopeRefusal` accepts a record in place of sent-with-value; `EnvelopeRun.scoredAgainst`). A robot that locks after the record is scored by the lock trigger — still blind, it cannot read the table. At send, `noteBestEffortGap` posts one `[best effort gap]` note when the sent value moved off the record. Sent bids without a record keep the v2.3126 send-time path.

- **Owner memo on the Console** (v2.3232): an estimator-lane ask written before the one-decision rule (v2.3210; `legacyMultiDecisionNote`) leaves Standing rulings (`groupStandingRulings().legacyAsks`, a pointer line in its place) for [`TwinOwnerMemoCard`](../src/components/bids/TwinOwnerMemoCard.tsx) on the Console: the robot's text plus an editable split into one-decision drafts (kernel [`legacyAskMemo.ts`](../src/lib/bids/legacyAskMemo.ts)); **Post** validates each with the shape checker, inserts them as the robot's own open questions and retires the original with a note; **Dismiss** closes it — nothing re-asks on its own.

#### Bids on a map card (v2.3162)
- **[`BidBoardMapCard`](../src/components/bids/BidBoardMapCard.tsx)** sits between the sticky section pills and the first section, for every board viewer. One pin per bid with an address in the **filtered** list (search, trade pill, My bids), colored by section (`BID_STAGE_MARKER_COLOR`); section chips in the header toggle pins only (Lost starts off); an unsent bid due soon / past due wears an amber / red ring. The office anchor (`useOfficeAnchor` → `resolveOfficeAnchor`) draws with 25 / 50 mile rings.
- **Tightened (v2.3209)**: desktop is two columns — the map (300 px, framed on the **50-mile ring**: `BID_BOARD_MAP_HOME_FIT_MILES` 50 + `ringExtentPoints`; **Fit all** widens to every pin) beside a **rail** ([`BidBoardMapRail.tsx`](../src/components/bids/BidBoardMapRail.tsx), kernel [`bidBoardMapRail.ts`](../src/lib/bids/bidBoardMapRail.ts)): three distance buckets (`≤ 25 mi` · `25–50 mi` · `50 mi +`, count · value · due soon) that also toggle pins, the unsent-and-due list (overdue → soon → nearest, five rows), the pinned total, and the v2.3205 **no map location** door (the address sheet, [`BidBoardMissingAddressesModal.tsx`](../src/components/bids/BidBoardMissingAddressesModal.tsx); since v2.8539 a row whose address no map service could place reads the reason, the day it was checked and the day the app asks again, with **Try again** beside **Save**, from the Map page list's kernel [`unplacedMemory.ts`](../src/lib/map/unplacedMemory.ts)). The footer instruction line is gone (title tooltip); phones stack map then rail.
- A pin's popup (phone: a bar under the map) carries **Open bid** (preview), **Edit**, **Directions**; clicking a pin lights the bid's row (`rowHighlightId` — the deep-link outline) and scrolls to it. **Hide map** collapses to the title line per device; the **Map** pill in the sticky row jumps to the card and reveals it. Kernel [`bidBoardMap.ts`](../src/lib/bids/bidBoardMap.ts); canvases shared with the Dashboard card through `PinsMapFrame` since v2.7802 (`PinsMapImageryCanvas` / `PinsMapGoogleCanvas`, Google with OSM fallback, with the Satellite and Streets switch and the Time press). Fragment `recent-features/v2.3162.md`.
- **Play / Pause** (v2.3208) beside the title tours the section views: one section alone on the map for `BID_BOARD_MAP_TOUR_INTERVAL_MS` (2 s), that chip filled in its color with a running underline (`.bid-board-map-tour-fill`), skipping empty sections (`bidBoardMapTourStops` / `bidBoardMapTourNext` / `bidBoardMapTourVisibility`). Pause, a chip click, or Hide map holds the view that is up; Play shows only with ≥2 populated sections. Fragment `recent-features/v2.3208.md`.

#### Bid flow (v2.3200)
- The office's estimating poster as ten derived steps — Plans in Drive · Send RFQ · Plans in Tooling · Count & import · Takeoffs · Price · Review · Cover letter · PDF filed · Sent — from the one kernel [`bidFlow.ts`](../src/lib/bids/bidFlow.ts) (`deriveBidFlow`, `bidFlowSummary`, `bidFlowSegments`). Every step reads an existing column or ledger (never a minted roll-up); "sent" is `bids.bid_date_sent`; decided bids go quiet; "next" is the first gap after the furthest finished step. Review is `untracked` until the Mark reviewed stamp (v2.3201).
- Four sizes of [`BidFlowStrip`](../src/components/bids/BidFlowStrip.tsx): a **hairline** under the row's jump icons (phase segments; `role="img"` named by the summary), the **full** strip at the top of the expanded row (each step a door through `onOpenBidTab` / `onEditBid`, superintendent gating preserved), an **inline** pill (v2.3241) beside the bid's title on the five workflow tabs — ticks, summary, review stamp, a chevron that unfolds the full strip (`hideHeader`) above the header, folded by default and remembered per device ([`useBidFlowFold`](../src/hooks/useBidFlowFold.ts)); **Mark reviewed** sits beside the pill while the bid is unreviewed; since v2.9860 Counts on a wide card asks for the pill on one line (`pillOneLine`, the ticks beside the words) so it shares the title's line with the grade letter, the tools and Import (`CountsHeader.css`), and unfolds the steps without the phase names above them (`hidePhases`) — and a dots **compact** form kept for the record. Facts the bid row lacks (`bid_rfqs`, `bids_count_rows`, `bids_takeoff_rough_part_lines`, `bid_pricing_assignments`, `bid_proposal_rooms`) load once per list in [`useBidFlowFacts`](../src/hooks/useBidFlowFacts.ts). Help: *see where a bid is in the estimating flow*. Fragment `recent-features/v2.3200.md`.

#### Search Functionality
- **Full-width search input** filters bids in real-time
- **Searches across**:
  - Bid number
  - Project name
  - Project address
  - Customer name (GC/Builder)
  - Development name (v2.6019; `bidMatchesDevelopmentQuery`)
- **House filter (v2.6019, punch list #208)**: once any bid the board draws has a development, the house press sits beside the search (`DevelopmentFilterPress` over `developments/developmentFilterMenu.ts`, the kernel and the shared control of v2.8777, one control for this board and the Pipeline) — a grey house in the row's own press box with nothing picked, a blue chip with the name and an × with one, the same chip with a hollow house for *No development set* (`BID_BOARD_DEVELOPMENT_FILTER_NONE`); its menu is drawn by the app — *All developments*, each development by name with a ZZ test one last, *No development set* under its own rule, a count on every row over the bids the board draws (`bidsDrawnOnTheBoard`), a search box from eight developments, and at the foot *Open <name>* (the Development window) and *Manage developments* for the roles Settings shows that card to; the pick lives in the address as `?development=`, so a link to one development's bids can be sent and Back takes it off, comes off by itself when the loaded board does not hold it, and narrows every section and count the way the Pipeline's does (`filterBidsByDevelopment`); the tools row counts the house as 36 px, so the two book presses keep their words on a row 142 px narrower (`bidBoardWordsRow`), a phone with no ask open draws the house and the four presses on one line, and a phone's chip shares its line with the ask or the four presses and reads *None set* where that line cannot hold *No development set* (`bidBoardFilterChipNarrow`); the empty words name it (`bidsEmptyWords` → *None of the bids are in Harlow Ranch. All developments*).
- **Case-insensitive** matching
- **Empty state** reflects active search query
- Within each collapsible section, rows are ordered by **bid due date** ascending (earliest first); bids with **no due date set** (unmarked) appear **after** all dated rows in that section (**[`compareBidsForBidBoardDueDate`](../src/lib/compareBidsForBidBoardDueDate.ts)**; **`RECENT_FEATURES.md`** **v2.507**).
- **Not yet won or lost** sorts by `bid_date_sent` (v2.1760) and, since **v2.2905**, prints that key on every row — a `sent Wed 9/2` line under the Due chip (`bidBoardSentLabel`, [`bidBoardDateCells.ts`](../src/lib/bids/bidBoardDateCells.ts)); multi-GC rows also carry per-GC sent dates in their pills.
- **No due date chip (v2.2905, J10-F4)**: an UNSENT, undecided bid with no `bid_due_date` renders a dashed `No due date (+N)` chip (N = days since `created_at`) instead of a dash; red (`overdue` colors) once older than `UNSENT_NO_DUE_DATE_RED_AFTER_DAYS` (14). `bidBoardNoDueDateParts` — null for dated, sent or decided rows.
- **Loading skeleton (v2.2905, J10-F8)**: `Bids.tsx` keeps `bidsLoaded` (false until the first `loadBids` settles, success or error) and passes `loading` to `BidsBidBoardTab`; with no rows yet the board renders a `role="status"` "Loading bids…" skeleton rather than "No bids yet". Same gate serves the Robot Board. Since v2.9009 (finding 607) a first read that fails draws its reason on `OfflineRetryPanel`, *The bids could not be read*, and never "No bids yet": `bidBoardBody` (`src/lib/bids/bidBoardBody.ts`) says which of the four the board draws under its head, from the `bidsReadFailure` that `useBidsPageData` keeps until a read answers, and the page's own *Failed to load bids* line is written only over bids already drawn; the Robot Board mirror is unchanged. Since v2.9014 (finding 622) each row's Edit press is named with its bid's number and name (`bidEditPressName` in `bidFormatting.ts`).
- **Robots tab label (v2.2905, J10-F10)**: the tab reads `🤖 Robots` (was the emoji alone); the red pill is titled `N robot audits pending`.

#### Lost Bids
- **Lost bids are always hidden** on the Bid Board (no toggle)
- Empty state when all matching bids are lost: "No bids to show (all matching bids are lost)."

#### Scope chip and pill counts — one count kernel (v2.2937)
- The pinned pill row leads with a dashed **scope chip** naming the trade pill's trade (**Plumbing**, or **all trades** when no pill is selected); its title explains that every count on the page is that trade's and that the Dashboard's bid cards count all trades. The pill counts come from [`bidSentCounts.ts`](../src/lib/bids/bidSentCounts.ts) (`pillCounts`), the same pile rule as `bidBoardBuckets` — a pill and its section header cannot disagree. `Bids.tsx` derives `sentScope` from `selectedServiceTypeId` and passes it to the board, the three Followup lenses and By status.

#### Weekly bids sent (below board sections)
- Inside **Estimating Health** (since v2.2215; it used to sit between the **Lost** section and Health): **Weekly bids sent** buckets bids with **`bid_date_sent`** into **Sunday–Saturday** weeks in the company calendar (`America/Chicago`), the send day read as the date the column holds, never as a moment (`ymdFromDateLike`, v2.7170 — read as midnight UTC, a Sunday send fell in the week before; the Pulse's `sentBidsWithWeek` in `estimatingPulse.ts` reads it the same way). **One table**: each **column** is a week (newest first); **sticky** left column lists **estimators** (union across weeks; **Unassigned** last); **Outcomes** row shows **Won** and **Lost** only per week (**W** · **L**); **haven’t heard back** is still counted and remains on each cell’s **`aria-label`**. Each body cell is one compact **$K-n** string (**$** in **thousands K**, hyphen, **sent** count; see **[`formatDollarsAsThousandsK`](../src/lib/format.ts)**). **Click** a non-zero cell to open a list of bids for that week and estimator; choose a row to open **Bid preview**. Uses **`buildBidBoardWeeklySentSummaries`** + **`buildBidBoardWeeklySentPivot`** in **[`bidBoardWeeklySentStats.ts`](../src/lib/bidBoardWeeklySentStats.ts)**. Same **service type** filter and Bid Board **search** as the main table; last **26** weeks. Rendered by **[`BidBoardEstimatingHealthSection.tsx`](../src/components/bids/BidBoardEstimatingHealthSection.tsx)** (the standalone `BidBoardWeeklySentSection` retired with the Old view, v2.2215) with **[`BidBoardWeeklySentCellModal.tsx`](../src/components/bids/BidBoardWeeklySentCellModal.tsx)**. See `RECENT_FEATURES.md` **v2.437**–**v2.441**.
- **Owner or dev — estimator labor cost** (below **Weekly bids sent**; `canSeeEstimatingLabor`, the owner since v2.6764, a dev alone before): a second bordered section uses the **same weeks and estimator rows** as the weekly-sent pivot (**Unassigned** excluded). Each cell stacks **Labor $ / estimate** (all **`clock_sessions`** hours for that user and company week × **`people_pay_config.hourly_wage`**, keyed by **`trim(users.name)`** ↔ **`person_name`**, divided by **sent count**) and **cents per $ of bid value sent** (same labor cost ÷ sum of **`bid_value`** for sent bids). Open sessions contribute through “now”; rejected/revoked sessions are excluded; missing pay config shows **—**. Internal snapshot only—not payroll or billing. **[`bidBoardWeeklyEstimatorLaborCost.ts`](../src/lib/bidBoardWeeklyEstimatorLaborCost.ts)**, **[`BidBoardWeeklyEstimatorLaborDevSection.tsx`](../src/components/bids/BidBoardWeeklyEstimatorLaborDevSection.tsx)**; **`RECENT_FEATURES.md`** **v2.442**.
- **What we win, by the size of the bid** (v2.6975, punch list #318; under the Pulse, above the labor section): one row a size with the share won by dollars and the counts won, lost and with no mark, read from `filteredBids` so it follows the trade pill. The counting is the Bridge's `buildBidWins` ([`bidWins.ts`](../src/lib/bridge/bidWins.ts)): only a mark decides, an unmarked bid is half lost at 90 days and 95% at 180, a ZZ test bid is left out. **[`BidBoardWonBySizeSection.tsx`](../src/components/bids/BidBoardWonBySizeSection.tsx)**.

#### Notes (first column, expandable)
- Expanding a row opens bid and customer notes inline. Tabs (left to right): **All** (default when the row opens), **Bid**, **Customer** and **Reports** (`BidBoardNotesPanel.tsx`; the first three read *All notes*, *Bid notes* and *Customer notes* when the column landed). **All** shows a single timeline of `bids_submission_entries` and `customer_contacts` (when the bid has a linked customer), with **+ bid note** / **+ customer note**. **Bid** and **Customer** show only that source, and **Reports** lists the bid's field reports (`BidBoardFieldReportsList`). See `RECENT_FEATURES.md` v2.148 and `src/components/bidBoard/UnifiedBidCustomerNotes.tsx`. Since v2.8825 (punch list #426) the four note filters (`BidBoardNotesPanel.tsx`) and **+ bid note** / **+ customer note** (`UnifiedBidCustomerNotes.tsx`) each take `minHeight: phoneTall(0)` (`src/lib/phonePressFloor.ts`): 44 px at a phone's width, their own 25.5 px at a desk, in the Bid window, on the board's opened row and on a record's notes alike.

#### Table Columns

Column order (left to right; leading **expand** chevron opens inline **Notes** — see above):
1. **Project Folder** - Folder icon linking to drive folder (a grey folder that opens the Files window when the bid has none, since v2.6914; see below). **Since v2.8882 (punch list #306, PR 6) the bid's camera and folder wear a B, and a bid with a job draws the job's camera and folder after them, each with a J** (`bidBoardJobDoors.ts`, read through `bid_board_job_doors` by `useBidJobDoorsByBid`; the two slots stand empty until the bid has a job; the J camera opens `JobPhotosWindow`; since v2.8909 a phone card's row of slots is a grid no wider than the card, `boardSlotRowStyle` in `bidBoardLinkSlots.ts`, so its seven slots narrow together on a 320 px phone and keep their place). **Since v2.6860 (punch list #306) a photos icon comes first in the Links cluster and is always drawn**: the camera is grey while the bid has no photos and blue with their count after (`photosSlot`, `src/lib/bids/bidPhotoWindow.ts`; the counts are one paged read of `bid_photos` for the page's bids, `useBidPhotoCountsByBid`), and it opens the bid's **Files** window on the photos (`BidFilesModal.tsx`, the photos its first row through `useBidPhotosPanel.tsx`; guide `add-photos-to-a-bid`). **Since v2.6883 every link has its own place**: after the camera come four fixed slots, folder, plans, CountTooling and submission (`boardLinkSlots`, `src/lib/bids/bidBoardLinkSlots.ts`), so an icon sits in the same spot on every row; a second CountTooling project follows the slots, and a won bid's chips sit on their own line above the icons. **Since v2.6914 a link the bid does not have draws its icon in grey**, named for what is missing, and a press opens the Files window on that row: five rows in the column's order (`bidFileRows`, `src/lib/bids/bidFilesWindow.ts`), **Open ↗** on a row the bid has. **Since v2.6922 the window sets a link itself**: **Set the link** on a row with nothing and **Change** on a row with its link open a box under the row, and **Save the link** writes the column the form writes (`linkDraft`, `src/lib/bids/bidFilesIo.ts`); the project folder's box also offers **Make the project folder** (`bid-photos` → `make`); **Add a set** on the Plans row opens the form's plan sets field; **Open Edit bid** in a box opens the form landed on the field (`BidFormFocus`). **Since v2.7097 a photo taken with no signal waits on the phone**: a send lost to the signal keeps the shot (`keptPhotos.ts`), the Add press goes through the outbox as a `bid-photos` press (`queuedBidPhotos`), the window counts what waits (`photosOnThisPhone`) and still offers the camera when its read failed for want of signal, and the counts read again when the press lands (`landedBidPhotos` on `OUTBOX_LANDED_EVENT`). On refresh, Photos and Files keep the open picture by ID, update its title and arrows from the current list and return to the grid if that ID disappears. Since v2.9599 the J camera counts a photo added in the window it opens with no reload: `JobPhotosWindow`'s `onChanged` and a landed `job-photos` press (`landedJobPhotos` in `bidBoardJobDoors.ts`) each read `bid_board_job_doors` again (`refreshBidJobDoors` in `useBidBoardScope`). A blue link still goes straight out. Guide `see-what-files-a-bid-has`.
2. **Job Plans** - Document icon linking to plans (grey when the bid has none, opening the Files window on its Plans row, v2.6914); since v2.6169 a bid with two or more plan sets opens the **Plans on b…** picker instead (see [Plan sets on a bid](#plan-sets-on-a-bid-v26168--v26169))
3. **GC/Builder** - Customer name (clickable for details); under it the development's house line when the bid has one (v2.6019) and, for the people who research permits, an undecided bid's permit chip (*Applied …*, *Issued …*, *Permit lists* the name and its day since v2.7942, which read *Plumbing permit · another name* before, and since v2.6959 *Plumbing permit · ours* when the name the city lists is one of ours, [GLOSSARY.md](./GLOSSARY.md) → *GC / Builder*; v2.6870, punch list #307; a chip whose bid has a line on **Followup → Permit news** is a press that opens it (v2.7942); the lines moved there in v2.7941 from the strip **Permit news on your bids** above the sections, BIDS_BOARD_FORM_ARCHITECTURE), and the opened row carries a *Development* fact beside GC/Builder; since v2.7279 (punch list #357) the GC's difficulty chip **Rated N points** beside the name in the list row, the opened row and the phone card, *Rate them* on the opened row alone since v2.7296, for whoever the price list lets rate a GC with no rating (v2.7301), each opening the master's sheet for that bid since v2.7358 (for everyone else the chip opens the card on the customer's page), **Rate GCs after a job** on the tools row while an end-of-job ask is open (v2.7358), and from v2.7301 to v2.8781 the tools row's **Pricing rules** door, the price list that says what a point costs and who may rate, with **The score’s target** under it since v2.7361; since v2.8781 the door is on a bid's Pricing tab and the board opens the window for its address alone, `/bids?tab=bid-board&rules=1` ([GLOSSARY.md](./GLOSSARY.md) → *GC difficulty rating*); since v2.7347 (punch list #360) *Can’t be scored* on a priced bid the Scores tab could not judge, since v2.7369 *Closed +$N* on a won bid whose job was billed, and **Your score**, the estimator's own row above the sections ([GLOSSARY.md](./GLOSSARY.md) → *Scores*)
4. **Bid #** - Auto-generated for new bids; displayed with **trade-specific prefix** + number (e.g. **`BP456`**, **`B456`** when **`service_types.ledger_bid_prefix`** is blank — **v2.432**) on the board and in Clock In search. On the **Bid Board** table, **`BidBoardBidNumberMark`** (**[`Bids.tsx`](../src/pages/Bids.tsx)**) scales the **entire** prefix at **`0.7em`** and the numeric **`bid_number`** at inherited size so multi-letter prefixes (e.g. **BP**) stay uniform (**`RECENT_FEATURES`** **v2.498**). **When set, prefix+`{n}` is clickable on the Bid Board** and opens **Bid preview** (same as the Preview column). Editable only by dev, master, assistant (read-only for estimator, primary)
5. **Project Name** - Bid identifier
6. **Address** - Project location; line break after first comma (street on line 1, city/state on line 2)
7. **Account Man** - Account manager or estimator name
8. **Bid** - Total bid amount (short format). **Empty bid-value alert** (**`RECENT_FEATURES.md`** **v2.532**): when a bid is in **"Not yet won or lost"** (**`bid_date_sent`** set + **`outcome`** not **`won`** / **`lost`** / **`started_or_complete`**) and **`bid_value`** is null / `0` / unparseable, the cell renders a red filled-circle **`$`** button (18×18 px, **`#dc2626`**) in place of the **—** em-dash. Click opens **Edit Bid** with **`focus: 'bidValue'`** so the **`pendingBidFormFocus`** effect scroll-centers, focuses, and **`.select()`**s the **Bid Value** input (id **`bid-form-bid-value`**), then pulses an amber outline (**`#d97706`**) + background (**`#fffbeb`**) for **1.6s**. **`e.stopPropagation()`** on the button so it doesn't trigger row-level handlers. Predicate **[`shouldShowEmptyBidValueAlert`](../src/lib/bidBoardEmptyBidValueAlert.ts)** is reusable for other bid surfaces (Submission & Followup, Working board). **12** unit tests in **[`bidBoardEmptyBidValueAlert.test.ts`](../src/lib/bidBoardEmptyBidValueAlert.test.ts)**.
9. **Bid Date** - Bid due date (date and bracket on separate lines)
10. **Distance to Office** - Miles (rounded)
11. **Last Contact** - Weekday and date on separate lines (e.g., "Wed" / "2/11"); clickable; "+" if none. `bids.last_contact` is a `timestamptz`: every read-side date slice goes through `toAppTzYmd` ([`datetimeLocal.ts`](../src/utils/datetimeLocal.ts)) — the Bid preview lens used to slice the UTC ISO string and showed evening contacts a day late (v2.2905, J10-F1). The other four preview dates are `date` columns and slice as-is.
12. **Counts** - Hexagon icon button; clicking opens that bid in the Counts tab
13. **Preview** - Eye icon; opens **Bid preview** for that row
14. **Edit** - Gear icon button (header hidden, only icon visible)

**Note**: Removed / relocated from earlier table versions:
- Old single-cell **Notes** column (replaced by expandable row + **All / Bid / Customer**)
- Win/Loss (removed)
- Sent Date (removed)
- Agreed Value (removed)
- Maximum Profit (removed)

#### Edit and Delete Workflows

**Edit Bid Modal**:
- Opened by clicking gear icon in Edit column
- **The Bid window** (`RECENT_FEATURES.md` **v2.1847**): editing an existing bid opens **[`BidWindowModal`](../src/components/bids/BidWindowModal.tsx)** — tabs **Bid** ([`BidPreviewModal`](../src/components/bids/BidPreviewModal.tsx) in `paneMode`; at a phone's width, 640 px and under, its presses take a 44 px floor since v2.8496, punch list #426, after v2.8464 gave the window's ✕ the same: the *Open in Bids* tabs and the *Files & links* chips through `bidWindowChipPress`, and **Map**, the development's line, the GC's name and **Show all fields** through `bidWindowLinePress`, both in `lib/bids/bidWindowPhonePress.ts`) · **Edit** ([`BidFormModal`](../src/components/bids/BidFormModal.tsx) `embedded`), one ✕, Esc closes (blocked while a stacked modal is above). Both panes stay mounted, so half-typed edits survive a flip. **The Edit tab autosaves** (v2.3130 — `useJobFormAutosaveSlice` over the bid form in `Bids.tsx`, dirty-only diff via `pruneUnchangedBidUpdateFields`, `markSaved` baseline, attestation-aware; the ✕ / Esc / Open Counts flush first and a failed flush keeps the window open with Retry / Keep editing / Close without saving; `refreshKey` re-reads the Bid tab after each write). **New Bid renders the plain form** (no window) and keeps its dedicated **Create bid** button. The `openBidEdit=1` deep link and every board Edit button land on the Edit tab.
- **Cancel** is the window's ✕ (the plain New Bid form keeps its own ✕ in the top-right)
- **Pickers**: **Estimator**, **Account Man**, **Service Type**, and **Win/Loss** use **`SearchableSelect`** ([`src/components/SearchableSelect.tsx`](../src/components/SearchableSelect.tsx)): button trigger, optional search, list in a **portal** above the modal. **Service Type** and **Project Name** are required for save (client-side `bidFormMissingFields`). **Estimator** and **Account Man** options come from **`loadEstimatorUsers`** in [`Bids.tsx`](../src/pages/Bids.tsx): **non-archived** users (`archived_at` null), **not** the **Helper** role (`helpers`), ordered by name (**`withSupabaseRetry`**); client-side drop if **name** trim equals **`delete`** case-insensitively (**`RECENT_FEATURES.md`** **v2.449**). Rare legacy rows may still reference excluded users until reassigned.
- **Field order** (sectioned form since the v2.1839 redesign — see `RECENT_FEATURES.md` **v2.1839** for the full map):
  1. **Hero**: Project Name* (heading-size) | Bid #; Linked Project picker under the name
  2. **People row**: Estimator | Account Man | Service Type*
  3. **Status & dates** section: Bid Due Date (+due time) | Bid Date Sent (+attestation microcopy) | Last Contact; since v2.7500 a **Schedule** row under Bid Date Sent, the bid's promised schedule as a Start, an End and a *No end date* tick a person types (`BidScheduleFields` over `lib/bids/bidSchedule.ts`, columns `bids.schedule_start` / `schedule_end` / `schedule_open_ended`; a start with neither an end nor the tick does not save; the Development page's By date view draws it and sets it from a bid's card); **Win/Loss segmented control** (Open · Won · Lost · Started/Complete) with Loss reason / Start Date revealing inline, then the **Job** block (v2.2859: Open the job / "J#### opened from this bid") on saved bids
  4. **Location** section: Project Address (full width, map link), Distance to Office with **↻ Auto** fill (v2.1855 — routed Google miles via `driving-distance`, straight-line ≈ estimate fallback, anchored to Settings → Office address; auto-fills on address blur when blank, never overwrites a typed value). *Plan Pages removed in v2.1855 (column + old data kept).*
  5. **Files & links** section: Project Folder, then Job Plans | CountTooling, then Bid Submission | Design Drawing Plan Date (paste buttons kept); the Plans section above it carries the **Plan sets** list on a saved bid (v2.6169)
  6. **People** section: GC/Builder (customer) with read-only contact chips, Project Contact | Submitted to
  7. **ITB & submission links** section (v2.1851): repeating URL rows for the bid's ITB portal pages (`bids.itb_links` jsonb) — live portal label (PlanHub, BuildingConnected, …), paste, × remove, + Add ITB link
  8. **Money** section (Bid Value | Agreed Value | Maximum Profit), **Notes**, then the **sticky footer** (Delete bid… quiet-left, Archive from board; on the Edit tab the autosave status line + **Open Counts** — no Save button since v2.3130; on New Bid the required hint, **Create and open counts**, **Create bid**)
- **Started or complete is derived from the job** (v2.3069): a `jobs_ledger` row carrying `bid_id` moves the bid to **Started or complete** by trigger (`jobs_ledger_bid_outcome_from_job`) — the Job form, **Open the job**, the signed-estimate auto-create and imports alike; the Job form tells the person with a five-second toast when it moved. Removing a link never clears an outcome.
- **Win/Loss change log** (**`RECENT_FEATURES.md`** **v2.507**): When **Win/Loss** is saved with a different value than before (including on a **New bid** first save), an automatic line is appended to **`bids_submission_entries`** (same place as **Bid notes**): human-readable from → to labels, **who made the change** (display name from **`useAuth` `profileName`**, else email), optional **Loss reason** when the new outcome is **Lost**, and **`bids.last_contact`** is set to that note’s **`occurred_at`**. Implementation: [`outcomeChangeBidNote.ts`](../src/lib/outcomeChangeBidNote.ts), [`Bids.tsx`](../src/pages/Bids.tsx) **`insertOutcomeChangeBidNoteAfterSave`** on **Save** / **Save and start Counts**.
- **Came in by email** (v2.6509): **Put it on a bid…** in the Messages email viewer ties the email to the bid and appends one line to **`bids_submission_entries`** through `bid_log_message_in` (`20261104181239`, SECURITY DEFINER behind the office team's `follow_up_press`, so a controller's press lands though the log's INSERT policy lacks the role; the email must have come in and be tied to that bid already): *Invitation to bid came in by email from Glenn Gelwin, Oct 22.*, *Addendum came in by email from …*, or for a plain email *An email came in from …: Re: fixture schedule.*; an invitation with no answer is answered as a bid on `messages.invitation`, so New stops asking *Bid it?*. **Start a bid** beside it is the *Bid it?* card's `start_bid_from_message`. The viewer's rule and words are [`MESSAGES_ARCHITECTURE.md`](./MESSAGES_ARCHITECTURE.md)'s (the thread window's slots).
- **Copy Bid** (**Service Type** chip — **`RECENT_FEATURES.md`** **v2.493**): Opens a nested dialog titled **Copy Bid** (other-trade bids for the same address: **Open B…** on a saved sibling bid, **Copy to new … bid**, **Duplicate this … bid**). Since v2.2859 the dialog is about copying only — its old bottom **Job** section moved into the form body (next bullet). **What a copy takes** (`duplicate_bid_to_service_type`, v2.4413): the counts, the takeoff with its stage boxes and Sold in rules (v2.4388), the labor rows, its own clone of each price the bid owns with their entries (custom prices, hidden rows, assignments and the saved price re-keyed onto the clones; a shared book stays shared), and, in the same trade only, the quoted fixture costs. A bid with versions copies the version it is on as one plain bid. Guide: *copy a bid into another trade or duplicate it*.
- **Job block (v2.2859, journey Tier-1 #8)**: on a saved bid, the **Win / Loss** row carries a **Job** block rendered by **[`BidWonJobActions`](../src/components/bids/BidWonJobActions.tsx)** (since v2.5647, punch list #129, with the **money line** under its job-accounts row for the job's people, `BidMoneyLine.tsx` over `lib/bids/bidMoneyLine.ts` and one `list_bid_money_strip` read per bid: the job's stage, what is still open after the payment rule, the customer's latest word and its days past, **Send the pay page**, the customer's speech bubble opening the Pipeline row's `JobCustomerSheet`, and since v2.5648 **Write down their word**, the Pipeline's promise sheet with its switch, a day they will pay by or that they say they paid; the guide *see where a job you bid stands on money*) — primary **Open the job** (green when the bid reads Won / Started) → app-wide **New Job** via **[`JobFormModalContext`](../src/contexts/JobFormModalContext.tsx)** **`openNewJob({ prefillBidId })`**; **[`JobFormModal.tsx`](../src/components/jobs/JobFormModal.tsx)** runs **`applyPrefillFromBid`** after **`initDone`** (same outcome as **Jobs → New Job → Import**). Once a job carries `jobs_ledger.bid_id = bid` ([`useJobsOpenedFromBid`](../src/hooks/useJobsOpenedFromBid.ts), refetched on `JOB_CREATED_FROM_BID_EVENT`) the block reads **"J1007 opened from this bid"** + **Open the job** (`openEditJob`) + quiet **Create another job**; a second conversion is confirmed in the job form. Who sees which button: pure kernel [`wonMomentActions.ts`](../src/lib/bids/wonMomentActions.ts) — create for dev/master/assistant/controller, open-existing for the v2.2741 `canSeeBidBoardJobLinks` set, nothing for superintendents. Since v2.7244 the kernel takes `jobsLoaded`: while the block's own lookup is out (`false`) it answers no door that starts a job or hands one to Dispatch (`startsOrHandsOffAJob`), `open_existing` alone when a job is held, so a slow lookup can no longer draw **Open the job** on a bid whose job exists; `useJobsOpenedFromBid`'s `loaded` is true only for the bid it was read for, and the Bid Board's rows, which pass `knownJob`, draw at once. **Estimators send a draft (v2.5659)**: they may not insert a job row, so their block offers **Send to Dispatch**, the draft sheet [`JobDraftSheet.tsx`](../src/components/bids/JobDraftSheet.tsx) over [`lib/bids/jobDraft.ts`](../src/lib/bids/jobDraft.ts) (the job's name, address, the GC that won it, the figure it starts at, the trade, a wanted-by day and a note, prefilled by the import's own kernels through `loadBidImportGcs`; since v2.7201 the winning GC's **pay terms** too, `DraftPayTermsPart` under the GC, *+ Add their pay terms*, riding `JobDraft.payTerms` for the office to check and save as the calendar, and once the bid has a job *+ Send their pay terms to the office* (`BidPayTermsToOffice`) files a `pay_terms_from_bid` request instead — the Glossary's **Pay calendar**), filed on the Dispatch hand-off below with the draft in `pending_payload.job_draft`; the block then reads **Sent to Dispatch Oct 20 · waiting**, and once the job exists its chip, which `useJobsOpenedFromBid` reads through `list_bid_jobs_opened` for a role that reads no job row. The inbox's **Open the job** opens New Job with the draft laid over the import (its GC with no picker, its figure with no question, its name, address and trade), for the office alone since v2.5670 (`canCreateJobFromBid`; an estimator who is a Dispatch member sees the draft and no button), and the close note names the job as the board numbers it, HCP else C# (`effectiveJobLedgerNumber`, `openJobSweepJobsByBidId`); the assistant adds the team and the schedule. **Won → Dispatch (v2.3143)**: a quiet **Ask Dispatch to open it** beside Open the job files a Task Dispatch to-do (`dispatch_requests.pending_action = 'open_job_from_bid'`, `bid_id` set — [`wonDispatchHandoff.ts`](../src/lib/bids/wonDispatchHandoff.ts)) whose inbox row carries one **Open the job** button (same `openNewJob({ prefillBidId })`); **primary** — the one role that can mark Won without the job door — gets the ask as its primary button and the Edit Bid autosave sends it automatically on the Won transition (`shouldAutoAskDispatchOnWon`); while the to-do is open the block shows an amber **Dispatch asked · by … · N min ago** chip; the job form closes the to-do when it creates the job (`closeOpenJobFromBidRequests`), and the inbox's own sweep closes any it finds already carrying a job. The same component renders **compact** ("open the job →") beside any GC pill that reads **won** on the Bid Board lines and Followup's **Sent to — by GC**, and inside the **Waiting to hear** "You won it" strip after the one-tap Won. Never reads `bid_versions.outcome`.

**Confirm bid sent (Bid Date Sent attestation)**:
- When **Bid Date Sent** is changed to a **new** calendar date (different from the value last saved on the bid), a **Confirm bid sent** modal opens before the change can be saved: three required acknowledgments (email, phone follow-up, honesty) and **Confirm sent date**.
- Optional **Adds to bid note:** field — free text (placeholder describes call/voicemail follow-up). If provided, after the user confirms the modal and **Save**s the bid (or **Save and start Counts**), the text is appended as a **Bid Note**: insert into **`bids_submission_entries`** with **`created_by`** = current user, and **`bids.last_contact`** is updated to match the note’s **`occurred_at`** (same behavior as adding a note in **Submission & Followup** or **Bid Board**). Empty field adds no row.
- Code: [`Bids.tsx`](../src/pages/Bids.tsx) (`bidSentAttestModalOpen`, `insertPendingBidSentFollowupSubmissionNoteAfterSave`).

**Working-board archive (soft hide)** (**`RECENT_FEATURES.md`** **v2.518**):
- **Archive from board** is always in the modal footer (v2.4266): a bid that cannot be archived greys it, and a press says why and which field to change (`archiveFromBoardBlockedReason` in `src/lib/workingBoardArchiveEligibility.ts`, the words v2.4268); on an archived bid it reads **Put back on board**. An eligible press opens the same confirm flow as before (`promptArchiveWorkingBoardBid`); confirm overlay stacks above the edit modal (**`z-index`** **1005**).

**Delete Bid Confirmation**:
- **"Delete bid" button** in Edit Bid modal opens separate confirmation modal
- **Confirmation requirement**: User must type project name to enable Delete button
- If project name is empty, can leave input empty to confirm
- **Cancel** closes only the delete modal (returns to Edit modal)
- **Delete** removes bid and closes both modals on success

#### New Bid Modal

**Features**:
- Project Name is required field (marked with *)
- Client-side validation prevents save when empty
- Error message: "Project Name is required."
- **"Save and start Counts" button** (bottom left):
  - Saves the bid
  - Switches to Counts tab
  - Preselects the new bid for counting

---

## Builder Review Tab

> Since the Followup merge (v2.1796 era) this renders as the **By builder** lens of the **Followup** tab — the standalone strip button is gone, but the tab key and everything below still hold. Sibling lenses: **By status** (see [Submission & Followup Tab](#submission--followup-tab)), **Why we lost** ([`BidsWhyWeLostLens`](../src/components/bids/BidsWhyWeLostLens.tsx), `RECENT_FEATURES.md` v2.1797), and **Waiting to hear** ([`BidsWaitingToHearLens`](../src/components/bids/BidsWaitingToHearLens.tsx), `docs/recent-features/` v2.1990/v2.1992).

URL: **`?tab=builder-review`**. One expandable card per **customer** (GC/Builder) showing that customer's bids across **all trades** (`loadBids(null)`), bucketed by status, with contact persons, notes, and a **PIA** (pain-in-the-…) flag persisted per user in localStorage. Sort/search toolbar; **New Bid** prefilled with the customer; deep links from a bid highlight its customer card. Component: [`src/components/bids/BidsBuilderReviewTab.tsx`](../src/components/bids/BidsBuilderReviewTab.tsx). Customer notes use the same stacked-card pattern as bid notes (see `RECENT_FEATURES.md`, present since the early **v2.51/v2.52** era). Structure/coupling detail: [`BIDS_TABS_ARCHITECTURE.md`](./BIDS_TABS_ARCHITECTURE.md#builder-review--builder-review).

---

## Bid Costs Tab

URL: **`?tab=bid-costs`**. The **pursuit ledger** (v2.3336): what it costs us to bid. Gate `canSeeBidCosts(role)` — dev, master_technician, controller, assistant, estimator (others are redirected to the board); `canSeeBidCostDollars(role)` — dev, master_technician, controller read wage-derived dollars, the rest read the same ledger in hours (both in [`src/lib/bids/bidPursuit.ts`](../src/lib/bids/bidPursuit.ts)). One table with the outcome as a filter (Open · Won incl. started/complete · Lost · Unsent), a window (90 d / year / all on the sent date, else created), "bids with no time" and "robot bids" (ZZ Twin / ZZ Shadow) folded by default, search, a totals row, four summary tiles (spend · per bid · won of decided by value · spent on lost) and an estimator rail (click filters). Pursuit cost = clocked team labor (`loadTeamLaborDataForBids` in [`src/utils/teamLabor.ts`](../src/utils/teamLabor.ts)) + card charges / supply splits / tally parts / materials moved onto the bid (`bidAssignedCostsByBidId`, Mercury allocations by absolute amount). Clicking a row selects the bid across the workflow tabs (`setSharedBid`). A second lens, **Cost to win** (v2.3341, [`src/lib/bids/bidCostToWin.ts`](../src/lib/bids/bidCostToWin.ts)), rolls the same window up **by estimator** or **by GC**: bids, bids with time, hours, spend, won / lost / open, won value, hit rate by value, and pursuit dollars per $1k won (counts and values read every bid; hours and spend only the clocked ones); a row click opens the Pursuit ledger filtered to that person or GC. A third lens, **Bid vs actual** (v2.3342, [`src/lib/bids/bidVsActual.ts`](../src/lib/bids/bidVsActual.ts) + [`useBidVsActual`](../src/hooks/useBidVsActual.ts)), lists every job linked to its bid (`jobs_ledger.bid_id`) with pursuit cost, price, the margin the bid was priced at (**Priced**, v2.5043: `bids.priced_*` read fail-soft by `loadBidPricedMargins`, "not priced on the Workbench" without a stamp), the `job_budgets` snapshot's predicted hours and direct cost, recorded field hours (`get_man_hours_by_job`), % done and a worded read (not costed · hours missing · check the count sheet · under / on the book / over); **Cost it →** selects the bid and opens the Labor tab. Since v2.5046 (Burn against the bid, piece 2) the dollar roles also read **Direct**: each job's direct margin at completion, built with the job's own Costs-tab calls ([`useBidVsActualBurnInputs`](../src/hooks/useBidVsActualBurnInputs.ts) over `loadJobChargesTimelineInputs`, four jobs at a time, then [`bidVsActualJobVerdict`](../src/lib/bids/bidVsActualBurn.ts): `resolveJobBudget` → `buildBurnForVerdict` → `buildCostsVerdict`, overhead left out), with the points it runs under or over the priced margin; **▸** opens a row ([`BidVsActualRowDetail`](../src/components/bids/BidVsActualRowDetail.tsx)) into the Costs tab's by-section table (dollar roles) and **earned value by stage** in hours for every role ([`stageEarnedValue.ts`](../src/lib/bids/stageEarnedValue.ts): the bid's `labor_hours_by_stage` × each stage's progress off `list_job_stage_progress`, the job's billing lines mapped to rough / top / trim by name, a line that names no stage listed and left out, "no stage progress reported" rather than 0%). A fourth lens, **History & forecast** (v2.3355, [`src/lib/bids/bidForecast.ts`](../src/lib/bids/bidForecast.ts) + [`BidsForecastLens.tsx`](../src/components/bids/BidsForecastLens.tsx)), charts sent bids by month (won / lost / open / open-stale, win rate by count and value, months inside 120 days marked still deciding), reads time-to-decision from `bids.outcome_at` (v2.3354; an award older than that trigger carries its earliest linked job's creation day, never a day before the bid was sent, since v2.7347, and one with no job has none), and forecasts the open bids sent within 120 days at the win odds of their size band (under $50k / $50k–$500k / over $500k) by estimator; every bar, card, bucket and row opens a drill list of its bids. Component: [`src/components/bids/BidsBidCostsTab.tsx`](../src/components/bids/BidsBidCostsTab.tsx). See [`BIDS_TABS_ARCHITECTURE.md`](./BIDS_TABS_ARCHITECTURE.md#bid-costs--bid-costs).

> The **Unsent/Working kanban** tab (`?tab=working`) is documented in the [Overview](#unsentworking-tab-kanban) above — per-user columns in `bid_working_board_columns`/`_placements`, the system **Working** column feeding Clock In quick picks (**v2.369**), and working-board archive (**v2.517**/**v2.518**). Component: [`src/components/bids/BidsWorkingBoard.tsx`](../src/components/bids/BidsWorkingBoard.tsx).

---

## Estimators Tab

URL: **`?tab=estimators`**. This view opens to every [Bids role](#role-access) except `primary`. It follows Bid Costs when both are visible.

### Purpose
Who works on bids, and which bids their week went to. One block a person, one company week at a time. It reads the bids people keep on their day's list at clock out (`bid_day_entries`) and the hours `list_bid_hours` splits onto them, since estimators clock in to the office job and almost never onto a bid (v2.9836; before it the page was a 30-day grid of clock sessions put on a bid).

### Who is on the page
`estimatorPeople` in [`estimatorWeek.ts`](../src/lib/bids/estimatorWeek.ts):
- **Shown**: anyone with a kept bid or time clocked onto one in the 30 days that end with the week on screen, whatever their role, and anyone on **Always show…**.
- **Never shown**: robots, sample accounts, the walk tester (`isActiveRosterPerson`), a name that starts with ZZ, and archived people. A dev shows only when **Always show…** names them.
- **Folded**: an estimator by role with no bid work in those days, under *Quiet for 30 days*. The robots are a count with a link to the Robot Board.

**Always show…** (dev, master_technician, assistant and controller) opens [`BidsEstimatorsExtraUsersModal.tsx`](../src/components/bids/BidsEstimatorsExtraUsersModal.tsx), one list for everyone, kept in **`bid_estimators_extra_users(user_id, added_at, added_by)`**. RLS on that table: authenticated **read**; dev / master_technician / assistant / controller **insert/delete** (inline role check, `primary` intentionally excluded). Migrations `20260515102040_bid_estimators_tab.sql` and the [controller policy update](../supabase/migrations/20260927210000_controller_reads_bids_and_estimates.sql).

### The week
- **‹** and **›** move a company week, Sunday to Saturday; **Back to this week** returns.
- Monday to Friday are drawn up to today. A Saturday or a Sunday is drawn only when somebody worked that day (`estimatorWeekDays`). Today is tinted.
- A bid's line says its number, its project and one of three things (`estimatorEntryWords`): **3 h 10 min**, time on the clock that went to it; **seen 35 min**, the rough time the app had it in front, where there are no approved clock hours; **on the list**, where neither was kept.
- `list_bid_hours` counts approved and closed clock sessions and leaves salaried people out, so this week mostly says *seen* until the days are approved. Time clocked straight onto a bid (`list_bid_estimators_window_hours`) stands in until its approved figure is there. The two are never added.
- Lists of bids began Nov 30, 2026 (`BID_LISTS_BEGAN_YMD`). An older week says so.
- When `list_bid_hours` is refused, the page says the hours are missing, with the reason, and draws the time seen.
- On a phone the days fold under **Show the week by day**.

### What is due, and bids nobody is working
Drawn on this week, while no search is on, from every bid with no send date that is not archived from the working board, adopted, a robot's or a ZZ test (`useOpenBidsToSend`, across the trades). The rules are in [`estimatorDue.ts`](../src/lib/bids/estimatorDue.ts).
- **Every open bid lands in one place** (`placeOpenBids`): with its estimator when they are on the page, else with whoever had it on their day last in the 30 days, else under **bids with nobody working them**.
- **Under a name**: the person's bids to send, the soonest due first, the undated ones folded. Each says when it is or was due and how far along it is: **Priced, not sent** (a bid value), **Counted, not priced** (count rows) or **Not counted**.
- **Three counts** over the page: due by the next office day and not priced, past due and not sent, and bids nobody is working. The first two open their bids under the counts; the third goes to its list.
- **Nobody is working them** goes by the clock-out lists and the clock alone. A person who keeps no list, such as one on a salary, can have a bid in hand that shows here until **Always show…** names them.
- **Pick an estimator** writes `bids.estimator_id` from the row (dev, master_technician, assistant, controller and estimator). The write holds only over the estimator the page shows, so a pick made elsewhere stands. A superintendent reads the name.

### Search
**Find a bid by number, project or GC** looks through all 30 days read, not the week alone, and draws each person's days on the bids it found. The match is a case-insensitive substring of the ledger label, the bid number, the project name or the GC (`customers.name`, else `bids_gc_builders.name`): `bidEstimatorsBidMatchesSearch` in [`bidEstimatorsTab.ts`](../src/lib/bidEstimatorsTab.ts).

### Cost mode (the owner or a dev)
A toggle gated on **`viewerRole`** `dev` or `master_technician` (v2.6764). Each bid's line adds **21k of 72k**: the day's part of the bid's value, by its part of the bid's whole hours (`estimatorEntryShare`), of the whole value. A line with only time seen says the whole value. A bid with no value says **no bid value** in red. It is a picture of where value is being worked on, not payroll or billing.

### Files
[`BidsEstimatorsTab.tsx`](../src/components/bids/BidsEstimatorsTab.tsx) draws the page, [`EstimatorPersonBlock.tsx`](../src/components/bids/EstimatorPersonBlock.tsx) a person, [`EstimatorOpenBids.tsx`](../src/components/bids/EstimatorOpenBids.tsx) the bids to send. [`useEstimatorWeek.ts`](../src/hooks/useEstimatorWeek.ts) and [`useOpenBidsToSend.ts`](../src/hooks/useOpenBidsToSend.ts) do the reads, and [`estimatorWeek.ts`](../src/lib/bids/estimatorWeek.ts) and [`estimatorDue.ts`](../src/lib/bids/estimatorDue.ts) hold the rules. [`Bids.tsx`](../src/pages/Bids.tsx) passes `onOpenBidPreview`. `list_bid_estimators_all_time_hours` is no longer called by the app. Guide: `see-who-is-working-on-which-bid`.

---

## Counts Tab

### Purpose
Enter fixture and tie-in counts for each bid. Counts form the foundation for material takeoffs and labor estimates.

### Counts header (v2.9758)

The title, marks and history tools share the top row.
The second row contains the bid workflow, robot status and import.
Press the five robot bars or their caption to open the existing status window.
The Astra window labels the five steps and highlights the current one.
A live Astra run takes the place of its generic shadow pill unless a separate fixture pull needs attention.
The ten workflow steps still expand in place.

### Astra status and timing (v2.9754)

The five bars track plans, counts, takeoff, pricing and the final number, and all five are green once the robot bid is sealed (v2.9760).
A question pauses Counts and a draft awaits review in amber.
The running timer starts when the worker picks up the current turn.
A finished draft shows elapsed time from the initial request until the draft is ready, including the queue and answers.
An early draft with no worker timestamps uses the review transition only while still in review.
The compact summary omits missing times and keeps the approval warning on the draft.
The status sheet gives the recorded times in Central time.

### Robot Review

Fable starts at Extra High on eligible active Beside me plumbing bids once Astra identifies the PDF. Request both on new work or add Fable to an existing Astra run. The comparison requires the same PDF and compatible installed rates and travel. Assessment of a human quantity uses exact unambiguous worksheet names. An unmatched row stays unassigned. Private decisions are appended under Estimate history. The application never automatically applies one estimator’s choices to the other.
[Sealed bidding](migrations/20261231083735_sealed_estimator_inputs.md) keeps saved answers and the private clarification exchange out of estimate turns.
Reviewers may inspect work as it arrives. Showing a result to a human never injects it into the other robot’s inputs.
Only two newly stamped estimates show Sealed independently. Keep the source PDF free of internal annotations.
An unpriced Fable response stays in Robot Review with the missing lines and the available pricing, outside totals and history.
Choose Compare in CountTooling to inspect that bid’s independently drawn marks.
The read-only workspaces keep each robot’s geometry in its estimate and open one verified PDF page in CountTooling.
The native length excludes drops and pricing factors.
A scale preview never changes the original, and the estimator’s own linked project opens separately.
A quantity, allowance or old estimate cannot supply missing marks.

Astra ties each fixture to a quantity page and optional description and installation detail pages in the same PDF.
The verified pricing reference connects a priced item to its original count even after sorting or renaming.
Counts and Takeoff evidence use the same digest-checked preview.
Astra compares the same fixture tag, scope and revision across these sources and records a [plan check](migrations/20261230223944_astra_plan_checks.md).
Astra assigns a [priority](migrations/20261231012535_astra_finding_priorities.md) to each discrepancy, missing detail and cost note.
Counts and Robot Review sort by the most urgent finding and filter by any matching priority without changing count references.
Discrepancies also feed Plan conflicts, where the estimator can prepare a call or RFI.
Citations and flags never add worksheet quantities or change pricing.
See [count sources](migrations/20261230212203_astra_count_sources.md) for the worker contract.

`?tab=robot&bidId=…` shares the workflow picker with Counts. The per-bid Robot Review tab stays separate from the Robots board. The next step uses the visible question, setup, worker state and released lines. A direct jump opens the pricing summary, conflict references or filtered evidence. The visit panel includes the latest saved entry. [Access](ACCESS_CONTROL.md#per-bid-robot-review) stays with the status RPC. For new eligible plumbing bids the default is **Beside me**. An explicit Blind choice stays independent. The assigned estimator can open current saved fixtures, rate gaps, a priced draft and the active question. Answer and resume uses the question event once and reads back the recorded decision. A held turn can retain a verified fixture subtotal. A changed source cannot. It indexes possible discrepancies and fee terms without assigning liability. The existing digest-bound source viewer opens saved pages. RFI and supplier text stay separate and disappear on refresh, bid change or exit. See [the estimator guide](../src/content/help/ask-astra-to-count-a-test-bid.md).

Recommendations stay on the input side of the existing confirmation actions.
The Astra prompt requests a choice with a reason before two complete options.
Only a complete recognized trailer labels advice as Astra’s.
Verification receives the exact original question.
Fable’s line source can include its own reason and confidence.
The comparison checks units, evidence method and agreement separately.
A guide covers older questions.
Quick RFI reads the current bid queue and writes only an explicitly reviewed manual draft through its existing policies.
The linked Astra dialog still uses the version-checked question RPC.
Team members can preview answers and RFI wording from a shared question without saving, querying private counts or loading the RFI queue.

Only the Robot Review picker adds progress, open questions and [private comparisons](migrations/20261230224855_robot_review_recap.md) to the grouped bid rows.
Changed since my last visit finds differences from the estimator’s last full review.
The panel compares before and now and shows the five latest decisions across notes, count actions and answers.
Routine worker steps and queue pickup alone leave the change count clear.
The preview preserves the last visit.
Open Astra questions and saved answers from the current run can show a [verified plan preview](migrations/20261231000946_robot_question_plan.md).
Underlined sheet references in Robot Review open the read-only Count Tooling frame with [question close-ups](migrations/20261231032832_robot_question_focus.md) when evidence is available.
The separate Count Tooling tab receives a verified single page and an optional vector crop through private message ports. It can switch views after the modal closes.
A [clarification](migrations/20261231042929_robot_review_clarification.md) asks for another reading and leaves the decision open.
The question check runs before opening, even when the preview already has the PDF.
A unique printed title in the lower right identifies the sheet. An ambiguous or unreadable title leaves the preview available.
Only that page is copied into the viewer over a dedicated MessageChannel to the Count Tooling origin. It has no saved project, marks or view token.
The viewer uses an explicit PDF page or a unique text match and highlights a matching room or detail label.
When the location is unclear, the estimator can compare two page thumbnails at a time, with possible room, detail and sheet matches first.
The question stays in view when the estimator opens the drawing, and closing the drawing preserves a typed answer.
It uses the Bid Board’s five stages, the shared assisted question and the assigned estimator’s open questions.
The count opens the same visible questions. A dash protects private or unknown counts.
With questions and Ready to review count bids after search, marks and visibility filters.

The Team questions section in the picker and Robots board lists the current assisted questions for loaded bids in due date order.
The Bid Board opens a teammate’s question in read-only mode. The fleet snapshot supplies only the question and matching identifiers. The assigned estimator still answers through the private bid status gate.

The assigned estimator can check a user-selected PDF locally before a request.
The check retains distinct folder paths and compares bytes only against an already released digest.
Takeoff evidence distinguishes modeled quantities from substitute rates and brings unpriced fixtures to the top.
The optional three-point call list and unsaved drafts clear on exit.
[Return history](migrations/20261230183150_robot_review_return.md) compares the current assisted result with the previous visible visit, retaining the latest comparison across refreshes.
The estimator can save decisions, corrections, fee checks, superseding sources and call replies independently of worksheet or queue changes.
A new source basis retains earlier decisions as history without treating them as current checks.

[Recovery](migrations/20261230184402_astra_hold_detail.md) keeps verified counts when an estimator retries a paused takeoff.
A bookmark, a call reply on a line and wording saved for later use are private decisions.
The optional room filter uses explicit identifiers and never splits a quantity.
Private selections open a comparison on the same bid in Counts, Takeoffs, Labor or Pricing.
The destination reads the current release again and requires the same review key.
Only the existing Counts controls can apply and undo a quantity.
A working PDF and original page map stay on the device and never change the source on a bid.

### Review Astra in Counts (v2.9746)

An assigned estimator can request a count, answer a question and compare the returned fixtures above the sheet.
Select the PDF citation, room or detail in the draft or Counts to preview the verified sheet.
The preview checks the PDF digest, uses the saved page number and marks only a unique matching text label.
A missing or ambiguous label leaves the full page available to inspect.
A changed or partial PDF blocks the preview.
Check the sheet before choosing a quantity.
Each choice applies to one fixture and the selected base version.
Keep, skip and confirm do not edit Counts.
Undo checks for later edits and for work linked to a new row.
The full draft shows the original quantities, rates and assumptions.
Approving or cancelling closes review and leaves saved worksheet changes in place.
[Database notes](migrations/20261214082811_astra_counts_review.md).

After the counts Astra goes on to the takeoff and the price (v2.9760).
**Compare full robot bid** opens `AstraEstimatePanel` in Counts: the building, the travel and the total, the sections, the labor and travel, and a box for the estimator's own total that compares and saves nothing.
A comparison held until the bid is sent opens then.
An automatic run whose first read of the plans failed is tried once more after ten minutes (v2.9759).
[Full bid notes](migrations/20261214204145_astra_full_bid.md).

### The Count Sheet (v2.1909; sole view since v2.2707)
The selected-bid card opens straight onto the **Count Sheet** (the Old / New pills, the `bids_counts_view_v2` preference, and the classic drag-sortable table — `CountRow.tsx` / `NewCountRow.tsx` — retired in v2.2707; **Clear all counts** moved onto the sheet's bottom row beside Export as .csv). The sheet: a totals line beside the view switch (items · counts (ea) · line feet (ft) · [area sq ft] · [unscaled px, red] · pages cited · [alternates] · the *N with no page* press that filters — worded by `countSheetFacts` and `countSheetNoPageWords` in `src/lib/bids/countSheetFacts.ts`, a file of their own because `countSheet.ts` is copied to the edge functions, units split by `src/lib/bids/countRowUnit.ts`, v2.2113; a strip of tiles above the view switch until v2.9860), a **By plan page** audit grouping (kernel `src/lib/bids/countSheet.ts`), chip-driven **quick add** with Enter-flow, a **duplicate guard** with one-click merge, and two-tap delete. Reorder and inline edits live on the sheet (drag handle in List mode); downstream costed/priced badges are the planned iteration 2. **v2.4188:** a third view, **By group** (`buildCountSheetGroupGroups`: base groups alphabetical, *No group*, then the alternates), each heading with its totals and an **Alternate** switch (`toggleAlternateTag` → `bids.alternate_group_tags`), an **ALT** mark on every alternate row, the alternates counted on the totals line, and the *Base* / *+ <alternate>* foot (`countSheetAlternateTotals`); the duplicate guard compares within `alternateScopeKey`, so one fixture may sit in the base and in an alternate. **A row's kind, tags and split** (v2.5654, punch list #128 PR 2): `bids_count_rows.kind` (fixture · pipe · fitting · equipment · allowance, null = the guess `guessRowKind` makes from the name), `tags[]` (the estimator's own words, never on paper) and `split_material_cents` / `split_markup_pct` / `split_taxable` (the row's material as sold, its own markup, whether it is taxed), carried by a copied version (`clone_count_rows_to_bid_version`), read and written by `rowMarksIo.ts`, drawn on the Pricing Workbench from PR 3 on (`rowPriceSplit.ts`, `priceBreakdown.ts`).

### Layout

**Selected Bid Panel** (at top):
- Shows currently selected bid details
- **Edit Bid button** in header (next to Close) opens Edit Bid modal
- **Import from /Tooling button**: Reads clipboard and imports tab-delimited rows (Fixture, Count, Plan Page). Use with /Tooling app "Copy to /Tooling" export. Format: `WC\t4\t1`, `ft of 4in PVC\t28.29\t1`, etc. One line per count row. Supports 4 columns: Fixture, Count, Group/Tag, Plan Page. **v2.4188:** a `[Group] ` prefix on the fixture becomes the row's `group_tag` and comes off the name (`COUNT_GROUP_PREFIX_RE`); CountTooling's `--- Alternate: <name> ---` heading marks that group as an alternate — the names merge onto `bids.alternate_group_tags` (migration `20260929230000`), the one list that says which groups are priced with and without, in every version of the bid.

**Search Box**:
- Positioned **below** selected-bid panel, **above** bids list table
- **Full width** (`boxSizing: 'border-box'`)
- Filters bids by Project Name

**Bids List Table**:
- Column header: "Project Name" (changed from "Project / GC")
- Click bid row to select and load counts

### Count Entry Interface

#### Table Headers
- **Reorder** - Drag handle (grip icon) for reordering rows
- **Count*** - Quantity (required)
- **Fixture*** - Fixture or tie-in name (required)
- **Group/Tag** - Optional group or tag (e.g., area label)
- **Plan Page** - Optional reference to plan sheet
- **Actions** - Edit/Delete buttons

All headers are centered.

#### Row Reordering
- **Drag handle**: Each row has a grip icon in the Reorder column; drag to move the row to a new position
- **Batch save**: Order is persisted in one database call via `update_bids_count_rows_order` RPC

#### Fixture Quick-Select Buttons

**Purpose**: Speed up data entry by populating common fixture names

**Button Groups**:
- Bathrooms (toilets, sinks, showers, tubs)
- Kitchen (sinks, dishwashers, disposals)
- Laundry (washers, utility sinks)
- Plumbing Fixtures (various common fixtures)
- Appliances (water heaters, etc.)

**Behavior**:
- Clicking button populates Fixture input field
- Allows manual editing after population
- Positioned below Fixture input in add-row form

#### Number Pad

**Layout**:
```
1  2  3
4  5  6
7  8  9
C  0  Del
```

**Functions**:
- **Digits 0-9**: Append to Count field
- **C (Clear)**: Clear entire Count field
- **Delete (Del)**: Backspace (remove last digit)

**Styling**: Centered grid below Count input

#### Combined Input Layout

The add-row form uses `colSpan={3}` to merge cells:
- **One cell** contains: Fixture input, Count input, Plan Page input
- **Arranged horizontally** in single row
- Allows compact, efficient data entry

#### Save Buttons

**Save** (renamed from "Add"):
- Saves the count row
- Closes the add-row form
- Refreshes count list
- Blue button styling

**Save & Add** (displays as two lines: "Save" / "& Add"):
- Saves the count row
- **Clears form fields**
- **Keeps form open** for next entry
- Refreshes count list
- Ideal for entering multiple counts quickly
- Blue button styling (matches "Add row")

#### Required Fields

Both Fixture and Count show:
- Asterisk in label (Fixture*, Count*)
- Placeholder text with asterisk
- Client-side validation on save

#### Import Counts

- **Import button**: Next to "Add row" when a bid is selected. Opens a modal for bulk import.
- **Format**: One line per count row. Columns separated by **tab** or **comma**:
  - Fixture or Tie-in (required)
  - Count (required)
  - Plan Page (optional) — or use 4 columns: Fixture, Count, Group/Tag, Plan Page
- **Examples**:
  - Tab (3 columns): `Toilet	5	A-101`
  - Tab (4 columns): `Toilet	5	Bathroom	A-101`
  - Comma: `Lavatory Sink,3,` or `Water Heater,1,M-1`
- **Multiple plan pages**: Use tab delimiter and put the full plan page string in the third column: `Toilet	5	4, 6, 7`
- **Paste from Excel**: Supports both tab and comma delimiters. Invalid lines are skipped and reported.
- **Success**: Toast shows imported count; modal closes; count list refreshes. **One run, one insert (v2.4720)**: both doors pass through `beginCountsImport` / `endCountsImport` (a ref set before the first `await` plus a `countsImportBusy` state) — a second press while a run is in flight is dropped, the paste box's Import and the **Import from /Tooling** buttons read **Importing…** and are disabled, Cancel and the text box hold; `insertCountRows` sends the whole payload as one `insert(chunk).select('id')` per 500 rows (ids come back in VALUES order, so the row-for-row Undo is unchanged) instead of one round trip per row.
- **A sheet that already has rows is reviewed first (v2.4699)**: both doors go through `importParsedCounts` in [`BidsCountsTab.tsx`](../src/components/bids/BidsCountsTab.tsx) — an empty sheet appends as before; otherwise [`reviewCountsImport`](../src/lib/bids/countsImportReview.ts) sorts the paste against the active version's rows into **Changed** (same name and group, a different count or page → Update, which keeps every part, price and submittal row keyed on the count row's id), **New** (→ Add), **Missing** (→ Remove or Keep) and **Same** (folded), plus **rename / move proposals** (a missing row and an added row with the same count where the name or the group held — opt-in, one update instead of a delete and an insert). Pairing is exact name + group, with a name-only fallback when unique on both sides inside the same alternate scope; never fuzzy. [`CountsImportReviewModal.tsx`](../src/components/bids/CountsImportReviewModal.tsx) draws it: a bucket switch first, a tick per row second, what hangs off each row beside it, **Apply N changes**. Missing starts on **Remove all** only when the parser's `scope` is `'all'` (the `--- Counts, … · every sheet … ---` heading), on **Keep all** for a partial copy or a hand-typed paste. A paste that matches row for row writes nothing and says so. The toast's Undo (`countsImportUndo.ts`) puts old values back and re-inserts removed rows bare. **Two projects on one bid (v2.5517, PR 1 of 3)**: [`countSources.ts`](../src/lib/bids/countSources.ts)'s `decideCountsImportMode` reads the copy's `t=<uuid>` token — a token the bid knows is a **recopy** (this project's share moves, the others' counts and pages stay), another project already on the bid a **combine** (every pair *Both counted*, the sum, nothing removed, Add to it by default), no token today's replace — over `bid_count_sources` (one row per CountTooling project on a bid) and `bids_count_rows.source_shares`; `reviewCountsImport` takes `mode` and `incomingKey`, and the undo keeps a re-inserted row's shares. The modal's faces and the tab's writes are v2.5519 (PR 2): the mode strip when a second project arrives (`counts-review-mode`), *Both counted* with Add to it · Replace · Leave as is and each row's math, the re-copy strip, *Only on the bid* folded, `registerCountSource` and the share writes on every update and insert, the bid's `count_tooling_plans_link` moving only when the copy is the bid's first project, and Undo deleting a project the import created. Edit Bid's project list, the Bid Board hover and the sheet's *From* pills are PR 3.
- **The robot's fixtures (v2.6188, punch list #221, PR 3 of five; the ground is v2.6180, the kernels v2.6181)**: once a bid's robot run is sealed (`buildRobotStage(...).fixturesOpen` over `robot_progress()`), the Counts head draws **Robot fixtures · N** beside *Import from /Tooling* (`counts-robot-fixtures`; N = rows not yet on her count and not set aside), opening [`RobotFixturesWindow.tsx`](../src/components/bids/RobotFixturesWindow.tsx) over the newest `bid_fixture_pulls` row and its `bid_fixture_pull_rows` ([`useRobotFixtures`](../src/hooks/useRobotFixtures.ts)). The kernel [`robotFixtures.ts`](../src/lib/bids/robotFixtures.ts) pairs the robot's rows to hers by tag first, then the book's name match, never fuzzily, and sorts them into **New** (sure rows start ticked; a row the plans give to others — `scope_flag` — and a *want a look* row start unticked), **On your count** (Update takes the robot's count onto her row and keeps her parts and prices; starts on Keep mine), **Same**, **On your count from the robot** and **Set aside**; every row opens into the plan text that backs it (`backing`), with the robot's check and its price each. **Add N fixtures** (`fixtureButtonWords`, `batchWords`' shape; the foot names the robot's total) calls `take_robot_fixtures(p_row_ids, p_bid_version_id, p_updates)`: the rows land on the active version with the robot registered as a `bid_count_sources` row (`source_kind = 'robot'`) and the shade is the share — [`robotFixtureShade.ts`](../src/lib/bids/robotFixtureShade.ts) says which rows are the robot's (blue tint, a rule at the left, in List, By plan page and By group), the *From* pill reads **Robot** or **Robot 2 → yours 3** once she changed the count, and `plan_tag` carries the robot's tag. The toast's **Undo** (ten seconds) is `untake_robot_fixture_rows(p_pull_id, p_row_ids)` since v2.6237 — that press's rows alone, where `untake_robot_fixtures(p_pull_id)` took back every press — and its toast says what it took back from the RPC's own counts (`fixturesUndoneToast`: *4 fixtures taken back, 1 row back to your number.*, a row she changed since *stays because you changed it*, *Nothing to undo.*, v2.6242); the run's `assisted_at` stays, and `robotRefresh` re-reads the count sources and `robotProgress` after Add, Undo, Set aside and Put back so the shade and the stage line follow without a reload (v2.6237). **Set aside, never delete**: a robot row's trash can reads **Set aside** (`count-row-set-aside`; `set_aside_robot_fixtures` with an optional reason from the window's chips), the fold line under the sheet (`counts-robot-set-aside`) lists them ghosted with **Put back** (`put_back_robot_fixtures`, landing again at her number). Her price book prices a landed row by name; where it has none the RPC lands the robot's unit price as the row's custom price. **The doors** (v2.6225, PR 3b): on the Pricing tab every row a pull landed shows a grey *robot $412* reference beside her price, a row her book could not price wears a **robot's price** chip whose title names **Use my book**, and **Price N robot rows at the robot's prices** (`price_robot_fixtures`) sits above the lock chip when rows landed before a price book was picked; the Robot status sheet reads **Fixtures ready · N · Review them** (or *N of M fixtures on your count · Review*) once the run is sealed and opens the Counts tab with the window up (`openRobotFixturesRequest`); **Open sheet** in the window opens the Plans panel at that page (`BidPlansPanel.openAtPage`), and *Open the Plans panel* on the before-sealed state at page 1. **The stage strip** (v2.6236, PR 4; [`RobotStageStrip.tsx`](../src/components/bids/RobotStageStrip.tsx) over `robotStage.ts`'s `buildRobotStage`): the Counts head's one-line pill beside the bid flow's (*Robot · fixtures ready · 23*) unfolds to the seven stops — Plans filed → Robot read the set → Fixtures ready → Checked → Sealed → Sent → Scored — with the lit stop's sentence and *Review them*; the same stops head the Robot status sheet above its timeline with the **assisted** chip once she took any; the Plans panel's footer says *The robot's fixtures are on the Counts tab.* while they are; the Dashboard's Needs You `robot-locked` card leads with *The robot's fixtures are ready on b641* (`selectRobotLockedShadows` carries `fixturesFound` / `fixturesTaken`); migration `20261031170000` widened `list_shadow_runs()` with `reference_bid_id`, `assisted_at`, `fixtures_found` / `fixtures_taken` / `fixtures_set_aside` and `fixtures_score`, every reader by column name. **Assisted** (v2.6237, PR 5): the Robot Board row prints *· assisted, not gated* and the fixtures line (`fixturesScoreWords`: *Fixtures: 19 of 23 taken, 2 changed, 2 set aside, 3 the robot missed.*), the envelope says *Assisted. You took robot fixtures on this bid, so it is shown and not gated.*, and the gate leaves the run out in all three places — `confidenceBoard.ts` (`isAssistedRun`, *N assisted runs set aside*), `robotScoreboard.ts` (never one of a job type's five in a row) and twin-mcp's `score_shadows` (`assisted_runs`); the From tile and Edit Bid's project list read *Robot* for a `source_kind = 'robot'` source (`countSourceLabel`, `BID_COUNT_SOURCE_SELECT`); `RobotIconKeyModal`'s Scored row says it. Guide: *add the robot's fixtures to your count*; GLOSSARY → Robot fixtures, Assisted (robot run).
- **A run in steps (v2.9580, punch list #468 step 4)**: on a bid set *Beside me* the robot stops once its fixtures are written and waits for the check below, four hours on the clock (`robot_check_wait()`). The bid's line and its Counts box say so with the wait's end, *The robot goes on without your check at 1:14 PM.*, from [`robotLine.ts`](../src/lib/bids/robotLine.ts) and [`robotSteps.ts`](../src/lib/bids/robotSteps.ts) over three more columns of `robot_progress()`. When she finishes, the robot goes on from her check at its next round and the box reads *Went on from your check at 11:02 AM.* When the wait runs out first it goes on from its own step, Counts draws as unchecked, and the box keeps the check's press. The database decides it (`20261209021500_robot_run_in_steps.sql`) and `twin-mcp` 1.13.0 says it to the robot.
- **The fixtures check on a bid beside her (v2.9497, punch list #468 step 2)**: on a bid set *Beside me* the window above opens by her check and not at the seal. From the moment the robot has written its fixtures the Counts head is followed by **The robot's fixtures** ([`RobotFixturesCheck.tsx`](../src/components/bids/RobotFixturesCheck.tsx) over [`robotFixturesCheck.ts`](../src/lib/bids/robotFixturesCheck.ts) and [`useRobotFixturesCheck`](../src/hooks/useRobotFixturesCheck.ts)): shut, how many it found and about how long the check takes, with *Check the robot's fixtures*; open, a row a fixture with the robot's count, its sheets and three answers, *Right*, *Wrong count* with the right one, *Set aside* with its reason; checked, *Take N into my count* for the right and the fixed (a fixed row lands at her count), *Open the robot's fixtures* for the window, the share the robot had right, and a place to write down a fixture it missed. The check reads no price and no plan text of a row. The doors and who may check are `20261207200100_robot_fixtures_check.sql`; a bid set *Blind* is unchanged.

---

## Takeoff Tab

### Purpose
Map fixture counts to material assemblies, creating purchase orders for the bid. Supports multiple assemblies per fixture and staged material breakdowns. **The sales tax** (v2.5653, punch list #128 PR 1): the materials summary's Tax % box is the bid's own `bids.tax_rate_pct`, saved on blur (null = the company default, `app_settings` `bid_tax_rate_pct_v1`, 8.25, set on Settings → Bid Cover Letter Defaults; kernel `bidTaxRate.ts`), applied to each row's takeoff material on Pricing and, since the same version, counted in the bid's cost total, which used to leave it to the overhead line.

### Three views (parallel run since v2.2768 — `docs/TAKEOFFS_REFRESH_PLAN.md`)
The first Combined bid opened on a device shows the **view chooser** (v2.3082, [`TakeoffViewChooser`](../src/components/bids/TakeoffViewChooser.tsx)): two cards with drawn previews (three until Old retired in v2.3588), keys 1 · 2, no dismiss without a pick; By Stage bids skip it. The pick is remembered and the box does not return (v2.3165, `hasStoredTakeoffView`) — later opens land straight in the remembered view. Then the **One at a time / Sheet** buttons at the right end of the title row, beside **Print**, under a visible **Switch view** label since v2.9757, each with an icon and reached with the arrow keys (labels since v2.2990 — the build-time names were New 1 / New 2, and the stored ids `new1` / `new2` in per-device `bids_takeoff_view_v1` did not change; **Old retired in v2.3588** — default One at a time, a stored `old` lands there). **Old** was the Combined tab as documented below; its body survives only as the By Stage editor. **One at a time** (`new1`, [`TakeoffFocusView`](../src/components/bids/TakeoffFocusView.tsx), v2.2778) walks a Combined takeoff one fixture at a time — rail with done / to-do / $0 dots, the book entry and the last bids that costed the same fixture (`takeoff_fixture_history`, v2.2774) with **Use these lines**, the same line editor, **Remember for the book**, Done → next uncosted. **Sheet** (`new2`, [`TakeoffCostRailView`](../src/components/bids/TakeoffCostRailView.tsx), v2.2781) keeps the sheet with the book's suggestion inline and adds the rail: what Pricing sees, **Needs a price** → RFQ, **Copy fixtures from a previous bid**, the book's coverage. Both share the coverage strip (`summarizeTakeoffCoverage` — the Labor/Workbench materials number), `useTakeoffRoughLines` (one persistence path), and `renderRoughLinesTable` (the classic line editor). By Stage bids show no pills and keep the classic editor. A hop between views keeps the fixture you are on (v2.2998, [`takeoffHop.ts`](../src/lib/bids/takeoffHop.ts)): the last row touched in any view, else the row at the top of the viewport; One at a time opens on it, the sheets scroll to it and flash it.

### Materials by stage — the schedule of values (v2.3671 storage + rules, v2.3672 the sheet)

Wendi's schedule of values, on the takeoff sheet (the only way a bid stages its materials since By Stage retired, v2.4389). Every fixture or tie-in carries a **stage split** — three boxes **1 Rough In · 2 Top Out · 3 Trim Set** under the fixture name ([`StageSplitChips`](../src/components/bids/StageSplitChips.tsx)): one lit = that stage, two lit = `½ · ½` (click the text to type `70 / 30`), Shift-click = only that stage, the keys 1 / 2 / 3 on a focused row. Every part line follows the fixture (its boxes read dashed) until it gets its own (↺ returns it); every part inside an expanded assembly bundle has boxes too, so a bundle's parts can sit in different stages — the bundle's one price then splits by the parts' catalog value (an unpriced part counts as an average part). Scopes and inheritance: part → line → fixture → unassigned; storage `bid_takeoff_stage_splits` (one row per scope, three relative weights, `source` hand / rule / book / assembly; `docs/migrations/20260921163920_bid_takeoff_stage_splits.md`; a new version, a duplicate and an adopt carry the boxes with the rows they sit on, v2.4388). The rail's **Stages** panel ([`TakeoffStagesPanel`](../src/components/bids/TakeoffStagesPanel.tsx)) shows raw material per stage → × the **factor** (company default 1.5 in `app_settings` `bid_sov_material_factor_v1`, Settings → Templates & testing → Bid Cover Letter Defaults; per-bid override `bids.sov_material_factor` typed into the panel's field), the shares, how many costed fixtures are staged and how much money still has no stage, and **Fill from rules** (`planRuleFill`: waste pipe ½ · ½, water / gas / vent → Top Out, drains / cleanouts / floor sinks / interceptors / sample wells → Rough In, valves / arrestors → Top Out, set fixtures → Trim Set, allowances no stage; hand-set boxes are kept; the note says what happened). Kernel [`materialsByStage.ts`](../src/lib/bids/materialsByStage.ts) (tests pinned to Wendi's marked-up SkyLab page), IO [`materialsByStageIo.ts`](../src/lib/bids/materialsByStageIo.ts) — `loadMaterialsByStageForBid` is the one door the paper uses. **The paper (v2.3673)**: the panel's **Print schedule of values** ([`scheduleOfValues.ts`](../src/lib/bidDocuments/scheduleOfValues.ts) — page 1 the three stages with the fixtures named under each, raw → × factor → share, the footer naming unstaged money and whose factor it is; page 2 every fixture with its stage in margin words, `mixed` when its lines went their own way); the Rough Takeoff print carries `stage 2` / `stage 1 + 2 (½ · ½)` beside each count; the Cover Letter's **Materials by stage** pill (`bids.include_materials_by_stage`) adds a *Materials by stage:* section (one line per stage, the factored figure) after the payment schedule in the letter and the Approval PDF, both reading the rows through `loadMaterialsByStageForBid` for the active version; the **Schedule of values** pill (v2.4066, below) spreads the letter's amount by the same shares. **The memory (v2.3675, `20260921171921_takeoff_stage_split_defaults.sql`)**: `takeoff_book_entries.stage_split` (Remember on a fixture writes its split; Fill from rules & book applies it first, `source = 'book'`) and `material_template_items.stage_split` (*remember for ‹assembly›* on a bundle part; every bid that uses the assembly reads it as the part's default — the walk is part → line → assembly → fixture, so a bid's line split overrules the catalog); **Use stage shares** in the payment-schedule editor rewrites the three *before* rows from the stages' shares (`paymentRowsFromStageShares`, retainage kept). Distinct from the Cover Letter's *Schedule of Values (payment schedule)* below. Help: *stage a takeoff for a schedule of values*.

### Fixture prices (a pilot, off until its build flag is set, v2.9756)

**Fixture prices** ([`FixturePrices`](../src/components/bids/FixturePrices.tsx)) confirms the fixture schedule, looks up each specified model at two online stores through [`fixture-price-search`](./EDGE_FUNCTIONS.md#fixture-price-search), and files a chosen price in Parts, with a line on the bid if the estimator asks for one.
It draws only in a build with `VITE_FIXTURE_PRICES` set to `true`, and `deploy.yml` does not set it, so the live site shows nothing yet.
Offers stand in `fixture_price_offers` ([the migration](./migrations/20261216075202_fixture_price_comparison.md)); guide `compare-online-fixture-prices`.

### Takeoff Book System

The Takeoff Book provides standardized mappings from fixture names to material assemblies and stages.

#### Takeoff Book Versions

**Management**:
- Create, edit, and delete named versions
- Each version has independent set of entries
- Select version from dropdown per bid
- **Default version selection**: If bid has no version selected, automatically selects version named "Default"

**Bid-level persistence**:
- Selected version stored in `bids.selected_takeoff_book_version_id`
- Restores selection when reopening Takeoff tab

#### Takeoff Book Entries

**Structure**:
- **Fixture or Tie-in** - Primary name (e.g., "Toilet", "Sink")
- **Additional names (aliases)** - Comma-separated alternative names (e.g., "Water Closet, WC")
- **Assemblies** - One entry can name several assemblies

**Alias Matching**:
- Case-insensitive matching
- Count row matches if its "Fixture or Tie-in" equals entry's primary name OR any alias
- First match wins (entries processed in sequence order)

**Example**:
```
Entry: "Toilet"
Aliases: "Water Closet, WC, Commode"
Items:
  - Assembly: "TOILET ROUGH IN"
  - Assembly: "TOILET TOP OUT"
  - Assembly: "TOILET TRIM"
```

When this entry fills a count row with Fixture="WC" and no lines yet:
- Each assembly's parts become priced part lines under the fixture
- Which stage a fixture, line or part belongs to is set by the 1 · 2 · 3 boxes (*Materials by stage* below), not by the entry's items

#### Entry Management UI

**Entry Form** (for adding/editing):
- Fixture or Tie-in (text input)
- Additional names (textarea, comma-separated)
- **Assembly rows**:
  - Add/Remove buttons for rows
  - Assembly dropdown
  - Each row stored separately in `takeoff_book_entry_items` table (its `stage` column is still written, Rough In for a new row, but no longer shown: only By Stage read it, v2.4396)

**Apply Takeoff Book Button** (one label since By Stage retired, v2.4389):
- Reads **Fill from book · N matches** (kernel `src/lib/bids/takeoffBookFill.ts`; matching via `takeoffBookMatch.ts` on the normalized fixture key, so `wc` matches `WC-12`). Expands each matched entry's assemblies into priced part lines on every fixture that has no lines yet (`useTakeoffRoughLines.fillRowsFromAssemblies`); fixtures with lines are never touched; the summary shows beside the button. Disabled at 0 matches with a hover reason. The bid's selected book loads its entries onto the tab for this.

**Delete entries**: Delete is available only inside the edit modal for each entry (no in-row delete button).

### By Stage: the mappings table and purchase orders from a takeoff (retired)

Until v2.4389 a bid could instead be set to **By Stage**: a table of fixture × assembly × stage picks (`bids_takeoff_template_mappings`), **Create purchase orders for Stages** / **Add to selected PO** (one draft PO per stage, linked on `cost_estimates.purchase_order_id_*`, the bid's only source of a materials figure), a per-stage **Print Breakdown** and a **View purchase order** link. The owner retired it on 2026-10-01: v2.4389 switched it off and v2.4396 deleted the editor and every reader. The table, the PO columns and the rows in them stay; nothing in the app reads them but `bid_estimate_breakdown` and `bid_pricing_history`, which still count a linked stage PO first. Purchase orders are made from **Job Parts Tally** or **PO Builder**.

### Database Tables

**`takeoff_book_versions`**:
```sql
id (uuid, PK)
name (text, unique)
created_at (timestamptz)
```

**`takeoff_book_entries`**:
```sql
id (uuid, PK)
version_id (uuid, FK → takeoff_book_versions ON DELETE CASCADE)
fixture_name (text)
alias_names (text[], nullable) -- Array of alternative names
sequence_order (integer)
created_at (timestamptz)
UNIQUE (version_id, fixture_name)
```

**`takeoff_book_entry_items`**:
```sql
id (uuid, PK)
entry_id (uuid, FK → takeoff_book_entries ON DELETE CASCADE)
template_id (uuid, FK → material_templates ON DELETE CASCADE)
stage (text) -- 'rough_in' | 'top_out' | 'trim_set'; written, no longer shown or read (By Stage retired, v2.4396)
created_at (timestamptz)
```

**RLS**: dev, master_technician, assistant, estimator have full CRUD access

---

## Labor Tab (cost estimate)

> Tab label renamed **Cost Estimate → Labor** in **v2.588** (tab key `labor`, URL `?tab=labor`; the underlying `cost_estimates` tables kept their names).

### Purpose
Calculate total project costs including materials, labor, and driving expenses. Provides detailed breakdown by stage and fixture.

### Autosave and per-cell state (v2.2905, J11-F8)
One 1.5 s debounced effect saves every autosaved field. Each of the 25 numeric inputs now carries an `aria-label` (`laborCellAriaLabel(column, rowName, section)` — e.g. `Rough In hours per unit — Water Closet`, `Trim Set dollars — Excavator (Equipment & Tool Rental)`) and reports its own save state: an edit marks the cell `pending` (amber underline, title "Unsaved — saves a moment after you stop typing"); the effect moves pending → `saving` (blue underline, `aria-busy`) → cleared on completion. Pure transitions in [`laborCellSaveState.ts`](../src/lib/bids/laborCellSaveState.ts). Form inputs that save on submit (labor-book entry, add-missing-fixture) get labels only. The By Stage / Combined pills here and on Takeoffs carry the one-line `MATERIALS_MODEL_CAPTION` (`bidTakeoffHelpers.ts`), which the switch-confirm modal in `Bids.tsx` repeats (J11-F4).

### Material Costs

**Display**:
- **Rough In Materials**: Total cost for Rough In stage
- **Top Out Materials**: Total cost for Top Out stage  
- **Trim Set Materials**: Total cost for Trim Set stage
- **Total Materials**: Sum of all three stages

**Source**: Linked purchase orders created from Takeoff tab

**Format**: Currency with comma formatting (e.g., $12,345.67)

### Labor Costs

#### Labor Book System

The Labor Book provides standardized labor hours for common fixtures across the three plumbing stages.

**Versions Management**:
- Create, edit, and delete named labor book versions
- Each version has independent set of entries
- **Auto-selection**: First labor book version automatically selected when opening the Labor tab
- Preserves previously saved selection for the bid

**Bid-level persistence**:
- Selected version stored in `bids.selected_labor_book_version_id`
- Version dropdown in Labor tab header

**Labor Book Entries**:
- **Delete entries**: Delete is available only inside the edit modal for each entry (no in-row delete button).
- **Fixture type** - Foreign key to `fixture_types` table
- **Additional names (aliases)** - Comma-separated alternatives
- **Hours per stage**:
  - `rough_in_hrs` - Rough In labor hours
  - `top_out_hrs` - Top Out labor hours
  - `trim_set_hrs` - Trim Set labor hours
- **Sequence order** - Display order in management UI

**Entry Creation**:
- Input field with autocomplete from existing fixture types
- Users can type freely or select from suggestions
- **Auto-creation**: If fixture type doesn't exist, it's automatically created
- New fixtures appear in autocomplete for all users immediately

**Alias Matching**:
- Case-insensitive match against fixture name and all aliases
- First match wins (by entry order)

**Database Tables**:

`labor_book_versions` (one per trade since v2.3596 — the robot's; a folded human book is `archived_at`):
```sql
id (uuid, PK)
name (text)
service_type_id (uuid), is_robot (boolean)
archived_at (timestamptz, nullable)
proposed_multiplier (numeric), proposed_by (uuid), proposed_at (timestamptz), proposed_note (text)
created_at (timestamptz)
```

`labor_book_entries`:
```sql
id (uuid, PK)
version_id (uuid, FK → labor_book_versions ON DELETE CASCADE)
fixture_type_id (uuid, FK → fixture_types ON DELETE CASCADE)
alias_names (text[], nullable)
rough_in_hrs (numeric(10,2))
top_out_hrs (numeric(10,2))
trim_set_hrs (numeric(10,2))
origin (text: robot | human)
robot_rough_in_hrs, robot_top_out_hrs, robot_trim_set_hrs (numeric, nullable — the robot's own numbers under a human override)
set_by (uuid → users), set_at (timestamptz), set_note (text)
sequence_order (integer)
created_at (timestamptz)
UNIQUE (version_id, fixture_type_id)
```

#### Labor Hours Table

**Structure**: Matrix of fixtures (rows) × stages (columns)

**Columns**:
- **Fixture** - From Counts tab
- **Rough In** - Labor hours (editable; step 0.25 for up/down arrows)
- **Top Out** - Labor hours (editable; step 0.25 for up/down arrows)
- **Trim Set** - Labor hours (editable; step 0.25 for up/down arrows)

**Total Row**: Shows sum of hours per stage

**Labor Rate**: Single editable field ($/hour), applies to all hours

**Sync with Counts** (on every Labor load, against the active version's count rows; kernel [`laborSyncPlan.ts`](../src/lib/bids/laborSyncPlan.ts)):
- A counted fixture with no labor row of its own takes, in order: its set-aside row of the same name; a live row whose name differs only in case, spacing or a `[Group] ` prefix (renamed in place, hours kept); a set-aside row matched the same loose way. A loose match never guesses: two fixtures, rows or set-aside rows on one key are left alone.
- Otherwise a **new labor row** gets hours from:
  1. Selected labor book (if fixture matches)
  2. `fixture_labor_defaults` table (system defaults)
  3. Zero (if no match found)
- A labor row no counted fixture claims (a version switch, a renamed or removed fixture) is **set aside** in `cost_estimate_labor_rows_unmatched`, out of every total, and listed under the grid as **Hours not on the counts** with **Use for <fixture>** and **Remove** (v2.4864, bid history PR 0b). Before v2.4864 the sync deleted it and typed hours were lost.
- Each write carries its `x-bid-action` tag (`labor-sync`, `labor-rename`, `labor-park`, `labor-take-back`; Use for is `labor-use-parked`), so the bid's history reads what the sync did.
- One sync runs at a time per estimate (`laborSyncQueue.ts`), and setting aside or taking back claims the row by deleting it first, so a version switch that starts several loads moves each row once; the set-aside table is `UNIQUE (cost_estimate_id, fixture)` like the live one (v2.4903).

#### Apply Labor Book Hours

**Button**: "Apply matching Labor Hours"

**Location**: Top-right header, next to Print button

**Behavior**:
- One-click operation (no confirmation)
- Updates fixtures that match labor book entries
- **Smart matching**:
  - Only updates fixtures found in selected labor book
  - Non-matching fixtures remain unchanged (preserves manual edits)
- Shows success message inline next to button for 3 seconds

**Auto-selection**:
- First labor book version selected when opening the Labor tab
- Button immediately clickable without manual selection
- Preserves previously saved labor book selection for bid

**Fallback Logic for New Fixtures**:
When syncing cost estimate labor rows from count rows:
1. Uses hours from selected labor book if fixture matches
2. Falls back to `fixture_labor_defaults` table (e.g., Toilet: 1/1/1 hrs)
3. Defaults to 0 only if fixture not found in either source

**Add Missing Fixture**:
- When a count row has a fixture not in the labor book (e.g., free-text "Lights"), an "Add" button appears
- Clicking opens a modal to add the fixture to the labor book with hours
- **Auto-creation**: The fixture type is created in `fixture_types` if it doesn't exist (no need to go to Settings first)
- After adding, labor hours are applied and the cost estimate updates

**Benefits**:
- Faster workflow - one-click application
- Consistent UX - matches Takeoff "Apply matching Fixture Assemblies" pattern
- Safer - preserves non-matching fixture hours
- More discoverable - prominent header placement

### Driving Cost Calculation

**Purpose**: Automatically calculate travel/driving costs based on job parameters

**Formula**:
```
Driving Cost = (Total Man Hours / Hours Per Trip) × Rate Per Mile × Distance to Office
```

**Example**:
```
40 hours / 2 hrs/trip × $0.70/mi × 50 miles = $700.00
```

**Parameters** (editable per estimate):
- **Rate per mile**: Default $0.70, persists in `cost_estimates.driving_cost_rate`
- **Hours per trip**: Default 2.0 hours, persists in `cost_estimates.hours_per_trip`

**Distance Source**:
- Reads from `bids.distance_from_office` (free-text miles)
- "Edit Bid" button for quick distance updates
- Shows "Distance to office: Not set" if no distance configured

**UI Display**:
- **Yellow-highlighted section** "Driving Cost Parameters" after labor table
- Shows:
  - Current distance to office
  - Editable rate per mile input
  - Editable hours per trip input
  - Calculation breakdown: "X trips × $Y/mi × Z mi = $Total"

**Integration**:
- Driving cost appears as separate line in Summary
- Included in "Labor total" (Labor + Driving + Estimator)
- Incorporated into Grand total
- Shows $0.00 if distance not set (always visible)

**PDF Export / Print Preview**:
- Included in the cost estimate PDF and print preview
- Shows breakdown: "Driving cost: 20.0 trips × $0.70/mi × 50mi = $700.00"
- Appears in Labor section (Manhours, Driving, Labor total) and Summary with Labor and Materials totals

**Database**:
```sql
cost_estimates.driving_cost_rate (numeric(10,2), default 0.70)
cost_estimates.hours_per_trip (numeric(10,2), default 2.0)
```

Migration: `add_cost_estimate_driving_cost_fields.sql`

### Estimator Cost Parameters

**Purpose**: Add a per-count-type cost (e.g., $10 per fixture type) to cover estimator overhead.

**Location**: Yellow-highlighted section "Estimator Cost Parameters" below Driving Cost Parameters.

**Options**:
- **Per count row** (default): `Estimator cost = Count Types × $ per count` (default $10 per count type)
- **Use flat amount**: Enter a fixed dollar total instead of per-count calculation

**UI**:
- Checkbox "Use flat amount" | Per count row ($) input or Flat amount ($) input
- Display: "Estimator cost: X Count Types × $Y = $Z" or "Estimator cost: $Z" when flat

**Integration**:
- Added to "Labor total" (Labor + Driving + Estimator)
- Included in Grand total, Pricing cost breakdown, prints, and PDFs

**Database**:
```sql
cost_estimates.estimator_cost_per_count (numeric(10,2), default 10)
cost_estimates.estimator_cost_flat_amount (numeric(10,2), nullable)
```

Migration: `20260212180000_add_estimator_cost_to_cost_estimates.sql`

### Summary Section

**Display**:
- **Total materials**: Sum from all stages
- **Labor**: Hours × Rate (excluding driving)
- **Driving**: Calculated driving cost
- **Estimator**: Per-count-type or flat amount
- **Labor total**: Labor + Driving + Estimator
- **Grand total**: Materials + Labor total
- **With and without the alternate** (v2.4191): when `bids.alternate_group_tags` names a group that holds a count row, a card above the bottom line splits field hours, labor at the rate and driving into the base, each alternate and the whole (`laborHoursByAlternate` in `src/lib/bids/alternateScope.ts` — one labor row per fixture name, its hours in the ratio of the scoped counts); Takeoffs' Sheet-view rail splits *Materials on this bid* the same way (`sumByAlternate` over `coverage.perFixture`) and every alternate row wears the ALT mark.

**Format**: All amounts with comma formatting for values over $999

### Save and Print

**Save**: 
- Persists cost estimate to database
- Button centered at bottom of tab

**Print**: 
Opens print-friendly PDF view with comprehensive cost breakdown:

**Materials Section**:
- Three PO stages (Rough In, Top Out, Trim Set)
- Each stage displays:
  - PO creation status
  - Subtotal cost
  - **PO Summary Table** (when PO exists):
    - Part names with quantities
    - Unit prices (formatted with commas for 1,000+)
    - Line totals
    - PO subtotal

**Labor Section**:
- Fixture breakdown by stage
- Labor hours and rates
- Labor subtotals per stage

**Driving Cost and Estimator Cost Sections**:
- Distance and driving rate calculations
- Total driving cost

**Summary**:
- Total materials cost
- Total labor cost
- Total driving cost
- **"Our total cost is:"** grand total

**Formatting**:
- Section headings centered ("Materials", "Labor")
- Currency formatted with commas (e.g., $12,345.67)
- Print-optimized layout

---

## Pricing Tab

**Estimate history and pricing strategy.** The pricing card keeps supplier request status and tools together. Share with team and Print & export have separate buttons. A private decision snapshots the saved scenario grid, the target, a category and an optional reason in `bid_price_decisions`. Corrections append. History reads the original send log, recorded best effort and linked runs through `list_shadow_runs`. Scored money needs a sent date or a recorded best effort. Revisit invokes the existing session revision lock. Saving alone never applies the solver, records a best effort or changes the letter. Estimating Insights uses the last decision through the sent calendar day only if its target equals the board amount to the cent. This is an amount match, not proof of which draft was sent.

### Purpose
Compare estimated costs to price book revenue and analyze profit margins. Helps ensure bids are profitable.

### The Workbench (v2.1906; sole view since v2.2707)
The selected-bid card opens straight onto the **Workbench** (the Old / New pills, the `bids_pricing_view_v2` preference, the classic grid, its View: Cost Model / Price Model toggle, and Margin mode retired in v2.2707 — the grid sections below describe history; the Workbench's price-book drawer (v2.2444), assign search, and fill-from-book are the book workflow now). The Workbench: sticky Revenue/Cost/Profit/Margin totals (the version chip first in the strip since v2.6003, *📐 name · alternate* / *name · base*; Revenue and Profit with their cents since v2.5678, `AmountSmallCents` / `SignedAmountSmallCents`, the alternates line too, the estimator's checksum against the GC's letter; v2.4194: a second line — *Base · + <alternate> · With the alternate · Alternate margin* — when `bids.alternate_group_tags` names a group that holds a row, `sumByAlternate` over the effective rows' revenue and cost; the ALT mark on those rows; `mapCountRowsByFixture(…, scopeOf)` pairs a shared fixture name within its alternate scope for the cross-version copies), a target-first solver (blended-margin slider or target total; 📌/fixed rows held; uncosted rows skipped; preview → Apply via the standard override write), a pricing-coverage meter, and a profit-concentration bar. `derivePricingWorkbench()` is the one compute. **The rate it costs labor at** (v2.5652, punch list #128 PR 0): the bid's own `cost_estimates.labor_rate` when typed, else the company crew rate the Labor tab's card shows (`effectiveLaborRate` in `crewRate.ts`, read in `Bids.tsx` and fed to `useBidPricingRows` and the tab), so a bid whose hours came from the book has a labor cost before anyone opens Labor; the strip's revenue hover says *labor at the crew rate* while the stand-in is in use. **The priced margin (v2.5043, migration `20261010010000`):** the strip's margin is kept on the bid, `bids.priced_margin_pct` with its revenue, cost, uncosted revenue, rate-set flag, version, who and when, written only by `stamp_bid_priced_margin` (SECURITY INVOKER; refuses a sent bid). [`usePricedMarginStamp`](../src/hooks/usePricedMarginStamp.ts) stamps after the tab's own price writes land (armed in `freezeSharedPricingAfterWrite`, `attachAndActivateNewBidPricing`, `handlePricingVersionChange` and `makeScenarioCustomerFacing`; never on open), only for the ★ price of the bid's own GC ([`pricedMargin.ts`](../src/lib/bids/pricedMargin.ts) `pricedMarginStampOnScreen`), and `PricedMarginLine` reads it under the strip (*Went out at N%* once sent). The stamp takes a seventh argument since v2.7301, the difficulty lines' cost (`p_difficulty_usd` → `bids.priced_difficulty_usd`, the line's *$N of it difficulty*), and since v2.7370 it counts the bid's labor rows that are not a sub's and those with hours, as `bid_estimate_breakdown` does, into `bids.priced_labor_rows_total` and `priced_labor_rows_with_hours`, its arguments unchanged. Under the line the Workbench draws *Can’t be scored* with **Open Labor** when the Scores tab could not judge the bid (`BidScoreHoldLine.tsx`, v2.7347), then the difficulty strip (`BidDifficultyStrip.tsx`, v2.7301) and the site's pick (`BidSitePick.tsx`, v2.7360) ([GLOSSARY.md](./GLOSSARY.md) → *Scores*, *GC difficulty rating*).

#### What the price is made of (v2.5660, punch list #128; it replaces *What the bid is made of*, v2.3239)
Each fixture row has a chevron that opens its **split** as child rows in the table's own columns: **Material** (the row's takeoff material × 1 + the markup — the row's own `bids_count_rows.split_markup_pct` when set, else the bid's `bids.sov_material_factor`, else the company factor — or a per-unit price typed over the dashed cell, `split_material_cents`), **Sales tax** (the bid's rate on that material; the words toggle `split_taxable`) and **Labor** (what is left of the price, never typed; since v2.8759 its line shows what is left to the cent, the row's figure as the screen rounds it less the other lines as shown, `laborLeftToTheCent`, so the three lines always add to the row), each with cost/unit, sale price/unit, revenue, profit and margin; an Equipment row (`kind`, the chip under the name, `RowKindChip`) is one line, all equipment. **Expand all** / **Collapse all** sit under the Fixture header. Under the table, three cards fold to one line each (`BreakdownCardShell`): **Traditional breakdown** (`PriceBreakdownCard` over `buildPriceBreakdown` — Material · Sales tax · Equipment · Labor · the small costs in Cost · Price · Profit · Margin, the weighted markup beside the bid's markup chip, *Labor and margin* with an Open Labor door while the Labor tab has no hours), **Kind breakdown** (`KindBreakdownCard` over `buildPricingComposition`, the old composition bar's arithmetic with Equipment and Allowance buckets; `PricingCompositionBar` deleted) and **Tag breakdown** (`TagBreakdownCard` over `buildTagComposition`, the estimator's own words from the round **+** under a row's name, never printed). Beside **Margin ›**, **+% Markup ›** and **Tax ›** set a markup or tax-free over a scope (every row, presets, a tag, a kind) with one Undo (`MarkupToolPopover`, `TaxToolPopover`, `useRowScope`); the Tax tool's rate cell is the bid's `tax_rate_pct`. Kind and split writes wait behind the sent-bid lock; tags are free. Kernels `rowPriceSplit.ts`, `priceBreakdown.ts`, `rowKinds.ts`; reads and writes `rowMarksIo.ts`. Guide: *see what a bid's price is made of*.

### Header Layout

When a bid is selected, the header shows the **Bid name** with the **[`BidVersionPicker`](../src/components/bids/BidVersionPicker.tsx)** — the selector for which pricing is active, beside the version cards on the Workbench's row, which switch it too (`onOpenAlternate` → `onSwitchBidVersion`: the alternate's card on the base's row since v2.2404, the base's card on an own-takeoff alternate's row since v2.6000) (the old centered "Price book" version dropdown was removed when the Version picker became the single selection surface; commit `08f471d` "Version picker is the sole selector") — and **Print / Review / Close** buttons. Its **+ version** window's sub-line under Start from follows the Copy-prices checkbox since v2.5690 (unticked: *the new version starts unpriced; the Pricing tab will offer your books*), and the unsplit bid's **Split into two versions** window's since v2.5692, whose migration `20261020110000_split_honors_clone_pricing` re-asserts `split_bid_into_versions` from the repo so an unticked box really leaves the new bid unpriced.

### Price Book templates → bid-scoped Pricings

The Price Book provides standardized pricing for fixtures across plumbing stages, but pricing is no longer applied to a bid by pointing at a shared version. Instead:

- A `price_book_versions` row with **`bid_id IS NULL`** is a shared master **template** (per service type).
- A row with **`bid_id` set** is a bid-owned **Pricing** — an independent frozen copy of a template's entries (cloned via the `clone_price_book_version_to_bid` RPC) that can be value-engineered without touching the master. Migration **`20260610120000_bid_scoped_pricings.sql`**. The copy is taken on the first pricing write (v2.3481, `freezeSharedPricingAfterWrite`), a sent bid says *Sent … · today …* under the revenue strip (v2.3484, `sentVsToday.ts`), and **a sent bid is locked** (v2.3591, `pricingLock.ts`; since v2.6510 the ★ card and the letter's headline read `bids.bid_value` while the lock holds, `lockedQuote.ts`, the live figure back under Revise…, a custom amount or an options letter): every pricing write refuses until *Revise* on the Pricing header unlocks the bid for the browser session (`sessionStorage` `bids_pricing_revise_v1`; nothing on the bid); since v2.9864 the lock asks about the open version on Pricing, Takeoffs and the Cover Letter (`pricingLockFor`): a version with a `bid_version_sends` row of its own is locked on its own day, a version with none is open when every send of the bid is on a version or when it is a copy made on a later day than a send no version is on record for, any other version and a bid with no versions keep the bid-wide lock, and *Revise* unlocks the open version alone.
- A bid can hold **multiple Pricings** (e.g. "Plans" vs "Value Engineered") over the same counts; `include_in_submission` + `sort_order` control the bundled cover-letter submission (the flag is toggled on the Pricing card's bar and on the Cover Letter's Step 1 offer rows — since v2.5680 on a version-less bid too, with an amber *probably a copy* note when two offers land at the same amount, `sameAmountTwinNames` — and taken off by the preview's **Take off this letter**, v2.5684). Since Bid Versions landed, each Pricing is a facet of a **Bid Version** — see [Bid Versions & Pricings](#bid-versions--pricings).
- **Per-user template default**: each user's last-chosen template per service type is remembered cross-device in **`bid_pricing_user_prefs`** (migration `20260618120000`) and used as the fallback for bids with no Pricing set up yet. Engine state: `templatePriceBookVersions` / `templatesMode` / `defaultPriceBookTemplateId` / `rememberLastPriceBookTemplate` in [`useBidPricingEngine`](../src/hooks/useBidPricingEngine.ts).

Component: [`src/components/bids/BidsPricingTab.tsx`](../src/components/bids/BidsPricingTab.tsx).

**Price Book section**: Collapsible section (▶/▼) containing template version management and entries. **Closed by default** to reduce clutter; click to expand.

#### Price Book Versions

**Management**:
- Create, edit, and delete named price book templates
- Each version has independent pricing structure

**Bid-level persistence**:
- Legacy pointer `bids.selected_price_book_version_id` still exists, but the active Pricing is resolved through the bid's **active Version** (`bids.selected_bid_version_id` → that version's Pricing) via the engine's `deriveActivePricingId`/`selectedPricingVersionId`; a version with no price of its own opens on the **start panel** since v2.5687 (`PricingStartPanel` over `pricingStartChoices.ts`: **Price from the book** the original priced from, another book from the drawer, or a sibling's ★ copied), and since v2.5689 the strip says when the bid-wide labor rows have not seen this version's counts (`laborCountsOutOfStep` over `planLaborSync`, one amber line with **Open Labor**)

#### Price Book Entries

**Structure**:
- **Fixture type** - Foreign key to `fixture_types` table
- **Prices per stage**:
  - `rough_in_price` - Rough In stage price
  - `top_out_price` - Top Out stage price
  - `trim_set_price` - Trim Set stage price
  - `total_price` - Total price across all stages
- **Sequence order** - Display order

**Entry Creation**:
- Input field with autocomplete from existing fixture types
- Users can type freely or select from suggestions
- **Auto-creation**: If fixture type doesn't exist, it's automatically created
- New fixtures appear in autocomplete for all users immediately

**Delete entries**: Delete is available only inside the edit modal for each entry (no in-row delete button).

**Database Tables**:

`price_book_versions`:
```sql
id (uuid, PK)
name (text)
service_type_id (uuid, FK → service_types, required)
bid_id (uuid, FK → bids ON DELETE CASCADE, nullable) -- NULL = shared template; set = bid-owned Pricing
source_version_id (uuid, FK → price_book_versions, nullable) -- clone provenance
include_in_submission (boolean, default true) -- bid Pricings only
sort_order (int, default 0)                  -- bid Pricings only
created_at (timestamptz)
```

`price_book_entries`:
```sql
id (uuid, PK)
version_id (uuid, FK → price_book_versions ON DELETE CASCADE)
fixture_type_id (uuid, FK → fixture_types ON DELETE CASCADE)
rough_in_price (numeric(14,2))
top_out_price (numeric(14,2))
trim_set_price (numeric(14,2))
total_price (numeric(14,2))
sequence_order (integer)
created_at (timestamptz)
```

### Searchable Features

#### Price Book Entries Search

**Location**: Below price book version dropdown, above entries table

**Features**:
- **Real-time filtering** as you type
- Case-insensitive matching on fixture/tie-in name
- Table updates instantly
- When no matches found:
  - Shows: "No entries match '{search term}'"
  - **"Add to Price Book" button** appears
  - Clicking opens entry form with fixture name pre-filled

**Benefits**:
- Quickly find entries in large price books
- Create missing entries without leaving search flow

#### partial-fill Button

**Location**: Price Book Entry column header in the pricing comparison table

**Behavior**: Click to pre-fill each row's search input with the first 3 letters of its Fixture or Tie-in. Speeds up assigning price book entries when many rows share similar fixture names.

#### Searchable Assignment Dropdowns

**Location**: Pricing comparison table, per-fixture assignment column

**Behavior**:
- Click input to open dropdown with all price book entries
- Type to filter entries in real-time
- Matching entries appear in dropdown below input
- Click entry to assign
- Clear button (×) to remove assignment
- Dropdown closes when clicking outside

**No Matches Flow**:
- Type fixture name not in price book
- Shows: "No matches for '{search term}'"
- **"Add '{search term}' to Price Book" button** in dropdown
- Click to open entry form with name pre-filled
- After saving, can immediately assign new entry

**Technical Details**:
- Per-row search state tracking
- Click-outside handler closes dropdowns
- Hover effects on dropdown items
- Disabled during save operations
- Table container uses `overflow: visible` so dropdown is not cut off

### Bid Pricing Assignments

#### Assignment Table

**Columns**:
- **Fixture** - From count rows (read-only)
- **Count** - Quantity (read-only)
- **Price Book Entry** - Searchable dropdown for assignment with "Fixed" checkbox
- **Our Cost** - Calculated from cost estimate
- **Revenue** - From assigned price book entry (respects fixed price flag)
- **Margin %** - `(Revenue - Cost) / Revenue × 100`
- **% of bid revenue** - Share of priced revenue; click the percentage to **omit this fixture line** from Cover Letter combined output and Submission **Margins** (**Approval**) pricing tables. **Totals still include** the row. **Eye** icon appears **only while hidden** (**`bid_count_row_submission_hides`**, keyed by selected price-book version — **RECENT_FEATURES** **v2.499**).
- **Unit cost** / override - Editable **`unit_price_override`** (stored on `bid_pricing_assignments` when an entry is assigned, else `bid_count_row_custom_prices`). A typed 0 saves as $0.00 and counts as priced (v2.6001); only a row nothing prices shows the dash and counts as unpriced (v2.2396). The **Generate unit selling price** window (v2.499 / v2.500) lost its opener with the Old views (v2.2707) and left in v2.3909.
- **Flag** - Color-coded indicator

**Fixed Price Feature**:
- Checkbox appears when entry is assigned
- **Unchecked (default)**: `Revenue = Price × Count`
- **Checked**: `Revenue = Price` (ignores count)
- Useful for flat-rate items (permits, delivery fees, one-time charges)
- Stored in `bid_pricing_assignments.is_fixed_price`

**Totals Row**:
- Sum of all costs
- Sum of all revenue (respects fixed price flags)
- Overall margin %
- Overall flag

#### Cost Allocation Logic

**Labor Cost per Fixture**:
- Taken directly from cost estimate labor rows
- Sum of (Hours × Rate) across all three stages

**Material Cost per Fixture**:
- Total materials cost allocated proportionally by labor hours
- Formula: `(Fixture Hours / Total Hours) × Total Materials Cost`
- Ensures all material costs are distributed

**Total Cost per Fixture**: Labor Cost + Allocated Material Cost

**Driving Cost in Pricing**:
- Total cost includes driving cost (same formula as the Labor tab: trips × rate/mi × distance)
- **Cost breakdown box**: Right-aligned yellow box showing Materials, Manhours, Driving, and Total cost
- **Percentage of total**: Each line shows its share (e.g., "Manhours: $330.00 | 91.3%")
- Uses bid's `distance_from_office` and cost estimate's `driving_cost_rate`, `hours_per_trip`
- Margin % calculated using total cost (materials + labor + driving + estimator)
- Print and Review (all price books) include driving and estimator in totals

#### Margin Calculation

```
Margin % = ((Revenue - Cost) / Revenue) × 100
```

**Color-Coded Flags**:
- 🔴 **Red**: < 20% margin (low profitability)
- 🟡 **Yellow**: 20% ≤ margin < 40% (acceptable)
- 🟢 **Green**: ≥ 40% margin (good profitability)

**Overall Margin**: Calculated from totals row

#### Bid Pricing Assignments Table

**Purpose**: Persist fixture-to-entry assignments

**Schema**:
```sql
bid_pricing_assignments:
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  count_row_id (uuid, FK → bids_count_rows ON DELETE CASCADE)
  price_book_entry_id (uuid, FK → price_book_entries ON DELETE CASCADE)
  price_book_version_id (uuid, FK → price_book_versions ON DELETE CASCADE)
  is_fixed_price (boolean, default: false) -- When true, revenue = price (ignores count)
  unit_price_override (numeric, nullable)
  UNIQUE (bid_id, count_row_id)

bid_count_row_submission_hides:
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  count_row_id (uuid, FK → bids_count_rows ON DELETE CASCADE)
  price_book_version_id (uuid, FK → price_book_versions ON DELETE CASCADE)
  created_at (timestamptz)
  PRIMARY KEY (bid_id, count_row_id, price_book_version_id)
  -- Row exists => omit fixture from Cover Letter + Approval fixture lists for this version only; totals unchanged (v2.499)
```

**RLS**: Access controlled via bid access policies (assignments); **`bid_count_row_submission_hides`** uses **`can_access_bid_for_pricing`** (see migrations **`20270521120000`**, **`20270521120100`**).

**Historical note**: **`omit_from_submission_documents`** on assignments was superseded by **`bid_count_row_submission_hides`** and dropped from **`bid_pricing_assignments`**.

### Print Price Book

**Button**: "Print Price Book" or "Print All Price Books"

**Features**:
- Print single selected price book or all price books
- Shows comparison table with cost breakdown
- **Unit cost overrides**: Printed output uses user-entered unit costs (from the editable Unit Cost column) when present, not just the price book value. Same resolution as on-screen: `unit_price_override` or `bid_count_row_custom_prices` takes precedence over the price book entry.
- **Submission hides**: Fixture lists in **Cover Letter** and **Margins** (**Approval**) respect **`bid_count_row_submission_hides`** for the active price-book version; omitted lines do not reduce printed revenue totals (**v2.499**).

**Table Columns**:
- **Fixture**: From count rows
- **Count**: Quantity
- **Price Book Entry**: Assigned entry name
- **Our Labor**: Labor cost component (separated)
- **Our Materials**: Material cost component (separated)
- **Revenue**: Total revenue (respects fixed price flag)
- **Margin %**: Profit margin percentage
- **Flag**: Color-coded profitability indicator

**Cost Split**:
Previously showed combined "Our Cost" column. Now splits into:
- **Our Labor**: Direct labor costs from the cost estimate (Labor tab)
- **Our Materials**: Allocated material costs

**Benefits**:
- Better visibility into cost composition
- Separate tracking of labor vs materials
- Improved cost analysis

**Totals Row**:
- Separate totals for labor and materials
- Combined revenue total
- Overall margin calculation

### Go to Labor Prompt

**When Displayed**:
- Selected bid has count rows
- Selected bid has no cost estimate

**Content**:
- Inline message: "Add fixtures in Counts and set up Labor first to see margin comparison."
- **"Go to Labor" button** ([`BidsPricingTab.tsx`](../src/components/bids/BidsPricingTab.tsx))
- Switches to the Labor tab with bid preselected

---

## Bid Versions & Pricings

A bid can hold multiple named **Versions** (variants) — e.g. "Plans" vs "Value Engineered" — each owning its **own materials takeoff** and an **optional Pricing** (sell prices). Labor, cost estimates, and POs stay shared bid-wide. The cover-letter submission bundles one letter per included version-with-pricing. Landed 2026-06-11 (commit `679de26`), generalizing the earlier bid-scoped Pricings.

### Schema & RPCs

- **`bid_versions`** `(id, bid_id FK cascade, name, sort_order, include_in_submission, source_bid_version_id, created_at)` — migration **`20260610170000_bid_versions_schema.sql`**. The two per-bid takeoff tables (`bids_takeoff_rough_part_lines`, `bids_takeoff_template_mappings`) and `price_book_versions` gained a nullable **`bid_version_id`** (NULL everywhere = an unsplit legacy bid); `bids.selected_bid_version_id` points at the active Version. RLS gates on `can_access_bid_for_pricing(bid_id)`.
- **RPCs** — `materialize_bid_version` + `create_bid_version` (**`20260610180000_bid_version_rpcs.sql`**), `clone_price_book_version_to_bid` + `split_bid_into_versions` (atomic first-split; **`20260610190000_bid_version_split_and_guards.sql`**).
- **Bid-scoped Pricings** — `price_book_versions.bid_id` / `source_version_id` / `include_in_submission` / `sort_order` (**`20260610120000_bid_scoped_pricings.sql`**); see the [Pricing tab](#price-book-templates--bid-scoped-pricings).
- **Per-user template default** — **`bid_pricing_user_prefs`** `(user_id, service_type_id, last_price_book_version_id, updated_at)` remembers each user's last-picked template per service type (**`20260618120000_bid_pricing_user_prefs.sql`**).

### Client

- **[`BidVersionPicker.tsx`](../src/components/bids/BidVersionPicker.tsx)** renders on the **Counts, Takeoffs, Pricing, and Cover Letter** tabs (one `renderBidVersionPicker` in [`Bids.tsx`](../src/pages/Bids.tsx), called four times): switch the active Version, rename, delete, and the first-split two-name flow.
- Engine state in [`useBidPricingEngine`](../src/hooks/useBidPricingEngine.ts), destructured by the parent: `bidVersions`, `selectedBidVersionId`, `switchActiveVersion`, `selectedPricingVersionId`, `loadBidVersions`, `loadBidPricings` (see the engine destructure in `Bids.tsx`).

### Bids by GC (v2.2154–v2.2163)

Owner's rule: **versions draft the bid for different GCs; price options send more than one price to the same GC.** Kernel [`gcPackets.ts`](../src/lib/bids/gcPackets.ts) (`groupVersionsByGc`, `rollUpOutcome`) groups `bid_versions` by `customer_id` into **GC packets** (bid GC first; `sentOn` = latest `bid_version_sends` row, pre-v2.2124 bids fall back to `bid_date_sent` for versions that existed then; `sharedLetter` packets for `bid_gc_recipients` GCs with no version). Surfaces: the **Send to** strip ([`BidVersionPicker.tsx`](../src/components/bids/BidVersionPicker.tsx): one group per GC, "+ version" per group, **＋ Add GC** GC-first create via `create_bid_version` + `clone_count_rows_to_bid_version` + `bid_gc_recipients` upsert, "track separately" on shared-letter groups, events `bid-version-picker-open-new` / `-open-add-gc` / `-reload`; since v2.9861 a GC and each version hold the name and its facts in one wrapping line that [`BidVersionPicker.css`](../src/components/bids/BidVersionPicker.css) lays out, each cell growing from the old stack toward one line as the row has room, with the stack kept at a phone's width); **Pricing** New structure bar "This GC — X" / "Price options — what X receives" with ★ base (an own-takeoff alternate rides the base's row as a card, and since v2.6000 the base rides the alternate's row under *📐 You are on …*; both say **Open ›** and switch the version) · **Offer as alternate** (`price_book_versions.include_in_submission` on a non-★ option) · "＋ Another price or GC…" door; **Cover Letter** New GC tabs with "In X's letter", offered-option alternate sub-rows, "Mark sent to X" ([`coverLetterVersionBundle.ts`](../src/lib/bids/coverLetterVersionBundle.ts) `planLetterSections`); **Bid Board** per-GC lines ([`BidBoardGcRows.tsx`](../src/components/bids/BidBoardGcRows.tsx) table + card variants, [`useBidGcPackets`](../src/hooks/useBidGcPackets.ts)) and **Followup → Full bid details** "Sent to — by GC" ([`BidPackageSendsDetails.tsx`](../src/components/bids/BidPackageSendsDetails.tsx)) with the per-GC outcome select → [`gcPacketOutcome.ts`](../src/lib/bids/gcPacketOutcome.ts) (`bid_versions.outcome/outcome_at/outcome_note`, migration `20260823145006`; conservative `bids.outcome` roll-up — an unanswered shared-letter packet is not counted and never holds it, v2.6390). **The Won cascade (v2.2894, journey-map Tier-2 #21)**: marking one GC Won also marks every sent, unanswered sibling Lost and rolls `bids.outcome` to won (even over a hand-set Lost) — [`wonCascade.ts`](../src/lib/bids/wonCascade.ts) plans it (`wonCascadePlan`) and every writer (Edit Bid panel, board pill, Followup details, Waiting to hear, Call queue, the bid→job picker) shows `wonCascadeConfirmMessage` BEFORE writing; `setGcPacketOutcome` snapshots the touched `bid_versions` rows first, and "↩ waiting" on the winner (`previousOutcome: 'won'`) restores the siblings and `bids.outcome` (`wonCascadeUndo`; `inferWonCascadeSnapshot` when no session snapshot — reload or a bid-room signature). The packet path writes a Win/Loss note to `bids_submission_entries` ("Marked Won via packet — GC · siblings marked Lost: …" / "Won undone via packet — …") and one `ui_nav_clicks` row `bid_outcome_set` `#<path>:won|lost|waiting|undone`. Help: *bid one project to multiple GCs*, *price a bid with the Workbench*, *try the new cover letter layout*, *read the bid board*. **Unnamed GC (v2.2905, J13-F4 / J15-F9 / J35-F4)**: a packet with no linked GC is called **General contractor** everywhere — [`gcDisplayName.ts`](../src/lib/bids/gcDisplayName.ts) feeds the letterhead / Bid Room panel (via the Cover Letter's `customerName`), `groupVersionsByGc`'s packet name, and the public room page's "For:" line (dash-only names count as unnamed so rooms published with the old `—` heal on read). **Call queue order (v2.2905, J14-F4)**: `compareCallQueueBuilders` — work first, oldest contact on an *open* (pending) bid first (a lost bid's note no longer ranks its builder), never-contacted builders tie-break by `chase.oldestQuietDays` descending, name last.

### One sent count, one sent date (v2.2937 — journey map Tier-2 #20, decision 8)

- **Unit = the bid; scope = the trade pill, labelled.** [`bidSentCounts.ts`](../src/lib/bids/bidSentCounts.ts) is the only counter: Bid Board pills, the Call queue / Why we lost / Waiting to hear headers, By status section headers, the "N need a reason" chip and the Dashboard lost-bids card (`useLostBidNudge`, scope `all`, now the one hook for the Dashboard quick row and Quickfill). Per-GC rows (`gcOutcomeRowsForBid`) remain the lenses' unit of *work* and print as the second figure — `bidsAndPacketsLabel` → "101 bids · 107 GC packets"; `buildCallQueue` totals carry `chaseCount` (bids) beside `chasePacketRows`. Adopted bids leave every count. A lost bid **needs a reason** when `lossReasonState` ([`bidLossCategories.ts`](../src/lib/bidLossCategories.ts), v2.6409) finds none on the bid or on every GC card marked lost — the per-GC roll-up writes `bids.outcome` alone, so a GC-by-GC loss keeps its reasons on `bid_versions`; the counts take `packetsByBid`, and `useLostBidNudge` reads the lost `bid_versions` for them.
- **Sent date.** [`bidSentDate.ts`](../src/lib/bids/bidSentDate.ts): the earliest successful send via any lane. Versioned bids: `sentDateAfterLedgerWrite(rows)` (= the server trigger; null when the last row is un-sent) in `BidGcSentPanel.syncRollupAfterWrite` and the Cover Letter mirror. Version-less bids: `markSentTodaySimple(bidId, amount, lane, current)` — the bid room's first link send (`room`) only fills an empty date; the Cover Letter button (`hand`) on a dated bid reads **Move sent date to today** and confirms (`restampConfirmMessage`). Telemetry: `recordBidSentLane` → `ui_nav_clicks` `bid_sent` / `#lane=…` at every writer.
- **Package & Send is "Share with a teammate"** (`PricingShareMenu`, `PackageAndSendBidPricingModal` caption) and is not a send; viewing a non-★ price, its **Send which price?** chooser offers the ★, the viewed one, or **Both** (v2.3685 — one package, ★ first, a heading and total per price, in all three lanes).

### Bid due time

**`bids.bid_due_time`** (`time`, nullable) supplements `bid_due_date` — migration **`20260713153000_bids_bid_due_time.sql`** — editable in the bid form and shown on due-date surfaces.

### Related smaller features (brief)

- **Direct Costs sections** — the Labor and Pricing tabs carry Equipment / Permits / Subcontractors / Waste / Other direct-cost row sections on `cost_estimates` (commit `a2a8d4b` "Direct Costs sections + restructured cost breakdown"); row state lives in the pricing engine (`costEstimateEquipmentRows` … `pricingOtherRows`).
- **Assembly-bundle pricing** — takeoff assemblies can be bundled and priced as a unit on the rough-materials flow (commit `c935eba` `feat/takeoff-assembly-bundles`; editable assembly names followed in `9fe1ad6`).
- **My Bids toggle** — [`MyBidsToggle.tsx`](../src/components/bids/MyBidsToggle.tsx), rendered in the bid pickers of the Counts / Takeoff / Labor / Pricing / Cover Letter tabs to filter the list to bids where the current user is estimator or account manager.
- **Grouped bid picker** (v2.4272) — [`BidPickerStandardList.tsx`](../src/components/bids/BidPickerStandardList.tsx), the one list the nine workflow tabs pick a bid from, draws the Bid Board's own headings (`src/lib/bidPickerGroups.ts`: Unsent / Working Bids · Not yet won or lost · Won · Started or Complete · Lost · Archived (Unsent/Working)); Lost and Archived start folded, the folds are one `localStorage` store (`bidPickerFolds`) across the tabs, and a search opens every group.
- **Customer review modal** — [`BidBoardCustomerReviewModal.tsx`](../src/components/bids/BidBoardCustomerReviewModal.tsx) (**v2.641**): per-customer bid counts + team hours, opened from the Bid Board toolbar.

---

## Cover Letter Tab

### Purpose
Generate professional bid proposal documents with project details, scope, terms, and warranty information.

### The studio layout (v2.1878, sole layout since v2.1895)
The selected-bid card is a two-pane **studio**: numbered step cards — **1 Scope & pricing** (recipient line, versions-in-submission, the amount as a green stat card with Apply-to-Bid-Value), **2 Letter content** (include-toggles as pills, Schedule-of-Values editor, inclusions/exclusions/terms) — on the left; a **sticky paper-white letter preview** (pinned light via `data-theme="light"`) with the send bar (Copy & open in Google Docs, Print, Proposal-link quick-add) on the right. The letter repaints live as controls change; multi-GC packets render as pills above the sheet. (The classic single-column layout shipped alongside as "Old" in v2.1878 and was retired in v2.1895.)

### Versions in the letter (v2.2117; sole mode since v2.2707)
The Old / New pills (key `bids_cover_letter_view_v1`) and the Old mode — step 1 bundling checked *price scenarios* (`price_book_versions.include_in_submission`, one letter each) — retired in v2.2707. Step 1 lists the bid's **versions** under **In this cover letter**: checkbox `bid_versions.include_in_submission`, **Base / Alternate** (`bid_versions.is_alternate`), each row's ★ scenario (`bid_versions.starred_price_book_version_id`, kernel [`coverLetterVersionBundle.ts`](../src/lib/bids/coverLetterVersionBundle.ts)) and revenue; the bundle = included versions base-first at their ★; headline = the one base's ★, or — **two or more base versions are options (v2.4723)**: [`planSamePageLetter`](../src/lib/bids/coverLetterSamePage.ts) returns `options` (each base with the offered prices on its own version), the headline is **Option 1** (the first base in step 1's order; ▲▼ picks it), never the sum, and `buildOptionsBlock` prints *we propose to do the plumbing in one of the following amounts:* then one bold line per option with its alternates as deducts against that option, alternates numbered across the letter (`optionsAlternateCount` starts the in-lieu-of block's count), inclusions per option unless the lists match (`optionsShareFixtures`); the tab, the Approval PDF and the Google Docs copy all pass the block to the builders' last argument; `headlineAmount` (Mark sent, the Bid Board, the best effort) is the lead's ★ whatever the `bid_board_value_rule_v1` setting says; **the option taken (v2.4728)**: Edit Bid's Won section asks *Which option did they take?* ([`wonOption.ts`](../src/lib/bids/wonOption.ts) `letterOptionVersions` / `wonOptionWrites`, [`wonOptionWrite.ts`](../src/lib/bids/wonOptionWrite.ts)) — the record is `bid_versions.outcome = 'won'` on the taken option (the others stay as they were, never lost), it becomes `bids.selected_bid_version_id` and `agreed_value` = its sent value + accepted add-ons; the bid room is handed every signable combination (`roomSectionsForLetterOptions`: Option 1, Option 1 · Alternate 1, Option 2, Option 2 · Alternate 2 …), each `RoomOption` carrying `bid_version_id`, and `sign-bid-room` wins that version alone (`wonVersionIdsForSignature`); both of the tab's room panels go through `roomSectionsForPacket` (v2.4892), which plans the GC's sections whatever the layout, so two base bids are always options in the room, never one *Base bid* at their sum (until v2.4892 the options were built only on the no-versions branch, which never has two bases). Read off prod 2026-10-06: every two-base letter ever sent was To Plans vs Value Engineered, none two scopes added up, so there is no "add them up" mode — **Separate pages** remains the escape (one full letter per section). Section labels "Bid: X" / "Alternate: Y — in lieu of X". Unsplit bids: single letter as always. Toggling a version mirrors onto its ★ scenario flag (Pricing's "On their letter" chips read it). Rule: *versions are what the customer sees; scenarios are what you compare.* Migration `20260823022731`. **Sends (v2.2124):** New's **Mark sent today** writes one `bid_version_sends` row per bid in the letter (date + ★ value) and sets `bids.bid_date_sent` / `bid_value` (value per the dev Settings rule `bid_board_value_rule_v1`: sum of base bids, default, or the active bid's ★); picker chips and the panel show "sent m/d · $X"; Followup's Full bid details lists the package (`BidPackageSendsDetails`). Migration `20260823031729`. **Counts per version (v2.2132):** `bids_count_rows.bid_version_id` — every engine count loader filters by the active version, the Counts tab renders the version picker, and the Cover Letter prices each section on its own version's rows; RPCs `clone_count_rows_to_bid_version` / `materialize_bid_version` / `create_bid_version` keep children re-keyed. Migration `20260823034820`. **Adopt an existing bid (v2.2133/v2.2137):** Workbench door → `AdoptBidModal` → RPC `adopt_bid_as_version(target, source, name, base_name)` moves an unsplit bid's counts / takeoff / scenarios / GC under a new version of the target, seeds `bid_version_sends` from its sent date/value, and sets `bids.adopted_into_bid_id` (lists filter `adopted_into_bid_id IS NULL`; the row is never deleted). Migration `20260823041240`.

### Default Values

The Cover Letter provides sensible defaults that can be customized per bid. Defaults are **org-editable** via `app_settings` — an estimator or a dev edits them in **Settings** (since v2.6764) through [`BidCoverLetterDefaultsSettingsBlock.tsx`](../src/components/settings/BidCoverLetterDefaultsSettingsBlock.tsx); all authenticated users read them. Keys (in [`src/lib/appSettingsKeys.ts`](../src/lib/appSettingsKeys.ts)):

- **`bid_cover_letter_terms_default_v1`** — org default for the Terms & warranty paragraph (used when a bid's Terms box is empty)
- **`bid_cover_letter_exclusions_default_v1`** — org default for the Exclusions list (one per line)
- **`bid_cover_letter_closing_v1`** — the closing paragraph lines (before "Respectfully submitted…")

When an org setting is blank/missing, the letter builders fall back to the **built-in constants** `DEFAULT_TERMS_AND_WARRANTY`, `DEFAULT_EXCLUSIONS`, and `DEFAULT_COVER_LETTER_CLOSING` in [`src/lib/bidDocuments/coverLetter.ts`](../src/lib/bidDocuments/coverLetter.ts). (There is no `DEFAULT_INCLUSIONS` constant anymore.)

#### Additional Inclusions

**Behavior**:
- User can edit, add lines, or clear; each line becomes a bullet in the document
- When the field is empty, nothing appears in the document; the inclusions section shows "(none)" when both fixtures and inclusions are empty

#### Exclusions

**Behavior**:
- Bid-level Exclusions box; when empty, the org default (else the built-in `DEFAULT_EXCLUSIONS`, e.g. concrete cutting/pour back) renders as bullets in the combined document
- User can edit, add, or remove lines per bid

#### Terms and Warranty

**Behavior**:
- Bid-level Terms box; when empty, the org default (else the built-in `DEFAULT_TERMS_AND_WARRANTY` — workmanship warranty, contingencies, acceptance deadline, extra-charges disclosure) shows in the combined document
- Editable per bid

### Form Fields

#### Project Section

**Display** (top of Cover Letter and combined document):
- **Project Name** - From `bid.project_name`
- **Project Address** - From `bid.address`
- Two lines only, prominent placement

#### Editable Fields

**Include in combined document** (checkbox):
- **Design Drawings Plan Date**: Checkbox to include the bid's design drawing plan date in the document
- **Selected by default**: Checkbox is checked when not explicitly unchecked
- User can uncheck to exclude; when bid has no date set, shows "[not set]"

**Additional Inclusions** (textarea):
- Label: "Additional Inclusions (one per line, shown as bullets)"
- Editable per bid; user can add lines or clear

**Exclusions and Scope** (textarea):
- Label: "Exclusions and Scope (one per line, shown as bullets)"
- One exclusion per line; empty box falls back to the org default (see [Default Values](#default-values))
- Rendered as bullet list in document

**Terms and Warranty** (textarea):
- Label: "Terms and Warranty"
- Editable per bid
- Empty box falls back to the org default (see [Default Values](#default-values)); the fallback shows in the combined document even when the box is cleared

### Combined Document Preview

**Display**:
- Live preview of complete proposal document
- Includes all sections with proper formatting
- Uses defaults where user hasn't customized
- Professional layout suitable for customer presentation

### Copy to clipboard and Google Docs

- **HTML** ([`buildCoverLetterHtml`](../src/pages/Bids.tsx)): one **`<p>`** with line breaks as **`&lt;br/&gt;`** (not many separate paragraphs), **`white-space:pre-wrap`** so inclusion/exclusion leading spaces render, **`line-height:1`** for single spacing.
- **Clipboard**: **`text/html`** is a minimal full document (DOCTYPE, charset meta, **StartFragment** / **EndFragment** around the body content) and **no** paired **`text/plain`** on the same write, so **Google Docs** tends to use rich HTML instead of plain text (plain would be one paragraph per line from newlines). **Normal paste** in Docs; “paste without formatting” still uses plain fallback behavior.
- Fallback if **`navigator.clipboard.write`** fails: **`writeText(combinedText)`** as before.

### With-and-without alternates on the letter (v2.4195)
A count-row group named in `bids.alternate_group_tags` (v2.4188) prints as an addition, not in lieu: the proposed amount and the fixtures list are the **base** (an unticked alternate stays priced into them), and a second block — *Alternates — priced in addition to the proposal above:* — lists each offered alternate as *Alternate N — <group>: add $X (with it, $Y)* with its fixtures under it. Kernel [`coverLetterAddAlternates.ts`](../src/lib/bids/coverLetterAddAlternates.ts) (`splitLetterTotalsByAlternate` over `useBidPricingRows`' `coverLetterPricingRows.byAlternate`, `offeredAddAlternates`, `buildAddAlternatesBlock`); the builders take a last `addAlternatesBlock` argument and print it after the in-lieu-of block. `bids.cover_letter_alt_texts.groups[group:<tag>]` holds `offered` (step 1's checkbox, on by default) and the `amount` a send stamps (`stampAddAlternateAmounts`, both Mark sent paths); wording lives in `sections` under the same key, so the preview's click-to-edit is unchanged. A GC packet's section drops its offered alternates the same way. The Bid Board reads the stamped amounts into a *+$X alt* chip beside the value (`boardAlternateAddOn`); the value stays the base.

### The answer: accepted alternates on the win (v2.4211)
`bids.accepted_alternate_tags` (migration `20260930003000`) — of the offered alternates, the ones the customer took; `bids.agreed_value` becomes the sent base plus their stamped add-ons and `bid_value` stays the sent base. Written by Edit Bid → Won (the checklist under Start Date, `useBidEditForm.acceptedAlternateTags` → `bidFormPayload`, cleared unless won / started) and by a per-GC packet's Won (`askAndRecordAcceptedAlternates`, one confirm per alternate). Kernel [`alternateAcceptance.ts`](../src/lib/bids/alternateAcceptance.ts): `jobScopeRows(rows, bid)` is every row until the win, then every row except a **declined** alternate's — Takeoffs' coverage, book fill and schedule of values and the Labor sync read through it, so a declined alternate's rows stay on the bid (grey *ALT · declined* on Takeoffs and the Workbench) and leave the job's numbers. Since v2.4225 declined is said, not inferred: `bids.declined_alternate_tags` (migration `20260930050000`) holds the ones the customer turned down, and an alternate in neither list is unanswered and stays in the job (`alternateAnswer`, `setAlternateAnswer`). Edit Bid's Won section asks Taken / Declined / Not sure per alternate (Not sure to start), a per-GC Won writes its No answers as declined, `sign-bid-room` declines the room's unticked add-ons, and on a won bid the Counts tab's alternate heading answers through `recordAlternateAnswer`. The Bid Board shows *alt ?* while any answer is missing (`boardAlternateState`), then the agreed value with a green *alt taken* chip (`boardValueFor`, `acceptanceWords`).

### Apply Proposed amount to Bid Value

**Location**: Below "Proposed amount (from Pricing)", above the amount display

**Buttons**:
- **Apply Proposed amount to Bid Value**: Writes the proposed amount (from Pricing) to the bid's `bid_value`. Disabled when proposed amount is 0 or during save.
- **Apply custom amount to Bid Value**: Shown when "Use custom amount in document" is checked. Writes the custom amount to the bid's `bid_value`.

**Synced state**: When `bid.bid_value` already matches the effective amount (proposed or custom), both buttons are hidden. They reappear when the proposed or custom amount changes and no longer matches the stored bid value.

### Schedule of values (the amount by stage) — v2.4066

The **Schedule of values** pill on Cover Letter → Letter content (`bids.include_schedule_of_values`, `20260928175002`) spreads the letter's amount across Rough In / Top Out / Trim Set by the takeoff's stage shares (the *Materials by stage* model above), reconciled to whole cents so the lines add to the amount: bold `Schedule of values:` heading after the terms, before the payment schedule — `Rough In — $35,596.80 (41.2%)` … `Total — $86,400.00` — in both builders and the Approval PDF; each bundled or same-page letter spreads its own amount. Kernel `scheduleOfValuesLetter` / `buildScheduleOfValuesSectionLines` in [`scheduleOfValues.ts`](../src/lib/bidDocuments/scheduleOfValues.ts). The editor under the pill shows the lines and total, *N of M costed fixtures staged*, an amber line naming the fixtures still needing a stage (their money is left out of the shares), and **Print the full schedule** — the Takeoffs print with its **Of contract** column filled from the letter's amount. **Split labor and material (v2.4075)**: a checkbox under the schedule (`bids.sov_split_labor_material`) divides each stage's value by the ratio of its labor cost (the Labor tab's hours × the rate + subcontractor rows, `loadSovLaborCostsForBid`) to its material (the takeoff × the factor) in whole cents — `Rough In — $35,596.80 (labor $12,143.83 · material $23,452.97)` — with a typed labor box per stage (material recomputes; *reset*), a note per stage that prints under its line (`bid_sov_stage_overrides`), the company labor share for a stage with no cost (`app_settings` `bid_sov_labor_share_pct_v1`, Settings → Bid Cover Letter Defaults), and **Letter shows the total only** (`bids.sov_letter_total_only`: one line pointing at the attached schedule). The printed schedule gains Labor / Material / Notes columns. Kernel [`sovLaborMaterial.ts`](../src/lib/bidDocuments/sovLaborMaterial.ts). **My lines (v2.4070)**: the shape radiogroup (`bids.sov_shape`) — By stage is the takeoff's three lines; My lines is the estimator's own rows in `bid_sov_lines` (label, value, labor when split, note, the seeding stage), seeded from the stages on the first switch and kept while the shape is By stage. [`CoverLetterSovLinesEditor.tsx`](../src/components/bids/CoverLetterSovLinesEditor.tsx): ▲ ▼ ×, the amber gap bar with **Scale every line to the contract** (`scaleLinesToContract`, cents by largest remainder, labor with its line), **+ Add line**, **Paste the GC's line names…** (`parsePastedLineNames`), **Seed again from the stages** (confirm). The letter section (`buildSovLinesSectionLines`) and the pay-application sheet (`buildSovLinesSheetHtml`: #, description, labor / material, scheduled value, notes) in [`sovLines.ts`](../src/lib/bidDocuments/sovLines.ts); the Approval PDF reads `sov_shape` and the rows through `loadSovLines`.

### Payment schedule — v2.596 (headed "Schedule of Values:" until v2.4066)

**Purpose**: Optionally include a payment schedule in the letter — each row is a **timing** + a **percent of the contract amount** (e.g. the company standard **30/30/30/10**: 30% due before each of Rough In / Top Out / Trim Set, 10% retainage after Trim Set).

**Opt-in per bid, off by default**: the **Payment schedule** pill (grouped with the other include pills). First enable seeds the 30/30/30/10 preset. Unchecking hides the section but **keeps the rows** for later re-enable.

**Persistence** (unlike the session-only inclusions/exclusions/terms fields):
- Flag: **`bids.include_payment_schedule`** (boolean, default false)
- Rows: **`bid_payment_schedule_rows`** `(bid_id FK cascade, timing CHECK: before_start | before_rough_in | after_rough_in | before_top_out | after_top_out | before_trim_set | after_trim_set, percent 0–100, sort_order)`
- RLS: same role-list + `can_access_bid_for_pricing(bid_id)` predicate as `bid_count_row_submission_hides` / `bid_count_row_custom_prices`
- Migration: **`20260702120000_bid_payment_schedule.sql`**

**Editor**: timing dropdown (writes immediately), percent input (commits on blur/Enter, clamped 0–100), live `= $X` per row from the letter's effective amount, ▲▼ reorder, × remove, **+ Add row**, `Total: N%` readout, amber **warn-only** banner when percents don't sum to 100%.

**Rendering**: bold `Payment schedule:` heading (`PAYMENT_SCHEDULE_HEADING`, v2.4066; `Schedule of Values:` before) **after Terms and Warranty and the schedule of values, before the "No work shall commence…" closing** in both the HTML and text builders — one line per row: `Due before Rough In: 30% — $45,000.00`. Respects the custom-amount override. **Bundled pricings**: each per-Pricing letter computes dollars from that pricing's revenue with the same percentages. The **Approval PDF** (page 4) fetches flag + rows fresh and renders the section with a bold heading.

**Pure kernel**: [`src/lib/bidDocuments/paymentSchedule.ts`](../src/lib/bidDocuments/paymentSchedule.ts) (timings, labels, 30/30/30/10 default, percent total, line builders; unit-tested). Builders take an optional trailing `paymentSchedule` param (default `null`).

### Bid room (signable link) — v2.2468; link-first since journey Tier-2 #31

> **v2.4197 — add-ons**: the revision payload carries `add_ons` (one per offered with-and-without alternate: `key` `group:<tag>`, the letter's label, `tag`, `total_cents`, fixture rows; `BidRoomPanel` prop `addOns` from the letter's offered alternates, older revisions parse with `[]`). The customer's page shows them as checkboxes beside the options, ticked to start; the total, the scope table and Approve follow the ticks (`roomGrandTotalCents`). `sign-bid-room` takes `addOnKeys[]`, freezes a line per taken add-on with the grand total, and writes `bids.accepted_alternate_tags` + `agreed_value` when the plan marks the bid won — the Won dialog's two fields (v2.4211).

Every GC packet can have one durable, signable link (`bid_proposal_rooms` · `bid_proposal_room_revisions` · `bid_proposal_room_events`; migration `20260828215717`). The staff door is [`BidRoomPanel.tsx`](../src/components/bids/BidRoomPanel.tsx), mounted under Mark sent in both Cover Letter layouts (v2.2716's **✍ Setup bid room** button opens it while no room exists). Which buttons render is the pure kernel [`bidRoomPanelActions.ts`](../src/lib/bids/bidRoomPanelActions.ts) (`{ hasRoom, published, everSent, hasEmail, answered }`):

- **Not yet published** — primary **✍ Get the link** (`publish()`: mint the room + rev 1, copy the link, no email); **Send to GC** (needs an address) publishes rev 1 *and* emails via `send-bid-room-link`.
- **Published** — primary **Publish update** (next revision, nothing emailed); **Send to GC** → **Email link again** once a `link_sent` event exists; **Copy link** and **Open ↗** appear the moment a revision exists (no ever-sent gate). Copy link carries the bare `/bid-room?t=<token>` the email would; Open ↗ adds `?preview=1` (`withPreviewFlag`, `publicViewCounting`) so the office's own peeks never count as GC opens (#37).
- **Answered** (signed / declined) — no publish or send; the link stays copyable.
- `onFirstLinkSent` fires on the first *app* send only — never on Get the link — so the sent-stamp keeps meaning "the app emailed it". The room chip's "not sent" (`bidRoomState.ts`) means not sent *from the app*.
- Telemetry: minting a room records `ui_nav_clicks` control `bid_room_published`, target `#sent_by_app:1|0` (`bid_proposal_room_events.event_type` is CHECK-constrained to the five GC-side kinds, so the mint lives in the nav-click ledger).
- Public side: [`BidRoom.tsx`](../src/pages/BidRoom.tsx) + edge functions `get-bid-proposal-room` / `send-bid-room-link` / `sign-bid-room` (`docs/EDGE_FUNCTIONS.md`). Help: *send a bid for signature*. The room's *Signed by …* line names the alternates the GC took from the signed event's `add_ons_taken`, the key `sign-bid-room` saves, so it reads the same on every reopen as at the signing (v2.5111).

### Plan sets on a bid (v2.6168 · v2.6169)

The owner's 2026-10-30 ask: *multiple sets of plans … all with their own name, memo, date, and link*, and a way to find them from the Bid Board. Until then a bid held one link, `bids.plans_link` — the Drive folder or file the robots read (`plan-fetch`), the Plans panel searches and the board's plans icon opened — so an addendum or a permit set went over the issued set or into the notes.

- **Table `bid_plan_sets`** (migration `20261030200000`, v2.6168): one row per set — `name`, `memo`, `plan_date` (a civil date), `link` (a Drive link, the shape `plans_link` takes), and what the probe last read behind it: `file_name` (one PDF's name or *N PDFs*), `file_size` (bytes in all), `file_count`, `checked_at`, `check_note`. RLS by `can_access_bid_for_pricing`; estimator and up write. `bids.plans_link` is untouched and keeps meaning **the set the robot reads**; a bid whose link is on none of its rows reads as one set, the link on the bid itself (`planSetsForBid` in [`bidPlanSets.ts`](../src/lib/bids/bidPlanSets.ts)), so nothing was backfilled.
- **`plan-fetch` `probe_url`** answers `size` and `count` beside `name` (deploy with v2.6169), so a set's row carries *3 PDFs · 42 MB*.
- **Edit Bid → Plans → Plan sets** ([`BidPlanSetsField`](../src/components/bids/BidPlanSetsField.tsx), saved bids only, like the CountTooling projects list): **+ Add a set of plans** (name, date, memo, link with Paste) → **Save the set** inserts the row and probes the link at once; each row shows name · date · memo · the file words, with **Open ↗**, **Check the link** (probe again), **Robot reads this set** (copies the link into the form's Plans link; the matching row wears *Robot reads this*) and **×** → Remove / Keep; since v2.6207 a saved row's memo is a press that opens the line (*Add a memo* when empty; Enter or blur keeps it), the Development page's Plans look edits the same line in its Memo column (`PlanSetMemo` over `planSetMemoWrite`, estimator and up) and a robot writes it through twin-mcp's `put_plan_memo`; since v2.6230 a set carries `bid_version_id` and wears the amber *version · <name>* chip (`versionChipWords`, `fetchBidVersionNames`) when an adopt brought it in, as a CountTooling project does in `BidCountSourcesField`; since v2.7538 **+ From a mail on this bid** lists the bid's email that carries a file, each row with the press that keeps its files as a set, and a set made that way wears **From a mail** with **The mail ›** (v2.7534; the leg is [bid-plan-set-files](./EDGE_FUNCTIONS.md#bid-plan-set-files)).
- **Bid Board**: the plans icon in the Links cluster opens a bid's one set directly (its title names the set) and, with two or more, the **Plans on b482 · project** picker ([`BidPlanSetsModal`](../src/components/bids/BidPlanSetsModal.tsx)): each set's name, date, memo, file name and size, **Open ↗**, and **Edit bid** at the foot; the icon carries the count. The sets arrive with one chunked read per page ([`useBidPlanSetsByBid`](../src/hooks/useBidPlanSetsByBid.ts), as the CountTooling projects do), on the phone cards too.
- Guide: *keep more than one set of plans on a bid*. GLOSSARY → Plan sets (Bids).

### Bid basis — marked-up plans from CountTooling (v2.3219)

When the issued drawings are too rough to bid to, the office bids to its own marked-up copy and sends those sheets with the proposal. Step 2 carries a **Bid basis** card ([`BidBasisCard.tsx`](../src/components/bids/BidBasisCard.tsx), id `bid-basis-card`) whenever the bid has a CountTooling view link (`count_tooling_plans_link`, else the twin-stamped `count_tooling_link`) or an export on record:

- **Get marked-up plans from CountTooling** (`bid-basis-get`) opens the bid's CountTooling view link in a new tab with `export=bid-basis&ref=b<bid_number>` ([`bidBasis.ts`](../src/lib/bids/bidBasis.ts) `bidBasisExportUrl`; v2.3226: the tab opens on the click and is then pointed at the `bid-basis-grant` edge function's URL — a 24 h viewer grant naming the caller, so CountTooling skips its email gate and logs the visit under their name; no secret or a mint failure falls back to the bare link) and shows the waiting dialog (the three steps, the expected file name, *Tab didn't open? Open it again*, **Mark as attached by hand**, Close). CountTooling opens its Export PDFs dialog preset to the sheets that carry marks (v2.3226: rendered at 3x / 0.85 JPEG, about a third of the normal export's bytes), asks where to save through the browser's save picker where one exists (Chrome / Edge — the manifest then carries the confirmed name), saves `bid-basis_<ref>_<project>_<date>_<HHMM>.pdf`, and `postMessage`s a manifest to the opener.
- [`useBidBasisExports`](../src/hooks/useBidBasisExports.ts) listens on `window` (CountTooling origins only; localhost under `DEV`; the ref must match the bid), inserts one **`bid_plan_basis_exports`** row per manifest (file name, sheets, page indexes, mark totals, notes, report flag, size, the CountTooling handles, `ct_updated_at`, and the Canvas JSON `canvas_snapshot`), supersedes earlier rows, and reloads. The card flips to *Marked-up plans · stamped*: file name + Copy, sheet list, who/when, takeoff last saved, **Export again · History (N) · Remove**.
- **Takeoff changed since**: CountTooling also posts a "loaded" notice with the takeoff's last-saved time each time the card opens it; a newer time than the current export's turns the card amber with **Export again** / *Keep the … file*.
- **Bid to our marked-up plans** pill (`cover-letter-bid-basis-pill`, persisted `bids.bid_to_marked_plans`; dashed + disabled until an export exists): on, `buildCoverLetterHtml` / `buildCoverLetterText` receive a trailing `bidBasis` argument and render **Bid basis:** + `bidBasisClause(...)` after the plan-date line ("This proposal is based on our marked-up copy of the plans dated X, which accompanies this letter (N sheets: …). Where our marks and the issued drawings differ, our marks govern."), and the fixture header reads "per our marked-up plans". Every letter path passes it, and since v2.3226 the Approval PDF's Cover Letter page reads the flag and the current export fresh and carries the same clause.
- Followup → Full bid details lists the export history (`BidBasisExportsList`). Migration `20260910120000_bid_plan_basis_exports.sql`. Help: *bid to your marked-up plans when the drawings are too rough to read*.

### Edit Bid Button

**Location**: Cover Letter tab header, next to Close

**Function**:
- Opens Edit Bid modal for currently selected bid
- Quick access to update project details, address, contacts
- Saves need to return to Bid Board

---

## Submittals Tab

### Purpose
The submittal package as **rows, built from the picks** (Submittals stage 2b, v2.3466; plan and stages in [`to-dos/submittals/README.md`](../to-dos/submittals/README.md)): one revision at a time, one row per tag on the plan's fixture schedule — the specified product (`bid_specified_products`, plugged in on Pricing, v2.3460), the submitted product (the picked `bid_quote_lines` row), the status against the schedule, the reason and lead time typed at the pick (v2.3464), the cut-sheet pages, and, from the second revision on, what changed. The tab is a lens on decisions made on the Pricing compare; nothing here is typed from scratch.

### Surface
[`BidsSubmittalsTab`](../src/components/bids/BidsSubmittalsTab.tsx) (after Cover Letter; office and estimator roles — superintendents and primaries never see it, like Pricing). The standard bid picker, then the **journey strip** under the bid name (v2.4067; [`SubmittalJourneyStrip`](../src/components/bids/SubmittalJourneyStrip.tsx) over `submittalJourney.ts`): eight pills — Sources · Build Rev 1 · Reasons & sheets · Package · Share · Their call · Resubmit · Procure — under four words, **Build · Send · Their answer · Order** (v2.4126); green ✓ done, blue current, amber waiting on the reviewer; the line under them names the next thing to do with its button; **Walk me through it ▶** (and the `?` beside the ×, v2.4548) runs the fifteen-stop spotlight walkthrough in plain words (`submittalTour.ts`, v2.4123; a stop with nothing on the page yet centers and says what will appear). Below, the same eight stages as **one road** (v2.4090): numbered `RoadSection`s down a rail on the left — a done stage folds to one green line, the current one is open and ringed, a later one is dashed; *Open every stage* shows all (remembered per device). Every button lives in its stage: **Build Rev 1** (from the picks, from the takeoff v2.4107, by hand, or the robot), **Rebuild rows from picks** (draft; rows from the takeoff or typed by hand stay, v2.4319) and **Grade N rows against the schedule…** (draft; v2.4609: each Proposed row the schedule names takes the plans' product and the status `deriveProductStatus` gives, through `planScheduleGrade` in `gradeAgainstSchedule.ts` and `SubmittalScheduleGradeModal`; nothing else on the row changes), **Refresh from the takeoff…** and **Make it a part of…** (draft; a blue box over the row buttons names the rows the takeoff reads differently and the hand rows whose note names one other row's tags, v2.4332, [`refreshFromTakeoff.ts`](../src/lib/submittals/refreshFromTakeoff.ts)), **Drop a vendor PDF** (stored once at `<bid_id>/<submittal_id>/<index>.pdf` in the private `bid-submittals` bucket, page count via pdf-lib, listed in `source_files`; a house's sectioned submittal reads into its parts with **Read its parts…**, v2.4326, [`houseFileParts.ts`](../src/lib/submittals/houseFileParts.ts)), **Delete draft**, **Start a Rev N draft…** (step 7's one button, v2.4556; while Resubmit is the live step on the newest revision a dashed *Next revision* loop runs from its dot back to step 2's — `showNextRevisionLoop`, `.submittal-road-loop`, desktop only, v2.4605: with rows sent back it opens `SubmittalResubmitChooser` — *Only the rows that need it* or *Every row*, words from `resubmitChooser` — and with none it asks once; it carries every row — a takeoff or hand row as it stands, with its parts, v2.4319 — marks the diff, supersedes an unshared draft), Build package, Share and Procure each sit in their step. Each step carries one plain sentence under its title saying what it is for and a `?` that starts the walkthrough there (v2.4125); step 3 leads with what is left (`describeWhatIsLeft`) where the six tiles used to be. The table — Tag · Specified · Submitted · Status ([`ProductStatusChip`](../src/components/bids/ProductStatusChip.tsx)) · Reason (*say why* when owed) · Lead time · Sheet (*✓ p.1–2* or *sheet needed*) · Since Rev N-1 · Edit. [`SubmittalItemEditDialog`](../src/components/bids/SubmittalItemEditDialog.tsx) edits a row: status, reason chips + note, lead time, the sheet as a file + typed page range; a row with parts (v2.4319) is edited part by part in [`SubmittalPartsEditor`](../src/components/bids/SubmittalPartsEditor.tsx) and drawn by [`SubmittalRowProducts`](../src/components/bids/SubmittalRowProducts.tsx), each part beside the reviewer's answer (v2.4542).

### The package (v2.3467)
**Build package** renders the revision as one PDF (`src/lib/submittals/submittalPackage.ts`: `planPackage` → `buildCoverModel` → `renderCoverPdf` (jsPDF, landscape letter, the test-report letterhead) → `buildSubmittalPackage` (pdf-lib: the cover, then every row's sheet pages stamped `TAG · STATUS`)), stores it at `<bid>/<rev>/package-rev<N>.pdf` (`bid_submittals.package_path`) and opens a 300-second client-minted signed link; **Open package** / **Rebuild package** afterwards. Only the vendor files the rows use are downloaded. Nothing is sent.

### The sheet strip (v2.3468)
[`SubmittalSheetStrip`](../src/components/bids/SubmittalSheetStrip.tsx) draws each dropped vendor PDF's pages as thumbnails (`pdfThumbnails.ts`, pdf.js). Tap a page, then a row (rows owing a sheet first) → the page joins that row's sheet (`bid_submittal_items.sheet_file` + `sheet_pages`); a chip's × takes it off; a page on two rows reads red with a keep-it-for door and holds **Done**. **Done with this file** trims the PDF to the pages on rows (`trimPdf`, pdf-lib in the browser, the same bucket path upserted), rewrites every row's page numbers from the old→new map (`remapAfterTrim`), and stamps the file record (`pages`, `trimmed_at`, `dropped_pages`); **Remove this file** when nothing landed (later files shift down one, their rows follow). Kernel `sheetAssignment.ts`.

### The review room (v2.3485)
**Share** (step 5) mints the bid's one review room — `bid_submittal_rooms`, a 48-hex token, `/submittal?t=…` — copies the link, takes pre-named people (`bid_submittal_people`, a personal token each, `may_decide` = the deciding / watching switch), trims any untrimmed vendor file and rebuilds the package before the revision reads *shared* (earlier shared revisions *superseded*). Since v2.5026 a person with an address on an open, shared room has **Send the link** (then **Send it again**), and the Share window's **Email each person their link** box emails each their own link as it shares, both through `send-submittal-room-link`, which writes a `link_sent` event. Since v2.5027 a submittal leaves only through Share or **Send the link**: step 5's *Sent by email on…* door is gone and nothing writes `bid_submittals.sent_outside_at`, though a revision that carries the day keeps its mark. The tab reads the room line and the people's trail from `bid_submittal_events`; Close the room / Reopen; a person's link closes with ×. The page ([`SubmittalRoom.tsx`](../src/pages/SubmittalRoom.tsx)) reads `get-submittal-room` — the rows in the customer's words (`_shared/submittalRoomPayload.ts`) — and downloads through `open-submittal-pdf`. Never on the room: prices, quotes, supply-house names, bills, stage dates. **Identify and decide** (v2.3487): the first decision asks who is looking (name · email · role) through `submit-submittal-review` `identify`, which attaches to a pre-named person by email or makes one (`how` identified / forwarded) and returns a personal token the page remembers and puts in the address; **Send my review** posts the decisions (`decide`: 410 closed · 403 watching · 409 stale revision) onto the items' review columns; the tab reads them back in a *Their call* column and in step 6 (*Copy their decisions as text*, `reviewDecisions.ts`), and **Start a Rev N+1 draft…** (one button since v2.4556; *Only the rows that need it* in its chooser) carries the Revise / Reject rows and the rows with no answer into a new draft; only approved rows stay behind (`resubmitSplit`, v2.4477). Since v2.4187 the page's row card, headline card and matches fold live in [`SubmittalRoomView.tsx`](../src/components/bids/SubmittalRoomView.tsx) (`RoomRowCard`, `RoomRevisionBody`, read-only capable), so the office sees the same body without sharing: **See what the GC sees** on the strip (v2.4189, [`SeeWhatTheGcSees.tsx`](../src/components/bids/SeeWhatTheGcSees.tsx)) draws it in a window over the road (a `ResponsiveModalShell`: centred at 720 px with the enlarge toggle, a full sheet on a phone; a pane beside the road until v2.4358) from the draft's rows through the room's own kernel, minting nothing, and under the rows table one line quotes what the GC's page will read (v2.4174, `describeForReviewer`).

### Needs You and the chip (v2.3488)
Four Dashboard cards from `submittalNeedsYou.ts` over `useSubmittalsNudge` (won with no submittal · shared and unopened · rows sent back · a lead time past the job's earliest `job_stage_windows` end), each opening the bid's Submittals tab; and [`BidSubmittalChip`](../src/components/bids/BidSubmittalChip.tsx) under the won bid's Job block (*Rev 2 · shared · waiting on Dana W.*).

### Kernels
`src/lib/submittals/`: `submittalNeedsYou` + `bidSubmittalSummary`, `submittalRoom` (the token, the link, the trail words) + the shared `submittalRoomPayload` twin, `sheetAssignment` + `sheetStripModel` (pages → rows, conflicts, the trim remap), `submittalPackage` (the plan, the cover model, the render, the merge), `buildSubmittalRows` (specified × picks → rows; carry-forward; the diff), `submittalRevision` (stored rows ↔ kernel inputs, tiles, pages, chip words), `picksFromQuotes` (latest quote per house → one pick per fixture), `productStatus`, `leadTime`, `parseFixtureSchedule`, `trimPdf`. Help: *build a submittal package*.

### Filed in Drive (v2.3552)
Share invokes `file-submittal-package` (fire-and-forget) and the tab offers *File in Drive* on an unfiled shared revision: the package PDF lands in the bid's job folder under `Submittals/` as `Rev N · date.pdf` (`_shared/submittalDriveNames.ts`, the Drive helpers lifted from drive-intake into `_shared/driveUpload.ts`); `bid_submittals.drive_file_url` reads *filed in Drive ↗*. Drafts are never filed.

### The robot reads, the office confirms (v2.3544)
`bid_submittal_tasks` + four `twin-mcp` tools (`get_submittal_guide` · `next_submittal_task` · `put_submittal_result` · `finish_submittal_task`; contracts in `_shared/submittalRobot.ts`): the schedule off the plans (rows `source = robot`, unconfirmed and out of the picks until confirmed), a vendor PDF split into dashed guess chips on the sheet strip, a reviewer's redlines into proposed calls on the file card (`robotTasks.ts`). A person confirms every row; the robot never sends and never decides.

### The reviewer's own file (v2.3543)
On a shared revision the tab takes the architect's redlined PDF or forwarded email (`bid_submittals.reviewer_files`, `reviewerFiles.ts`) and on any revision the row's **Their answer** window (`SubmittalAnswerDialog`, kernel `answerEntry.ts`; opened from the row, from the row editor, or from a procurement log line the GC still holds, ringed on its part) records what they said: one Approved / Revise / Rejected per part the GC sees, each with its own note, written in one Save, under the bid's GC, one of the GC's contacts on file, a person on the room, or a typed name with an email only when the office has one (`reviewerPick.ts`; nothing is sent; `enteredDecisions.ts`: `decision_source` entered, `decision_entered_by`), dated the day they made it (`enteredDecisionAt`: today is now, an earlier day is noon UTC; never later than today); the **They approved Rev N** window (`SubmittalApproveAllDialog`; opened by **Mark all N approved…** in *Their call* and by *Enter their approval…* over the procurement log) enters one approval for every row with no call and a product (`rowsToApproveAll`); since v2.4560 *Their call* itself draws the answers (`theirCallBoard.ts`, [`SubmittalTheirCallPanel`](../src/components/bids/SubmittalTheirCallPanel.tsx)): one square a fixture (approved, sent back, waiting, no product yet), who answered, each fixture sent back with the parts marked and the reviewer's words, each waiting fixture as a button that opens **Their answer**, and *Messages and history* at the foot; the thread line never names staff; the room shows nothing about the file.

### The won question (v2.3490)
[`JobSubmittalsAfterCreatePrompt`](../src/components/jobs/JobSubmittalsAfterCreatePrompt.tsx), chained third in `JobFormModalContext`: *Build Rev 1 from the picks · I have the vendor's PDF · Later · Not needed on this job* (`bids.submittals_not_needed_at`, migration `20260916040000`); `wonQuestion.ts` decides whether to ask; `firstRevisionClient.ts` is the read/build shared with the tab.

### Next
Stage 3b (the written ask to the house) when the owner says so; first real use on SkyLab, the Needs You cards and the won question (4b, 4c), the portal (stage 5), the robots (stage 6).

## Submission & Followup Tab

> Renders as the **By status** lens of the merged **Followup** tab (see the note atop [Builder Review Tab](#builder-review-tab)); tab key `submission-followup` unchanged.

### Purpose
Track bid submissions, follow-up activities, and outcomes. Organize bids by status for efficient pipeline management.

### URL deep link
**`/bids?bidId=<uuid>&tab=submission-followup`** selects the bid and opens this tab when the row is already in the loaded list. If the bid belongs to another service type, a **pending ref** switches the service-type filter and applies the deep link once **`bids`** includes that id (see [`Bids.tsx`](../src/pages/Bids.tsx)).

### Note times (`datetime-local`)
Bid and customer notes use [`toDatetimeLocal`](../src/utils/datetimeLocal.ts) / [`fromDatetimeLocal`](../src/utils/datetimeLocal.ts) in [`BidNotesTable.tsx`](../src/components/bidNotes/BidNotesTable.tsx) and [`UnifiedBidCustomerNotes.tsx`](../src/components/bidBoard/UnifiedBidCustomerNotes.tsx) so the picker matches UTC values stored in the database (see **RECENT_FEATURES** v2.329).

### Selected bid — notes toolbar (above the notes list)

One horizontal strip: **+ bid note** and **+ customer note** (left on wide screens) and **All | Bid | Customer** tab pills (right on wide screens). On **narrow viewports** (`useNarrowViewport640`), the strip stacks vertically and is **centered**. **`BidNotesTable`** / **`CustomerNotesTable`** use **controlled** add state from the parent so there is no duplicate **Add row** under the table. Cross-tab: e.g. **+ customer note** while on **Bid** can switch to **Customer** and open the add form. See **RECENT_FEATURES** v2.279.

### Four Collapsible Sections

Each section has clickable header with:
- **Chevron** (▼ expanded, ▶ collapsed)
- **Item count** (e.g., "Unsent / Working Bids (3)")
- Click anywhere on header to toggle

#### 1. Unsent / Working Bids

**Purpose**: Bids not yet submitted to customer

**Default state**: Expanded

**Criteria**: Bids with no submission date

#### 2. Not Yet Won or Lost (Pending Follow-up)

**Purpose**: Active bids awaiting decision

**Default state**: Expanded

**Criteria**: Bids submitted but outcome not yet determined

#### 3. Won Bids

**Purpose**: Bids awarded to company

**Default state**: Expanded

**Criteria**: `outcome = 'won'` or `outcome = 'started_or_complete'`

**Sorting**: Automatically sorted by `estimated_job_start_date` ascending (soonest first)

**Special column**: "Start Date" shows estimated job start date

#### 4. Lost Bids

**Purpose**: Bids not awarded

**Default state**: Collapsed

**Criteria**: `outcome = 'lost'`

**Reason tracking**: Shows `loss_reason` when provided

**Dashboard**: Users with Bids access see an amber **Lost bids need a reason** banner on the Dashboard when they have **lost** bids as **estimator** or **account manager** with no reason on the bid or on its lost GC cards (`lossReasonState`, v2.6409; a blank **`loss_reason`** before); it deep-links to **Bid board**, expands **Lost**, and opens **Bid Tabs on Lost** with their staff tab when valid (**`RECENT_FEATURES`** **v2.496**; **`lostSummary`**, **`lostSummaryTab`** query params on **`Bids.tsx`**).

### Date Formatting

#### Bid Date (Time to/from due)

**Format**: +/- notation

**Logic**:
- **Negative numbers**: Days until deadline (e.g., "-15" = 15 days until bid is due)
- **Positive numbers**: Days past deadline (e.g., "+5" = 5 days overdue)
- **"-0"**: Due today

**Examples**:
- "-30" → 30 days until bid due
- "+2" → 2 days past deadline
- "-0" → Due today

**Old format** (replaced): "1 day since deadline", "2 days until due", "Due today"

#### Start Date (Won Bids only)

**Format**: "MM/DD [±X]"

**Logic**:
- Shows date and countdown/countup
- Negative: Days until start
- Positive: Days since start
- "-0": Starting today

**Examples**:
- "04/15 [-15]" → April 15, starting in 15 days
- "03/01 [+10]" → March 1, started 10 days ago
- "02/05 [-0]" → February 5, starting today

### Bid Values in Project Names

**Format**: Project name followed by bid value in thousands

**Pattern**: "Project Name (X.X)"

**Smart Decimal Formatting**:
- **Values under $10k**: Show 1 decimal (e.g., "3.8", "9.5")
- **Values ≥ $10k**: No decimal (e.g., "11", "25", "150")

**Examples**:
- Bid value $3,800: "Gibbs Residence Grinder Pump (3.8)"
- Bid value $11,700: "Project Name (11)"
- Bid value $500: "Project Name (0.5)"
- No bid value: "Project Name" (no suffix)

**Benefits**:
- Quickly assess bid size without opening
- Prioritize larger opportunities at a glance
- Cleaner display for large values

### GC/Builder Contact Fields

**Per-bid fields** (stored in bids table):
- `gc_contact_name` - Project contact name
- `gc_contact_phone` - Project contact phone
- `gc_contact_email` - Project contact email

**Display Location**: Selected bid panel above submission entries table

**Panel shows**:
- Builder Name (from customer)
- Builder Address (from customer)
- Builder Phone Number (from customer)
- Builder Email (from customer)
- Project Name
- Project Address
- **Project Contact Name** (from bid)
- **Project Contact Phone** (from bid)
- **Project Contact Email** (from bid)
- Bid Size

**Note**: Project contact fields NOT shown in Bid Board table (only in Submission panel)

### Edit Column

**Display**: Gear icon button in last column

**Visibility**: Only appears for selected bid row

**Behavior**:
- Click opens Edit Bid modal for that bid
- Uses `stopPropagation` to prevent row selection
- Consistent across all four section tables

### Clickable GC/Builder

**Location**: GC/Builder column in "Not yet won or lost", "Won", and "Started or Complete" tables

**Behavior**: Click customer name to open Customer / GC Builder modal

**Modal Features**:
- Customer details
- All contact information
- **"All bids" section** - Lists all bids for this customer with computed status:
  - Unsent
  - Not yet won or lost
  - Won
  - Started or Complete
  - Lost

**Benefits**: See customer's complete bid history and status at a glance

### Navigation Arrows

**Up Arrow**:
- Location: Next to Edit/settings button in bid row
- Function: Scrolls back to selected-bid summary at top
- Use case: Return to summary after scrolling through long table

**Down Arrow**:
- Location: Near Approval PDF area in selected-bid summary panel
- Function: Scrolls to selected bid's row in correct table section
- Auto-expands section if collapsed
- Use case: Navigate from summary to bid details in table

**Benefits**: Efficient navigation in long submission lists

### Table Columns

**Simplified column headers** (from v2.23+):
- "Bid Date" (was "Bid Due Date" or "Time to/from bid due date")
- "Last Contact" (was "Time since last contact")
- "Start Date" (was "Estimated Job Start Date", Won bids only)
- "Edit" (gear icon column)

### Print and PDF Features

**Location**: Above search bar in Submission & Followup tab

**Components**:
1. Account Manager selector dropdown
2. Print button (opens preview window)
3. PDF button (downloads file)

**Account Manager Options**:
- Individual account managers (shows only their assigned bids)
- "ALL" (shows all bids, grouped by account manager, one page each)
- "UNASSIGNED" (shows bids without account manager)

**Print Preview Window**:
- Opens in new window with print-optimized formatting
- Projects grouped by status:
  - "Not Yet Won or Lost" section
  - "Won" section
- Excludes lost bids from printout

**PDF Format**:
Same formatting as print preview with enhanced features:
- Clickable phone numbers (tel: links for mobile)
- Clickable email addresses (mailto: links)
- Professional formatting for field use

**Content Per Project**:
- Project name and address
- Builder information (indented 10 spaces):
  - Phone (clickable in PDF)
  - Address
  - Email (clickable in PDF)
- Project Contact details:
  - Name
  - Phone (clickable in PDF)
  - Email (clickable in PDF)
- Bid Details:
  - Win/Loss status
  - Bid Date
  - Sent Date
  - Design Drawing Plan Date
  - Bid Value
  - Agreed Value
  - Distance to Office (miles)
  - Notes
- Latest 3 Submission Entries:
  - Contact method
  - Notes
  - Timestamp

**Technical Implementation**:
- `printFollowupSheet()`: Opens print preview window with HTML generation
- `downloadFollowupSheetPdf()`: Generates downloadable PDF using jsPDF library
- Filters bids by account manager and status
- Fetches latest 3 submission entries per project
- Formats contact information with clickable links

**Use Case**:
Account managers can print or download their assigned projects for field reference, with clickable contact information for immediate communication from mobile devices.

---

## RFI Tab

### Purpose
Choose **Draft an RFI** in a robot question to open the prefilled modal on the same sheet.
Save returns to the question with a link to the numbered RFI.
The same record appears in the queue on the human bid.
See [question links](migrations/20261214085313_robot_question_rfi.md).

Generate Request for Information (RFI) documents for bids. RFIs formalize questions or clarifications needed from architects, engineers, or GCs before or during construction.

### Workflow
1. Search and select a bid (same bid list pattern as Cover Letter)
2. Form auto-populates from bid: Bid was submitted date, The bid was submitted to, Company Information
3. User fills: Project Lead Contact, Project Lead Contact Phone/Email, Response request date, Detailed Description, Impact Statement
4. Combined document preview updates live
5. Copy to clipboard or Open in Google Docs (uses same templates as Cover Letter by service type)

### Read-Only Fields (from bid; edit bid to change)
- **Bid was submitted**: From `bid.bid_date_sent`
- **The bid was submitted to**: From `bid.submitted_to` (set in Edit/New Bid modal)
- **Company Information**: Click Plumbing and Electrical (fixed)

### Editable Fields
- **Project Lead Contact**: Contact person (default: current user)
- **Project Lead Contact Phone/Email**: e.g. 512 360 0599
- **Response request date (1 week by default)**: Date picker, default today + 7 days
- **Detailed Description of the Question/Issue**: Textarea with checklist (Exact location, What the issue is, Reference contract documents, Why unclear/conflicting/missing, Proposed solution)
- **Impact Statement**: Textarea with checklist (delay, cost, safety concerns)

### Document Output Format
- Customer and Project blocks (name + address)
- Bid was submitted / The bid was submitted to / Response requested by (grouped with soft/hard returns)
- Question/Issue section
- Impact section
- From block (company, contact, phone/email) at end

### Actions
- **Copy to clipboard**: HTML + plain text
- **Open in Google Docs**: Copies content, opens template copy URL (Plumbing/Electrical/HVAC by service type), title format `ClickRFI_YYMMDD_ProjectName`

---

## Change Order Tab

A working change-order document generator — [`src/components/bids/BidChangeOrderTab.tsx`](../src/components/bids/BidChangeOrderTab.tsx) (787 lines since v2.9557; v2.9544 put the bid's change orders in a list above the form; v2.9503 added cost lines, a contract summary, days and a revised date, and a paper that can be signed), same pattern as RFI / Lien Release:

1. Search and select a bid (project name or GC/Builder)
2. Form auto-populates customer/project/address from the bid; per-bid form drafts kept in `changeOrderFormByBid`, and since v2.9503 in the device's storage per user and bid too (`changeOrderFormDraft.ts`), with **Clear the form** and **Put it back**
3. Combined document preview updates live via `buildChangeOrderHtml` / `buildChangeOrderText` in [`src/lib/bidDocuments/changeOrder.ts`](../src/lib/bidDocuments/changeOrder.ts). Under **Impact on Cost** a live readout (`describeCostImpactReadout`, [`changeOrderBridge.ts`](../src/lib/bidDocuments/changeOrderBridge.ts), v2.2911) says what the typed text will become — "Reads as a net change of $2,450.00 — this becomes the draft's total…", or that the confirm sheet will ask when no single figure parses.
4. Three actions, each captioned with whether it leaves a record (v2.2911, journey-map J16-F1): **Copy to clipboard** (rich HTML via `copyRichHtmlToClipboard`) and **Open in Google Docs** (service-type template copy URL) are *paper copies — nothing is saved*; **Send for signature →** is the only one that creates a record — a confirm sheet (v2.2897) asks for the net change, then inserts a `doc_kind='change_order'` estimate draft with a real `total_cents` and one net-change line (`buildBridgedChangeOrderDraft`; since v2.9503 each priced cost line is a line of the draft and their sum its total, and the one net-change line stands only when no line is priced; since v2.9502 the row is `bridgedChangeOrderRow` in `supabase/functions/_shared/changeOrderBridge.ts`, which the dev seat's `apply_change_order` inserts too), and the CO editor shows the typed cost text above "Impact on cost" (`bridgedCostImpactText`). Since v2.9544 **Create draft** keeps the person on the bid: the list is read again and the draft shows as a row.
5. Since v2.9544 (punch list #491) a bid with a change order opens on **the list** and the form waits behind **+ New change order**: `ContractChangeOrdersCard` (`src/components/changeOrders/`) over the kernel `contractChangeOrders` (`src/lib/changeOrders/contractChangeOrders.ts`), the rows read whole by `loadBidChangeOrders` (`changeOrderContractIo.ts`). The card draws the sum, then the rows under **Needs you**, **Waiting on the customer** and **Done** (folded), each with its path of five steps and one next press: **Finish and send** and **Put on job** open the change order's page (the second with `?createJob=1`), **Remind** mails the stored letter again (`postSendEstimate`, mode `remail`), **Write it again** fills the form from a declined row (`changeOrderWriteAgain.ts`) and **Keep writing** opens a form kept on the device, which shows as a row while the form is folded. A press on the path opens `ChangeOrderStatusWindow`, whose foot offers **Copy & open Google Doc** built from the saved row (`changeOrderGoogleDoc.ts`). Since v2.9624 the heading's count is every row the bands under it list, a form kept on the device included (`list.lines.length`, where `savedCount` still means saved rows), and that copy prints what the form's copy prints: *Date issued*, *Contract Summary* and *Terms*, their words from the form's own builder (`bidDocuments/changeOrder.ts`).
6. Since v2.9546 the change order's page in Estimates names this bid back: a *This contract* strip (`ChangeOrderContractStrip`, read by `loadChangeOrderContract`) with a door to this tab (`/bids?tab=change-order&bidId=…`), the same sum drawn by `ContractSum`, a chip for each change order on the bid, and **Copy & open Google Doc** built from the saved row.
7. Since v2.9550 a signed row's **Put on job** goes in one press when the bid has exactly one job: the tab reads the bid's jobs (`loadBidJobs`), the kernel carries the job's words on the signed line (`jobWords`, *not on JP… yet*), the press reads **Put on job JP…**, and a confirm (`putOnJobConfirmWords`: the lines that join Specific Work and what the job price moves by) calls `putChangeOrderOnJob`, the function `apply_estimate_to_job`. With no job or several, the press still opens the change order's page with `?createJob=1`. A change order with no bid is put on one from its own page (**Put it on a bid**, `PutOnBidSearch`), never from this tab.
8. Since v2.9557 the tab reads where each change order on a job stands with its bill (`loadChangeOrderBilling` over `changeOrderIdsOnJob`, with the rows) and hands it to the kernel as `billing`. A row on the job and not on a sent bill moves to **Needs you**: **Bill it** opens the job on its Bill tab with the change order's open lines ticked (`useOpenJobOnBill`, `pickLineIds`), and the list is read again when the job is saved. A billed row reads *Billed on bill N* under **Done** with a quiet door to the bill. The read is soft: when it fails the rows say nothing about a bill.

---

## Lien Release Tab

### Purpose
A lien waiver while the work is still a bid (a GC sometimes asks). Since v2.5893 the tab draws the Release of Lien window's own four Texas Property Code § 53.284 forms, conditional or unconditional, progress or final, from [`lienWaiverRelease.ts`](../src/lib/jobsDocuments/lienWaiverRelease.ts); the old invoice-wrapper document (invoice fields, payment terms, Open in Google Docs) is retired. The bid-scoped rules live in [`bidLienWaiver.ts`](../src/lib/bids/bidLienWaiver.ts); the component is [`BidLienReleaseTab.tsx`](../src/components/bids/BidLienReleaseTab.tsx). Guide *make a lien waiver from a bid*.

### Workflow
1. Pick the bid (the same list as RFI and Change Order). The boxes fill from it: the GC (else the customer) as the payor, the bid's agreed value (else its number) as the amount, the name and address as the project, today as both dates (`bidLienWaiverPrefill`).
2. The two switches pick the form; every route into Unconditional asks the window's warning (`UNCONDITIONAL_WAIVER_WARNING`, *Stay conditional* changes nothing).
3. The page beside the boxes redraws as they change (`TradeWaiverPaperView`).
4. **Copy for email**, **Print** and **Download PDF**. A print files a `bid_lien_waiver` sent copy on the bid (docs/SENT_COPIES.md).
5. An unconditional form's outputs hold for everyone but dev, master and controller (`BID_LIEN_WAIVER_SENDER_ROLES`); the hold says it goes out only over a leader's signature.

### The waiver recorded on the bid (v2.5958)
Every paper that goes out is a `job_lien_releases` row with `bid_id` and no job (migration `20261027020000`; a waiver has exactly one home, `job_lien_releases_job_or_bid_check`), minted `issued` with the boxes as they print (`bidLienReleaseInsert`, `mintBidLienRelease` in [`bidLienReleaseIo.ts`](../src/lib/bids/bidLienReleaseIo.ts)), once per paper (`bidLienReleaseForPaper`: the same form and every printed box). A print or a copy stamps it sent. **Already on this bid** under the outputs lists the live rows, newest first, each a chip saying where it stands (*Conditional · progress — $30,400 · sent Oct 1*, `bidLienReleaseChip`); a chip loads its paper back on the page. The office's policies cover every row; an estimator reads, makes and updates a bid's waivers only, and `job_lien_releases_estimator_guard` holds his row to the paper he made, unsigned, but for the leader's code. Any other role's output still goes out, unrecorded. A bid's waiver writes no job activity event.

### Sign with his code (v2.5958, board 3)
For a held assistant or estimator (`bidLienWaiverCodeDoorShown`), the hold gains a white card: the leader's initials, *Malachi is with you?*, **Sign with his code** and *Ask him to send it himself ›* (which says he sends it from this tab signed in as himself). The leader is the one the Signed by box names, else the company signer from Settings → Jobs, bills and liens, else the first leader (`bidLienWaiverLeader`). The press records the paper with him under the line and opens the sign window in code-only mode (`LienReleaseSignModal` with `codeOnly`, titled *Bid B482*): the leader types his code, `sign_lien_release_with_code` checks it (it admits an estimator on a bid's waiver only) and stamps the row signed in mode `code` on this screen, and his phone hears it (`notify-lien-approval` `waiver_code_used`). The paper then opens signed: the outputs carry his cursive name and the signature record, since v2.5987 the tab's page writes his name in the cursive face above the rule too (`TradeWaiverPaperView` `typedName`), and the page's foot reads the record instead of *Waits for his ink or his code*.

---

## Bid history

Punch list #73 (its card retired 2026-11-01; the fragments [v2.4598](recent-features/v2.4598.md) to [v2.5863](recent-features/v2.5863.md) carry the record). **The ledger** `bid_changes` (v2.4598): one row per insert, real change or delete on the tables that hold what people type on a bid (`bid_changes_tables()`, eighteen since v2.4864), written by one trigger, `record_bid_change()`, so no save path can miss it. Each row holds the row's name at write time, its bid, version and count row, the changed columns' old and new values, the author, and the request's `x-bid-action` tag with whether the write was the app's own (v2.4736, `bidActionHeader.ts`). A write the page makes with no press carries one of the app's own tags, since the day list counts an untagged change as the person's: `open-setup` (v2.9504) is the Default takeoff book saved onto a bid and the labor estimate minted on a first open, and neither is made on a robot's copy someone else opens (`openSetupWrites.ts`). Kept three years, then purged (`purge-bid-changes`).

**The reader** (v2.4948; paged since v2.4963): `list_bid_history(p_bid_id)` (SECURITY INVOKER, a total order, read 1,000 rows a page with *Show older changes*; `latest_bid_cell_history` is read whole, page by page) returns the ledger for the bid and every bid adopted into it, each row with its bid number, plus the delete archive's removed rows the ledger lacks. Under the archive's own rule those reach a dev only; since v2.5079 the window also reads the bid's own removed rows for its editors (`list_bid_removed_rows`, under Put back below). The kernel `bidHistory.ts` groups rows into actions (same bid, author, tag and source, five seconds apart at most) and words them. A **History** button after the mark controls on every bid tab's title (`BidHistoryDoor`) opens a window (`BidHistoryWindow`): actions newest first under each day, each opening to its rows, with tab and person chips and a search. Edit Bid changes show `BID_HISTORY_DEFAULT_BID_COLUMNS` and count the rest. Since v2.9288 (punch list #469, step 5) the chip row ends with **On the clock** when the bid has a kept day: `loadBidOnTheClock` in `loadBidHistory.ts` reads `bid_day_entries` by `bid_id`, kept rows only, under the row policies (wider since `bid_day_entries_select_by_bid`, v2.9287), and the kernel `bidOnTheClock.ts` writes one line a person a day, with what was done and a size from five minutes up, no hours and no time of day.

**Past values** (v2.4952): a switch beside the History button (`useBidHistoryCellsSwitch`, per device) shows each typed cell's earlier values under it on Pricing (price), Counts (count), Takeoffs (quantity, unit price) and Labor (stage hours). `BidCellHistoryProvider` in `Bids.tsx` reads `latest_bid_cell_history(p_bid_id)` (SECURITY INVOKER, the ledger only) once for the bid on screen while it is on: each cell's two newest earlier values and count of changes, keyed as the tabs find their cells, and each removed row's last value by name. `BidCellPast` draws them (`bidCellHistory.ts`); a row with no past borrows its name's, so a re-imported fixture shows the old row's value. Since v2.5012 the Labor view's *rows need hours* list draws `BidCellPast` too (`laborCellKeys`), so a row whose hours were cleared still shows what they were. *+N more* opens the window searched on the row.

**Put back** (v2.4954): each changed value of the open bid in the window has **Put back**, which calls `put_back_bid_change(p_change_id, p_column)` (SECURITY INVOKER: the write runs under the caller's own policies, so only someone who can edit the bid can). It writes the column's old value from the ledger row, tags the request `put-back` for the trigger, and returns the value before and after. Changed values only, on the bid itself (not an adopted bid's rows). The window reads again, says *Lav-1 price is $9,800 again.* under the line, and sends `BID_HISTORY_PUT_BACK_EVENT`: `Bids.tsx` reads the open bid again (`refreshAfterCountsChange`, the pricing loads, `loadBids` for an Edit Bid value) and Past values re-reads. A put back on the bid's row or a version's ★ can move the book the bid prices from, so the pricing engine re-runs its whole resolve instead of reloading the old book (`bidPutBackMovesBookPick`, v2.5130). Kernel `bidHistoryPutBack.ts`. **A removed row** (v2.5079, migration `20261010017000`): for someone `can_edit_bid` admits, the window reads `list_bid_removed_rows` and lays the rows over the history (`mergeBidRemovedRows`). A removal the ledger holds gains Put back by its archive row, paired on table, row and transaction time. One from before the ledger joins as an archive line. Put back calls `restore_bid_removed_row`, which brings the row back with the rows of the same delete that hang on it (a count row's prices, part lines and ticks), parents first, tagged `put-back`. A row whose count row was removed in the same action waits for that count row's Put back. **Undo a whole action** (v2.5098, no migration): for someone `can_edit_bid` admits, an action has **Undo** beside its time, unless it is one line with its own Put back. One press takes the action back, newest change first (`bidUndoPlan` / `runBidUndo` in `bidHistoryUndo.ts`). A changed value goes back through `put_back_bid_change` with no column, so every column the change touched. A removed row comes back through `restore_bid_removed_row`: a row of the same delete that hangs on a removed count row, version or estimate rides with it, parents first. A row the action added is removed from the client by id under the presser's own policies, tagged `put-back` (`removeBidAddedRows`), only from the tables the delete archive keeps (`BID_UNDO_REMOVABLE_TABLES`), so an undone import's rows land in the archive and each one's Put back brings it back. An added count row takes what the action hung on it. The app's own later writes (book picks minted for new rows, the labor sync) do not count against it, since the app makes them again. An action no person made (no author and no app tag, such as a server job's removal; the window names it *the app*) is off too, with *Undo is off. No person made this change.* (v2.5132). Undo is off, with the reason under the line, when an added count row carries work the ledger never sees (submittal ticks or items, rows hidden from the pricing page, By Stage picks: `BID_UNDO_UNSEEN_TABLES`, read before Undo is offered and again on the press), when the action added rows Undo cannot remove (schedule lines, a version, an estimate), removed a schedule line, changed a row removed since, removed a row the archive no longer holds, or when a person's later change hangs on a row it added (the line names them). A refused step is said at the top in the function's own words and the rest still run. The ledger captions an Undo's removals *Removed 23 count rows with Undo*.

**The owner's calls** (2026-10-08): every estimator sees every change; three years, then purge; anyone who can edit the bid may Put back (PR 4); the builder picks the default columns; the history follows an adopt. And 2026-10-09: a bid's editors see the bid's own removed rows and put them back (PR 5, v2.5079); Undo a whole action, removing the rows an action added from the client so they land in the archive (PR 6, v2.5098, PUNCHLIST's call).

## Database Schema

### Core Bids Table

```sql
bids:
  id (uuid, PK)
  project_name (text, required)
  project_id (uuid, FK → projects ON DELETE SET NULL, nullable) -- optional link to a Project
  development_id (uuid, FK → developments ON DELETE SET NULL, nullable) -- the development the bid sits in (v2.6019, punch list #208)
  address (text, nullable)
  customer_id (uuid, FK → customers, nullable)
  gc_builder_id (uuid, FK → bids_gc_builders, nullable) -- Legacy
  estimator_id (uuid, FK → users, nullable)
  account_manager_id (uuid, FK → users, nullable)
  service_type_id (uuid, FK → service_types, required) -- Trade category
  bid_number (text, default '')
  bid_due_date (date, nullable)
  bid_due_time (time, nullable) -- 20260713153000
  bid_date_sent (date, nullable) -- + bid_date_sent_attested_*/ack_* audit columns
  outcome (text, nullable) -- 'won', 'lost', 'started_or_complete'
  loss_reason (text, nullable)
  bid_value (numeric(14,2), nullable)
  agreed_value (numeric(14,2), nullable)
  profit (numeric(14,2), nullable)
  estimated_job_start_date (date, nullable)
  distance_from_office (text, nullable) -- Miles, free text
  materials_model (text, required, default 'rough') -- always 'rough' since v2.4405 (By Stage retired v2.4389; the 151 old 'exact' flags were flipped); the CHECK still allows 'exact'
  include_payment_schedule (boolean, default false) -- 20260702120000
  bid_review (jsonb, nullable) -- 20261229051942
  working_board_archived_at (timestamptz, nullable) -- 20260511015410
  working_board_archived_by (uuid, nullable)
  last_contact (timestamptz, nullable)
  notes (text, nullable)

  -- Project contact fields (per bid)
  gc_contact_name (text, nullable)
  gc_contact_phone (text, nullable)
  gc_contact_email (text, nullable)

  -- Submission tracking
  submitted_to (text, nullable) -- Name, phone, email of architect/engineer or via GC
  bid_submission_link (text, nullable)

  -- Book / version selections
  selected_takeoff_book_version_id (uuid, FK → takeoff_book_versions, nullable)
  selected_labor_book_version_id (uuid, FK → labor_book_versions, nullable)
  selected_price_book_version_id (uuid, FK → price_book_versions, nullable)
  selected_bid_version_id (uuid, FK → bid_versions, nullable) -- 20260610170000

  created_by (uuid, required)
  created_at (timestamptz)
  updated_at (timestamptz) -- Auto-updated via trigger
```

(Authoritative shape: `supabase/migrations/20250101000000_baseline.sql` + later `ALTER`s.)

### Count Rows

```sql
bids_count_rows:
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  fixture (text, required) -- Free-text fixture/tie-in name
  count (numeric(12,2), required, default 0, CHECK count >= 0)
  page (text, nullable) -- Plan page reference
  group_tag (text, nullable) -- Optional group/tag
  sequence_order (integer, default 0)
  created_at (timestamptz)
```

### Cost Estimates

```sql
cost_estimates:
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE, unique)
  labor_rate (numeric(10,2), nullable)
  driving_cost_rate (numeric(10,2), default 0.70)
  hours_per_trip (numeric(10,2), default 2.0)
  created_at (timestamptz)
  updated_at (timestamptz)
```

### Cost Estimate Labor Rows

```sql
cost_estimate_labor_rows:
  id (uuid, PK)
  cost_estimate_id (uuid, FK → cost_estimates ON DELETE CASCADE)
  fixture_name (text, required)
  rough_in_hrs (numeric(10,2), default 0)
  top_out_hrs (numeric(10,2), default 0)
  trim_set_hrs (numeric(10,2), default 0)
  sequence_order (integer)
  created_at (timestamptz)

cost_estimate_labor_rows_unmatched:   -- v2.4864: rows the Labor sync set aside, out of every total
  id, cost_estimate_id (FK → cost_estimates ON DELETE CASCADE), fixture, count,
  the three hours, is_fixed, kind, unit, source, source_note (as the labor row had them),
  labor_row_id (the row it came from, no FK), parked_at
```

### Takeoff Book Tables

```sql
takeoff_book_versions:
  id (uuid, PK)
  name (text, required)
  created_at (timestamptz)

takeoff_book_entries:
  id (uuid, PK)
  version_id (uuid, FK → takeoff_book_versions ON DELETE CASCADE)
  fixture_name (text, required)
  alias_names (text[], nullable) -- Array of alternative names
  sequence_order (integer)
  created_at (timestamptz)
  UNIQUE (version_id, fixture_name)

takeoff_book_entry_items:
  id (uuid, PK)
  entry_id (uuid, FK → takeoff_book_entries ON DELETE CASCADE)
  template_id (uuid, FK → material_templates ON DELETE CASCADE)
  stage (text, required) -- 'Rough In', 'Top Out', 'Trim Set'
  created_at (timestamptz)
```

### Labor Book Tables

```sql
labor_book_versions:
  id (uuid, PK)
  name (text, required)
  created_at (timestamptz)

labor_book_entries:
  id (uuid, PK)
  version_id (uuid, FK → labor_book_versions ON DELETE CASCADE)
  fixture_type_id (uuid, FK → fixture_types, required)
  alias_names (text[], default '{}')
  rough_in_hrs (numeric(8,2), default 0)
  top_out_hrs (numeric(8,2), default 0)
  trim_set_hrs (numeric(8,2), default 0)
  sequence_order (integer, default 0)
  created_at (timestamptz)
```

### Price Book Tables

```sql
price_book_versions:
  id (uuid, PK)
  name (text, required)
  service_type_id (uuid, FK → service_types, required)
  bid_id (uuid, FK → bids ON DELETE CASCADE, nullable) -- NULL = template; set = bid-owned Pricing (20260610120000)
  source_version_id (uuid, FK → price_book_versions, nullable)
  include_in_submission (boolean, default true)
  sort_order (int, default 0)
  bid_version_id (uuid, FK → bid_versions, nullable) -- 20260610170000
  created_at (timestamptz)

price_book_entries:
  id (uuid, PK)
  version_id (uuid, FK → price_book_versions ON DELETE CASCADE)
  fixture_type_id (uuid, FK → fixture_types, required)
  rough_in_price (numeric(14,2), default 0)
  top_out_price (numeric(14,2), default 0)
  trim_set_price (numeric(14,2), default 0)
  total_price (numeric(14,2), default 0)
  sequence_order (integer, default 0)
  created_at (timestamptz)

bid_versions: -- 20260610170000; RPCs in 20260610180000/190000
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  name (text, required)
  sort_order (int, default 0)
  include_in_submission (boolean, default true)
  source_bid_version_id (uuid, FK → bid_versions, nullable)
  created_at (timestamptz)

bid_pricing_user_prefs: -- 20260618120000; per-user remembered price-book template
  user_id (uuid, PK part, FK → users ON DELETE CASCADE)
  service_type_id (uuid, PK part, FK → service_types ON DELETE CASCADE)
  last_price_book_version_id (uuid, FK → price_book_versions ON DELETE SET NULL)
  updated_at (timestamptz)

bid_pricing_assignments:
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  count_row_id (uuid, FK → bids_count_rows ON DELETE CASCADE)
  price_book_entry_id (uuid, FK → price_book_entries ON DELETE CASCADE)
  price_book_version_id (uuid, FK → price_book_versions ON DELETE CASCADE)
  is_fixed_price (boolean, default false) -- When true, revenue = price (ignores count)
  unit_price_override (numeric, nullable)
  created_at (timestamptz)
  UNIQUE (bid_id, count_row_id)
```

### Bid GC Recipients

```sql
bid_gc_recipients: -- 20260821230000; v2.1994
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  customer_id (uuid, FK → customers ON DELETE CASCADE)
  source (text, CHECK 'manual' | 'version', default 'manual')
  added_by (uuid, FK → users ON DELETE SET NULL)
  added_at (timestamptz)
  UNIQUE (bid_id, customer_id)
```

Every GC a bid was sent to beyond the bid-level `customer_id` (the primary GC is implied, never duplicated). `manual` rows come from the Edit Bid **Also sent to** row and, since v2.5679, the Cover Letter's **+ GC** on its **Addressed to** row (`coverLetterAddressees.ts`: the bid's GC, then each recorded rider with no packet of its own; the row draws on a single-GC bid too since v2.9862, so **+ GC** is there before any rider is; a shared chip re-addresses the preview, Print, Copy and the Google-Docs copy while the bid room folds, and since v2.5685 **Print N letters · one per GC** prints the bid GC's copy then each rider's, `buildAddressedCopiesDocument`); `version` rows sync from `bid_versions.customer_id` overrides (backfilled at migration time). Feeds the Followup lenses' per-GC queue expansion and the Bid Board **+N GCs** chip (v2.1995). RLS mirrors `bid_payment_schedule_rows`.

Changing WHO the bid's GC is goes through the **`promote_bid_gc` RPC** (v2.5682, migration `20261020100000`): Edit Bid's × on the ★ card, "make bid's GC" on alternate cards, and the change ▸ pick all call it. It atomically re-keys the departing GC's sent versions, `bid_gcs` row and rooms to its explicit key (unsent drafts stay the bid's), makes the stepping-up GC's rows the NULL-keyed ones, fixes this table up, and writes a method-less handoff note — a bare `bids.customer_id` swap re-badges the old GC's history onto the new one and is no longer written by the client.

### Per-GC bid state (bid_gcs)

```sql
bid_gcs: -- 20260828050000; v2.2416 (Per-GC Phase 4)
  id (uuid, PK)
  bid_id (uuid, FK → bids ON DELETE CASCADE)
  customer_id (uuid, FK → customers ON DELETE CASCADE, NULL = the bid's own GC)
  due_date (date) / due_time (time)
  submitted_to_name / submitted_to_phone / submitted_to_email (text)
  itb_links (jsonb, default '[]')
  created_at / updated_at / created_by
  UNIQUE (bid_id, COALESCE(customer_id, zero-uuid)) -- expression index
```

Per-GC STATE (not derivable): due date/time, submitted-to, ITB links — a GC with three
versions has ONE due date. Rows created lazily by `BidGcDetailsEditor` under each GC card in
Edit Bid. `recompute_bid_due(bid_id)` derives `bids.bid_due_date`/`bid_due_time` = earliest
due among packets with NO send (fallback: earliest due overall; bids with no per-GC dues stay
hand-set), fired by triggers on `bid_gcs` AND `bid_version_sends`. Kernel
[`bidGcDetails.ts`](../src/lib/bids/bidGcDetails.ts). RLS mirrors `bid_version_sends`
(`can_access_bid_for_pricing`). `bids.submitted_to` / `bids.itb_links` remain as legacy
bid-level fields (plan Open Q #2 covers their retirement).

### Team Labor for Bids (people_crew_bids)

```sql
people_crew_bids:
  work_date (date, PK)
  person_name (text, PK)
  person_id (uuid, FK → people, nullable)
  crew_lead_person_name (text, nullable, DEPRECATED — always NULL after v2.538 freeze)
  bid_assignments (jsonb) -- [{ bid_id: uuid, pct: number }], sum to 100
```

- Synced from approved `clock_sessions` with `bid_id` via `sync_crew_bids_from_clock(p_person_name, p_work_date)`. After **v2.538** the RPC always rewrites `bid_assignments` (no more "skip if `crew_lead_person_name` is set" branch); see `MIGRATIONS.md` `20260516162434` + `20260516154601` and `GLOSSARY.md` **Crew lead inheritance (deprecated)**.
- **RPC**: `get_bids_by_ids(p_bid_ids uuid[])` returns `id`, `bid_number`, `project_name`, `address` for given bid IDs (SECURITY DEFINER).
- Bids Pricing cost breakdown shows "Team Labor (clocked)" when users have clocked in with a bid.

### Row Level Security

All book tables (Takeoff, Labor, Price) have RLS policies allowing:
- **dev**: Full CRUD
- **master_technician**: Full CRUD
- **assistant**: Full CRUD
- **estimator**: Full CRUD

Bids table access:
- **dev**: Full CRUD
- **master_technician**: Full CRUD
- **assistant**: Read/Write (limited to accessible customers)
- **estimator**: Full CRUD

---

### Submittals tables (v2.3460 · v2.3464 · v2.3465 · v2.4083 · v2.4107)
- `bid_specified_products` — one row per (bid, tag): the schedule's `manufacturer · model · description`, `fixture` (the count-row name it maps to), `source` (`pasted · robot · typed`), `confirmed_by/at`. UNIQUE (bid_id, tag).
- `bid_quote_lines` + `alternate_reason_kind` · `alternate_reason_note` · `lead_time_days` · `availability` · `product_status_override` — the estimator's answer at the pick, written to every line of the picked cell.
- `bid_submittals` — one revision per (bid, `rev_number`): `status` (`draft · shared · reviewed · superseded`), `title`, `note`, `package_path`, `source_files` jsonb (the dropped vendor PDFs), `shared_at/by`, `job_ledger_id`.
- `bid_submittal_items` — one row per tag on a revision: specified × submitted, `status` (v2.4107 adds `proposed`: built from the takeoff with no schedule to compare against), `reason_kind/note`, `lead_time_days`, `sheet_file` + `sheet_pages[]` + `sheet_source`, `carried_from_item_id`, `source_count_row_id` (v2.4107, the takeoff fixture the row came from; SET NULL on delete), the reviewer's `review_decision/note`, name, email, time; on a design change, whose call it is and the sign-off (`call_by`, `signoff_name`, `signoff_on`, `signoff_via`, v2.5023), printed in the room by `designCallLine` and carried to the next revision by `designCallCarry`.
- `bid_submittal_item_parts` (v2.4319, `20261001200000`) — a row's parts: label, maker, model, quantity per fixture, `on_submittal` (false = order only), source (takeoff line + assembly item + assembly name, the house's file, by hand), `priced_label`, house, lead time, stage, sheet pages, the reviewer's call, `procure_key` (follows the part across revisions), `carried_from_part_id`. Kernel [`itemParts.ts`](../src/lib/submittals/itemParts.ts) — the row's `submitted_label` / house / lead time are the roll-up (`rollUpFromParts`); reads in `itemPartsIo.ts`.
- `bid_submittal_takeoff_choices` (v2.4107, `20260929015024`) — per bid and takeoff count row, the estimator's tick in **Choose from the takeoff** ([`SubmittalTakeoffPicker.tsx`](../src/components/bids/SubmittalTakeoffPicker.tsx); kernel [`takeoffCandidates.ts`](../src/lib/submittals/takeoffCandidates.ts) reads the tags off the fixture name, picks the product line under each fixture and groups fixtures & equipment / no part yet / pipe & allowances; reads in `takeoffCandidatesIo.ts`). Upserted on Build / Add; the × on a draft row asks *Order only* (`order_only = true`, the row stays as `bid_submittal_items.order_only`) or *Left out* (`ticked = false`, the row is deleted), v2.4436. v2.4292 (`20261001151153_submittal_takeoff_product_pieces`) adds `product_line_ids uuid[]`: the part lines that make the row's product. The product is the fixture's pieces joined with " + " in takeoff order (`productPiecesOf` → `defaultProductKeys` → `productFromPieces`); trim is read off the part's NAME (`TRIM_NAME`: stops, supplies, P-traps, flanges, escutcheons, grid drains, wax, bolts) and starts order only (v2.4319: every piece is bought; `product_line_ids` are the pieces the GC sees); the picker's chips switch pieces (`withProductKeys`). v2.4319: an assembly line opens into the parts inside it (`expandAssembly` over `loadAssemblyContents`, nested and multiplied through); its pieces are keyed by assembly item id. Replaces the one-line pick, which named BP375's LAV2 angle stop (part type "Sink") and the WC/UR flush valves (priciest line). v2.4118 (`20260929033559`) adds `split`: one submittal row per tag the fixture name spells out (`tagsFromFixtureName`: *WC 1&2* → WC-1, WC-2), set by the picker's Split switch or by **Split** on a draft row (`rowSplitTags` reads a row's tag the same way); `candidateToItemInserts` writes the rows; the procurement log reads *counted with* on rows sharing a `source_count_row_id` and `tagMatchesFixture` finds their stage through the name's tags.
- `bid_submittal_rooms` · `bid_submittal_people` · `bid_submittal_events` (v2.3485) — the review room per bid, the people on it (role, may_decide, a personal token, how they arrived), the trail; `bid_submittal_items.reviewed_by_person_id`.
- `bid_procurement_items` · `bid_procurement_updates` (v2.4083, `20260928204228`) — the procurement log under the rows on the newest revision (the strip's eighth pill, **Procure**): per tag — or per part (v2.4327, `part_key` = the part's `procure_key`, `20261001223000`) — (or a hand row) the ordered date, PO, the house's expected date, delivered, note; and each update sent (the snapshot, the changes since the one before, the line, who / to whom). Released = the room's approval, required = the job's stage window through the takeoff's stage, expected = ordered + lead time — derived in [`procurementLog.ts`](../src/lib/submittals/procurementLog.ts), never stored; panel [`SubmittalProcurementPanel.tsx`](../src/components/bids/SubmittalProcurementPanel.tsx); [bulk saves](../src/lib/submittals/procurementMarkIo.ts) confirm each line and retry unfinished lines only, with an optional purchase order link beside the supplier reference for selected lines or a group (v2.9764); the GC's room shows a Procurement card from the same kernel (v2.4087, `get-submittal-room` → `procurement`).
- Bucket `bid-submittals` (private): `<bid_id>/<submittal_id>/<index>.pdf`, `package-rev<N>.pdf`. RLS and the bucket policies: the pricing-side roles on bids `can_access_bid_for_pricing` admits (`ACCESS_CONTROL.md` → Submittals).

## Integration with Materials

### Purchase Order Creation

**From Takeoff Tab**:
1. User maps counts to templates
2. Clicks "Create PO" or "Add to PO"
3. System expands templates using `expandTemplate()` utility:
   - Handles nested templates recursively
   - Calculates quantities: Count × Template Qty × Part Qty
   - Tags items with `from_template` flag
4. Creates or updates PO in Materials system
5. Navigates to Materials page with PO open

**Utility Functions** (`src/lib/materialPOUtils.ts`):
- `expandTemplate(templateId, quantity)`: Recursively expands nested templates
- `addExpandedPartsToPO(poId, parts)`: Add parts to existing PO

### Linking POs to the Cost Estimate

**In the Labor tab**:
- User can link up to 3 POs per stage:
  - Rough In PO
  - Top Out PO
  - Trim Set PO
- Material costs pulled from linked POs
- Updates automatically when PO finalized

### Workflow Integration

**From Materials to Workflow**:
- Finalized POs can be added to workflow line items
- Links purchase to specific project stage
- "Go to Projects" button in PO view navigates to associated project workflow
- Line item shows "View PO" button when linked

**Benefits**:
- Seamless flow from estimation to purchasing to project tracking
- Single source of truth for material costs
- Audit trail from bid to completion

---

## Related Documentation

- [PROJECT_DOCUMENTATION.md](./PROJECT_DOCUMENTATION.md) - Overall architecture and database schema
- [RECENT_FEATURES.md](./RECENT_FEATURES.md) - Latest updates and feature additions
- [Materials documentation](./PROJECT_DOCUMENTATION.md#materials-management-tables) - Materials system details
- [Workflow documentation](./WORKFLOW_FEATURES.md) - Project workflow and line items

---

## Future Enhancements

### Planned Features
- Bid comparison reports (compare multiple bids side-by-side)
- Historical pricing analysis (track price trends over time) — materials started v2.4391: *What your materials cost* on Materials → Parts Book
- Automated bid reminders (notify when follow-up needed)
- Template suggestions (AI-powered template recommendations)
- Bid performance metrics (win rate, average margin, etc.)

### Integration Opportunities
- QuickBooks export (send won bids to accounting)
- Email integration (send cover letters directly to customers)
- Calendar integration (sync bid due dates and start dates)
- Document generation (PDF proposals with company branding)

## The Day book reads the bid tables (v2.3727)

People → Review → Day book (`docs/recent-features/v2.3542.md`) lists what each estimator got done per day from the actor-stamped bid records: `bid_version_sends` (a bid sent, valued at the send), the human touches on `bid_pricing_assignments` (priced), `bid_best_efforts`, `bid_rfqs` + `bid_quotes` (asked, quotes in), `bid_audit_notes` with a `digest_outcome` (a verdict), `twin_questions` answered, `bids_submission_entries` with a `contact_method` (a human follow-up). For one picked person it computes the estimating strip server-side in `get_day_book_payload` — the `hitRateByValue` rule from `bidCostToWin.ts`, the `classifyPulseOutcome` outcomes, the `submissionFollowupStale` 7-day threshold — against the person's own previous window; nothing on the tab compares two estimators. `bids_count_rows` and the loss reason carry no actor and are not day lines. Bids had a tab of its own for it from v2.3735 until v2.9833. An old `/bids?tab=day-book` link opens People → Review → Day book on the same week and person (`dayBookHrefFromBids`), and **Estimators** carries a link to it, both for whoever `canOpenDayBook` admits (dev · controller).

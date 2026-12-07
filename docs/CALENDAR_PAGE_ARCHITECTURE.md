# Calendar Page Architecture Map

---
file: docs/CALENDAR_PAGE_ARCHITECTURE.md
type: Architecture Map / Decomposition
purpose: Step-0 map for the Calendar.tsx decomposition (per PAGE_DECOMPOSITION_PLAYBOOK.md) — inventory what every region of the 2,235-line src/pages/Calendar.tsx touches (state, effects, loaders, render helpers, tables, coupling, test coverage) so extraction can start without re-deriving the strategy. Sections — What this surface is; Master summary table; Per-region dossiers; Shared substrate; Stage-A inventory; Recommended extraction order; Hazards.
covers:
  - src/pages/Calendar.tsx
mapped_at: 8cf3d38837
audience: Developers, AI Agents
last_updated: 2026-12-07
---

> **Line numbers are exact as of `8cf3d38837`** (from the `npm run map -- src/pages/Calendar.tsx` fact sheet) and rot with the next edit — search the symbol named beside each range; the range is only a hint. Re-run `npm run map` before trusting one.

## What this surface is

| File | Lines | Components | useState | Effects | useMemo | useCallback | useRef | Custom hooks | Handlers / inner fns | Last commit | Commits / 90 d |
|---|---|---|---|---|---|---|---|---|---|---|---|
| [`src/pages/Calendar.tsx`](../src/pages/Calendar.tsx) | 2,235 | 1 (+12 module fns) | 25 | 6 | 1 | 0 | 1 | 6 | 23 | 2026-12-07 `9919a34d66` | 11 |

[`src/pages/Calendar.tsx`](../src/pages/Calendar.tsx) is the **personal** month calendar at `/calendar` (`App.tsx` 524, lazy import at 31, no `ErrorBoundary` wrapper; `App.tsx` is the only importer). The signed-in user sees their own world on one month grid: workflow stages assigned to them by name, bid due dates (office + estimators), their prospect callbacks, and, per toggle, their salaried workday / time off, no-call-no-show marks, recorded clock time and planned dispatch blocks. Above the grid sits a **My Day** card (scrub day by day through planned work); below it an **Upcoming** list. Every role reaches it (`layoutRouteAccess.ts` lists `/calendar` for subcontractor, primary, superintendent and estimator; office roles are unrestricted); nav entries: `Layout.tsx` 2156 gear menu, `phoneDock.ts` 113, links from `DashboardMyScheduleSection.tsx` 371 and `ProspectsFollowUpTab.tsx` 652. It is **not** a dispatch surface — roles in `CAN_VIEW_SCHEDULE_DISPATCH_ROLES` get a one-line pointer to `/schedule-dispatch` (1082–1089).

- **Props / parent contract:** none — a route page. Context in: `useAuth` (258: `user`, `role`), `useLedgerPrefixMap` (259, J#/B# prefixes for session chips), `useMatchMedia(CALENDAR_MOBILE_CHROME_MQ = '(max-width: 640px)')` (260), `useJobDetailModal` (317, planned chips open Job Detail in place), `useEscapeKey` (273, Escape closes the day modal, v2.9453), `useJobsLockedInLists` (297, a job the viewer still owes a paper on loses its name and note on a planned chip, v2.7652).
- **Module scope 50–255:** 10 type aliases (50–108), 6 constants (`CALENDAR_PLAN_CHIP_CAP` 52, `CALENDAR_MOBILE_CHROME_MQ` 55, four `CALENDAR_DAY_*` colors 122–127 — `ACCENT`, `HOVER_BG`, and since v2.5981 the numerals as theme tokens, `NUMERAL` `var(--text-blue-700)` and `NUMERAL_OTHER_MONTH` `var(--text-muted)`), 12 pure helpers (110–255) — all inline, none tested; `formatDateKey`, `getDaysInMonth` and `getVisibleGridDateRange` left for [`lib/calendarMonthGrid.ts`](../src/lib/calendarMonthGrid.ts) in v2.3840 (5 tests) and are imported at 37.
- **`Calendar()` 257–2235 (1,979 lines):** 25 `useState` (263–316), 6 effects (322–552), 1 memo (`plannedByWorkDate` 298–305), 1 ref (`phoneDayListRef` 276), 0 callbacks, 23 inner functions (554–1078: 4 loaders, 7 per-date selectors/builders, 3 month-nav handlers, 4 `render*` JSX helpers, 1 formatter, and the phone's four, `phoneWorkdayOf`, `phoneDayCounts`, `phoneDayRows` and `pickPhoneDay`, 1009–1078). Two early returns (988 loading, **989 error — replaces the whole page**), then render-scope derivations 991–1006 (`days`, `visibleDays`, `dayHeaders`, `gridColumns`, `monthName`, `centralNow`, `todayKey`, `isCurrentMonth`) and the phone's `phoneShownDay` / `phoneShownKey` 1070–1073.
- **Render 1080–2234 (1,155 lines).** Monster blocks: the `!loading` fragment 1096–2213 (1,118) containing the **month grid / day cell map 1167–1671 (505)**, the **inline day modal 1705–2052 (348)**, the **Upcoming section 2054–2211 (158)** and the **My Day card 1098–1146 (49)**, with the phone's picked-day list 1673–1686 between the grid and the phone toggles; plus `renderPlannedWorkChips` 901–986 (86) and the three toggle renderers 817–899 (83).
- **Already extracted children:** [`PreviewJobModal`](../src/components/calendar/PreviewJobModal.tsx) (280 lines, 5 `useState`, 1 effect, 2 `useMemo`; also mounted by `ScheduleDispatchJobWeek.tsx` 1145) and [`PersonalTimeOffModal`](../src/components/PersonalTimeOffModal.tsx) (73 lines, wraps `TimeOffSettings`). Fact-sheet render children: `Link`×16, `CalendarPhoneCellLines`, `CalendarPhoneDayList`, `CalendarPhoneDayHint`, `LockedJobText`, `EmptyState`, `PreviewJobModal`, `PersonalTimeOffModal`.
- **Not tab-switched.** No `activeTab`, no `useSearchParams`, no URL state at all: the only pointers are `currentMonth`, `myDayKey`, the phone's picked day `phoneDayKey` (v2.9446) and three modal pointers. Every region renders together, gated by role (loaders), salary eligibility and three view toggles.
- **No money on this page.** Nothing renders dollars. The one pay-adjacent number is recorded hours (`aggregateCalendarClockedHoursByDate`, "Sum payable clock duration per work_date") — untested.

Related: salary layer semantics in [`SALARY_CLOCK_SESSIONS.md`](./SALARY_CLOCK_SESSIONS.md); the clock surfaces that write `clock_sessions` in [`CLOCK_SURFACES_ARCHITECTURE.md`](./CLOCK_SURFACES_ARCHITECTURE.md); the dispatch side that writes `job_schedule_blocks` in [`SCHEDULE_DISPATCH_ARCHITECTURE.md`](./SCHEDULE_DISPATCH_ARCHITECTURE.md); role access in [`ACCESS_CONTROL.md`](./ACCESS_CONTROL.md).

**Churn:** 11 commits in 90 days; the older ones were mostly sweeps (theme tokens, dialog-role v2.2188, active-people/robot-bid filter v2.2893, papercut batch v2.2919). The shape-defining ones: My Day card + planned chips (2026-05-19), Personal Time Off modal (v2.1544), phone chip clamping (v2.1563), the month-arrow fix and the grid helpers' move to `lib/calendarMonthGrid.ts` (v2.3840), promised bid calls on their day (v2.4426), locked job names on planned chips (v2.7652), a person's working hours in the workday layer (v2.8356), the phone's fit and its Upcoming row (v2.9373), the phone's count in words and picked-day list (v2.9446) and Escape on the day modal (v2.9453).

### How to maintain this doc

- Flip a region's Status and point at the new file when it is extracted; regenerate the fact sheet (`npm run map -- src/pages/Calendar.tsx`) and bump `mapped_at` when refreshing ranges.

---

## Master summary table

| Region | Anchor (symbol + lines @ 8cf3d38837) | ~Lines | Coupling | Risk | Status |
|---|---|---|---|---|---|
| Module types + pure helpers | types 50–108; `getBidSubmissionStatus` 110 … `calendarRecordedHasVisibleSummary` 253–255 | 206 | none (pure); `formatDateKey`/`getCentralDate*` used by most regions (not the page hints or month header) | low | inline, **0 tests**; the three grid helpers left in v2.3840 |
| Month / day pointers + month-bump | state `currentMonth` 312, `myDayKey` 316; effect 322–324; `prevMonth`/`nextMonth`/`today` 802–815; derivations 991–1006 | 40 | read by the two month effects (346, 473), My Day, month header and grid — not the agenda effect 450, the day modal or Upcoming | med — the effect-322 snap-back is fixed (v2.3840, Hazards #1) | inline |
| Agenda loaders (identity, stages, bids, callbacks, bid call-again days) | effect 450–471; `loadAssignedSteps` 554–618; `loadBids` 620–667; `loadProspectCallbacks` 669–684; `loadBidFollowups` 687–697 | 162 | `steps`/`bids`/`prospectCallbacks`/`bidFollowups` read by grid, day modal, Upcoming, `PreviewJobModal`; `userName` gates the salary effect | med (role gates, name-match identity, robot-bid filter) | inline; `partitionBidsByScope` tested |
| Month personal layers (NCNS, clock, planned) | effect 346–448; memo `plannedByWorkDate` 298–305 | 111 | 4 maps read by grid, day modal, My Day | low-med | inline; session kernels tested, **hours sum untested** |
| Salary workday layer | effect 473–552; `getWorkdayResolutionForDate` 751–759 | 89 | 5 states read by grid, day modal, Upcoming, toggles | med (name-keyed identity drift) | inline; `resolveCalendarWorkday` tested |
| Per-date selectors + Upcoming builder | `getBidFollowupsForDate` 699–702, `getStepsForDate` 704–722, `getBidsForDate` 724–731, `getCallbacksForDate` 733–739, `getStepDateKey` 741–749, `buildUpcomingList` 761–791, `formatUpcomingDate` 793–800 | 93 | close over state **and** render-scope `todayKey`/`centralNow` (1003–1005) | low | inline, 0 tests |
| View toggles + prefs | effects 326–334, 336–344; `renderShowMyWorkdayToggle` 817–841, `renderShowRecordedTimeToggle` 843–874, `renderShowWeekendsToggle` 876–899; placements 1157–1160, 1688–1703 | 120 | flags read by grid + modal (`showWeekends` by the grid only); `localStorage` keys per user id | low | inline, 0 tests |
| Page hints | dispatch pointer 1082–1089; "No stages assigned" 1090–1094 | 13 | `authRole`, `userName` | low | inline |
| My Day card + planned-chip list | card 1098–1146; `renderPlannedWorkChips` 901–986 | 135 | `myDayKey`, `plannedByWorkDate`, `JobDetailModalContext` | low | inline; `scheduleFormatWindow` tested |
| Month header | 1147–1165 | 19 | nav handlers + desktop toggles | low | inline |
| Month grid + day cell | 1167–1671 (cell map 1173–1670; the phone's branch at `phoneLines` 1181) | 505 | reads ~15 values; writes 3 modal pointers | **high** (widest read set) | inline |
| Day modal | `selectedDayForModal &&` IIFE 1705–2052 | 348 | reads every layer; writes `selectedDayForModal`, `previewJobModal`, `personalTimeOffOpen` | med-high | inline; Escape closes it since v2.9453 (`useEscapeKey` 273) |
| Phone day list (v2.9446) | `phoneWorkdayOf` 1009, `phoneDayCounts` 1010–1024, `phoneDayRows` 1026–1068, `phoneShownDay` 1070–1072, `pickPhoneDay` 1074–1078; mount 1673–1686 | 84 | reads the per-date selectors and the month and salary layers; writes `phoneDayKey`, `previewJobModal`, `personalTimeOffOpen`, `selectedDayForModal` | low | drawing **extracted** → [`CalendarPhoneDay.tsx`](../src/components/calendar/CalendarPhoneDay.tsx) (render test) over [`calendarMonthCellWords.ts`](../src/lib/calendarMonthCellWords.ts) (tested); the counts and rows are built inline |
| Upcoming list | `<section>` 2054–2211 | 158 | `buildUpcomingList()` + `formatUpcomingDate` | low | inline, 0 tests |
| Job preview modal | mount 2214–2225 | 12 | `previewJobModal`, `steps`, `authRole` | low | **extracted** → [`PreviewJobModal.tsx`](../src/components/calendar/PreviewJobModal.tsx) (no tests) |
| Personal time-off modal | mount 2226–2232 | 7 | `personalTimeOffOpen`, `authUser.id` | low | **extracted** → [`PersonalTimeOffModal.tsx`](../src/components/PersonalTimeOffModal.tsx) (render test, 2 cases) |

State by region (25): pointers 3 (`currentMonth`, `myDayKey`, `phoneDayKey`) · agenda 7 (`userName`, `steps`, `bids`, `prospectCallbacks`, `bidFollowups`, `loading`, `error`) · month layers 4 (`ncnsByWorkDate`, `recordedByWorkDate`, `sessionsByWorkDate`, `plannedByWorkDateRead`) · salary layer 5 (`isSalaryLayerEligible`, `salaryTemplate`, `workingHoursRows`, `salaryOverridesByDate`, `timeOffRows`) · view toggles 3 (`showMyWorkday`, `showRecordedTime`, `showWeekends`) · modal pointers 3 (`selectedDayForModal`, `previewJobModal`, `personalTimeOffOpen` — parent-held and shared: the grid and the day modal set them, and the two extracted modals' mounts clear the last two through `onClose`).

---

## Per-region dossiers

### Module types + pure helpers

- **Location:** 50–255, above `export default function Calendar()` (257).
- **Types:** `UserRole` 50 (narrow local union — no `superintendent`, `primary`, `controller`), `PlannedBlockRow` 57–65, `CalendarStep` 67–75, `CalendarBid` 77–83, `CalendarProspectCallback` 85–90, three `Database` row aliases 92–94, `NcnsCalendarDayInfo` 96–100, `UpcomingListItem` 102–108 (5-way union).
- **Helpers:** bid status `getBidSubmissionStatus` 110–116 / `getBidSubmissionStatusColor` 118–120; `calendarGridDayAriaLabel` 129–139; date keys `shiftYmd` 155–162, `formatMyDayHeadingLabel` 165–182, `getCentralDateFromUTC` 184–203 (null on bad input), `getCentralDate` 205–218 (a local `Date` whose Y/M/D are the Chicago date); the grid's `formatDateKey` (local getters), `getDaysInMonth` (Sunday-start, adjacent-month padding), `getVisibleGridDateRange` and `monthAnchorForMyDay` come from `lib/calendarMonthGrid.ts` (import at 37) since v2.3840; chip text `compactScheduleWindow` 148–152, `showScheduledSalaryProjectionForYmd` 221–223 (strictly after today), `ncnsCalendarChipTitle` 225–230 (157-char clip), `formatCalendarRecordedLine` 232–251, `calendarRecordedHasVisibleSummary` 253–255.
- **Duplicates elsewhere (note, don't silently swap):** `getCentralDateFromUTC` ≈ `calendarYmdInAppTzFromIso` ([`dateUtils.ts`](../src/utils/dateUtils.ts) 20, returns `''` not `null`); `formatDateKey(getCentralDate(new Date()))` ≈ `todayYmdInAppTz` (dateUtils 42) ≈ `scheduleTodayDateKey` ([`jobScheduleChicago.ts`](../src/lib/jobScheduleChicago.ts) 33); `shiftYmd` ≈ `ymdAddDays` (dateUtils 144, UTC math) ≈ `scheduleDateKeyAddDays` (jobScheduleChicago 95) and a private copy in `DashboardCrewDaySection.tsx` 68.
- **Tests:** none. Twin coverage: `todayYmdInAppTz` by `dateUtils.appTz.test.ts` (10 `it`) and `appTimeZoneSharedParity.test.ts` (5 `it`, two of them an `it.each` over its instants); `scheduleTodayDateKey` / `scheduleDateKeyAddDays` by `jobScheduleChicago.test.ts`; `calendarYmdInAppTzFromIso` only indirectly (via `todayYmdInAppTz`); dateUtils `ymdAddDays` has no direct test (the parity test's `ymdAddDays` is the edge `_shared/appTimeZone` copy).
- **Approach:** Stage A first (see inventory) — the cheapest, safest PR on the page.

### Month / day pointers + month-bump effect

- **State:** `currentMonth` 312 (a `Date`; initial = today in Chicago, not the 1st), `myDayKey` 316 (YYYY-MM-DD, initial = Chicago today).
- **Writers:** `prevMonth` 802–804 / `nextMonth` 806–808 (1st of month), `today` 810–815 (both pointers), My Day arrows 1120/1138 (`shiftYmd` on `myDayKey`), effect **322–324** (if `myDayKey` falls outside `getVisibleGridDateRange(currentMonth)`, snap `currentMonth` to `myDayKey`'s month).
- **Readers:** effects 346 and 473 (deps include `currentMonth` → refetch), render derivations 991–1006, My Day card (1133, 1144), month header (`monthName`), grid (1179 + `isCurrentMonth`). The day modal and Upcoming read neither pointer.
- **Tests:** none.
- **Status / approach:** stays in the parent permanently (both month effects, My Day, the header and the grid read it). The effect-322 bug was fixed alone first (v2.3840, Hazards #1): the bump is `monthAnchorForMyDay` in `lib/calendarMonthGrid.ts`, keyed on `myDayKey` only.

### Agenda loaders — identity, stages, bids, callbacks

- **Effect 450–471** (`[authUser?.id]`, no cancel flag): reads `users` (`name, email, role, estimator_service_type_ids`) → `setUserName`, then **sequentially** awaits the four loaders with the DB role (not `useAuth`'s role), then `setLoading(false)`. No `authUser` → `loading=false` immediately.
- **`loadAssignedSteps` 554–618:** `project_workflow_steps` by **`assigned_to_name = users.name.trim()`** → `project_workflows` → `projects` (3 round trips) → `CalendarStep[]`. Error → `setError` (whole page replaced). All dates, not month-scoped.
- **`loadBids` 620–667:** code gate dev / master / assistant-like / estimator (622); `bids` with due date, `outcome` null or ≠ lost; estimators narrowed to `estimator_service_type_ids` (632–634); in parallel `fetchTwinUserIds()`; `partitionBidsByScope(...).people` drops robot/twin bids (646–658). Error → `setError`.
- **`loadProspectCallbacks` 669–684:** gate dev / master / assistant-like; `prospect_callbacks` by `user_id`; errors swallowed to `[]`.
- **`loadBidFollowups` 687–697 (v2.4426):** gate dev / master / assistant-like / estimator; `loadBidFollowupRows()` through `bidFollowupCalendarItems` ([`bidFollowupsDue.ts`](../src/lib/bids/bidFollowupsDue.ts)); a failure answers `[]`, so the calendar still draws.
- **Owned state:** `userName`, `steps`, `bids`, `prospectCallbacks`, `bidFollowups`, `loading`, `error`.
- **Readers:** per-date selectors (grid + modal), `buildUpcomingList`, `PreviewJobModal` (`steps` prop → its props-only path), salary effect (`userName`), "No stages assigned" hint (1090).
- **Cross-surface:** Dashboard reads assigned steps through RPC `get_assigned_steps_with_projects_for_dashboard` ([`useDashboardBoot.ts`](../src/hooks/useDashboardBoot.ts) 220, 294), which since v2.1733 (migration `20260817012110`) matches `assigned_person_id` first and the name case-insensitively as fallback — so a step assigned by person id only, or under a differently-cased name, shows on the Dashboard but not here; [`previewJobModalStages.ts`](../src/lib/previewJobModalStages.ts) 20–23 documents that it "Matches Calendar `loadAssignedSteps`" (exact name, like this page). `project_workflow_steps.assigned_person_id` exists but is not used here.
- **Tests:** `bidBoardScope.test.ts` (6). Loaders themselves: none.
- **Risk:** med. **Approach:** hook seam `useCalendarAgenda(authUserId)` returning the 7 values; keep the name-match and role gates byte-identical.

### Month personal layers — NCNS, clock sessions, planned blocks

- **Effect 346–448** (`[authUser?.id, currentMonth]`, has a `cancelled` flag): grid-range bounded (`getVisibleGridDateRange`). `Promise.all` of `attendance_incidents` (`subject_user_id`, `incident_type='no_call_no_show'`, newest first → first row per `work_date` wins) and `clock_sessions` (`CLOCK_SESSION_CALENDAR_SELECT`, `user_id`); then `job_schedule_blocks` (`assignee_user_id`, ordered by date + start) in an inner try that **swallows errors** ("table may not exist until migration applied"). Any outer failure clears all four maps. Since v2.7652 the planned map is kept as `plannedByWorkDateRead` (294), and the memo `plannedByWorkDate` 298–305 takes the name and note off a job in `useJobsLockedInLists` (297).
- **Owned state:** `ncnsByWorkDate` (Map), `recordedByWorkDate`, `sessionsByWorkDate`, `plannedByWorkDateRead` (read everywhere through the memo `plannedByWorkDate`).
- **Kernels:** `calendarRawToClockSessionRow`, `isCalendarClockSessionActive`, `groupActiveClockSessionsByWorkDate` ([`calendarClockSessionDisplay.ts`](../src/lib/calendarClockSessionDisplay.ts), tested ×9); `aggregateCalendarClockedHoursByDate` ([`calendarClockedHoursByDate.ts`](../src/lib/calendarClockedHoursByDate.ts), **no test**).
- **Readers:** grid bottom stack (1463–1664), day modal (1717–1722), My Day card (1144).
- **Risk:** low-med. **Approach:** hook seam `useCalendarMonthLayers(uid, currentMonth)`; add the hours-aggregation test in Stage A.

### Salary workday layer

- **Effect 473–552** (`[authUser?.id, userName, currentMonth]`, **no cancel flag**): `people_pay_config.is_salary` by **`person_name = userName.trim()`** → `salary_work_schedule_templates` by `user_id` → (both present) `Promise.all` of `salary_work_schedule_day_overrides` (grid range) and `user_time_off` (overlapping grid range). Any miss/failure resets those four. Since v2.8356 an eligible person's `person_available_hours` rows are read beside them (`defaultAvailabilityIo`, into `workingHoursRows` 286), and a read that fails leaves them empty.
- **Owned state:** `isSalaryLayerEligible`, `salaryTemplate`, `workingHoursRows`, `salaryOverridesByDate`, `timeOffRows`.
- **Selector:** `getWorkdayResolutionForDate` 751–759 → [`resolveCalendarWorkday`](../src/lib/resolveCalendarWorkday.ts) (tested ×14; `timeOffKindLabel` from the same file); since v2.8356 it hands the day's `workingDayForClock(workingHoursRows, …)` in as `workingDay`.
- **Readers:** grid workday chips 1402–1462, day modal 1710–1716 / 1774–1823, `buildUpcomingList` 778–788, toggle placement 1158 / 1699.
- **Cross-surface drift:** [`selfSalaryClockState.ts`](../src/lib/selfSalaryClockState.ts) (identity Phase D, v2.1734) resolves salary id-first via RPC `self_salary_clock_state` with the name match as fallback; this effect still uses only the name match (Hazards #4).
- **Risk:** med. **Approach:** hook seam `useCalendarSalaryLayer(uid, userName, currentMonth)`; adopt `fetchSelfSalaryClockState` for the eligibility probe only in a separate behavior PR.

### Per-date selectors + Upcoming builder

- **`getStepsForDate` 704–722 / `getStepDateKey` 741–749:** a stage's day = `scheduled_start_date` (date string as-is, or timestamp → Chicago) else `started_at` → Chicago. The two functions encode the same rule twice (`getStepDateKey` also `.slice(0, 10)`s).
- **`getBidsForDate` 724–731:** `bid_due_date.slice(0, 10)` (no TZ conversion). **`getCallbacksForDate` 733–739:** `callback_date` → Chicago. **`getBidFollowupsForDate` 699–702:** the item's own `dateKey`.
- **`buildUpcomingList` 761–791:** steps/bids/callbacks and bid call-again days with key ≥ `todayKey`; when salary-eligible, time-off rows with `end_date ≥ todayKey` (keyed by `start_date`) and meaningful overrides; sorted by key. **`formatUpcomingDate` 793–800:** reads render-scope `centralNow`.
- **Hidden coupling:** `buildUpcomingList` and `formatUpcomingDate` read `todayKey` / `centralNow`, which are `const`s declared at 1003–1005 *after* them — works only because they run during render. An extracted kernel must take `todayKey` / `nowYear` as arguments.
- **Tests:** none. **Approach:** Stage A → `src/lib/calendar/calendarDayItems.ts`.

### View toggles + persisted prefs

- **State:** `showMyWorkday` 279, `showRecordedTime` 280, `showWeekends` 282 (initial `!mobileCalendarLayout`, evaluated once).
- **Effects 326–334 / 336–344:** read `calendar_show_my_workday_<uid>` / `calendar_show_recorded_time_<uid>` from `localStorage` (try/catch). Renderers write them on change (831, 864). **`showWeekends` is never persisted** although the comment at 281 says "Overridden by stored value once the user toggles".
- **Placement:** desktop inline in the month header (1157–1160, "Show my workday" only when salary-eligible); phone below the grid (1688–1703).
- **Tests:** none. **Risk:** low. **Approach:** `CalendarViewToggles` component (owns the `localStorage` writes); the three flags stay in the parent (grid + modal read `showMyWorkday` / `showRecordedTime`; `showWeekends` only feeds the grid derivations 991–1001).

### Page hints

- 1082–1089: `authRole ∈ CAN_VIEW_SCHEDULE_DISPATCH_ROLES` → pointer to `/schedule-dispatch` (uses `useAuth` role, unlike the loaders). 1090–1094: `!userName` → "No stages assigned…". Leave inline.

### My Day card + planned-chip list

- **Location:** 1098–1146 (only with `authUser?.id`); body `renderPlannedWorkChips(plannedByWorkDate[myDayKey] ?? [])` 1144.
- **`renderPlannedWorkChips` 901–986:** label `"<hcp> · <job name>"` / `'Job'`, `scheduleFormatWindow` + "Central", note; an empty list draws `EmptyState` over `calendarMyDayEmptyWords` (903); a chip with `job_id` and a Job Detail context becomes a button → `jobDetailModalCtx.openJobDetail({ jobId })` (optional `onChipClick` lets the day modal close first, 1853–1855). Reused by the day modal.
- **State:** writes `myDayKey` (arrows); reads `plannedByWorkDate`. `myDayKey` must stay in the parent (effect 322 + `today()`).
- **Tests:** `jobScheduleChicago.test.ts` (8) covers the window formatter only.
- **Risk:** low. **Approach:** `PlannedWorkChipList` (from 901–986) + `CalendarMyDayCard` (props: `dayKey`, `todayKey`, `planned`, `onShift`).

### Month header

- 1147–1165: prev / month name (`monthName` 1002, `timeZone: APP_CALENDAR_TZ`, its width held on a phone by `monthNameMinWidth` 1152 since v2.9373) / next, desktop toggles, Today. Folds into the toggles or grid PR.

### Month grid + day cell

- **Location:** grid container 1167–1671; `dayHeaders` 1168–1172; `visibleDays.map` 1173–1670 (one 120-px cell per day; click / Enter / Space → `setSelectedDayForModal(day)`).
- **Top chips 1236–1384:** stages (1237–1300; status tint ternary; click → `setPreviewJobModal`; nested `Link` to `/workflows/:projectId`), bids (1301–1335; `Link` `/bids?bidId=…&tab=submission-followup`; `[on time|early|not sent]`), callbacks (1336–1359; `Link` `/prospects?tab=follow-up&prospect_id=…`), bid call-again days (1360–1383; `Link` `/bids?tab=call-queue`, v2.4426).
- **Bottom stack 1385–1665:** workday chips 1402–1462 (time off → button opens `PersonalTimeOffModal`; scheduled blocks only for days after today → `Link` `/settings#settings-salary-workday`), NCNS badge 1463–1487, recorded total 1488–1514, session chips 1515–1587 (cap `CALENDAR_SESSION_CHIP_CAP` = 3, `+N`), planned chips 1588–1664 (cap `CALENDAR_PLAN_CHIP_CAP` = 3, `+N`; phone uses `compactScheduleWindow` and a space separator; label fallback `'Planned'`).
- **Reads:** `visibleDays`, `todayKey`, `isCurrentMonth`, `currentMonth`, 4 per-date selectors, `showMyWorkday`, `isSalaryLayerEligible`, `getWorkdayResolutionForDate`, `ncnsByWorkDate`, `showRecordedTime`, `recordedByWorkDate`, `sessionsByWorkDate`, `prefixMap`, `plannedByWorkDate`, `mobileCalendarLayout`. **Writes:** `selectedDayForModal`, `previewJobModal`, `personalTimeOffOpen`.
- **Tests:** session-chip kernels only (`calendarClockSessionDisplay.test.ts`); no render smoke for the page.
- **On a phone (v2.9446, punch list #487):** when `mobileCalendarLayout` is on, the cell draws `CalendarPhoneCellLines` over `monthCellLines(phoneDayCounts(day))` in place of both chip stacks, its height is a least 58 in place of a fixed 120, and a tap calls `pickPhoneDay` (state `phoneDayKey`) in place of `setSelectedDayForModal`. `CalendarPhoneDayList` draws the picked day (`phoneShownDay`, today until a pick) right under the grid from `phoneDayRows`, and its **Open the day** press is the phone's door to the day modal. Kernel `src/lib/calendarMonthCellWords.ts` (tested), component `src/components/calendar/CalendarPhoneDay.tsx` (render test). In the cell: `phoneLines` 1181, `openDay` 1183, the lines' draw 1232–1233; the list's mount is 1673–1686 and its builders are 1009–1078.
- **Risk:** high (widest read set; `stopPropagation` on every chip is load-bearing). **Approach:** last; split into `CalendarDayCell` (pure props per day, pre-bucketed by the parent) inside `CalendarMonthGrid`.

### Day modal (inline)

- **Location:** `selectedDayForModal && (() => { … })()` 1705–2052; overlay `zIndex: 50`, `role="dialog" aria-modal` 1747; closes on backdrop, the Close button and, since v2.9453, Escape (`useEscapeKey` 273).
- **Derives 1706–1732:** per-date steps/bids/callbacks/bid call-again days, the heading via `formatUpcomingDate` (1711 — so that formatter is shared with Upcoming, not Upcoming-only), `modalWorkday` (only when `showMyWorkday && isSalaryLayerEligible`), NCNS, recorded total, sessions, planned, `hasItems`.
- **Sections (order is the UI):** time off 1774–1801 (closes the day modal, opens `PersonalTimeOffModal`), scheduled workday 1802–1823, NCNS 1824–1847, planned work 1848–1857 (`renderPlannedWorkChips`), clock sessions 1858–1901 (full list with notes; "Scheduled" tag for `origin === 'salary_schedule'`), recorded total 1902–1919, stages 1920–1981 ("Job preview" opens `PreviewJobModal` **over** the still-open day modal), bids 1982–2006, callbacks 2007–2026, bid call-again days 2027–2046.
- **Owned state if moved:** none of its own — `selectedDayForModal` stays in the parent (the grid writes it). Props = the day + the pre-bucketed layer slices + 3 callbacks.
- **Tests:** none. **Risk:** med-high. **Approach:** `CalendarDayModal` after the Stage-A bucket kernel exists, so the parent passes one `CalendarDayItems` object shared with the grid cell.

### Upcoming list

- **Location:** `<section>` 2054–2211; `buildUpcomingList()` 2057; six row kinds 2079–2205 (stage → `/workflows/:id`; bid → Bids follow-up; callback → Prospects follow-up; bid call-again day → `/bids?tab=call-queue` (v2.4426); time off → opens `PersonalTimeOffModal` in place (v2.3840; was `/settings#settings-time-off`); override → `/settings#settings-salary-workday`). An empty list draws `EmptyState` over `CALENDAR_UPCOMING_EMPTY` (2059), and a row's layout is `upcomingRowLayout` (262; one line on a desk, the date on its own line on a phone, v2.9373).
- **Tests:** none for the section; `calendarEmptyWords.test.ts` and `calendarPhoneLayout.test.ts` hold the two kernels. **Risk:** low. **Approach:** first Stage-B extract → `CalendarUpcomingList({ items, todayYear })`.

### `PreviewJobModal` (extracted)

- Mount 2214–2225: `projectId`, `stepId`, `contextDateKey`, `steps` (full list → props-only path, no stage fetch), `authUserId`, `showJobsDeepLink = !isSubcontractorLikeRole(authRole)`. Inside: RPC `list_assigned_jobs_for_dashboard`, `job_schedule_blocks` by `assignee_user_id`; `fetchPreviewJobModalStageSummary` only when `steps` is omitted (the Schedule Dispatch job-week path). `zIndex: 1003`. **No tests** for the component or `previewJobModalStages.ts`.

### `PersonalTimeOffModal` (extracted)

- Mount 2226–2232 (only with `authUser.id`); wraps `TimeOffSettings`; `zIndex: 1100`. `PersonalTimeOffModal.render.test.tsx` (2). Note: saving time off here does **not** refresh `timeOffRows` — the salary effect only re-runs on uid / userName / month change.

---

## Shared substrate

There is **no selection pointer and no single data engine**; the page is three independent loaders feeding one render.

| Substrate | Where | Read by | Becomes |
|---|---|---|---|
| Pointers `currentMonth` + `myDayKey` | 312, 316; effect 322–324; 802–815 | both month effects, My Day, month header, grid | **stays in parent** |
| Agenda (all-time) | effect 450–471 + loaders 554–697 | grid, modal, Upcoming, `PreviewJobModal`, salary effect | `useCalendarAgenda(uid)` |
| Month layers (grid range) | effect 346–448 | grid, modal, My Day | `useCalendarMonthLayers(uid, currentMonth)` |
| Salary layer (grid range) | effect 473–552 | grid, modal, Upcoming, toggles | `useCalendarSalaryLayer(uid, userName, currentMonth)` |
| Render-scope "today" | `centralNow`, `todayKey`, `isCurrentMonth` 1003–1006 | grid, modal, My Day, Upcoming builder | stays; passed down as props |
| View flags | 279–282 | grid, modal, toggles | stay in parent |
| Contexts | `useLedgerPrefixMap`, `useJobDetailModal`, `useAuth` | session chips, planned chips, hints + preview | read where used (children may call the hooks themselves) |

All three hooks share one date vocabulary (`formatDateKey`, `getVisibleGridDateRange`) — which is why the Stage-A grid kernel goes first.

---

## Stage-A inventory

**Still inline → should move to `src/lib/calendar/*` with tests:**

| Target kernel | Symbols (lines) | Notes |
|---|---|---|
| `calendarMonthGrid.ts` (there since v2.3840 with `formatDateKey`, `getDaysInMonth`, `getVisibleGridDateRange` and `monthAnchorForMyDay`) | `shiftYmd` 155–162, `getCentralDateFromUTC` 184–203, `getCentralDate` 205–218, `formatMyDayHeadingLabel` 165–182, `calendarGridDayAriaLabel` 129–139; the weekday filter / headers / columns at 991–1001 as `buildMonthGridView(anchor, showWeekends)` | Keep local-`Date` semantics; test month edges (Sunday-start months, Dec→Jan padding, DST weeks). Do not swap in the dateUtils twins in the same PR (null vs `''`). |
| `calendarDayItems.ts` | `getStepDateKey` 741–749 (+ the duplicate rule in `getStepsForDate` 704–722), bid / callback day keys (724–739), `buildUpcomingList` 761–791 (take `todayKey`), `formatUpcomingDate` 793–800 (take the current year), a `bucketByDateKey` helper for the grid + modal | One bucketing pass per render replaces up to 42 cells × 3 `filter` calls. |
| `calendarChipText.ts` | `getBidSubmissionStatus` 110–116 + color 118–120, `compactScheduleWindow` 148–152, `showScheduledSalaryProjectionForYmd` 221–223, `ncnsCalendarChipTitle` 225–230, `formatCalendarRecordedLine` 232–251, `calendarRecordedHasVisibleSummary` 253–255; step status tint (3 copies: 1264–1271, 1925–1932, 2085); planned-block label (2 copies with different fallbacks: 918–921 `'Job'`, 1598–1605 `'Planned'`) | Preserve both fallbacks and the late-send-reads-"on time" rule (Hazards #6). |
| test gap | `aggregateCalendarClockedHoursByDate` ([`calendarClockedHoursByDate.ts`](../src/lib/calendarClockedHoursByDate.ts)) | Pay-adjacent hours sum with no test: add `calendarClockedHoursByDate.test.ts` (closed / open / rejected / revoked / zero-length). |

**Already extracted and consumed here:** `calendarClockSessionDisplay.ts` (9 tests), `resolveCalendarWorkday.ts` (14), `bidBoardScope.ts` (6), `jobScheduleChicago.ts` (8), `calendarClockedHoursByDate.ts` (0), `clockSessionSelect.ts` (constant), `fetchTwinUserIds.ts` (0), `scheduleDispatchEditRoles.ts`, `subcontractorLikeRole.ts`, `calendarMonthGrid.ts` (5), `calendarMonthCellWords.ts`, `calendarPhoneLayout.ts` and `calendarEmptyWords.ts` (each tested), `bids/bidFollowupsDue.ts`, `people/workingHours.ts`.

---

## Recommended extraction order

| # | Step | Expected size |
|---|---|---|
| 0 | ✓ **Done — v2.3840 (a fix, not a move):** the effect-322 snap-back (Hazards #1) and the stale `#settings-time-off` link (Hazards #7); the grid helpers moved to `lib/calendarMonthGrid.ts` with a test | — |
| 1 | Stage A: the rest of the grid helpers into `calendarMonthGrid.ts` + tests | ~130 lib, ~15 tests; page −130 |
| 2 | Stage A `calendarDayItems.ts` + `calendarChipText.ts` + tests, and the missing `calendarClockedHoursByDate.test.ts` | ~200 lib, ~30 tests; page −150 |
| 3 | `CalendarUpcomingList` (2054–2211) | ~165-line component; page −158 |
| 4 | `CalendarViewToggles` (817–899 + placements) | ~100; page −95 |
| 5 | `PlannedWorkChipList` (901–986) + `CalendarMyDayCard` (1098–1146) | ~150; page −135 |
| 6 | Hook seams `useCalendarAgenda`, `useCalendarMonthLayers`, `useCalendarSalaryLayer` (450–471 + 554–697; 346–448 + 298–305; 473–552 + 751–759) | ~350 across 3 hooks; page −340 |
| 7 | `CalendarDayModal` (1705–2052) | ~355; page −348 |
| 8 | `CalendarMonthGrid` + `CalendarDayCell` (1167–1671) | ~520; page −505 |

Add a `Calendar.render.test.tsx` smoke (`renderWithProviders`) at step 3 so later moves have a wiring net. End state: a ~300-line parent holding the pointers, view flags, 3 modal pointers, the three hook calls and the layout.

---

## Hazards

| # | Hazard | Where | What to do |
|---|---|---|---|
| 1 | **Month arrows snap back.** The "My Day scrubbed past the grid" effect has deps `[myDayKey, currentMonth]`, so it also runs after `prevMonth` / `nextMonth`; unless `myDayKey` lands in the new grid's padding days it resets `currentMonth` to `myDayKey`'s month. Simulating the kernels with `myDayKey = 2026-09-25`: next → Oct grid 09-27…10-31, back prev → Aug grid 07-26…09-05 — both snap back to September. Found by reading + simulation. | effect 322–324; `prevMonth`/`nextMonth` 802–808 | **Fixed v2.3840:** keyed on `myDayKey` only, the month read through the setter (`monthAnchorForMyDay`). Keep it that way in any hook. |
| 2 | **Error replaces the whole page.** `setError` from `loadAssignedSteps` / `loadBids` makes 989 return a bare red paragraph; callbacks and the two month effects swallow errors instead. | 565–567, 636–638, 989 | Preserve; a hook must surface `error` the same way. |
| 3 | **Two role sources.** Loaders gate on `users.role` read in effect 450; the dispatch hint and `showJobsDeepLink` use `useAuth().role`. Local `UserRole` (50) omits superintendent / primary / controller (controller passes through `isAssistantLike`). Superintendents and primaries get no bids, callbacks or bid call-again days. | 50, 461–468, 622, 670, 688, 1082, 2223 | Keep both sources as-is during moves; row visibility beyond these code gates is whatever RLS returns (no RPCs, no edge functions on this page). |
| 4 | **Name-keyed identity.** Stages match `assigned_to_name = users.name`; salary eligibility matches `people_pay_config.person_name = users.name`. A renamed user loses stages and the salary layer here while `fetchSelfSalaryClockState` (id-first RPC) keeps the clock UI salaried and the Dashboard's id-first steps RPC keeps the stages. | 560–563, 486 | Behavior change → its own PR, not part of a move. |
| 5 | **Effect races.** Effect 473 (salary) and 450 (agenda) have no cancel flag; only 346 does. `currentMonth` is a `Date`, so every `setCurrentMonth` — including `today()` on the same month — refetches both month effects. | 346–448, 450–471, 473–552, 810–815 | Add cancellation when the hooks are built; keep the deps. |
| 6 | **Preserve-quirks.** `getBidSubmissionStatus` reports a bid sent *after* its due date as "on time" (only `sent < due` is "early"). Upcoming's time-off / override rows come from the grid-range fetch, so they change as you navigate months, while stages / bids / callbacks are all-time. Today's cell ring needs `isCurrentMonth`, so today on an adjacent month's padding row is not ringed. The planned-chip label falls back to `'Job'` in the list and `'Planned'` in the grid. `showWeekends` is not persisted despite its comment. | 110–116, 761–791, 1178, 918–921 / 1598–1605, 281–282 | Keep byte-identical during moves; fix separately if wanted. |
| 7 | **Stale deep link.** Upcoming time-off rows link to `/settings#settings-time-off`, a legacy anchor (`settingsDeepLink.ts` 7, 37 → Account tab, no section); the grid and day modal open `PersonalTimeOffModal` instead (v2.1544). | 2160–2186 | **Fixed v2.3840:** the row opens `PersonalTimeOffModal`. |
| 8 | **URL deep links out (no URL state in).** `/workflows/:projectId`, `/bids?bidId=…&tab=submission-followup`, `/prospects?tab=follow-up&prospect_id=…`, `/settings#settings-salary-workday`, `/settings#settings-time-off`, `/schedule-dispatch`. | grid, modal, Upcoming | Keep the strings exactly; the bid / prospect params are read by those pages. |
| 9 | **Modal stacking + propagation.** Day modal `zIndex: 50`; `PreviewJobModal` 1003 opens over it; the time-off path closes the day modal first. Every chip in a cell calls `stopPropagation` so it does not also open the day modal. Escape closes the day modal alone since v2.9453. | 1705–2052, 1242–1258, 1289, 1307, 1340, 1414–1417 | Keep the ordering and the `stopPropagation` calls when splitting the cell. |
| 10 | **Unguarded table.** `job_schedule_blocks` read failures are swallowed ("table may not exist until migration applied") → empty My Day with no error. | 413–434 | Preserve; the comment is stale but harmless. |
| — | Money / realtime | — | No dollar amounts, no `supabase.channel` subscriptions, no RPC writes; the page is read-only apart from `localStorage` prefs. |

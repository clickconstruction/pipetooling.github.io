---
name: "People tabs outside Pay as rows on a phone"
number: 519
group: close
status: asked 2026-12-25, as the next step punch list #516 named · an audit the same day listed the tabs · ten PRs opened 2026-12-25, a tab each, none merged and none armed, left for the owner to merge
summary: >
  Punch list #516 gave a phone the People, Pay tabs and stopped there. The other People tabs still draw
  desk tables on a phone: Housing, Licenses, Writeups, the Scoreboard, App Activity, Vehicles, Scores,
  Review, the Day book and a few smaller ones. None of them pays anyone, but a row's presses sit in a
  last column that is off the screen. This card makes each of those tables read as rows at 640 px and
  under, with the parts #516 built. A desk stays as it is.
next: The owner's look at each tab on a real phone, then the merges. Nothing here was seen on a phone, since this machine has no login.
ask: owner · look · Open People on your phone, go through Housing, Licenses and Writeups, and say whether a row reads right.
size: L as a train of ten (S · M · M · S · S · M · M · M · S · S)
blocker: The owner's look on a real phone.
mockup: not required — the same parts as #516's mock-up, a table at a time
---

# People tabs outside Pay as rows on a phone (#519)

Written 2026-12-25. Every name and amount in the tests is made up.

## The ask

Punch list #516 (`to-dos/people-pay-on-a-phone/README.md`) decided this on 2026-12-17:

> The other People groups wait until Pay is done. The wide tables found there are Writeups and Housing.

Pay is done (v2.9831 to v2.9845). An audit on 2026-12-25, at commit `693fd6bcfb`, read every People tab at 375 px in the code and listed what was left. It was split across five sessions that ran side by side: Hours, Users, Subs, small pay fixes, and this card, the wide tables in the tabs outside Pay.

## The decision

- **The same parts, no second way.** A table carries `data-phone-stack` (`src/lib/phoneStackTable.ts`) and says what each cell is: `data-cell="title"`, `data-cell="end"`, `data-cell="whole"`, `data-label` and `data-blank`. A tab's shell carries `data-pay-window`, so each press stands 44 px tall and a typed box is 16 px.
- **Each tab draws the rule itself.** `People.tsx` draws `PAY_WINDOW_PHONE_CSS` for four pay tabs. `People.tsx` belongs to the Hours session, so each tab here draws the same `<style>` from inside its own component. Two copies of one rule on a page do no harm.
- **A row's presses say what they do.** An icon alone gets its word beside it on a phone.
- **Where rows do not fit**, the PR says what it picked and why: the Day book's month grid and the Review window.
- **A desk draws exactly as it did.** No migration, no edge function.
- **No screen scrolls sideways at 375 px.**

## The plan

One PR a tab. The first five tabs had no phone layout at all.

| Step | Tab | Where | What a phone gets | PR |
|---|---|---|---|---|
| 1 | Housing | `PeopleHousingTab.tsx` | the units and a unit's assignments as rows, the two windows fitted | #11519 |
| 2 | Licenses | `PeopleLicensesTab.tsx` | the strip, a person's licenses and the hours under one as rows | #11520 |
| 3 | Writeups | `writeups/WriteupsContractsSubTab.tsx` | the eight-column table as rows, Status and the presses in reach | #11521 |
| 4 | Scoreboard | `PeopleScoreboardTab.tsx` | each person and the bonus on one line | #11522 |
| 5 | App Activity | `PeopleAppActivityPanel.tsx` | both tables as rows, the 7 day and 30 day figures named | #11523 |
| 6 | Vehicles | `PeopleVehiclesWheelsSection.tsx` | the two nine-column tables as rows, the Override rate in reach | #11524 |
| 7 | Scores | `PeopleScoresTab.tsx` | five tables as rows | #11525 |
| 8 | Review | `review/ReviewLaborBreakdownModal.tsx`, `review/PeopleReviewVerdictStrip.tsx`, `review/PeopleReviewPersonPanel.tsx` | the window fits the phone, the strip loses its fixed first column, the person's tables as rows | #11526 |
| 9 | Day book | `PeopleDayBookMonthGrid.tsx` | a month that reads at 375 px | #11527 |
| 10 | Smaller | `PeopleUtilizationTab.tsx`, `personDesk/PersonDeskBody.tsx`, `PeopleWhosWhereTab.tsx`, `PeopleContractsTab.tsx` | the Weeks cards' missing figures, the Person Desk's clipped edge, details that showed on hover alone, two windows wider than the phone | #11528 |

Each PR carries a render test at phone width, its release note, its fragment, and its tab's line in `docs/PEOPLE_TABS_ARCHITECTURE.md` or the tab's own map.

## Where it plugs in

- `src/lib/phoneStackTable.ts`: the row rule. Shared with the pay tabs, so it is extended only where a table needs a rule it lacks, and every table that reads it today keeps its look.
- `src/lib/pay/payWindowPhone.ts`: `PAY_WINDOW_PHONE_CSS`, the press rule with the row rule in it.
- `src/hooks/useNarrowViewport640.ts`: the 640 px line, for a word that only a phone draws.
- `src/test/phoneWidth.ts`: `stubPhoneWidth`, for the render tests.

## How to verify

This machine has no dev-login secret, so nothing here was seen signed in or on a phone. Each PR was held by the repo's tests at phone width, the type check, the lint and the build. The ten merged together were opened at 375 px in the lens's sealed frame, where most of these tabs have no invented rows to draw: Licenses, Who's where and the Person page drew, and the rest showed their heads and empty states.

On a real phone, or at 375 × 812 in the lens's sealed frame on invented people:

- No tab of People scrolls sideways.
- Every press is 44 px tall, or has that reach.
- A row leads with who or what it is, and each figure under it says what it is.
- A typed box does not make an iPhone zoom the page.

## Where it stands

All ten PRs are open, #11519 to #11528, a tab each and none stacked on another. None is merged and none is armed. The owner confirmed on 2026-12-25 that PRs are opened and auto-merge is left off.

Where rows did not fit:

- **The Day book's Month view** draws a week-wide calendar for each kind of work on a phone. A month on one line needs about 840 px, and a week is the widest run that fits with a fingertip a day.
- **Review, Jobs Worked** draws each job's figures as named pairs, two to a line. Each cell holds two amounts, and a pair does not fit beside a job number at 375 px. A phone gets **Labor by person** and **Profit by person** presses where a desk clicks a cell.
- **Review, the shares window** takes the screen's width and reads as rows.
- **Who's where** opens a hover's words in a sheet. A lane's whole line is the press, since an hour's bar is 9 px wide at 375 px.

Left as they are:

- Review's Team Summary table and its drilldowns still scroll sideways in their own frame on a phone.
- Review's *Hours and Pay* inside a person's panel stays a table of three columns, which fits at 375 px.
- The week view of Who's where keeps its hover titles.

What the owner's look should cover, since none of it was seen with real rows: a Housing unit and its assignments, a license with hours under it, a writeup's row and its two windows, the Scoreboard, App Activity, the Wheels tables with an Override rate, Scores, a person's Review panel with the shares window, the Day book's month, and a Utilization card with its Weeks.

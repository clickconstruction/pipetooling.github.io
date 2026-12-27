---
name: "People hours on a phone"
number: 523
group: close
status: asked 2026-12-24 · a train of five opened the same day, all merged 2026-12-26 (v2.9877, v2.9885, v2.9891, v2.9893 and v2.9894), and four more from the phone walk of 2026-12-25 merged with them (v2.9895, v2.9899, v2.9901 and v2.9905) · PR 1, the press rule and the pay tools on every view, in v2.9877
summary: >
  People, Hours was the one Pay view the phone work of punch list #516 left out. Its windows took no phone rule, and
  Review Hours and the Draft payroll line showed on Week & sessions alone. This card gives Hours what the other
  Pay views have: presses a thumb tall, windows that fit 375 px, and the pay tools on all three views.
next: Merge the five PRs, then the owner's look at Hours on their own phone, signed in with the payroll login.
ask: owner · look · On your phone, approve hours from Approvals and open Draft payroll from the green line. Does each Hours window fit?
size: L as a train of five (M · M · M · M · S)
blocker: The owner's merge and look.
mockup: not required — the parts are punch list 516's, and its mock-up shows them
---

# People hours on a phone

Written 2026-12-24. Every name in the tests and the fragments is made up.

## The ask

An audit of People on a phone, read from the code at `693fd6bcfb`, found Hours as the one Pay view punch list #516 skipped. Nothing is paid before hours are approved, so the gap sat at the head of the pay week. The ask that came from the audit:

> Give People → Hours a real phone layout.

It came with three parts: draw the phone press rule on Hours and its windows, show the Draft payroll line and Review Hours on *Who's in* and *Approvals* too, and fix what a phone cannot reach at all.

## The decision

- The parts are punch list #516's and no second way is made: `PAY_WINDOW_PHONE_CSS`, `data-pay-window`, `data-phone-stack`, `PhoneSheet`.
- Hours marks its own parts and not the tab whole. The clock strip's table is the Dashboard's component, and the rule made its toolbar run over its header row.
- The pay tools stand under the phone's switch, over the lists, so the green line is seen on the way back from a person's screen.
- A fact a desk reads on hover gets a press on a phone. A chip's reason draws under it (`PeopleHoursReasonChip`), a name cut short wraps, and a fact only a hover held is drawn.
- A desk stays as it is.
- Each PR is opened and left for the owner to merge. None is armed.

## The plan

PR 1 goes first. PRs 2 to 5 are each cut from PR 1's branch and touch their own files, so after PR 1 they merge in any order. They read the rule PR 1 draws, and the chip it adds.

| PR | What | Where |
|---|---|---|
| 1 | The press rule on Hours, the tab's own presses, the pay tools on all three views, the chip a phone can press | `People.tsx`, `PeopleHoursPayTools.tsx`, `PeopleHoursPhoneView.tsx`, `PeopleHoursReasonChip.tsx` |
| 2 | The approving windows: the approvals list, Approve pending hours, a cell's pending sessions | `PeopleHoursApprovalsQueueModal.tsx`, `PeopleHoursBulkApprovePendingModal.tsx`, `PeopleHoursPendingCellPopover.tsx` |
| 3 | The windows that put a job on hours: Match sessions, Align hours, Unassigned | `MatchClockSessionsModal.tsx`, `PeopleHoursAlignModal.tsx`, `HoursUnassignedModal.tsx` |
| 4 | A day and a session: the day audit, Edit session, Review Hours | `PeopleHoursDayAuditModal.tsx`, `ClockSessionEditSplitModal.tsx`, `ReviewHoursModal.tsx` |
| 5 | The sections: Clock sessions, Due by Team, Teams | `PeopleHoursSessions.tsx`, `PeopleHoursDueSummaries.tsx`, `PeopleHoursTeams.tsx`, `WeekdayCostTable.tsx` |

## What is left out

- The clock strip's table under *Currently clocked in*. It is `DashboardTeamActiveClockStrip`, the Dashboard's, with presses 15 to 18 px tall and a table that slides sideways at 375 px. It wants its own card, since the Dashboard draws it too.

## How to verify

At 375 × 812 on the lens's sealed frame, on invented people, so nothing reaches the live data. The sample world has no pay setup and no session without a job: add `people_pay_config` rows and `clock_sessions` rows to the frame's own copy through the page's client, then go to Payroll and back, since a reload loses them.

- No Hours window scrolls sideways.
- Every press is 44 px tall, or has that reach.
- The green line comes up on *Approvals* after an approval made on a person's screen.
- The owner's look on a real phone is still owed. A sealed frame is a desk browser at a phone's width.

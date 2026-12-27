---
name: "Small pay fixes on a phone"
number: 520
group: ready
status: written 2026-12-24 from an audit of the pay tabs punch list #516 rebuilt · six small PRs, all merged 2026-12-26 (v2.9871, v2.9874, v2.9880, v2.9883, v2.9889 and v2.9908)
summary: >
  Punch list #516 gave a phone the pay tabs. An audit of the code found no pay screen that takes an action away on
  a phone. It found five places where a phone still gets less than a desk: Print ledger can fail without a word,
  Balances leaves out three facts, some facts live only in hover text, Overhead's charts need a mouse, and a few
  windows are cramped.
next: The owner merges the six PRs, PR 3 before PR 6. Then a look on a real phone, Print on an iPhone above all.
size: M as a train of five (S · S · M · M · S)
blocker: None to build. A real phone to close.
mockup: not required — small fixes to screens punch list #516 already drew
---

# Small pay fixes on a phone

Written 2026-12-24. It follows punch list #516 (`to-dos/people-pay-on-a-phone/README.md`, v2.9831 to v2.9845).

## The ask

> Under People, a phone offers what a desk offers.

That is the goal the managing session set on 2026-12-24, in its own words, for five sessions working side by side.
This card is the pay tabs' share. The other four are Hours, Users, Subs and the wide tables of the tabs that are not pay.

## What the audit found

It read the code at commit `693fd6bcfb` and ran nothing. A phone is 640 px wide and under (`useNarrowViewport640`).
No pay screen takes an action away on a phone. These are the gaps left.

1. **Print ledger fails without a word.** `PayLedgerPrintWindow` calls `openPayStubWindow` and ignores a `false`
   answer. When the browser refuses the new tab, nothing happens. Pay reports already fall back to the in-app
   `PayStubViewModal`, on a phone and wherever the tab is refused.
2. **Balances leaves out three facts** (`PeoplePayLedgerView`). A phone does not draw the date of a charge or credit
   that sits on no report, the dates and week number of a week with no report yet, or the paid meter. One sentence
   names "the Pay to here column", which a phone does not have.
3. **Facts that live only in hover text.** A touch cannot hover. Payments: a payment's source id, its *read from the
   memo* note and its exact paid time. Offsets: why **Apply** is dead for an employee credit. Employment: what *Avg*,
   *Paid*, *Due* and *Upcoming* mean, the account-link chip, why **Schedule** is dead and the office wage note.
   Overhead: what each metric means.
4. **Overhead's charts need a mouse.** `OverheadPoolTrendCard` draws 90 bars about 3 px wide on a phone, with a
   readout that follows the mouse. `OverheadLensModal` keeps each week's sum in an SVG `<title>`, and its grid holds
   `minmax(300px, 1fr)`.
5. **Cramped windows.** `PersonOffsetFormModal` holds `minWidth: 320` with no `maxWidth`. `PersonMoneyLedgerModal`
   keeps fixed 64 px and 100 px columns that squeeze the job names. The month schedule window Employment opens is
   dense.

## The decision

- A desk draws as it did. Where a fact moves from hover text into words, a desk gets the words too only where they
  cost it nothing.
- The parts #516 made are reused: `PAY_WINDOW_PHONE_CSS` and `data-pay-window`, `data-phone-stack`, `PhoneSheet`,
  `usePhoneListPick`. No second way is made.
- No database migration and no edge function change.
- `src/pages/People.tsx` belongs to the Hours session. This card does not need it.
- Each PR is opened and left for the owner. Auto-merge is not armed, on the owner's word of 2026-12-25.

## The plan

Each PR is cut from `main` and stands alone. A trial merge of all five with this card was clean, so they merge in any order.

| PR | What | Where | Opened as |
|---|---|---|---|
| 1 | Print ledger opens the paper in the app when the browser refuses a tab, and always on a phone | `PayLedgerPrintWindow.tsx` | #11509 |
| 2 | Balances draws the date, the week's dates and number, and says *Pay to here* at both widths | `PeoplePayLedgerView.tsx` | #11510 |
| 3 | Hover text becomes words a touch can read, and a dead press says why | `PayRunPaymentsView.tsx`, `PeopleOffsetsTab.tsx`, `PeopleEmploymentTab.tsx`, `PeopleOverheadTab.tsx`, `PhoneWords.tsx` | #11511 |
| 4 | Overhead's charts take a thumb: a day picker on the pool chart, a tap on a week in the lens window | `OverheadPoolTrendCard.tsx`, `OverheadLensModal.tsx`, `lib/chartBarAtX.ts` | #11512 |
| 5 | The cramped windows fit a phone | `PersonOffsetFormModal.tsx`, `PersonMoneyLedgerModal.tsx` with `PersonLedgerJobsList.tsx`, `EmploymentMonthScheduleModal.tsx`, `UserMonthScheduleSection.tsx` | #11513 |
| 6 | Two presses a measure at 375 px found small are 44 px: Payroll's three views, and an Overhead amount that opens its breakdown. The day pay is counted from, on Offsets, measured 24 px tall and already had a 44 px touch area, so it is held by a test and not changed | `PayrollViewSwitch.tsx`, `PeopleOverheadTab.tsx` with `src/lib/people/overheadValuePress.ts` | #11543, stacked on #11511 |

## What was decided on the way

- **The paid meter stays** on a Balances phone card. It stands on the payment chip's line, and only once something was paid. An empty meter said nothing.
- **A week with no report** shows its dates and its week number on a phone. A desk shows the dates alone, as it did.
- **The three lens cards keep their hover.** Each is one press that opens the lens window, and that window states the rule in full.
- **A tap on a week in a lens window** works at every width, since a tablet has no hover either. A desk draws as it did until a week is clicked.
- **`UserMonthScheduleSection` is shared** with the User Review window's month mode. A phone there gets the same padding and the same two month steps. Nothing else in it changed.

## How to verify

No session could sign in to the app while this was built, so each PR is held by a render test at phone width and by
`npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. The screens that the app's sample world can fill
were also looked at in a local preview at 375 px: Print ledger's in-app paper, a credit's date on Balances, the
Offsets, Employment and Overhead words, both Overhead charts, the offset form and the month schedule window. The
sample world has no pay reports, no payments and no job labor, so open reports, the Payments row and Jobs worked
were not seen drawn. A person closes the card on a real phone:

- **Print ledger… → Print** on an iPhone, from Balances and from a person's ledger window. The paper opens in the app
  and the phone's print sheet comes up.
- Balances at 375 px: a charge off any report shows its date, and a week with no report shows its dates and week number.
- Payments, Offsets, Employment and Overhead: each fact above reads without a hover.
- Overhead: a thumb can pick one day on the pool chart, and a tap on a week in a lens window shows its sum.
- The three windows of step 5 fit the screen with no sideways scroll.

---
name: "People pay on a phone"
number: 516
group: close
status: asked and planned 2026-12-17 · the plan taken whole the same day · built · PR 1, the Pay run's rows, sheet and header, in v2.9831 · PR 2, Draft Payroll and the pay windows, in v2.9837 · PR 3, People pay config, in v2.9838 · PR 4, Offsets, in v2.9840 · PR 5, Payments and Balances, in v2.9842 · PR 6, Employment, in v2.9843 · PR 7, Overhead, in v2.9844 · PR 8, the new phone layout for the controller, in v2.9845
summary: >
  A phone had the People, Pay tabs and could hardly use them. The Pay run was a table three screens wide, with
  Record payment two screens to the right. This card gives a phone what a desk has: rows that open a sheet, a
  short header, and the same for the windows and the other Pay tabs.
next: The owner's own look on their phone, signed in with the payroll login, since this screen pays people. Then delete the folder.
size: L as a train of eight (M · M · S · M · S · S · M · S)
blocker: The owner's own look.
---

# People pay on a phone

Written 2026-12-17. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name and amount in it is made up.

## The ask

> I need to offer the same capability on mobile as I do in desktop, can you help me come up with a plan to do so?

It came with two pictures of People, Pay: one from a phone and one from a desk. The plan was read back, and then:

> I like what you have proposed. Please build the entire plan and let me know when it is live. Testing along the way, asking yourself, is this the best we can do?

## The decision

- The phone in the picture was signed in with a login that has no pay access, so it showed Hours alone. The owner's own payroll login is the one to use. No login was given pay access.
- **Record payment** stands in the report's sheet and never on the row, so a scroll cannot press it.
- The new Pay run goes to every phone. It does not wait behind **New phone layout**.
- **New phone layout** is offered to controllers too, since they run payroll.
- The other People groups wait until Pay is done. The wide tables found there are Writeups and Housing.
- A desk stays as it is.

## The plan

| PR | What | Where |
|---|---|---|
| 1 | The Pay run's rows, the report's sheet, the short header with More | `PeoplePayStubsTab.tsx`, `PayRunPhone*.tsx`, `PayRunReportSheet.tsx`, `lib/pay/payRunReport.ts` |
| 2 | Draft Payroll's rows, and presses a thumb tall in the pay windows | `components/pay/` |
| 3 | Pay setup: everyone's wage in a list | the Users tab's Pay lens, `lib/people/usersTabLens.ts` |
| 4 | Offsets as rows | `PeopleOffsetsTab.tsx` |
| 5 | Payments as rows | `PayRunPaymentsView.tsx` |
| 6 | Employment: the list, then one person with a way back | `PeopleEmploymentTab.tsx` |
| 7 | Overhead's tables as rows | `PeopleOverheadTab.tsx` |
| 8 | New phone layout offered to controllers | `lib/phoneLayout/newPhoneLayout.ts` |

## How to verify

At 375 × 812 in the lens's sealed frame, on invented people, so nothing reaches the live data. The sample world has no pay reports: add some to the frame's own copy, then go to another tab and back, since a reload loses them.

- No screen of Pay scrolls sideways.
- Every press is 44 px tall, or has that reach.
- **Print** is looked at on an iPhone. Safari refuses a tab opened after a wait, so a phone prints the report from the window it is read in.

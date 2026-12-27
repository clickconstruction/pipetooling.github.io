---
name: "Payroll run on a phone"
number: 524
group: close
status: asked 2026-12-27 · the run mapped and walked on a phone the same day · three ways drawn · way 1's line that names the login in v2.9914 · a device's own sign out in v2.9916 · the small presses in v2.9917, so way 1 is whole · the owner picked way 2 on 2026-12-27, its four stops on the phone in v2.9918, its guide and the green line in v2.9919, so way 2 is whole · way 3 not picked, not built
summary: >
  The owner asked to run payroll from the phone and said it was a desk's alone. Payroll on a phone was built
  on 2026-12-17 (punch list #516), and the phone in the picture is signed in with a login that has Hours and
  no pay access. This card holds the map of the run, what a phone measured for each step, and three ways to
  go on: the payroll login on the phone, the pay week on one screen, and a pay pass of one person at a time.
next: The owner runs one pay week on the phone, signed in with the payroll login, since this screen pays people. Then way 3 is picked, or the folder is deleted.
ask: owner · decide · Which login runs payroll on your phone?
size: S for way 1 · M as a train of two for way 2 (M · S) · L as a train of four for way 3 (M · M · S · S); left: nothing of ways 1 and 2
ver: v2.9914 · v2.9916 · v2.9917 · v2.9918 · v2.9919
blocker: The owner's own week on the phone.
---

# Payroll run on a phone

Written 2026-12-27. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name and amount in it is made up.

## The ask

> I want to be able to run payroll from my phone, can you help me come up with a way to do this? right now the features are only avilable on desktop

It came with a picture of People → Pay → Hours → *Week & sessions* on an iPhone.

## What the picture shows

The phone is signed in with an assistant's login.
Three things in the picture say so.
The line *Hours history before Dec 13, 2026 is not available for your role* is drawn for an assistant alone (`useAssistantHoursWindow`).
The page has four sections and no Review or Feedback.
Pay has no second line, since Hours is the only Pay tab that login may open.

An assistant has no Payroll on any device (`usePeopleAccess`, and `has_payroll_access()` in the database).
A link to Payroll lands that login on Users with *Payroll is for the controller*.
So the phone is not missing a feature a desk has. The login is.

Card #516 found the same on 2026-12-17 and wrote: *The owner's own payroll login is the one to use.*
Ten days later the phone is still on the other login.
One likely reason is that **Sign out** ends that login on every device (`supabase.auth.signOut()` with no scope, in `Layout.tsx` and `Settings.tsx`), so a swap on the phone signs the desk out.

## Which login it was

The owner then read it as a fault: signed in as a dev, and Pay looked like a login with no pay access.
The phone's installed app holds a second login of the owner's own, in the assistant role.
The app's activity record for 2026-12-27 has the minutes on People → Hours on that second login, and none on the dev login.
On 2026-12-17, the day of card #516's picture, it was the same login.
So the gate was right, and nothing on the screen said which login the phone held.
v2.9914 draws that: *Signed in as* the name and the role, *Payroll is not on this login*, and who it opens for.

## The run as it is

The app records payroll. It sends no money. A person pays in Cash App, Mercury or by check, then records it.

| # | Step | Where | Who | A normal week |
|---|---|---|---|---|
| 1 | Approve the hours | People → Pay → Hours: **Approvals**, a person, **Open approvals**, **Approve everything** | a dev, the controller, a pay-approved leader, an assistant | yes |
| 2 | Mend wrong time | **Match sessions**, **Align hours**, the grid, **+ Add session** | the same | when something is off |
| 3 | Open the week | People → Pay → Payroll: **Draft payroll** and its week, or the green line on Hours | a dev, the controller, a pay-approved leader | yes |
| 4 | Make the reports | **Generate N reports**, or **Report** on a row | the same | yes |
| 5 | Change what is owed | a report's **Less** and **Additional**; People → Pay → Offsets | the same | when there is something |
| 6 | Send the money | outside the app | whoever pays | yes |
| 7 | Record it | **Record payment** on the row: amount, day, how it was sent, a note | a dev, the controller, a pay-approved leader | yes, once a person |
| 8 | Mark the bank lines | Job Parts Tally → Transactions: **Mark payroll** | the same | bookkeeping, a day or two later |

Beside the run: Balances and Payments (a dev and the controller), Plan payouts, Match Cash App, Pay setup, the year calendar, and the catch-up for earlier weeks with no report.
A salaried person's set week enters step 3 by itself. Unpaid time off has to be entered before step 4.

## What a phone measured

Walked 2026-12-27 in the lens's sealed frame at 393 × 852 and 375 × 812, dark theme, on invented people with pay rows added to the frame's own copy. No live row was read or written. The same result at both sizes.

| Step | As a dev | As an assistant |
|---|---|---|
| Hours: the three views, a person's screen, the approvals queue, **Approve everything** and its confirm | fits, no sideways scroll, presses 44 px | the same |
| The green line and **Draft payroll for Dec 20–26 →** | drawn after an approval | not drawn |
| The green line on a phone since v2.9919, **Pay week Dec 20–26 →** | drawn after an approval, 44 px tall. Its press opens Payroll on the stops and no window | not drawn |
| Payroll: the Pay run list | fits. **Open**, **Paid** and **All** stand 42 px. *show all* is 20 px tall | no Payroll tab |
| Draft Payroll window | fills the screen, one row a person | refused |
| **Generate 5 reports** and its confirm | pressed. Five reports made, the rows turned to **Record payment** and **View** | refused |
| **Record payment** window | fits. Pressed **Confirm**. The report read paid | refused |
| **View**, the report sheet, **Less** window | fit. On the sheet **Less** and **Additional** stand 26 px tall | refused |
| **More**: Plan payouts, Match Cash App | fit. Each window's **×** is 20 to 32 px wide | refused |
| Balances, Payments, Offsets and **+ Add Offset**, Employment | fit, tables drawn as rows | refused |
| Tally → Transactions | the page fits. **Mark payroll** was not pressed, since the sample company has no bank lines | refused |
| The pay week's four stops (v2.9918) | fit at both sizes, no sideways scroll, no press of the stops under 44 px. **Generate 5 reports**, **Record payment**, a row's report, the week before, **All pay reports**, **Draft payroll Dec 20–26**, **Open Tally** and **Open 5 approvals** each pressed | no Payroll tab, nothing new |

Not looked at: a real iPhone, the keyboard over the Record payment window, Print, and **Mark payroll** with bank lines.
The hold on stop 2 was not seen in the frame: the page leaves sample accounts out of the logins it matches a waiting session to, and the frame's people are sample accounts. Its tests cover it.
After an approval the frame's Approvals count did not drop. The frame answers that call with a fixed reply, so this says nothing of the live app.

For five people with hours already approved the run is about 20 presses: three to make the reports, three a person to record, and one to Tally.
On the stops the reports take two, since the week is open already.

## The three ways

| | Way 1. The payroll login | Way 2. The pay week on one screen | Way 3. The pay pass |
|---|---|---|---|
| What | The phone signs in with a login that has pay access. The app says why Payroll is missing on a login without it. A phone can sign out by itself. | On a phone, Payroll opens on the week as four stops in order: Hours, Pay reports, Pay, Bank. Each press opens a window that exists. | One card a person: the amount, a copy press, the method from last time, one press to record, then the next person. |
| Build | none to try it, then one small PR | two PRs | three or four PRs |
| Migration | none | none | none planned |
| Left at the desk | a role change | nothing in a normal week | Less and Additional, a split payment, the Cash App file |
| Risk | whoever holds the phone holds payroll | a second door onto the same windows | one press records real pay, and #516 kept that press off the row |

**The pick offered: way 1 now, then way 2.**
Way 1 is the reason the phone shows no payroll and costs nothing to try.
Way 2 puts the order of the week on the screen and adds no new way to record a payment.
Way 3's remembered method can join way 2 as a third PR after two pay weeks.
The owner picked way 2 on 2026-12-27, beside way 1. Way 3 is not picked.

The other door for way 1 is to make the phone's login a controller.
That is a role change by a dev at a desk, and the person then reads every wage on every screen.
It is the owner's call and nothing here does it.

## The plan, once a way is picked

| PR | What | Where |
|---|---|---|
| 1 (way 1) | Built in v2.9914: Pay names the login and says why Payroll is missing (`payLoginLine.ts`, `PeoplePayLoginLine.tsx`). Built in v2.9916: **Sign out on this device** beside **Sign out everywhere**, in the gear menu, the More sheet and Settings (`signOutReach.ts`). Built in v2.9917: the presses that measured under 44 px, each a fingertip on a phone (the filter, *show all*, the sheet's Less and Additional, each pay window's ×, the green line's ×). | `People.tsx` where Pay draws for a login with Hours alone, `Layout.tsx` and `Settings.tsx` (`signOut({ scope: 'local' })`, as `impersonationExit.ts` has it), `PayRunReportSheet.tsx`, `PeoplePayStubsTab.tsx` |
| 2 (way 2) | Built in v2.9918: a kernel that works the four stops out, and the screen. A phone opens Payroll on the week, **Generate** holds a person whose hours wait on approval and names them, and **All pay reports** opens the list as it was. | `src/lib/pay/payWeekStops.ts` over `draftPayrollBars.ts`, `missingPayReports.ts` and `payRunReport.ts`; `PayWeekStops.tsx`, drawn by the phone branch in `PeoplePayStubsTab.tsx` from what `People.tsx` hands it |
| 3 (way 2) | Built in v2.9919: the guide rewritten around the four stops, with **3. Pay** new, and the green line on Hours landing on the stops on a phone with the words **Pay week** and its dates. | `src/content/help/run-the-pay-week.md`, `clear-the-hours-approvals-backlog.md`, `payWeekLinks.ts` (`hoursApprovedLandsOnStops`), `People.tsx`; `HoursApprovedNudgeChip.tsx` reads its words from the kernel and is not changed |
| 4 (from way 3) | Record payment remembers how each person was paid last | `RecordPayStubPaymentModal.tsx`, `recordPayStubPayment.ts` |

Rules carried from #516, #520 and #523: a desk draws as it did, the new parts reuse `PAY_WINDOW_PHONE_CSS`, `phoneThumbPressesCss`, `data-phone-stack` and `PhoneSheet`, and no window gets a second copy.

## How to verify

In the lens's sealed frame, as #516 says. The frame takes writes into its own copy, so **Generate** and **Record payment** can be pressed there.
Pay rows to add: `people_pay_config`, `people_hours`, `hours_days_correct`, and for an earlier week `pay_stubs`, `pay_stub_days` and `pay_stub_payments`.
Hold the frame's clock on a Sunday morning so **Draft payroll** names the week before.
The Generate confirm and the Record payment window carry no `role="dialog"`, so find them by their buttons.
The stops are `[data-pay-week-stops]`, each stop `[data-pay-week-stop]` with its `data-state`.
Never run a pay step on live rows for a look.

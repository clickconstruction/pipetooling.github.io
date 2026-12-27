---
title: run the pay week from Hours to Tally
category: Office
roles: dev, master_technician, controller
keywords: phone, mobile, pay week, stops, four stops, all pay reports, payroll, hours, approve, draft payroll, generate, pay reports, pay run, week band, tally, mark payroll, checklist, next step, weekly, no payroll, login, signed in, second login
order: 62
---

The pay week is four stops in order. The stops are Hours, Pay reports, Pay and Bank. Each stop points at the next one, so you can run the week without remembering the order.

On a phone, **People → Pay → Payroll** opens on the four stops. At a desk the same four are on three pages. The app records payroll and sends no money.

## 1. Hours

You open **People → Hours**. You approve the week's sessions from the grid cells or the {{button:outline|Hours approvals}} queue. Or you tap {{button:green|Approve all}} on a pending week. Unapproved time is missing from payroll, the Hours grid and the Overhead numbers. So this comes first.

As soon as something is approved, a green chip appears at the top of the Hours tab:

:::example After approving
{{chip:green|6 sessions approved}} &nbsp; **Draft payroll for Aug 24 – 30 →** &nbsp; ×
:::

You tap the link and land on the next stop with the pay week already selected. The chip clears when you open Draft Payroll or dismiss it. Assistants approve hours too but do not see the chip. The next stop is pay data.

On a phone the link reads **Pay week Aug 24–30 →**. The link opens Payroll on the four stops of that week and opens no window.

## 2. Pay reports

You open **People → Pay → Payroll** and press {{button:blue|Draft payroll Aug 24–30}}. The button names the week it opens on. The period is the last complete Sun to Sat pay week. You tap {{button:blue|Generate 6 reports}} to make a report for everyone with pay due and no report yet. The button counts them. A report that does not generate stays in the window with the reason and {{button:outline|Try again ▸}}. The rest still generate. You tap {{button:blue|Report}} on a row to make one person's. Either way nothing opens on its own. The row turns into {{button:outline|View}} and {{button:green|Record payment}}. A toast, a small popup note, says the report is there. A salaried person whose whole week is unpaid time off comes to $0 and is left out. So does one who had not started yet. The count beside the button is the list the button uses.

**The window reads as bars.** The bar under the dates adds the period up. Green is paid, blue is owed, and hatched is no report yet. Each part names its figure and its share. The caption counts paid against the people with pay due this period. Each row's **Cash due** is a small bar of the same colours. It reads *paid Fri* when the report is paid. A report with nothing paid on it shows {{button:blue|Record payment}} there instead. A row whose days still need the Correct mark shows *Review* beside the bar. The $ column draws the cents smaller. A small line under a salaried figure names the hours that person's set week pays. The line reads *salary 8h* for 8 hours on weekdays. A set week of 6-hour days reads *salary 6h*. A week whose days differ reads its total, such as *salary 36h wk*. Those hours come from the set week and never from the clock. An amber dot on a row means that person has a clock session still waiting on approval. The chip {{chip:yellow|3 sessions await approval ›}} in the button row opens the Hours tab on the period.

When every person with pay due has a report, a green line appears under the buttons:

:::example After generating
Every report for this period is generated. Next: mark the payroll transactions on Tally so they resolve without touching job spend. &nbsp; **Open Tally →**
:::

## 3. Pay

You send the money the way you always do, by Cash App, the bank or a check. The app sends none of it.

Then you record each payment. You press {{button:green|Record payment}} on that person's row. The window asks for the amount, the day, how it was sent and a note. You press {{button:green|Confirm}} and the report reads paid.

- A part payment leaves the report open. The row reads *Partial* and shows what is left.
- {{button:outline|View}} on a row opens the whole report.
- On a phone, stop 3 counts who is paid and adds up what is left to send.

## 4. Bank

You open **Job Parts Tally → Transactions**. The payroll run shows up as a bank transaction like any other purchase. On each one with no jobs assigned, you press {{button:outline|Mark payroll}} and confirm. It resolves without a job split, so job spend is not double-counted. Anyone with payroll access can do this: a dev, a controller, or a pay-approved leader. The auto-mark **rules** are for a dev or the controller. See [mark payroll transactions in the tally](?g=tally-payroll-marking).

## Reading the Pay run table

**People → Pay → Payroll → Pay run** lists every generated report, newest first. A tinted band opens each week. It shows where one week's reports end and the next begin. It also adds the week up for you:

:::example A week band
**7/26–8/1** `w31` · 5 reports · **181.20 h** · **$4,295.83** gross · 4 open
:::

- The band names the period and its week number. Then it shows the run's report count, hours and gross pay, the pay before anything comes off. Last it shows how many of those reports are still open, meaning unpaid or partial.
- Bands follow the rows as they sit. {{chip:gray|Open}}, {{chip:gray|Paid}} and {{chip:gray|All}} each band their own rows. A name search leaves one band per week that person was paid in.
- A report generated late for an earlier week sits where it was created. It opens its own band for that week. The table never re-sorts your history.

## The line over the table

The figures over the table are the filter. You press one to see its reports:

- **Open** is blue. It shows how many reports are unpaid or part paid, and what is left to pay on them.
- **Paid** is green. It counts the reports that are paid in full.
- **All** counts every report.

**No report yet** is hatched and stands apart. It counts the weeks with clocked time and no report. Press it for the list. The guide [catch up on payroll weeks that never got a report](/help/catch-up-on-unreported-payroll-weeks) covers those weeks.

The small search at the right finds a person. The figures then count that person alone.

## Doing it on a phone

On a phone **People → Pay → Payroll** opens on the pay week. The week reads as four stops in order. Each stop says where the week stands and offers the next press.

:::example The pay week on a phone
**Pay week Dec 20–26** · w52 · 5 people

**1 Hours** · 3 sessions wait on approval for 2 people. &nbsp; {{button:outline|Open 3 approvals}}

**2 Pay reports** · 5 people have hours and no report. &nbsp; {{button:blue|Generate 3 reports}}

**3 Pay** · The reports come first.

**4 Bank** · Mark the payroll lines on Tally.
:::

- **Hours** counts the sessions that wait on approval. {{button:outline|Open 3 approvals}} opens the queue.
- **Pay reports** counts who has hours and no report. {{button:blue|Generate 3 reports}} makes the reports that are ready.
- A person whose hours wait on approval is held. A line under the button names them.
- **Pay** lists the week's reports, the unpaid ones first. {{button:green|Record payment}} beside a name opens the same window as before.
- You tap a name on **Pay** and the report opens from the bottom of the screen.
- **Bank** offers {{button:outline|Open Tally}} once a payment is recorded.
- {{button:outline|‹}} and {{button:outline|›}} beside the week move a week at a time.
- {{button:outline|All pay reports}} at the foot opens the list of every report. {{button:outline|‹ Pay week}} goes back.

The list is rows under the same week bands. Each row shows the name, the hours, what is left to pay and whether it was paid. You tap a row and the report opens from the bottom of the screen.

:::example A report on a phone
**Ben Sample** · 12/6–12 · Partial

Balance **$624.00** &nbsp; {{button:outline|Copy}}

{{button:green|Record payment}}

{{button:outline|View}} {{button:outline|Print}}
:::

- On the list, {{button:green|Record payment}} is on the report and never on the row. A scroll cannot press it by accident.
- The report stays open after you record a payment, so you see the new balance.
- You tap the amount beside **Less** or **Additional** to change its lines.
- {{button:outline|Payment details}}, {{button:outline|Year calendar}} and {{button:outline|Delete pay report}} are further down the report.
- {{button:blue|Draft payroll}} is at the top of the list and names its week. {{button:outline|More}} beside it holds **Plan payouts**, **Match Cash App** and **Pay setup**.

**Draft Payroll on a phone** fills the screen, one row a person. {{button:outline|‹}} and {{button:outline|›}} move a week at a time. You tap the week between them to pick other days. Each row ends in the press that person needs next:

- {{button:blue|Report}} when there is no report yet.
- {{button:green|Record payment}} when the report is not fully paid.
- {{button:outline|View}} on any report.

Every other pay window fits the phone too. {{button:outline|Print}} opens the summary in the app, with its own {{button:outline|Print}} button.

## If a stop doesn't offer the next

- No **Payroll** under Pay: the login you are on has no pay access. A grey line under the sections names the login and its role. Payroll opens for a dev, the controller and a pay-approved leader. A phone can hold a different login from your desk. You sign in there with the login that has pay access.
- No chip after approving: the chip shows only for people with pay access. It shows only on the Hours tab of People. Approvals from the Dashboard's My Team section do not raise it. You open Hours and it will be there after the next approval.
- No green line on Draft Payroll: someone with hours still has no report. The grey line above the table says who.
- A grey **Generate** on the phone's stop 2: everyone with no report has hours that wait on approval. You press {{button:outline|Open 3 approvals}} on stop 1 first.
- A name under *Held* on stop 2: that person has a session waiting on approval. You approve it and the name joins the count.
- No {{button:outline|Open Tally}} on stop 4: no payment is recorded for the week yet.
- No **Mark payroll** on a transaction: it already has job splits. You remove them first, or leave it. A transaction split to jobs is not payroll.

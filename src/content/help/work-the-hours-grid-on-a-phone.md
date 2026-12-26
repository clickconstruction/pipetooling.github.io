---
title: work the hours grid on a phone
category: Office
roles: dev, master_technician, assistant, controller
keywords: hours grid, mobile, phone, day sheet, on the clock, green cell, pending sessions, my time, tap, odometer
---

On a phone, **People → Hours** opens on three views. One switch stays at the top and moves between them.

- **Who's in**: everyone clocked in right now. The list shows when they came in, the job in words or {{chip:yellow|no job}}, and the session so far. Below the clocked-in list is who worked today and has left.
- **Approvals**: everyone with hours waiting, the longest-waiting first. The list shows the days, the sessions and the hours.
- **Week & sessions**: the clock strip, the grid and the sessions, described below.

You tap a person in either list and their own screen opens. The person's screen shows what they are on now, the week so far, what is waiting, and **Approve**.

With pay access, {{button:outline|Review Hours}} sits under the switch on all three views. After you approve hours, a green line appears above the button. The green line counts what you approved and offers **Draft payroll** for the pay week. You press **Draft payroll** and Draft Payroll opens on Payroll.

## The grid

Under **Week & sessions**, the grid trades its tiny desktop targets for one simple rule. The rule is **tap the day, act in the sheet**. Every cell is one big button. There is no fiddly badge or corner icon to hit.

## Reading the grid

Each cell shows the day's hours with its status as a small word underneath:

- {{chip:yellow|2 pending}}: sessions on that day are awaiting approval
- {{chip:red|no job}}: the day is marked Correct but has hours with no job assignment
- A small teal dot means the day has clock detail to open in My Time
- {{chip:green|7:38 on the clock}}: the person is still clocked in. The cell is green and shows the day so far.

A green cell does not open the sheet. You tap it and the person's **My Time** opens for that day. So there is no hours box to type in while they are on the clock. The same goes for an amber cell that says *left open*. [A green box on the grid](/help/approve-my-teams-hours#a-green-box-on-the-grid) says what each one means.

## The day sheet

You tap any cell and a sheet slides up from the bottom for that person and day:

:::example Calvin · Wed Aug 12
**1:25:01** {{button:blue|Save}}

{{chip:yellow|3 pending sessions · +1.42 h}} — Review and approve ›

{{chip:green|Open My Time}} — Sessions, jobs, and the day editor ›
:::

- **The hours box** is where you type the day's hours. You press {{button:blue|Save}} or Enter. The box follows the same rules as the desktop cells, including the offer to record a matching manual session.
- **Review and approve** opens the same pending-sessions list the desktop's amber badge shows, with per-session approve.
- **Open My Time** jumps to the person's day detail: sessions, jobs, and the day editor.
- On days marked **Correct**, the hours box locks and a **view audit** row appears instead.

On desktop the layout stays as it was. The inline hours boxes, the amber pending badge, and the teal corner all work as before.

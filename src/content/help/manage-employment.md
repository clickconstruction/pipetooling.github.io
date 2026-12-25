---
title: manage employment dates for my team
category: Office
roles: dev, master_technician, assistant, controller
keywords: employment, start date, end date, hire date, salaried, roster, archived, pay
order: 55
---

The Employment tab on the People page is one place to see and manage each person's employment details. Open People → Pay → Employment to find it.

**Employment** is a view in the Pay row, beside Hours and Payroll.

## Finding a person

The left side lists every employee. An employee here is anyone with a login account plus the roster people added by hand. Subcontractors are left out. Subcontractors are not employees, so they have no employment dates, pay setup, or time off. The list is grouped into **Salaried** and **Hourly** sections so each pay model is easy to scan. Use the search box to filter by name. Expand **Archived** at the bottom to see people who no longer appear elsewhere.

On a phone the list comes first. You tap a person and their page takes the list's place. **All people** at the top brings the list back, and so does your phone's own Back.

A desk shows some notes when the mouse rests on a thing. A phone shows them as words. **What these four mean** opens under the four pay figures. A line under the two wage boxes says what the Office wage is for. A person with no login has a grey **Schedule**, and a line under their name says why.

Each row shows quick chips about how the person is set up:

- {{chip:blue|Salaried}}: this person is paid a set week and not by the clock. The week is 8 hours on weekdays unless their desk sets another. Inside the Salaried group the chip is omitted. Instead {{chip:yellow|no workday template}} warns when their schedule has not been set up yet.
- {{chip:gray|records hours}}: a salaried person who still logs hours for record-keeping.
- {{chip:yellow|Name matches a different login user}}: the roster row is linked to one login account. But the person's name matches a different one. Fix the name, since pay screens match people by name.
- {{chip:gray|Linked by name only}} or {{chip:gray|No login user}}: informational. These chips say how, or whether, this roster row connects to a login account.

## The header: schedule, pay history, and pay totals

With a person selected, the header row offers two buttons and four totals:

- {{button:blue|Schedule}} opens a large month view of their upcoming schedule. The month view shows dispatch blocks and clock sessions day by day, starting today. Use the arrows to page a month back or forward. The button is disabled for roster rows with no login account, since schedules belong to logins. On a phone the month view fills the screen, and its two arrows are a fingertip wide.
- {{button:blue|Pay history}} lists every payment recorded against their pay reports. Each payment shows its date, amount and note. Newest come first, over the last 90 days. A button at the bottom loads 90 more days at a time. Each payment links to the full **Pay report** it belongs to.
- **Avg**: average paid per week. Only weeks that received a payment count. The matching per-year figure sits underneath.
- **Paid**: everything ever paid to this person.
- **Due**: generated pay reports not yet fully paid. The Due figure turns orange when anything is owed.
- **Upcoming**: estimated pay for hours worked since their last pay report.

## Setting employment dates

1. Select the person on the left.
2. In the **Employment dates** card, set the **Start** date. The Start date is their first working day. When someone leaves, set the **End** date. The End date is their last working day. Both use company calendar dates.
3. Press {{button:blue|Save}}.

Leave the end date empty while the person still works here.

A person who left and came back has more than one stint. The card keeps the current stint's dates. A line under them names the earlier stints. Tenure counts from the day they came back. Salaried pay still counts the days of every stint. See *bring back a teammate who left*.

:::example Why dates matter for salaried people
A salaried person is credited each day of their set week on pay reports. The default week is 8 hours on weekdays. Setting the start and end dates
keeps that credit inside their actual employment — someone hired mid-week isn't credited for the
Monday before they started, and someone who left stops accruing days.
:::

## Pay setup

The **Pay setup** card on each person sets how they're paid. Changes save automatically after a moment.

- **Hourly wage**: the rate used everywhere, including for salaried people. A salaried person's pay is this rate × the hours of their set week. By default the week is 8 hours on weekdays.
- **Office wage**: an optional second rate for office, bid or unassigned time. Hourly people only. The office wage does not apply to salaried people.
- **Salaried**: a slider switch to a set week. The line beside the switch names the days and hours the person is credited, such as *8 h Mon to Fri*. Clock time never changes that credit. The switch leaves the week as it is. To set a week that is not 8 hours on weekdays, see [set someone's working hours](/help/set-someones-working-hours). Turning it **off** asks for confirmation first, because it permanently deletes the person's workday schedule. Turning it back on does not restore the schedule.
- **Record hours anyway**: shown for salaried people only. The person's logged hours appear on the Hours grids for record-keeping. But pay stays on the set week.

:::example Switching someone to salaried
Check {{chip:blue|Salaried}}, then set up their **Salaried workday** card below (start time, one
block or two). Their scheduled sessions start appearing automatically — they no longer clock in
or out.
:::

## Salaried workday schedule

For salaried people, the **Salaried workday** card edits their daily schedule right here. The card has the same settings as Settings → Salaried workday. The settings are a continuous or split day, start time, weekends, and a custom schedule for a single date. A dev or the controller changes the usual day. Everyone else reads it there with its fields off. A custom schedule for a single date is still theirs to save. If the card says no login user matches the person's name, fix the roster name or invite them first. A person who still clocks in by hand before their start keeps that punch as their day. The app adds no scheduled session over it.

## Recording time off

The **Time off** card lists a person's time off. The card lets you add or remove ranges. Ranges use company calendar dates, inclusive. Time off always clears the person's scheduled salary sessions for those days.

For **salaried** people you choose the kind:

- {{chip:yellow|Unpaid}}: the days are not paid. Unpaid days reduce the salaried credit on pay reports.
- {{chip:green|Paid}}: the person keeps their pay for those days. Paid days just do not appear on the schedule.

Hourly people can have time off recorded too. But the record is informational. Hourly pay already follows the hours they log.

:::example Vacation for a salaried tech
Select the person, add a range for their vacation week, and pick **Paid**. Their calendar shows
the time off, the on-shift strip skips them, and their pay report still credits the full week.
:::

People can also add their own **unpaid** time off from Settings. The salaried-workdays bulk modal on the Hours tab still handles marking many people at once.

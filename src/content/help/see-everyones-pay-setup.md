---
title: see everyone's pay setup
category: Billing & Money
roles: dev, master_technician, controller
keywords: pay config, wages, hourly wage, office rate, salary, salaried, record hours, vehicle deal, workday, pay lens, users lens, account lens, training mode, supervision
order: 30
---
Wages, office rates, salary flags and vehicle deals used to live in a pop-up on the Payroll tab. Roles, training mode and supervision lived in Settings.

Both are now **lenses** on People → Users. A lens is the same roster, grouped the same way, with a different set of columns.

## Switch the lens

Beside the search on People → Users you find {{button:outline|Contact}}, {{button:outline|Account}} and {{button:outline|Pay}}. Contact is the row you know. The Pay lens needs pay access. A phone has the same lenses.

The Payroll tab's {{button:outline|Pay setup ↗}} button opens the Pay lens directly. The address `/people?tab=users&lens=pay` is the same door.

## The Pay lens

There is one row per person, every pay-config person included. People without a login stay visible here:

- **Hourly $** and **Office $** are the wages. The office rate is optional and greyed out for salaried people. Blank means the same as the hourly wage.
- **Salary** pays the person's set week at the hourly wage, whatever the clock says. The week is 8 hours on weekdays unless their desk sets another. The tick leaves the week as it is. A ⏱ beside an unticked box means a workday template still exists for that login. Unticking Salary clears it.
- **Rec. hrs** records real hours alongside the salaried credit.
- **Vehicle** is the deal behind the vehicle line on Review. Fuel stays on the jobs either way.
- {{button:outline|Workday…}} is for a salaried person with a login. It sets the day's start time, split, weekends and today's override.

Edits save on their own after a moment, exactly as the pop-up did.

## The Pay lens on a phone

Each person is one row with their wage. Someone with no wage reads *Wage not set*. You tap a row and their pay setup opens from the bottom of the screen:

:::example Pay setup on a phone
**Ben Sample**

Hourly wage **$32.00** · Office wage **Same as hourly** · Paid by **The hour** · Vehicle **None**
:::

You tap a value to change it. {{button:blue|Keep}} saves it and {{button:outline|Cancel}} leaves it alone. Nothing saves while you type.

The filter chips stay above the list. A chip you pick belongs to the lens you picked it in. Another lens opens on **Everyone**, so nobody is hidden by a chip you cannot see.

From Payroll you get here with {{button:outline|More}} and then **People pay config**.

## The Account lens

It shows the role, the last sign-in, **Training** and **Supervision**. Training is read-only mode. A dev, a controller or a pay-approved Leader may flip it, never on their own row. Supervision says whether the person can run a job or needs supervision. A **Desk** link covers what a row cannot hold: password, name, email, merge and archive.

## The Account lens on a phone

Each person is one row. Under the name you read their role and their last sign-in. A chip says *training mode*, *needs supervision* or *can run a job*. You tap a row and their account opens from the bottom of the screen:

:::example Account on a phone
**Ben Sample**

Role **Helper** · Sign-in **signed in 3d ago** · Training mode **Off** · Supervision **Needs supervision**
:::

You tap **Training mode** or **Supervision** to change it. {{button:blue|Keep}} saves it and {{button:outline|Cancel}} leaves it alone. The people who may tick the boxes on a computer may change them here. Your own account reads plain.

{{button:outline|Open desk}} goes to the person's Access & account. Password, name, email and archive are there.

## Related

- *open a person's desk* is one person, every control.
- *hire someone* is the one form that makes the rows this lens edits.

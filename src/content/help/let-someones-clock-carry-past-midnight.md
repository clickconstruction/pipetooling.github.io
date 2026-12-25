---
title: let someone's clock carry past midnight
category: Office
roles: dev, controller, master_technician, assistant
keywords: 11:59, clocked out at midnight, auto clock out, works past midnight, late night, night shift, overnight, carry past midnight, clock stops at midnight, odd hours, new session at midnight, closed that session
order: 23
---
Every night at 11:59 PM the app clocks everyone out. The clock out is right for a clock someone forgot. The clock out is wrong for a person who is still working. For that person you can turn on a switch. The app then starts a new session for them at 12:00 AM.

## Where it is

Open the person's desk under **People** and find **Hours & approvals**. The line is **Past midnight**. Tick **Clock carries past midnight**.

:::example Hours & approvals
**Past midnight** · Clock carries past midnight {{chip:green|on}}
At 11:59 PM their session ends, and a new one starts at 12:00 AM on the same job.
:::

The switch is off for everyone until someone turns it on.

## What the night looks like

With the switch on, a night that runs past midnight is two sessions.

- At 11:59 PM their session ends, as it does for everyone.
- At 12:00 AM a new session starts on the same job, with the same plan.
- The person clocks out when they stop.

The hours before midnight count on the first day. The hours after midnight count on the new day. No time between the two is lost.

The new session can take up to five minutes to show. A page left open over midnight reads the clock again by itself.

## Who can change it

A dev, a master, an assistant or the controller can change it. Nobody changes it on their own account, so ask someone else in the office. A dev is the one exception.

Anyone who can open the desk sees where the switch stands.

## If they forget to clock out

The session that started at 12:00 AM ends at the next 11:59 PM, like anyone's. The app does not carry it a second night. A clock out someone forgot costs one more day and no more.

## When you approve their hours

Each half of the night wears a mark in the approvals list.

- {{chip:blue|carried on past midnight}} is the half that ended at 11:59 PM. The end time of that half is right.
- {{chip:blue|started by the app at midnight}} is the half that began at 12:00 AM. Check its end time before you approve.

{{chip:blue|still clocked in at midnight}} is a different mark. Nobody clocked out of that session, so check the real end time. See [approve my team's hours](/help/approve-my-teams-hours).

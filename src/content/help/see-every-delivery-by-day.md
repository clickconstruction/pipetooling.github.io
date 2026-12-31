---
title: see every delivery by day
category: Office
roles: dev, master_technician, assistant, controller, estimator
keywords: deliveries, delivery, load, loads, truck, late, it's here, all of it is here, some is missing, came short, arrival, hour, needs a call, call the rep, rep, supply house, set the day, expected day, due, due today, not in, shipped, no day yet, purchase order, order log, procure, schedule, wait, materials, track
where: /materials?tab=deliveries
---

Deliveries on Materials lists every job's loads by the day each is due. A late load is first, with the call to make beside it.

Open [Materials, Deliveries](/materials?tab=deliveries). You find it under **Track**, after **On site**. The office and estimators have this tab.

## What the list reads

Nothing new is kept for this list. The list reads two things the app already has.

- A delivery on a GC job's schedule. The guide is [track what the work waits on](/help/track-what-the-work-waits-on).
- A line marked ordered on a bid's order log. The guide is [the procurement log](/help/build-a-submittal-package#the-procurement-log).

Lines on one bid with the same supplier number and due day show as one load. A line with no number stands alone. The first line names the load.

**Linked order** shows the order picked in Procure, if you can see it. The name stays hidden during a refresh until the app can read it again. **Supplier ref** is the number someone typed. With no pick, that number can still match one order by name when the load comes. If the row says **Different orders linked**, check the lines in Procure. Two picks on one load stop the parts from going into stock.

## Read the list

:::cards

:::card Needs a call

A load is here when its day has passed and it is not in. A load due today is here too when work it holds starts the next working day.

The office reads these loads on the Dashboard as well. The **Needs you** card says *A load needs a call*, and **Open Deliveries** brings you to this list.

When a person on site says a load came short, the office is told on their phones. The push reads *A load came short* and opens this list.

:::

:::card Today

Today holds what is due today and what came today. A load that came says *In*, with the hour when someone pressed **It's here**.

:::

:::card Each day ahead

Each later day has its own heading. A day with no load has no heading.

:::

:::card No day yet

A load is here when it was ordered and nobody has said when it comes.

:::

:::

Each row names the load, then where it stands. Under the name are the job and the work that waits on the load.

:::example A late load
**Cast iron, level 2** {{chip:red|due today, not in}}

Cedar Hollow Lofts. Rough-in, level 2 starts tomorrow and cannot without it.

{{button:blue|Call the rep}} Dana Whitlow at Larkspur Supply
:::

A load that came stays on the list for the day it came. After that day, check the site’s ledger for parts added to stock.

## Say a load came

The person on the job says a load came on their phone. The guide is [say a delivery came](/help/say-a-delivery-came). You can say it here too.

:::steps

1. Find the load. Every load with a day and a job has {{button:outline|It's here}}.

2. Press **It's here**. A sheet named **Arriving today** opens with that load.

3. Press {{button:green|All of it is here}}, or press **Some is missing** and type what did not come.

:::

A load that is all here reads *In* with its hour. Under its name is who took it in.

:::example A load that came short
**Copper, 3/4 in.** {{chip:yellow|due today · came short 11:40 am}}

9002 · Tamarack Court. Ana Reyes said what is missing: 2 boxes.

{{button:outline|It's here}}
:::

A short load stays where it was on the list. The work it holds stays held until someone says all of it is here.

An estimator who is not on the load's job cannot press. The sheet says so.

## If parts did not show up

**In** means the load came. It does not show that parts went into stock. Check the note under the order. If stock is not confirmed, ask the office to check the job first.

The first whole load that posts adds the full order to **Unsorted** once on that job. Another load can have the same order on a different day. If the order already posted, do not add those parts again.

The note says when the update is pending. If you took it in and the update stopped, look above the list for **Delivery**. Check the job, date and arrival time before you retry. A retry can still show up the next day.

Check the job first. If the parts already came in from the bill, leave them alone. Otherwise press **Retry inventory**. The app keeps the same arrival. [See how it matches an order](/help/say-a-delivery-came#when-the-parts-land-in-unsorted).

If you use the keyboard, focus stays on the button as the app checks the receipt. If the button goes away, focus moves to the result unless you moved elsewhere.

Stay on the delivery while the app checks the receipt. If you leave during that check, the retry stops. An update already sent can still finish. When you return, check the stock note before trying again.

## Call the rep

:::steps

1. Find the load under **Needs a call**.

2. Press {{button:blue|Call the rep}}. Your phone dials the rep named beside the press.

3. Ask for the new day. Then change the day on the row, as the next section says.

:::

The rep is the one on the job's account at that supply house. With none there, the app uses the house's default contact.

A row can say *No rep is on file*. Press **Open Supply houses** on that row and add the rep with a phone. The guide is [add a rep](/help/find-a-supply-house-and-its-rep#add-a-rep).

A row can say *This delivery names no supplier*. Nobody was named on the delivery when it was added. Press **Open GC projects**, open the project's schedule, and name the supplier there.

An estimator may not be able to open a load's job. The row then names the bid the order came from.

The app finds the house by its name. A delivery on a schedule must name the house exactly as Supply houses spells it.

## Set the day

:::steps

1. Find the load under **No day yet**.

2. Press **Set the day**. A date box opens on the row.

3. Pick the day the supplier gave you.

4. Press {{button:blue|Keep}}. Press **Cancel** to leave the load as it was.

:::

The load moves under its day. The same day shows on the job's schedule or on the bid's order log.

## Change a day

Every load that is not in shows its day after the word *Due*. The day is underlined. Press the day, pick the new one and press {{button:blue|Keep}}.

:::tryit

Open [Materials, Deliveries](/materials?tab=deliveries) and look under **Needs a call**. An empty list says *Nothing waiting on a delivery*.

:::

## What this page does not do

- No truck is followed on a map. The list knows the day the supplier gave.
- You cannot take a press back on this page. Clear a schedule's delivery on its schedule. Clear the delivered day on the order log.
- A load with no clear match needs the office to add the parts from the bill.
- A load does not hold a stage when its line's stage comes from the takeoff. That load is late only once its day has passed.

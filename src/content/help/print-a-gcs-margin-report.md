---
title: print what we made on a general contractor's work
category: Office
roles: dev, master_technician
keywords: margin report, gc margin, general contractor, builder, margin, profit, unpaid jobs, what we made, crew wages, pay of the day, cost of bidding, bids, estimate, print a report, gc report, 20 percent, margin we aim for, every job, ledger
order: 131
---
The **Margin report** says what we made on one general contractor's work. Its first line is our margin on their jobs. The job list starts on a new printed page. The owner and a dev can open it.

## Where it is

Open **Customers** and press the company. At the top of its page press {{button:outline|Margin report}}. The report opens by itself, ready to print.

The same press is on a builder's row in **Bids**, under **By builder**. It is also in a GC's opened row in **GC Review**.

## The bar at the top

The bar holds three values you can change. It does not print.

- **General contractor** is the company the report is about. Press its name to pick another.
- **Count jobs started on or after** is the day jobs count from. It opens at April 1, 2026. Empty it to count every job.
- **Margin we aim for** opens at 20%.

Press a value, type the new one and press {{button:blue|Keep}}. Then press {{button:blue|Print this report}}. To keep a copy, save it as a PDF from the print window.

## The first sheet

The first sentence gives two margins. Both are a share of what the jobs' prices add up to.

- **Unpaid jobs counted at our cost** takes off what each unpaid job cost us.
- **Unpaid money counted in full** takes off all of the unpaid money.

With nothing unpaid, the two are one margin. **How we get there** shows the sum line by line. It starts from the profit the app shows, which is the price less sub labor and parts.

**Unpaid jobs** lists each job with money unpaid, our cost on it and where it stands. A job that is part paid counts its share of our cost.

## Our crew's wages

Both margins count our own crew's wages on the jobs. The wages are their own line in **How we get there**, right under the profit the app shows.

Each clocked hour costs what that person was paid on the day it was clocked. A raise changes the hours after it and none before it.

A small line under the first sentence gives the old figure. It is what the margins read before the wages were counted. Each tile says it too.

**Our crew on their jobs** lists each job with its clocked hours, its wages and its profit before and after. The second sheet gains **Crew wages** and **After crew** for every job.

Some hours are on no pay report yet. They cost the person's wage today, and the sheet says how many. An hour with no pay on file counts as an hour and costs nothing. The sheet says how many of those too.

The wages show only when your account reads pay. That is a dev, and an owner approved for pay. For anyone else the sheet counts no wage and says so.

## The cost of bidding

Both margins count what it cost us to bid their work. It is the line **Bidding all of their bids** in **How we get there**.

The wages on bids with clocked time are measured. Some bids have no time on them. Then the sheet stretches the average across every bid and marks the line as an estimate.

A row under the margins shows both again, counting only the measured wages. **Bidding their work** splits the bids by trade and by outcome. In print, the tables and the estimate explanation stay together when they fit on one page.

Bids count from the same day jobs do. A bid's day is the day it was sent. A bid never sent reads the day it was added.

This line is pay too. It shows only when your account reads pay.

## The second sheet

**Every job** is a ledger, largest price first, in two groups. In the first group the company is the customer. In the second, the job names the company as its GC and bills someone else.

**Started** is the job's first clocked day. A job nobody clocked on reads the day of its first bill. A job with no bill reads the day it was added. Those two are marked under the day, so a wrong one can be seen.

## What it leaves out

The sheet names these itself, under **What these figures leave out**.

- Our crew's wages are pay only. No payroll tax, burden or overhead is counted.
- Bidding is wages only, and part of it can be an estimate.
- A job with no cost entered lifts the margin. A job with no price sinks it. The sheet counts both.

The figures are the app's own records. They are not checked against the bank or the books.

---
title: approve my team's hours
category: Field Work
roles: master_technician, assistant, controller, dev
keywords: my team, approve hours, bids of the day, labels, a day spent on bids, likely time, seen and likely, quiet stretch, green box, still clocked in, running time, typed hours, typed by hand, pencil, second person, own hours, missed clock in, pending sessions, clock sessions, supervised crew, approve all, long day, clock strip pill, salary flat hours, midnight, who can approve, on the clock, click to review, hours grid, on the lot, away from the job, clocked in miles from the job, where a clock in was pressed, place not sure, call, location
order: 67
---
If you approve hours, your Dashboard has a My Team section. The clock sessions of the people you supervised this week come there for approval.

You approve hours if you are a dev, a pay-approved master, or the office. Nobody is assigned to you. The roster is read off the schedule and the clock. See *supervise a crew*. The header wears an amber chip {{chip:yellow|7 to approve}} whenever hours are waiting. It stays even while the section is collapsed. A master who is not pay-approved sees the same roster read-only. The approve controls belong to the office. There is no Team leads list any more, since v2.3616.

## The week at a glance

The top row pages one week at a time. Tap **‹** or **›** to move. Or tap the week label itself, like *This week · Aug 16–22*, to pick exact dates. Under it, each person you supervised this week gets one card. It tells the week's story in a sentence:

:::example One person, one sentence
**Hazel**
46.4h this week — all waiting on you
:::

The bell button on a person's card turns clock in/out notifications for them on or off.

## Approving sessions

The **Pending approval** card lists every finished session waiting on you, the oldest day first. Each one shows the day and hours up front. It shows the clock-in/out times with map links. It shows the job it's assigned to. A {{button:outline|Change}} button sits there if it landed on the wrong job. It shows any note your member typed. A chip beside the day and hours says how long the session has waited. The chip turns amber at 3 days and red at 7.

- {{button:green|Approve 7.8h}} approves that one session. The button says the hours you're attesting.
- {{button:outline|Reject}} sends it back. It asks you to confirm.
- {{button:outline|Edit}} opens the full hours editor when the times themselves need fixing.

**Approve all** at the top of the card approves every listed session in one confirmed tap. It shows the count and total, like *Approve all 7 · 46.4h*. So you know exactly what you're signing off on.

:::example Salaried schedule time approves itself
Sessions the system creates from a **salary schedule** don't wait in this list — they approve automatically about every half hour once they close. Only real punches need your eyes. If you edit an auto-approved session later, the person's hours re-sync just like any other approved-session edit.
:::

## The ⚠ long day flag

A session longer than **12 hours** wears an amber **⚠ long day** tag. A 7:30 AM to 9:59 PM day is one. It doesn't block anything. It's a nudge to look before approving. A forgotten clock-out looks exactly like a long day.

## The quick add chip

Office staff can add 5 to 30 minutes for a call or an email they handled off the clock. They do not clock in for it. See *add a quick call or email to my hours*. It is ordinary time and you approve it like any other entry. But it is self-reported, so it is never hidden inside a punch:

- the row carries a {{chip:purple|quick add}} chip. It shows **the sentence they typed** instead of the job, like *Call — Acme, the Oak St invoice*. Every quick add is on the Office job, so the job would tell you nothing.
- the person's pay-week view totals them under the week's hours. It reads *1 h 05 m across 8 entries this week*. One number tells you whether the button is being used as intended.

A quick add cannot overlap clocked hours. It cannot reach into another day. It cannot pass two hours in a day. The person cannot stretch one after the fact. Reject one like any other session.

## Hours someone typed

A session is either **punched** or **typed**. Punched means the clock button, at the moment. Typed means someone wrote the times. That is a day the clock missed, a longer day, or a worker's own late entry. A typed session wears a pencil wherever hours are approved, like {{chip:blue|✎ typed by Lorena · Wed 9:40 AM}}. Beside it sits what the day read before and after, like *Nothing recorded → 11.0h*. No pencil means a real punch.

Two rules come with it:

- **Whoever typed the hours cannot approve them.** On your own typed row the Approve button is replaced by *You typed these — waiting on a second person*. Anyone else who approves hours can approve it, and their approval is the second look.
- **Nobody approves their own hours.** Your own row reads *Your own hours — someone else approves them*.

:::example An Approve all never takes a typed row
**Approve all 7 punches · 46.4h**
2 typed by hand — approve each one below · 1 waiting on someone else
:::

So a typed row is always opened and approved by itself. On the Hours grid the cell's chip shows the pencil, like {{chip:yellow|! 2 ✎}}. In its popover the typed line has its own {{button:green|Approve 11.00h}}. The day button reads {{button:green|Approve 1 punch}}. In the **All weeks** queue, tick **Typed by hand** to see only those rows.

When typed hours wait on you, the Dashboard's **Needs you** says so. It reads *Hours typed by hand want a second look*. {{button:amber|Look at them}} opens the queue on that filter.

:::example Hours typed onto time that was already approved
**Typed onto hours already approved · 1**
Hazel · Thu 9/24 · ✎ typed by Lorena · 6.5h → 9.0h
:::

Changing the times of a session that is already approved keeps it approved. So those hours count in pay straight away, and no approval ever looks at them. They sit in their own section at the top of the queue. {{button:green|Looks right}} is the second look. It is not offered to whoever typed them, or to the person whose hours they are. {{button:outline|Open day}} opens the day to fix it instead.

One more stop, on the Hours grid. Typing **0** into a day that has approved hours from the clock no longer takes them out of pay. It used to do that behind the clock's back. The grid asks. {{button:outline|Open the day}} takes you to the sessions. Change or reject them there, where it is recorded.

The owner or a dev turns the rule on at Settings → People & teams → *Typed hours: a second person approves*. The choices are Off, Test accounts only, and On for everyone. The pencil shows whatever is picked.

A trim is a forgotten clock-out cut back. It is recorded too, like *trimmed by Lorena · 12.0h → 8.0h*. But it holds nothing. The person who trimmed it may approve it.

### Hours added in bulk

When one person types hours onto two or more days inside an hour, **Needs you** gets a red item. It reads like *Lorena typed hours onto 8 days in 25 minutes*. Under it are the people, the days, the hours, and how many days still wait. Whoever typed never sees their own burst. Everyone else who approves hours does. Nothing is blocked by it. It is there so a second person sees it the same day.

{{button:red|Look at them}} opens the queue on **Typed by hand**, narrowed to what that person typed. A chip like {{chip:gray|typed by Lorena ×}} widens it back to everything typed by hand. {{button:outline|Snooze 24h}} hides it for a day. {{button:outline|Dismiss until count increases}} hides it until new bursts arrive.

The owner or a dev sets the numbers at Settings → People & teams → *Bulk hours alert*. Out of the box a burst is two days inside an hour, looked for over the last seven days.

## A day spent on bids

A person who works on bids keeps a list of them at clock out. See [clock out with the bids I worked on today](/help/clock-out-with-the-bids-of-the-day).

On People → Hours the list shows as labels on the person's session, where the note was. A line above the labels counts the bids. The same line says how much of the session the app saw. The line reads like **9 bids. Seen 1 h 20 m of 7 h 29 m.**

:::example What a label tells you
A label with a solid edge is a bid the person changed. A label with a dashed edge is a bid the person opened or added.
Each label says what was done, such as *priced* or *counted*. A size shows only from five minutes up.
:::

Under the line is a bar as long as the session. A coloured block marks where a bid was in front. Grey is time the app did not see. The hours are written under the bar.

A list kept before the bar was built draws no bar.

### The whole session over its bids

The app sees a bid only while it is open in Bids. Much of a bid is worked away from it. So a session on the office job sizes all of its time over the day's bids.

The rule is short. A quiet stretch goes to the bid the person opened next. The time after the last bid goes to that bid.

:::example What a label says on such a session
A label says two times, like {{chip:gray|seen 25 min · likely 2 h 22 m}}.
*Seen* is the time the app saw the bid in front. *Likely* is the bid's whole time in the session, with its quiet time.
The likely times of a session add up to its length.
:::

On the bar a strong block is time the app saw. A thin lighter band of the same colour is likely time. Grey is time on no bid.

The line says how much of the session is likely time. The line reads like **The other 4 h 40 m is likely time.** Press a label to read the rule. A day's own window says the rule once, above its first session.

A bid that was sent takes no quiet time after its send. That time goes to the next bid opened. With no bid opened after, the time is on no bid, and the line says how much.

A session clocked onto a bid is not spread. Neither is a session on a job in the field. The app gives a bid added by hand no likely time.

The person can say where a quiet stretch went. They do it on their own day in My Time, for seven days. See [say where a quiet stretch went](/help/see-the-time-i-have-added-up#say-where-a-quiet-stretch-went).

:::example What you read after the person said so
A label says three times, like {{chip:gray|seen 25 min · said 50 min · likely 2 h}}.
*Said* is quiet time the person placed on that bid by hand.
On the bar that time is a thin band at full strength. Time the person marked as not on a bid is striped.
The line says how much was placed by hand, and how much was marked as not on a bid.
:::

You cannot change a stretch from People → Hours. Only the person says where their own quiet time went.

The likely time is a guess. Pay, approval and the clocked hours do not change. A bid's cost does not read it.

The first three labels show. Press {{button:outline|All 9 bids}} to see the rest. Press a label to read what was done on that bid. **Open the bid** in that box takes you to the bid.

What the person typed at clock out shows under the labels. The note starts with the person's first name, like **Dana wrote:**.

A session on the office job says {{chip:gray|Bids · 9}} where the job was. Hover over those words to read the job. The hours stay on that job for pay and for cost.

The small window a pending chip opens on the grid shows the day's bids too. A session on the office job says {{chip:gray|Bids · 2}} beside the job's name. The labels sit under that line. Press a label to read what was done on that bid. **Open the bid** in that box takes you to the bid. Everything else in the window works as before.

The week grid shows a day's bids as well. A day with a kept list has a thin strip of colour along the bottom of its cell. Each block is one bid. Hover over the strip, or press it, to read {{chip:gray|Bids · 3}}. On a phone, press the day and read the count on its sheet. Under the week's total, a grey line like **4 bids** counts the different bids of the week. A day whose list was not kept has no strip.

The sizes are rough, so never bill by them. The office and people with payroll access see the labels. A crew lead sees the hours without them.

## Everywhere else you can approve

Office roles approve from more than the My Team card. Those roles are assistant, controller and leader. Every one of these places adds the hours to payroll the same way, through the same rule:

- **People → Hours** has four places. The amber banner's {{button:amber|Review & approve}} covers the week on screen. The {{button:outline-amber|All weeks}} queue covers every week. The {{chip:yellow|+9.5 h pending}} chip sits on a grid cell. The chip's tooltip says *click to review*. The chip opens a small popover, and the Approve button is in there. The per-session {{button:green|Approve}} sits in the Clock sessions list. While people are still clocked in, the day's column header adds a green **+3 on the clock** line. Each of those people has a green box on that day, described under [A green box on the grid](#a-green-box-on-the-grid).
- **The clock strip** is on the Dashboard, People → Hours, and Quickfill → People Hours. Use the small square pill beside a finished session. A short click asks first. It reads *"Approve Hazel's session (7:12 AM – 3:40 PM)? This adds the hours to payroll."*. So a slip on the tiny pill never writes silently. Long-press still opens **Session actions** for Approve, Reject, Edit. Shift+click does the same.
- **People → Users**: the hours cell on a person's row opens their all-weeks queue.
- **Moneyfill → Sessions pending approval** shows the same Sunday to Saturday pay week Draft Payroll opens to.

:::example Two chips worth a look before approving
**salary — counts as flat hours** — a salaried person: payroll credits their flat day, not this session's length. Approving records the punch; it doesn't change their pay.
**still clocked in at midnight** — nobody clocked out, so the system closed the session at 11:59 PM. Check the real end time with {{button:outline|Edit}} first.
:::

## A green box on the grid

On **People → Hours**, a person who is still clocked in has a green box on that day. The box is a press. The box is not a field, so you cannot type hours under a session that is still running.

:::example Wed 11/25, three people on the clock
{{chip:green|7:38 on the clock}} Avery clocked in at 7:02 AM and has nothing else saved today.

{{chip:green|6:55 on the clock}} Blake worked a morning session, clocked out, and clocked in again.

{{chip:yellow|left open, no clock-out}} Devon never clocked out yesterday.
:::

- **The time** is the whole day so far, to the minute. The time counts the sessions already closed that day and the one still running. The time moves on by itself while the page is open.
- **A press** opens that person's **My Time** for the day. My Time is the same card the person sees on their own Dashboard. Opening My Time changes nothing.
- **In My Time** you can put the session on a job, adjust its times, or use **Force clock out**. Each of those opens its own window and asks before it saves.
- **The totals** count the running time. A row total with running time in it is green and names the running part under it. A total with no running time stays black and shows its seconds.
- **A salaried person** keeps the day's set hours in grey. The box still turns green and says *on the clock*.
- **An amber box that says left open** is a session nobody clocked out of on an earlier day. The amber box adds no time. Press the amber box and use **Force clock out** in My Time.

When the person clocks out, the box turns back into an ordinary one within a few seconds. The session then waits for approval like any other.

## Where a clock in was pressed

On **People → Hours**, open **Clock sessions**. Each row shows the pins of its clock in and clock out under **Time & location**. Under the pins the app says where the clock in was pressed.

- **A green word** reads {{chip:green|on the lot}}. The clock in was within a quarter mile of the job's address.
- **An amber line** reads {{chip:yellow|clocked in 4 mi from the job}}. The clock in was farther away than that.
- **Small grey words** read *place not sure*. The phone gave a place it was not sure of.

The amber line says more. It says what the person answered when the app asked **Where are you?** It says when they pressed **On my way**. It says when they reached the lot, if they pressed **I'm here** there. On a phone the line ends in a green **Call** press. On a computer that press shows the person's number and copies it.

A row with no word was not measured. That happens when the phone gave no place. It happens when the place was guessed from the network. It happens when the job's address has no point on the map. A clock in from before 10 December 2026 has no word either.

Nobody reads this line on their own row. Only the people who approve hours see it. The app keeps a place when a person presses. Nobody is followed between presses.

The same word shows in three more places. On the Dashboard, **My Team** draws it under the pins of each session. The approvals queue window draws it under each row. On a phone, **Who's in** reads *on the lot* or how far away, like **4 mi away**.

A dev sets the quarter mile in [Settings](/settings?tab=settings-jobs#settings-jobs-clock-away). The card is **Clock in away from the job**.

:::example A supply run, explained before you ask

Blake's row has an amber line. It reads **clocked in 4 mi from the job**. Then it reads **said: at the supply house**. Then it reads **pressed On my way at 10:42 AM**. You know where Blake was without a call. Avery's row reads {{chip:green|on the lot}} and nothing more.

:::

## Everything else

Anyone **on the clock right now** shows in its own card. It has a Force clock out if someone forgot. The full ledger of past sessions lives behind **All clock activity** at the bottom.

## The lists on a phone

On a phone the lists sit under **Week & sessions**. A team's cost reads as one row for each person, with the days that cost something. Under **Due by Team**, tap a team to open its ledger.

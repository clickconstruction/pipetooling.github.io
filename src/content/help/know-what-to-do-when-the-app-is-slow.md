---
title: know what to do when the app is slow
category: Getting Started
roles: all
keywords: slow, check my connection, connection, network, speed, copy the report, the app is slow right now, could not reach the app, retry, freeze, loading, keep this open, no signal, spinner, blank page, signed out, read at, kept, stamp, faded, the page you see, your day as read at, my schedule, job mode, no blocks scheduled, counts from, quickfill, roller, round, messages, who was waiting, reading again, take it
---
A slow morning used to look like a dead app. Now one line at the top of every screen says so.

## The line at the top

The app watches every read it makes. When a read has waited four seconds and nothing has come back, a line appears above the menu. The line reads *The app is slow right now.* in amber. Under it the line reads *It goes the moment a read lands. Nothing to press.* The line goes away on its own as soon as a read comes back.

You do not need to do anything. Leave the page open. Do not reload the page. Do not press the same button again. The app is catching up.

:::example The line on a slow morning

**The app is slow right now.** It goes the moment a read lands. Nothing to press.

:::

## The page you see

The Pipeline keeps the board you last saw on your device. When the app is slow, the board you see is the one you last read. A chip beside *Updating jobs…* says how old it is, like *board from 6 h ago*. The line at the top adds *The page you see was read at 7:52 AM.*

Money on a kept board reads faded. A press on a kept row waits until the live board lands. You can still read the board. You can still open the search and add a job.

When the live read fails, the board stays. A line under the chip says the refresh did not land.

## Your day on the phone

My Schedule and the Job Mode card keep the day they last read on your phone. On a slow morning the day draws at once. A line above it reads *Your day as read at 7:52 AM · reading again…*. The time is when your phone last read the day. The line goes when the live read lands.

:::example A slow morning on My Schedule

**Your day as read at 7:52 AM · reading again…**

**Today** Thu, Oct 29

Ridgeway Builders · 8:00 AM to 12:00 PM

Pruett & Vance · 1:00 PM to 4:00 PM

:::

The presses that write on the day wait until the live read lands. {{button:outline|Update % done}}, {{button:outline|Leave Report}} and the pencil sit faded. On the Job Mode card the whole press bar waits. {{button:outline-blue|+ Add job}}, the calendar and {{button:green|Clock In}} stay live.

When the live read fails, the day stays. The line reads *Your day as read at 7:52 AM · could not read again · Retry*. Press {{button:outline|Retry}} to read the day again. With nothing kept, My Schedule names what went wrong instead of an empty day. It never says *Nothing scheduled today* when the read failed.

Each day is kept under its own date. Yesterday's day is never shown as today's.

## The office's round

Quickfill's Roller and the phone's round keep the deck you last read on your device. On a slow morning the round draws at once. A line above it reads *Counts from 7:52 AM · counting again…*. Each station's count and Next line are from that read. {{button:green|Done}} and {{button:blue|Worked it}} wait until the live count lands. {{button:outline|Skip}} and {{button:outline|Not sure what to do}} stay live. Read [run the office day with Quickfill](/help/quickfill#when-the-app-is-slow) for the whole of it.

## Who is waiting on us

Messages keeps the lists you last read on your device. On a slow morning, or with no signal, the lists draw at once. A line above them reads *Who was waiting at 7:52 AM · reading again…*. The time is when your device last read them. The counts on the bar and on each list come from that read and sit faded. The line goes when the live read lands.

:::example A slow morning on Messages

**Who was waiting at 7:52 AM · reading again…**

**Needs a reply** 2

Dale Ferris · Ridgeway Builders

Marisol Pena

:::

The presses that write on a row wait until the live read lands. The round face that shows who has the person, {{button:outline|No reply needed}} and {{button:outline|Remind me Monday}} sit faded. {{button:blue|Sort all}} and {{button:blue|Answer all}} wait too. Hover over a press and it says *reading again…*. You can still press a row to read the thread. {{button:blue|Reply}} still opens it and {{button:green|Call}} still dials.

When the live read fails, the lists stay. The line reads *Who was waiting at 7:52 AM · could not read again · Retry*. Press {{button:outline|Retry}} to read them again. With no signal, the page reads again by itself when the signal is back. With nothing kept, the page says what went wrong.

A later read can fail too, once the lists are live. The lists stay and a red line above them says why. When the line offers {{button:outline|Retry}}, press it to read the lists again.

**Waiting on them** and **Went out** have reads of their own. Each shows … until its read lands. When its read fails, it says so. Open the page again once the app answers.

## Could not reach the app

When the app gets no answer at all, the line turns red. The line reads *Could not reach the app.* and offers {{button:outline|Retry}}. Under it the line reads *Check your signal, then press Retry to open the page again.* Check your signal first. Then press Retry. Retry opens the page again.

## No signal

When your phone has no signal, the line reads *No signal.* in grey. Under it the line reads *Clock presses, notes and reports wait on the phone and go out when the signal is back.* Nothing is wrong with the app. The line goes when the signal is back.

A clock press, a job note or a field report you make with no signal waits on the phone. The line counts it, like *No signal. 2 waiting to send ›*. Read [keep working when the signal drops](/help/keep-working-when-the-signal-drops) for what waits and what does not.

## When the app is opening

Opening the app during a slow spell used to end on the sign-in page. Now the loading screen reads *The app is slow right now. Keep this open.* Keep the tab open. The app signs you in as soon as it answers. You are not signed out.

## Check your connection

The app can time itself from your device. Open [Settings → Advanced](/settings?tab=settings-advanced-tools#settings-connection-check). Find the **Fix app** box. Press {{button:blue|Check my connection}}.

The check times four things, three tries each. It takes under a minute. It changes nothing and sends nothing.

:::example A check on a slow day

**Your connection is fine. The app's own reads are slow. Send this report to the office.**

The site **0.3 s** · fast · slowest try 0.4 s

The API **0.2 s** · fast · slowest try 0.3 s

A small read **0.4 s** · fast · slowest try 0.6 s

The Bid Board's read **4.2 s** · very slow · slowest try 5.1 s

:::

The sentence on top is the answer.

- *Your connection is slow.* The trouble is between your device and the internet. Try another network, or move closer to the router.
- *Your connection is fine. The app's own reads are slow.* The trouble is on our side. Send the report to the office.
- *Everything answered fast from here.* Nothing was slow when you checked. Check again the next time the app drags.

Each line shows the middle of its three tries. Under 1 second reads *fast*. From 1 to 3 seconds reads *slow*. Over 3 seconds reads *very slow*. A try with no answer in 10 seconds reads *did not answer*.

Press {{button:outline|Copy the report}}. Paste it in a message to the office. The report carries the times, your browser, the app's version and your role. It carries no name and no job.

Only people who can open Bids get the Bid Board's line. Helpers and subcontractors do not have **Advanced**.

## For a dev

A dev whose screen has been slow for a minute reads one more line. The line is *Run /db-freeze before anyone restarts.*

Follow the runbook before anyone restarts the database. A restart destroys the evidence of a lock pileup.

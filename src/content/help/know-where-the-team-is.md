---
title: know where the team is
category: Field Work
roles: dev, master_technician, assistant, controller, subcontractor, helpers, estimator, primary, superintendent
keywords: where the team is, location, gps, tracking, tracked, followed, place, clock in, on the lot, away from the job, miles from the job, where are you, supply house, on my way, i'm here, map, pin, my logbook, where the app knows I was, privacy, who sees my location
order: 68
---
The app keeps a place when a person presses a clock button. It measures each clock in against the job and says how far away it was. Nobody is followed between presses.

## What is kept, and when

A place is kept at three presses. They are {{button:green|Clock In}}, **I'm here** and the clock out. **On my way** keeps a time and no place.

The place comes from the phone at the moment of the press. If the phone gives none, none is kept. The clock runs all the same.

Between presses the app keeps nothing. It does not watch a phone move.

## What a clock in is measured against

A clock in on a job is measured against the job's address. A clock in on a bid is measured against the bid's address. A clock in on the office job is measured against the office.

Within a quarter mile reads as on the lot. Farther than that reads as away from the job. A dev sets the quarter mile in [Settings](/settings?tab=settings-jobs#settings-jobs-clock-away).

Some clock ins are not measured. That happens when the phone gave no place, or only a rough one. It happens when the job's address has no point on the map. A clock in on no job is never measured.

## If you clock in away from the job

A sheet asks **Where are you?** You tap one answer and it rides with your clock in. Your clock is already running. [Clock in and out](/help/job-mode-clocking#when-you-clock-in-away-from-the-job) shows the sheet.

## If you approve hours

Each clock session says where its clock in was pressed. A clock in on the lot reads {{chip:green|on the lot}}. A clock in away from the job has an amber line with the distance, the answer and **Call**. [Approve my team's hours](/help/approve-my-teams-hours#where-a-clock-in-was-pressed) shows the line.

The map counts a pin the same way. A person who clocked in away from the job is not in the pin's number. [See where everyone clocked in is right now](/help/see-where-everyone-clocked-in-is-right-now#who-is-on-the-lot-and-who-is-away) shows the map.

## What the app keeps about you

Every place kept from your own clock presses is on **My logbook**. Press the gear, then {{button:outline|My logbook}}. The list is **Where the app knows I was**. [See my own logbook](/help/see-my-own-logbook#where-the-app-knows-i-was) shows the list.

## Who sees what

- You see every clock press of your own, with what it kept.
- The people who approve your hours see the place of each clock press on People, Hours.
- Only the people who approve hours see the amber line, and never about themselves.
- Everyone who opens the map reads its rule under it.

:::example A supply run

Dana clocks in at the supply house, 4 miles from Cedar Hollow Lofts. The sheet asks **Where are you?** Dana taps **At the supply house**. Marco approves Dana's hours. Marco's row for Dana reads **clocked in 4 mi from the job** and **said: at the supply house**. Marco does not need to call. Dana opens **My logbook** and reads the same two facts.

:::

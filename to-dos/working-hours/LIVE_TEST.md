# Working hours and My Time: the live test

A run sheet for a session that did not build these (punch list #429, working hours, and #427, the My Time
picture). It needs nothing from the session that built them. Read it whole before the first step.

## Before you start

**Check that it is all live.**

- These pull requests are merged: #9455 and #9471 (My Time), #9461, #9465, #9477, #9492 and #9493 (working
  hours), and #9499 (types). `gh pr view <number> --json state`.
- `npm run check:migration-drift` reads fully applied, and the dev seat's `check_migration_ledger` lists
  `working_hours_door`, `working_hours_lock`, `working_hours_clock` and `working_hours_schedule_lock`.
  A worktree with no Supabase sign-in cannot run the first. The seat's ledger read is enough there.
- The dev seat answers as server 0.129.0 or later, and `find_rpc set_working_hours` finds the door.

**The rules.** Each is in force for the whole test.

- A live look at the app is capped: one page at a time, by hand, at least 15 seconds apart, never a scripted
  capture, and the tab closed after (`docs/DB_FREEZE_RUNBOOK.md`, Standing protections).
- Test on `ZZ Test` people only. A session makes, edits and deletes `ZZ Test` rows on prod without asking
  (`AGENTS.md`). Never set or read a real person's hours or pay for this.
- The repo is public. Report what you checked and what you saw in words. Never commit a picture or a figure of
  the live app.
- If auto mode refuses a press on clicktooling.com or a seat apply, stop and ask the user for Ask mode or a yes
  that names the step. Do not route around it.

## The two people

- **ZZ Test Learner** (`57752819-aa3f-4804-b344-36ec3d7ff3a1`): a helper with a login and no pay row. Use them
  for working hours and for what the person reads, through View as.
- **ZZ Test Hand** (`afd9c13e-2191-495b-b28d-041589566b4c`): a helper with an hourly pay row and no login. Use
  them for the salaried checks in step 4, and only on the user's word.

## 1. The dev seat sets a week (no browser)

1. `plan_pay_setup` with `pay: { person: 'ZZ Test Learner', reason: 'Live test of working hours', working_hours:
   { mon: '06:00-12:00', tue: '06:00-12:00', wed: '06:00-12:00', thu: '06:00-12:00', fri: '06:00-12:00' } }`.
   Expect `working_hours.in_force` null, `working_hours.plan.from` this week's Sunday, `hours_per_week` 30, pay
   words that say an hourly person's pay does not move, one write (`set_working_hours`), and
   `working_hours.door.status` `planned`.
2. `apply_pay_setup` with the same `pay` and the `plan_hash`. Expect the step `working_hours` done and the week
   in `read_back.working_hours`.
3. `call_read working_hours_on { p_user_id, p_day }`: a weekday answers `[[360, 720]]` and a Saturday `[]`.
   `call_read has_working_hours { p_user_id }` answers true.
4. Plan and apply a half day on Wednesday: the same week with `wed: '06:00-09:00'`. Expect the change to read
   *6:00 AM to 12:00 PM Mon to Fri, 30 hours a week* before and *Mon, Tue, Thu, Fri* at 6:00 AM to 12:00 PM with
   *Wed* at 6:00 AM to 9:00 AM, 27 hours a week, after.
5. Plan only, each refused in words with nothing written: a time off the quarter hour (`'06:10-12:00'`), three
   ranges in one day, two ranges with no break between, and `working_hours_from: 'tomorrow'`.

## 2. What the office sees (browser, one page at a time)

Sign in as the dev on clicktooling.com with `node scripts/dev-pane-login.mjs /people`, in the app's browser
pane.

1. People, then ZZ Test Learner's sheet, then **Pay & schedule**. The **Working hours** row reads two lines:
   *Mon, Tue, Thu, Fri* at 6:00 AM to 12:00 PM, 6 h a day, and *Wed* at 6:00 AM to 9:00 AM, 3 h. The week reads
   27 h.
2. Press the first line's hours. Its field opens in place with a start, an end, *This week* and *Next week*,
   and a sentence of what the change comes to. Press **Cancel**.
3. **Earlier hours** lists both saves with who set them and the reason.
4. People, then **Utilization**: ZZ Test Learner reads 27 h from working hours, with no **Change**.
5. On a phone width the row's label sits above the lines and nothing runs off the screen.

## 3. What the person sees

1. Open View as for ZZ Test Learner (the guide *see the app as someone else* says where). Open the Dashboard.
2. **My Time** shows the week's time as one large number, a column for each day, and a column for each of eight
   weeks. Nothing is coloured as over or under a quota.
3. At the foot of the card: *Mon, Tue, Thu, Fri: 6:00 AM to 12:00 PM.* and *Wed: 6:00 AM to 9:00 AM.*, then
   *The office sets these hours.*, with no press.
4. Press a week's column: that week's days open. A day the clock stopped at midnight says so.
5. In Job Mode, the **My Time** card under Your record draws the same picture.
6. Come back from View as.

## 4. Salaried, the usual workday and the clock (ZZ Test Hand, on the user's word)

Making a person salaried shows on payroll screens until it is undone, so ask first.

1. `plan_pay_setup` for ZZ Test Hand with `is_salary: true`, its current `hourly_wage`, `start_date` today
   (which keeps past weeks off payroll catch-up) and `workday_start: '06:00'`. Read the plan, then apply it.
2. Plan `working_hours` at 6:00 AM to 12:00 PM, Monday to Friday. Expect the seven numbers on pay to move from
   8 h to 6 h a day, 40 to 30 hours a week. Plan the same with `working_hours_from: 'next_week'`: refused, since
   pay carries no date. Apply the first plan.
3. As the dev, ZZ Test Hand's **Workday schedule…** window says working hours drive the clock, and its fields can
   be changed. As anyone else the same window shows the usual day with its fields off, the line *A dev or the
   controller sets the usual day.*, and a press that reads **Save this date**. That second half needs View as,
   after 4.1 and 4.2, while ZZ Test Hand is salaried: open View as for a sample account that sees **Pay &
   schedule** and is neither a dev nor the controller, open ZZ Test Hand's sheet and the window, read it, and
   come back. View as writes one log row that nothing takes back, so it is one of step 4's writes and goes on
   the user's word with them. The lens frame cannot show this window: its invented world holds no salaried
   person, so **Workday schedule…** is not drawn there (tried 2026-11-27, under Runs).
4. The clock. Today ZZ Test Hand's session runs the template's 8 hours from 6:00 AM, because hours saved during a
   day reach the clock from the next day. On the next weekday, read `clock_sessions` for ZZ Test Hand: a
   `salary_schedule` row from 6:00 AM to 12:00 PM. Skip this step if the person cannot stay salaried overnight.
   The person's word of 2026-11-27 is that nobody sits salaried over a weekend, so step 4 is not started on a
   Friday for this.
5. Undo: `plan_pay_setup` with `is_salary: false` and its reason. That clears the workday template, the day
   overrides and the unapproved automatic sessions of that day and the day before. Each plan's `clock.words`
   says which sessions it makes; clear any it made on another day.

## 5. Clean up

- Take working hours off each person you set: `working_hours: null`. The rows stay, because the table keeps
  every save. Name them in your report.
- Put ZZ Test Hand back on hourly pay if step 4 ran.
- Close every tab.

## 6. The take-off puts the standard week back (v2.8607)

Walk this after v2.8607's PR is merged, its client is live and migration `20261125225108` is in the seat's
ledger. It uses the sheet, since the seat's plan for a take-off is behind the door.

1. Make ZZ Test Hand salaried: `plan_pay_setup` with `is_salary: true`, its current `hourly_wage` and
   `start_date` today, and no `workday_start`, so no session is made. The apply writes two pay log lines, the pay
   row's and one for the start date, and the plan says so first. Read their pay row through the seat: 8 h
   Monday to Friday.
2. On their sheet, **Pay & schedule**, **Working hours**: press **Set working hours**, then **Set other
   hours**. Pick 6:00 AM to 12:00 PM, give a reason, and press **Keep**. The pay row reads 6 h Monday to Friday.
3. Press **Take working hours off**. The window says *Their set week on pay is 6 h Mon to Fri today. It goes
   back to the standard week, 8 h Mon to Fri.* It asks why, and its press is dead while the box is empty.
4. Type a reason and press **Take working hours off**. The row says *Working hours taken off. Pay is back on
   the standard week.*
5. Read through the seat. The pay row reads 8 h Monday to Friday. The newest `pay_admin_events` line for ZZ
   Test Hand is `set_pay_config` with your reason, `payload.by` of `set_working_hours`, and the week before
   and after. The newest set row on `person_available_hours` has no week and carries the reason.
6. Set 7:00 AM to 3:00 PM, which moves no pay, and take the hours off again. The window has no box and says
   *Their pay stays on the standard week, 8 h Mon to Fri.* No new line lands on the pay log.
7. Undo as step 4.5 does: Salaried off. The pay log lines and the `person_available_hours` rows stay, since
   both tables keep every save. Name them in your report.

## Report

For each numbered step: what you did, what you saw, and pass or fail. A failure names the screen, the press and
the words on it.

## Runs

- **2026-11-24, an outside session, stopped at step 1.2.** The pre-checks passed: the eight pull requests are
  merged, the four migrations are in the seat's ledger, and the seat answered as 0.133.0. Step 1.1's plan read
  as this sheet says. Step 1.2, `apply_pay_setup` on ZZ Test Learner, was refused by that session's auto mode,
  so it stopped and asked, as the rules above say. Step 1.5's four refusals each answered in words. Steps 1.3,
  1.4, 2, 3.3 and 4 were not run, and nothing was written.
- **2026-11-24, the same session, after the user allowed the seat's apply verbs there and said yes to step 4.** Clean.
  Steps 1.1 to 1.5, 2.1 to 2.4, 3.2 to 3.5, 4.1, 4.2, 4.3 as the dev, 4.5 and 5 pass, at 1280 px.
  - **Not walked.** 2.5, the row at a phone's width: the hours were taken off first. The second half of 4.3, the
    window as anyone but a dev. 4.4, on purpose: it needs the person left salaried overnight.
  - **A fault found, read in the code the same day.** `set_working_hours` writes a salaried person's seven hour
    numbers on pay (`salaried_week_hours`) when a week is set. Taking the hours off writes nothing there. So the
    numbers stay as the hours last set them. In step 4.2 they read 6 h a day, and step 5's undo, Salaried off, would
    have left an hourly person carrying a week of 6 h days that nobody set, where they stood at 8 before. The run
    set the hours to 6:00 AM to 2:00 PM while the person was still salaried, so the numbers read 8 again, then
    undid. **Do the same in step 5 until the fault is mended.** What taking the hours off should leave is a call
    nobody has made: the week as it stood before the first set, or the usual 8 h days.
  - **The call, answered 2026-11-25 (UTC) in the managing session.** Asked *Taking working hours off a salaried
    person leaves the week's hours as they were last set. What should taking them off leave?*, the answer was
    "Clear the week's hours too", quoted from that session's record of the user's answers. What it
    frees: the mend, a change to `set_working_hours`, which is a migration. What it leaves open: the push, on its
    own yes at the time, and what a cleared week reads as on pay, which the build reads in the code first, since
    the answer's words are neither of the two ways this note named. No brief is written. Not built. Step 5's
    workaround above stands until it is.
  - **Two small things seen, not read in the code.** The Workday schedule window on a teammate's sheet speaks to
    the reader as the person: *You are marked salaried… Define your usual 8-hour day*. The way back from View as
    reads *Exit impersonation* with the name at a desk and *Exit* with the name at 730 px, where the guide says
    Exit.
  - **Left on prod, by design.** Six pay log lines for ZZ Test Hand and three `person_available_hours` rows each
    for ZZ Test Hand and ZZ Test Learner. Both tables keep every save. ZZ Test Hand reads as before the run:
    hourly, the same wage, 8 h days, no workday template, no working hours. ZZ Test Learner's hours are off.
- **2026-11-25, the fault mended as v2.8607, live at 23:45 UTC.** Taking working hours off a salaried person now
  puts the standard week back on pay, with a reason on the pay log. The migration is applied. Step 6 is its
  walk, and nobody has walked it. Step 5's workaround above is no longer needed.
- **2026-11-26, the walking thread, step 6, 02:26 to 02:33 UTC. Pass on 6.1 to 6.7**, on ZZ Test Hand, through the
  seat and the sheet, each write on the person's yes. The take-off put 8 h Mon to Fri back on the pay row with one
  pay log line by `set_working_hours`, the reason on it and the week before and after; a 7:00 AM to 3:00 PM week
  moved no pay and wrote no line, and its take-off asked no reason; the person was left as found.
  - **One small fault, briefed to `small-fixes`.** After **Take working hours off** the row read *Not set yet* with
    **Set working hours** alone and no **Earlier hours** press, though the saves are on record, and step 6.4's
    words were not seen on the row.
  - **A count corrected above.** Step 6.1's apply writes two pay log lines, not one: the pay row's and the start
    date's. The plan said two before the apply.
  - **Left on prod, by design.** Six more pay log lines for ZZ Test Hand and four more `person_available_hours`
    rows, none in force.
- **2026-11-25, the same session, step 2.5 alone.** Clean at 380 px: the Working hours row and its window hold at a
  phone's width, with nothing sliding sideways. The hours were set for the look and taken off after.
  - **Still not walked.** The second half of 4.3, the window as anyone but a dev: the recipe does not reach it
    through the lens, since the invented roster has nobody on a set week. 4.4, which needs the person left
    salaried overnight.
  - **Left on prod, by design.** Two more `person_available_hours` rows, for the set and the take-off.
- **2026-11-27, the walking thread, step 4.3 through the lens frame, 16:44 UTC. It cannot work.** The frame's
  invented world holds one person, a sub with no pay setup, so **Workday schedule…** is not there. Nothing was
  written and no step of 4 was started. Step 4.3 above is amended: its second half is read through View as,
  with step 4's writes (finding 344 of the fixing thread's ledger).
  - **The person's word the same day:** the walk of step 4 is not made on 2026-11-27. It is carried to Monday
    2026-11-30, as one sitting with the set, the look and the undo, *so nobody sits salaried over a weekend*.
  - **What one sitting leaves.** Step 4.4's row lands the day after the save, so a sitting that sets and undoes
    on one day does not read it. The walking thread's plan leaves 4.4 out of that sitting.
  - **Step 4.4 is dropped, answered 2026-11-29.** Asked *drop the step, or keep a ZZ Test person salaried
    overnight to read it?*, the person at the keyboard answered *Picks stand* to *Drop step 4.4*. Monday's
    sitting is the set, the look and the undo. The row of the next day is held by the clock's tests alone.

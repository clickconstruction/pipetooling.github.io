---
title: open a person's desk
category: Office
roles: dev, master_technician, assistant, controller
keywords: person desk, person, drawer, profile, one person, manage a person, account, role, approvals, portal, roster row, link account, reconcile name, training mode, archive
order: 20
---
Everything about one person used to live on a different tab. The Person Desk gathers it into one drawer you open from their name.

Their role was on Manage accounts. Their sessions were on Hours. Their portal was on Subs. Nothing on the **Person Desk** is new. Every switch is the same switch the tab has. It is just all in one place.

## Open it

You tap a person's **name** anywhere it is underlined with dots. That is People → Users and Subs, the Hours grid, and the clock sessions tables. It is also the Dashboard clock strip, My Team, the **Who worked** card, the Contracts list, and the approvals queue. The drawer slides in from the right. On a phone it fills the screen. You press **Esc** or tap outside to close. A link like `/people?tab=users&person=u:<id>` opens it directly.

Or you press **/** on any page, type a name, and press **Enter**.

Or you open the **People → Person** tab. It is the same desk as a page, with a roster rail on the left. The rail's dots say who needs you. {{chip:yellow|amber}} means paperwork unsent or expiring, or a missing roster row. {{chip:red|red}} means expired paperwork. A **Needs attention** group at the top lists them first. Sessions waiting for approval show as a count on the row but never color the dot. Hours are a queue, not an alarm. On a phone the rail and the desk take turns. Each name there is a line tall enough to tap. A name that needs you says why under it.

## The header

- **Identity dots.** A person can be three things at once. A **login** is their account. A **roster row** is what the HR file, portal and paperwork hang off. A **pay name** is what wages and hours key on. A green dot means that piece exists. A hollow amber one means it does not. The Desk keeps working either way. Sections that need the missing piece say so.
- **Gaps become buttons.** When something is missing or out of step, an amber line says what and offers the one fix. {{button:amber|Create roster row}} asks for the kind and does nothing else. {{button:amber|Link account}} shows when a roster row shares their email but is not linked. {{button:amber|Reconcile to "Name"}} shows when the roster name drifted from the account name. Pay tables key on the account name, so drift silently splits their hours. The Desk never links or creates anything on its own.
- **State chips**: {{chip:green|On the clock · JP878}}, {{chip:yellow|23 sessions waiting · 136.6h}}, {{chip:gray|Archived}}.
- ***Day · week · month*** opens their schedule review. **Imitate** signs in as them after a confirm. Only devs see Imitate. Imitate is left off a person whose login is not attached yet. The **⋯** menu sits at the right end of the row.

## What each section does

- **Hours & approvals** shows whether they are clocked in right now, with {{button:red|Force clock out}}. It shows how many sessions are waiting and how old the oldest is. {{button:green|Open approvals}} opens the all-weeks queue pinned to just this person. It also shows this week's closed hours and the last week you marked reviewed. The **Past midnight** line says whether their clock carries past 11:59 PM. See [let someone's clock carry past midnight](/help/let-someones-clock-carry-past-midnight).
- **Portal & paperwork** is for subs only. It shows the portal on or off state, with the globe to manage it. It shows the Agreement, COI and W-9 chips, and open work orders. It shows how many Sub Labor sheets are linked to them.
- **Push notifications** is for office roles. It shows whether the app can reach their phone. It reads on with the device count, or off with the one step that turns it on.
- **Team & alerts** shows who approves their hours, with {{button:outline|Assign a leader}} or Remove. A dev can set Full vs Strip. If you are their leader, it has the **Alert me on in/out** switch. Devs also see their Dispatch and Estimator inbox membership here.
- **Pay & schedule** is for pay roles. It says how the person is paid: by the hour, or a set week. A set week shows its days and hours and what the week comes to. {{button:outline|Edit pay setup}} opens one form for all of it. Pick {{button:outline|By the hour}} and type the wage and the office rate. Or pick {{button:outline|A set week}} and type the weekly pay. The form works out the wage. A dev or the controller gives each day its hours there, until the person has working hours. After that the days come from the **Working hours** line under *Paid*. A dev or the controller sets a start and an end for each day there. See [set someone's working hours](/help/set-someones-working-hours). It shows the hours in the week, the wage and what a Monday costs a job. Tick **Still clocks in and out** to keep real hours beside the pay. Set the employment start and end in the same form. A line beside {{button:blue|Save pay setup}} says what was and what will be. A warning shows when a set week has no start date. It counts the earlier weeks payroll would show as owed. Turning a set week off asks first. History is safe, and pay becomes hours × wage. Today's auto-sessions go, and the workday template is cleared. The card shows upcoming **time off** with {{button:outline|Add}}. It has {{button:outline|Workday schedule…}} for a person on a set week. Money shows the last pay report with a {{chip:green|paid}} or {{chip:yellow|unpaid}} chip, and open offsets. Then come {{button:outline|Ledger}}, {{button:outline|Payroll}} and {{button:outline|Add offset}}.
- **Field** shows the truck they hold, with {{button:outline|To motor pool}}, or **Hand off…** any vehicle to them. It shows the housing they occupy, with {{button:outline|End occupancy}} or **Assign…** a unit. It shows their licenses with expiry chips and the {{button:outline|Hours log}}.
- **Paperwork** is for contracts roles. It shows every document on file with its state: {{chip:red|unsent}}, {{chip:blue|sent}}, {{chip:green|signed}}, {{chip:yellow|expiring}}. It has the **clock-in nag** switch per unsigned document. It has the packet. You pick one and {{button:outline|Assign}} to create its documents as unsent. Sending and uploading a signed copy stay on Contracts, one tap away.
- **Records** shows the HR file's freshness and pending reports, with {{button:outline|Open file}} for devs. Everyone else sees whether a file exists and how many entries, nothing more. It shows write-ups and attendance incidents in the last 90 days. {{button:outline|Rate}} goes into Prospects → Hires → Review.
- **Schedule** shows today's schedule blocks and clock. It is the same view the *Day · week · month* button opens.
- **Access & account** holds everything about their login. It shows their name, email, role, trades and last sign-in. A dev changes each one right there. That is {{button:outline|Edit}} for the name and {{button:outline|Change…}} for the email they sign in with. Then come {{button:outline|Trades…}}, {{button:outline|Send sign-in email}} and {{button:outline|Set password…}}. Helpers and subs have the **Supervision** row. Office roles and estimators have **Extra access** for the Hiring board and Prospects. It shows training mode, and Active / Archived with {{button:red|Archive…}}. Archive opens **End employment** below. So the final report, the salary schedule, customers, the account and the roster row are all finished in one place.

Links can land on one section. You add `&section=paperwork` to a `?person=` link and the Desk opens scrolled there. The Desk holds that place for a moment while the sections above it load. Other sections are `hours`, `pay`, `push`, `access` and more.

## Your week

The **Your week** section picks the one number this person sees move on their home. Press {{button:outline|License hours}}, {{button:outline|Jobs without a callback}} or {{button:outline|Crew hours against target}}. The row names a guess for their role until you pick. {{button:outline|No card}} takes the card away.

The leader and the office pick. See [see your week move](/help/see-your-week) for what the card shows.

## End employment

The header's **⋯** menu opens **End employment…** for pay roles. It is a checklist of everything still open for that person, built from every section at once. That is a running clock, sessions waiting on approval, and the final pay report. It is a sub's balance, a live portal, a truck they hold, and housing. It is team-lead links, open work orders, and missing paperwork.

- Each row has its one-tap fix. That is {{button:blue|Force clock out}}, or {{button:outline|Open approvals}} with the queue pinned to them. It is {{button:blue|Turn off portal}}, {{button:blue|To motor pool}}, {{button:blue|End occupancy}}, or {{button:blue|Remove}} for a leader. Or it is a link to the tab that does it.
- Rows you mean to leave take {{button:outline|Leave open…}} with a reason. That may be a sub balance still being settled, or a pay report that runs Friday. A live portal, a running clock, pending sessions and a leader link cannot be left open. They would keep paying or exposing.
- **Final pay report** is generated right here. {{button:blue|Generate report}} covers the day after their last report through the end date. It lands on Payroll like any other report. A pay row with no wage and not salaried has nothing to pay, so that row is grey.
- **Salary**: a salaried person who leaves stops being salaried. {{button:blue|Clear salary}} removes their workday template and its unapproved automatic sessions. It turns the pay row hourly. It waits until the final report is done. That report needs the salaried credit for the days it covers. It cannot be left open.
- The footer takes the **end date**. It takes **Archive after**, for a dev, a controller, or a pay-approved Leader. That archives the login account and the roster row both. It asks what to do with any **customers on their name**. You move them to the company owner, the default, or you keep them. It takes **Note to HR file**, for devs. The button reads {{button:red|End employment · 3 open}} until every row is green, grey, or left open on purpose. Finishing writes the end date and appends one factual line to the HR file. It archives both halves if you asked. The confirmation lists exactly what will happen. Nothing routes through Settings.

:::example What the HR line says
"Employment ended 2026-09-05 for Emmett. Closed out: pending sessions. Left open on purpose: final pay report (runs Friday)."
:::

## Bring back

An archived person whose employment ended gets {{button:blue|Bring back…}} on the Status row and in the **⋯** menu. One window takes the day back and the rows time away made stale. It restores the login and the roster row together. The guide *bring back a teammate who left* walks it through.

## Start employment

The mirror is **Start employment…**. It lists the start date, wage, packet, truck and housing. You type the date or the wage right on the row and tap {{button:blue|Save}}. The packet and the optional truck and housing link to their tabs. Rows a dev must do stay on the Access section with their {{chip:gray|dev only}} tag. Those are the role and the sign-in. So a controller finishes everything else and sends the dev one message.

:::example Locked rows still show
A controller sees the role with a {{chip:gray|dev only}} tag beside it — the value is shown so you know where it stands and who to ask. Training mode and Archive are theirs (and a pay-approved Leader's) since the Desk shipped; changing a role is still the dev's.
:::

## A note on the clock strip

For office roles the clock strip's name now opens the desk. The desk has *Day · week · month* in its header. Supervisors without office access keep the schedule review they had.

## On a phone

A person's desk fills the screen on a phone. Scroll it and the notices and the presses at the top move away. The person's name and the **×** stay at the top, so you can close the desk from anywhere.

People → Users is a directory on a phone. It has one line per person, grouped by kind. The kinds that hold people come first. The kinds that hold nobody are one line under them, **roles have nobody yet**. Press it to open the list, where each kind has {{button:outline|+ Add}} and {{button:outline|+ Hire}}. You **tap a row** to open their desk. Search and {{button:blue|+ Hire}} sit at the top. Archived and **+ Add to roster** are under the ⋯ button beside them. The **Needs you** and **Hours** chips say how many people are waiting.

Every row ends in **⋯**. Press it and a sheet for that person opens from the bottom of the screen:

:::example A person's sheet on a phone
**Ben Sample**

Call **512-555-0142** · Email **ben@example.com**

Needs you: Paperwork, 1 contract never sent. {{button:outline|Send ›}}

Active projects: Oak Ridge Rough-in

Open desk · Edit name, title & phone · Card and footer…
:::

- **Call** and **Email** open your phone's dialer and your mail.
- **Needs you** lists what waits on you for this person. Each line ends in the press that clears it.
- **Active projects** opens a project the person is on.
- The rest is the row's menu. It holds Invite, Edit, Link account, Combine and Archive, as a desk's ⋯ does. A dev finds **Imitate** there too.

A count like **⏱ 4** on a row is a press. It opens that person's hours waiting for approval.

You can still **swipe a row left**. That shows {{button:blue|Desk}}, {{button:purple|Imitate}} and {{button:gray|More}}. More opens the same sheet.

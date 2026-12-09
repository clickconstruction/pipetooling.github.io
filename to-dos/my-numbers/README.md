---
name: "My numbers"
number: 506
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises custom KPI dashboards. Today every person with a role sees the same sections, and nobody can
  put the three numbers they watch at the top. This card adds My numbers under Needs you: up to six tiles
  from a fixed list of readings the app already works out, each saying which way it moved and opening its own
  page, with three suggested for the person's role.
next: The owner's four picks, then PR 1, the list of numbers as a kernel.
ask: owner · decide · My numbers is a fixed list of about twelve readings, not a builder. Is a fixed list enough to call it custom?
size: M as a train of four (S · M · S · S)
blocker: The four calls. PR 2 owes one small migration push for a person's picks, unless the Dashboard's own picks can hold them.
---

# My numbers

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name, place and figure in both is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the eleven claims named there.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

## The claim it backs

The row numbers are the study's, which read the site as it stood on 2026-12-08.

| Row | The site's words | Today |
|---|---|---|
| 44 | *Custom KPI dashboards* | Partly. Each person picks their Dashboard's sections, and there is a short Dashboard. Nobody can build a tile of their own. |

## What is there today

- The Dashboard draws sections a person can show or hide: Needs you, My Schedule, Recent Reports and more. There is a short Dashboard (`src/lib/dashboard/shortDashboard.ts`).
- The numbers a person watches live on four other pages.
- A number on those pages does not say whether it got better or worse.

## The decision

Drawn to these picks. None is the owner's yet.

1. **The tiles sit under Needs you.** What waits on a person stays first. The numbers come second.
2. **Each tile says which way it moved,** in green or red, and opens its own page. *22 min, down from 48 min.*
3. **A fixed list of about twelve readings,** each one the app already works out, and up to six tiles. No builder.
4. **Change opens on the three suggested for the person's role,** and marks what is on. A person adds one in one press.
5. **A number the role may not open is never listed.** The list reads the same doors the pages do.
6. **It is on the short Dashboard too.**

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **A fixed list or a builder?** Pick: a fixed list of about twelve.
2. **How many tiles?** Pick: up to six.
3. **Does a new person start with tiles?** Pick: yes, the three suggested for their role, which they change.
4. **Is it on the short Dashboard too?** Pick: yes, under Waiting on you.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing put the tiles above Needs you. That pushes the list a person must act on down the phone, to make room for numbers they only read.
- Now the tiles sit under Needs you.
- A tile read *6 h* with no sense of good or bad. Now each says which way it moved, in green or red.
- The picker was four groups of names. Now it opens on the three suggested for the person's role, and marks what is already on.

## Where it plugs in

**Exists.** The Dashboard, its sections and the short Dashboard. The readings: milestones made (the schedule's hit rate), jobs running, what is ready to bill, hours waiting, thin margins.

**New.** One kernel, the list: each number with who may open it, which way is good, the page it opens, and the roles it is suggested for. A person's picks. The section and its Change sheet.

**Two tiles come from other cards.** *A customer waited* is #493's kernel. *A likely finish, my jobs* is #505's. The list ships without them and takes each when its card lands.

## The plan

1. **The list** (S). The kernel and its tests, with a test that every number names a door and a page.
2. **The section** (M). Under Needs you, with the picks kept per person.
3. **Change** (S). The sheet, the suggestions by role, the six-tile limit.
4. **The short Dashboard, and a guide** (S).

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

As a test superintendent and as a test office person:

1. Each opens the Dashboard. Needs you is first, and My numbers is under it with that role's three.
2. Press **Change** as the superintendent. No money number is listed.
3. Add a tile, reload, and it is still there. Add a seventh, and it is refused with its reason.
4. Press a tile. It opens the page the number comes from, and the number there is the same.

## What it rests on

#493 and #505 for two of the tiles. It ships without them.

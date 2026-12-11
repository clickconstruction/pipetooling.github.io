---
name: "My numbers"
number: 506
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 1, the list, built 2026-12-10 (v2.9654) with seven readings · PR 2, the section, built the same day (v2.9657) with three of them read · the person answered seven calls the same day · Bids sent joined the list (v2.9661) · PR 3, Change (v2.9665), and PR 4, the short Dashboard (v2.9666), built the same day · the reads for the five spans built the same day (v2.9686), so every one of the eight has a tile · `bridge-weekly-sheet` deployed the same day · the reads' look passed 2026-12-10 on the dev's seat and on the estimator's
summary: >
  The site promises custom KPI dashboards. Today every person with a role sees the same sections, and nobody can
  put the three numbers they watch at the top. This card adds My numbers under Needs you: up to six tiles
  from a fixed list of readings the app already works out, each saying which way it moved and opening its own
  page, with three suggested for the person's role.
next: Taunya's word on calls 506-11 and 506-12. Nothing is left to build, and every look this card named has passed, the five reads' on 2026-12-10 on the dev's seat, which draws the owner's three, and on the estimator's. A superintendent's tiles wait on card #495.
size: M as a train of four (S · M · S · S)
blocker: Nothing. The Dashboard's own picks hold a person's picks, so no PR here owes a push. It does not wait on card #493.
---

# My numbers

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

## Left to do

Read against main on 2026-12-10, hand-off run 33.

- **Built.** PR 1, the list (`src/lib/dashboard/myNumbers.ts`, v2.9654), with seven readings. PR 2, the section under Needs you (v2.9657), with reads for three: Ready to bill, Jobs working, Answered within the hour. *Bids sent* joined the list (v2.9661). The reads for the five spans (v2.9686): Bids sent, Crew in use, Field contribution, Milestones made, Done as planned.
- **Next.** Nothing left to build. A superintendent's tiles wait on card #495. Two calls are open with the person, and nothing is built for either: 506-11, Change's save under View as a named person, and 506-12, *within an hour* with the strip unfolded.
- **Seen in a browser.** The look of each PR passed by 2026-12-10. The five reads' look (v2.9686) passed that day on the dev's seat, which draws the owner's three, and on the estimator's three under View as. Not made: a superintendent's on the short Dashboard, since no listed page opens to that seat (card #495).
- **No migration.** A person's picks are rows of `user_dashboard_buttons` under `my_number:<key>`. The tiles draw in the list's order.
- **Change is built (v2.9665, PR 3).** The head's **Change** opens the sheet: the role's short list first, **Add** and **Take off**, each press saved, six at most. A person with nothing on keeps the card, so the way back stays. It lists a number only once its read has landed.
- **The short Dashboard has the card (v2.9666, PR 4).** The same card, under Waiting on you and above My Schedule, with the same **Change**. A superintendent on Short sees none, since no listed page opens to that seat (card #495).
- **Change names the short page's list (v2.9671).** Over the short Dashboard the window's first line says *under Waiting on you*. The walker of run 32 saw it say *Needs you* there.
- **It does not wait on card #493.** Only the tile *A customer waited* does.

**The seven calls of 2026-12-10.** The code said seven things the card did not. Each went to the person with a pick, and the person answered the same day: *Yes to all seven on 506*.

1. **Where a person's picks are kept.** The Dashboard's own picks table, so no push.
2. **A pile cannot say which way it moved.** The app keeps no earlier value for *Ready to bill* or *Jobs working*. A pile draws its size and one grey fact, in neither colour.
3. ***Hours waiting* is off the list.** It is a count that needs a press, and it is the Needs you line `hours-approvals` already.
4. ***Thin margins* is off the first list.** It lives on Job Summary and needs that page's whole read. Its target is kept per device.
5. ***Milestones made* and *Done as planned* are summed over the projects on GC projects,** this quarter against last, and open `/gc`. Each is worked out per project today.
6. **A superintendent's three wait on card #495.** A superintendent cannot open Building, and a number a seat may not open is never listed. Until then a superintendent sees no section. Verify with the owner's seat and an office seat.
7. **The first list.** *Ready to bill*, *Jobs working*, *Answered within the hour*, *Crew in use*, *Field contribution*, *Milestones made*, *Done as planned*, and one reading off the Bid Board. The owner starts on Ready to bill, Field contribution and Crew in use. The office starts on Ready to bill, Answered within the hour and Jobs working.

**The Bid Board's reading is *Bids sent*.** The call said *Bids won*. The Bid Board counts a bid in the week it was sent, so won dollars always read down. The person answered on 2026-12-10: *Yes to all on 506-7b*. *Bids sent* is on the list since v2.9661, the last four weeks against four weeks earlier, and an estimator starts on Bids sent, Answered within the hour and Milestones made. The week under way is in the page's count, so the tile is set against the same stretch four weeks earlier (506-8).

**The three calls of the reads.** The person answered on 2026-12-10: *Yes to all picks on 505 and 506*. 506-8: *Bids sent* is the page's card exactly, set against the same stretch four weeks earlier. 506-9: *Field contribution* prints in the Bridge's short form. 506-10: while hours wait on approval, *Field contribution* says the recorded average in grey with the hours that wait.

**Two facts for whoever builds PR 2.** There is no Billing tab: *Ready to bill* opens the Pipeline's Ready to Bill section. Four screens work out a ready-to-bill figure and they differ, so the tile reads the Pipeline's header figure, the one its page shows.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the eleven claims named there.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

And once the fifteen were written:

> All of these cards are just wonderful, for each one I would like us to map out in the app how we should add them and what they should look like based on all the users that use them and where buttons live and where we should add more buttons and surfaces after that do a pass of them thinking holistically, and asking ourselves "is this the best we can do" and then I can answer any questions on them while we get to the point they are ready to build

And on 2026-12-08, with the maps and the twelve questions of card 510 in hand:

> I like all of your picks, save them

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

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **The tiles sit under Needs you.** What waits on a person stays first. The numbers come second.
2. **Each tile says which way it moved,** in green or red, and opens its own page. *22 min, down from 48 min.*
3. **A fixed list of about twelve readings,** each one the app already works out, and up to six tiles. No builder.
4. **Change opens on the three suggested for the person's role,** and marks what is on. A person adds one in one press.
5. **A number the role may not open is never listed.** The list reads the same doors the pages do.
6. **It is on the short Dashboard too.**
7. **A tile never repeats the Needs you card.** A count that needs a press stays in Needs you. A tile is a reading with a direction.
8. **A crew on a phone gets no tiles.** The Job Mode card's squares, *This week* and *Tomorrow*, are a crew's numbers already.
9. **The section gets a chip on the Dashboard's section bar,** as every section has.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **A fixed list or a builder?** Answer: a fixed list of about twelve.
2. **How many tiles?** Answer: up to six.
3. **Does a new person start with tiles?** Answer: yes, the three suggested for their role, which they change.
4. **Is it on the short Dashboard too?** Answer: yes, under Waiting on you.
5. **Does a helper or a sub get tiles?** Answer: no. The Job Mode card's squares are theirs.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing put the tiles above Needs you. That pushes the list a person must act on down the phone, to make room for numbers they only read.
- Now the tiles sit under Needs you.
- A tile read *6 h* with no sense of good or bad. Now each says which way it moved, in green or red.
- The picker was four groups of names. Now it opens on the three suggested for the person's role, and marks what is already on.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

The tiles sit under what waits on a person, on both Dashboards. A crew on a phone keeps the squares it has.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The owner | The short Dashboard (`/dashboard`) | Three tiles under Waiting on you. | **Change** |
| The office | The full Dashboard (`/dashboard`) | The section under Needs you, and its chip on the section bar. | **Change** |
| Anyone with the section | The Change sheet (`Change, on the section`) | A list that reads the same doors the pages do. | **Add** |
| A helper or a sub | The Job Mode card's squares (`/dashboard`) | Nothing new. The squares are a crew's numbers already. | none |

**The new presses, and where each lives.**

- **Change**: the head of My numbers. For anyone with the section.
- **Add**: a reading on the Change sheet. For anyone with the section.

**Who does not meet it.**

- A helper or a sub. No tiles. The Job Mode card's squares are theirs.
- A number a seat may not open. It is never listed for that seat.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The map asked whether a tile repeats the Needs you card. The rule now: a count that needs a press stays in Needs you. A tile is a reading with a direction.
- A crew on a phone gets no tiles. The Job Mode card's squares are their numbers, and a second set would crowd the card.
- The section gets a chip on the Dashboard's section bar, as every other section has.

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

---
name: "Miles on a contractor's pay stub"
number: 500
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site says the pay stub carries the miles reported. The standalone pay tool does, and the app's own pay
  report has no miles line. This card has a contractor report their own miles once a week on the portal they
  already use, with their trips counted for them, and prints one line on the stub that says who reported it and
  that it is not part of pay.
next: The owner's four picks, then PR 1, the week's report and its table.
ask: owner · decide · The stub prints miles as a record with no rate and no dollar worth. Is that right for your contractors?
size: S as a train of three (S · S · XS)
blocker: The four calls. PR 1 owes one migration push.
---

# Miles on a contractor's pay stub

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name, place and figure in both is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the *smallest builds that back the most claims*.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

## The claim it backs

The row numbers are the study's, which read the site as it stood on 2026-12-08.

| Row | The site's words | Today |
|---|---|---|
| 52 | *Pay stub generator with miles reported* | Partly. The standalone tool does this. In the app, pay stubs carry no miles. |

## What is there today

- A contractor's pay report is made by `src/lib/pay/generatePayStub.ts` and drawn in `PayStubViewModal.tsx`. It carries sub labor, what is taken off, and pay due. No miles.
- Trips are kept (`src/lib/trips/`). Miles live on vehicles and trips, not on pay.
- The miles are on a second paper, made in another tool. The controller checks two records against each other, and types the miles from a text or a call.

## The decision

Drawn to these picks. None is the owner's yet.

1. **The person who drove reports the miles.** The claim is *miles reported*, and the controller did not drive them.
2. **The portal asks once a week,** with the week's trips already counted and one box for other miles. **Report 212 miles**, or **No miles this week**, which is an answer too.
3. **The stub prints one line:** *Miles reported for the company 212 mi. Reported by the contractor on Dec 6. Not part of pay. For your own tax records.*
4. **No rate and no dollar worth.** A dollar figure on a pay report reads as pay, and the rate changes each January.
5. **The pay week never waits on it.** With no report, the stub prints *No miles reported*.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Do the miles change pay?** Pick: no. A record only, as the standalone tool prints it.
2. **Whose reports?** Pick: contractors alone. An employee in a company vehicle reports none.
3. **Does the stub print a rate and a dollar worth?** Pick: no.
4. **What if nobody reports?** Pick: the stub prints with *No miles reported*, and the pay week is never held for it.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing had the controller type the miles. The claim is *miles reported*, and the person who can report them is the one who drove.
- Now the contractor's portal asks once a week, with their trips already counted.
- The first drawing printed a rate and a dollar worth under the pay. Both are gone, and the line now says it is not part of pay.
- Added what happens when nobody reports, so the pay week never waits on it.

## Where it plugs in

**Exists.** The pay report's maker and its window, the People page's pay stubs tab (`PeoplePayStubsTab.tsx`), trips, and the contractor's own page.

**New.** One table: a person, a week, the trips' miles, the other miles, when it was reported, and *none this week*. A kernel that adds a week's trips. The card on the contractor's page. The line on the stub.

**Worth one read by whoever does the company's books** before PR 3: the line's last words, *For your own tax records*.

## The plan

1. **The week's report** (S). One migration: the table with the four fences, a contractor writing their own row alone. The kernel with tests.
2. **The portal's card** (S). *Miles you drove for us*, the two presses.
3. **The stub's line** (XS). In the maker and the window, and *No miles reported*. A guide's paragraph.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

With a test contractor:

1. On their page, the week shows their trips' miles. Type other miles and press **Report**.
2. Make that week's pay report. It carries the one line, the name and the day, and no dollar figure for miles.
3. For a week with no report, make the stub. It prints, with *No miles reported*.
4. As a second contractor, try to read the first one's report. It is refused.

## What it rests on

Nothing.

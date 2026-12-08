---
name: "The public site says what the app does"
number: 492
group: gated
status: asked 2026-12-08 · the site read line by line against the app the same day · a mock-up and its second pass the same day · nothing built
summary: >
  The company's public site makes 71 claims. Six lines on its Tools page say more than the app does, one
  link is dead and two links open demos of things the app does not have. This card makes each true line the
  link to its own public guide page, holds a line another card builds off the page until that card ships, and
  rewords the integration list in words the app backs. The work is in the site's own repositories, not this one.
next: The owner's three picks, then one PR in the site's repository for the Tools page.
ask: owner · decide · The Tools page is drawn with unbuilt lines taken off until their cards ship. Is that the page you want?
size: S as a train of two (S · XS), both in the site's repositories
blocker: The three calls. The work is in another repository, so the session that builds it starts there.
---

# The public site says what the app does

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
| 45 | *Compatible with major project management software* | The schedule reads a file saved from Project or Primavera, and exports one. Nothing else connects. |
| 46 | *API access for custom integrations* | A read-only door for a coding agent, for a dev alone. No keys for a customer. |
| 48 | *Single sign-on authentication* | Sign in with Google. No company single sign-on. |
| 49 | *Cloud and on-premise deployment options* | Cloud only. On-premise is not worth building and runs against the deploy model. |
| 43 | *Cost optimization recommendations* | Findings, not recommendations: thin margins, what a line should cost, the narrowest step. |
| 55 | *Piping specs, takeoffs and documentation* | True. The link lands on the app's sign-in, so a visitor sees nothing. |

## What is there today

- The Tools page has three product cards, each with a **Visit** button. One button answers 404. Two open demos that are not the app.
- A line that is true and a line that is hoped for read the same. A visitor cannot tell which is which.
- The integration list has five lines. One is true as written.
- The Pipe Tooling link goes to the app's own address, which asks for a sign-in.
- The app already draws a public page for every help guide at `/g/<slug>/`, with no sign-in (`docs/HELP_SHARE_CARDS.md`). Nothing on the site links to one.

## The decision

Drawn to these picks. None is the owner's yet.

1. **A true line is its own proof.** Each line the app backs becomes a link to the public guide page that shows it.
2. **A line another card builds comes off the page** until that card ships. The card that ships it puts the line back, as its last step. The lines held are *Instant messaging with team categorization* (#498), *Photo and document sharing with markup* (#497) and *GPS location tracking for deliveries and team members* (#502 and #504).
3. **No Visit buttons.** That removes the dead link and both demos in one move.
4. **The integration list is reworded** to five lines the app backs: *Reads a schedule saved from Project or Primavera*, *A read-only door for your own coding agent*, *Spreadsheet downloads and schedule import*, *Sign in with Google*, *Runs in the cloud*.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Do unbuilt lines come off, or stay with a note?** Pick: they come off. The page then never says more than the app does.
2. **Does the checklist tool's own address come back?** Pick: no.
3. **Where does the Pipe Tooling link go?** Pick: a public guide, since the app's own address asks for a sign-in.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing kept every bullet and swapped three Visit buttons for three identical *See how it works* buttons. A visitor still could not tell a true line from a hoped-for one.
- Now each line is the link, so the proof sits on the claim itself.
- Now a line another card builds is held off the page until that card ships, so the page is true on every day between.
- Added what a pressed line opens, so the owner sees the page a visitor lands on.

## Where it plugs in

**Exists.** The public guide pages at `/g/<slug>/`, built for every guide from its title, category and first paragraph. The guides themselves in `src/content/help/`.

**New, and not in this repository.** The site's repositories sit in the same GitHub organisation: the main site, and one each for the three tools the Tools page names. The checklist tool's repository answers 404 on Pages today.

**In this repository.** Nothing, unless a line needs a guide that does not exist yet. A line with no guide gets one here first, by the usual rule that a guide ships with its feature.

## The plan

1. **The Tools page** (S, the site's repository). The three product cards and the integration list as drawn. Each kept line links to its guide's public page. The three held lines come off. The Visit buttons come off.
2. **The Pipe Tooling link** (XS, the site's repository). It points at a public guide.

Then, not part of this train: each of #497, #498, #502 and #504 puts its own line back on the Tools page as its last step. Owes nothing on prod.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

Signed out, in a private window:

1. Open the site's Tools page. Press every link on it. Each opens a guide's public page, and none asks for a sign-in.
2. Read the page against rows 43 to 55 of the study. No line says more than its row's *Today* column.
3. The three held lines are not on the page.

## What it rests on

Nothing. It can ship before any other card here. #493 later gives the site one true number to put where *35%* is now, and that swap is #493's last step, not this card's.

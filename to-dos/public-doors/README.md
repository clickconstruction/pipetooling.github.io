---
name: "Two public doors: a vendor applies, a visitor asks"
number: 499
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day
summary: >
  The site asks a visitor about their stalled job, and asks a vendor to apply. Neither answer reaches the app.
  One lands in an inbox, the other is an email address. This card gives each a door: a visitor's ask lands in
  Messages, on the New list where the office already sorts what came in, and counts in Prospects. A vendor fills
  four boxes and gets the trade partner's portal link, where the license, the insurance certificate and the
  references go.
next: PR 1, the visitor's ask onto Messages' New list.
size: M as a train of four (S · M · S · S)
blocker: Nothing to start. Each door is a public write onto prod, so each owes a function deploy and a read of its guard.
---

# Two public doors: a vendor applies, a visitor asks

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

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
| 58 | A vendor application, references, a quality check, license and insurance | Partly. The app approves a company new to us, onboards a sub and keeps the insurance a job's subs must carry. The site asks for an email. |
| 19 | *A person replies, not a queue. No newsletter, no sales sequence* | Not software. The site's form posts to its own address, and nothing in the app receives it. |

## What is there today

- The Vendors page lists a license, insurance and references, and then asks for an email. Nothing asks for them.
- Someone retypes the email into GC projects → Trade partners, where a company new to us waits for **Approve**, **Approve up to this** or **Decline**.
- The site's contact form posts to an address of the site's own. The note goes to an inbox.
- Prospects has three funnels (Jobs, Hires, Subs) and a first step, Identify. A site visitor never arrives in it.
- The app has public doors already, built the same way: the quote page for a supplier (`get-rfq-quote-page`, `submit-rfq-quote`), `/show/:code`, `/way/:code`, the contract's code, and a trade partner's portal.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **A vendor's public step is four boxes:** company, trade, name, phone or email. A minute to fill.
2. **No file goes through a public page.** The vendor is sent the trade partner's portal link, and adds the license, the insurance certificate and two references there. It is the same page their quotes and papers will live on.
3. **The office sees an application only when it is whole,** in Trade partners where it already approves a new company, marked *applied from the site*.
4. **A visitor's ask lands on Messages → New,** where the office already sorts a new number, as one row: their own words, the job and what it waits on, marked *asked on the site*. One press answers it. Prospects → Jobs → Identify counts the same ask.
5. **The wait is counted by the reading that exists.** Messages' *Answered within an hour* and *Longest wait right now* read the ask as they read any message.
6. **A vendor's application counts in Prospects → Subs too,** the funnel for trade companies, so that funnel stays true.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **What must a vendor give before the office sees them?** Answer: a license number, an insurance certificate and two references.
2. **Who is told when an ask or an application arrives?** Answer: the office's Needs you card. An ask from a visitor also pushes to whoever answers them.
3. **How is junk kept out?** Answer: a hidden field and a limit per address, as the site's form has today.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing took an insurance certificate through a public form. That is a file upload open to the whole internet, and a second place for a vendor's papers to live.
- Now the public step is four boxes. The papers go through the trade partner's portal, which already holds papers and which the vendor keeps.
- The office now sees an application only once it is whole, so nobody reads half of one.
- The visitor's row now counts its wait, with **Call** beside it.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

A visitor's ask lands where the office already sorts a new number. A vendor's application lands where the office already approves a new company.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| A visitor | The site's contact form (`clickconstruction.com/contact`) | The form posts to the app, and says a person has it. | **Send** |
| The office | Messages, the New list (`/messages`) | The ask is a row of the list that already sorts what came in. One press answers it, and the week's strip counts the wait. | **Answer** |
| The office and estimators | Prospects, Jobs, Identify (`/prospects`) | The same ask counts in the funnel, so the funnel is true. | **Open** |
| A vendor | The site's Vendors page, then its portal (`the trade partner's portal link`) | Four boxes in public. The papers go on the portal the company will keep using. | **Add it** |
| The office | GC projects, Trade partners (`/gc`) | A whole application waits where a new company already waits, with its mark. | **Approve** |

**The new presses, and where each lives.**

- **Answer**: a visitor's ask on Messages, New. For the office.
- **Add it**: Your application on the trade partner's portal. For a vendor.
- **Open**: the ask's row on Prospects, Jobs, Identify. For the office and estimators.

**Who does not meet it.**

- A helper, a sub or a superintendent. Neither door is theirs.
- An application that is not whole. The office does not see it. The vendor's portal says what is missing.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The card landed a visitor's ask in Prospects alone, where nobody answers anything. Messages already has a **New** list for what came in, and a strip that counts how long it waited.
- The ask is now a row there, answered in one press, and its wait is counted by the reading that exists. Prospects counts it too.
- Prospects has a Subs funnel for trade companies. A vendor's application counts there, so that funnel is true as well.

## Where it plugs in

**Exists.** Prospects and its Identify step. Trade partners and its approval. The trade partner's portal. The public functions for a supplier's quote, as the pattern for a public write. The Needs you card.

**New.** One public function for a visitor's ask and one for a vendor's four boxes, each with the hidden field and the limit per address. Where the ask came from, on a prospect. *Your application* on the trade partner's portal, with its three parts. The *applied from the site* mark and the whole-only rule.

**In the site's repository.** The form posts to the new door, and the Vendors page gets its four boxes.

The visitor's wait is #493's kernel.

## The plan

1. **A visitor's ask** (S). The public function, its guard, the prospect's row and its mark. The site's form posts to it. One function deploy.
2. **A vendor applies** (M). The public function that makes a company not vetted yet and sends the portal link. *Your application* on the portal. One migration for what the application keeps.
3. **Whole, then seen** (S). Trade partners shows it only when all three are in.
4. **Told, and counted** (S). Needs you, the push, and the wait. A guide.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

With made-up names, signed out, in a private window:

1. Send the site's form. A row is in Prospects → Jobs → Identify, marked *asked on the site*, counting its wait.
2. Send it twenty times from one address. The door stops answering before the twentieth.
3. Fill the vendor's four boxes. A portal link arrives. Trade partners shows nothing yet.
4. On the portal, add the license, a certificate and two references. Now Trade partners shows the company, whole, marked *applied from the site*.
5. Delete every test row made.

## What it rests on

Nothing to start. #493's kernel for the wait.

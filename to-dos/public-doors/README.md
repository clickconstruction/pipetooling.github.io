---
name: "Two public doors: a vendor applies, a visitor asks"
number: 499
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site asks a visitor about their stalled job, and asks a vendor to apply. Neither answer reaches the app.
  One lands in an inbox, the other is an email address. This card gives each a door: a visitor's ask lands in
  Prospects with its wait counted, and a vendor fills four boxes and gets the trade partner's portal link, where
  the license, the insurance certificate and the references go.
next: The owner's three picks, then PR 1, the visitor's ask into Prospects.
ask: owner · decide · A vendor gives a license, an insurance certificate and two references before the office sees them. Is that the list?
size: M as a train of four (S · M · S · S)
blocker: The three calls. Each door is a public write onto prod, so each owes a function deploy and a read of its guard.
---

# Two public doors: a vendor applies, a visitor asks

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
| 58 | A vendor application, references, a quality check, license and insurance | Partly. The app approves a company new to us, onboards a sub and keeps the insurance a job's subs must carry. The site asks for an email. |
| 19 | *A person replies, not a queue. No newsletter, no sales sequence* | Not software. The site's form posts to its own address, and nothing in the app receives it. |

## What is there today

- The Vendors page lists a license, insurance and references, and then asks for an email. Nothing asks for them.
- Someone retypes the email into GC projects → Trade partners, where a company new to us waits for **Approve**, **Approve up to this** or **Decline**.
- The site's contact form posts to an address of the site's own. The note goes to an inbox.
- Prospects has three funnels (Jobs, Hires, Subs) and a first step, Identify. A site visitor never arrives in it.
- The app has public doors already, built the same way: the quote page for a supplier (`get-rfq-quote-page`, `submit-rfq-quote`), `/show/:code`, `/way/:code`, the contract's code, and a trade partner's portal.

## The decision

Drawn to these picks. None is the owner's yet.

1. **A vendor's public step is four boxes:** company, trade, name, phone or email. A minute to fill.
2. **No file goes through a public page.** The vendor is sent the trade partner's portal link, and adds the license, the insurance certificate and two references there. It is the same page their quotes and papers will live on.
3. **The office sees an application only when it is whole,** in Trade partners where it already approves a new company, marked *applied from the site*.
4. **A visitor's ask lands in Prospects → Jobs → Identify** as one row: their own words, the job and what it waits on, marked *asked on the site*.
5. **The row counts how long the ask has waited.** The site promises a person, so the wait is the thing to watch.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **What must a vendor give before the office sees them?** Pick: a license number, an insurance certificate and two references.
2. **Who is told when an ask or an application arrives?** Pick: the office's Needs you card. An ask from a visitor also pushes to whoever answers them.
3. **How is junk kept out?** Pick: a hidden field and a limit per address, as the site's form has today.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing took an insurance certificate through a public form. That is a file upload open to the whole internet, and a second place for a vendor's papers to live.
- Now the public step is four boxes. The papers go through the trade partner's portal, which already holds papers and which the vendor keeps.
- The office now sees an application only once it is whole, so nobody reads half of one.
- The visitor's row now counts its wait, with **Call** beside it.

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

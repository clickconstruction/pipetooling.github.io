---
name: "Two public doors: a vendor applies, a visitor asks"
number: 499
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 1's door built 2026-12-10 (v2.9698) and on prod 2026-12-11 with its guard read, the site's form not pointed at it yet · one kept ask of ZZ Test words seen live and passed 2026-12-11 · Taunya took picks 499-F to 499-K on 2026-12-11 · calls 499-L to 499-T sent the same day, not answered · PR 2's door built 2026-12-13 (v2.9729) on the sheet's picks 499-L to 499-Q · PR 2b's *Your application* built the same day (v2.9731) on pick 499-M · PR 3's whole, then seen built the same day (v2.9734) on picks 499-R and 499-S, pushed and deployed the same day · the looks at PR 2's door and at *Your application* passed 2026-12-13, the mail half and the Spanish read not seen
summary: >
  The site asks a visitor about their stalled job, and asks a vendor to apply. Neither answer reaches the app.
  One lands in an inbox, the other is an email address. This card gives each a door: a visitor's ask lands in
  Messages, on the New list where the office already sorts what came in, and counts in Prospects. A vendor fills
  four boxes and gets the trade partner's portal link, where the license, the insurance certificate and the
  references go.
next: The walker's look at whole, then seen (PR 3, v2.9734), by the road in its fragment. Its migration is pushed and its four functions are deployed (2026-12-13), with their guards read on prod and nothing kept. Then told and counted (PR 4), not started: its push for a visitor's ask reaches a real person's phone, which is the person's to answer first. Passed on 2026-12-13: PR 2's door (v2.9729) on the company landing once under *New to us*, its portal's preview and **Remove from the bench**, and *Your application* (PR 2b, v2.9731) on its five steps. Not seen: the door's mail half, which wants an address the mail service takes, since the door answers a failure and keeps the company when the mail does not go (pick 499-Z), and the Spanish read, which waits on the portal's Spanish switch. The site's two forms post to the doors from the site's own repository (both requests are below).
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

1. **A visitor's ask** (S). The public function, its guard, the prospect's row and its mark. The site's form posts to it. One function deploy. **The door is built (v2.9698) and on prod since 2026-12-11; the site's form is not pointed at it yet.**
2. **A vendor applies** (M). The public function that makes a company not vetted yet and sends the portal link. *Your application* on the portal. One migration for what the application keeps. **The door is built (v2.9729); *Your application* on the portal is cut from it as PR 2b and built too (v2.9731), so each fit one sitting.**
3. **Whole, then seen** (S). Trade partners shows it only when all three are in. **Built (v2.9734).**
4. **Told, and counted** (S). Needs you, the push, and the wait. A guide.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## PR 1 as built (v2.9698, 2026-12-10)

The door is the edge function `site-ask`. Its section in `docs/EDGE_FUNCTIONS.md` is the reference, and `docs/recent-features/v2.9698.md` says how to verify it.

### The five picks of 2026-12-10

Five calls the plan left open went to the owner, who answered *Yes to all picks on 499 and 502*.

- **499-A.** The door is built in this repository. The site's form lives in another repository nobody here opens, so its exact request is written below for whoever edits the site.
- **499-B.** The door makes a prospect first, marked as from the site, takes its contact with `contact_for_prospect`, and writes one inbound line on the existing `portal` channel. It lands under New as *Who has it?*. No new channel.
- **499-C.** The row's owner is the owner's account, read by role on the server.
- **499-D.** The limit is a small table of asks the door counts, 5 an hour and 20 a day per address, one migration.
- **499-E.** The door keeps the name, a phone or an email (one is required), the city, the project type, the stage and their words. The company and the role go in the prospect's notes. No file, and no address beyond the city.

### PR 1's own picks

Six more the build met.
Asked on 2026-12-11 whether she takes these picks, Taunya answered: *Yes, all picks*.
Each is undone by a small PR.

- **499-F.** The row's lane on Prospects is **Jobs to build** (`gc_lead`), since the form asks about a job, its type and its stage. To undo: one word in `site_ask_land`.
- **499-G.** Two accounts hold the owner's role, and one of them is a sample account. The row's owner is the oldest active one that is not a sample account, a training account or a digital twin, which on prod is one account. To undo: the read in `site_ask_land`.
- **499-H.** `contact_for_prospect` refused the server's own key. The migration lets that key through its sign-in gates, and one function, `site_ask_land`, writes all of an ask or none. To undo: restore the function as `20261028220000` wrote it and write the contact from the edge function.
- **499-I.** The limit counts the visitor's own address, so the site's page posts straight from the browser. A forwarded address is not trusted.
- **499-J.** The whole door takes 60 asks a day, whatever the address. To undo: `SITE_ASK_DOOR_PER_DAY` in `_shared/siteAskGuard.ts`.
- **499-K.** The mark is the prospect's source, *Asked on the site*, and the same words open the line on Messages. No screen changed.

### PR 1 on prod (2026-12-11)

PR #11297 merged at 06:46 UTC.
The migration `20261210224500_site_asks` was pushed in the same minute, and the ledger read level.
The function `site-ask` was deployed at 06:47 UTC with no sign-in check at the gateway, as `config.toml` pins it.
The types PR #11309 merged at 07:26 UTC, and the dev seat was deployed after it.
The guard was read at 07:28 UTC: a post with the hidden box filled answered 200 with the thanks, a post with neither a phone nor an email answered 422 with `noReach`, and `site_ask_counts()` read no ask before and no ask after.
A kept ask has not been sent yet: that is the walker's look, in `docs/recent-features/v2.9698.md` under *How to verify*.

### The request the site sends

For whoever edits the site's repository. The contact form posts to the app's door in place of `contact.clickconstruction.com`.

- **Address:** `https://yewfzhbofbbyvkvtaatw.supabase.co/functions/v1/site-ask`
- **Method:** `POST`, sent by the visitor's own browser. Do not pass it through a worker: the door counts its limit by the address the post comes from.
- **Headers:** `Content-Type: application/json`. No key and no `Authorization` header.
- **Body:** one JSON object with the form's boxes as text.

```json
{
  "name": "their name",
  "email": "their email address, or empty",
  "phone": "their phone number, or empty",
  "company": "their company, or empty",
  "role": "their role, or empty",
  "city": "the job's city, or empty",
  "project_type": "the project type, or empty",
  "stage": "where the job stands, or empty",
  "message": "their own words",
  "website": ""
}
```

- **Required:** `name`, `message`, and one of `email` and `phone`. A phone is ten digits of a US number, in any punctuation.
- **The hidden box:** keep `website` in the form, hidden from a person and from a screen reader, and always send it. A person leaves it empty.
- **A plain form post works too** (`application/x-www-form-urlencoded`, the same names), for a page with no script.

What the door answers, and what the page does with it:

| Status | Body | The page |
|---|---|---|
| 200 | `{ "ok": true, "thanks": "..." }` | Shows `thanks`, or its own words that a person has the note, and clears the form. |
| 422 | `{ "ok": false, "code": "...", "error": "..." }` | Shows `error` beside the form and keeps what was typed. `code` is `noName`, `noReach`, `badEmail`, `badPhone` or `noWords`. |
| 429 | `{ "ok": false, "code": "limited", "error": "..." }` | Shows `error`, which asks them to call. |
| 413, 500 | `{ "ok": false, "code": "...", "error": "..." }` | Shows `error`, or the office's number. |

Turn the **Send** press off while the post is on its way, so one press sends one ask. A browser's check before the post (`OPTIONS`) is answered for every origin.

## PR 2 as built (v2.9729, 2026-12-13)

The door is the edge function `site-vendor`. Its section in `docs/EDGE_FUNCTIONS.md` is the reference, `docs/migrations/20261213020500_site_vendor_door.md` says what the database keeps, and `docs/recent-features/v2.9729.md` says how to verify it.

It is the door alone. *Your application* on the portal (pick 499-M) is PR 2b, below: until it lands, a vendor who opens the link meets the portal's form for a company new to us as it stood, and its certificate upload.

### PR 2's picks

The sheet's picks, taken as they stand. Nobody has answered them, so each says how a later PR would undo it.

- **499-L, what the door makes.** One company on Trade partners, not vetted yet, with its contact, written all or nothing by `site_vendor_land`, which only the server's key may call. `gc_companies.applied_from_site_at` says when it applied. No Prospects row. To undo: have `site_vendor_land` write a Prospects row of kind `sub_lead` beside the company, in one migration.
- **499-N, how the link reaches the vendor.** The box asks for an email, a phone is extra, and the door's answer never carries the link. To undo for a phone alone: no function sends a text today, so that is a build of its own. To put the link in the answer: one line in `_shared/siteVendorDoor.ts`, which the card advises against, since the link opens a page that takes file uploads.
- **499-O, a company already on record.** No second company. The address on record gets its link again, and the page says the same thanks either way. To undo: drop the match in `site_vendor_land`, and every post makes a company.
- **499-P, the limit.** The ask's numbers, 5 an hour and 20 a day from one address and 60 a day through the door, counted apart in the same small table by a new column, `site_asks.door`. To undo: the three numbers in `_shared/siteVendorGuard.ts`.
- **499-Q, the trade box.** The door keeps one trade. A word that is one of the app's trade words in any case is kept in the app's spelling, and a word off the list is kept as typed. To undo: refuse a word off the list in `readSiteVendor`.

Pick 499-M is PR 2b's, 499-R and 499-S are PR 3's, and 499-T is PR 4's.

### PR 2's own picks

Six more the build met. Each is undone by a small PR.

- **499-U. Which address is on record.** A company matches by its own email, by the email of anyone still on the company, or by its own phone. A person taken off the company is no match. To undo: the match in `site_vendor_land`.
- **499-V. A match by phone never mails the typed address.** The link goes to the typed address only when that address is on record for the company, else to the company's own address. So nobody gets a company's page by typing its phone. To undo: nothing should.
- **499-W. Three mails a day to one company.** The door is open, so a stranger can type a real company's address again and again. Past three in a day the door says its thanks and mails nothing. To undo: `SITE_VENDOR_AGAIN_PER_DAY` in `_shared/siteVendorGuard.ts`.
- **499-X. A link the office turned off stays off.** A company whose every link is off gets no new one from this door. A company that never had a link gets its first. To undo: the link's rule in `site_vendor_land`.
- **499-Y. The mail holds none of the vendor's words** but the names on record in its greeting, and a web address inside a name is refused at the door. It is logged as `site_vendor_link`, its copy is kept as a trade email's is with the link cut out, and no line is written on the portal's messages. To undo: the lines in `_shared/siteVendorGuard.ts`.
- **499-Z. A mail that does not go answers as a failure,** and the company stays. The vendor's second try finds the company on record and mails the link. To undo: answer the thanks in `_shared/siteVendorDoor.ts`, and a vendor whose mail failed never hears of it.

### The request the site sends for a vendor

For whoever edits the site's repository. The Vendors page gets four boxes in place of its email address.

- **Address:** `https://yewfzhbofbbyvkvtaatw.supabase.co/functions/v1/site-vendor`
- **Method:** `POST`, sent by the vendor's own browser, as for the contact form. Do not pass it through a worker.
- **Headers:** `Content-Type: application/json`. No key and no `Authorization` header.
- **Body:** one JSON object with the form's boxes as text.

```json
{
  "company": "their company's name",
  "trade": "one trade",
  "name": "their name",
  "email": "their email address",
  "phone": "their phone number, or empty",
  "website": ""
}
```

- **Required:** `company`, `trade`, `name` and `email`. A phone is extra, and when given it is ten digits of a US number, in any punctuation.
- **The trade box** offers the app's own words, and may take a word of the vendor's own: Sitework, Landscaping, Concrete, Masonry, Structural steel, Framing and drywall, Roofing, Doors and hardware, Glass and storefront, Painting, Flooring, Millwork, Fire sprinkler, Plumbing, HVAC, Electrical.
- **The hidden box:** keep `website` in the form, hidden from a person and from a screen reader, and always send it.
- **A plain form post works too** (`application/x-www-form-urlencoded`, the same names).

What the door answers, and what the page does with it:

| Status | Body | The page |
|---|---|---|
| 200 | `{ "ok": true, "thanks": "..." }` | Shows `thanks`, which tells them to look for an email with their link, and clears the form. |
| 422 | `{ "ok": false, "code": "...", "error": "..." }` | Shows `error` beside the form and keeps what was typed. `code` is `noCompany`, `noTrade`, `noName`, `noEmail`, `badEmail`, `badPhone` or `noLinks`. |
| 429 | `{ "ok": false, "code": "limited", "error": "..." }` | Shows `error`, which asks them to call. |
| 413, 500 | `{ "ok": false, "code": "...", "error": "..." }` | Shows `error`, which asks them to try again or call. |

Turn the **Apply** press off while the post is on its way. The page never shows a link: the link comes by email.

## PR 2b as built (v2.9731, 2026-12-13)

*Your application* on the trade partner's portal. `docs/recent-features/v2.9731.md` says what it adds and how to verify it, and `docs/migrations/20261213023149_gc_trade_application_pieces.md` says what the database keeps.

A company new to us opens its page and meets **Your application**: License, Insurance certificate and Two references, with *1 of 3 in*. It adds one at a time. The page says we are checking it once all three are in.

### PR 2b's picks

- **499-M, *Your application*.** The portal's own form and its certificate upload under that name, as three lines with their count. The two references are two rows of a name and a phone (`gc_company_vetting_forms.reference_rows`). Years in business and past jobs stay, not required. To undo: draw the form as one send again in `GcTradePortalPapers.tsx`, and have `gc_trade_vetting_form` refuse a blank line.

### PR 2b's own picks

- **499-M1. One piece at a time.** The verb keeps the piece sent and leaves the rest, so a license goes alone and the references go alone. To undo: have the verb refuse a send without both.
- **499-M2. Insurance in words is no longer asked.** The certificate says the insurer and the limits. The column stays, a form already sent keeps its words, and the office's box says *Not given*. To undo: one more line in `LicenseForm`, since the verb still takes it.
- **499-M3. Exactly two references, each with a phone of seven digits or more.** To undo: the count and the digits in the verb and in `ReferencesForm`.
- **499-M4. The page shows the license back, and of the references only that they are in.** The portal's slice never carries a reference's name or phone. To undo: take `license` out of `TRADE_PORTAL_FIELDS.vettingForm`.
- **499-M5. Every company new to us meets it,** not only one that applied from the site. It is the portal's one form, so a company the office added meets the same three lines. To undo: pass `applied_from_site_at` in the slice and draw the old form for the rest.
- **499-M6. A certificate counts as in once it is sent.** It waits for the office's look as before, and one already on file counts too. To undo: `portalApplication` in `src/lib/gc/portal.ts`.
- **499-M7. A form sent before this reads as whole.** Its references are words, and they count as in. Nobody is asked to send theirs again.
- **499-M8. The office's words are not changed yet.** Trade partners says *form in* once any part is in, and its box shows a missing part as *Not in yet*. Making the office see only a whole application is PR 3 (pick 499-R).

### What PR 3 stood on

- `applicationFormParts` in `src/lib/gc/vetting.ts` says whether the license and the references are in, from the office's rows too.
- On the server, whole is: `license <> ''`, and two rows in `reference_rows` or words in `reference_list`, and a certificate paper of the company's that is `received`, or `signed` with its last day.
- The places that say *form in* from the form's row alone: `vettingChip` and `canAward` in `vetting.ts`, `GcCompanyWindow.tsx`, `benchRemove.ts`, and `form_in` in `20261009140000_gc_award_and_sow.sql`.

## PR 3 as built (v2.9734, 2026-12-13)

Whole, then seen. `docs/recent-features/v2.9734.md` says what it adds and how to verify it, and `docs/migrations/20261213174049_gc_award_three_parts.md` says what the database changes.

A company that applied on the site shows on Trade partners once its license, its insurance certificate and its two references are all in, marked *applied from the site*. Until then it is on no office screen. A company the office added shows as it always did.

### PR 3's picks

- **499-R, whole then seen.** The whole-only rule holds for a company that applied from the site alone. To undo: `waitsOnApplication` in `src/lib/gc/vetting.ts` returns false.
- **499-S, nothing chases it.** The portal says what is missing, and a developer's count says how many wait.

### PR 3's own picks

- **499-R1. The hide is in the office's read.** `officeCompanies` leaves a waiting applicant out of `loadGcBoardRows`, so it is on no office screen: Trade partners, the Ask window, the bench count. The row stays in the database and its portal is untouched. To undo: `loadGcBoardRows` returns every company again.
- **499-R2. *Form in* means all three parts, for every company new to us.** Fewer reads *2 of 3 in*. A certificate on file counts as a part. `gc_award` says the same three sentences. To undo: `vettingWords`, `canAward` and `notVettedLine` read the form's row again, and a migration puts `form_in` back in `gc_award`.
- **499-R3. The mark stays after approval.** *applied from the site* is on the New to us row, and the company's window keeps a **Came to us** line. To undo: delete the chip and the line.
- **499-R4. Bench remove's words are not changed.** *They sent us their form* still holds a company with one part in, which is true as history. Changing it means restating `gc_remove_bench_company` and `gc_bench_holds`.
- **499-R5. The company file's *Company form* line is not changed.** It says the day the form was sent and the license.
- **499-S1. The developer's count is a line on Trade partners,** read from the same rows, with no RPC. To undo: delete the line and `applicationsWaiting`.

### What PR 4 can stand on

- `applicationParts(partner).whole` with `partner.appliedFromSiteOn` set is a whole application from the site: the Needs you line of pick 499-T reads it from the board's state.
- Prospects → Subs reads the bench through `loadGcBoardRows` (`src/lib/prospects/benchRead.ts`), so a site applicant counts *On the bench* once it is whole, and never before.
- `GcState.applicationsWaiting` is the count of the ones not whole yet.

## The calls for PRs 2 to 4

Sent to Taunya on 2026-12-11, each with the pick below. None is answered yet. On 2026-12-13 the hand-off's run 36 built PR 2's door on the picks as they stand, by the owner's standing word that nothing waits parked: each pick taken is under *PR 2 as built* with how a later PR would undo it.

**What the read found first.** The trade partner's portal already has a form for a company new to us: a license, insurance in words, years in business, references and past jobs (`gc_company_vetting_forms`, the verb `gc_trade_vetting_form`). It has a certificate upload too (`gc_trade_coi`). Trade partners already lists a company not vetted yet under **New to us**, form or no form, with **Approve**, **Approve up to this** and **Decline**. A portal link goes by email alone, and no function sends a text. So the vendor's door is mostly a way in, not a new page.

- **499-L. What the door makes.** Pick: one company on Trade partners, not vetted yet, with its contact, written all or nothing by one function only the server's key may call, as the ask is. One new column says when it applied from the site. No Prospects row is made.
- **499-M. *Your application*.** Pick: it is the portal's own form and its certificate upload under that name, drawn as three lines (License, Insurance certificate, Two references) with *1 of 3 in*. It is not a second form. The two references become two rows of a name and a phone. Years in business and past jobs stay, not required.
- **499-N. How the link reaches the vendor.** Pick: the vendor's box asks for an email, and a phone is an extra. This amends decision 1's *phone or email* for the vendor alone. The door's answer never carries the link, since a link in the answer would hand any robot a page that takes file uploads.
- **499-O. A company already on record,** by the same email or phone. Pick: no second company. The email on record gets its link again. The page says the same thanks either way, so it never tells a stranger who is on record.
- **499-P. The limit.** Pick: the ask's numbers, 5 an hour and 20 a day from one address and 60 a day through the door, counted apart from the asks in the same small table.
- **499-Q. The trade box.** Pick: the site's page offers the app's own trade words. The door keeps one trade, and a word off the list is kept as typed.
- **499-R. Whole, then seen (PR 3).** Pick: the whole-only rule holds for a company that applied from the site alone. One the office added itself shows under **New to us** as it does today. **Built as picked (v2.9734).**
- **499-S. An application that never gets whole.** Pick: nothing chases it in this train. The portal says what is missing, and a developer's count says how many wait. A reminder is a later card. **Built as picked (v2.9734): the count is a line on Trade partners.**
- **499-T. Told, and counted (PR 4).** Pick: a whole application is one line on the office's Needs you card with its door to Trade partners. A visitor's ask pushes whoever has it by the rule Messages already has for a reply. Prospects → Subs counts a site applicant under *On the bench* from the bench itself, with no Prospects row.

## How to verify

With made-up names, signed out, in a private window:

1. Send the site's form. A row is in Prospects → Jobs → Identify, marked *asked on the site*, counting its wait.
2. Send it twenty times from one address. The door stops answering before the twentieth.
3. Fill the vendor's four boxes. A portal link arrives. Trade partners shows nothing yet.
4. On the portal, add the license, a certificate and two references. Now Trade partners shows the company, whole, marked *applied from the site*.
5. Delete every test row made.

## What it rests on

Nothing to start. #493's kernel for the wait.

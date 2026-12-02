---
name: "Materials on site: a Ledger value beside Worth, site prices for the office alone, and a paper that shows our price"
number: 461
group: ready
status: asked 2026-11-30 · step 1 shipped as v2.9127, its migration pushed 2026-12-02 · step 2, the paper, built as v2.9209 · its live look owed
summary: >
  A site's Worth is what the material in its cages and boxes cost, at the price of one for each
  row. The office asked for a second figure beside it, the Ledger value: Worth times a number the
  company sets for the site, with the reason for it written down. It also asked that the
  client-side login read no site price, and for a paper that could show the figure to a customer.
  Step 1, the tile and the access change, is shipped. Step 2, the paper, is built.
  Its calls were decided 2026-12-02: a paper a customer sees shows our price alone.
next: The live look of step 2 on a ZZ Test site, then the owner's own look at a printed paper.
ask: owner · look · Calls 4 and 5 were read from your words of 2026-12-02 by the managing session of run 17. Say so if one should go the other way.
size: M as two steps (S · M); left: none to build
blocker: none
opinion: build step 2 as decided — a list of parts at our price. Name the figure our price on the paper, and write nothing on it that says what the material cost.
---

# Materials on site: a Ledger value beside Worth (#461)

## The ask

Asked in a session on 2026-11-30, after a site's cages and boxes were priced line by line in a spreadsheet for the office's own ledger. In the asker's words:

- *I really just need to create an internal ledger of what is stored on site.*
- *If I was to add a multiplier on it, where should I add it and how should I add it?*
- *Take primary off Worth as well, make it office only.*
- *If we ever have to generate a report for a customer I need it to show the ledger value.*
- *Save the PR to a punchlist card for someone else to build.*

The mock-up is [`on-site-ledger-value-mockup.html`](./on-site-ledger-value-mockup.html). Its site, its people and its figures are made up.

## What step 1 does (shipped, v2.9127)

- **A Ledger value tile** beside Worth on the site's screen under Jobs → Materials. The figure is Worth times the site's multiplier. Under it are `Worth ×` and the multiplier, the reason as written, and who set it and the day.
- **The multiplier is changed in place.** A dev or a controller presses it, types the number and must type **Why this number**. **Undo** takes the newest answer off and the one before it stands again.
- **The office reads it.** Dev, leader, assistant and controller read the tile. A leader and an assistant read the multiplier locked.
- **It multiplies the tile and nothing else.** `sitePriceLookup` never reads the multiplier, so the Missing table, the week's missing money and Needs you stay at the price of one.
- **Site prices for the office alone.** `on_site_prices` was read and written by `on_site_can_tie_parts()`, which names primary. No screen has drawn a price for a primary since v2.8060, but the table still answered one who asked it. The three policies, and the read of a removed price, move to a new `on_site_can_read_money()`: dev, master_technician, assistant, controller.

## Where it plugs in

All of it shipped with v2.9127.

- **Migration** `supabase/migrations/20261202120756_on_site_ledger_value.sql` with its page under `docs/migrations/`: the two helpers, the table `on_site_multipliers` (a development or one job, `multiplier numeric(6, 2)` above 0 and at most 20, `why` of 1 to 300 characters, insert and delete only), the policy swap on `on_site_prices` and `on_site_removed_answers`, and the four fence calls.
- **Kernel** `src/lib/materials/siteLedgerValue.ts` with 16 tests: `latestMultiplier`, `ledgerValue`, `multiplierCheck`, `whyCheck`, `ledgerValueNote`.
- **Read and writes** `src/lib/materials/siteLedgerValueIo.ts` and `src/hooks/useSiteMultiplier.ts`.
- **The tile** `src/components/materials/SiteLedgerValueTile.tsx` with 8 render smokes, drawn by `SiteMaterialsView.tsx` where Worth is drawn. `JobsMaterialsTab.tsx` passes `canSetLedgerValue` for a dev or a controller.
- **Docs**: the guide *see what is on every job site and what walked away* (**Read the ledger value**), the release note and its fragment, `ACCESS_CONTROL.md`, `GLOSSARY.md` and `MATERIALS_ON_SITE_ARCHITECTURE.md`.

## The plan

**Step 1, ship the branch (S). Done as v2.9127, but for its last line.**

1. Check out `on-site-ledger-value` and rebase it on `main`.
2. Run `npm run claim` and `npm run claim -- --migration <file>`. The branch was written under an earlier number and shipped as v2.9127 with the stamp 20261202120756.
3. Run the typecheck, lint and `npx vitest run src/lib/materials/siteLedgerValue.test.ts src/components/materials/SiteLedgerValueTile.render.test.tsx src/components/materials/SiteMaterialsView.render.test.tsx`.
4. Open the PR. `check:calls-ahead` will label it *push right after the merge*. Arm it only with the person who pushes at hand.
5. After the push, write the page's `Applied` line, then regenerate the types in a PR of their own and drop the cast in `siteLedgerValueIo.ts`.

**Step 2, a paper that shows our price (M, built as v2.9209).** The material location report on the Development page prints every cage and box by job, by location or by part, with no money. The paper asked for is a second version of it: each part with its count and our price for it, adding up to the Ledger value. Its calls were decided 2026-12-02, under *Calls*: the paper shows our price alone, and the price of one is left off it.

## Calls

1. **Who reads the tile.** Built: the office roles read, a dev or a controller sets. The other pick is dev and controller only for both. *Decided 2026-12-01: as built. The office reads, a dev or a controller sets.*
2. **A lone job's screen.** The table takes a job on no site, as prices do, and only the site's screen draws the tile. *Decided 2026-12-01: leave it until someone asks.*
3. **What the paper shows.** A reader outside the company can count the boxes and look up a supply house's price. The pick offered was the price of one beside our price, each with its source. **Decided 2026-12-02, the other way, in the owner's words:**
   - *"on a paper a customer sees, they should only see our price, so if there is a merkup they only see the markup"*
   - *"we want to control what the customer sees in case of an audit"*
   - *"use this to make your picks"*

   So a paper a customer sees shows our price alone. The price of one, where it came from and the multiplier are left off it. The figure is still named for what it is, our price, never a name that reads as cost or as worth.
4. **One number, or named parts.** The multiplier is one number and a reason in words. The pick offered was named parts, each with a record behind it. *Read from the owner's words by the managing session of run 17 on 2026-12-02, and told to the owner: nothing but our price reaches a customer's paper, so no named parts are printed on one. The multiplier stays one number and its reason, as step 1 ships it, and no parts are built.*
5. **Where a typed price came from.** The pricing window keeps who typed a price and the day, and offers no field for the invoice, the quote or the web listing it was read from. The column is there: `on_site_prices.source_words` holds a bill's supply house today. *Read the same way on 2026-12-02: a typed price may carry one line of source words for the office's own record, in the pricing window and on the office's screen. It is never printed on a paper a customer sees.*
6. **Where the paper opens from.** The Development page's report reads its own rows and never the price store, and a paper that must add up to the tile has to be fed by the tile's own read. The pick put to the owner was a press on the site's screen, Jobs → Materials → the site, beside **Print the material location report**, for the readers of the money alone. **Decided 2026-12-02, relayed by the managing session of run 18, in the owner's words on that sheet:** *"every other A call is correct"*. So the pick stands, and step 2 is built that way.

## How to verify

After the migration is pushed, on prod with ZZ Test rows only:

1. As a dev, open the ZZ Test development under Jobs → Materials. The tile reads *Not set*.
2. Type a price for one row in the pricing window, so Worth has a figure.
3. Press the multiplier, type 3 and a reason, and press **Keep**. The figure is Worth times 3, to the cent.
4. Press **Undo**. The tile reads *Not set* again.
5. Use View as for an assistant: the tile is read and the multiplier is not a press.
6. A primary reads only the jobs they are the Account Man for, and the sample primary is on none, so no screen proves this step: under View as a primary the Tally still says no jobs are assigned. It stands on the on-site guards bed (`supabase/tests/on_site_guards/`), where a primary who is a job's Account Man reads no price, and on the three policies read back on prod after the push.
7. Delete the ZZ Test price, and say in the report that it is gone.

## Gotchas

- **Until the push**, the tile reads that it could not find its table, with **Read it again**. Nothing else on the screen changes.
- **Worth is only as full as the prices entered.** A site whose rows were priced in a spreadsheet and not in the pricing window reads a small Worth, and so a small Ledger value.
- **A price saved for a site is read by the Missing table too.** A price set high for a ledger also values every shortfall high. Decided 2026-12-01: no price from a spreadsheet is typed into the pricing window until a typed price can carry its source (call 5), so a site reads *Not set* until then.
- **A line with a count of one cannot carry a lot's price.** A pallet recorded as one row is priced as one piece until someone counts it.

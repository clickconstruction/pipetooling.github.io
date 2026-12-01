---
name: "Materials on site: a Ledger value beside Worth, site prices for the office alone, and a paper that shows our price"
number: 461
group: ready
status: asked 2026-11-30 · step 1 built the same day on the branch `on-site-ledger-value` (commit d033fcecc8, pushed, no PR opened) with the typecheck, lint and its 25 tests clean, and seen on the dev server with its table still missing · nothing of this card is shipped · step 2 is not started and waits on its calls
summary: >
  A site's Worth is what the material in its cages and boxes cost, at the price of one for each
  row. The office asked for a second figure beside it, the Ledger value: Worth times a number the
  company sets for the site, with the reason for it written down. It also asked that the
  client-side login read no site price, and for a paper that could show the figure to a customer.
  Step 1, the tile and the access change, is built on a branch and handed on here. Step 2, the
  paper, is drawn only in words and waits on three calls.
next: Step 1. Open the PR from `on-site-ledger-value` with the person who pushes migrations at hand, since the screen reads a table only the migration makes. Claim the version and the migration stamp again first, under *The plan*. Step 2 waits on calls 3, 4 and 5.
ask: owner · decide · On a paper for a customer, does the price of one show beside our price, each with where it came from? It is call 3, and step 2 waits on it.
size: M as two steps (S · M); left: step 1's PR and push (S), then the paper (M)
blocker: Step 1 needs a person at hand to push the migration right after the merge. Step 2 needs calls 3, 4 and 5.
opinion: build step 1 — it is written, tested and small, and it closes a read the client-side login should not have. Decide the calls before step 2, because a paper that leaves the building has to stand on documents.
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

## What step 1 does (built, on the branch)

- **A Ledger value tile** beside Worth on the site's screen under Jobs → Materials. The figure is Worth times the site's multiplier. Under it are `Worth ×` and the multiplier, the reason as written, and who set it and the day.
- **The multiplier is changed in place.** A dev or a controller presses it, types the number and must type **Why this number**. **Undo** takes the newest answer off and the one before it stands again.
- **The office reads it.** Dev, leader, assistant and controller read the tile. A leader and an assistant read the multiplier locked.
- **It multiplies the tile and nothing else.** `sitePriceLookup` never reads the multiplier, so the Missing table, the week's missing money and Needs you stay at the price of one.
- **Site prices for the office alone.** `on_site_prices` was read and written by `on_site_can_tie_parts()`, which names primary. No screen has drawn a price for a primary since v2.8060, but the table still answered one who asked it. The three policies, and the read of a removed price, move to a new `on_site_can_read_money()`: dev, master_technician, assistant, controller.

## Where it plugs in

All of it is on the branch. Nothing here exists on `main`.

- **Migration** `supabase/migrations/20261130233000_on_site_ledger_value.sql` with its page under `docs/migrations/`: the two helpers, the table `on_site_multipliers` (a development or one job, `multiplier numeric(6, 2)` above 0 and at most 20, `why` of 1 to 300 characters, insert and delete only), the policy swap on `on_site_prices` and `on_site_removed_answers`, and the four fence calls.
- **Kernel** `src/lib/materials/siteLedgerValue.ts` with 16 tests: `latestMultiplier`, `ledgerValue`, `multiplierCheck`, `whyCheck`, `ledgerValueNote`.
- **Read and writes** `src/lib/materials/siteLedgerValueIo.ts` and `src/hooks/useSiteMultiplier.ts`.
- **The tile** `src/components/materials/SiteLedgerValueTile.tsx` with 8 render smokes, drawn by `SiteMaterialsView.tsx` where Worth is drawn. `JobsMaterialsTab.tsx` passes `canSetLedgerValue` for a dev or a controller.
- **Docs**: the guide *see what is on every job site and what walked away* (**Read the ledger value**), the release note and its fragment, `ACCESS_CONTROL.md`, `GLOSSARY.md` and `MATERIALS_ON_SITE_ARCHITECTURE.md`.

## The plan

**Step 1, ship the branch (S).**

1. Check out `on-site-ledger-value` and rebase it on `main`.
2. Run `npm run claim` and `npm run claim -- --migration <file>`. The branch was written as v2.9095 with the stamp 20261130233000. If either is taken, rename the two fragments, the migration and its page, and the mentions of the number in them.
3. Run the typecheck, lint and `npx vitest run src/lib/materials/siteLedgerValue.test.ts src/components/materials/SiteLedgerValueTile.render.test.tsx src/components/materials/SiteMaterialsView.render.test.tsx`.
4. Open the PR. `check:calls-ahead` will label it *push right after the merge*. Arm it only with the person who pushes at hand.
5. After the push, write the page's `Applied` line, then regenerate the types in a PR of their own and drop the cast in `siteLedgerValueIo.ts`.

**Step 2, a paper that shows our price (M, not started).** The material location report on the Development page prints every cage and box by job, by location or by part, with no money. The paper asked for is a second version of it: each part with its count and our price for it, adding up to the Ledger value. It waits on calls 3, 4 and 5.

## Calls

1. **Who reads the tile.** Built: the office roles read, a dev or a controller sets. The other pick is dev and controller only for both. *Built pick: the office reads.*
2. **A lone job's screen.** The table takes a job on no site, as prices do, and only the site's screen draws the tile. *Pick: leave it until someone asks.*
3. **What the paper shows.** A reader outside the company can count the boxes and look up a supply house's price. *Pick: every line shows its count with the day and who counted, the price of one with where it came from, and our price beside it. The figure is named for what it is, our price, never a name that reads as cost or as worth.*
4. **One number, or named parts.** The multiplier is one number and a reason in words. A paper stands better on parts that each have a record behind them: the product, sales tax, freight, handling, the allowances the bid wrote down, margin. *Pick: named parts before any paper is made, each with a place to cite its record.*
5. **Where a typed price came from.** The pricing window keeps who typed a price and the day, and has no room for the invoice, the quote or the web listing it was read from. *Pick: one line of source words on a typed price, shown on the paper.*

## How to verify

After the migration is pushed, on prod with ZZ Test rows only:

1. As a dev, open the ZZ Test development under Jobs → Materials. The tile reads *Not set*.
2. Type a price for one row in the pricing window, so Worth has a figure.
3. Press the multiplier, type 3 and a reason, and press **Keep**. The figure is Worth times 3, to the cent.
4. Press **Undo**. The tile reads *Not set* again.
5. Use View as for an assistant: the tile is read and the multiplier is not a press.
6. Use View as for a primary and read `on_site_prices` through the dev seat: no row comes back.
7. Delete the ZZ Test price, and say in the report that it is gone.

## Gotchas

- **Until the push**, the tile reads that it could not find its table, with **Read it again**. Nothing else on the screen changes.
- **Worth is only as full as the prices entered.** A site whose rows were priced in a spreadsheet and not in the pricing window reads a small Worth, and so a small Ledger value.
- **A price saved for a site is read by the Missing table too.** A price set high for a ledger also values every shortfall high.
- **A line with a count of one cannot carry a lot's price.** A pallet recorded as one row is priced as one piece until someone counts it.

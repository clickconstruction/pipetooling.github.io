---
name: "Takeoffs: a bundle price that is not in use"
number: 474
group: ready
status: asked 2026-12-02 by an estimator · the person answered every call that day · the first piece is live as v2.9161, step 1 as v2.9183 · step 2, the list, built as v2.9191 · left: the three looks on the live site
summary: >
  An estimator asked for Use for takeoff to be the default in the Add Assembly window. The first
  piece does that for a lone bundle price in the window opened by Save as Assembly. Asked what else
  it should reach, the person picked two more things. Edit Assembly should carry the same radio,
  so the window says which price a line uses and can change it. And the bid should list the
  fixtures whose assembly has a bundle price that is not in use, each with a press. Neither moves
  a price by itself. Both are client only.
next: The looks. F9161, F9183 and the look of v2.9191 are on the routing desk's sheet. The card is retired when they pass.
size: M as a train of two (S · M); left: none to build
blocker: Nothing. The looks wait for a walker with the live-write slot.
opinion: build — the writes exist already, and the list finds money a bid is leaving on the table or adding to it without saying
---

# Takeoffs: a bundle price that is not in use (#474)

## Left to do

Read on `main` on 2026-12-02.

- **Nothing is left to build.** The first piece is v2.9161, step 1 is v2.9183 and step 2 is v2.9191.
- **Three looks on the live site**, each with the live-write slot on a ZZ Test bid: F9161 (`docs/recent-features/v2.9161.md`), F9183 (`v2.9183.md`) and the list (`v2.9191.md`, *The look owed*). One walk can make all three in that order, since each leaves what the next needs.
- **Where step 2 differs from the mock-up** is in `docs/recent-features/v2.9191.md`. A held fixture has a press for each price on its own row, because a fixture on part lines has no breakdown to pick in.
- **Not built, by this card's own word:** remembering the pick. The match is by parts.

## The ask, in the estimator's words

2026-12-02, with a picture of the Add Assembly window on a bid's Takeoffs tab:

> I WANT IT TO DEFAULT TO “USE FOR TAKEOFF” - CLICKTOOLING - BIDS- TAKEOFFS - ADD ASSEMBLY

## What was decided, and what this card holds

The person answered four calls on 2026-12-02 in the thread that wrote this card.

| The call | The answer | Where it is |
|---|---|---|
| Which price starts picked | **Only a lone one.** With two or more none is picked. | built apart, the first piece |
| The way to say no | **A last choice, Keep the part lines**, and a save button that names the act. | built apart, the first piece |
| Which window | **Also give Edit Assembly the radio.** | this card, step 1 |
| Assemblies already saved | **List them for her.** Nothing changes by itself. | this card, step 2 |

The first piece is its own pull request with its own release note. This card is the rest.

## How the windows work today

Read in the code on 2026-12-02.

- **The pick is never stored.** In the window opened by **Save as Assembly**, a picked price is an act at the save: the fixture's part lines are deleted and one bundle line at that price goes in their place (`insertRoughBundleLine`). An assembly saved with no pick leaves the fixture's part lines as they were, and nothing remembers that the fixture and the assembly belong together.
- **Edit Assembly opens from one place**, the breakdown of a bundle line (`TakeoffBundleBreakdownModal` calls `openEditTemplateModal`). It edits the book's assembly for every bid, and each change saves as it is made. It knows the assembly and not the line.
- **The breakdown already changes a line's price.** A press on one of its bundle prices puts that price on the line (`applyBundleQuoteToLine`, one write to the line's unit price).
- **Add as bundle** puts an assembly on a fixture as one line at its lowest house's price.
- **A bundle line** is a line with no part and an assembly (`partId == null && sourceTemplateId != null`).
- **Part lines that match an assembly** can be found. `findSameItemsAssembly` in `src/lib/materials/priceSheet/sheetFixtures.ts` answers an assembly on file with exactly a fixture's parts and quantities, never one that nests another. The price sheet's panel uses it.

## The mock-up

[`mockup.html`](mockup.html). Edit Assembly with the radio, and the list on the Takeoffs tab.

**The mock-up is the look to build.** Where the app's own rules and the drawing differ, the app's rules win and the step's pull request says the difference.

Made up in the drawing, and not to be copied: the bid, every fixture, every supply house and every price.

## The pick

**Step 1. Edit Assembly says which price the line uses.** The breakdown hands the window the line it was opened from. Each bundle price then has the radio **Use for takeoff**. The picked one is the price the line is at now. A press on another puts that price on the line, the same write the breakdown makes. A line at a figure no house quoted shows none picked. A line under the radios says which fixture's line it is and what it is at. **A price added there goes onto the line by itself when it is the only price** (the person, 2026-12-02), and the line of words says that it did.

**Step 2. The list.** On the bid's Takeoffs tab, one quiet row when any fixture qualifies: *3 fixtures have a bundle price that is not in use*. It opens the list. Each row names the fixture, what its part lines add up to, the assembly they match and the house's price, with one press: **Use $2,544.60**. A fixture qualifies when its part lines match an assembly on file exactly and that assembly has a bundle price. The batch press takes the ones with a single price and holds the rest with the reason (`batchWords`, `batchOutcomeWords`).

## Is this the best we can do?

- **Step 1 repeats something the breakdown does.** It is worth it only because the person asked for the radio there, and because it is where she is when she adds a price. If it reads as two doors to one act, the breakdown's own press could go instead.
- **Step 2 matches by parts, not by memory.** A fixture whose lines were changed after the assembly was saved no longer matches and drops off the list. That is right: the bundle price was for the old parts.
- **Step 2 can raise a bid as well as lower it.** A house's whole price is often above the parts' sum when a part has no price yet. The row shows both figures so the press is a choice and not a tidy-up.
- **Not built: remembering the pick.** A column that ties a fixture to its assembly would make the list exact. It is a migration for a list that the match already serves.

## The calls, answered (the person, 2026-12-02)

1. **In Edit Assembly, a price added while a line is open.** Does it go onto that line by itself when it is the only price, or only on a press? **Answered: by itself when it is the only price**, the same rule as the first piece. The pick put to them was *only on a press*, because Edit Assembly saves each change as it is made and has no save to stand behind. So step 1 says in words what it did: the line under the radios reads that the fixture's line is now at the new price, and a second price added later moves nothing.
2. **The list's batch press.** Does it take every fixture with a single price, or only the ones where the bundle price is lower than the parts? **Answered: every fixture with one bundle price**, with both figures on each row. A fixture with two prices is held for her to pick.

## Where it plugs in

| What | Where | New or there |
|---|---|---|
| The line Edit Assembly was opened from | `TakeoffBundleBreakdownModal.tsx` to `openEditTemplateModal` in `BidsTakeoffTab.tsx` | changed |
| The radio in Edit Assembly | `TakeoffAssemblyAuthoringModals.tsx`, the Edit Assembly bundle prices | changed |
| The write of a line's price | `applyBundleQuoteToLine` | there |
| The rule for the first piece | `src/lib/bids/bundleUseChoice.ts` | there |
| Which fixtures qualify | a kernel beside it, over `findSameItemsAssembly` and the assemblies' bundle prices | **new** |
| The replace of part lines by a bundle line | the window's own save, lifted into `useTakeoffRoughLines` so both call one function | changed |
| The list | a small panel on the Takeoffs tab, in both views | **new** |

## The plan

| Step | What | Size |
|---|---|---|
| 1 | Edit Assembly's radio and its line, a render test, the guide's *Editing an assembly later* section. **Done, v2.9183.** | S |
| 2 | The kernel for which fixtures qualify, with tests. The replace lifted into the hook. The row, the list, its presses and the batch press. A render test. The guide. **Done, v2.9191.** | M |

Each step is one pull request with its release note and its fragment.

## How to verify

On a ZZ Test bid, with the live-write slot:

1. A fixture with a bundle line: open its breakdown, then Edit Assembly. The radio on the line's price is picked. Pick another. The line's price changes.
2. A fixture with part lines saved as a ZZ Test assembly with one bundle price and *Keep the part lines*: the row appears on the tab. **Use** replaces the part lines with one bundle line.
3. Change one of another fixture's part lines after saving its assembly: that fixture is not on the list.
4. Delete the ZZ Test assemblies and the bid.

## What this card leaves alone

- **Bids nobody opens.** Nothing is re-priced by itself, on this bid or any other.
- **Add Assembly opened with no fixture.** There is no fixture to use a price on.
- **Which house's price Add as bundle takes.** It stays the lowest.

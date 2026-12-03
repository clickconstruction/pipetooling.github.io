---
name: "Lien desk Board: shorter than a laptop's screen"
number: 483
group: close
status: found 2026-12-02 on the live desk at 1,440 by 900 (finding 822) · measured the same day on made-up rows · the owner's *Yes, third column* the same day · built: the third column and the shorter arrows (v2.9244) · the live read failed on 2026-12-03 (finding 863): the Board is 727 px and the list still starts under the screen · step 2, the fold, was drawn on 2026-12-03 · the owner answered its two calls the same day: the Board starts open, and the press stands as drawn · step 2 is built (v2.9275)
summary: >
  On a 1,440 by 900 laptop the Lien desk's To do view shows the Board and no row of the list. The
  Board stood 930 px in a 675 px frame, so the list starts under the bottom of the screen. This is
  not new with punch list #462: a laptop has scrolled the Board and the list as one page since
  v2.7367. What changed is the Board's height, about 600 px then and over 900 px now, since the
  affidavit column gained the bins after the filing. The pick is a shorter Board: those bins get a
  third column, **Liens on record**, and the arrows between bins get shorter. On made-up rows that
  takes the Board from 798 px to 592 px. That step is live, and the live Board still stands 727
  px, so the list is still under the screen. The second step is built on the owner's two picks:
  a press that folds the Board to its four tiles.
next: The walking desk reads the live desk at 1280 by 800 and 1,440 by 900 with the Board folded.
ask: owner · look · Fold the Board on the live Lien desk on a laptop and say whether the list now starts in sight.
size: S as a train of two (S · S); both built; left: none to build
blocker: None to build. The live read with the Board folded is left.
ver: v2.9275
opinion: close out — both steps are built, and the card closes once the live read is taken
---

# Lien desk Board: shorter than a laptop's screen (#483)

## What was found

Finding 822 of run 17, from a look at the live desk on 2026-12-02: at 1,440 by 900 the To do view's frame is 675 px tall and the Board in it stood 930 px. A person who opens To do sees the Board alone. The first row of the list is under the bottom of the screen.

The owner's words on the finding, 2026-12-02: *your pick, but don't forget to mend*. The pick was to measure first.

## It is not punch list #462's doing

Punch list #462 made To do one page on every screen (v2.9152). A 1,440 by 900 laptop was one page long before that, since v2.7367. Before v2.7367 the list on that laptop had 91 px under a Board held in place.

Punch list #462's card says it in its last section: *The Board's own height. At 925 px it is taller than most screens, and it is what makes the question matter. Making it shorter is another card.* This is that card.

## The measure

Measured 2026-12-02 in a scratch page that draws the real Board (`LienBoard.tsx` over `buildLienBoard`) on made-up rows, 1,392 px wide in a 675 px frame. No prod row was read.

| Part | Height, px |
|---|---|
| The four tiles | 78 |
| The notice column, seven bins | 542 |
| The affidavit column, nine bins | 687 |
| The Board | 798 |

- An open bin with one line of chips is 64 px. A bin with a line under its chips is 86 px. A closed bin is 29 px.
- The arrow between two bins takes 22 px. The affidavit column has eight of them.
- The affidavit column is the tall one. It holds six bins up to *Filed · copies to mail* and three after it: **Lien in place**, **Paid awaiting release** and **Lien released**. A lien past its suit day adds a tenth bin.
- The notice column ends 145 px above it, so the Board's lower left is empty.

The live Board stood 930 px, 132 px more than the made-up one. A read of the live Board's parts is asked of the walking desk and goes here when it comes.

## The live read after step 1

Read on the live desk on 2026-12-03, by the walking desk (finding 863). The Board draws its three columns. It still stands 727 px.

| Screen | The To do view's frame, px | The list |
|---|---|---|
| 1280 by 800 | 575 | starts 152 px under the screen |
| 1,440 by 900 | 675 | starts 52 px under the screen |

So step 1 was not enough, and step 2 is asked for.

## Step 2, the fold, as drawn

The top of [`mockup.html`](mockup.html) draws it, on 2026-12-03 (UTC), at half size on made-up rows.

- **The Board open.** As today, with one new press, **Fold ▴**, at the right end of the line that names the columns. No line is added between the tiles and the bins, which the owner asked to keep clear on 2026-11-17.
- **The Board folded.** The four tiles stay. One line under them reads like *The flow is folded · 31 papers in 12 bins*, with **Show the flow ▾**. The list starts 118 px down.
- The fold is kept for the person's login on that device. The phone's Board is not changed.

Two calls are on the drawing, each with the builder's pick.
**Answered 2026-12-03.** The owner took both picks: the Board starts open, and the press stands as drawn.

| | The question | The pick |
|---|---|---|
| 1 | How does the Board start? (a) Open, as today, until a person folds it. (b) Folded by itself the first time, on a screen too short for the Board and one row. | (a) |
| 2 | Does the press stand at the right end of the line that names the columns, as drawn? | Yes |

## The pick

[`mockup.html`](mockup.html) draws both at half size, with the bottom of the screen as a red line.

1. **A third column, Liens on record.** The three bins after the filing, and the lapsed end, leave the affidavit column for a column of their own. The arrow from *Filed · copies to mail* crosses into it, as the arrow from *Sent* crosses into the affidavit column today.
2. **Shorter arrows.** 12 px between two bins, not 22 px.

| The Board | Height, px | The list at 1,440 by 900 |
|---|---|---|
| Now | 798 | starts 123 px under the screen |
| Shorter arrows alone | 718 | starts 43 px under the screen |
| A third column alone | 652 | 23 px on screen |
| Both | 592 | 83 px on screen, one row |

No bin changes its name, its chips, its press or its line. A pressed bin still narrows the list and brings it up. Under the width where three columns crowd, the Board keeps two columns as today. Under 760 px it stacks as today.

## The call

| | The question | The pick |
|---|---|---|
| 1 | May the bins after the filing stand in a third column, **Liens on record**, with shorter arrows between bins? | Yes |

**Answered 2026-12-02.** The owner pressed *Yes, third column*.

## What the pick does not promise

On made-up rows the list gets one row at 1,440 by 900. The live Board is taller, so the live list may still start at the bottom edge. Step 2 is for that: a press on the Board's head that folds it to its four tiles, kept for the login. It is not drawn yet and is built only if the live read after step 1 asks for it, on a call of its own.

## Where the code is

| File | What it holds |
|---|---|
| [`src/components/jobs/LienBoard.tsx`](../../src/components/jobs/LienBoard.tsx) | the grid of columns (`data-lien-board-grid`), each column's flow with its 22 px gap, the arrows' drawing (`lienBoardArrowPaths`), the stacked layout under 760 px |
| [`src/lib/jobs/lienBoard.ts`](../../src/lib/jobs/lienBoard.ts) | the columns and their stages; the bins after the filing are stages of the affidavit column |
| [`src/lib/jobs/lienDoNowFrame.ts`](../../src/lib/jobs/lienDoNowFrame.ts) | the To do view's frame; not changed by this card |

## Steps

1. **A third column and shorter arrows (S). Built, v2.9244.** The Board draws three columns from a grid 1,100 px wide, where a column is 329 px, and two under it. On made-up rows in a 675 px frame it stands 607 px at 1,232 wide, and 661 px with twice the rows at 1,140. Left: the read of the live Board's height. As planned: the Board's kernel gives the bins after the filing a column; the component draws three columns at a width that holds them and two under it; the arrows' paths follow. Kernel tests, the render test, the map's lines, the guide [read the Board on the Lien desk](../../src/content/help/read-the-board-on-the-lien-desk.md). A read of the live Board's height after it.
2. **Fold to the tiles (S). Built, v2.9275.** Asked for by the live read (finding 863), drawn 2026-12-03, and built on the owner's two picks of the same day. A pure kernel (`lienBoardFold.ts`) holds the folded line's words and its count and keeps the fold for the login on the device. **Fold ▴** ends the column heads' line, and the folded Board's one line has **Show the flow ▾**. Kernel tests, a render test, the map's lines and the guide. Left: a read of the live desk with the Board folded.

## Not in this card

- The To do view's frame and what scrolls. That is punch list #462.
- The list's rows. That is punch list #460.

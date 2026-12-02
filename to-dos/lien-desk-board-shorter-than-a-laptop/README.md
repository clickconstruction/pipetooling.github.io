---
name: "Lien desk Board: shorter than a laptop's screen"
number: 483
group: close
status: found 2026-12-02 on the live desk at 1,440 by 900 (finding 822) · measured the same day on made-up rows · the owner's *Yes, third column* the same day · built: the third column and the shorter arrows (v2.9244) · left: a read of the live Board's height
summary: >
  On a 1,440 by 900 laptop the Lien desk's To do view shows the Board and no row of the list. The
  Board stood 930 px in a 675 px frame, so the list starts under the bottom of the screen. This is
  not new with punch list #462: a laptop has scrolled the Board and the list as one page since
  v2.7367. What changed is the Board's height, about 600 px then and over 900 px now, since the
  affidavit column gained the bins after the filing. The pick is a shorter Board: those bins get a
  third column, **Liens on record**, and the arrows between bins get shorter. On made-up rows that
  takes the Board from 798 px to 592 px. A second step, a press that folds the Board to its tiles,
  is drawn only if the live desk still hides the list after the first.
next: A read of the live desk at 1280 by 800 and at 1,440 by 900, the Board whole with the list's first row in sight. Step 2 only if the list is still under the screen.
ask: owner · look · Look at the Board's three columns on the live Lien desk, and say whether the list under it is in sight on your screen.
size: S as a train of two (S · S); step 1 built, step 2 only if step 1 is not enough
blocker: Nothing. The one call is answered.
ver: v2.9244
opinion: build — the Board's own height is what hides the list, and a third column takes a quarter off it and changes no bin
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
2. **Fold to the tiles (S), only if step 1 leaves the live list under the screen.** A mock-up and a call first.

## Not in this card

- The To do view's frame and what scrolls. That is punch list #462.
- The list's rows. That is punch list #460.

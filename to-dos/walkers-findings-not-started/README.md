---
name: "Agreements and signing codes: nine small things the walkers found and nobody started"
number: 482
group: ready
status: found in run 17's looks, 2026-12-01 and 2026-12-02 (UTC) · the three calls answered by the owner 2026-12-02 (UTC) · 785, 786 and 788 built and merged · 790, 792 and 793 built, open and not merged · 789 closed as built by the owner · 782 and 783 read as built, the owner's word not yet given · 758's first half left
summary: >
  Run 17's walkers found nine small faults on Documents, Agreements, in the signing code's
  window and on the signed record. A thread was opened for them and wound down before it began.
  They are short presses, a date drawn with slashes and seconds, a press whose words do not
  change, and a cursor that lands nowhere after a window closes. This card keeps one line for
  each: what a person sees, where, and the smallest step that mends it. They fall into four
  small PRs. The card's three calls are answered by the owner.
next: The merges of PR #10662, PR #10687 and PR #10690, and the owner's word on closing 782 and 783 as built. Then 758's first half, a phone floor on the shared in-place field.
ask: owner · decide · Findings 782 and 783 read as built in the code. Are both closed as built?
size: S as a train of four (S · S · XS · XS); left: 758's first half (S), three merges and the looks
blocker: Closing 782 and 783 waits on the owner's word. 758's first half wants a change to the shared in-place field. No call is open.
opinion: build — one small mend is left, 758's first half, and the rest is built or waits on a merge
mockup: not required — heights, words and where the cursor lands, on screens that are already drawn.
---

# Agreements and signing codes: nine small things nobody started (#482)

## The ask

The owner, 2026-12-02 (UTC), in the managing session of run 17:

> We have 5% fable left, are there any more cards we can add now that we were defering?

The pick of this card is the managing session's.

## The nine, one line each

*Sure* says how far each was taken. *Seen* is a walker's look on the screen. *Read* means the
line named was also read in the code on `main` at `edab975514`. Where a thread marked one as
*may be as built*, the step reads the code first.

| # | What a person sees | Where | Sure | The smallest mend | Step |
| --- | --- | --- | --- | --- | --- |
| 758 | On a phone 375 wide, the **Paper** pick in the signing code's window is 27 px tall. | `SigningCodeWindow.tsx`, the facts part | seen | A phone floor on the pick's height. | 1 |
| 785 | In the code's window, the witness press keeps the words *I saw them sign*. The typed name is only in its screen-reader name. | `SigningCodeWindow.tsx`, near line 474 | seen | The press's words carry the name. | 1 |
| 786 | After the witness press, the cursor falls behind the window. | the same press | seen | The cursor goes to the window's next press. | 1 |
| 788 | On the signed record, *Signed:* is a date with slashes and seconds. | `PersonContractSignedRecordModal.tsx`, line 427 | seen, read | The day in words and the time to the minute. *Recorded:* on line 431 is the same. | 2 |
| 789 | On the signed record at a desk, four presses are 21 to 29 px tall. | `PersonContractSignedRecordModal.tsx` | seen | The house height for a press. | 2 |
| 790 | On the signed record, after the email part closes the cursor is on no press. | `PersonContractSignedRecordModal.tsx` | seen | The cursor returns to the press that opened the part. | 2 |
| 782 | At a desk, **Make a code to print** is 28 px tall beside **Contract library** at 42. | `PrintCodesSection.tsx`, at the tab's foot | seen | One `minHeight` on that press. The two are in different rows, so it may be as built. | 3 |
| 783 | From a job, the sample assistant is asked **Which paper?** first. | not read | seen | Read first. The desk marked it *may be as built*. | 4 |
| 792 | The Agreements row and the signed record name the signature's name alone. | not read | seen | Read first. The desk marked it low, *may be as built*. | 4 |

## The steps, one PR each

1. **The code's window on a phone. (S) 758, 785, 786.** One file. A render test holds the
   press's words and where the cursor lands.
2. **The signed record. (S) 788, 789, 790.** One file. The dates use the app's own day words.
3. **Make a code to print. (XS) 782.** One height, or a line here that says it is as built.
4. **The two that may be as built. (XS) 783, 792.** Read each in the code. Mend it, or close it
   on this card with the reason.

## The calls left open

The three numbered calls were answered on 2026-12-02 (UTC). They are under *The owner's answers*, below.

One question is left, and it is with the owner. Findings 782 and 783 read as built in the code. Are both closed as built? Until the answer, both stay as this card has them.

## How to verify

- Each step is seen on a made-up-data page at 375 wide and at a desk, light and dark.
- A walker then makes the look on the live site as the dev, on a ZZ Test paper, and writes
  nothing.

## Where it stands

Written on 2026-12-02 (UTC) from the threads' notes of run 17, and brought up to date the same day from run 18's. Each finding built was read in the code on `main` first.

| # | Where it stands |
| --- | --- |
| 785 | **Built and merged.** v2.9187, PR #10661. A signed line's own witness press reads with the person's name, **I saw Lena Park sign**. |
| 786 | **Built and merged.** v2.9187, PR #10661. After a witness press the cursor goes to the note that says what was kept, and to no press. The owner kept that pick, below. |
| 788 | **Built and merged.** v2.9186, PR #10660. *Signed:* reads `Nov 30, 2026 at 2:16 PM`. *Recorded:* reads `Nov 30, 2026`, and it now shows the right day: the paper keeps a calendar day there, and it was read as a moment, so it showed the evening before. |
| 790 | **Built.** v2.9188, PR #10662, open and in the merge queue, not merged. **Close** under **Email the signed copy…** puts the cursor back on that press. |
| 789 | **Closed as built**, by the owner's answer below. The height floor is for phones, and a desk takes none. |
| 758 | **Its first half is not built.** The **Paper** pick is the shared in-place field, which has no height to set from the code's window. A phone floor there is a change to the field every screen reads, so it is not the one-file mend of step 1. **Its second half is answered** by call 1: the two presses stay under the list of signers, and nothing is built for it. |
| 782 | **Not built. It reads as built.** Read in `PrintCodesSection.tsx`: the press is 44 px tall by itself. Where it is 28, the Agreements tab hands it that row's own style through `buttonStyle`, and **Contract library** stands in another row. Whether it is closed as built is with the owner. |
| 783 | **Not built. It reads as built.** Read in `codePaperStart`: the window opens on the paper the site already asks, else the one this person last showed, else the only paper ticked **Secrecy agreement**. With none of those it asks **Which paper?** once. A sample assistant has shown no code before, so on a job whose site asks no paper, with two secrecy papers in the library, the ask is the rule working. Whether it is closed as built is with the owner. |
| 792 | **Built.** v2.9204, PR #10687, open and not merged. Under **Signed as:**, the signed record draws **Typed on the signing code's page:** with that name. It is drawn only when the paper came off a signing code and the two names differ. The Agreements row is unchanged. The owner's answer to call 3 is below. |
| 793 | **Built.** v2.9205, PR #10690, open and not merged. In the Contract library, a form's **Cancel** asks first when words were edited. It asks through the same window Escape and **Close** open. That window lists each change as the box's name, the old value, an arrow and the new value. The owner's answer to call 2 is below. |

Three more findings came from a later look on the same screens.

| # | What a person sees | Where it stands |
| --- | --- | --- |
| 828 | On an ended code's page, **Call the office** is a short press. | **Built.** v2.9192, PR #10670, open and not merged. It is a full 44 px press. |
| 829 | The code's page in **Español** does not tell the browser its language. | **Built and merged.** v2.9193, PR #10671. Its second half is not built: the dead link's page still has no **Español** press. |
| 830 | A code's address answers 404 from the host while the app draws the page. | **Closed as built.** |

PRs #10660, #10661 and #10671 are merged. PRs #10662, #10670, #10687 and #10690 are open and not merged. None owes anything on prod. None has been walked on the live site.

## The owner's answers, 2026-12-02 (UTC)

The managing session of run 17 showed the owner two findings with a pick on each.

- **786.** Keep the cursor on the note that says what was kept after a witness press, as PR #10661 builds it, or put it on a press. The pick was to keep it. The card's own line had said *the window's next press*. The next press marks another person, and **End the code** ends the code at one press, so a stray Enter there would do either.
- **789.** Leave the four presses on the signed record as built, since the height floor is for phones, or set a desk height. The pick was to leave them.

The owner's words:

> 786 and 789 keep your picks

So 786 stays as built in PR #10661, and 789 is closed as built.

### The three calls, through the managing session of run 18

The managing session of run 18 put the card's three calls to the owner, each with its pick. The owner's words are quoted as that session relayed them.

Calls 1 and 3. The owner's words covered both, and calls on another card:

> every other A call is correct

So both picks stand.

Call 2. The owner did not take the pick. The owner's words:

> It asks, as Escape and the × do, on that same modal I would like to show the changes that are being lost in the from of "[old text] -> [new text]" in that warning modal

So a form's **Cancel** asks, and the window lists each change being lost as old then new.

| # | Question | The answer | The way not taken |
| --- | --- | --- | --- |
| 1 | Finding 758's second half. On a phone, **Sign on this phone** and **End the code** are one scroll down, under the list of signers. Do they stay there? | **They stay.** The code standing whole on the first screen was the point of that order. Nothing is built for it. | The two presses move over the list of signers, or are pinned to the window's foot. |
| 2 | Finding 793. A form's own **Cancel** dropped edited words and asked nothing. That was as built, and a test of v2.9139 held it. Should **Cancel** ask? | **Yes, and the window shows what is lost.** **Cancel** asks when words were edited, as Escape and the × do. The window lists each change as the old words, an arrow and the new words. PR #10690 builds it. | The card's pick: **Cancel** asks nothing, since it is the press a person makes to drop their words. |
| 3 | Finding 792. When the name typed as the signature differs from the name typed on the code's page, should the signed record and the Agreements row show both? | **Yes, on the signed record only.** It is where a signature is checked long after, and the code's window already shows both. The row stays short. PR #10687 builds it. | Leave both as built, or show both names on the row too. |

Not answered yet: whether findings 782 and 783 are closed as built. The question is with the owner.

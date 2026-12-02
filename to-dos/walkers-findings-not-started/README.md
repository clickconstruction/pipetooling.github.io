---
name: "Agreements and signing codes: nine small things the walkers found and nobody started"
number: 482
group: ready
status: found in run 17's looks, 2026-12-01 and 2026-12-02 (UTC) · one line of each kept from the threads' notes · one checked in the code, the rest not read · none started
summary: >
  Run 17's walkers found nine small faults on Documents, Agreements, in the signing code's
  window and on the signed record. A thread was opened for them and wound down before it began.
  They are short presses, a date drawn with slashes and seconds, a press whose words do not
  change, and a cursor that lands nowhere after a window closes. This card keeps one line for
  each: what a person sees, where, and the smallest step that mends it. They fall into four
  small PRs. Two more are questions for the owner and are in the card's table.
next: Step 1. The signing code's window on a phone, findings 758, 785 and 786.
ask: owner · decide · Two picks are on the card's table. On a phone, do the code window's two presses stay under the list of signers?
size: S as a train of four (S · S · XS · XS); left: all four
blocker: None for the four steps. The two questions wait on the owner.
opinion: build — each is under an hour, and they are the last loose ends of the signing code's first week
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

| # | Question | Your pick | The other way |
| --- | --- | --- | --- |
| 1 | Finding 758's second half. On a phone, **Sign on this phone** and **End the code** are one scroll down, under the list of signers. Do they stay there? | **They stay.** The code standing whole on the first screen was the point of that order. | The two presses move over the list of signers, or are pinned to the window's foot. |
| 2 | Finding 793. A form's own **Cancel** drops edited words and asks nothing. That is as built, and a test of v2.9139 holds it. Should **Cancel** ask? | **No.** **Cancel** is the press a person makes to drop their words. An ask there is one more press on every cancel. | **Cancel** asks when words were edited, as Escape and the × do. |

## How to verify

- Each step is seen on a made-up-data page at 375 wide and at a desk, light and dark.
- A walker then makes the look on the live site as the dev, on a ZZ Test paper, and writes
  nothing.

## Where it stands

Written on 2026-12-02 (UTC) from the threads' notes of run 17. Nothing on this card is started.

---
name: "Agreements and signing codes: nine small things the walkers found and nobody started"
number: 482
group: ready
status: found in run 17's looks, 2026-12-01 and 2026-12-02 (UTC) · four built the same night (785, 786, 788, 790) · 789 closed as built by the owner · 782 and 783 read as built · 758 and 792 left
summary: >
  Run 17's walkers found nine small faults on Documents, Agreements, in the signing code's
  window and on the signed record. A thread was opened for them and wound down before it began.
  They are short presses, a date drawn with slashes and seconds, a press whose words do not
  change, and a cursor that lands nowhere after a window closes. This card keeps one line for
  each: what a person sees, where, and the smallest step that mends it. They fall into four
  small PRs. Two more are questions for the owner and are in the card's table.
next: The owner's word on 792 (call 3), and on closing 782 and 783 as built. Then 758's first half, a phone floor on the shared in-place field.
ask: owner · decide · Two picks are on the card's table. On a phone, do the code window's two presses stay under the list of signers?
size: S as a train of four (S · S · XS · XS); left: 758 of step 1, and 792 if call 3 says to build it
blocker: 792 waits on call 3. 758's first half wants a change to the shared in-place field. Calls 1 and 2 wait on the owner.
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
| 3 | Finding 792. When the name typed as the signature differs from the name typed on the code's page, should the signed record and the Agreements row show both? | **Yes, on the signed record only.** It is where a signature is checked long after, and the code's window already shows both. The row stays short. | Leave both as built, or show both names on the row too. |

## How to verify

- Each step is seen on a made-up-data page at 375 wide and at a desk, light and dark.
- A walker then makes the look on the live site as the dev, on a ZZ Test paper, and writes
  nothing.

## Where it stands

Written on 2026-12-02 (UTC) from the threads' notes of run 17. Each finding built was read in the code on `main` first.

| # | Where it stands |
| --- | --- |
| 785 | **Built.** v2.9187, PR #10661. A signed line's own witness press reads with the person's name, **I saw Lena Park sign**. |
| 786 | **Built.** v2.9187, PR #10661. After a witness press the cursor goes to the note that says what was kept, and to no press. The owner kept that pick, below. |
| 788 | **Built.** v2.9186, PR #10660. *Signed:* reads `Nov 30, 2026 at 2:16 PM`. *Recorded:* reads `Nov 30, 2026`, and it now shows the right day: the paper keeps a calendar day there, and it was read as a moment, so it showed the evening before. |
| 790 | **Built.** v2.9188, PR #10662. **Close** under **Email the signed copy…** puts the cursor back on that press. |
| 789 | **Closed as built**, by the owner's answer below. The height floor is for phones, and a desk takes none. |
| 758 | **Not built.** The **Paper** pick is the shared in-place field, which has no height to set from the code's window. A phone floor there is a change to the field every screen reads, so it is not the one-file mend of step 1. Its second half is call 1. |
| 782 | **Not built. It reads as built.** Read in `PrintCodesSection.tsx`: the press is 44 px tall by itself. Where it is 28, the Agreements tab hands it that row's own style through `buttonStyle`, and **Contract library** stands in another row. |
| 783 | **Not built. It reads as built.** Read in `codePaperStart`: the window opens on the paper the site already asks, else the one this person last showed, else the only paper ticked **Secrecy agreement**. With none of those it asks **Which paper?** once. A sample assistant has shown no code before, so on a job whose site asks no paper, with two secrecy papers in the library, the ask is the rule working. |
| 792 | **Not built. It wants call 3.** Read in `PersonContractSignedRecordModal.tsx`: the record draws *For:* with the party's name and *Signed as:* with the name typed as the signature. The name typed on the code's page is drawn nowhere when the two differ. The code's own window shows both (finding 743). Whether the record and the row should is a choice of what to show, not a fault in the code. |

PRs #10660, #10661 and #10662 were armed and in the merge queue when this was written. None owes anything on prod. None has been walked on the live site.

## The owner's answers, 2026-12-02 (UTC)

The managing session of run 17 showed the owner two findings with a pick on each.

- **786.** Keep the cursor on the note that says what was kept after a witness press, as PR #10661 builds it, or put it on a press. The pick was to keep it. The card's own line had said *the window's next press*. The next press marks another person, and **End the code** ends the code at one press, so a stray Enter there would do either.
- **789.** Leave the four presses on the signed record as built, since the height floor is for phones, or set a desk height. The pick was to leave them.

The owner's words:

> 786 and 789 keep your picks

So 786 stays as built in PR #10661, and 789 is closed as built.

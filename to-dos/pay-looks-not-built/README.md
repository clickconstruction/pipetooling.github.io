---
name: "Pay: three things the looks found and nobody built (a settled row that will not go, a Delete that asks nothing, a date's words with no year)"
number: 481
group: ready
status: found 2026-12-02 (UTC) by a walker on a ZZ Test person · each checked in the code on main the same night · both calls answered by the owner the same day · all three steps built · steps 1 and 2 merged (v2.9185, v2.9198) · step 3 in the merge queue, not merged · the looks on the live site not all made
summary: >
  A walker made hours, a pay report and a part payment for a ZZ Test person, then deleted all
  three. It found three things. The person keeps a Settle up row that reads settled, with a dash
  in every column, and no press takes it away. A payment's Delete deletes at once and asks
  nothing. And when a day is too early, the field says to pick a day or later and names no year.
  Each was checked against the code. The first two are small and client only. The third is the
  sentence of a shared field that every date value in place across the app reads.
next: The merge of PR #10685. Then the three redeploys step 3 owes (`customer-portal`, `submit-portal-request`, `dev-mcp`), and the three looks under How to verify.
size: S as a train of three (XS · S · S); left: one merge, three redeploys and the looks (XS)
blocker: Nothing waits on a person's word. Step 3 is an open PR in the merge queue. It owes three redeploys once it merges.
opinion: build — every step is built and both calls are answered. What is left is one merge, three redeploys and the looks.
mockup: not required — a confirm window of the house shape, a row that is no longer drawn, and one sentence.
---

# Pay: three things the looks found and nobody built (#481)

Every name on this card is made up. No figure is from a real person's pay.

## The ask

The owner, 2026-12-02 (UTC), in the managing session of run 17:

> We have 5% fable left, are there any more cards we can add now that we were defering?

The pick of this card is the managing session's. The three findings were left for the next run
when their thread wound down.

## The findings, each checked on `main` at `edab975514`

| # | What a person sees | Where | What the code says |
| --- | --- | --- | --- |
| 807 | On Pay run, a row's note icon opens the payment details. **Delete** beside a payment deletes it at once. Nothing asks first. | `PeoplePayStubsTab.tsx`, line 1263 | True. The press calls `deletePayStubPayment` straight, and that deletes the `pay_stub_payments` row. The file opens no confirm window. |
| 805 | On Offsets, under Settle up, a person whose pay report, payment and hours were all deleted keeps a row. It reads *settled* with a dash in each column. No press takes it away. | `PeopleOffsetsTab.tsx` · `buildSettleUpBoard` in `personMoneyLedger.ts` | True by the code's shape. The board makes a row for every name in any of three lists. They are offsets, pay reports, and approved hours of the last two years. It never drops a name whose numbers are all zero. Which list still held the name was not read. |
| 806 | In the **Print ledger…** window, a first day before the counting day, then **Keep**. The field says *Pick Apr 1 or later.* It names no year. | `keepVerdict` in `src/lib/valuesInPlace.ts`, line 134 | True. The day's words are a month and a day, with no year. The sentence is the shared field's, so every date value in place reads it. |

Finding 763 sits beside 806. The shared in-place number field does not select its value when it
opens. The desk held 763 and 806 together for one small PR and built neither.

## The steps, one PR each

1. **A payment's Delete asks first. (XS) 807.** A confirm window through `useConfirmDialog`. Its
   button says **Delete payment**. Its words name the amount and the week. A render test holds
   that nothing is deleted before the press. Client only.
2. **A row with nothing under it is not drawn. (S) 805.** First read which of the three lists
   still carries the name after the deletes. Then the board skips a name with no offset, no pay
   report and no counted hours. A person who was paid in full keeps their settled row. A kernel
   test holds both.
3. **The field's sentence, and its number. (S) 806 and 763.** The sentence names the year by
   call 1. The number field selects its value on open. The sentence is pinned by tests in five
   files, and they move with it.

## The calls left open

None. Both calls were answered on 2026-12-02 (UTC). They are under *The owner's answers*, below.

## How to verify

- **Step 1.** On a ZZ Test person: make a pay report and a payment, press **Delete**, read the
  window, cancel, and see the payment still there. Then delete it.
- **Step 2.** The same ZZ Test person: delete the report and the hours. The row is gone. A
  person paid in full still shows as settled. One such row stands on a ZZ Test person today.
- **Step 3.** A day in last year typed into a field whose floor is this year names the year. A
  day in the same year names none. A number value in place opens with its value selected.

## Where it stands

Written on 2026-12-02 (UTC).

- **Step 1, finding 807: built.** v2.9185, PR #10659, merged on 2026-12-02 (UTC). A payment's **Delete** opens a confirm window whose button says **Delete payment**. Its words name the amount, the day paid, the person and the week. Nothing is deleted before the press. Held by a kernel test and a render test of the real tab. Not yet walked on the live site: the check under *How to verify* is still to do.
- **Step 2, finding 805: built.** v2.9198, PR #10682, merged on 2026-12-02 (UTC). `buildSettleUpBoard` leaves out a name with no offset, no pay report and no counted hours. The list that held the name was read: deleted hours leave day rows of zero hours behind, and the board made a row for every name on a day row. A person paid in full keeps their row. Client only. A walker saw the row once more on the live site before this was live. The look after it is still to do.
- **Step 3, findings 806 and 763: built.** v2.9200, PR #10685, in the merge queue when this was written, not merged. The field's sentence names the year only when the day typed is in another year, *Pick Apr 1, 2026 or later.* It is the same for the first day and the last day. The in-place number field selects its value when it opens. Not walked on the live site.
- **Step 3 owes three redeploys** once it merges: `customer-portal`, `submit-portal-request` and `dev-mcp`. The kernel is copied into the edge functions, so their copy changes. What they do does not change.
- **Left:** the one merge, the three redeploys, and the looks under *How to verify*.

### More from run 18's looks on Pay

- **Finding 845: built.** v2.9241, PR #10723, in the merge queue when this was written. On a phone, the five icon presses on Offsets and a payment's **Delete** take the 44 px floor. A desk takes none.
- **Finding 847: read, nothing built.** A walker saw a count of weeks unreported that did not change after a charge. Read in the code: a charge never enters that count. The likely cause is that Balances keeps one scan a person and does not drop it when the pay reports change. A walker's look is asked first. The mend, if the look agrees, drops the scan when the pay reports change.
- **Finding 854: mended.** One test of step 1 pressed **Delete** before the payment's window had drawn, and it dropped PRs from the merge queue. PR #10737 makes it wait for the window. Tests only.

## The owner's answers, 2026-12-02 (UTC)

The managing session of run 18 put both calls to the owner, each with its pick. The owner's words covered these two and calls on another card. They are quoted as that session relayed them:

> every other A call is correct

So each pick stands.

| # | Question | The answer | The way not taken |
| --- | --- | --- | --- |
| 1 | When a day is too early, does the field name the year? | **Only when the year differs.** *Pick Apr 1, 2026 or later.* when the day typed is in another year, and *Pick Apr 1 or later.* otherwise. Step 3 builds it. | Always. One rule, and a longer sentence on every date field. |
| 2 | Does a settled row with nothing under it go for everyone, or only when asked? | **It is not drawn.** Nothing is lost, since nothing is under it. Step 2 builds it. | A press on the row, **Remove from Settle up**. It keeps the row until a person decides. |

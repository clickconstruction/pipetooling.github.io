---
name: "Payroll → Balances: a short header, and archived people apart"
number: 470
group: close
status: asked 2026-12-01 by the owner with a marked-up picture of the page · the page read in the code the same day · the card and the mock-up written · step 1 built 2026-12-02, v2.9151 (the header in one line) · step 3 built 2026-12-02, v2.9157 (the same line on Pay run and Payments) · the owner's yes to all four calls on 2026-12-02 · step 2 built the same day, v2.9164 (archived users under a fold)
summary: >
  On People → Pay → Payroll → Balances the owner wants two things. The header should be more
  compact: today the view's switch, a title, two lines of description and a line about the day
  pay is counted from stand one over the other, about 130 px before the first person. And the
  list on the left should keep archived people apart from the people who work here: today it is
  one list and one pair of totals. The pick is a header of one line, with the switch at its left
  as the page's name and the words behind a question mark, and an *Archived users* fold under the
  list with totals of its own. The Offsets tab beside it already folds archived people the same
  way, and the rule for who is archived is already written.
next: A live look at all three steps on the deployed page, then the card is retired.
size: S as a train of three (S · S · XS)
blocker: Nothing. Every call is answered.
opinion: build — both halves reuse what the next tab already does, and the page is one a person reads every pay week
---

# Payroll → Balances: a short header, and archived people apart (#470)

## The ask, in the owner's words

2026-12-01, with a picture of the page marked in red:

> also add a punch list card for this page
> (https://clicktooling.com/people?tab=pay_stubs&view=ledger) the header should be more compact and
> the left section should sepoirate archived from non archived users

The red marks on the picture say more. A box is drawn round the view's switch, *Pay run · Balances · Payments*, at the top right. An empty box is drawn at the top left, where the switch could stand. A line is scribbled through the two lines of description. A second empty box is drawn under the switch, over the blank space beside the title. And a box is drawn round the whole list on the left.

## What is there today

Read in the code on 2026-12-01. The page is `src/components/people/PeoplePayLedgerView.tsx`, and the switch over it is drawn by `src/pages/People.tsx`.

**The header is five lines.**

1. The switch, on a line of its own, at the right (`People.tsx`, a `tablist` named *Payroll view*).
2. The title, *Balances*.
3. and 4. Two lines of description: what the page is, and that **+** means we owe them and **−** means they owe us.
5. *Counting pay from* and the day, then *Hours before that are not counted. The day is changed on the Offsets tab.* (`PayCountingStartNote`, added on 2026-12-01 by punch list #467.)

Measured on the owner's picture, that is about 130 px from the rule under the Pay tabs to the top of the list. The page's name is said twice in it, on the lit part of the switch and as the title. The right half of the first line and the right half of the next four are empty.

**The list is one list.** `buildPeopleLedgerRoster` in `src/lib/people/personLedger.ts` puts every person with a ledger into three groups by the balance alone, *We owe*, *Owes us* and *Even*, and adds two totals over all of them. It does not know who is archived. A person who left in August with $2,000 owed sits between two people who are at work today, and counts in *We owe … across 13*.

**The next tab already keeps them apart.** People → Pay → Offsets folds an archived person's rows into an *Archived users* section (`PeopleOffsetsTab.tsx`). The rule is `isArchivedRosterRef` in `src/lib/people/rosterPeople.ts`: a row's person id decides, and only a row with no id falls back to the name, so a living person who shares an archived person's name is not folded. `People.tsx` already builds the roster the rule reads and hands it to Offsets.

## The mock-up

[`mockup.html`](mockup.html). Today's page, the pick, and a table of what changes. In the pick the day, the question mark and the *Archived users* fold can be pressed.

**The mock-up is the look to build.** The owner's word of 2026-12-01 on the cards drawn that day is that a build should look like its drawing. Where the app's own rules and the drawing differ, the app's rules win, and the difference is said in the step's pull request: the theme's colours, the app's own switch and chip styles, and `Money` for an amount.

| Step | Its drawing | What must match |
|---|---|---|
| 1 · the header | the top of section 2 | One line under the Pay tabs. The switch at the left, *Pay run*, *Balances*, *Payments*, the open one lit. Then *Counting pay from* and the day, the day a press. A round question mark at the right edge. A press on it opens the two sentences in a box under the line, and a second press shuts it. Nothing else stands before the list. |
| 2 · the list | the list in section 2 | The list's head reads *Working here* with a count. One line of two totals under it. The four chips count the people who work here. The groups *We owe* and *Owes us* as today. Under the last group, a dashed fold, *Archived users* and its count, with a line of its own totals. Open, it shows the same rows in the same order, greyer, under the fold. |

Made up in the drawing, and not to be copied: every person, amount and day.

## The pick

**A header of one line.**

- **The switch stands at the left, and is the page's name.** Its lit part says *Balances*. The title under it goes from the screen and stays for a screen reader. This is the empty box the owner drew at the top left.
- **The two lines of description go behind a question mark.** They are true and a first-timer needs them once. A person who opens the page every pay week does not. The owner's scribble is through these two lines.
- **The counting line is four words and the day.** *Counting pay from Apr 1, 2026.* The day is a press that opens Offsets, where a dev or the controller changes it. That takes the place of a sentence that tells the reader to go there.
- **Nothing is lost.** Every word on the page today is on it still, one press away.

It comes to about 36 px, where it was about 130.

**Archived people under a fold of their own.**

- **The list's head says who it holds:** *Working here*, and a count.
- **Under the last group, a fold:** *Archived users · 7*, with one line of its own totals. It is shut when the page opens.
- **Open, it holds the same three groups** in the same order, drawn a little greyer.
- **The totals and the chips over the list speak for the people who work here.** The fold speaks for the archived. This was the open call, and the owner said yes to it on 2026-12-02.
- **Search finds both.** A name typed in the box opens the fold when the match is inside it, so nobody is hidden from a search.
- **A picked person stays picked.** A link to an archived person's ledger opens the fold on them.

## Is this the best we can do?

Four other ways were weighed.

- **Put the switch in the row of pills above,** beside *Hours · Payroll · Offsets*. It would take no line at all. It loses because the switch is not a fourth kind of thing beside those pills. It is three views of one of them, and a row that mixes the two reads as eight tabs.
- **Take the description away for good.** It is the shortest header. It loses the meaning of **+** and **−**, which a person reading money must not have to guess. The question mark keeps it.
- **A switch over the list: Working here, or Archived.** It keeps the list short. It hides the archived totals completely until a person thinks to press, and money owed to someone who left is the money most easily forgotten. A fold keeps its total in view.
- **Leave the archived out of the page.** Some of them are owed money and some owe it. The page is where that is settled.

Two things this card does not claim.

- **It does not say what to do about an archived person's balance.** Whether money a person who left owes us is ever collected is not a question of layout. The fold only makes the sum plain.
- **The rule for who is archived leans on names where an id is missing.** The ledger is keyed by a person's name (`personKey`), not an id. `isArchivedRosterRef` guards a living namesake, but a ledger under an old spelling may fall on the wrong side. Card `to-dos/pay-tables-keyed-by-person.md` is the mend for that, and this card does not wait on it.

## The calls, each with a pick

1. **Whom the totals speak for.** This is the card's `ask`. The pick: the totals and the chips over the list count the people who work here, and the fold carries the archived people's own totals. One sum of both would read as money to pay this week, and part of it is not. The other answer: the totals count everyone, as today, and the fold only moves the rows.
2. **Whether the fold is open or shut.** The pick: shut when the page opens, and the device remembers. It opens by itself for a search or a link.
3. **The same header on Pay run and Payments.** The switch is drawn once for all three, so moving it moves it on all three. The pick: step 3 gives the other two the same one line, after a look at what each one's own header holds.
4. **The word.** The pick: *Archived users*, the words Offsets uses, and *Working here* for the rest.

## The calls, answered

All four calls went to the owner on 2026-12-02, on a sheet that showed each one with its pick marked. The owner's answers, typed the same day, whole:

- To calls 1, 2 and 4, shown as B1 to B3: *Yes, every pick on B1 to B3 and L1 to L4*. L1 to L4 were another card's calls on the same sheet.
- To call 3, shown as B4: *B4 yyes*.

So each call stands as its pick.

1. **Whom the totals speak for.** The two totals and the four chips over the list count only the people who work here. The fold carries the archived people's own totals.
2. **The fold.** Shut when the page opens, and the device remembers. It opens by itself for a search or a link that lands on an archived person.
3. **The same header on Pay run and Payments.** Yes, the same one line on all three views. Built, v2.9157.
4. **The words.** *Archived users* and *Working here*.

## Where it plugs in

All of it is client code. No table and no function changes.

| File | What it holds | What changes |
|---|---|---|
| `src/pages/People.tsx`, the `tablist` named *Payroll view* near line 2054 | the switch, on its own line at the right, over all three views | step 1: the switch handed to the view to draw at the left of its own line, or drawn at the left with the view's line beside it |
| `src/components/people/PeoplePayLedgerView.tsx`, the `section` near line 927 | the title, the description and `PayCountingStartNote` | step 1: one line, the title kept for a screen reader, the description behind a question mark |
| `src/components/people/PayCountingStartLine.tsx` (`PayCountingStartNote`) | the counting sentence and the pointer to Offsets | step 1: a short form, four words and the day, the day a link to Offsets |
| `src/lib/people/personLedger.ts` (`buildPeopleLedgerRoster`, `Roster`, `RosterRow`) and its test | the three groups and one pair of totals | step 2: each row says whether its person is archived, and the totals come in two sets |
| `src/lib/people/rosterPeople.ts` (`ArchivedRoster`, `isArchivedRosterRef`, `personIdByName`) | who is archived, by id and then by name | read by step 2, not changed |
| `src/components/people/PeoplePayLedgerView.tsx`, the list near line 505 | the list's head, totals, chips, search and groups | step 2: *Working here*, the fold, and a search and a link that open it |
| `src/pages/People.tsx` | builds the archived roster and hands it to Offsets | step 2: hands it to Balances too |
| `src/content/help/` | the guide for Payroll and Balances | steps 1 and 2 |

## The plan

Each step is one pull request with its release note and its fragment.

1. **Built, v2.9151. The header in one line (S).** Balances alone. Pay run and Payments keep their own lines under the moved switch until step 3. The page hands the open view the place beside its switch, so step 3 draws the other two headers into the same place.
2. **Built, v2.9164. Archived users under a fold (S).** The kernel's two sets of totals with tests, the fold, the search and the link.
3. **Built, v2.9157. The same line on Pay run and Payments (XS).** Payments draws its line of totals beside the switch. Pay run draws its count and its seven presses there, in one line from about 1,340 px wide and in two rows under that.

## How to verify

A local preview reads the live site. Look only, and give no answer on a real person's pay.

- After step 1, at 1,280 px wide, the list starts within about 40 px of the rule under the Pay tabs. Measure it.
- The question mark opens and shuts the description, and Escape shuts it.
- The switch still changes the view, and the address still carries `view=ledger`.
- After step 2, the people under *Working here* and under the fold are every person the list held before, each once. Count both.
- The two sets of totals add to the one pair the page showed before the change.
- A name typed in the search that belongs to an archived person opens the fold on that row.
- A person who works here and shares a first name with an archived person is under *Working here*.
- On a phone the header is still one line, or wraps to two with nothing cut.

## What this card leaves alone

- The right side of the page: a person's open reports, the settle-up line and the ledger.
- Punch list #467, the day pay is counted from and the printed ledger, built on 2026-12-01. This card only shortens the line that names the day. Run `npm run sessions` first, since that work is fresh on the same files.
- Who is archived, and how a person is archived.
- The Offsets tab's own fold.

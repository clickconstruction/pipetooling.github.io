---
name: "Values in place: where else the app should mark its values and change them where they sit"
number: 399
group: gated
status: asked 2026-11-18 · the owner named values in place, an idea from #382's spike, as something he wants across the app, and asked where else it belongs · the whole app surveyed on main the same day by four read-only passes (liens, GC and scheduling · jobs and billing · bids and buying · people) · 60 places found, 32 of them strong fits · 21 of 22 sampled claims checked against the code on main · the shared piece is built (v2.7985, #382's PR 1) · the first screen shipped 2026-11-21 (v2.8222): the last day of work and the days that follow it are drawn as values on the Lien desk · the owner said yes the same day to a press on the day, and v2.8258 built it: the day is changed where it sits, and Keep opens the window that shows what moves before anything is written · the second screen shipped 2026-11-22 (v2.8299): the retainage pane's facts are one a line, and the day our contract ended, how it ended, the retainage and the bond are changed where they sit · the third screen built 2026-11-28 (v2.8852): the notice pane draws every day, count, name and amount it prints bold, and what the leader is deciding is one fact a line; no value there is changed in a new way · the fourth screen built the same day (v2.8858): the affidavit pane draws its days, months, amounts and names bold, the owner's answers among them · the fifth built 2026-11-29 (v2.8870): each affidavit gate row draws its fact as a value after its label · the plans-by-date card and the open trip built the same day (v2.8876, v2.8880)
summary: >
  #382 approved one way to draw a value on a screen. A date, a count, a name or an amount is drawn apart
  from the words. If a person can change it, it is underlined and tinted, and a press turns it into a field
  right there with Keep and Cancel. If the app works it out, it is plain bold and updates by itself. One fact
  sits on each line, with the values in a column. This card lists the other screens where that look fits,
  what the shared piece must hold before they can use it, and an order to roll it out.
next: The next screen of the Lien desk group, `src/lib/jobs/lienTimeline.ts` and its timeline (the counts that are not days, money, and the timeline's other readers), one screen a PR. Two calls are open, one on the notice pane and one on the affidavit pane, see *Where it stands*.
size: L as a train, one S per screen once the piece exists
blocker: None in the code. The shared piece this card waited on is on main (v2.7985).
opinion: build, one screen at a time, after the shared piece — the owner asked for it across the app, and one piece keeps every screen's look the same
---

# Values in place (#399)

The idea and its rules are `CLAUDE.md` → *Working conventions* → **Values in place**. They were first drawn in #382's
section 5 (closed on 2026-11-29, its entry in `to-dos/README.md`). This card does not repeat them. It holds where else they apply. The words to ask for it on any screen are
*give this screen values in place*.

## The ask, in the owner's words

> Use values in place on this screen. Mark every date, count and name apart from the words. Underline and
> tint the ones a person can change, and let them change it right there. Bold the ones the app works out.
> One fact per line, with the values in a column.

He asked to find *all the other places in the app we should apply this approach as well*.

## What the shared piece must hold first

These came out of the survey. #382's PR 1 should know them before it fixes its shape, or the screens below
will each grow their own copy.

**Held, as of v2.7985.** The piece is `src/components/valuesInPlace/ValuesInPlace.tsx` over
`src/lib/valuesInPlace.ts`. How it holds each need below, with the name of the prop, is the table in
`docs/recent-features/v2.7985.md`. In short: `locked` is the third look, `fromDefault` and `backToDefault` the
fourth kind, `hint`, `preview` and `reason` the room around the field, `onKeep` the save a screen hands in,
`val` with `ValueSentence` the parts a kernel hands back, a dotted line under words in the text colour the
look, `⟪ ⟫` the marker, 44 px the phone's press, and `ValuesInPlaceOff` the off switch.

- **A third look: shown but locked.** Many values can be changed, but not by this person or not now.
  `LockTag` in `src/components/personDesk/personDeskShared.tsx` already draws one kind of it.
- **A fourth kind: a company default this record may override.** Markup, rates and terms read from a
  default until someone sets their own, and the screen should say which it is.
- **Room around the field** for a reason, a preview of what the change will do, and a press back to the
  default.
- **Saves of more than one shape.** Some screens save through an autosave engine, and some change a value
  that another record reads. The piece takes a save function and does not assume one write.
- **Kernels that return finished strings.** Many kernels hand the page a whole sentence with the value baked
  in. They need to hand back parts, as the spike's `sentenceParts` does.
- **A look that collides today.** Underlined blue already means a link or a window in places, such as
  `src/components/gc/GcPartnerName.tsx` and the amounts on a pay stub. The marker `⟦ ⟧` is already used in
  `src/lib/jobs/lienPaperGaps.ts`. The piece picks a look and a marker that clash with neither.
- **Phone height.** A press is 44 points tall on a phone (`PHONE_PRESS_MIN_HEIGHT`), and so is a value that
  opens a field.
- **An off switch.** Screens a firm or a read-only account sees draw the values without the press.

## Near pieces that exist today

None is shared. Each is a candidate to fold into the piece or to be replaced by it.

- `src/components/jobs/InlineBillDateEditor.tsx`
- `src/components/bids/BidPlanSetsField.tsx`
- `src/components/followUp/OwedStrip.tsx`
- `src/components/personDesk/personDeskShared.tsx` (`DeskRow`, `LockTag`)
- `src/lib/jobs/lienNoticePreview.ts` (`typed` and `derived`)
- `src/components/FinishedDateInput.tsx`

## The strong fits, by area

Each line is one screen and one PR once the piece exists. How each screen changes its values today was
not checked line by line; each PR reads that first.

### Liens, GC and scheduling (8)

| Screen | The values |
|---|---|
| `LienLastWorkDayLine.tsx`, `LienTimelineStrip.tsx` | The last day of work, and the days that follow from it. **Built: shown in v2.8222, changed in place since v2.8258** |
| `LienDeskRetainagePane.tsx` | Retainage dates and amounts. **Built, v2.8299**: one fact a line, and the day our contract ended, how it ended, the retainage and the bond are changed in place |
| `LienDeskNoticePane.tsx` | Notice dates and the deadline worked out from them. **Built, v2.8852**: every value the pane prints is bold, and what the leader is deciding is one fact a line. Nothing is changed in place yet |
| `LienDeskAffidavitPane.tsx` | The owner's answers (`ownerCallWords`). **Built, v2.8858**: every day, month, amount and name the pane prints is bold, and the owner's answers keep their one sentence with its values marked |
| `src/lib/jobs/lienGateRow.ts` and its rows | Each gate's date and state. **Built, v2.8870**: a row's fact is drawn as values after its label (`factValues`), and each row is still a press to its record |
| `src/lib/jobs/lienTimeline.ts` and its timeline | Every date on the timeline. The strip draws every day since v2.8222. Left: the counts that are not days, money, and the timeline's other readers |
| `DevelopmentTripsLook.tsx` (`OpenTrip`) | A trip's days, its job and its billing word. **Built, v2.8880**: each person, their hours, who asked and a job's hours are bold. The two tables of figures keep their own weights |
| `src/lib/plans/plansByDateCards.ts`, `PlansByDateItemCard.tsx` | A plan's date and who it is for. **Built, v2.8876**: each fact's value is bold beside its label, and a person's own sentence stays words |

### Jobs and billing (6)

| Screen | The values |
|---|---|
| `BilledDatesLedger.tsx`, with the evidence block built in `JobsStagesTab.tsx` | A billed row's dates |
| `BillCustomerEditDatesDialog.tsx`, opened from the Bill Customer window | A bill's dates and due date |
| `StagesUnifiedInvoiceRow.tsx`, `StagesEstBillDateModal.tsx` | An estimated bill date |
| `JobFormInvoiceList.tsx` | Each bill's date and amount |
| `JobFormPaymentLine.tsx` | A payment's date, amount and method |
| `JobTargetLine.tsx` | A job's target date |

### Bids and buying (10)

| Screen | The values |
|---|---|
| `BidPreviewModal.tsx` | The bid's dates, amounts and names |
| `BidLogContactControl.tsx` | The last contact's date and who |
| `BidsCallQueueTab.tsx` | A follow-up date |
| `BidMoneyLine.tsx` | The bid's amounts |
| `BidGcSentPanel.tsx` | When it went to the GC and to whom |
| `BidGcDetailsEditor.tsx` | The GC's details |
| `BidRfiTab.tsx`, `BidChangeOrderTab.tsx` | Values that come from the bid |
| `EstimateSentHeader.tsx` | The good-through date |
| `src/pages/Prospects.tsx` (the Follow Up card) | The next follow-up date |
| `PriceBreakdownCard.tsx` | The markup |

### People (8)

| Screen | The values |
|---|---|
| `DashboardMyHoursBlock.tsx`, `PeopleUtilizationTab.tsx` | Hours and targets |
| `PersonDeskPaySection.tsx` | Pay rates and their dates |
| `ChecklistManageTab.tsx` (`renderLibraryRow`) | A task's repeat, day and who |
| `AssignedStageCard.tsx` | A stage's start |
| `PeopleScoreboardTab.tsx` | Targets |
| `PersonDeskAccessSection.tsx` | Role and access |
| `UsersTabAwayGroup.tsx` | Away dates |
| `PeopleVehiclesTab.tsx` | A vehicle's dates and who drives it |

The other 28 places the survey found were weaker fits: values that are read only, screens a firm reads,
or lines where a value is changed so rarely that a window is fine. They are not listed. Survey again when
the first group ships.

## An order to roll it out

1. **#382's PR 1**, the shared piece, holding the needs above. Built, v2.7985.
2. **The Lien desk group.** Its kernels already split typed and worked-out values (`lienNoticePreview.ts`),
   and its dates drive deadlines, so a person sees at once what a change moves.
3. **Jobs and billing.** Start with the Bill Customer dates, where today's cuts left the dates dialog its own
   file.
4. **Bids and buying**, then **People**, where pay and access want the locked look first.

## Calls left, each with its default

| Call | Default |
|---|---|
| Does a changed value on a lien date save at once, or ask first? | Ask first when it moves a legal deadline, and save at once otherwise. **Settled for the last day of work**, see below: Keep opens the window that shows what moves, and that window's *Set the day* is the write. The retainage pane follows it (v2.8299): the day our contract ended asks first in a confirm window that names the day the notice is then due |
| Which look does a company default wear? | Bold with a small *default* word after it, and a press to set this record's own |
| Is a screen done when every value is marked, or only the ones a person changes? | Every value, as the owner's words say |

### The last day of work, asked and answered 2026-11-21

The first screen drew the last day of work bold, with no press of its own, and asked the owner: may a press on
the day itself open its field in place, with **Keep** opening the window that shows what moves and asks why?

**He said yes, and v2.8258 built it.** The *Change ›* link and the editor box are gone. A day from clock hours, a
bill or the job's creation reads as a default, with its source chip and **Set by hand** beside it. A day set by
hand is underlined, and its open field offers *Back to clock hours*. Keep writes nothing by itself. The window
and its write did not change.

This is the pattern for every other lien date that moves a legal deadline: the value opens in place, and Keep
hands the typed value to the screen's own window that shows what moves. A date that moves no deadline saves on
Keep.

## How to verify

Each screen's PR shows the screen before and after at desk and phone width, in light and dark. Its render
test presses one changeable value, types, presses Keep and sees the save called once, then presses another,
presses Escape and sees nothing saved. A worked-out value has no press.

## Where it stands

Surveyed on 2026-11-18. The shared piece is built (v2.7985, #382's PR 1).

**The first screen shipped 2026-11-21 (v2.8222).** The last-day line is one fact a line, and the timeline
draws every day it prints as a bold value: each stop's date, the days in its small lines, the verdict band
and the calendar's captions. `src/lib/jobs/lienDayValues.ts` marks the days inside the sentences the lien
kernels already write, so no word and no date changed.

**Its press shipped the same day (v2.8258),** on the owner's yes. The last day of work is the one value on the
screen a person can change, and it is changed where it sits. The render test in the recipe above is in
`LienLastWorkDayLine.render.test.tsx`: press, type, Keep, and the write happens once, on the window's *Set the
day*. The shared piece's `fromDefault` takes a drawn word since then, for a default whose word has its own look.

**The second screen shipped 2026-11-22 (v2.8299).** The retainage pane draws its gates one fact a line, each gate's
own words on the left and its value on the right. The day our contract ended, how it ended, the retainage the GC
holds and the payment bond are changed where they sit, and *Change ›* is gone. The day asks first, in a confirm
window that names the day the notice is then due. The other three save on Keep. A contract still open starts its
clock on the line: the way first, then the day, with nothing written until *Start the clock*. The shared piece
took one small prop for that, `startOpen`. Two things were not asked of the owner and follow the card's defaults:
the confirm window as the way to ask first, and the Clock not started footer's press opening the line's field
where it opened Edit Job.

**The third screen was built 2026-11-28 (v2.8852).** The notice pane draws every day, count, name and amount it
prints as a bold value: the job's heading, the leader's one-screen card, *What you're deciding*, the gates'
details, the carried-correction strip, the retainage under the claim, the signing record's days and the standing
rule. *What you're deciding* is one fact a line. `src/lib/jobs/lienNoticePaneValues.ts` marks the amounts, counts
and names inside the sentences the kernels already write, so no word changed.

**One call is open on it, and nothing was built on a guess.** Four values on the pane are changed behind a door
today: the owner of record and the GC (Edit Job), the property kind (its two-press switch), and the retainage under
the claim (Edit Job, though the retainage pane changes the same figure in place). The rule says no edit window for a
value already on the screen. The owner and the GC are other records' facts, as *Property record ›* was on the
retainage pane. The default here is to leave all four doors, and to ask the owner only about the retainage figure,
which already has its in-place field one tab over.

Not drawn as values yet, since another file draws them: the strip's chips, the page labels, the envelope card,
the months grid and the claim box.

**The fourth screen was built the same day (v2.8858).** The affidavit pane draws the same way: the window's month,
the claim, the owner's answers, each month's hours and day, a claim set by hand, and the line above the buttons in
every pile. No sentence was rewritten.

**One call is open on it.** The owner's answers are one sentence today, and v2.8858 keeps it. One fact a line would
give each answer a label (*Owes the GC*, *The 10%*, *Their contract*), which is new wording. The default is to
build it only on the owner's yes, with a picture of both.

**The fifth screen was built 2026-11-29 (v2.8870).** A gate row on the affidavit pane read *label — fact* as one
run of words. `lienGateRow` hands back `factValues` beside `fact`, the same words with the owner, the county, the
legal description, the GC, its address and the notice's day marked, and the pane draws them bold after the label.
Each row is still a press that opens the fact's record.

The plans-by-date card (v2.8876) and the open trip (v2.8880) were built the same day. Their rows in the table say how.

Next is `src/lib/jobs/lienTimeline.ts` and its timeline: the counts that are not days, money, and the timeline's
other readers. The other 24 strong fits are not built.

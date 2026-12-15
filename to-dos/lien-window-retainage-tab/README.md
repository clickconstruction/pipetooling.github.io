---
name: "Lien window: a tab for the retainage notice"
number: 486
group: close
status: phone mailed copy in draft on codex/lien-486-phone-mailed-copy (v2.9796) · found 2026-12-02 on a walk (finding 848) · the owner picked the reading tab with a door on 2026-12-03, as a card with a drawing first · drawn 2026-12-03 · the owner answered the drawing's three calls the same day, each as picked · built (v2.9276) · the live look of 2026-12-03 saw the tab third and its words right, and found the doors' circle (finding 873) and a window one save behind (finding 874) · finding 874 is mended (v2.9295) · the owner answered finding 873's two sheets on 2026-12-03, then asked to see the doors drawn before anything is built · drawn the same day (`doors.html`) · to *does the page stand as drawn, with its four picks?* the owner typed "this is good for now" · the doors are built to the page (v2.9298) and its one migration is pushed · later looks found three more faults, each mended: a county's name said twice (finding 877, v2.9301, its look passed 2026-12-04), the Pipeline row's chip one save behind (finding 878, v2.9304) and the window not coming back after a save in Edit Job (finding 879, v2.9305) · finding 878's and finding 879's looks passed 2026-12-06 in run 24 · finding 873's looks 9 and 10 passed 2026-12-07 on a ZZ Test job, as the sample controller and as a ZZ Test primary · three faults those looks met mended the same day and their looks passed (findings 1002, 1003 and 1011: v2.9461, v2.9462, v2.9466, v2.9470), the *Nothing due yet.* band of the last not seen, since no ZZ Test job fits it
summary: >
  A retainage row on the Lien desk has a door named Lien window. The window has no tab for a
  retainage notice, so the door opens it on the Demand letter. A person who pressed the door on
  a retainage row lands on another paper. The owner was asked what a retainage tab would hold
  and picked the small one. The tab reads the notice: where it stands, its days and who it
  goes to. One door takes the person to the Lien desk, where the notice is drafted, approved
  and mailed today. Nothing moves off the desk. The tab was drawn in three states, the owner
  took each pick, and it is built.
next: The owner looks at the live tab on a ZZ Test job, with its doors, and says whether the strip's two seconds after a save are built or left. Earlier checks passed for findings 878 and 879 on 2026-12-06, and finding 873's looks 9 and 10 on 2026-12-07, under *Run 26's looks*. On 2026-12-08 finding 1011's *Nothing due yet.* band passed, the tab passed at a phone's width, and the looks of finding 1035's mend (v2.9522) and finding 1038's (v2.9524) on the Lien window passed. Finding 1036, a notice recorded by hand that read the day it was recorded, is mended on the owner's pick (v2.9528, the mailed day wins), and its look passed on 2026-12-08 at 18:11 UTC, in run 28. Retest the phone copy from Walk 44 with two mailed notices and a job without one.
ask: owner · look · Look at the live Retainage tab on a ZZ Test job: each door lands where its words say.
size: S, built; left: the owner's look
blocker: None to build. The owner's look and one call (the strip's two seconds, under *Found on the live look*).
ver: v2.9298
opinion: close out — the tab is live and its doors are mended; the push and the owner's look are left
mockup: to-dos/lien-window-retainage-tab/mockup.html
---

# Lien window: a tab for the retainage notice (#486)

## What was found

Finding 848, on the walk of 2026-12-02. A To do row for a retainage notice ends with **Lien window ›**. The Lien window has four tabs: **Demand letter**, **Notice**, **Affidavit** and **Release of record**. It has none for a retainage notice. So the door opens the window on **Demand letter**, its first tab.

The row's words once said the window opens on *its own paper*. That was made true in words only: the code's comment now says a retainage row opens the first tab (`lienRowWindowDoor.ts`). The person still lands on a paper they did not ask for.

## The owner's answer

The call was put on the sheet of run 19, 2026-12-03. Two readings were offered.

- **(a)** The tab reads the retainage notice and has a door to the Lien desk, where the notice is drafted and sent today.
- **(b)** The notice's print and record steps move into the window.

The owner picked **(a), as a card with a mock-up for their look**. Nothing of it was to be built in that run.

## The mock-up

The tab is drawn in [mockup.html](mockup.html), on 2026-12-03 (UTC). Every name, number and day on it is made up.

- **A notice still to send.** The tab says where the notice stands and what happens next. Its days are values in a column: the day our contract ended, the last day to send and the days left. One blue door reads **Open it on the Lien desk ›**.
- **A notice that was mailed.** The tab says the day it was mailed, who it went to and each mail number. A door opens the mailed copy. Nothing is left to do, and the tab says so.
- **A job with no retainage on record.** The tab says *No retainage is recorded on this job.* and names what fills it. Its door is the same one the window's path has today, the day our contract ended.

## The calls on the drawing

**Answered 2026-12-03.** The owner took each pick: the tab third, kept on a job with no retainage, and a door to the mailed page.

Three things on the page are for the owner to say. Each has the builder's pick.

1. **The tab's place.** The drawing puts **Retainage** third, after **Notice** and before **Affidavit**. That is the order the papers come due in. *Pick: third, as drawn.*
2. **A job with no retainage.** The drawing keeps the tab on every job and says *No retainage is recorded on this job.* The other reading hides the tab on such a job. *Pick: keep it, so the tabs do not move from job to job.*
3. **The mailed copy.** The drawing gives a mailed notice a door to the page as it was mailed. The window's path already shows that page on its retainage stop. *Pick: yes, the same page.*

## What the app does today

- The retainage notice (§ 53.057) is drafted, approved, signed and mailed on the Lien desk, under **Retainage**.
- The Lien window's path already has a retainage stop. Its card says the notice is drafted and sent on the Lien desk and offers **Open it on the Lien desk ›** (`LienInstrumentsModal.tsx`).
- The window's tabs are `demand`, `notice`, `affidavit` and `release_record`. The opener's `initialTab` takes one of those four.
- A mailed retainage notice is a filing of the kind `retainage_53_057` on the job. The window lists it under **Filings on this job**.

## Phone copy (Walk 44, v2.9796)

On a phone, **See the page as it was mailed ›** set the retainage stop but left the tab on screen. The phone now opens the existing viewer outside the folding header. Check the job number and saved page, close it, and open it again. Only one viewer should appear. An unmailed notice has no copy button. The question about the wait after saving remains open.

The independent check found that the previous job’s copy could stay visible while the next read was pending or failed. On a phone and a computer, switch jobs with the viewer open and again after closing the window. The copy must close immediately. Confirm that only the new job’s records can open, even if the old request finishes last.

The header and tab must also agree. With a contract end date, hold the filing read, fail it and reopen the window. The header waits for a verified read. A mailed notice must not lead to a send instruction. A voided copy alone must leave the ordinary next step intact. Check a current bill and a previous month with its monthly notice already recorded. Keep the independent review open.

## What was built (v2.9276)

- `lienRetainageTab.ts` answers the tab, and `LienRetainageTab.tsx` draws it. It writes nothing.
- The tab stands third in the Lien window, on every job. A retainage row's **Lien window ›** opens it, with where the notice stands on the desk.
- The path's retainage stop offers **Open the Retainage tab ›**.
- **Set the day our contract ended ›** goes to the desk's Retainage list, where the day is set in place. The window's path had no such door wired.
- Opened from anywhere but the desk's row, the tab does not know the desk's pile and says only that the notice is still to send.

## Found on the live look (2026-12-03)

A walker read the live tab on a ZZ Test job. The tab stands third. The words for a job with no retainage, a notice still to send and a window that has closed are as drawn. The desk row's **Lien window ›** opens on the tab.

- **Finding 873, mended (v2.9298).** The tab's doors lead in a circle on a job the Lien desk does not list. **Set the day our contract ended ›** and **Open it on the Lien desk ›** both go to the desk's Retainage list. That list holds a job only with a GC, retainage held over 0 and a last day from 7 days back. Off the list the desk offers **Open its Lien window ›**, which is the window the person came from. A job with no GC has no place in the app to set the day. The owner answered where each state's door lands, and asked to see it drawn first.
- **Finding 874, mended (v2.9295).** Opened right after Edit Job kept the day and the retainage, the window still read *No retainage is recorded on this job.* until a page load. The window now counts from its own read of the job.
- **Seen beside them, mended (v2.9295).** Opened from anywhere but the desk's row, a notice still to send said twice that it is made on the Lien desk.
- **Finding 878, the chip mended (v2.9304), the strip not built.** After Edit Job changed the day our contract ended, the Pipeline row's own retainage chip kept the old last day until the page loaded again. The Pipeline now reads its copy of the desk's lists again when a reload of the jobs moved the day, the retainage held or the GC.
- **Still open from finding 878: the window's calendar strip reads the old days for about two seconds, then follows.** The window opens on the row its opener holds, and follows once its own read of the job lands. What it would take: the opener hands the window the reloaded row, or the strip waits for the window's own read after a save. That is a call on what the strip shows while it waits, so nothing is built.
- In run 20 the person asked to be shown the live tab before the picks on the drawing's three calls stand.
- **Finding 879, mended (v2.9305).** After a door landed on Edit Job's *Our contract on this job* and a value was saved there, closing Edit Job did not bring the Lien window back. The row wrote straight to the job and told Edit Job nothing. It now tells Edit Job of each save that landed. The walker's other looks at the doors passed: no retainage held, no day, closed inside and past 7 days, no GC, and the desk row's door.
- **Finding 892, mended (v2.9361).** After **Add the general contractor ›** and a GC kept in Edit Job, the Lien window that came back named the GC on the Retainage tab and nowhere else: its strip still read the notice step as not required, the Lien affidavit tab's checks named no general contractor, and a filing recorded then was saved as an original contractor's with no GC named. The window took the GC from the opener's row in six places. It now takes it from its own read of the job, as finding 874's mend did for the day and the retainage, and it asks for the new GC's address and email as it opens.

## The doors, answered and drawn (2026-12-03, finding 873)

The owner answered two sheets through the managing session, then typed: "I wanna know what we're going to build and add, let me know when you have mockups or a draft page". The page is [`doors.html`](doors.html). It is built as drawn (v2.9298).

- **No retainage on record, a GC over the job:** "Edit Job, ringed". **Set the day our contract ended ›** opens Edit Job on *Our contract on this job*.
- **No GC over the job:** "Add the GC door". The words say a retainage notice goes to the owner and the general contractor, and **Add the general contractor ›** opens Edit Job on that row.
- **The last day has passed:** "Desk, then Edit Job". The desk door while the desk lists the job, then **Change the day our contract ended ›** for the office.
- **Still to send, and the desk does not list the job:** "Set the retainage held". No desk door. The office gets **Set the retainage held ›**.
- **Mailed:** "Only from the desk row". The desk door stays only when the window was opened from the desk's own row.
- **How the tab knows:** the owner first picked "Widen the desk's list", then on the second sheet typed "a read for one job or we can do the other method instead of this, your call". The read for one job was taken, built on the desk's own list function. The desk's list, piles and counts are unchanged. It owes one migration and one push.
- **A controller:** "Add the controller". The desk's list already answers a controller, so the read answers the same four: a dev, a leader, a controller, an assistant.

The page had four calls, each with the builder's pick: where you land after the save in Edit Job, a job marked uncollectible, the moment before the database answers, and a job whose GC was taken off after its day was set. Asked whether the page stands as drawn with its four picks, the owner typed "this is good for now". The managing session read that as yes to all four, and they are built as picked:

- After a save in Edit Job, the Lien window opens again on the Retainage tab once Edit Job is closed.
- A job marked uncollectible gets a line and no door.
- Nothing is drawn while the database answers. The desk door appears when the answer lands.
- A job whose GC was taken off gets **Add the general contractor ›**.

It owes one migration, `20261203230200_lien_retainage_standing.sql`, pushed right after the merge.

## Run 24's looks (2026-12-06)

Walked by `walking-2` on a ZZ Test job of its own, on the live build at v2.9399, and the job deleted after.

- Finding 878 (v2.9304) passed. The Billed row's line followed the day our contract ended from Edit Job inside one second, three times, with no reload.
- Finding 977, on finding 873's return: a figure typed in **Retainage the GC holds** and **Close job window** pressed at once saved the figure, and the Lien window did not come back. The save's word landed after Edit Job had closed. With the box left first and a wait, the window came back. Mended as v2.9411: the return waits ten seconds for a save on its way. Waiting to merge when this was written.

## What it would take

1. **A kernel for the tab's lines.** One pure file that takes what the desk and the job hold for the retainage notice and answers the tab: the standing line, the values, the next line and the door. Unit tests for the three states and for a window that has closed.
2. **The tab.** A fifth tab in the Lien window, drawn from that kernel with the values-in-place pieces. It writes nothing.
3. **The row's door.** `lienRowWindowDoor` already answers `paper: 'retainage'`. The opener passes `initialTab: 'retainage'` for it. The path's retainage stop opens the tab too.
4. **The guide.** The guide for the Lien window gains the tab, and the guide for the Board's rows says where the door lands.

The tab itself was client only. The doors' mend (v2.9298) added one read-only function. Size S.

## Not in this card

- Moving the notice's draft, approval, print or mail record into the window. That was reading (b), and the owner picked (a).
- The window's chosen tab has no `aria-selected` (finding 849). That is a small mend of its own.

## Run 26's looks (2026-12-07)

Made by the browser walker of run 26 on the live site, on a ZZ Test job of its own, deleted after.

- **Finding 873's look 9 (v2.9298): a pass.** As the sample controller the Retainage tab read as it does for the office, with retainage held and with none recorded. **Set the retainage held ›** opened Edit Job on the retainage box, and the Lien window came back on **Retainage** after the save.
- **Look 10: a pass.** As a ZZ Test primary, the one role outside the office that opens the window, the tab drew its words in five states and no door at all.
- **Finding 1002, mended in v2.9462 and v2.9466, both looks a pass.** On a ZZ test job the tab offered the desk's door to someone whose desk leaves test jobs out, and the desk then said the job was not on its list. The tab and the band now draw no door there, and the band says the desk leaves test jobs out.
- **Finding 1003, mended in v2.9461, its look a pass.** The window's band offered the desk's door to a primary, who has no Lien desk. It now reads *The office does this step on the Lien desk.*
- **Finding 1011, mended in v2.9470, its look a pass on the half seen.** The band leads with the retainage notice when one is owed. The *Nothing due yet.* band was not seen, since no ZZ Test job has a notice month still running and no retainage due. Tests hold that half.

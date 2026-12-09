---
title: turn a won bid into a job
category: Office
roles: dev, master_technician, assistant, controller, estimator
keywords: won, win, bid, job, send to dispatch, draft, wanted by, estimator, scheduled visits, move visits, schedule blocks, open the job, convert, import, new job, J number, opened from this bid, cancel import, which GC gave you this job, ask dispatch, dispatch inbox, hand off, to-do
order: 72
---
1. Mark the bid **Won**, then press **Open the job**.
2. If New Job asks how the price comes over, pick stages, one line, or $0.
3. Fill in the crew and press **Create Job**. The job is born linked to the bid.

The one sentence: **wherever you mark a bid Won, "Open the job" is right there**. One tap opens New Job with the GC, address, plans and folder filled in.

The bid comes linked on the job.

## The moment you win

Every place a win gets recorded offers the same door:

- **Edit Bid → Win / Loss.** You click {{chip:green|Won}}. The bid saves it on its own, since the Edit tab saves as you go. The **Job** block under it turns green: {{button:green|Open the job}}. The button works on any saved bid, even one still marked Open. It is blue then, not green. A bid with versions sets Won per GC instead. You press **Won** on the GC's row under *Sent — per GC*.
- **Bid Board → GC lines.** On a bid sent to more than one GC, you set the winner's pill to {{chip:green|won}}. A GC is the general contractor. A small **open the job →** link appears beside it.
- ***Followup → By status → Full bid details → Sent to — by GC.*** Same pill, same link.
- **Followup → Waiting to hear.** You tap **Won** on the bid you are chasing. The bid leaves the queue. A green **You won it** strip stays at the top with {{button:green|Open the job}}. The strip stays until you use it or dismiss it.

:::example What comes over
B398 · Tune 5 Seguin goes to Southern Pine. Tap Won, then Open the job: New Job opens as *Tune 5 Seguin*, at the bid's address, with Southern Pine as the GC/Builder and Bills go to set to the GC. The bid's Project Folder lands in Customer Files, the Job Plans link comes over, and the bid chip is set. Fill in the crew, press **Create Job**, and the job is born linked to the bid.
:::

## The price is offered, not assumed

If the letter carried two options, Edit Bid asks on Won: **Which option did they take?** Pick one. It becomes the active version, so the job and the takeoff follow it. The agreed value is that option's sent value plus any alternate they took, an extra section priced on its own. The other option is not marked lost.

The bid may carry a figure: its agreed value, or what the winning GC was sent. Then New Job asks one question before filling anything: **How should $48,200 come onto the job?** **As stages** brings a line for each stage, such as Rough In, Top Out and Trim Set. **As one line** puts the whole figure on one line, *Bid price*. If the bid had no agreed value yet, the figure is recorded there too. **Start at $0** leaves the Job Total empty. That choice writes nothing on the job or the bid. **Cancel import** fills nothing in. You can change the lines on the job any time. See [bring a bid's stages onto its job](/help/bring-a-bids-stages-onto-its-job).

What does **not** come over: the bid's own line items, schedule blocks, crew, dates. The job gets its hours baseline at award. The **Hours baseline at award** block under the header picks the bid's Labor rows when they carry hours. Otherwise it offers the book's assumed hours or a typed figure. See [give a project its hours baseline at award](/help/give-a-project-its-hours-baseline). On a service call from a bid, the box *carry the bid's estimate as the budget* stands in, and it starts ticked.

## Or hand it to Dispatch

Won it but not the one who sets up the crew? Beside {{button:green|Open the job}} there is a quieter {{button:outline|Ask Dispatch to open it}}. One press files a to-do in the **Dispatch inbox** with the bid attached. The to-do reads *Open the job for B398 · ZZ Test — won with Southern Pine*. Dispatch's phones get the usual push, a phone notification. The bid then shows {{chip:yellow|Dispatch asked · by Wendi · 2 min ago}} where the button was. So nobody asks twice.

:::example What Dispatch sees
On the Dashboard's Dispatch inbox (and Dispatch Mode → Inbox) the to-do carries one button: {{button:outline|Open the job}}. It opens New Job filled in from the bid exactly as it would from the bid itself — customer, address, links, the price question, and *which GC* on a multi-GC bid. Press **Create Job** and the to-do closes on its own: *J1007 opened from B398 · ZZ Test*, and you get the "Handled" push.
:::

Three more cases are under [Reference](#when-you-hand-it-to-dispatch): asking twice, a job opened another way, and primaries.

## Estimators send Dispatch a draft

An estimator cannot open a job. Their Job block shows {{button:green|Send to Dispatch}} instead. It opens a short sheet filled in from the bid.

1. Check the **Job name** and the **Address**.
2. On a bid sent to more than one GC, pick the GC that won it.
3. Press *+ Add their pay terms* if the GC's contract says when they pay.
4. Check **The job starts at**. It holds the bid's figure. Leave it blank to start the job at $0.
5. Pick the **Trade**.
6. Add a **Wanted by** day and **A note for Dispatch** if they help.
7. Press **Send to Dispatch**.

The pay terms are one small line under the GC. Most drafts leave the line alone. The office checks the terms and sets the pay calendar. See [Pay terms an estimator read on a won bid](/help/set-a-payers-pay-calendar#pay-terms-an-estimator-read-on-a-won-bid).

:::example What the estimator sees next
The Job block reads {{chip:yellow|Sent to Dispatch Oct 20 · waiting}}. Once Dispatch opens the job, it reads {{chip:green|J878 opened from this bid}}, with the money line under it.
:::

Dispatch's row shows the draft in one line, like *Wendi's draft: GC Southern Pine · starts at $38,625.00 · wanted by Oct 30*. Its {{button:outline|Open the job}} opens New Job with the estimator's choices. New Job asks no GC question and no price question. The assistant adds the crew and the schedule. Then they press **Create Job**. Scheduling stays with the assistant.

## The bid shows its job

Once a job exists from a bid, the Job block in Edit Bid reads {{chip:green|J1007 opened from this bid}}. {{button:green|Open the job}} sits beside it and opens the job window. **Create another job** sits beside that. The Bid Board's **Links** column shows the same green **J1007** chip. So "did we already open this one?" has an answer on the bid itself. The Job block checks the bid for a job first. Its buttons appear once it has the answer.

And the job shows on the bid. The moment a job carries the bid, the bid's outcome moves to **Started / Complete** by itself. On the Bid Board the row moves to the *Started or Complete* section. A toast names the bid for about five seconds as the job saves. A toast is a small message that pops up. The outcome moves whichever door you came through: this button, **New Job → Import**, or a signed estimate. Bids that already had a job were caught up. Clearing the link later never clears the outcome. Changing the outcome stays a human call.

Need a second job from the same bid, like a phase two or a split scope? You press **Create another job**. New Job asks first: *A job already exists from this bid*. **Create another job** goes ahead. **Cancel** leaves everything as it was.

## Visits scheduled on the bid

Dispatch may have already put site visits on the calendar against the **bid**. Those visits don't move on their own when the job opens. Once the job exists, Edit Bid's **Job** block adds a line under the chip:

:::example Visits still on the bid
{{chip:green|J1007 opened from this bid}} &nbsp; 2 scheduled visits still sit on the bid (1 upcoming). {{button:outline|Move them to J1007}}
:::

You tap the button and confirm. The visits keep their crew, date and time. The visits now read as the job's on the Schedule hub and the job's week. The bid's schedule reads empty. Nothing moves unless you tap. A visit that really was a bid visit can stay one. The button shows for the roles that edit the schedule: dev, leader, assistant and controller.

## Which GC gave you the job?

A bid may be sent to more than one GC with no GC marked won yet. Then Open the job asks **Which GC gave you this job?** The picker's own sentence is the confirm: *Picking one marks the other sent, unanswered GCs Lost (GC lost the project) and the bid Won*. The GCs to pick from are the buttons. The sentence also says so if the bid was marked Lost by hand and is about to flip to Won. Picking one records their Won. The job imports with that builder's details. If you tap **Cancel import**, nothing is written and a note says so. The New Job form closes, with no blank form left behind. See [bid one project to multiple GCs](/help/bid-one-project-to-multiple-gcs) for the full picker rules.

## The submittals question

After the contract and job-accounts questions may come a third one, about submittals. A submittal is the product paperwork the GC approves before anything is ordered. The question reads ***Submittals for JP964 · Penmoor?***. It comes only when the bid has picked lines or a fixture schedule and no submittal yet. A bid priced only from the takeoff, with no fixture schedule, gets no question. Build its Rev 1 on the Submittals tab with **Choose from the takeoff**. See [build a submittal package](/help/build-a-submittal-package).

Rev 1, the first version, is built from what Pricing already knows on the bid. Pricing knows the fixture schedule and the products from the supply houses you picked. Pricing also holds the reasons and lead times you gave at the pick. A lead time is how long a product takes to arrive. Each answer does something different:

- {{button:blue|Build Rev 1 from the picks}} builds it, links it to the job and opens the Submittals tab.
- {{button:outline|I have the vendor's PDF}} does the same. Its note says to drop the vendor's PDF on the tab. The PDF goes in with **Drop a vendor PDF**, in step 3, **Reasons & cut sheets**.
- *Later* just closes the question. From 5 to 45 days after the win, the Dashboard's Needs You card shows *Won N days ago, no submittal started*, with **Open Submittals**.
- *Not needed on this job* quiets that card for good. The Submittals tab shows the answer with an undo.

Nobody is asked for the reviewer here. The reviewer turns up later in the GC's email chain. The Share button on the tab names the reviewer then. A bid that already has a submittal asks nothing. The job is simply linked to it.

## Who sees the button

Dev, leaders, assistants and controllers can open a job from a bid. Estimators send Dispatch a draft instead. See [Estimators send Dispatch a draft](#estimators-send-dispatch-a-draft). Superintendents keep their read-only board and see no button. The **J####** chip opens an existing job for the roles that can open Jobs. An estimator sees the chip but cannot open the job from it. An estimator in the Dispatch inbox sees the draft but no {{button:outline|Open the job}}.

## Reference

### When you hand it to Dispatch

- **Asked twice?** The app says *Dispatch already has this one* instead of stacking a second to-do.
- **Someone opened the job another way?** The inbox notices a job already carrying the bid and closes the to-do itself, noting *J1007 was opened from B398 · ZZ Test elsewhere — nothing left to do*.
- **Primaries** can mark a bid Won but have no New Job form. A primary's login sees only the bids and jobs they run. For a primary, the hand-off is the only button. Marking Won on Edit Bid's Win / Loss row sends the bid to Dispatch automatically. A Won set per GC under *Sent — per GC* does not.

### Tips

- The other way in still works: Jobs → **New Job** → **Import** → pick the bid. Import runs the exact same fill. Once you have typed anything on a New Job, **Import** greys out instead of disappearing. You hover or tap it, and it tells you to clear the form, or open a fresh New Job, first.
- The **C#** box reads *finding…* for a moment while New Job looks up the next number. If you already know the number, you type it. The suggestion never overwrites what you typed.
- The Won you click in Edit Bid is on the bid a moment later. You watch for *Saved* in the footer. You no longer have to save the bid before opening the job.

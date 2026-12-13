---
title: write a change order and send it for signature
category: Office
roles: dev, master_technician, assistant, controller, estimator
keywords: change order, CO, signature, net change, credit, scope change, GC, estimates, confirm sheet, net change to contract, apply to job, bids change order tab, this contract, bid, job, site, contract sum, final copy, google doc, copy and open google doc, change orders on this job, job window, bill tab, contract, signed not on the job, put on job, put it on a bid, bill it, billed, not billed yet, told, who has seen it, I saw it, call, has not seen it
order: 87
---
1. On **Estimates**, press {{button:outline|New change order}} and pick the customer.
2. Fill in what changed and why, then add cost lines with {{button:outline|+ Added work}} or {{button:outline-amber|− Credit / removed work}}.
3. Press {{button:amber|Send to customer}}. When the change order comes back signed, press {{button:outline|Apply to job}}.

When the scope, the work agreed on, changes mid-job, a **change order** documents what changed and what it costs. The change order also gets the customer's signature.

The change might come from an owner directive, a field condition or a plan revision. Change orders live in **Estimates** and ride the same rails as an estimate. Change orders get the same send, the same acceptance page, the same typed signature and the same paper trail.

## Starting one

On **Estimates**, you click {{button:outline|New change order}}, right next to {{button:blue|New estimate}}. You get a draft marked with an amber {{chip:yellow|Change order}} chip. That chip follows it everywhere: the Pipeline and Ledger lists, the detail header, and the customer's document.

You pick the **customer** just like an estimate. You use the project link if the work belongs to one.

A change order can also start from the form on **Bids**, as [start a change order from Bids](/help/start-a-change-order-from-bids) shows.

## Filling it out

The editor asks for the change-order story:

- **Description of change**: what is changing, with the plan reference if there is one.
- **Reason for change**: owner directive, field condition, plan revision…
- **Impact on schedule**: plain words, like "+2 working days" or "none".
- **Response requested by**: the date you want an answer.

**Impact on cost is real line items**, not a typed total. A new change order opens the section with one question: *What does this change include?* The section offers two ways to answer:

- {{button:outline|+ Added work}}: work going **into** the contract. One tap adds the line. You name the work and note what's included, like fixtures, materials or labor. You set quantity and unit price right on it.
- {{button:outline-amber|− Credit / removed work}}: work coming **out**. One tap adds a line labeled *Credit —*. The price you enter is credited back automatically.

Each tap on a button is one line. The buttons stay below the list, so the next line is always one tap away. Repeat-priced work is still one tap away in the **line-item catalog**.

:::example Impact on cost
Reroute condensate line — labor + materials — **$2,840.00**
Credit — delete original stub-out — **−$390.00**
**Net change to contract: $2,450.00**
:::

The **net change** is computed from the lines, so the customer sees exactly how the number was built.

## Whose contract it is

A change order's page has a **This contract** strip under its title.

The strip names the bid, the job and the site. Each name is a door. **Bid** opens the bid on its Change Order tab. **Job** opens the job. **Site** opens the site's page.

Under the doors the strip adds up the contract as it stands today.

- **Contract** is the price on the bid.
- **Signed change orders** is what the customer already signed.
- **Now** is the two added together.
- **Waiting on the customer** is what is sent and not signed yet.

A bid with no agreed price and no bid value leaves **Contract** and **Now** blank. A line under the sum reads *The bid has no bid value yet.* Press **Open the bid** beside it and give the bid its value.

Every change order on the contract is a chip under the sum. The chip that reads *this one* is the page you are on. Press another chip to open that change order.

A change order that names no bid says so. Its strip shows no sum.

Press {{button:outline|Put it on a bid}} to give it one. Type part of the bid's name or number. Pick the bid, then confirm with {{button:blue|Put on this bid}}. The change order joins that bid's list.

You can do this on a draft or on a signed change order. A sent one can take a bid once the customer signs it.

:::example The strip on the third change order of a contract
Bid **BP412 Cedar Hollow Bldg C** · Job **JP2231** · Site **Cedar Hollow Phase 2** · {{chip:green|CO 1 · On the job}} {{chip:gray|CO 3 · this one}}
:::

## The final copy in a Google Doc

Press {{button:outline|Copy & open Google Doc}} on the strip. The app copies the change order and opens the template. The copy carries the date issued, the contract summary and the terms. Paste it in, then make the letter exact.

The lines in the app stay the money of record. To change a price, change it in the app and copy again.

You can keep the finished Doc with the change order. On a draft, press {{button:outline|Add the final copy’s link}}. The page takes you to **Final copy or supporting document**. Paste the Doc's link in the box.

The customer sees that link with the change order. Every list of the contract's change orders then shows **Final copy** on its row.

## Sending it for signature

{{button:amber|Send to customer}} works exactly like an estimate. The customer gets an email with a **Review & sign the change order** button. The email's subject reads *Change order #12 — <title> — $net · Click Plumbing*. The customer reviews the change-order document: description, reason, cost breakdown, net change and schedule impact. The customer signs it by typing or drawing their name. You get the same accepted notification. The signature record is stored with the change order. The record holds the name, the time and the IP address, the internet address they signed from.

Sometimes the mail service refuses the address. No email leaves then. The change order stays a draft, and the page says why. Check the address and send again.

## What the crew reads while it waits

A change order that names a job holds its added work until the customer signs. The crew on that job reads the hold on the **Job Mode** card.

The card reads *On this job now · added work on hold*. Under that line the card says whose move it is and names the added work.

- A draft reads like *Waits on a change order we have not sent yet: Two added hose bibs. Do not start the added work.*
- A sent one reads like *Waits on the customer's signature: Two added hose bibs. Do not start the added work.*

The added work is your **Description of change**. The words show no price.

A change order holds once one of its lines adds money. A credit alone holds nothing. A write-up from the field holds from the moment it is handed to Dispatch, before anyone prices it.

The line goes by itself when the change order is signed, declined, replaced or deleted. Nobody presses anything.

## After the customer signs

An accepted change order's money needs to land on a job.

When its bid has one job, the **This contract** strip reads *Signed and not on JP2231 yet*. Press {{button:blue|Put on job JP2231}}. A window says how many lines join the job and what the job price moves by. Confirm, and the change order is on that job. You search for nothing.

When the bid has no job yet, or has several, the strip's press reads {{button:blue|Put on job}}. It opens the window below.

A change order with no bid has no such press. On the accepted row or the detail page, you tap {{button:outline|Apply to job}}:

- **Add to an existing job**: the usual case. You search for the job. Any job the search finds will do. The job does not have to be one you made. The preview shows exactly what will happen. The preview shows how many lines join the job's Specific Work. The preview also shows the job total before → after, moved by the **net change**. Credits subtract. You tap **Apply to job** and the job's activity feed gets a note. The note reads *"Change order #52 applied — …"*, so the office sees the change in Pipeline and Job Detail. The note carries no amount, because the job's crew reads the job's notes. The amount is on the change order itself.
- **Create a new job**: for change-order work you want billed on its own job number. This choice works exactly like creating a job from an estimate. The lines carry over as Specific Work.
- ***Link only (no cost change)***: the quiet escape hatch for jobs already billed or tracked elsewhere. This choice connects the change order to the job without touching its numbers.

Applying is one-time: once a change order is linked to a job, the button becomes a link to that job.

A job can hold more than one change order. A job that was made from an estimate takes them too.

Putting a change order on a job tells the people on that job. Your notice then reads how many were told, such as *Told 3 on the job*. The people on the job are told once. People who heard when the customer signed are not told again. The job's Bill tab says who has seen it. See [the change orders on a job](#the-change-orders-on-a-job).

## Billing it

A change order on a job is not money yet. Its lines still have to go on a bill.

The **This contract** strip says where it stands. *On JP2231 and not billed yet* means no line is on a bill. Press {{button:blue|Bill it}}. The job opens on its **Bill** tab with the change order's lines already ticked. Make the bill there.

When only part of it is on a bill, the strip says how much. {{button:blue|Bill it}} ticks the lines that are left.

When the lines sit on a bill nobody sent, the press reads {{button:blue|Open bill 3}}. Send the bill from the job.

Once the bill goes out the strip reads *Billed on bill 3*. It adds *paid* when the customer has paid.

:::example A change order on its job, with no bill yet
**On JP2231** and not billed yet. {{button:blue|Bill it}}
:::

An older change order may say nothing about a bill. It went on its job before the app kept track.

## Keeping track

Change orders appear in the Estimates Pipeline and Ledger alongside estimates. The amber chip tells them apart. Statuses are the same: Draft → Sent → Accepted, or Declined.

The list has a **For** column. It names the bid and the job of each change order. Press the bid to open its list of change orders. Press the job to open the job.

A change order on no bid and no job reads *not on a bid yet*. Open it and press {{button:outline|Put it on a bid}}.

## The change orders on a job

Open a job and press the **Bill** tab. The job's change orders sit under its lines. The card is named **Change orders on this job**.

The card shows the same rows as Bids. Each row has its five bars and one press for the next step. **Needs you** comes first.

The card finds a change order three ways.

- It is on the job.
- It was written on the bid the job came from.
- It was made on the job with **Make change order**.

Above the lines the job adds up its price.

- **Contract** is the job total without the change orders on it.
- **Change orders on the job** is what you already put on the job.
- **Now** is the job total.
- **On the job, not billed yet** is in amber. It is part of **Now**, and no bill has gone out for it.
- **Signed, not on the job** is in amber. The customer signed it and no line carries it yet.
- **Waiting on the customer** is sent and not signed yet.

:::example The price of a job
**Contract** $184,500.00 · **Change orders on the job** +$6,240.00 · **Now** $190,740.00 · **Signed, not on the job** +$4,650.00
:::

A press on a row opens that change order in Estimates. The job saves and closes first. {{button:outline|Remind}} stays on the job.

A change order on the job says where its money stands. *Not billed yet* sits under **Needs you**.

1. Press {{button:blue|Bill it}} on the row. Nothing else opens.
2. The tab ticks the change order's lines and moves to the bill press.
3. A second change order can go on the same bill. Press {{button:blue|Bill it}} on its row too. Its lines are added to the ones already ticked.
4. Press **Bill the 1 picked** to make the bill. The number is how many lines are ticked.

A line you ticked by hand stays ticked when you press {{button:blue|Bill it}}.

:::example A change order on its job, on the job's own Bill tab
**CO 1** · On the job · not billed yet · {{button:blue|Bill it}}
:::

When the lines sit on a bill nobody sent, the press reads {{button:blue|Open bill 3}}. It moves to that bill lower on the tab.

Once the bill goes out the row reads *Billed* under **Done**. Its button still moves to the bill.

An older change order says nothing about a bill here either. It keeps *On the job* and has no press.

A line that came from a change order wears its number. On the Bill tab the line reads **CO 1** beside its money words. That tells you which lines **Bill it** ticked.

Under the line's words in **Line Items** the same number is a door. Press **CO 1 ›** to open that change order. The job saves and closes first.

The lines of an older change order wear no number.

### Who on the job has seen it

When the customer signs, the app tells the people on the job. The row then says who was told and who has seen it.

- The first line counts the people told and the people who pressed **I saw it**.
- Each person who has not pressed gets a line of their own.
- That line says why the notice may not have reached them.
- Press the call beside a name to dial that person. The call reads **Call** and their first name.

:::example A signed change order, under its row
Told **5** on this job at **2:13 PM**. **4** have seen it.
**Dana Whitlock** has not seen it, held for their hours · {{button:outline-blue|Call Dana}}
:::

*Held for their hours* means the change came outside that person's **Push me** hours. *No phone took the push* means none of their devices has notices on. *Not told, owes the job a paper* means the job is closed to them until they sign.

A row under **Done** opens by itself while someone has not seen its change. The office and the estimators read these lines. The crew's side is in [see what changed on my job](/help/see-what-changed-on-my-job).

{{button:outline|+ New change order}} opens the job's bid on **Change Order**. A job with no bid opens Estimates.

A job with no change order shows one folded line. Press it to see where to write the first.

A job we build as the GC can have change orders from its owner. They show under the card, in a group named **From the GC desk**.

1. Find a row under From the GC desk. It carries a {{chip:gray|GC desk}} chip.
2. Read where it stands and how many days it adds.
3. Press **GC desk ›** to open it on the GC desk. The job saves and closes first.

These rows add nothing to the job's price. Their price shows to the people who see the GC desk's money.

## Finding one from anywhere

The search at the top of the app finds a change order. Type **CO** and its number, such as **CO 315**. That number is the change order's own number in Estimates. Its row comes first.

You can type **CO** and a job or a bid instead, such as **CO BP648**. Every change order on that job or bid is listed. Each row says what changed and where it stands. Press one to open it.

## Reference

### An old estimate titled change order

One old estimate, #1, was *titled* "change order" before change orders had their own kind. That estimate carries a quiet dashed tag in the lists and on its detail page. The tag reads {{chip:gray|titled "change order" — an estimate, not a tracked change order}}. The old estimate follows the estimate rails and has no **Apply to job**. To track a change against a job, you start a **New change order**.

### The numbered guide

Drafts now carry a numbered guide. On a wide screen the guide sits to the left of the document. On a phone the guide is the pinned row of pills up top. The guide answers the two questions that matter: *what do I fill out* and *why can't I send yet*.

- Steps under **On the customer's copy** are the parts of the document itself, in the order the customer reads them. **Behind the scenes** holds Delivery, which the customer never sees. Delivery is who gets notified, the project link and internal notes.
- Each step shows where it stands. A green check means done. An amber dot with a short reason means the step wants attention. The reason reads like "no lines yet" or "email needed for the accept link". Or the step says "optional".
- You tap any step to jump straight to it. The send button under the guide tells you what's left, like *2 steps left: cost lines · delivery*. The button lights up when the draft is ready.
- The **Editing / Customer view** switch under the guide flips the page to the exact document your customer will see. That view is rendered by the same code as the signature page, live as you type. You switch back to Editing to change anything.
- A $0 document can still be sent, since schedule-only change orders are real. A $0 send asks you to confirm first.

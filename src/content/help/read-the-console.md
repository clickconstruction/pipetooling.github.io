---
title: read the Console
category: Office
roles: dev, master_technician
keywords: console, the console, chain, supply chain, flowchart, robots, people, what waits, backlog, waiting on a person, waiting on a robot, bands, steps, prospects to paid, hide the steps, show the steps, not read here yet, no count yet, ratio
where: /console
order: 130
---
**The Console** draws the company's work as one long chart, from Prospects to Paid. Each step of the chart has two sides. The left side says what waits on a robot. The right side says what waits on a person.

1. Open the Console. Press ⌘K or Ctrl+K and type *console*. The page's address is `/console`.
2. Press **Go to** under **People** to jump to the first step that needs someone. The group opens if it was closed. You can also read the chart from the top down. The work moves that way.
3. Find a step with a large number on its right side. That many things wait on a person there.
4. Press the step's press. The press opens the page where that work is done.

The Console is for the owner and devs. The page only reads. Nothing you press here changes the work.

## The bands

The chart has eight bands. A band is a dark bar with its steps under it.

- **Prospects** comes first. Prospects is the work we could win.
- **Market**, **Sales**, **Build**, **Bill** and **Collect** are the five steps of the Bridge.
- **Hires** and **Subs** are drawn with dashes. The two bands are side roads that bring people into Build.

A band's bar shows two totals. The first is what waits on robots in that band. The second is what waits on people.

The five Bridge bands show dollars a week, even when you hide their steps. Market shows what the requests are worth at past win rates. Sales shows work sold. Build shows work done. Bill shows bills sent. Collect shows payments received.

**Weekly pace unavailable** means the Bridge has no pace for that step yet. The Console leaves the amount out.

## A step's two sides

:::example One step of the Prospects band

**46** permits to skim. The oldest has waited 10 days. {{button:outline-blue|Skim permits ›}}

:::

- The large number is how many wait at the step.
- The words beside the number say what they are.
- The line under them says how long the oldest has waited.
- The bar sets this line against the fullest line on its side.
- The press is named for the page it opens.

A robot is anything that works with no person pressing. The digital twins are robots. So is the computer's own timed work.

## What a quiet side means

A side with no number says why in words.

- *Nothing here for a robot* means no robot does this step.
- *Nothing here for a person* means no person does this step.
- *Nothing waiting.* means the step was read and the line is empty.
- *No count yet* means the app does not count this line anywhere yet.
- *Not read here yet* means another page counts this line. The press still opens that page.
- *Reading…* means the count is on its way.

Today the Console reads the Prospects, Hires and Subs bands. The Console also reads two lines each of the Market and Build bands. The Sales and Collect bands have three lines read each. The Bill band has two. Eleven more lines are counted by the Bridge's own desks. A line above the chart says how many lines are read so far.

## The Market, Sales, Build and Collect lines

- **Price requests to chase** counts the price requests past the date asked for with nothing in.
- **Robot bids to audit** counts the robot bids you can judge now. The line also says how many robot questions wait on an answer.
- **GCs to call** counts the builders with a promised call that is due. A call is promised when someone picks a day to call again.
- **Papers waiting on a signature** counts the job contracts that are out and not signed. It is the number on **Waiting on a signature** under **Job contracts** in Documents, Agreements. **Open Agreements** opens that tab on those two chips. The line also says how many were sent 7 days ago or more.
- **Won jobs with no account** counts the won jobs that still need an account at a supply house. It is the number Bids, Job accounts shows with every trade picked. The line also says how many accounts are still to open.

- **Answers to chase** counts the submittals shared 3 days ago or more that nobody has opened. The line also says how long ago the oldest was shared.
- **Time cards to approve** counts the clock sessions that wait on approval. The line also says how many people they are from.
- **GCs waiting on this week's review** counts the GCs with bills out that nobody has certified this week. The line also says how many of the week's GCs are certified.
- **Bills held for a person** counts the supply-house bills that need a person. It is the number Materials, Supply houses gives. The Console reads it only while the Bill band is open.
- **Payments with no job** counts the bank payments with money still to set against a bill. The count follows your own bank filter.
- **Returned checks to answer** counts the open cases of a check that came back. The line also says how long the oldest has waited.
- **Releases owed** counts the lien releases to issue now that the money has landed. The line also says how many jobs they are on.

## The lines the Bridge's desks count

Eleven lines are numbers a desk on The Bridge already works out. The Console and that desk read the books the same way. A desk's rows are read only while its band is open.

- **Bids past their answer day** counts the bids out longer than their asker usually takes to answer. The line also says how many calls the Sales desk names this week.
- **Estimates sent with no answer** is the count on the Sales desk's row for the estimates.
- **Jobs with nobody on them** is the Build desk's Stalled count. These jobs had no field hours in 14 days.
- **Jobs waiting with a reason** is the Build desk's count of quiet jobs that someone marked as waiting.
- **Jobs with no percent** counts the open jobs with a contract and no percent. **Set the percents** opens the list.
- **Jobs with hours and no price** counts the Bill desk's leaks where a job has hours and no price.
- **Jobs with work not billed** counts the finished jobs with nothing billed. It also counts the jobs with a remainder behind a part bill.
- **Bills marked billed with no send on file** counts the hand-marked bills the Bill desk asks about.
- **Payers whose next move is a statement** counts the payers on the Collect desk's sheet who get a statement alone.
- **Payers to call** counts the payers on that sheet whose move is a call. A statement followed by a call counts here.
- **Broken promises** counts the bills past the day the payer named.

A count that could not be read says so. Press **Retry** above the chart to read the count again.

## The ratio under a step

Some steps have a small ratio under their name, such as *↓ 12:1*. Twelve go into that step for each one that goes on. The numbers are the ones on [Prospects](/prospects), on its Overview.

## Hide a band's steps

- Press a band's bar to hide its steps. The bar keeps its two totals.
- Press the bar again to show them.
- **Hide every band's steps** folds the whole chart to eight bars.
- **Show every band's steps** opens them all.

The page opens with every band open. Your device remembers the bands you hide.

## The three tiles

Three tiles sit above the chart.

- **Robots** adds up every line that waits on a robot.
- **People** adds up every line that waits on a person. The tile also says how many steps have someone waiting.

Each of the two tiles says how long its oldest has waited. Some lines do not say how long. When one of those has something waiting, the tile reads *Of the lines that say how long, the oldest has waited 12 days*. An older wait can stand on a line that does not say.

- **Where it is stuck** names the narrowest step and shows its weekly pace. Its band reads **The narrowest step** in white on red. Press [Open the Bridge](/bridge) to see the same step there.

## The other console

Bids has a page for running the robots. The app calls that page the *Robot console*. Type *robot console* in the search to open it.

---
title: let the robots shadow a bid
category: Bids & Estimating
roles: dev, master_technician, assistant, controller, estimator
keywords: robot, twin, shadow, plans link, drive, intake account, share, readiness, opt out, distance to office
where: /bids
---
Every plumbing bid you create gets a robot shadow estimate by default. A robot reads the plans, counts, prices and seals its number before yours goes out.

The robot starts within the hour. You never see its number until you send. The bid form tells you whether that will happen.

## Put the plans in the bid folder

Plans are always a Drive link, never an upload. The **Plans** block sits right under the project name. It walks you through four cards. You click {{button:outline|Open in Drive ↗}} to open the division bid folder. There is one folder each for plumbing, electrical and HVAC, the heating and cooling trade. The service type says which one opens. **Make a folder with this name** shows the name the office gives it, which is the project name. You copy it with {{button:outline|Copy name}}. You put the PDFs in that folder. Then you click {{button:blue|Find the folder}}. It looks the folder up by that name and fills the plans link in. You never copy a link. Plans that live somewhere else in Drive go in with {{button:outline|Paste a link instead}}.

## Read the line under it

1. With the link filled in, the line checks it as you go:
   - {{chip:green|Robots will shadow this bid within the hour}} shows with what it verified. That is folder shared, 3 PDFs, plumbing, miles and due date. Nothing more to do.
   - {{chip:yellow|Robots can’t open these plans yet}} means the robots cannot reach a pasted link. A link outside the bid folders is not shared with the robots’ Drive account. You click {{button:gray|Copy the robots’ address}}. You share the folder with that address as **Viewer** in Drive. Then you click {{button:gray|↻ Check again}}. A folder made inside the division bid folders never needs this.
   - {{chip:yellow|Robots don’t bid this division}} means robots estimate plumbing only. An electrical or HVAC bid is simply left alone.
2. A blank **Distance to Office** is filled in when you save, as long as the bid has an address. With no address the robot asks before pricing travel.

:::example Folders are fine
You don’t have to link the PDF itself. Link the job’s plans folder and the robots merge every PDF in it into one set.
:::

## Keep a bid away from the robots

You tick **Don’t let robots shadow this bid** under the line. The bid leaves the robot queue and the coverage count. The bid on the Bid Board then reads *Left to you. No robot is on this bid.* You untick it any time to put it back. You can also press **Let the robot back in** on that line. A sheet opens. Press {{button:blue|Let the robot back in}} there.

## Choose how the robot bids a test bid

A bid whose name starts with ZZ is a test bid. On a test bid the form shows three presses where the tick is. Their heading is **Robots on this bid**.

- {{button:outline|Beside me}} means you see the robot's work a step at a time, by checking it.
- {{button:outline|Blind}} means the robot bids alone to the end, as it does on every other bid.
- {{button:outline|Leave this one to me}} means no robot touches the bid.

A new test bid starts on **Beside me**. One line under the presses says what your choice means for the score. A bid you check is left out of the blind score.

The robot's sheet carries the same choice. It says the way in one line where **Leave this one to me** was. You press **Change** to open the three presses.

Every other bid keeps the tick for now. A dev turns **Live bids too** on from **Bids → 🤖 Robots → Console**, on the card named **Beside me**. The same card switches one person off without the rest.

## Check the robot's fixtures on a test bid

A test bid set **Beside me** shows the robot's side on **Counts**. It appears once the robot has found its fixtures. You do not wait for the robot to finish its bid.

The Dashboard tells you when they are ready. A line under **Needs you** names the bid and how many fixtures the robot found. Press **Check them** to open the bid on Counts. The line shows for bids where you are the estimator. It goes when you finish the check or send the bid.

:::example The line on the Dashboard, under Needs you

**The robot found 8 fixtures on ZZ Test Ridgeway medical office**

Check them to see them. About 3 minutes.

{{button:outline|Check them}}

:::

The first time, the box on Counts explains the check in three sentences. The words go once you have finished one check.

:::steps

1. Open the bid on **Counts**. The box named **The robot's fixtures** says how many it found. It also says about how long the check takes.
2. Press {{button:purple|Check the robot's fixtures}}. Each fixture is one row with the robot's count and its sheets.
3. Answer every row. Press {{button:outline|Right}} when the count is right.
4. Press {{button:outline|Wrong count}} when it is not. Type the right count and press Enter.
5. Press {{button:outline|Set aside}} for a fixture that is not ours. Pick why from the list.
6. Watch the bar fill. When every row has an answer the robot's fixtures open.

:::

Then you choose what comes into your own count. Press **Take into my count** to add the rows you called right or fixed. The press says how many it takes. A row you fixed comes in at your count. Press **Open the robot's fixtures** to see each row with its price and its plan text.

You can also write down a fixture the robot missed. Type its name and how many. This is kept for the robot. It adds nothing to your count.

A bid you check is left out of the blind score. The first press of **Check the robot's fixtures** is what counts as seeing them. One line says what share of its rows the robot had right before you looked.

## Watch it on the Bid Board

Find the robot’s status below the bid number in the Classic table, or below the name on a phone card. Nobody has to ask for a robot. The line answers two things in order. Has a robot picked the bid up? And if so, where is it?

- *No robot yet. The next round picks it up.* means the bid waits its turn.
- *No robot can start.* means something stops the robot, and the line names it. Press **See what it needs**. The sheet lists each gap with the fix. It offers {{button:gray|Copy intake address}} when the plans aren't shared. Every {{button:gray|Edit bid}} on it opens the form on the field that gap is fixed on. That field is Job Plans, the GC, the service type or the due date. The GC is the general contractor.
- *The robot has a question. It waits for your answer.* means the robot asked you something. Press **Answer it** and answer right there. When the robot says the wrong set is on the bid, that ask sits up with the gaps. It has {{button:gray|Edit bid}} beside it. You fix the plans link, then tap {{button:blue|★ Attached — rerun}}. That one tap answers the robot. It moves the bid to the front of the next robot batch.
- *Robot 2 picked it up at 9:02 AM.* means a robot is on the bid. The rest of the line names the step it is on.
- *Waits on you.* shows on a bid set **Beside me** once the robot has found its fixtures. Press **Check them to see them**. The bid opens on Counts, where the check is.
- *Blind. Sealed at 9:40 AM.* means the robot has its number. Nobody sees that number until you send.
- *Scored.* means you sent the bid and the robot's number was scored against yours. The line says how far off it was. Press **See it beside yours** to compare counts and pricing.
- *No robot can start. The robots bid plumbing only for now.* shows on a bid of another trade.
- *Left to you. No robot is on this bid.* means no robot touches it. Press **Let the robot back in**. A sheet opens with the press that puts the bid back.

Why can't you see the robot's number? The robot bids in secret and seals its price in an envelope. The envelope opens when you send. Close enough often enough earns it first drafts, the first pass at our bids.

A row of chips over the board counts the bids in each state. **Not picked up** says how many bids no robot has. Press a chip to see only those bids. Press it again to see every bid.

A sent or decided bid has no line. It wears a small robot mark beside its number, with a letter from A to X. Press the mark to read the grade.

## The robot waits for your check

On a test bid set **Beside me** the robot stops once it has found its fixtures. It measures no pipe and prices nothing until you have checked them.

The robot waits four hours. The line on the bid says when the wait ends.

:::example The Counts box while the robot waits

**Counts**

You: Started.

Robot: Found 8 fixtures at 9:14 AM. Check them to see them. The robot goes on without your check at 1:14 PM.

:::

When you finish the check, the robot goes on from it at its next round. It leaves out a fixture you set aside. It uses your count where you fixed one. It adds the fixtures you say it missed. It reads nothing else of yours.

The Counts box then reads *Went on from your check*, with the time.

If the wait runs out first, the robot goes on from its own fixtures. The Counts box reads *Went on without your check*. The check stays open to you. A check you finish then still teaches the robot. It no longer changes that bid.

A bid set **Blind** is never stopped. The robot bids it in one go.

## See where the robot is

Under the words, a bar of five parts shows the robot's run. The parts are Plans, Counts, Takeoff, Pricing and The number, left to right. A green part is done. A blue part is the step the robot is on now. An amber part is done and waits on your check. A grey part is not reached yet.

You press the words for the sheet. Six boxes stand at its top, one for each step of the bid. They are Plans, Counts, Takeoff, Labor, Pricing and The number. Each box says where you stand first. Under a dashed rule it says where the robot stands. No robot does Labor, and that box says so.

The top edge of a box has the colour of its part of the bar. The box to look at is outlined. On the Counts tab the robot pill beside the bid's name unfolds to the same six boxes.

:::example The Counts box on a test bid set Beside me

**Counts**

You: Started.

Robot: Found 8 fixtures at 9:14 AM. Check them to see them.

:::

When a step waits on you, the sheet offers {{button:blue|Check the robot’s fixtures}}. It says about how many minutes the check takes. The press opens the bid on Counts, where the check is.

Lower down, the sheet draws the robot's own seven steps as a bar. The lit step says what is inside it, like 12 of 31 sheets. Under the bar it says when the robot last spoke and which Mac it spoke from. Once ten runs have finished, it also says how long most bids take.

You press {{button:blue|Read the run}} to see every signal the robot sent on this bid, oldest first. You press {{button:gray|Leave this one to me}} to take the bid off the robots. The robot stops within five minutes and sets its copy aside.

After that the bid reads *Left to you. No robot is on this bid.* No robot touches it. You press **Let the robot back in** on the line, or the words, to open its sheet. You press {{button:blue|Let the robot back in}} there to put the bid back. The next round may claim it again. The tick **Don’t let robots shadow this bid** on the bid form gives the same line.

A sent bid shows the line too while a robot works on it. A round sometimes shadows a bid you already sent. You press the words to compare its counts and pricing with yours. The window says where the robot is. You press {{button:gray|Read the run}} there to see every signal the robot sent.

The first time you open the sheet, a short note says what the robot touches. The robot reads the plans and works on its own copy of the bid. It never edits your bid. It never sends anything to anyone. Its number stays sealed until you send yours.

If no robot has spoken on a bid for ten minutes, the line turns amber. It reads *The robot went quiet. Another round picks it up within ten minutes.* You do not need to do anything.

## Ask for it sooner

You open the robot's timeline from the icon and tap {{button:outline-blue|Front of the line next batch}}. The next batch takes that bid first. The sealed number shows up on your Dashboard as {{chip:blue|Robot bid}}. The score lands the moment you mark the bid sent. The envelope opens for you right then. See [review the robot's number when you send](?g=review-the-robots-number-when-you-send).

## The Robot Board: our bids, through the robots

**Bids → 🤖 Robots → Robot Board** is not a second board. It lists **our** bids in the same sections as the Bid Board. Those are Unsent / Working, Not yet won or lost, Won, Started and Lost. It adds a robot column:

- Before we send, the column shows the robot's line. It reads the same words and the same bar of five parts as the Bid Board. No number, ever. You press the words to open the robot's sheet. A sealed row names whose number it will score against. The words *practice teacher* mean the run is shown but never counts toward first drafts.
- A live bid the robot **can't start on** shows amber, like its icon on the Bid Board. The row says *No plans link*, *Plans aren't shared with the robots*, or *2 questions*. Under it sit the fix and one door. You click {{button:outline-blue|Paste the plans →}} to open Edit bid on the **Job Plans** field. You paste the link and save. Done. You click {{button:outline-blue|Share the plans →}} or {{button:outline-blue|Answer →}} to open the robot's needs sheet. That sheet has the intake address to copy and the robot's taps. Its {{button:gray|Edit bid}} buttons land on the field each gap is fixed on. The section header counts them: *7 need a person before a robot can start · five minutes each*. Every one you clear is a free practice run.
- After we send, the row shows the robot's number, ours, and the delta, the gap between them. The delta is green within 8%. The run is named, as *shadow b482*, *backtest R2* or *vs Nadia*. A bid the robots ran twice leads with the newest run. You tap **where the delta lives** under the project name for the split. The split is missed, added, counts and priced differently. It also shows the robot's own note on what it was least sure of.
- A bid you marked sent **without a value** shows {{chip:gray|sealed}} with *no bid value on record*. It has an {{button:outline-blue|Add bid value →}} door. The robot's number scores the moment the value is on the record.
- Doors on the row: {{button:outline-blue|Review now}} opens the envelope while the audit waits. The other doors are {{button:gray|Open audit}}, {{button:gray|Compare}} for counts and pricing, and {{button:gray|Robot status}} on a live row. {{button:gray|Robot bid b418}} opens the robot's own copy.

The strip under the ***Robot Board · Audits · Robot scoreboard*** bar is the program in six plain numbers. They are bids with a robot run, live plumbing bids shadowed, and sealed numbers waiting on you to send. Then bids that need something from a person, audits waiting, and kinds of job that have earned first drafts. It heads every lens in the group. A lens is one of the views under Bids → 🤖 Robots. Each tile opens the lens that works it. *audits waiting* opens Audits, and *kinds of job* opens the Robot scoreboard.

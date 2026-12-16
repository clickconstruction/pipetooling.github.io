---
name: "Check-ins: the office looks in on every teammate every day, and a leader can turn that up on one person"
number: 476
group: gated
status: asked 2026-12-02 by the owner, with an email a leader sent the office · what the app has today read in the code the same day · widened the same day to a standing daily round · the mock-up drawn to six picks and shown before any build · nothing built · calls 7 and 8 answered the same day, each at its pick · calls 1 to 6 stay open until the owner has seen it · 2026-12-16: calls 1 to 6 accepted at their picks, subject to a look at the mock-up
summary: >
  A leader who is away wrote to three office people. He wants each of them to call the one field
  lead carrying the field, two or three times a day, and to answer that they got it. The owner
  asked how the app could carry this, then widened it: other companies check in on each of
  their teammates every day, inside their working hours, and this should be a standing part of
  the office's day. So the design is one round. Each work day the office reaches every teammate
  who is working, once. The app shares the round out, so a teammate hears from one person. A
  teammate can answer first with one press. A leader can turn the round up on one person for a
  stretch of days, which is the email. The mock-up is drawn to the session's six picks.
next: The person looks at the mock-up. If nothing on it changes a pick, the build starts at step 1.
ask: owner · look · Look at the mock-up. Does anything on it change one of the six picks?
size: L as a train of six (M · S · S · S · M · S), not started
blocker: The look at the mock-up. Calls 1 to 6 are accepted at their picks on that condition.
opinion: build, after the owner has seen the mock-up — the round is the thing to build first, and the leader's heavier ask is then a setting on it
---

# Check-ins: a leader's standing ask to look in on a teammate (#476)

**Answered · 2026-12-16.** Calls 1 to 6 are accepted at their picks, after a look at the mock-up, on the word of the person at the keyboard on 2026-12-16, *All as recommended*, to the decision list of that day. The look has not been made yet.

The mock-up is beside this file: `mockup.html`. Every name on it is made up. The same page, published private for the owner to look at before any build — https://claude.ai/artifact/SAM3bVrZBCUD2Jff16w9Gg

## The ask

The owner, 2026-12-02, with an email the office had just been sent:

- *the office staff just got this email from the leader, how could we support this in the app? what would we need to add?*

The email, in this card's words and with no name. A leader is working out of state for a while. He tells three office people that he wants everybody checking in on the one field lead who is carrying the field at home. Each of them is to call him at least two or three times a day. They ask whether he needs anything, or they only offer support, so that he does not feel alone under a large load. The leader says it bears on the year's collections. He asks each of the three to answer that they got it, and to say what they will do.

The owner again the same day, having read the first answer and its six calls:

- *thinking more about the email, I know other companies that make sure to check in on each of their teammates evey day ideally during their working hours, perhaps we should add this as a perminate feature to the office*
- *assuming we take your picks on the above, show me a mockup of what we would build before we build anything*

So the card is wider than the email. The office checks in on each teammate every day, and the leader's ask about one person is a heavier setting on that. The mock-up comes before any build. *Assuming* is the owner's word, so calls 1 to 6 below are not decided.

The owner once more the same day, on the two calls that came with the daily round:

- *C7 C8 yes*

So calls 7 and 8 are decided, each at its pick.

## What it asks of an app

1. A standing ask from a leader to named people, about one teammate, for a stretch of days, with a count a day.
2. Each person says got it, and what they will do.
3. Each check-in is logged in one press: who, when, by call or text, what he needs.
4. A need he names becomes something with an owner, and it gets closed.
5. The leader sees a day at a time from afar: who checked in, how often, what is open.
6. A nudge to a person who has not yet today.
7. The field lead's side. Three people at three calls is nine calls a day on a man who is working.
8. Since the owner widened it: every teammate who is working is reached once a day, inside their own hours, and a person who is off or on leave is left alone.

## What the office can do this afternoon, with no change

Read in the code on `main`, 2026-12-02.

- **The ask.** In the top bar press **＋ Task**. Under **For** pick the three office people. Under **When** press **Repeats** and pick the work days. Under **Add** press **Remind** and set a time, then **+ Done when…** and write one line a call: *Morning call*, *Midday call*, *Afternoon call*. Press the blue send button. Each person gets the task every work day on Checklist → Today and in My Inbox on the Dashboard, with a push at the reminder time.
- **Got it, and each check-in.** The person writes a note on that task and tags the leader in it, which sends him a push. After a call they tick that call's line, and press **Mark done** when the day's lines are ticked.
- **A need.** **＋ Task** again, to whoever owns it, with **Due by**. The field lead can also ask by himself: **Task Dispatch**, then **Send to Dispatch**.
- **The leader from afar.** Checklist → **Review** shows **To sign off** and **Outstanding by person**, and **Manage** shows the tasks he gave. A call or a text to the lead through the company phone line also shows on Messages under **Our team**.

The guides: `give-someone-a-task`, `schedule-a-task-or-make-it-repeat`, `tag-a-teammate-in-a-task-note`, `review-my-teams-completed-tasks`, `find-every-message-with-a-person-in-one-place`.

## What that cannot do

| The ask needs | Today | Where it was read |
|---|---|---|
| A count a day, each at its own time | A task repeats by weekday or after it is done, with one reminder time | `checklist_items.repeat_type` and `reminder_time`, `send-scheduled-reminders` |
| Who the ask is about | A task carries a job or a message thread, never a person it is about | `checklist_items` |
| Got it from each person, and who has not | No read receipt and no standing instruction exists. The nearest is a tagged note | `task_note_tags`, `notify-note-tag` |
| A log of who reached him, when and how | A ticked line says done and not how. Messages keeps calls and texts on the company line only, with no count by person and day | `checklist_instance_events`, `src/pages/Messages.tsx` |
| The leader's page of one day | Review lists tasks by person. The Day book reads records and says itself that calls leave none | `ChecklistManageTab.tsx`, `PeopleDayBookTab.tsx` |
| One press for the field lead | He can send a request to Dispatch. No press says all is well | `DispatchTaskModal.tsx`, `TaskStuckSheet.tsx` |

Two places it must not go. People → HR is for devs alone and the person an entry is about cannot read it, so a check-in there would be hidden from everyone it is for. The Bridge is the money page.

## The plan

Drawn in `mockup.html`, section by section. Smallest order that stands up by itself first. Each step is one pull request with its release note, its fragment and its guide. Nothing is started.

1. **Today's round (M).** Everyone working today, dealt out evenly to the office people, on a computer and on a phone. A row says who looks in on the teammate, inside what hours, and whether they have been reached. A person who is off, on leave or not started is not asked after. One migration: the round's rows and its log. Where a teammate's working hours are read from (the schedule, the salaried workday or the clock) is not walked in the code yet.
2. **The one-press log, and a need with an owner (S).** How the teammate was reached, and *Needs nothing* or a need. A need becomes a task for its owner with **Due by**.
3. **The teammate's own press (S).** **All good, nothing needed** or **I need something** on their phone. Either one counts as the day's check-in, and the office person is told there is no need to ring.
4. **The leader's page of a day (S).** Who was reached, who answered first, who was tried, what people need and who owns it.
5. **The heavier ask (M).** On one teammate: who is asked, from a day until a day, a count a day, the leader's words. The app spreads the times. Each asked person says got it and what they will do, and the leader sees who has not.
6. **The reminders (S).** One to the office person when a teammate's hours are half gone and they are not reached, and one more an hour after a try with no answer.

Later, and not in this train: a call or a text on the company phone line fills the log by itself. The app already knows a roster number as a teammate.

## The calls

Calls 7 and 8 are decided. Calls 1 to 6 are open. The owner asked to see the mock-up drawn to the picks first, and each pick is marked on it with a chip. The first choice on each line is the pick.

1. **What is counted.** Contact, so a teammate's own *all good* counts and stands in for a call · or calls alone. The aim is that nobody feels alone, and a count of calls can work against it.
2. **Who calls whom, and when.** The app shares the round out and spreads the times, so a teammate hears from one person, and under a heavier ask about every ninety minutes · or each office person picks their own.
3. **Does the teammate see it?** Yes, in the same words, with who is looking in today · or the office alone sees it.
4. **Where the log lives.** With the round. It is never on a person's HR file and never a ranking of the office · or it is kept on the file.
5. **A missed check-in.** One more reminder to that office person an hour later, and the leader sees it on the page · or the leader is told at once.
6. **Who may set a heavier ask.** Dev, master technician, assistant and controller, the roles that sign off tasks today · or anyone who can send a task.

Two more, new with the daily round. The owner answered both on 2026-12-02: "C7 C8 yes". Each stands at its pick, the first choice on its line.

7. **Who is on the round.** *Answered: the pick.* Everyone on the roster who works that day, the office included, and no subcontractor · or the field alone.
8. **Who does the round.** *Answered: the pick.* The office roles, assistant and controller, with a dev able to add a person · or named people only.

## What this card leaves alone

- Recording a call, or reading what was said on one.
- Calls from a personal phone. The app cannot see them, so the log is a press.
- People → HR, pay and hours.

## How to verify

On ZZ Test accounts only, and nothing leaves the building.

- With three ZZ Test teammates working and one marked off, today's round lists the three, dealt to the ZZ Test office accounts, and the fourth as not on the round.
- A check-in is logged with a need. The need is a task for its owner, and the leader's page shows it open, then closed when it is marked done.
- A ZZ Test teammate presses **All good, nothing needed**. Their row reads as answered first, and their office person gets no reminder.
- A heavier ask on one ZZ Test teammate, two a day from two people for two days. Each of the two sees it at the top of the Dashboard with their own times, one says got it with a line, and the leader's page shows the line and **Ask again** beside the other.
- A reader who is not in the office, and is not the teammate, sees nothing of the round.

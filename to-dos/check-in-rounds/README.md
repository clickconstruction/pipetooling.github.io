---
name: "Check-ins: a leader's standing ask to look in on a teammate, answered, logged in one press and seen from afar"
number: 476
group: gated
status: asked 2026-12-02 by the owner, with an email a leader sent the office · what the app has today read in the code the same day · the card and the mock-up written · nothing built · six calls open
summary: >
  A leader who is away for a while wrote to three office people. He wants each of them to call
  the one field lead carrying the field, two or three times a day, to ask what he needs or only
  to keep him company. He asked each of them to answer that they got it and say what they will
  do. The owner asked how the app could carry this. A repeating task carries a rough version
  today with no change. What is missing is small: an ask that names who it is about and how
  often, a got-it with a plan, a one-press log, a need that becomes a task with an owner, a page
  of the day for the leader, and one press for the field lead himself. That last one matters
  most: nine calls a day land on a man who is working.
next: The owner makes the six calls, the first one first. Then step 1, the ask as a kind of task.
ask: owner · decide · Is a check-in counted when the teammate presses all good by himself, or only when someone calls him?
size: M as a train of five (S · S · M · S · S), not started
blocker: The six calls. The first decides what the whole thing counts.
opinion: build, after the first call — the task tables, the reminders and the push carry most of it already, and the lead's own press is what serves the aim
---

# Check-ins: a leader's standing ask to look in on a teammate (#476)

The mock-up is beside this file: `mockup.html`. Every name on it is made up.

## The ask

The owner, 2026-12-02, with an email the office had just been sent:

- *the office staff just got this email from the leader, how could we support this in the app? what would we need to add?*

The email, in this card's words and with no name. A leader is working out of state for a while. He tells three office people that he wants everybody checking in on the one field lead who is carrying the field at home. Each of them is to call him at least two or three times a day. They ask whether he needs anything, or they only offer support, so that he does not feel alone under a large load. The leader says it bears on the year's collections. He asks each of the three to answer that they got it, and to say what they will do.

## What it asks of an app

1. A standing ask from a leader to named people, about one teammate, for a stretch of days, with a count a day.
2. Each person says got it, and what they will do.
3. Each check-in is logged in one press: who, when, by call or text, what he needs.
4. A need he names becomes something with an owner, and it gets closed.
5. The leader sees a day at a time from afar: who checked in, how often, what is open.
6. A nudge to a person who has not yet today.
7. The field lead's side. Three people at three calls is nine calls a day on a man who is working.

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

Smallest first. Each step is one pull request with its release note, its fragment and its guide.

1. **The ask, as a kind of task (S).** A check-in ask names who it is about, who is asked, the first and last day and a count a day. The app gives each asked person their own times, spread over the day, and a reminder at each. It rides the task tables and the reminder that runs every fifteen minutes. One migration: the person a task is about, and more than one time a day.
2. **Got it, and what I will do (S).** The ask sits at the top of the Dashboard until it is answered. The leader sees each answer beside the name, and **Ask again** beside a name with none.
3. **The one-press log, and a need with an owner (M).** At their time a person presses how they reached him and whether he needs anything. A need becomes a task for its owner with **Due by**, tied to the ask.
4. **The leader's page of a day (S).** Who checked in, when and how, what he needs and who owns it, a day at a time, with **End the ask early**.
5. **The field lead's own press (S).** **All good, nothing needed** or **I need something** on his phone. Either one counts as the next check-in, and that caller is told there is no need to ring.

Later, and not in this train: a call or a text to him on the company phone line fills the log by itself. The app already knows a roster number as a teammate.

## The calls

None is decided. The first pick on each line is the pick of the session that wrote the card.

1. **What is counted.** Contact, so the lead's own *all good* counts and stands in for the next call · or calls alone. The aim in the email is that he does not feel alone, and a count of calls can work against it.
2. **Nine calls a day.** The app spreads them, each person at their own times · or each person picks their own.
3. **Does the lead see the ask?** Yes, in the same words, with who is looking in · or the office alone sees it.
4. **Where the log lives.** With the ask, and it ends with the ask. It is never on a person's HR file and never a ranking of the three · or it is kept on the file.
5. **A missed check-in.** One more reminder to that person an hour later, and the leader sees it on his page · or the leader is told at once.
6. **Who may send such an ask.** The roles that sign off tasks today: dev, master technician, assistant and controller · or anyone who can send a task.

## What this card leaves alone

- Recording a call, or reading what was said on one.
- Calls from a personal phone. The app cannot see them, so the log is a press.
- People → HR, pay and hours.

## How to verify

On ZZ Test accounts only, and nothing leaves the building.

- A ZZ Test leader sends an ask about one ZZ Test person to two others, two a day, for two days. Each of the two sees it at the top of the Dashboard with their own times.
- One answers got it with a line. The leader's page shows the line, and **Ask again** beside the other.
- A check-in is logged with a need. The need is a task for its owner, and the page shows it open, then closed when it is marked done.
- The ZZ Test person presses **All good, nothing needed**. The next check-in reads as answered first, and its caller gets no reminder.
- A reader who is none of these sees nothing of the ask.

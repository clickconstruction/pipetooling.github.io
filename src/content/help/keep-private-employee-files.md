---
title: keep private employee files
category: Office
roles: dev
keywords: hr, employee file, personnel, summary, narrative, raw entries, append only, people, notes
order: 46
---
People → HR keeps a private file on each person. Only devs can see this tab.

The files cover employees, helpers, subs, and office alike. Nothing in **People → HR** is ever visible to any other role.

Each person's file has three layers:

- **Summary** is the one-page read: trajectory, reliability, pay, watch items. The agent maintains it. You can edit it too.
- **Narrative** is the chronological story of their time with the company. The agent maintains it too. You can edit it as well.
- **Raw entries** are the dated facts everything else is built from. You add them on the **Timeline**.

## Add what happened

1. Open **People → HR** and pick the person. The dot next to each name tells you the file's state. {{chip:green|●}} means the summary is current. {{chip:yellow|●}} means entries are newer than the summary. {{chip:gray|●}} means no file yet. On a phone each name is a line tall enough to tap. Its count of entries is said in words under it.
2. On the **Timeline**, press {{button:blue|+ Add entry}}. Set **the day it happened**. Use today's date only when it happened today. Pick a source: Conversation, Payroll event, Incident, Review, Milestone, Job event, or Field report. Then write the fact.
3. Tap {{button:blue|Add entry}}.

:::example Good entry
"Sit-down about a fall raise and the path to Leader hours — agreed to revisit both at the November review." Dated the day of the conversation, source **Review**.
:::

Stick to facts with dates. If it is an impression, say whose: "my read after the call was…".

Did you open another person's file before you pressed **Add entry**? Your words stay with the person you typed them on. The other file opens with an empty entry and says where your words are kept. Go back to the first person and the entry is open again. Leaving the HR tab drops an entry that was not added.

Write N§16 in an entry to point at section 16 of the narrative. On the Timeline it becomes a press that opens the narrative there. In the narrative's Jump to list, a cited section shows how many entries cite it. Press the count to see them.

## Send a link to one file

Open the person's file. The address names that person while the file is open. Copy the address and send it. The link opens the same file for another dev. A link to someone you cannot see opens the list. A line above it says the link matched no one.

## Entries can't be edited or deleted

That is deliberate. The raw log is trustworthy because nothing in it can be quietly rewritten. Made a mistake? You add a new entry that corrects the old one.

## Correct an entry

1. Find the entry on the **Timeline**.
2. Press *Correct this entry…* on its line. The entry box opens with that entry picked.
3. Leave the pick on *corrects* when the old entry is wrong. Change it to *completes* when the old entry is right and you are adding to it.
4. Write what is true. Set the day it happened.
5. Press {{button:blue|Add entry}}.

The old entry stays as it was written. Its line now shows *Corrected* with the day of the new entry. Press that chip to open the new entry. The new entry shows what it corrects.

A piece of evidence is corrected the same way. Its line carries *Correct this record…*.

Picked the wrong entry? Press ✕ beside the link on the new entry. Say why the link comes off. The link is taken off and kept on the record with your reason.

In the narrative's Jump to list, a count turns amber when an entry that cites the section was corrected since. Read the section again before you rely on it.

## See when a section last changed

A summary or a narrative is rewritten one section at a time. The date on the document says only that something moved.

1. Open **Documents** on the person's file.
2. Press *When each section last changed* under the summary or the narrative.

Each section shows the day it took the words it has now. It also shows how many entries were written since that day.

An amber count means one of those entries cites the section. Read that section again before you rely on it.

Some sections read *not changed since before* a day. Those words are older than the earliest version the file kept.

## See what someone signed

The strip at the top of the file counts their papers. {{chip:green|1 paper signed}} counts the papers they signed in the app. {{chip:yellow|3 papers owed}} counts the papers made for them and never sent.

1. Press {{chip:green|1 paper signed}}. The Timeline narrows to their papers.
2. Find the line that reads {{chip:gray|signed}}. The line names the paper and who signed it. Under it the line says how it was signed and when the office recorded it.
3. Press **Open the signed record ›** on the line. The signed record opens on People → Contracts with the agreement's words and the signing's facts.

Press the chip again to see the whole record. Every chip on the strip works the same way. {{chip:green|4 licenses on file}} narrows the Timeline to the licenses.

Their hours statements are on the Timeline too. Each line names the statement's number and its job. The chip says where it stands. {{chip:gray|hours statement · printed, not signed back}} means the paper went out and never came back. {{chip:gray|hours statement · signed back}} means it did. Press **Open the signed record ›** on a signed one. Press **Open the job ›** on the rest and find the sheet under Documents. {{chip:yellow|1 hours statement not signed back}} on the strip narrows the Timeline to them.

An agent reads the same list through the dev seat. The reply to get_person_file carries signed_papers with each paper, its day and its door. The reply carries hours_statements too, each with where it stands.

## Open a matter on a person

A matter is the analysis for counsel, kept apart from the record. The matter holds the narrative for the firm and the documents with what each one shows. The matter also holds the timeline of planned steps and recorded events. The Legal desk's matters stand on a customer who owes. This one stands on the person.

1. Open the person's file and go to **Matter**. Only a dev sees this view.
2. Press {{button:outline|Open a matter…}}. The matter stands on the person from then on. A {{chip:gray|Matter · Under review}} chip joins the top row of the file. Press the chip to come back here.
3. Write the narrative under **Narrative** and press {{button:blue|Save}}. Put each paper on **Evidence** with one line on what it shows. Plan a step or record what happened on **Timeline**.

Nothing on a matter reaches a law firm until the matter is released. The account tabs of the Legal desk do not appear here. There is no bill and no lien paper on a person.

## Keep a piece of evidence

A piece of evidence is a record on the person's file. The record holds the day it is about, a title, a memo on what it shows, and its files.

1. Open the person's file and go to **Evidence**. Press {{button:outline|Add evidence}}.
2. Set the day it is about. Give it a title. Write the memo: what it shows and why it matters.
3. Press {{button:outline|+ Pick files}} for a photo, a PDF, an email or a screenshot. Each file is under 10 MB. Photos shrink on the way in.
4. Press {{button:blue|Keep the evidence}}. The files are kept on the file and filed in Drive under People, the person, the day and the title.

A file over 10 MB, or one already in Drive, is linked instead. Put the file in the person's Drive folder. Then type its name under **Or a file already in Drive** and paste the Drive link. Press {{button:outline|+ Add the link}}. The link joins the list and the record counts it as in Drive. The chip reads *in Drive, linked* and opens the file.

Evidence is never edited or deleted. A mistake is corrected by a new record that says so.

Tick **Counsel-only** for a record the firm alone should hold. The record stays in the app only. The record is never filed in Drive. Devs can read it, and so can the dev seat their agents use. The HR agent's key cannot read it. The record wears a lock chip, and the Evidence tab gains a Counsel-only filter.

## Evidence numbers

The file numbers each piece of evidence when you add it. The number reads like *Ev #41*. Two people adding evidence at once get two different numbers.

Write *Ev #41* in an entry to point at that piece of evidence. On the Timeline it becomes a press that opens the record.

Older evidence keeps the number typed into its title. The **Evidence** view tells you when records have no number from the file yet.

1. Open **Evidence**.
2. Press *See what numbering would do*. Nothing changes yet.
3. Read the list. A record takes the number in its title only when no other record carries that number.
4. Press the button that starts with *Number*.

Two records with the same number are listed and left alone. A number with a letter is left alone too. You decide those yourself.

## Keep a case's open items and log

1. Open the **Case** view.
2. Press {{button:blue|+ Add an item}}. Say what the item is and who has it.
3. Press {{button:blue|Add the item}}. The file gives the item its number.

Press *Close…* on an item when it is finished. Pick *Done* or *Dropped* and say why. Press *Hand over…* to change who has it.

Every change to an item writes a line on the log. You can add a line of your own under **Log**.

Does the item already have a number that people use? Type it in the number box. The file refuses a number that is taken.

## Record what someone was, employee or subcontractor

A person's roster row says what they are today. The row does not say what they were last spring. The file keeps that as stretches, one at a time.

1. Open the person's file.
2. Press the standing on the strip of facts at the top. The press reads *Standing…* when nothing is on file. The press reads *Standing not read* when the app could not read the standing, and the window says why.
3. Press {{button:blue|Record a stretch…}}. Pick employee or subcontractor and set the first day.
4. Say where the fact comes from. Name the paper or the pay run under *Which one*.
5. Read the line under the form. It says how many lines the stretch adds to the person's Timeline.
6. Press {{button:blue|Record the stretch}}.

The strip then reads the standing, like *Subcontractor · since Mar 3, 2025 · still engaged*.

The top of the window answers for today. It reads what the person is and since when, a fact a line. Does no stretch cover today? The window says so. It then names the stretch that ended last.

The window lists each stretch on file, the newest first. Each one reads a fact a line. You see what the person was, the first day, the last day and where the fact comes from.

Did the person move from one to the other? Press {{button:blue|Change to employee…}} and set the day. The running stretch ends the day before. The new one starts on that day.

Press *End the stretch…* when someone leaves. Set their last day.

Each change shows on the **Timeline** under *Employment*, on the day it took hold. A stretch shows on its first day. A stretch with a last day shows on that day too.

A stretch is never deleted. Was one recorded by mistake? Press *Take it off…* and say why. The stretch leaves the file and its reason is kept.

Two stretches can never share a day. The file refuses days that overlap one already on file.

## See what an agent is waiting on you for

An agent can keep a plan on a person's file and wait for your yes. The plan is not written until you say so.

1. Open **People**, then **HR**.
2. Look for *Waiting on you* at the top. The list shows when a plan is waiting, or when one stopped matching this week.

Each row names the person and what the plan is about. It shows how long the plan has waited and who kept it. The grey box says in words what the plan would write.

To say yes, tell the agent in a session to apply it. The agent checks the plan against the file again first. A plan that no longer fits is not written.

A row marked *no longer matches* was not written. The file changed after the plan was made. The agent plans again.

The list holds 200 waiting plans, the oldest first. When more wait, a line under the list says how many.

With a person's file open, the list is that person's alone. A line under the list names each other person a plan waits on. Press a name to open that file.

When the app cannot read the list, a line says so with the reason. Press **Read it again**.

Open a person's file to see only that person's plans.

## Name a theme to look for

A long record is read by pattern, not by date. A theme is a plain name for one pattern. Dishonesty is a theme. Interference with the business is a theme.

Open Settings and pick People & teams. Find Themes on the record. Press {{button:outline|+ Add a theme}}. Give the theme a name. Write one line on what counts. Add counsel's words when the firm has some. Press {{button:blue|Add the theme}}.

Each theme shows how many things carry it. The line under it says how each mark proves the theme. A mark proves it by a document, by their own words, firsthand or relayed.

Press Edit to change the words in place. Press Retire when a theme is no longer useful. A retired theme keeps every mark made under it. Press Bring back to use it again.

:::example A theme the office keeps

Dishonesty. What counts: a statement the record shows to be untrue. Counsel's words: breach of the duty of loyalty.

:::

## Mark a theme on the record

A mark says one entry or one piece of evidence shows a theme. Every composer on the file has the same Themes strip. Press a theme to pick it. Say why it fits in a few words. Press how it proves the theme. The four grades are a document, their own words, a firsthand account and a relayed account.

Open Timeline. Press {{button:outline|+ theme}} under a line to mark one that stands already. Tick several lines to mark them at once. The bar at the bottom names the count. Press {{button:blue|Mark 3 lines}} and every ticked line carries the theme.

The Themes row above the line shows each theme with its count. Press a theme and the line shows only what carries it. Press ✕ on a mark to take it off. Give the reason. The mark stays on the record with that reason.

The agent can propose a mark. A proposed mark is drawn dashed. Press Keep to make it yours.

A matter carries the same strip. Record what happened and a paper waiting to be saved both show it. The marks read as chips on the matter's Timeline and Evidence.

:::example A mark on an entry

Entry: a trip taken after three refusals by phone that week. Theme: company money without say-so. Why it fits: refused three times, went anyway. Proves it by: a firsthand account.

:::

## Read the record by theme

A large record is worked one theme at a time. Open the By theme view beside Timeline, Evidence and Documents. Press a theme. The page holds only the items that carry it, oldest first. The counts at the top are what you tell counsel. Press strongest first to read the documents before the accounts. Press a grade under Show to narrow the list.

Press any item to open it in a window over the list. The window shows the whole entry or memo, its files and every theme on it. Press Next to move through the theme. Press Escape to close. The list is where you left it.

Press {{button:outline|Print this theme}} for paper. Press {{button:outline|Copy as a list for counsel}} to put the same words on the clipboard. The theme you picked sits in the address. Send the link and it opens the same view.

A matter reads by theme too. Open **By theme** on the Legal desk or on the person's **Matter** view. The items are the matter's papers and events. Press a paper in the window to open it. Press {{button:outline|Open on the matter ›}} to land on its row.

## Edit the summary or the narrative

The agent writes these two documents. You can change them too.

1. Open the person's file and go to **Documents**. The summary sits above the narrative. From the People list, the ⋯ menu on a person has **Open their HR file**.
2. Press {{button:outline|Edit the summary}} or {{button:outline|Edit the narrative}}. The text opens in a box, in markdown.
3. Change the words. The line under the box says what Save will do. Open **How it will read** to see it drawn.
4. Press {{button:blue|Save the narrative}} or {{button:blue|Save the summary}}. The prior version stays in the file's history.

Save is refused when someone saved the document after you opened it. The agent can do that from its seat. Copy your words, press {{button:outline|Cancel}}, open it again and bring them over.

A file with no summary yet shows {{button:outline|Write the summary}} instead. The agent can still build one from the line.

## Keep a named document

A file can hold other documents beside the summary and the narrative. A long account, a memo for counsel, a guide. Each has a title and its own history of prior versions.

1. Open the person's file and go to **Documents**. The named documents sit under the two the agent keeps.
2. Press {{button:outline|Write it}} to type one. Press {{button:outline|From a file (.md or .txt)}} to pick a file off your desk. Press {{button:outline|Paste text}} to paste one in.
3. Give it a title. From a file proposes one from the file's name. Tick **Counsel-only** for a document that never leaves the circle.
4. Press {{button:blue|Add the document}}. It opens on the file.

Press {{button:outline|Open}} on a document to read it. Long ones have a **Jump to** list of their sections. Press {{button:outline|Edit the document}} to change it. Save works as it does for the summary. Press {{button:outline|Copy as text}} to put the whole text on the clipboard. A document with a draft note at its top also shows {{button:outline|Copy the draft letter}}. A document with a section headed INTERNAL shows {{button:outline|Copy the letter}}. That press copies only the part to send, as plain text for an email. Read [copy a letter into an email](/help/review-a-collections-account-before-it-goes-to-your-attorney#copy-a-letter-into-an-email) for what the copy leaves out. A counsel-only document has no copy press.

To set a named document aside, open it and press {{button:outline|Archive…}}. Press {{button:outline|Cancel}} to leave it in place. Press {{button:outline|Archive}} to move it out of the active count. Its history and links stay with it.

Open **Archived** and press {{button:outline|Open}} to read it. Press {{button:outline|Restore}} to put it back before you edit it. Wait for the change to finish before editing. If the saved version changes while you edit, your draft stays visible and Save turns off. Press {{button:outline|Cancel}} to discard your edits.

A file picked off your desk is read in your browser. Nothing leaves it until you press Add. The agent can change a named document too, one section at a time.

A transcript can name the recording it transcribes. Open the document and press {{button:outline|Transcribes…}}. Pick the evidence record from the list. The header then shows the record's title, its day and the start of its file's hash. Press it to open the record. The audio's chip sits beside it. The record's row on **Evidence** and its line on the **Timeline** show {{chip:gray|Transcript on file ›}}. Press it to open the document. A counsel-only record's transcript must be counsel-only too. The app says so and ties nothing.

## Keeping the summary fresh

When you add entries, the summary falls behind. The person's dot turns amber. The Documents view shows how many entries it has not covered. You ask the agent to bring the file current. It rewrites the summary and extends the narrative from the raw entries.

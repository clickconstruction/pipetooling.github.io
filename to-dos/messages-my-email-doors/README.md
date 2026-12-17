---
name: "Messages → My email: a door on the job and the bid, where the person already works, and the Sent side with no press"
number: 263
group: close
status: proposed 2026-11-04 from Grace's review of #230 · the owner answered 2026-11-08 (calls 1, 2 and 5 yes, now; call 3 no) · SHIPPED 2026-11-08/09 as three PRs — PR A #7374 (call 1, v2.6730), PR B #7384 (call 2, v2.6751, its migration pushed 2026-11-09 right after the merge, gmail-mine deployed), PR C #7377 (call 5, v2.6747, gmail-mine redeployed) — each walked on the dev server as far as the dev's seat allows; the live reads and the live send are Grace's · 2026-12-15 draft codex/sent-job-guard — Automatic Sent filing skips a recipient with multiple open jobs, even with a star. Synthetic checks only. Live verification remains open.
summary: >
  My email (#230) shipped 2026-11-01 as a tab on Messages, the person's own Inbox and Sent with one
  press to tag a conversation onto a job. Four days on, the usage ledger shows no office member on
  the company Workspace has opened the tab, and email_tag_threads holds no row. The people who
  would tag live elsewhere: Taunya on Jobs → Stages, Schedule and the Dashboard, Wendi and Grace on
  the Bid Board. The tab is a place to go, with no door from where they are and, by the owner's own
  call, no count anywhere. Two things would make it better. First, a line on the job window and on
  the bid, read from the person's own Gmail when the window opens and kept nowhere, naming the
  conversations with the job's people that are not on the job yet, with Yes on each. Second, the
  Sent side with no press at all, the shape #230 called option C and #207 called call 1: a mail the
  person sends from their own box to an address on exactly one open job lands on it by itself,
  marked as put there by the app, with Untag on the line.
next: Grace walks § How to verify as grace@clickplumbing.com on a ZZ Test job: the line on the job window, a sent mail landing by itself within five minutes, Untag under it, the thread rule's guess. No agent can read a Workspace box, so her walk is the first live proof.
size: S (call 1 as drawn: one Gmail search per window open through gmail-mine's list, one kernel, the line on JobThreadSummary and the bid's thread rail, the guide) + M (call 2: the follow widened to the person's Sent, a per-person fence, a marked line with Untag)
blocker: Grace's walk. No agent can read a Workspace mailbox, so the dev's walks proved the gate, the refusal and the screens, never the read.
ver: v2.6730 (PR A, the door) · v2.6747 (PR C, the thread rule) · v2.6751 (PR B, the Sent side, migration 20261108223000)
opinion: build call 1 — the tab's one assumption, that a person will go and look, is the one the ledger refutes; a door at the job costs one read on open and keeps the person's press; call 2 after a month of call 1
mockup: to-dos/messages-my-email-doors/mockup.html
---

# Messages → My email: a door where the person already works (#263)

## The ask

Grace, 2026-11-04, re-reading her note that asked for a My email tab, which had since shipped as
#230: "is this still relevant? could we do this better?" The review that answers the first question
is on #230's card (`to-dos/messages-my-email/README.md` → *Review 2026-11-04*). This card is the
answer to the second.

## What the ledger says, four days in

Read 2026-11-04 as the dev through the app's own rows (`user_app_activity_page_daily`,
`email_tag_threads`, `users`).

| Fact | Read |
|---|---|
| Conversations tagged since 2026-11-01 | **0** (`email_tag_threads` is empty; no `messages` row has `mailbox` mine) |
| Office members with the switch on | every one, by default: Taunya, Roxi, Grace, Malachi, Zoe, William, Wendi, and the samples and twins the function refuses anyway |
| Time on `/messages?tab=my-email` since 11-01 | the dev alone: 62 min on the build day, 5 min on 11-02, 1 min on 11-05; **no clickplumbing.com person has opened it** |
| Where the office lives (since 10-22) | Taunya: Jobs → Stages 748 min, Schedule 334, Dashboard 328, Quickfill 260, Messages 5. Wendi: Bid Board 722, Dashboard 377, Messages 151. Grace: Bid Board 1264, Pricing 484, Takeoffs 465. Malachi: Tally → On site 130. Roxi, Zoe, William: no rows |
| The live tab as the dev | Google's refusal, one calm line: the dev's address is off the Workspace. The card said so on 11-01; it still holds |

The tab's design took the owner's call 2 as built: no badge, no count, no Needs you line, "an untouched
tab looks empty, not nagging". The ledger shows the other side of that coin. Nothing brings a person
to it, and the one Messages page it sits on is where Taunya spends five minutes a fortnight.

## The two calls, drawn

The mock-up draws each as one spot, **Now** beside **My suggestion**, the recommendation first.

### 1 · A door on the job and the bid (recommended)

Where: the job window's **Where it stands** card (`JobThreadSummary.tsx`, read on Jobs → Stages and the
Pipeline, Taunya's 748 minutes), and the bid's thread rail on the Bid Board (Wendi's and Grace's
hours). When the window opens and the person's switch is on, one `gmail-mine` `list` call as them, the
search the tab already takes (`from:` or `to:` the job's people's addresses, the job's number, minus
the tag label), metadata only, kept nowhere. One line under the card:

> *Your mail with Dale Okafor: 2 conversations not on this job* · Re: 4 Elm Ct water heater **Yes** · Invoice 88412 **Tag…**

**Yes** is the tab's own tag onto this job. Nothing of it counts anywhere, nags, or is read for a job the
person does not open. A person whose address Google refuses, or whose switch is off, sees no line.

| Option | What it is | Cost | Verdict |
|---|---|---|---|
| **A · The line, read on open** | One Gmail search when the job or bid window opens, the rows with Yes inline. | S: one read through the function that exists, one pure kernel for the search and the line's words, the line on two surfaces, the guide. | **Yes.** The press stays the person's; the read happens where they already are. |
| B · A bare press | *Your own mail with Dale ›* opening the tab searched on the job's people (`?tab=my-email&q=…`, which already works). No read until pressed. | XS. | A fallback. It still sends the person to the tab, and the tab is what nobody opens. Ship it inside A as the line's own door when there are more than three rows. |
| 0 · Nothing, wait the month | The card's own retire test as written. | Nothing. | No. The test cannot pass: the tab has no door, so "nobody tags" measures the door, not the want. |

### 2 · The Sent side with no press (second, after a month of call 1)

#230 weighed it as option C and chose the tab; #207's call 1 asked the same thing from Wendi's side
(her answer from wendi@ never reached the thread, so Rusty's thread read *Our move* for a day). The
follow (`gmail-mine` `follow`, every five minutes) reads tagged conversations today. Widened: for each
person with the switch on, their Sent since the last run; a mail to an address that is on exactly one
open job, or whose domain is one customer's with one open job (the guess's own steps 3 and 4), lands
on that job as ours under the person, with a grey mark *from Wendi's mail · put here by the app* and
**Untag** on the line. A mail to nobody the app knows lands nowhere. A mail the boxes already hold is
tied, never doubled, as the tag does today.

| Option | What it is | Cost | Verdict |
|---|---|---|---|
| **A · The Sent side follows the guess** | As above; the person presses nothing, and every landed line says the app put it there. | M: the follow's selection widened to a person's Sent with a `last_sent_read_at` per person, the same `landMail`, the mark's words, a fence so a line the app placed is the first thing an Untag takes off. | **Yes, second.** It is the one shape with zero presses, and it is the shape Wendi asked for. It ties on a guess alone, which #230 refused for the Inbox; the Sent side is safer, since the person chose the address. |
| B · Keep a press | Today. | Nothing. | For the Inbox, yes. For the Sent, the press is the undue work the note asked us to avoid. |

### 3 · A Needs you line on the Dashboard

*Mail in your box that looks like a job: 4* on the Dashboard's Needs you card, every morning, from a
per-person run that lists each box's metadata. Not recommended now: it is the counter #159 drew,
it is the count the owner's call 2 refused, and it costs a Gmail read per person per run for a line
that call 1 answers where the job is. Revisit after call 1 has a month.

### 4 · The retire test, re-dated, and who walks it first

#230 says the tab retires if nobody tags after a month. The month cannot start until a person on the
Workspace has opened the tab once: no agent can (the dev's address is off it), and nobody has.
Grace is on the office team as grace@clickplumbing.com with the switch on. Recommended: Grace opens
Messages → My email as herself, reads the first page, counts the guesses right, wrong and none over
the first thirty rows, and tags one conversation onto a ZZ Test job, then untags it and deletes the
rows (#230 → How to verify, PR 2 and PR 3). The month runs from that day, 2026-12-05 if it is
tomorrow, measured by `email_tag_threads` rows per person.

### 5 · The guess's thread rule

The guess reads the subject, the sender's one job and the sender's domain, each mail alone. It does
not read the mail's own conversation: on the same page, another mail of the same Gmail conversation
that a box already holds on a job (`inMessages.jobKey`) says the job outright, and today that row
reads *already in Messages ✓* while its newer reply reads *Tag…*. A page-local rule, "a mail of this
conversation is on JP1077 already", is pure and an afternoon. Recommended, as its own small PR, once
Grace's walk has rows to measure the guess against; blind, it would be the third guess rule nobody
has seen fire.

## What this does not touch

- The Inbox keeps its press: a customer's mail never lands on a guess alone (#230's call 3).
- The Legal desk's pull, the 60-day follow, the imitation guard and the switch stand as built.
- #207's sender and shape (calls 5 and 6) are a different question: what the app sends, not what it reads.
- #259 (the HTML part of inbound mail; closed 2026-11-27, its card lives in git history at the deleting commit) is untouched.

## Where it plugs in

Exists: `gmail-mine` (`list` with `q`, `tag`, `follow` and `landMail`), `src/lib/myMail/` (`mailGuess.ts`
steps 3 and 4, `mineFunction.ts`'s `myMailQuery`, `planFollow`, `myMailGuessFacts`), the job window's
`JobThreadSummary.tsx` (Where it stands), the bid's thread rail, `JobPickerWindow`, `email_tag_threads`,
`users.my_mail_on`, `useMessagesHost` for the job's people and their addresses.

New for call 1: `src/lib/myMail/jobDoor.ts` (the search for a job's people and number, the line's words,
the rows the line draws, at most three with the tab as the door for more), a `MyMailJobLine.tsx` drawn
by the two surfaces, and `check:plain-words` on its words. New for call 2: `users.my_mail_sent_read_at`
(one migration, `SET lock_timeout = '3s'`), the follow's second selection, the mark on the line and its
Untag.

## How to verify, once built

- Call 1: as grace@clickplumbing.com, open a job whose customer has written to her own address: the
  line names the conversation with Yes; Yes tags it, the line reads *on this job ✓*, and the tab's
  Tagged view shows it. A job with no mail draws no line. A session opened with Imitate draws none.
- Call 2: send a mail from her own Gmail to the ZZ Test customer's address on one open ZZ Test job;
  within five minutes it is on the job's thread as ours, marked, and Untag takes it off. Delete the
  ZZ Test rows.

## Where it stands

- 2026-11-04: written from Grace's review of #230 (the ledger, the code, the live tab as the dev). The
  mock-up draws the job window's Where it stands card and a thread line, each Now beside the
  suggestion, at a desk and on a phone. Nothing built. Waiting on the five calls, and on Grace's walk.
- 2026-11-08: built as three PRs from § Ready to build, each armed in order.
  - **PR A** #7374, v2.6730 (call 1): `MyMailJobLine.tsx` under the job window's Where it stands card and above the box
    of a thread narrowed to a job (`useMyMailJobLineThreadSlots.tsx`), over `myMail/jobDoor.ts` and `jobDoorIo.ts`;
    the guide's *Tag from the job or the bid*. Walked on the dev server: opening ZZ Test JP1113's window fires one
    `gmail-mine` `list` with `q = from:<address> OR to:<address> OR "JP1113"` (the ledger-prefixed number, a fix the
    walk found: the first cut sent the bare `1113`), the dev's address answers `offWorkspace`, and no line and no alert
    draw. Narrowing the dev's thread to a job fires the same read with the tile's number. StrictMode doubles the read
    in dev only.
  - **PR C** #7377, v2.6747 (call 5): `conversationJobs` / `conversationGuess` in `mineFunction.ts`, tried in
    `fillRows` before `guessJob`; a run test puts Priya's reply on the clubhouse bid over her domain's job. Deploy
    `gmail-mine` after the merge. No screen to walk as the dev: the run test is the proof.
  - **PR B** #7384, v2.6751 (call 2): `followSent` / `placeSentMail` in `gmail-mine`'s follow, the migration
    `20261108223000_my_email_sent_side.sql` (the cursor, `placed_by_app` on the row and the line, the tombstone
    `email_tag_threads_off` with the four fences), the `underLine` slot `useMyMailPlacedLineThreadSlots.tsx` with
    **Untag**; six run-test scenarios. Walked on the dev server against prod before the push: the thread read refuses
    *column messages.placed_by_app does not exist*, as `check:calls-ahead` expects of a *push right after the merge*
    PR; the mark and Untag are proved by the render smoke until the push.
  - 2026-11-09, after the merges: `20261108223000_my_email_sent_side.sql` pushed right after #7384 landed (00:22Z; the
    push retried with `--include-all`, as its stamp is older than ones already applied, and no newer migration names
    its objects), the ledger fully applied; `gmail-mine` deployed after the push and again after #7377, its preflight
    200 and a signed-out call refused `signIn`; the seventeen functions PR B's copied `thread.ts` moved, a type-only
    change, redeployed, and after #7377 the four that import the whole copy (`customer-portal`, `drive-link`,
    `gc-trade-portal`, `photo-save`); one `chore(types)` PR (#7406) from the prod regeneration, `dev-mcp` deployed after it. The first follow run after the deploy set
    each office member's Sent cursor and placed nothing, so only mail sent from then on lands by itself.
  - The owner's call 2 words, *sent and received mail in line on a bid at a moment's notice*: received mail is PR A's
    Yes on the bid's thread; sent mail is PR B's placement within five minutes.

## The owner's answers (2026-11-08)

| # | The call | Owner's answer |
|---|---|---|
| 1 | A door on the job and the bid | **Yes, build now**: option A, the line read on open. |
| 2 | The Sent side with no press | **Yes, build now** (not after a month): option A. The owner wants a person's sent and received mail in line on a bid at a moment's notice. |
| 3 | A Needs you line on the Dashboard | **No.** |
| 4 | The retire test and Grace's walk | Grace's walk stands; the month's clock is moot once call 2 lands mail by itself. |
| 5 | The guess's thread rule | **Yes, build now.** |

## Ready to build (hand-over of 2026-11-08)

Read against the code on 2026-11-08; no further decision needed. Three PRs from fresh `main`, each with release note,
fragment, the guide *tag an email onto a job from your own mail* amended in plain words, `docs/MESSAGES_ARCHITECTURE.md`
(the My email row and the crons table) and `docs/EDGE_FUNCTIONS.md` § gmail-mine.

### PR A · call 1, the door (S)

- There is no component named a bid's thread rail. The two surfaces that fit the ask are the job window's **Where it
  stands** card (`DetailJobModal.tsx` draws `JobThreadSummary`; the job's people are `summaryRead.facts.people`, contact
  ids) and the **thread window narrowed to a job** (`OpenThread.jobFilter` set, which is how the Bid Board opens a GC's
  thread on a bid), as an `aboveBox` slot; the person there is the thread's contact and its `channels` of kind email.
- Kernel `src/lib/myMail/jobDoor.ts`: `jobDoorQuery(addresses, jobNum)` = `from:a OR to:a OR … OR "JP1077"` (no braces:
  `fencedQuery` strips them); `jobDoorRows(rows, jobKey)` groups the page by `threadId`, newest first, drops a row
  tagged on this job, held by a line on this job (`inMessages.jobKey`) or folded, keeps at most three with the count of
  the rest; the words (*Your mail with Dale Okafor: 2 conversations not on this job*, the quiet line *Read from your
  Gmail as this opened. Nothing is kept until you press Yes.*, *All your mail with Dale ›* to
  `/messages?tab=my-email&q=<query>`). Io `jobDoorIo.ts`: the people's email addresses from `contact_channels`, then
  `supabaseMyMailIo().list({ view: 'toTag', q })`; null when `loadMyMailSetting().on` is false or the function refuses
  (off, offWorkspace, imitated: no line, no words).
- `MyMailJobLine.tsx` draws the rows with **Yes** on each (the tab's own `tag` onto this job); after Yes the row turns
  green, *on JP1077 ✓ · open the thread ›*. Read once per window open, keyed by job and addresses; nothing counts or
  nags. Render tests over a fake io.

### PR B · call 2, the Sent side (M, one migration)

- Migration: `users.my_mail_sent_read_at timestamptz` (the per-person cursor), `email_tag_threads.placed_by_app boolean
  not null default false`, `messages.placed_by_app boolean not null default false` (set by an UPDATE after
  `email_write_line` answers written, like `body_html_path`), and a small table `email_tag_threads_off (user_id,
  gmail_thread_id, untagged_at, primary key (user_id, gmail_thread_id))` with the four fence calls: the tombstone so a
  conversation the person untagged is never placed by the app again (a hand tag deletes the tombstone).
- `gmail-mine`'s `follow()` gains `followSent`: for each person `followPeople` names, with their token, when
  `my_mail_sent_read_at` is null set it to now and read nothing (no backfill, as `gmail-sync`'s first run); else
  `gmailMessagePage(token, 'in:sent after:<epoch> -label:"Tagged in ClickTooling" -label:<hidden>…')`, each mail read
  whole: skip a thread with an `email_tag_threads` row (the follow's own) or a tombstone; a mail a line already holds
  is tied as `planFollow` ties a box's loose line, never doubled; else the job by the guess's steps 3 and 4 alone
  (`myMailGuessFacts`: the party's address on exactly one open job, or its domain one customer's with one open job);
  with one job, upsert the `email_tag_threads` row with `placed_by_app` true, `landMail`, the grey event with the
  app's words (*The app put Wendi's mail to Rusty on BP523: he is on one open job. Later mail in it lands here by
  itself.*), the label; then `my_mail_sent_read_at` = the newest mail's time.
- The thread line: `load.ts` reads `placed_by_app`, `mail_user_id`, `gmail_thread_id`; `ThreadLine.tsx` draws the grey
  mark *from Wendi's mail · put here by the app* and **Untag** (the person whose mail it is alone; a confirm whose
  button reads Untag), which is `myMailIo.untag({ threadId })` then a re-read; `untag` writes the tombstone when the
  row was app-placed. `messagesIo`'s thread select adds the three columns, so push the migration right after the merge.
- Verify: a mail from grace@ to the ZZ Test customer's address on one open ZZ Test job is on the thread as ours within
  five minutes, marked, and Untag takes it off and keeps it off.

### PR C · call 5, the guess reads the conversation (S)

- In `gmail-mine`'s `fillRows` (and `open`'s thread rows): before `guessJob`, a row wanting a guess whose `threadId` has
  a sibling on the same page with `inMessages.jobKey` takes that job as its guess, why *a mail of this conversation is
  on JP1077 already*; `loadFacts`' `jobAsk` includes those keys so the chip is loaded. Pure in `mineFunction.ts`
  (`conversationJobs(rows)`), tested; a case in `gmailMine.run.test.ts`. Deploy `gmail-mine` after the merge.

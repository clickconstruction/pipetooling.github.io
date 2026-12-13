---
name: "Draw on a photo"
number: 497
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · PR 1 built 2026-12-11: the tie's column (v2.9706) and the drawing screen with the marked copy (v2.9708), its look passed the same day but for finding 1104, mended as v2.9714, whose look passed the same day · PR 2 built 2026-12-11: Keep it and tell the job (v2.9711), its look passed the same day on all ten steps · the first piece of PR 3 built 2026-12-11 (v2.9721): an opened marked copy says marked and offers See it as taken, its look passed 2026-12-13 on six steps and met finding 1108, one Escape closing three windows, mended the same day as v2.9728 with its look passed · the second piece of PR 3 built 2026-12-13 (v2.9727): the same chip and press on Documents → Photos, its look passed the same day on steps 1 to 6 · the third piece built 2026-12-13 (v2.9730): the same on the Development page's Photos look, its look passed the same day on all five steps · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · Taunya took the drawing screen’s seven calls on 2026-12-11
summary: >
  The site promises photo sharing with markup. A tech can take a photo and type what it shows, and nobody can
  circle the leak. This card lets a finger draw on a photo right after the shot, with no tool to pick, keeps
  the marked copy beside the photo as taken, and sends it to the job's notes so the office stops calling to ask
  which joint.
next: The rest of PR 3. The look at its third piece (v2.9730) passed on 2026-12-13, all five steps, on ground the dev seat made and took back: the ZZ Test job that holds the marked copies went on the ZZ Test development by `apply_job_update` and came off after, so call 497-ground is closed. The first piece (v2.9721) passed its look on 2026-12-13, and so did finding 1108's mend (v2.9728). Its window is the Job photos window on the job window's **Documents** tab, not the header's **Photos** press, which opens the Drive folder's viewer. Finding 1104's mend, the *marked* chip on a copy's tile (v2.9714), passed its look on 2026-12-11. Not seen on PR 1, PR 2 or the mend: a new copy wearing the chip right after its add, a phone's width, **Mark it again**, a copy kept with no signal, and Share with a marked picture. Built of PR 3: in the Job photos window an opened marked copy says *marked* and offers **See it as taken**, and since v2.9727 Documents → Photos says *marked* on a copy's row and offers the same press on the opened copy, its look passed on 2026-12-13 but for a photo read from off the page, and since v2.9730 the Development page's Photos look does the same on its tiles, its look passed on 2026-12-13. Left of PR 3, not built: the office marks a tech's photo, which may owe a migration, report photos and bid photos, which owe a migration, and the guide's recording.
size: M as a train of three (M · S · S)
blocker: Nothing. The column `marked_of` (v2.9706) is pushed before the screen (v2.9708) merges.
---

# Draw on a photo

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the eleven claims named there.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

And once the fifteen were written:

> All of these cards are just wonderful, for each one I would like us to map out in the app how we should add them and what they should look like based on all the users that use them and where buttons live and where we should add more buttons and surfaces after that do a pass of them thinking holistically, and asking ourselves "is this the best we can do" and then I can answer any questions on them while we get to the point they are ready to build

And on 2026-12-08, with the maps and the twelve questions of card 510 in hand:

> I like all of your picks, save them

## The claim it backs

The row numbers are the study's, which read the site as it stood on 2026-12-08.

| Row | The site's words | Today |
|---|---|---|
| 22 | *Photo and document sharing with markup* | Partly. Photos on jobs, bids and reports, and files in each job's folder. Nobody can draw on a photo in the app. |

## What is there today

- A job photo opens full size with a line of words under it and **Open in Drive** (`JobPhotosWindow.tsx`, punch list #244).
- The words say where. The picture does not show it.
- The office calls the tech to ask which joint.
- Marked-up plans come in from the takeoff tool. That is plans, not photos.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **A finger draws, with no tool to pick.** Three presses beside it: **Add a word**, **Undo**, **Skip**. No arrow, since a circle and a word say the same.
2. **It is offered right after the shot,** as **Mark it** beside **＋ Keep this spot on the job**, the press already under every new photo's tile. It is not three presses deep behind an opened photo.
3. **Keep it and tell the job.** The marked copy goes to the job's notes with its words, where the person who needs it is looking.
4. **The photo as taken is kept.** The marked copy says *marked* and offers **See it as taken**. A marked copy never replaces the proof.
5. **The marked copy is a line of the job's thread,** the one place cards 494 and 498 also write. It gets no list of its own.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Where does the marked copy live?** Answer: the same Drive folder, named after the original with *marked*.
2. **Which photos?** Answer: job photos first. Report photos and bid photos follow in their own PRs.
3. **Can the office mark a tech's photo?** Answer: yes, from the opened photo. The copy names who marked it.
4. **Does the customer get the marked copy?** Answer: only when a person sends it. Nothing goes out by itself.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing had a toolbar: Pen, Arrow, Word, Undo. That is a drawing program, on a phone, in a crawl space.
- Now a finger draws with no tool picked. The arrow is gone.
- The first drawing put **Mark up** behind an opened photo, three presses deep. Now it is offered once, straight after the shot, with **Skip**.
- The marked copy used to land back in the photo list. Now it goes to the job's notes. This leans on the job's thread (#498), and works on job notes as they are today.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

No new screen. The press sits beside the one already under every new photo, and the marked copy lands on the job's thread.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| Whoever takes the photo | Add a photo, under the new tile (`Photo, on the Job Mode card`) | Mark it sits beside Keep this spot on the job, the press already there. | **Mark it** |
| The same person | The photo, full screen (`after Mark it`) | Three presses, and the drawing. | **Keep it** |
| The office and the crew | The job's thread (`the job's window, Notes and reports`) | The marked copy is a line of the job's thread, where the person who asked is already reading. | **See it as taken** |
| The office | An opened photo (`the job's window, Photos`) | The office can mark a tech's photo from the opened photo. | **Mark it** |

**The new presses, and where each lives.**

- **Mark it**: under a new photo's tile, and on an opened photo. For the crew and the office.
- **Keep it**: the drawing screen. For whoever drew.
- **See it as taken**: on any marked copy. For anyone who can open the job's photos.

**Who does not meet it.**

- The customer. A marked copy goes out only when a person sends it, from the message sheet that exists.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The first drawings gave marking a place of its own after the shot. The Add a photo sheet already has one press under each tile. **Mark it** joins it there.
- The marked copy does not get a list of its own. It is a line of the job's thread, the one place cards 494 and 498 also write.

## Where it plugs in

**Exists.** The camera flow and the photo window in `src/lib/photos/` and `JobPhotosWindow.tsx`. The job's Drive folder. Job notes on the job's Activity tab.

**New.** The drawing surface: strokes and one word over a photo, flattened to a copy. One column that ties a marked copy to its original, so **See it as taken** has somewhere to go. The note the copy rides on.

The marked copy keeps the original's time and place (#496's facts). A drawing is never a new proof.

## The plan

1. **Draw, and keep the copy** (M). Built 2026-12-11 (v2.9706, v2.9708). The surface, with a pure kernel for the strokes and a render smoke. The copy saved beside the original. One migration: the tie from a copy to its original.
2. **Tell the job** (S). Built 2026-12-11 (v2.9711). **Keep it and tell the job** posts the copy to the job's notes. *marked* and **See it as taken** on the note.
3. **From an opened photo, and the other photos** (S). The office marks a tech's photo. Report photos and bid photos. A guide with a recording. The first piece is built 2026-12-11 (v2.9721): an opened marked copy in the Job photos window says *marked* and offers **See it as taken**. Two picks of the build: no press inside a grid tile, and a search that hides the photo as taken is cleared, not kept. The second piece is built 2026-12-13 (v2.9727): the chip on a copy's row of Documents → Photos, and the chip and the press on the copy opened there. Its pick: a photo as taken that is not among the rows shown is read by its id and opened by itself, with no list to walk. The third piece is built 2026-12-13 (v2.9730): the same on the Development page's Photos look, with the chip in the tile's top corner.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## Run 34: the drawing screen's calls, and the column

Seven calls came up reading the code on 2026-12-11. Taunya took every pick the same day: *Yes, all seven*.

- 497-A, the pen. One red line with a white edge, one width, nothing to pick.
- 497-B, the word. **Add a word** opens one short box of 24 letters. The word lands by the end of the last line, or mid-photo with nothing drawn. A finger drags it. A second press changes it. One word a photo.
- 497-C, **Undo**. It takes back the last thing put down, a line or the word, one a press.
- 497-D, PR 1's big press. It reads **Keep it**. PR 2 turns it into **Keep it and tell the job**.
- 497-E, the new tile after **Keep it**. The tile shows the marked picture with *marked* and **See it as taken**. **Mark it** becomes **Mark it again**, and a new drawing replaces the copy. The photo and its copy go together on **Add N photos**, counted as one photo.
- 497-F, the job's Photos list. The marked copy is a tile of its own beside the photo as taken.
- 497-G, the Drive name. The sweep names the copy as it names any job photo: the photo's own day, who marked it, the photo's words with *marked* at the end. No function changes.

**The column** (v2.9706): `job_photo_notes.marked_of`, the tie from a copy to its original. It has no delete action, so a photo cannot be deleted from under its copy. It ships alone and is pushed before any screen names it.

**The screen** (v2.9708): **Mark it** under a new photo's tile, **Show where**, and the marked copy in the tile with *marked* and **See it as taken**. A *marked* chip and **See it as taken** on an opened photo and in the job's Photos list ride PR 3, with the office marking a tech's photo. The tile's chip came as v2.9714 and the opened copy's chip and press as v2.9721.

## Run 35: Keep it and tell the job

Built 2026-12-11 (v2.9711), client only. The road a walker follows is *How to verify* in `docs/recent-features/v2.9711.md`.

- The press on **Show where** reads **Keep it and tell the job**.
- The job is told at **Add N photos to the job**, not at that press. Calls 497-D and 497-E stand together only that way, since the photo and its copy stay in the tile until the add. The tile reads *The job is told when you add the photo.*
- Each marked photo is a note of its own on the job's thread, *Added a marked photo:* with the photo's words. The photos with no drawing keep the one line.
- The note is written under the marked copy's own id, so no column ties them. The job window's Activity draws the marked picture, *marked* and **See it as taken** on that note.
- Every other list of a job's notes shows the note's words alone.

## Run 35: finding 1104, the copy's tile says marked

Mended 2026-12-11 (v2.9714), client only. The walker's look of v2.9708 found the copy's tile in the Job photos grid reading the same words as its photo, with nothing ending in *marked*.

- The `uploaded_photos` view hands a job photo its description as its caption, and a copy's description is its photo's. Only the Drive file's name carried the word.
- The window now reads which of the job's photos are marked copies, by id, beside the rows. A copy's tile says *marked* in a chip under its words, and its press's name ends with *marked*.
- This is the grid's half of PR 3's *marked* chip. **See it as taken** in the grid, the chip on an opened photo, and Documents → Photos are still PR 3.
- An added job photo has no remove press in the app today. The roads of v2.9708 and v2.9711 ask a walker to remove its photos, and nothing does. A walk's photo rows stay until someone with the database takes them off.

## Run 36: finding 1108, one Escape closes one window

Mended 2026-12-13 (v2.9728), client only. The walker's look of v2.9721 found one Escape closing the opened photo, the Job photos window and the job window together.

- Every window drawn by `ResponsiveModalShell` listened for Escape by itself, so the photo and the Job photos window under it both closed. The shell now sits on the modal stack (`useModalStackEntry`), and only the one opened last answers the key.
- The job window's **Documents** tab did not tell the job window that the Job photos window was open, as its other parts do. `JobDocumentsPhotos` now tells it (`onOverlayOpenChange`), and the job window leaves Escape alone until the photos close.
- It was older than v2.9721: the photo and the window have shared the shell since the window was built.

## How to verify

On a ZZ Test job, on a real phone:

1. Take a photo. Circle something with a finger, add a word, press **Keep it and tell the job**, then **Add 1 photo to the job**.
2. As the office, open the job's Activity. The marked photo is there with its words. Press **See it as taken**.
3. Open the job's Drive folder. Both files are there, and the original is untouched.
4. Take another and press **Skip**. Nothing is asked again.

## What it rests on

#496 for the facts a copy keeps. It works without #498, and reaches more people with it.

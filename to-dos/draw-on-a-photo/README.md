---
name: "Draw on a photo"
number: 497
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises photo sharing with markup. A tech can take a photo and type what it shows, and nobody can
  circle the leak. This card lets a finger draw on a photo right after the shot, with no tool to pick, keeps
  the marked copy beside the photo as taken, and sends it to the job's notes so the office stops calling to ask
  which joint.
next: The owner's four picks, then PR 1, the drawing and the marked copy.
ask: owner · decide · Drawing is offered once, right after the shot, with Skip. Is that the right moment, or should it wait behind the photo?
size: M as a train of three (M · S · S)
blocker: The four calls. PR 1 owes one small migration push.
---

# Draw on a photo

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name, place and figure in both is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the eleven claims named there.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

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

Drawn to these picks. None is the owner's yet.

1. **A finger draws, with no tool to pick.** Three presses beside it: **Add a word**, **Undo**, **Skip**. No arrow, since a circle and a word say the same.
2. **It is offered once, right after the shot,** when the tech is looking at the leak. It is not three presses deep behind an opened photo.
3. **Keep it and tell the job.** The marked copy goes to the job's notes with its words, where the person who needs it is looking.
4. **The photo as taken is kept.** The marked copy says *marked* and offers **See it as taken**. A marked copy never replaces the proof.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Where does the marked copy live?** Pick: the same Drive folder, named after the original with *marked*.
2. **Which photos?** Pick: job photos first. Report photos and bid photos follow in their own PRs.
3. **Can the office mark a tech's photo?** Pick: yes, from the opened photo. The copy names who marked it.
4. **Does the customer get the marked copy?** Pick: only when a person sends it. Nothing goes out by itself.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing had a toolbar: Pen, Arrow, Word, Undo. That is a drawing program, on a phone, in a crawl space.
- Now a finger draws with no tool picked. The arrow is gone.
- The first drawing put **Mark up** behind an opened photo, three presses deep. Now it is offered once, straight after the shot, with **Skip**.
- The marked copy used to land back in the photo list. Now it goes to the job's notes. This leans on the job's thread (#498), and works on job notes as they are today.

## Where it plugs in

**Exists.** The camera flow and the photo window in `src/lib/photos/` and `JobPhotosWindow.tsx`. The job's Drive folder. Job notes on the job's Activity tab.

**New.** The drawing surface: strokes and one word over a photo, flattened to a copy. One column that ties a marked copy to its original, so **See it as taken** has somewhere to go. The note the copy rides on.

The marked copy keeps the original's time and place (#496's facts). A drawing is never a new proof.

## The plan

1. **Draw, and keep the copy** (M). The surface, with a pure kernel for the strokes and a render smoke. The copy saved beside the original. One migration: the tie from a copy to its original.
2. **Tell the job** (S). **Keep it and tell the job** posts the copy to the job's notes. *marked* and **See it as taken** on the note.
3. **From an opened photo, and the other photos** (S). The office marks a tech's photo. Report photos and bid photos. A guide with a recording.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test job, on a real phone:

1. Take a photo. Circle something with a finger, add a word, press **Keep it and tell the job**.
2. As the office, open the job's Activity. The marked photo is there with its words. Press **See it as taken**.
3. Open the job's Drive folder. Both files are there, and the original is untouched.
4. Take another and press **Skip**. Nothing is asked again.

## What it rests on

#496 for the facts a copy keeps. It works without #498, and reaches more people with it.

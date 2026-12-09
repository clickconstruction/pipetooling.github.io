---
name: "A photo says when and where it was taken"
number: 496
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built · the time and the place are already kept
summary: >
  The site promises photo documentation with timestamp verification. The app already keeps the moment the camera
  fired and the place, and shows only the day. This card draws one sentence under a photo, Taken Tue Dec 8 at
  2:41 pm, on the job's lot, says whether those came from the camera, says so plainly when a photo carried
  neither, and prints the same sentence on a report.
next: The owner's three picks, then PR 1, the sentence as a kernel and under a job's photo.
ask: owner · decide · A photo that carried no time of its own says so on a printed report. Is that right, or is it left off?
size: S as a train of two (S · XS)
blocker: The three calls. Nothing on prod is owed if the source of the time is already kept, which PR 1 checks first.
---

# A photo says when and where it was taken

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
| 30 | *Photo documentation with timestamp verification* | Partly. Every photo keeps its time and its place. Nothing a third party would call verification is shown. |

## What is there today

- A photo's time is read from the picture itself where it has one (`src/lib/photos/photoTakenAt.ts`, punch list #247) and kept as `taken_at` (`jobPhotoNotes.ts`).
- A photo's place is kept as a point (`photoTakenPointIo.ts`, on `job_photo_notes` and `report_photos`, punch list #413).
- The photo window (`JobPhotosWindow.tsx`) shows the day. The time, the place and who took it are not drawn.
- Nothing says whether the time came from the camera or from the upload. A screenshot and a photo read the same.

## The decision

Drawn to these picks. None is the owner's yet.

1. **One sentence a customer can read.** *Taken Tue Dec 8 at 2:41 pm, on the job's lot.* Under it, one small line: *The camera's own time and place*, and who took it.
2. **A weak proof says so.** A screenshot or a forwarded picture reads *Received Wed Dec 9 at 8:02 am. The photo carried no time and no place. This is when it reached us.* The word on the site is verification, and that means saying so.
3. **The place is words, not an address.** *On the job's lot*, or *1.2 miles from the job*.
4. **The same sentence prints on a report**, without the tech's name, since a report goes outside the company.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Does the place show as an address or as words?** Pick: words, *on the job's lot* or *1.2 miles from the job*.
2. **Does the customer's portal show the line?** Pick: yes, without the name of who took it.
3. **Does a weak proof print on a report?** Pick: yes, in its own words. Leaving it off would read as hiding it.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing was a table of four facts. *Time from: the camera* is a row only a developer would read.
- Now it is one sentence, with where the facts came from under it.
- Added the weak case, since verification means saying so when a photo carried no time of its own.
- The printed stamp lost the tech's name, since a report goes outside the company.

## Where it plugs in

**Exists.** The facts and their readers in `src/lib/photos/`. The job's own point, which the map already uses. The photo window, report photos (punch list #189), and the printed test report.

**New.** One kernel, *the photo's facts*: a photo's time, where the time came from, its point and the job's point in, and out the sentence, the small line under it, and whether the proof is strong or weak. The line under a photo. The stamp on a printed report.

**To check first.** Whether a photo's row keeps where its time came from, the picture or the upload. If it does not, PR 1 adds that one column, and photos taken before it read as *the time it reached us* only when they have no time in the picture.

The kernel is shared. #497 keeps the facts on a marked copy, and #502 uses it for the photo of a delivery ticket.

## The plan

1. **The sentence** (S). The kernel with unit tests for the strong case, the weak case, on the lot and away from it. The line under a job's photo.
2. **On paper and in the portal** (XS). The stamp on a printed report and the line in the customer's portal, without the name. A guide's paragraph.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test job:

1. Take a photo with the phone on the lot. Its line reads the time to the minute and *on the job's lot*.
2. Add a screenshot. Its line reads *Received*, and says the photo carried no time and no place.
3. Print a test report with both. Each photo carries its own sentence, and no name.

## What it rests on

Nothing. Punch list #247 and #413 already keep the facts.

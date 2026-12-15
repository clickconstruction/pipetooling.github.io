---
name: "A photo says when and where it was taken"
number: 496
group: ready
status: codex/photo496 · step 3 tile only (v2.9777) · asked 2026-12-08 · a mock-up and its second pass the same day · the kernel built 2026-12-11 (v2.9703) and the column written the same day (v2.9707) and pushed, with its types on main (#11311) · the send and the Proof line under an opened photo built 2026-12-11 (v2.9713), live the same day, its look passed the same day on steps 2 to 8 · the time, the place, who took it and Taken here are already kept and drawn · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day
summary: >
  The site promises photo documentation with timestamp verification. The app already keeps the moment the camera
  fired and the place, and an opened photo says who took it, when, its stage and Taken here. It does not say
  whether that time is the camera's own, or how far the place is from the job, and none of it prints. This card
  draws one sentence under a photo, Taken Tue Dec 8 at 2:41 pm, on the job's lot, tells the taker at the shot
  when a picture has no time of its own, and prints the same sentence on a report.
next: Check the new tile with and without a camera time and cancel a retake. Step 3’s Documents filter still needs the view change. Then step 4, on paper and in the portal. The look at **Proof** on an opened photo (v2.9713) passed on 2026-12-11, steps 2 to 8.
size: S as a train of three (S · S · XS)
blocker: Step 3's filter needs `taken_at_from` on the `uploaded_photos` view, a migration that owes a push.
---

# A photo says when and where it was taken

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
| 30 | *Photo documentation with timestamp verification* | Partly. Every photo keeps its time and its place. Nothing a third party would call verification is shown. |

## What is there today

- A photo's time is read from the picture itself where it has one (`src/lib/photos/photoTakenAt.ts`, punch list #247) and kept as `taken_at` (`jobPhotoNotes.ts`).
- A photo's place is kept as a point (`photoTakenPointIo.ts`, on `job_photo_notes` and `report_photos`, punch list #413).
- An opened photo (`JobPhotosWindow.tsx`) says who took it, when and its stage. **Taken here** opens the spot in the phone's maps, with how sure the phone was (`paintedSpot.ts`, punch list #413).
- Nothing says whether the time came from the camera or from the upload. A screenshot and a photo read the same.
- The place is not measured against the job, and none of it prints on a report.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **One sentence a customer can read.** *Taken Tue Dec 8 at 2:41 pm, on the job's lot.* Under it, one small line: *The camera's own time and place*, and who took it.
2. **A weak proof says so.** A screenshot or a forwarded picture reads *Received Wed Dec 9 at 8:02 am. The photo carried no time and no place. This is when it reached us.* The word on the site is verification, and that means saying so.
3. **The place is words, not an address.** *On the job's lot*, or *1.2 miles from the job*.
4. **The same sentence prints on a report**, without the tech's name, since a report goes outside the company.
5. **The taker is told at the shot.** Under a new photo's tile: *This picture carried no time of its own. Take it with the camera for a proof*, with **Take it again**.
6. **Documents → Photos can show the weak ones alone,** before a report is sent.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Does the place show as an address or as words?** Answer: words, *on the job's lot* or *1.2 miles from the job*.
2. **Does the customer's portal show the line?** Answer: yes, without the name of who took it.
3. **Does a weak proof print on a report?** Answer: yes, in its own words. Leaving it off would read as hiding it.
4. **Does the attorney's packet print the line?** Answer: yes, as a later PR of this card. The Legal desk's Evidence is where the proof is worth the most.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing was a table of four facts. *Time from: the camera* is a row only a developer would read.
- Now it is one sentence, with where the facts came from under it.
- Added the weak case, since verification means saying so when a photo carried no time of its own.
- The printed stamp lost the tech's name, since a report goes outside the company.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

The opened photo already says who, when, the stage and Taken here. What it does not say is whether that time is the camera's own, or how far the place is from the job.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| Whoever takes the photo | Add a photo, under the new tile (`Photo, on the Job Mode card`) | The taker is told at the shot, while a second shot is still possible. | **Take it again** |
| Anyone who opens the job's photos | An opened photo (`the job's window, Photos`) | One sentence of proof under the lines that exist. | none |
| The office | Documents, Photos (`/documents?tab=photos`) | The list can show the weak ones alone, before a report is sent. | **No time of its own** |
| The customer | A printed report, and their portal (`the report's PDF`) | The same sentence prints, without who took it. | none |

**The new presses, and where each lives.**

- **Take it again**: under a new photo's tile that carried no time of its own. For whoever takes it.
- **No time of its own**: a filter on Documents, Photos. For the office.

**Who does not meet it.**

- The attorney's packet. The Legal desk's Evidence is the place this proof is worth the most. It is a later PR of this card, not a new card.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- A correction. The card said the time, the place and who took it are not drawn. They are: an opened photo says who, when and the stage, and **Taken here** opens the spot (punch list #413).
- What is missing is narrower and still the claim: whether the time is the camera's own, and the place measured against the job.
- Added the moment that matters most. The taker is told at the shot that a picture has no time of its own, while a retake is one press.

## Where it plugs in

**Exists.** The facts and their readers in `src/lib/photos/`. The job's own point, which the map already uses. The photo window, report photos (punch list #189), and the printed test report.

**New.** One kernel, *the photo's facts*: a photo's time, where the time came from, its point and the job's point in, and out the sentence, the small line under it, and whether the proof is strong or weak. The line under a photo. The stamp on a printed report.

**To check first.** Whether a photo's row keeps where its time came from, the picture or the upload. If it does not, PR 1 adds that one column, and photos taken before it read as *the time it reached us* only when they have no time in the picture.

The kernel is shared. #497 keeps the facts on a marked copy, and #502 uses it for the photo of a delivery ticket.

## The plan

1. **The sentence** (S). The kernel with unit tests for the strong case, the weak case, on the lot and away from it. The line under a job's photo, beneath the lines that exist.
2. **At the shot, and the filter** (S). The line under a new photo's tile with **Take it again**. *No time of its own* on Documents → Photos.
3. **On paper and in the portal** (XS). The stamp on a printed report and the line in the customer's portal, without the name. A guide's paragraph.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test job:

1. Take a photo with the phone on the lot. Its line reads the time to the minute and *on the job's lot*.
2. Add a screenshot. Its line reads *Received*, and says the photo carried no time and no place.
3. Print a test report with both. Each photo carries its own sentence, and no name.

## What it rests on

Nothing. Punch list #247 and #413 already keep the facts.

## Run 33: the kernel, and the build order from here

Built on 2026-12-11 (v2.9703): `src/lib/photos/photoFacts.ts` with its tests. It writes the sentence, the small line, who took it, the one line for paper, and says whether the proof is strong, weak or unknown. Nothing draws it yet.

**Checked first, as the plan asked.** `job_photo_notes` and `report_photos` keep `taken_at` and the point. Neither keeps where the time came from. A camera shot sent at once and a screenshot read the same on the row. The app keeps a point only for a shot under five minutes old, so a screenshot added on the lot keeps the phone's place too.

**Picks taken on the owner's behalf.** Sent to the managing session as calls 496-A to 496-G on 2026-12-11. No answer had come when the kernel merged. Each is words or one branch in the kernel.
Taunya took them all on 2026-12-11, in the words *Yes, all picks*.

- 496-A. One column, `taken_at_from` (`file` or `upload`, empty on rows before it), on both tables. The client writes it at the send. Written 2026-12-11 (v2.9707), with a check on each table that takes no third word.
- 496-B. A photo from before the column reads *Taken* with its place. Its small line reads *This photo is from before the app kept where a time came from.*
- 496-C. The lot's reach is the clock's Settings number, **Miles from the job** (card #504).
- 496-D. A picture with no time of its own keeps the place out of its sentence. The small line may add *The phone was on the job's lot then.*
- 496-E. A photo with its own time and no place reads *The camera's own time. No place was kept.*
- 496-F. A place that was not measured stays out of the sentence.

**The build order.**

1. **The column** (XS, owes a push). `ALTER TABLE … ADD COLUMN IF NOT EXISTS taken_at_from text` with a check of the two words, on `job_photo_notes` and `report_photos`. No new table, so no fence calls. Then the types.
2. **The send and the line** (S, client, after the push). `takenAtFromBytes` already answers `fromFile`. `readTakenAt` drops it, so the send learns it there (`useShotTiles.ts`, `useReportPhotos.ts`, the kept photos of `offline/keptPhotos.ts`) and writes `photoTimeFromOfFile`. The line draws in `UploadedPhotoViewer.tsx` beside `PhotoTakenHere`, for a job photo and a report photo. `loadPhotoTakenPoint` reads the point by id and can read the column with it. The job's point is the saved point of its address (`address_geocodes`, as `clock/pressPlaceLineIo.ts` reads it), and the reach is `readOffLotMiles`.
3. **At the shot, and the filter** (S). The tile's line and **Take it again** need no column, since the tile knows `fromFile` as it sends. The filter reads the column, and the photo lists read a view (`uploaded_photos`) that must carry it.
4. **On paper and in the portal** (XS), with `photoFactsStamp`. Then the attorney's packet.

## Run 35: the send and the line

Built on 2026-12-11 (v2.9713): step 2 of the build order above. Client only.

- The send writes `taken_at_from` on a job photo's row and a report photo's row. A shot kept on the phone carries it, and a marked copy takes its photo's word.
- An opened job photo or report photo draws the line **Proof** under *Where*, in `UploadedPhotoViewer.tsx` through `PhotoProofLine.tsx`. Every door to that viewer has it.
- One pick was made in the build. *Received* reads the moment the row was made (`created_at`), not `taken_at`. A picture with no time of its own, picked at a desk, keeps its file's date as `taken_at`, and that can be days before it was added. Undo: the two lines of `photoProofOfRow` that pick `created_at`.

**Left, in order.** Step 3’s filter and the tile check. Then step 4, on paper and in the portal, then the attorney's packet.

- Step 3’s tile (v2.9777, codex/photo496) uses `takenAtFrom` to offer **Take it again** only for a picture with no camera time. Cancel keeps the first photo. A new shot gets its own tile.
- Step 3's filter needs `taken_at_from` on the `uploaded_photos` view, which is a migration and owes a push.
- Step 4's stamp should read *Received* at `created_at` too, through `photoProofOfRow`, so paper and the screen say the same moment.

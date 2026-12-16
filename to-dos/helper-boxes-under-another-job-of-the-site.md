---
name: "On site: a Helper cannot see a box filed under another job of the same site"
number: 489
group: waiting
status: card only, written 2026-12-07 by run 26 on the person's answer of that day (*card it and build nothing*) · nothing built · three questions below wait on the person
summary: >
  One site can hold more than one job: a building's rough-in under one job number and its
  trim-out under another. A box is filed under one job. A Helper sees a job's boxes only while
  on that job's team, so a Helper put on one job of a site cannot see a box that stands on the
  same site and is filed under the other job. Search does not find it and nothing says it is
  there. Beside it: no box in the company has a pin yet, so **Where is it?** has no dot to
  draw for anyone. What a site's boxes should be to its crews is the person's call.
next: The person's answers to the three questions. Then the size is known.
size: not sized (S if the answer is words only, M to L if a site's boxes are shared across its jobs)
ver: —
blocker: The person's answers.
opinion: ask before building · sharing boxes across a site's jobs changes who can read what, and the papers gate rides on the same rule
---

# On site: a Helper cannot see a box filed under another job of the same site

Written by run 26's `mend` lane on the managing session's line. The person's answer, relayed: *card it and build nothing*. Every name below is made up.

## What is seen

Run 25's walk took the Helper's road to a box, under View as, on two ZZ Test jobs at one made-up address (`notes/walker-run25.md` in the hand-off folder, *Sitting 3*, steps 1, 5 and 6).

- A Helper on job A's team and not on job B's opens `/tally`, **On site**. **Choose job** lists job A alone.
- **Find a part on this job** finds the part in job A's box. **Look on every job** finds it in job A's box alone. Job B's box holds the same part, stands at the same address, and is not found and not named.
- Typing job B's number in **Choose job** reads *No jobs match*. Nothing tells the Helper there are jobs they cannot look on.
- The same Helper put on both teams finds both boxes, each under its own job's heading, and a tap opens job B on its box with **Where is it?** there.

So the app works as built. The gap is between how the app files a box (under one job) and how a crew thinks of it (on the site).

## The second fact: no box has a pin

Read on the dev seat on 2026-12-07 at about 07:55 UTC: no row of `job_containers` has a point on the map. The walk's two pins were on its own ZZ Test box and went with it.

**Where is it?** leads with *Nobody has pinned A7.* on such a box and has no line to draw. The words, the note and the photo still read. The app asks for a pin after a count, a photo, a scanned label or a new box (**Pin A1 where you stand?**), once a day for a box. Nobody has pressed it yet, or every press was refused. Which of the two is not known: finding 992 (v2.9448) found that a refused phone was told no steps.

## Where it plugs in

- A Helper or a subcontractor has a job on Tally only while on its team (`list_jobs_for_tally`). The boxes of a job follow the job.
- A job that requires papers is shut to a field person until each paper is signed (`job_shut_to_user`). Any rule that opens job B's boxes to job A's crew must say what it does on a job that is shut.
- Finding 991 (the same walk) is the smaller half: a Helper who follows a box's address onto a job they are not on is told *That container is not on this job any more.*, which is not true. Its mend says the box is on a job they are not on and shows nothing of the job. This card does not change that.

## Questions for the person

1. **Is a box the site's or the job's?** When two jobs share an address, should a Helper on either job see the boxes of both? Or does a box stay with its job, and the fix is to put the Helper on both teams?
2. **If shared: by what is a site known?** Two jobs with the same address written two ways are one site to a crew and two to the app. Is the site the address, a pick made on the job, or a site record of its own?
3. **Pins: is none a surprise?** No box has a pin. Is the crew not being asked, being asked and saying **Not now**, or being refused by their phones? A look over a shoulder on a real site would answer it.

## How to verify (once built)

Not written yet: it follows the answers.

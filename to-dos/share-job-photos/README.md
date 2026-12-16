---
name: "Share the photos you just added: the pictures by the phone's share sheet, and one link to a small page"
number: 501
group: ready
status: asked 2026-12-08 · every door that adds a photo to a job, every road that already shares, the storage and its gates read on main the same day · three ways proposed and drawn · the person's word the same day was to build both, the phone's share sheet and the link · step 1 built as v2.9562, the kept line with Share 2 photos, with no hold yet on a secret site · step 2 built as v2.9566, the link's table, function and page, waiting on a yes for its push and its deploy · step 1 live as v2.9562 with its short press mended in v2.9572 · step 2 merged as v2.9566, its migration pushed and `photo-share` deployed 2026-12-09 02:11 UTC · step 3, the link press and the Shared list with the secret-site hold on both presses, is v2.9573 · step 4, Select in the grid with both presses on its bar and Share this photo on an open photo, is v2.9596 · step 5a, the short host's Worker answering `/ph/<link>` with a card, is v2.9597, live once the owner pasted it in the Cloudflare dashboard · step 5b, **Share the link** and **Copy the link** handing out `my.clickplumbing.com/ph/<link>`, is v2.9600, armed only after the paste was read back · step 6a, the office's **Send 2 photos to a contact…** with a text's link and an email of the photos already filed in Drive, is v2.9606 and owes nothing on prod · step 6b, an email that carries every photo by its row through a new `jobPhoto` source in `messages-email`, is v2.9608, its function reading current on the edge drift check of 2026-12-11 · steps 2 to 5 seen live and passed 2026-12-11: Select with the download, a link opened with no sign-in, and Turn the link off · steps 6a and 6b passed the same day, a text sent not seen · per-photo download warning and link to the original live in v2.9745 (#11355)
summary: >
  A person adds photos to a job and then wants someone else to see them, by a text or an email.
  Today the Job photos window says the photos were added and offers nothing next. The app's own
  texts cannot carry a picture, and only the office can send one by email from Messages. This card
  adds two presses where the toast is today. Share 2 photos hands the pictures to the phone's own
  share sheet. Share a link to 2 photos makes one link to a small page that shows only those
  photos, with no sign-in, ends in 30 days and can be turned off. Both write a line on the job.
next: Passed on 2026-12-11, steps 2 to 5: Select on a ZZ Test job with the download, a link made and opened with no sign-in, and **Turn the link off**. Passed the same day: step 6a, the office's send window, and step 6b, an email of a photo in its first minute. Not seen: a text sent, and the rest of step 6. Left on a real phone: the link's card in a text, and the share sheet for step 1 and step 4. `messages-email` reads current on the edge drift check of 2026-12-11, so no deploy is owed.
size: L as a train of six (S the share sheet's press · M the link's table, function and page · S the link's press and the Shared list · S Select in the grid · S the link's card in a text · M the office's send to a contact)
blocker: none · nothing is owed on prod, since `messages-email` reads current on the edge drift check of 2026-12-11 · the looks are left
opinion: ship the share sheet's press first, since it needs nothing on prod. The link is the better road for a customer, since the job then knows a link went and whether it was opened.
mockup: to-dos/share-job-photos/mockup.html
---

# Share the photos you just added (#501)

**Shared photo page · [v2.9745](../../docs/recent-features/v2.9745.md) ([#11355](https://github.com/clickconstruction/pipetooling.github.io/pull/11355)).** A failed download now shows an alert and a link to open that photo. The original phone share sheet, text preview and sending checks remain separate.

## The ask

The person, 2026-12-08:

> when a user uploads photos to a job they feel like they want the ability to share with someone
> else via SMS or email the photos they've just added. How can we offer this apart of our current
> workflow?

After the proposal, the same day: *is this the best we can do?* and then *build both*.

## What is there today

- **Where a photo is added.** The **Job photos** window, `src/components/photos/JobPhotosWindow.tsx`,
  with its rules in `src/lib/photos/jobPhotoNotes.ts`. Four doors open it: the Pipeline row's camera
  icon, the phone card's ⋯ → **Photos**, Job Mode's **Photos** line and **Add a photo** on the job
  window's Documents tab.
- **After the add.** A toast reads *2 photos added to the job* (`addedWords`). The grid reads again.
  One line, *Added 2 photos: …*, lands on the job's thread (`threadLineWords`). No press follows.
- **The phone's share sheet** is used twice already: `src/lib/materials/photoShare.ts` and
  `src/lib/paintedMap/paintedPlaceSendMoreIo.ts`. Each hands over one file. The share call must run
  inside the press, with the file in hand.
- **The office's send window** in Messages (`SendWindow.tsx`, the To chip of #118, the rules in
  `src/lib/documents/outgoing.ts`) sends a photo as the picture on an email and as our link on a
  text. Quo's API sends no picture messages.
- **Our link to one file** is `drive_links`, the page `/f/:link` and the function `drive-link`. It
  lives 30 days, can be cut and counts its opens. It holds one Drive file and only the office team
  makes one.
- **Where a photo lives.** The private bucket `job-photo-notes` and a row in `job_photo_notes`. The
  sweep files it in the job's Customer Pictures folder in Drive within five minutes. Nothing is
  public. The shrink re-encodes the shot, so the camera's position is not in the file.

## What a share could give away

- The Drive file's name carries the taker's name. A shared file gets a plain name.
- The job's label carries the address. The shared words and the page leave it out.
- **Open in Drive** is the whole folder. It is never handed out.
- A bid's photos sit in the same grid for a reader of the bid. A link holds only the job's own rows.
- A site with secrecy on (#439) holds sends to outside companies. Both presses are dead there and
  say to ask the office.
- A photo just added is not in Drive yet. The link's page reads the bucket first and Drive after.

## The decision

Both roads, on the same kept line.

- **Share 2 photos** hands the pictures and one line of words to the phone's share sheet. At a desk
  it reads **Download 2 photos**. The job's thread gets *Shared 2 photos from their phone: …*. The
  app cannot see who received them.
- **Share a link to 2 photos** makes one link to those photos. A phone's share sheet opens with the
  link. A desk copies it. The page shows only those photos and their words. **Shared from this job**
  lists each link with its opens, its end and **Turn the link off**.

Drawn in `mockup.html` (the share sheet and the later steps) and `mockup-link.html` (the link).

## The calls, built on the session's picks until the owner says otherwise

1. **May a tech send a job's photos from their own number?** Built as yes, with the thread line.
2. **A site with secrecy on.** Built as held, with the reason.
3. **What travels.** The job's short name and each photo's words. No address and no taker's name.
4. **How many at once.** Ten.
5. **A subcontractor.** The same presses, on the jobs they can already open.
6. **Who may make a link.** Whoever may add a photo to the job. The office may turn any link off.
   The maker may turn off their own.
7. **Which photos take a tick in the grid (step 4).** The photos added through the window alone, so both
   presses act on one set. A report's photo could go by the share press with no change on prod. By a
   link it needs the table's insert rule and the function to read a report's photos too.
8. **What the link's card shows in a text (step 5).** The company's picture and the words *Job photos*, with no
   photo, no job's name and no count, since a forwarded text shows its card to anyone.
9. **Who puts the Worker live (step 5).** The owner, by pasting the repo's copy in the Cloudflare dashboard. No
   session deploys it.

The owner's word on calls 7 to 9, 2026-12-09: the picks stand.

10. **Who the office's send is to (step 6).** The job's customer, found as the job window's Text and Email pills find
    them. No picker across contacts. A job with no customer says so and names Edit Job.
11. **Who sees the send press (step 6).** The office team alone, the people the two send functions let send.
12. **What a text carries (step 6).** The link of step 3 on the short host, made as the text goes and never before.
13. **What an email carries (step 6).** The photos themselves, under a plain name. In step 6a they were read from
    Drive, and a photo not filed yet was left off. Since step 6b every photo goes by its own row. A photo's bytes are
    never sent from the device, since that road files a second copy in the job's Drive.
14. **One road for an email's photos (step 6b).** Every photo goes by its row, filed or not, never by its Drive id. The
    function reads the photo's own bucket first and Drive after, by the row's id. Two roads would refuse an email
    whenever the sweep filed a photo between the press and the send.
15. **A photo whose filing failed (step 6b).** It goes on an email, since its picture is still in the bucket. Only a
    photo with no picture kept, or of no known size, is left off.
16. **Which emails take a job photo (step 6b).** One tied to the photo's own Pipeline job. A bid, a GC project or no
    job is refused. The function refuses a secret site for this source alone, in the window's own words.

## The plan

| Step | Size | What | Owes prod |
|---|---|---|---|
| 1 | S | The kept line in the Job photos window with **Share 2 photos**, the thread line, the guide | nothing |
| 2 | M | The link: its table, the function that opens it, the page `/ph/:link` | a push and a deploy |
| 3 | S | **Make a link to 2 photos** on the kept line, then **Share the link** or **Copy the link**, and **Shared from this job** | nothing more |
| 4 | S | **Select** in the grid with both presses on its bar, and a press on one open photo | nothing |
| 5 | S | The link's card in a text, through the share domain's Worker | a Worker deploy |
| 6a | M | The office's **Send 2 photos to a contact…** through the send window: a text with the link, an email of the photos already filed in Drive | nothing |
| 6b | S | An email carries every photo by its row, one added a moment ago too: the `jobPhoto` source in `messages-email` reads the photo's own bucket, or Drive once it is filed, on an email tied to the photo's job, never at a secret site | a deploy of `messages-email` after the merge |

The job window's own files are not touched. The Documents tab only opens the window.

## How to verify

- **Step 1.** On a phone, signed in as a ZZ Test tech on a ZZ Test job: add two photos, press
  **Share 2 photos**, and send them to yourself. Read the job's thread for the line. At a desk the
  press reads **Download 2 photos** and two files land in Downloads.
- **Step 2 and 3.** Make a link on a ZZ Test job, open it in a window with no sign-in, and read
  that it shows those photos alone. Turn it off and read that the page says so.
- **Step 4.** Open a ZZ Test job's photos at a desk. Press **Select**, pick two photos, and read the
  bar: *2 photos picked. Up to 10 go at once.* Press **Download 2 photos** and read the job's
  activity for the line. Press **Make a link to 2 photos**, copy the link, and open it with no
  sign-in. A report's photo shows dim with the reason over the grid. Open one photo and press
  **Share this photo**: the ticks turn on with that photo picked.
- **Step 5.** `curl -si https://my.clickplumbing.com/ph/AAAAAAAAAAAAAAAAAAAAAA` answers 200 with `og:title`
  *Job photos · Click Plumbing & Electrical* and a refresh to the app's `/ph/` page, and
  `curl -si https://my.clickplumbing.com/e/abc` still answers 301. On the live app, make a link on a ZZ Test job
  and read that it starts with `my.clickplumbing.com/ph/`. Open it in a window with no sign-in: it lands on the
  small page with those photos. Text it to yourself on a real phone and read the card: the company's picture and
  *Job photos*, with no job's name and no photo. On a dev server the link keeps the server's own origin.
- **Step 6.** Signed in as an office account, on a ZZ Test job whose customer is a ZZ Test contact with an example.com
  address and no real number: open the job's photos, press **Select**, pick two photos, and read the bar for
  **Send 2 photos to a contact…**. Press it. The send window opens to that customer. On **Text**, read the words, the
  line *Open them here:* with a link that starts `my.clickplumbing.com/ph/`, and that **Shared from this job** has no
  new row yet. On **Email**, read the two files under their plain names, or the line that says a photo is still being
  filed. Press **Send as email** to the example.com address, then read the job's thread for the email and its files.
  Press **Change it** and read the words box on the line. Signed in as a ZZ Test tech, read that the press is not
  there. On a ZZ Test job at a secret site, read that the press is not there and the line says why.
- **Step 6b, before the deploy.** With the client live and `messages-email` not yet deployed, press **Send as email**
  on a ZZ Test job's photos. The window stays open and says *The email could not take the photos just now, so nothing
  went.* The job's thread has no new line. **Send as text** still goes.
- **Step 6b, after the deploy.** `npm run check:edge-drift` reads `messages-email` current. Add two photos to the ZZ
  Test job and press **Send 2 photos to a contact…** within the first minute. The window opens on **Email** with both
  files under their plain names and no line about a photo left off. Send it to the example.com address. Read the
  job's thread for the email with two pictures. Open the job's Customer Pictures folder in Drive after five minutes
  and read each photo there once, not twice. Send the same two again after they are filed: the email goes the same.
- Several photos on the share sheet were not tried on a real phone when this card was written.
- Two remarks from the walk of 2026-12-11, neither a numbered finding. After a send the line says *It is on the job's thread*, while the email sits on the customer's thread in Messages. **Clear link** in Edit Job leaves the customer's name and email typed.

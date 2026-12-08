---
name: "Scanning a signing code for the first time: no sign-in page, no blank page, a smaller code with the logo, contact asked after reading, and the office's number on a dead link"
number: 471
group: ready
status: asked 2026-12-01 (UTC) by the owner, who met both faults on their own phone · read in the code on 2026-12-02 · the owner said yes to every pick on 2026-12-02 · steps 1 to 4 are on main and on prod since 2026-12-02 (v2.9154, v2.9162, v2.9176, v2.9182, and v2.9171 for finding 798), with the four functions deployed · step 5's docs merged · a walker's looks on the live site made and passed 2026-12-02 · what only the owner's own phone can prove is left
summary: >
  Five things about one moment: a person scans a signing code for the first time. Two are faults the
  owner hit. A phone that opened the site before lands on the sign-in page on the first scan, because
  its older kept copy of the app does not know the code's page. And a scan in the minute a client
  deploy lands draws a blank white page, because the page's own script is gone. Three are asks the
  owner added to the same card: a shorter address so the code has fewer squares, with the company's
  mark in its middle; asking for contact details after the paper is read, not before; and the
  office's number on the page of a link that no longer works. Step 1 mends what the app itself can
  mend, in the client alone. Step 2 prints an address that older kept copies already pass to the
  network, which is the only mend that reaches a sheet already hung and a phone already holding an
  old copy.
next: The owner's own scan, under *What only the owner's own phone and camera can prove*. Then the card is retired.
ask: owner · look · Scan a new signing code with your own phone's camera, on a screen and on a printed sheet, once step 2 is deployed. Does it open on the first scan?
size: M as a train of five (S · M · M · S · XS); left: the owner's own scan and the close
blocker: None on the build, and nothing is owed on prod. The close waits on the owner's own phone for what only a camera can prove.
opinion: build — the owner met both faults on the first printed code, and every signer who is crew or a regular sub meets the first one
mockup: not required — step 1 changes no screen, and the code with its mark is pictured in `docs/recent-features/v2.9162.md`. The owner said yes to the page's new order in words (pick 8).
---

# Scanning a signing code for the first time (#471)

Every name, company, address and number in this card is made up.

## The ask, in the owner's words

On 2026-12-01 (UTC), after scanning the first printed signing code with their own phone:

> Help me save the follow-up items: 1. A phone that visited the site before may land on sign-in the first
> time. You hit this. A second scan works. It mostly affects your own crew and regular subs. 2. A scan
> during a site update can show a blank page for about ten seconds. I hit both of these and we need to fix
> this

Earlier the same day, on the code itself:

> when I scan that QR code it asks me to sign in, which is a problem because what if I don't have an account

> Can we make that QR code more fun like having the click logo in the middle?

> can we shorten the URL to make the QR code less pixels? can you help me do this?

And of three more things: "please also add this to the punch list card". They are the shorter address
with the logo, asking for contact details after the paper is read, and the office's phone number on a
dead link's page.

The two faults are a go to mend. The other three are held on this card for the owner's picks.

## What happens today, read on `main` at `7dbec76395`

### The sign-in page on a first scan (finding 762)

- The service worker answers every page load with its own kept copy of the app (`src/sw.ts`, the
  navigation route). The build is in prompt mode, so a kept copy stays in charge until a reload, a
  quiet moment or every tab closing.
- The code's page is `/contract/code`, added in v2.9073 (`src/App.tsx`).
- A copy kept from before that version has no such route. Its last route sends every unknown address
  to `/`, which for a signed-out phone is the sign-in page. The code's address is lost.
- The first scan starts the update, so a second scan a minute later opens the code's page. The
  owner's second scan did. That proves the reading.
- A phone that never opened the site has no kept copy and is fine. That is why the simulator's looks
  passed.

### The blank page in the minute of a deploy (finding 767)

- `walking` saw it on 2026-12-01 from 07:51:42 to 07:51:54 UTC. A code's address in a new tab drew
  nothing. The page's own script, `index-<hash>.js`, answered 404.
- The server had begun serving a newer build at 07:50:42 UTC, and a second one right behind it.
- The notes disagree on how long it lasts. *About ten seconds* is how long that one blank page was
  watched. The window in which a scan can meet it is longer: the blank page was seen 60 to 72
  seconds after the new build began serving. So the mend must not count on one quick reload.
- `RouteChunkBoundary` and `main.tsx` already mend a page chunk lost after a deploy. They are in the
  script that did not come, so they cannot help here. Nothing in `index.html` hears its own script
  fail.

### The code and its address

- The address is `https://clicktooling.com/contract/code?c=` and 64 letters of hex, 105 characters.
  `signing-code` builds it from `SIGNING_CODE_PATH` (`_shared/signingCode.ts`) and a token of 32
  random bytes (`_shared/signingCodeToken.ts`). The row keeps only the token's hash.
- `SigningLinkCode` draws it at level M with no mark: 41 squares a side. At level H, which a mark in
  the middle needs, the same address is 57 squares.
- The service worker hands a few paths to the network and never answers them from its kept copy:
  `/g/…` since v2.3147 (2026-09-29), `/fix…` since v2.1050 (2026-07-28), and four newer ones.
- `prts.co` is already ours. Cloudflare answers every path on it with a 301 to the same path on
  clicktooling.com, lower-cased (`scripts/cloudflare/prts-co-redirect.md`). The box labels print
  `HTTPS://PRTS.CO/B/…` in capitals, which a code packs tightly.

### The page a scan opens

- `/contract/code` asks for the full name, a company that may stay empty, and an email or a mobile
  number, then **Read the paper** (v2.9144). The paper is made with them.
- A person's key on a code is their email or mobile with their name (`walkUpEntry`), the owner's
  answer to call 12 of #458.
- A code that has ended reads *This code has ended.* and names nothing. A signing link that no longer
  works says so. Neither page says who to call. The office's number is in Settings' company block,
  which a signed-out page cannot read (finding 684).

## The decision

**Step 1 is decided: mend (a), in the client alone.** Two changes:

1. **A page whose own script did not come loads itself again.** A small script in `index.html` itself
   hears the failed file. It draws *Loading…*, ends the worker and the caches, and asks the site's
   root for the page again with a mark no kept copy can answer. It tries at once, then after 3, 8
   and 20 seconds, four tries in three minutes. Then it stops on *This page did not load. Check your
   signal, then try again.* and **Try again**. It never reloads by itself while the browser says it
   is offline, inside a frame, or when it has nowhere to count its tries.
2. **An address this copy of the app does not know asks for a newer build first.** When a service
   worker is in charge and a newer build is out, the page loads the same address again from the
   network, once. When none is out, it goes to the app's start as before. It never reloads over words
   someone typed.

**What step 1 cannot do.** No client mend reaches a phone that already holds a copy from before the
mend: that copy runs first. Every phone gets the mend at its next update. From then on a page added
later opens on the first scan. A sheet already printed keeps the old address. Both of those are step 2.

**Steps 2 to 4 are decided.** The twelve picks went to the owner on one sheet, each with this card's
pick marked. The owner's answer, 2026-12-02, whole: "Yes, every pick on the scan-faults sheet". So
every row below is built as this card picked it.

## The picks, each as the owner said yes to it

### Step 2: the address, the token and the mark

| # | The pick | This card's pick | Why |
|---|---|---|---|
| 1 | Which host prints in the code | `prts.co` | It is ours and already forwards every path. The code is 29 or 33 squares with the mark, against 37 on clicktooling.com. The cost: a camera's banner reads *prts.co*, and a scan then needs Cloudflare's redirect to be up. |
| 2 | Which path | `/g/s/<token>` | Every kept copy since 2026-09-29 hands `/g/…` to the network, so a printed sheet opens on a phone with an old copy. The newest app answers there and knows the page. No static page and no Cloudflare change is needed. |
| 3 | The old address | It keeps working | Every code already printed or shown stays good. |
| 4 | How long the token is | 15 letters, 75 bits | It is far past guessing, and a printed code also ends on a day and at a limit. With `prts.co` it is the longest token that fits 29 squares with the mark. 16 to 26 letters make 33. |
| 5 | Which letters | Capitals and digits, base32 | A code packs capitals and digits most tightly. Cloudflare lower-cases the path, so the token is read without regard to case. |
| 6 | The mark | The company's mark on a white rounded square, a fifth of the code's width, level H, the three corner squares untouched | Level H rebuilds what the mark covers. It wants a real camera's look before it ships. |
| 7 | Which codes change | The signing code alone: the window, the sheet and the printed list | A one-person signing link is another address with a 64-letter token. With a mark it would be 57 squares. It stays as it is. |

The squares, counted with the app's own code library on 2026-12-02:

| The address | Characters | Level M | Level H, for a mark |
|---|---|---|---|
| Today | 105 | 41 | 57 |
| clicktooling.com, `/g/s/`, 16 or 26 letters | 45 or 55 | 29 | 37 |
| `PRTS.CO/G/S/`, 16 to 26 letters | 36 to 46 | 25 or 29 | 33 |
| `PRTS.CO/G/S/`, 15 letters | 35 | 25 | 29 |

On clicktooling.com the path must stay in small letters, since older kept copies match `/g/` in small
letters alone. So that code is drawn in three pieces and is a little larger.

### Step 3: contact after the paper is read

| # | The pick | This card's pick | Why |
|---|---|---|---|
| 8 | The order | The name, then the paper, then *Where should your signed copy go?* at the signing | The owner's ask. The name prints on the paper, so it comes first. |
| 9 | Is contact still required | Yes, at the signing | It is how a signed copy is sent and part of how the proof shows who signed. |
| 10 | Who is one person on a code, before any contact is typed | The name with the phone it was typed on | Today it is the name with the email or mobile. Without those, two people of one name on one code would be handed one paper. The same phone and name come back to the paper they started. |

### Step 4: the office's number (finding 684)

| # | The pick | This card's pick | Why |
|---|---|---|---|
| 11 | Which number, and where | The company's main line from Settings, as **Call the office**, on an ended code's page and on a dead signing link's page | It is the company's public number and never a person's. An ended code still names no paper, no site and nobody. |

### Step 1's own open pick

| # | The pick | This card's pick | Why |
|---|---|---|---|
| 12 | Should a deploy also keep the build before it for a while | Not yet | It would end the lost script at its root. It also makes every deploy larger and changes the deploy job. See first whether the reload is enough. |

## The plan

Five PRs. Each is alone and leaves the app whole.

| # | What | Size | Owes on prod |
|---|---|---|---|
| 1 | **The two faults, client only.** The script in `index.html` for a lost script, with `entryLoadGuard.ts` and a test that runs the script itself. `UnknownPath` on the last route, with `unknownPath.ts`. | S | Nothing. |
| 2 | **The short address that old copies pass, and the mark.** A new route for the short path. `signing-code` makes the short token and address. `signing-code-open` reads either token. `SigningLinkCode` draws the mark. The sheet, the two help guides and the Glossary. | M | Deploys of `signing-code` and `signing-code-open`. The client first, since the new route must be live before a code points at it. |
| 3 | **Contact after reading.** The code's page asks for the name alone. `signing-code-open` makes the paper with it. The signing page asks where the copy goes, and `accept-contract` keeps it. | M | Deploys of `signing-code-open`, `accept-contract` and `get-contract-for-signer`, which says when a paper still asks. `signing-code` too, since it reads the same shared file. Either order with the client works. |
| 4 | **The office's number.** `get-contract-for-signer` and `signing-code-open` hand the company's number beside a refusal. `PortalFailureNote` draws **Call the office**. Built, v2.9182. | S | Deploys of `get-contract-for-signer` and `signing-code-open`. Either order with the client works. |
| 5 | **The docs and the close.** The Glossary, `docs/EDGE_FUNCTIONS.md` and the guides checked against what shipped. This card retired when the looks are in. | XS | Nothing. |

The held draft #10547 (card #457) names `signing-code`, `signing-code-open`, `accept-contract` and
`get-contract-for-signer` among its five functions. Whoever builds it and whoever builds steps 2 to 4
settle those files by message before either writes.

Each deploy follows its PR's merge at once and is read back with
`supabase functions list --project-ref yewfzhbofbbyvkvtaatw`. Then the signing road is walked again on
ZZ Test rows. A walk that fails is rolled back.

## How to verify

### What a simulator or a desk browser can prove

Step 1, with no phone and nothing on prod. Two local builds stand in for two deploys:

1. Build the app. Serve the build on localhost and open it once, so the worker installs.
2. Build again with one more page added, and serve that build in the first one's place.
3. Open the new page's address. The old copy answers. See *Loading…*, then the new page, and never
   the sign-in page. Open an address no build knows: it goes to the app's start, and a second try
   reloads nothing.
4. Serve a build whose `index.html` names a script that answers 404 on the first asks. See
   *Loading…*, never a blank page, then the page. Let every try fail: see the words and
   **Try again**.
5. In the iOS Simulator, the same four against the same local server, which a simulated phone
   reaches at localhost.

Steps 2 to 4, on the live site with ZZ Test rows: make a code, open its address signed out, read each
page, sign once, end the code and read the ended page.

### What only the owner's own phone and camera can prove

- **A real camera reading the code with the mark in it**, on a screen and on a printed Letter
  sheet, on one newer phone and one older. No simulator has a camera that reads a printed sheet.
- **A phone that holds a real old copy.** The owner's own phone, or a crew member's that last opened
  the site before the change. It scans a new sheet and reaches the code's page on the first scan.
  That is step 2's proof. Step 1 cannot be proved this way: it does not reach such a phone.
- **A scan in the minute a real deploy lands.** It cannot be timed on purpose. The local proof above
  stands in for it.
- Until step 2 is live, the words for anyone who meets the sign-in page on a first scan: scan it
  again.

## Where it stands

- **2026-12-02 (UTC).** The card written. Step 1 is being built on `claude/471-scan-reload-once`.
  The picks of steps 2 to 4 went to the owner on one sheet. Nothing of steps 2 to 4 is built.
- **2026-12-02 (UTC), later.** The owner answered the sheet: "Yes, every pick on the scan-faults
  sheet". Step 1 is PR #10612 (v2.9154), client only. Step 2 is built on `claude/471-short-address`
  (v2.9162): a code reads `HTTPS://PRTS.CO/G/S/` and a token of 15 letters, 29 squares with the
  company's mark, and the app answers `/g/s/:token`. It owes deploys of `signing-code` and
  `signing-code-open` after its merge. One thing was built another way than pick 6's words: the
  white behind the mark has the code's own square corners, not rounded ones, because a patch that
  half covers a square costs a scan.
- **2026-12-02 (UTC), the simulator's look at step 1.** It passed whole in Safari on an iOS
  simulator at 375 wide: the lost script, the first scan on a kept older copy, and an address no
  build knows. One thing it found (finding 784): Safari's *Clear History and Website Data* did not
  remove the app's kept copy there, and **Fix app** on `/fix-cache.html` did. So clearing history is
  no way out of the first fault. The way out for a sheet already printed is to scan it again, and
  for every new code it is step 2's address. Whether a real phone keeps the copy the same way is
  for the owner's own phone to say.
- **2026-12-02 (UTC), step 3 built.** On `claude/471-contact-after-paper` (v2.9176), cut from step
  2's branch. The code's page asks a name alone and sends an id the device keeps. The signing page
  asks *Where should your signed copy go?* under the paper, and `accept-contract` takes it, files
  the paper under the contact that holds the address, and sends the copy as before. It owes one
  more deploy than the plan said: `get-contract-for-signer` tells the page when a paper still asks.
  A page and a function out of step still sign a paper, in either order. One cost beyond the pick's
  own words: two people of one name on one handed-over device read as one person.
- **2026-12-02 (UTC), step 4 built.** On `claude/471-office-number` (v2.9182), cut from step 3's
  branch. An ended code's answer and a dead or expired signing link's answer carry the company's
  Phone from Settings, and each page draws **Call the office** under its words. It owes deploys of
  `get-contract-for-signer` and `signing-code-open`. A page and a function out of step read as
  before, with no press.
- **2026-12-02 (UTC), steps 1 to 4 on main and on prod.** Step 1 merged as PR #10612 (v2.9154).
  Finding 798 merged as PR #10634 (v2.9171). Steps 2, 3 and 4 went to main as one PR, #10645,
  because the three were stacked. Its four functions were deployed the same hour. Read back with
  `supabase functions list` on 2026-12-02 (UTC): `signing-code-open` is version 3,
  `accept-contract` 81, `get-contract-for-signer` 100 and `signing-code` 5, each active.
- **2026-12-02 (UTC), what step 1 broke and what mended it.** PR #10612 put the words
  `src/main.tsx` in a comment in `index.html`, and the deploy refuses a built page that holds
  them. Every client deploy failed for almost two hours. PR #10655 (v2.9184) reworded the comment
  and added a test. Card #480 is the lasting mend.
- **2026-12-02 (UTC), step 5's docs.** `docs/EDGE_FUNCTIONS.md` names the deploy in each of the
  four functions' sections. The guide's section *When their phone asks them to sign in* says a
  new code opens on the first scan. The Glossary, the edge docs and the guide were read against
  what shipped, and nothing else was out of step.
- **2026-12-02 (UTC), a walker's looks.** On ZZ Test rows on the live site, a walker passed the
  signing road on a new code, an ended code's page, **End the code** from the window, and
  finding 798. Not reported to this card when this was written: a dead signing link's page.
- **Left: the owner's own scan, then the close.** What the looks covered, on the live site: a new
  code reads `HTTPS://PRTS.CO/G/S/` and 15 letters with the mark, opens signed out at phone
  width, asks a name alone, asks where the copy goes under the paper, and signs. The same name
  on the same browser reads as already signed. An ended code's address and a dead signing link
  each show **Call the office**. With the **Signing code** window open, View as in a second tab
  ends the code (finding 798). What only the owner's own phone can prove is under *How to
  verify*. This card is retired when the owner's own scan is in.
- **2026-12-08 (UTC), the owner's own scan, and the close.** At 18:01 UTC the owner scanned a ZZ
  Test signing code with their own phone's camera. A real camera read the code with the mark in it
  on a screen and reached the code's page on the first scan, with no sign-in page and no blank
  page. Not made: the scan of a printed Letter sheet, the scan on an older phone, and a scan in
  the minute of a deploy. The owner closed the card on the screen scan, in these words: "I scanned
  the QR code and it brought me to this page which means we can close the card, but I don't like
  how your name raps and the others don't. How can we make that more visually attractive? Just
  that bro. Help me make that change." The change is v2.9538, in the PR that
  retires this card: the first step reads *Name*, and each of the three steps is one line.

---
name: "A device's install is forgiving, kept across a sign-in, and small after a deploy"
number: 455
group: gated
status: steps 1 to 3 built on the owner's go (step 1 in PR 10407, step 2 in v2.8995, step 3 in v2.9007 by an import map, after `manualChunks` fell short) · the bytes cut built in v2.9027 · step 4 is not to be built, on the owner's answer
summary: >
  Every device downloads the whole app in the background: 1,018 files, about 16 MB over the air. One bad
  answer ends that install with no worker. Every merge renames 742 of the files, so each deploy costs a
  device 13 MB again. A sign-in by link throws everything away. A password sign-in empties the cache and
  leaves the device with nothing offline until the next deploy. Four steps, smallest first, mend these.
next: A walker makes the four looks: step 1's is in its PR, 10407, step 2's in v2.8995's fragment, step 3's in v2.9007's and the bytes cut's in v2.9027's. What is left is the entry script, 3.1 MB, when its own code changes.
size: M as a train of four (S · M · M · S); step 4 is built only on one answer
blocker: none
opinion: leave the entry script as it is until a deploy's size is read on the live site — it changes in one merge in four, and cutting it means moving shared code, which the leaf-only rule of v2.9027 does not cover
mockup: not required — the work changes no screen
---

# A device's install is forgiving, kept across a sign-in, and small after a deploy (#455)

From run 12's findings 553, 566 and 570, brought by the two walkers. Read in the code and measured on 2026-11-30. Steps 1 to 3 are built (step 1 in PR 10407, step 2 in v2.8995, step 3 in v2.9007); step 4 is not to be. Client only: no migration, no edge function, nothing owed on prod.

## The ask

The walkers' reports, in short. A first visit draws in under three seconds, then the service worker fetches every file of the app for about three and a half minutes. One failed file seemed to throw the install away. Every sign-in seemed to cost a whole install again. On the phone, a line about the app being busy renewing the sign-in was met four times in an hour.

The managing session's brief: say what the build does today, bring a measure that can be repeated, a design smallest first, the owner's questions with a pick, and this card.

## What the build does today

Read on `main` at `95f097294`, before steps 1 to 3. The sign-in lines, the install's lines and the ring under *The measure* are what those steps changed. Check each again on the day.

- **What is fetched ahead.** `vite.config.ts` builds the worker from `src/sw.ts` with `injectManifest`. The precache takes every built file under 10 MiB but six kinds: help recordings, easter eggs, fonts, to-do pages, the guides' share pages (v2.8960) and the lens engine. So every page's script, every window's script and all the guides' words are fetched by every device, whatever its role.
- **How.** `src/sw.ts` hands the list to Workbox's `precacheAndRoute`. Workbox 7.4.1 asks for one file at a time. It skips a file already in the cache. An answer of 400 or over ends the install, with no second try.
- **A new build.** `registerType: 'prompt'`. A new worker installs beside the old one and waits. `UpdatePrompt.tsx` reloads at a quiet moment or shows the pill. The old build's files are deleted when the new worker takes over.
- **A sign-in by link** (`AuthHandler` in `src/App.tsx`, and the road both walkers use) unregisters the worker, deletes every cache, and reloads. v2.812 set that order.
- **A sign-in by password or with Google** (`src/pages/SignIn.tsx`) deletes every cache and leaves the worker registered. The password road's lines date from 2026-02-17, the same day the update pill was first written. Their comment reads *Hard reload to clear cache (avoids stale data, service worker cache)*. v2.812 mended this same fault on three other roads and missed this one.
- **What the clear protects.** Nothing that still needs it. The worker's precache is the only thing in Cache Storage: built files, no person's data. A stale build is now caught by the pill and by the reload at first paint (v2.3740). **Hard Reload** in the gear menu and `/fix` stay as the ways out of a stuck build.
- **Offline is a real promise.** Clock presses, reports, photos and stage checklists go through an outbox (`src/lib/offline/`). Their windows load on demand (v2.8098), so their scripts are on a phone today only because the precache takes everything.

## The measure

Three frozen production builds, each made with `vite build` alone at one commit and served from a copy by a small local server that answers as GitHub Pages does. A headless Chrome with a new profile makes each visit, signed out. The server counts what it serves. Nothing touches the live site. The scripts are `manifest.mjs`, `serve.mjs`, `walk.mjs` and `tab.mjs`, in `scripts/precache/` since step 1, and `open.mjs` since step 3.

The local server has no delay, so these are files and bytes, not seconds. The walkers' live times stand beside them: about 130 ms a file, one at a time.

| Visit | Files | Bytes on disk | Over the air (gzip) |
|---|---|---|---|
| A first visit: the page draws | 4 | 3.5 MB | |
| A first visit: the install behind it | 1,018 | 49.6 MB | 15.6 MB |
| The same device opens the app again | 1 | 0.08 MB | |
| A new build, one merge later (11 source files changed) | 742 | 42.6 MB | 12.7 MB |
| A new build, ten merges later | 746 | 42.8 MB | 12.8 MB |
| After a sign-in by link | 1,018 | 49.6 MB | 15.6 MB |
| After a sign-in by password, on every load | 21 | 5.3 MB | |

What the precache holds, by kind: 995 page, window and shared scripts (44.2 MB), the entry script (3.1 MB), four files of the PDF engine, five style sheets, eight pages. The biggest files are the Settings page (6.2 MB), the guides' words (3.8 MB), Bids (3.3 MB) and the entry (3.1 MB).

Four things the measure proved.

1. **One failed file ends the install, and keeps the bytes.** File 510 of 1,018 answered 503 once. The device was left with no worker at all, and 509 files in its cache. Nothing tried again. The next page load fetched only the other half and the worker went active. So the report was half right: what is lost is the worker, not the download.
2. **Every merge renames three files in four.** 710 of the 997 scripts import the entry script by its hashed name, and the entry names every page. They form a ring: a change to any one renames them all. One merge that changed 11 source files cost a device 742 files.
3. **A password sign-in is not a whole install. It is worse offline.** After its clear the worker is still in charge with an empty cache, and it never fills again until the next deploy. Every load came from the network. With the host unreachable the page did not load at all. The same device with its cache left alone drew the app.
4. **A sign-in by link is a whole install**, as the walker read.

Also read: while a new worker waits, a second tab and a tab opened after every tab was closed were both answered by a worker, not the host. The walker's sighting of a fresh tab answered by the host was not met on a device with a whole cache. A device with no worker, after a link's wipe or a failed install, would show it.

## The plan

Smallest first. Each step is one PR, client only.

| Step | What changes | For a crew phone | Risk | A walker proves it by |
|---|---|---|---|---|
| **1. A sign-in keeps what the device holds** (S) · built, PR 10407 | The three sign-in roads stop deleting caches and stop unregistering the worker. Each keeps its reload. The measure's scripts land with it. | A sign-in costs no download. A password sign-in no longer leaves the phone with nothing offline. | Low. Signing out and in no longer forces a new build; the pill, **Hard Reload** and `/fix` do. | The pane's cache count is the same before and after a sign-in. On the simulator a phone signed in by link draws with no signal. |
| **2. The install forgives a failed file and fetches several at once** (M) · built, v2.8995 | `src/sw.ts` runs its own install over Workbox's list, cache and keys. Six files at a time, three tries each. It still ends well only when every file is held. A file that fails all three tries ends the install as before, and the next load starts from what arrived. | A first install is several times quicker. One bad answer costs one more try of one file. A new build still takes over only when it is whole. | Medium. It replaces Workbox's install loop. Safari's limit on a long install is not known. | `walk.mjs failed` reads an active worker after a 503. `walking` times a fresh profile. `simulator` reads one deploy's pill. |
| **3. A new build renames only what changed** (M) · built, v2.9007 | The build writes scripts under plain names, renames each file after its own bytes, and puts an import map in the page. `manualChunks` was tried first on the build's own graph and left 192 to 774 files a merge. | A deploy costs a device 3 to 7 files, not 742, and 4.2 MB over the air, not 12.7. | Medium. It changes how every script is named, in `vite.config.ts`. A browser with no import maps (an iPhone under iOS 16.4) reads a line that says so. | Frozen builds one merge apart through `manifest.mjs`. `open.mjs` in Chromium and WebKit. Then a deploy's install read in the pane. |
| **3b. What changes on every merge rides in small files** (S) · built, v2.9027 | `manualChunks` names files for leaves only: release notes 200 to a file, the guides' words in 32 files, the version in one. | A merge that leaves the entry alone costs 0.3 MB over the air, not 4.2. One that changes it costs 1.1 MB. | Low. Each module named imports nothing at run time, and a test reads that. 71 more files in the precache. | The notes and the guides imported whole in Chromium and WebKit. Then Settings, Release notes and a guide read in the pane, with and without a signal. |
| **4. Fetch ahead only what the field needs** (S) · not to be built: the owner answered that every page must open with no signal | The shell and the field windows at install. Every other page when it is first opened. | A first install of perhaps under 100 files; not measured until the field set is drawn up. | An office page never opened does not open with no signal. | The simulator opens each field window with no signal on a new device. |

Step 2 as first written left a file that failed every try out of the install, to be fetched later. It was built without that. A worker that took charge of a part of its build would meet a 404 for each missing file after the next deploy, and the page's own recovery then wipes the device.

Step 4 would have come after step 3. Until the ring is broken, each deploy renames a page's script, so *opened once* would not mean *held*.

Step 3 as first written tried `manualChunks` first. It was read on a real build's graph against 27 merges and no rule came under 192 files a merge: a shared file that opens a window by `import()` is itself imported by that window, so the ring only moves. v2.9007's fragment has the table. The switch to plain names costs every device one whole download, once.

## The questions

Both answered by the owner on 2026-11-30, each as the pick: yes, keep the whole download, and yes, a sign-in may stop clearing.

1. **Must a crew phone that goes offline before it has opened a page still open that page?** The pick is **yes, keep it**. Yes costs one whole download per device, 16 MB in the background; steps 1 to 3 make that once per device, not once per sign-in and per deploy. No lets step 4 cut the first install to the shell and the field windows; it costs any other page never opened, which then says it has no signal.
2. **May a sign-in stop clearing the app's files off the device?** The pick is **yes**. It costs one habit: signing out and in no longer pulls a new build. Nothing of a person's is in that cache.

## Finding 570

Closed as the walker's own tabs, with nothing built. Run 12's phone read the line about renewing the sign-in on 3 cold loads of Settings of 3, with about 25 Safari tabs of the app open, each renewing the one sign-in. Run 13's phone, with one tab, read it on none of 4. A first install was running on one of those loads and likely on a second, and one was on step 2's six-at-a-time build. So an install beside the page's first reads is not shown to cause it.

## How to verify

1. `node manifest.mjs <dist>` prints the files and bytes the precache names. With an older build as a second path it prints what a device holding that build must fetch.
2. `node serve.mjs <dist> 4790`, then `node walk.mjs 4790 <older dist> <newer dist>`. It prints the first visit, the returning visit, the new build, the failed file and both sign-in clears.
3. Since step 1: `signin` reads two files fetched, the cache whole and the app drawn with the host unreachable.
4. Since step 2: `failed` reads an active worker and every file in the cache after one 503.
5. Since step 3: a one-merge new build reads under ten files, and `node open.mjs 4790` reads `ok: true` on every line, in Chromium and with `webkit`.

---
name: "A broken client deploy is caught before it merges, and seen within minutes when it is not"
number: 480
group: ready
status: written 2026-12-02 (UTC), the night every client deploy failed for two hours and nobody saw it · read in the workflows on main the same night · the one mend of that night is merged · nothing else is built · step 1 is a measurement
summary: >
  On 2026-12-02 a merged change put the words of a source file's name in a comment in the page's
  shell. The deploy's own check refuses a built page that holds those words. Every client deploy
  failed for almost two hours. Twenty-nine merges sat on main and not on the live site. No thread
  saw it, since each read its merge and none read the deploy. The check that failed runs only
  after the merge, because only the deploy builds the client. This card moves that check to where
  a PR fails on it, makes a failed deploy on main reach a person or a session, and gives a way to
  read which commit is live. Step 1 measures what a build would add to the merge queue.
next: Step 1, the measurement. How long a build and the deploy's own checks take on a runner, against the merge queue's time today.
ask: owner · decide · Four picks are on the card's table. Who is told when a deploy on main fails, and how?
size: M as a train of six (XS · S · S · S · S · XS); left: all six
blocker: Step 1 has none. Step 3 waits on step 1's number and on call 1.
opinion: build — twenty-nine merges went unseen on the live site for two hours, and the same hole is open for any change to the page's shell
mockup: not required — workflows and scripts. No screen changes.
---

# A broken client deploy is caught before it merges (#480)

## The ask

The owner, 2026-12-02 (UTC), in the managing session of run 17:

> We have 5% fable left, are there any more cards we can add now that we were defering?

The pick of this card is the managing session's, from what went wrong that night.

## What happened on 2026-12-02

Times are UTC and were read on GitHub that night.

- PR #10612 merged. It put the words `src/main.tsx` in a comment in `index.html`.
- The deploy builds the page, then checks it. One check refuses a built `index.html` that holds
  `main.tsx`. It is there to catch a page that still points at its source file. The comment
  tripped it.
- The first deploy run failed at 14:29. Eight runs failed in all, the last at 16:15. Other runs
  in between were replaced while they waited, as the deploy's one-at-a-time rule does.
- A count of main's commits gives twenty-nine merges from #10612 to the mend. None of them
  reached the live site in that time.
- PR #10655 merged at 16:25. It reworded the comment and added one test. The deploy run of that
  merge passed.
- By the managing session's account, no thread saw the failure. Each read that its PR had merged.
  None read the deploy.

## What is true today, read on `main` at `edab975514`

- **Only the deploy builds the client.** `ci.yml` runs on a PR and on the merge queue's build. It
  holds no `vite build` and no `npm run build`. `deploy.yml` runs on a push to `main`.
- **The deploy has no checks job of its own.** Its header says why: the merge queue already ran
  them, and a copy cost 22 minutes a deploy until 2026-10-27.
- **The checks that failed are inline shell.** They are the *Verify build output* step of
  `deploy.yml`, near line 104. It wants `.nojekyll`, `index.html` and `404.html`, a built asset
  named in the page, and no `main.tsx` in it.
- **`CLAUDE.md` warns of part of this.** It says to run `npm run build` before merging a change
  to a glob, an asset import or `vite.config.ts`. It does not name `index.html`.
- **One deploy runs at a time,** and only the newest waiting run is kept. So a failing deploy
  does not pile up. It also means a failure is one red run among replaced ones, easy to miss.
- **A failed deploy tells nobody.** `deploy.yml` has no step that runs on failure.
- **Nothing on the live site names its commit.** A search of `vite.config.ts`, `deploy.yml` and
  `index.html` found no build stamp. The live `sw.js` names the build's files, which is how a
  thread checks one change today.
- **The deploy's header gives its budget:** the build about 7 minutes, the deploy under one.
- **The one mend of that night** is a test that holds `index.html` free of those words
  (`src/lib/entryLoadGuard.test.ts`). It covers that one string and no other check of the step.

## The steps, one PR each

1. **Measure. Nothing is built. (XS)** Two numbers, written on this card. How long `npm run
   build` and the verify step take on a runner. How long the merge queue's build takes today.
2. **The deploy's checks become one script. (S)** `scripts/check-built-page.mjs` holds what the
   inline shell holds, with a test for each refusal. `deploy.yml` calls it. Nothing else changes.
3. **A PR fails on it. (S)** Where the build runs is call 1. The script of step 2 runs after it.
   `CLAUDE.md`'s sentence on the build is amended in the same PR.
4. **A failed deploy on main reaches someone. (S)** How is call 2. The pick is one GitHub issue
   that a failed run opens and the next green run closes.
5. **Which commit is live. (S)** The build writes a small file beside the page with its commit
   and its time. `npm run check:live` reads it from the live site and says how many merges
   behind `main` it is.
6. **The rule, where threads read it. (XS)** `AGENTS.md` and the hand-off prompts say that a
   thread which merges a client change reads the deploy, by step 5's check, and not the merge
   alone.

## The owner's answers, 2026-12-02 (UTC)

The managing session of run 18 put the card's four calls to the owner, each with its pick. The owner's words are quoted as that session relayed them:

> e. all your picks

So all four picks stand.

1. **The build runs on the merge queue's build alone.** The pick was made on the condition that step 1 says it adds little.
2. **One GitHub issue tells of a failed deploy.** A failed deploy opens it and the next green one closes it.
3. **A failed deploy does not stop the merge queue.**
4. **The live commit is read from a small file beside the page,** with the commit and the time.

Steps 3, 4 and 5 wait on no call now.

## The four calls as they were asked, all answered

| # | Question | Your pick | The other way |
| --- | --- | --- | --- |
| 1 | Where does the build run before a merge? | **On the merge queue's build alone,** if step 1 says it adds little. Every merge is then covered, and a PR's own run stays fast. | On a PR that touches `index.html`, `vite.config.ts` or `public/` alone. Cheaper, and it misses a break from any other file. |
| 2 | Who is told when a deploy on `main` fails? | **One GitHub issue,** opened by the failed run and closed by the next green one. A session reads it with `gh`, and a person gets GitHub's own mail. | A push to the devs' phones from the app. Faster to a person, and it needs a function and a secret in the workflow. |
| 3 | Does a failed deploy stop the merge queue? | **No.** The issue says how many merges wait. A stop would hold every thread for one red run. | Yes. Nothing more piles up behind a broken deploy. |
| 4 | How is the live commit read? | **A small file beside the page,** with the commit and the time. | From the file names in the live `sw.js`. It changes nothing in the build, and it names no commit. |

## How to verify

- **Step 2.** The script refuses a made-up `dist` for each of its reasons, in a test.
- **Step 3.** A throwaway PR puts `main.tsx` in a comment in `index.html`. It must fail before
  the merge. It is closed, never merged.
- **Step 4.** A run started by hand on a branch that breaks the build opens the issue. The next
  green run closes it.
- **Step 5.** After a merge, the check reads the new commit on the live site within the deploy's
  budget.

## Where it stands

Written on 2026-12-02 (UTC). The comment is reworded and one test holds it. Nothing else on this
card is started.

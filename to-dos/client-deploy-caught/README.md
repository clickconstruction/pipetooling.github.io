---
name: "A broken client deploy is caught before it merges, and seen within minutes when it is not"
number: 480
group: close
status: built 2026-12-03 (UTC) · all six steps are on main · a broken page was read turned back on a runner, and the live site was read naming its merge 14 minutes after it · left: the by-hand proof that a failed deploy opens the issue and the next green one closes it
summary: >
  On 2026-12-02 a merged change put the words of a source file's name in a comment in the page's
  shell. The deploy's own check refuses a built page that holds those words. Every client deploy
  failed for almost two hours. Twenty-nine merges sat on main and not on the live site. No thread
  saw it, since each read its merge and none read the deploy. The check that failed runs only
  after the merge, because only the deploy builds the client. This card moves that check to where
  a PR fails on it, makes a failed deploy on main reach a person or a session, and gives a way to
  read which commit is live. Step 1 measures what a build would add to the merge queue.
next: The by-hand proof of step 4, on a yes, since GitHub mails the issue it opens. A throwaway branch fails a deploy on purpose, the issue is read opened, the next green deploy of main is read closing it, and the branch is deleted. Then this card closes on a word.
ask: owner · decide · May a throwaway branch fail a deploy on purpose, to see the issue open and close? GitHub mails that issue.
size: M as a train of six (XS · S · S · S · S · XS); left: the by-hand proof (XS)
blocker: A yes for the by-hand proof. It opens a real GitHub issue, and GitHub mails it to whoever watches the repo.
ver: v2.9211 · 9215 · 9253 · 9254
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

## The four calls as they were asked, all answered

| # | Question | The answer | The other way, not taken |
| --- | --- | --- | --- |
| 1 | Where does the build run before a merge? | **On the merge queue's build alone,** if step 1 says it adds little. Every merge is then covered, and a PR's own run stays fast. | On a PR that touches `index.html`, `vite.config.ts` or `public/` alone. Cheaper, and it misses a break from any other file. |
| 2 | Who is told when a deploy on `main` fails? | **One GitHub issue,** opened by the failed run and closed by the next green one. A session reads it with `gh`, and a person gets GitHub's own mail. | A push to the devs' phones from the app. Faster to a person, and it needs a function and a secret in the workflow. |
| 3 | Does a failed deploy stop the merge queue? | **No.** The issue says how many merges wait. A stop would hold every thread for one red run. | Yes. Nothing more piles up behind a broken deploy. |
| 4 | How is the live commit read? | **A small file beside the page,** with the commit and the time. | From the file names in the live `sw.js`. It changes nothing in the build, and it names no commit. |

## The owner's answers, 2026-12-02 (UTC)

The managing session of run 18 put the card's four calls to the owner, each with its pick. The owner's words are quoted as that session relayed them:

> e. all your picks

So all four picks stand.

1. **The build runs on the merge queue's build alone.** The pick was made on the condition that step 1 says it adds little. *Step 1's measurement*, below, says it stands on its numbers.
2. **One GitHub issue tells of a failed deploy.** A failed deploy opens it and the next green one closes it.
3. **A failed deploy does not stop the merge queue.**
4. **The live commit is read from a small file beside the page,** with the commit and the time.

Steps 3, 4 and 5 wait on no call now.

## Step 1's measurement, made 2026-12-02 (UTC)

Read from GitHub's own record of finished runs, with `gh`. Nothing was run and nothing was built.
The runs are the last twelve green deploys of `main` and the last twelve green builds of the merge
queue, all from 2026-12-01 23:44 to 2026-12-02 18:36 UTC.

**The build, on a runner.**

| What | Time | From |
| --- | --- | --- |
| The deploy's **Build** step, `npm run build` | 6 min 26 s to 10 min 12 s. The middle of twelve is 7 min 40 s. | twelve runs |
| Of that, the typecheck (`scripts/tsc-build.mjs`) | 4 min 32 s to 7 min 40 s | four runs' logs |
| Of that, the `vite build` with the share pages and the worker | 1 min 55 s to 2 min 31 s | the same four |
| The **Verify build output** step | under 1 second, every time | twelve runs |
| The whole build job, with checkout, install and Chromium | 8 min 52 s to 13 min 34 s. The middle is 12 min 3 s. | twelve runs |

**The merge queue's build today.**

| What | Time | From |
| --- | --- | --- |
| A build with a code change in it, start to green | 12 min 48 s to 16 min 33 s. The middle of nine is 15 min 8 s. | nine runs |
| Its longest job, a shard of the tests | about 16 minutes | one run read by job |
| Its **typecheck, lint and the checks** job | about 5 min 20 s | two runs read by job |
| A build with docs alone in it | about 5 min 25 s | two runs |

**What the numbers say for call 1.**

- Most of `npm run build` is a typecheck the queue's build already makes. The part only the deploy
  makes today is the `vite build`, about 2 to 2.5 minutes, and the verify step, under a second.
- **As a job of its own on the queue's build,** the `vite build` and the script of step 2 take
  about 4 to 5 minutes with checkout and install. With Chromium for the share cards it is up to 3
  minutes more on a cold runner. That is under the 15 minutes a code build waits on its tests. So
  it adds nothing to the wait of a build with code in it. It costs one more runner for those
  minutes. The queue's build already takes 4 runners of the org's 20.
- **A build with docs alone** is green in about 5.5 minutes today. A build job beside it would be
  about as long, so it adds little there, and nothing if such a build skips it.
- **Inside the typecheck job instead,** the same work makes that job about 8 minutes, still under
  the tests. It takes no runner more.
- So the pick of call 1 stands on these numbers: the merge queue's build alone.

Not measured: a `vite build` with no typecheck before it was never run alone on a runner, so the
2 to 2.5 minutes is read from inside the deploy's logs. Whether the share cards' Chromium must be
installed for the check, or the build can skip the cards there, was not read.

## How to verify

- **Step 2.** The script refuses a made-up `dist` for each of its reasons, in a test.
- **Step 3.** A throwaway PR puts `main.tsx` in a comment in `index.html`. It must fail before
  the merge. It is closed, never merged.
- **Step 4.** A run started by hand on a branch that breaks the build opens the issue. The next
  green run closes it.
- **Step 5.** After a merge, the check reads the new commit on the live site within the deploy's
  budget.

## Where it stands

Read on `main` at `e5691aeb13`, 2026-12-03 (UTC). All six steps are on `main`. One proof is left, and it waits on a yes.

- **Step 1, the measurement: made** on 2026-12-02 (UTC), from GitHub's record of finished runs. It is under *Step 1's measurement*. Nothing was built.
- **The four calls: answered** on 2026-12-02 (UTC), each by the card's pick. They are under *The owner's answers*.
- **Step 2, the deploy's checks as one script: on `main`** (v2.9211, pull request #10695, merged 2026-12-02 22:31 UTC). `scripts/check-built-page.mjs` over `scripts/lib/builtPage.mjs`, a test for each refusal, and `deploy.yml`'s **Verify build output** step runs it. Its first deploy was read green (run 46985831106): the step printed the page and the line *Build output verified*.
- **Step 3, the build on the merge queue's build: on `main`** (v2.9253, pull request #10747, merged 2026-12-03 03:47 UTC). A fourth job in `ci.yml`, **build the page and check it**, runs `vite build` and step 2's script in the merge queue alone. Its first run was that pull request's own queue build (run 47028360142): green, 3 min 32 s for the whole job, the `vite build` 2 min 3 s, the page verified. Before the merge it was proven on a runner by a throwaway pull request (#10697, closed and never merged): a clean page read green (run 46961835437), and a page with the source file's name in a comment read red at the check, after a build that passed (run 46968509673).
- **Step 4, one issue from a failed deploy: on `main`** (v2.9215, pull request #10700, merged 2026-12-02 22:36 UTC). It is a workflow of its own, `deploy-issue.yml`, started when a deploy run finishes, so the deploy never waits on it. Read on 2026-12-03 at 03:36 UTC: it had run 31 times, each green, and each planned nothing after a green deploy. No deploy has failed since, so no issue has ever been opened. **Its by-hand proof is not made.** It opens a real issue that GitHub mails, so it waits on a yes.
- **Step 5, the live commit: on `main`** (v2.9254, pull request #10748, merged 2026-12-03 03:17 UTC). The deploy writes `build.json` beside the page, and `npm run check:live` reads it and says how many merges are not live. Read on the live site at 03:32 UTC: `npm run check:live -- 10748` exited 0, 14 minutes after the merge. The file named the deploy's commit and its run (47026471355).
- **Step 6, the rule: on `main` with this card's own pull request.** `AGENTS.md` item 9 says a thread that merges a client change reads it on the live site with `npm run check:live`, never the merge alone. `docs/TROUBLESHOOTING.md` → *A deploy of `main` that failed* holds how the check, the issue and the queue's build job work. The hand-off prompts live outside the repo. Asked on 2026-12-03 (UTC) whether they may be amended to say the same, the person at the keyboard said yes, as the managing session of run 19 relayed it. That session amends them.

## Left to do

1. The by-hand proof of step 4, on a yes. A throwaway branch whose `deploy.yml` is one job named `build` that runs `exit 1`, with its `concurrency` group renamed so it never holds the real one, started with `gh workflow run deploy.yml --ref <branch>`. The issue is read opened with the label `deploy-failed`. The next green deploy of `main` is read closing it. The branch is deleted.
2. This card closes on a word, once that proof is read.

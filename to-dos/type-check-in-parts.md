---
name: "The type check in parts: three programs and the memory line are built; the app program is cut by project references, by layer, and steps 1, 2, 3 and 4a of that train are built: the layering check, the role type's home, the lowest layer reading nothing above it, and that layer as a project the three programs read as declarations; the build's check runs the two projects as two processes; step 6a is built: the components, hooks and contexts are a second project the pages and the tests read as declarations"
number: 434
group: ready
status: measured 2026-11-24 on a GitHub runner and a dev Mac · the whole program needs 12.0 to 12.3 GB and grows about 190 MB a day · v2.8482 sized the heap from the machine · PR 1 built the same day (v2.8505): npm run typecheck runs three programs, the largest 8.6 GB, and the build checks the app part alone · PR 2 built 2026-11-27 (v2.8696, its line corrected in v2.8707): every tsc ends with a line on its memory and warns from four fifths of its cap · measured again 2026-11-27: the largest part peaks at 9.3 GB, 70% of a runner's cap; no short list of heavy files; the typed database client holds 80 MB; TypeScript 7 is five times as fast and no lighter · PR 3's way chosen 2026-11-27: project references, by layer first · sized the same day as a train of its own · its step 1 built (v2.8749): check:layers refuses a new import that reaches up a layer · one measure run read what declarations cost and save: 2 exports to mend, and the lowest project alone takes the largest part from 9.3 to 7.3 GB · its step 2 built (v2.8757): the type UserRole lives under src/types, and the list fell from 232 rows to 140 · its step 3's first PR built (v2.8788): five shared pieces' types have homes under src/lib, and the list holds 126 rows · its second built (v2.8793): nine feature folders' types have homes under src/lib, the list holds 104 rows, and CLAUDE.md states the rule · its third built (v2.8804): the job window's, the Lien desk's papers' and People's types have homes under src/lib, and the list holds 83 rows · its fourth built (v2.8814): what the lowest layer read from 19 hooks and one context has a home under src/lib, the list holds 54 rows, all the hooks', and step 3 is done · step 4a's first PR built (v2.8840): the lowest project's config stands alone and checks clean, and the database client's export has its type written out · its second built (v2.8849): the three programs and the build's check read the project's declarations, the largest holds about 6.6 GB on a dev Mac where it held about 9, and step 4a is done · the build's tsc -b held 10.1 GB on a runner with both projects in one process, 74% of its cap, so it runs them as two processes (v2.8901) · step 6a built (v2.8919): the components, hooks and contexts are a project of their own, the five parts took 5:52 cold on a dev Mac where four took about 10:40, and the short way to the big cut is done · on a runner, cold, v2.8919's own queue build took 8:44 for the five parts where the four took 13:50, and its largest, the middle project, holds 6.0 GB, 44% of the cap · the deploy's three processes hold 6.0 GB at most where two held 6.5 · the list of edge kernels is read one file at a time, in about 350 MB · scripts/layers-allowed.txt is empty (#10333)
summary: >
  One tsc over all of src needed 12.3 GB of heap on 2026-11-24 and grew about 190 MB a day, and a
  GitHub runner can give about 13.3 GB. Since v2.8505 the check runs the same files as three
  programs by plain include lists, which need 8.1, 6.5 and 8.6 GB, with no project references.
  That leaves a runner about 4.7 GB over the largest part, four to five weeks at today's pace.
  Since v2.8696 every tsc ends with a line on its memory, and warns from four fifths of its cap.
  Left: cut the app program itself. Measured on 2026-11-27, nothing cheap cuts it: the memory follows
  the lines of code, so only fewer source files in one program does. That is project references,
  by layer first. Since v2.8749 a check refuses a new import that reaches up a layer. A measure run of
  2026-11-27 says the lowest project alone takes the largest part from 9.3 to 7.3 GB, for one mend.
  This card holds the numbers, the plan, the train's sizes and the measuring script.
next: Step 6b, on the owner's word of 2026-11-29 ("go on to step 6b"): the components by feature area, as a train the card sizes under *Step 6b, planned 2026-11-30*. Its first PR is a third project, areas, holding the nine feature folders nothing under them reads, with no import to turn round; the PRs after it each turn a few imports round and add their folders, ending with jobs. Read a runner's lines after the first. It can take the largest part from 6.0 GB to about 4.5 GB and no lower: the lowest project is next largest.
size: M as a train of three (M · S · L); PR 3 (L) is a train of its own, sized in the card; its steps 1, 2 and 3 (S, S, M) are built; its step 4a (M) is built in two PRs and its step 6a (M) in two; the short way is done; left: 6b (L), on its own yes
blocker: none
ver: v2.8482 · 8505 · 8696 · 8707 · 8749 · 8757 · 8788 · 8793 · 8804 · 8814 · 8840 · 8849 · 8901 · 8919
opinion: build 6b a folder set at a time, the cheapest first, and stop when the middle project is no longer the largest part — past that point a cut of the components saves time and no peak, and the next cut that lowers the peak is src/lib's
mockup: not required — build tooling, no screen
---

# The type check in parts (#434)

## The ask

From the session brief of 2026-11-24: *the whole-program typecheck now peaks at the heap cap itself.
Measure how much headroom is left, on CI and on a dev Mac, and ship the smallest change that gives it
room.* And for a real cut in what one tsc holds: *do not build it in this session: write the numbers
and the plan into a punch-list card.*

The smallest change shipped as v2.8482. Its fragment, `docs/recent-features/v2.8482.md`, has every
run. This card is the real cut. Its first PR shipped as v2.8505, and
`docs/recent-features/v2.8505.md` has what the three programs measured once built.

## Where it stands

- **The whole program needs 12.0 to 12.3 GB** on main at 20e3f849e (v2.8442): 21,677 files,
  2,624,994 lines of TypeScript, 31.4 million instantiations. With room and a collection forced at
  the end it holds 12,334 MB.
- **Under the old fixed 12,288 MB it had no room.** A cold `tsc -p` died of heap on a runner and on a
  48 GB Mac. The deploy's cold `tsc -b` passed with 12,060 MB live, collecting back to back.
- **v2.8482 gives a 15,700 MB runner 13,312 MB** and a big Mac 16,384 MB. For one program that was
  about 1.0 to 1.3 GB of room on a runner.
- **A runner has little more to give.** Its other processes hold 1,000 to 1,250 MB and tsc holds about
  265 MB over its cap, so about 14,100 MB is the most a cap could ever be there.
- **It grows about 190 MB a day.** About 10,050 MB on 2026-11-13, about 12,200 MB on 2026-11-24. Six
  days added 881 merges and about 222,000 lines under `src`. Each line costs about 4.7 KB of heap.
- **As one program, a runner's room lasted five to seven days.** After that the deploy's cold
  `tsc -b` would have died, and so would the check of any pull request that changes the lockfile,
  a tsconfig or the eslint config.
- **PR 1 is built (v2.8505).** `npm run typecheck` runs three programs. On a runner the three took
  11:42 cold and 0:38 warm and peaked at 9,482 MB resident, all clean. The largest part holds
  8,607 MB at the end, which leaves a 13,312 MB cap about 4.7 GB. The build's `tsc -b` checks the
  app part alone: 5:05 cold and 8,813 MB resident, against about 10 minutes and 12,536 MB.
- **That is four to five weeks, not a year.** The largest part is 70% of the whole, so it grows
  perhaps 130 MB a day. PR 3 is what is left.
- **PR 2 is built (v2.8696).** Every tsc that answers ends with one line: its time and the most it
  held resident, against its cap. Where tsc still held its program as it exited, the line also
  names the heap it ended holding after a collection, the number in the tables below. The build's
  `tsc -b` does; a part's `tsc -p` mostly does not, so its line is the peak alone (v2.8707). A run
  that held four fifths of its cap gets a `NEAR ITS HEAP` line and, on GitHub Actions, a warning on
  the run's page. Its exit code is tsc's.
- **On 2026-11-27 the largest part peaked at 9,337 MB cold**, 70% of a runner's 13,312 MB cap. The
  warning starts at 10,650 MB. The app program ended holding 7,995 MB on the deploy, against
  8,087 MB measured the same way on 2026-11-24.
- **PR 3's step 1 is built (v2.8749).** `npm run check:layers` fails a pull request that adds an
  import reaching up a layer, a type included. The 232 that did that day are rows of
  `scripts/layers-allowed.txt`, a list that only shrinks.
- **PR 3's step 2 is built (v2.8757).** The type `UserRole` lives in `src/types/userRole.ts`, and
  the sign-in hook exports it again. 92 files of the lowest folders read it from its home, and the
  list holds 140 rows: 86 of the lowest folders' in 79 files, and 54 of the hooks' in 39.
- **PR 3's step 3 is under way (v2.8788).** Its first PR of four gave five shared pieces' types a home
  under `src/lib`: the searchable list's options, a tour's stop, a report as its window draws it, a
  bank transaction's job share and a confirm window's options. Each upper file exports its type
  again. The list holds 126 rows: 72 of the lowest folders' in 65 files, and the hooks' 54.
- **Its second PR is built (v2.8793).** The types and constants the lowest layer read from nine
  feature folders have homes under `src/lib`: bids, contracts, customers, estimates, gc, materials,
  pay, prospects and schedule. One hook's type moved down with them, since two of the types extend
  it. The list holds 104 rows: 50 of the lowest folders' in 45 files, and the hooks' 54. `CLAUDE.md`
  states the rule in one line, on the person's yes of 2026-11-28.
- **Its third PR is built (v2.8804).** The types and constants the lowest layer read from the job
  window's Activity panel, `components/jobs` and `components/people` have homes under `src/lib`.
  `PersonKind` moved down from the roster hook with them, which mended two of the fourth PR's rows.
  The list holds 83 rows: 29 of the lowest folders' in 26 files, and the hooks' 54.
- **Its fourth PR is built (v2.8814), and step 3 with it.** What the lowest layer read from 19 hooks
  and one context has a home under `src/lib`, 11 of the 29 rows a value. One hook that lived under
  `src/lib` moved up to `src/hooks`. The list holds 54 rows, all the hooks', in 39 files. No file of
  the lowest folders reads a layer above it.
- **Step 4a is built in two PRs (v2.8840, v2.8849): the three programs read the lowest project as
  declarations.** `tsconfig.lowest.json` is `src/lib`, `src/utils`, `src/types` and `src/constants`
  without their tests, with the 341 edge kernels they import, which
  `npm run gen:lowest-project` writes into `scripts/lowest-kernels.json`. The one export a
  declaration could not name, `supabase` in `src/lib/supabase.ts`, has its type written out.
  `npm run typecheck` runs the project first and then the three, which name it in `references`. The
  build's `tsc -b` builds it first by the same command. Both write the kernel list before tsc reads
  it, so a list one kernel behind fails nothing, and CI warns when the committed copy is behind.
- **What step 4a measured, cold on a dev Mac on 2026-11-29**, by tsc's own *Memory used*: the app
  part 6,618 MB in 4:35, `tests-rest` 6,443 MB in 4:20, `tests-lib` 4,662 MB in 0:41, the project
  itself 1:02. The build's `tsc -b` holds 6,925 MB resident at most, both projects in one process.
  A runner's numbers are the cold lines of v2.8849's own runs, to be read against the 13,312 MB cap.
- **On a runner, cold, v2.8849's own queue build read** `lowest` 1:27 at 4,430 MB, the app part 5:21
  at 6,530 MB, `tests-lib` 1:17 at 4,501 MB and `tests-rest` 5:45 at 7,377 MB, 54% of a 13,568 MB
  cap. The deploy's `tsc -b` read more than any of them: 10,078 MB resident on 2026-11-29, 74% of
  the cap, with the lowest project and the app in one process.
- **The build's check is two processes (v2.8901).** `scripts/tsc-build.mjs` runs `tsc -b` on the
  lowest project and then `tsc -b` on the app part, one process after the other
  (`buildRuns` in `scripts/lib/typecheckParts.mjs`). The second finds the lowest project up to date
  and reads its declarations, so no process holds both programs. `--force` forces both: the first by
  the flag, the app by its build info removed. The first deploy after it read `lowest` 1:14 at
  4,441 MB and the app 4:41 at 6,542 MB, 48% of the cap.
- **Step 6a is built (v2.8867, v2.8919): the components, hooks and contexts are one project.**
  `tsconfig.middle.json` is `src/components`, `src/hooks` and `src/contexts` without their tests. It
  reads the lowest project's declarations and writes its own under `.cache/typecheck/middle`, and the
  three programs name both projects in `references`. Nothing had to be untangled past v2.8867's
  three imports: its first check answered five TS6307, all edge kernels only a component imports,
  and those joined the one generated list (348 kernels). `npm run typecheck` runs five parts and the
  build runs tsc three times, a process each.
- **What step 6a measured, cold on a dev Mac on 2026-11-29:** `lowest` 0:51, `middle` 3:22, the app
  part 0:28, `tests-lib` 0:34, `tests-rest` 0:37: 5:52 where the four took about 10:40. The middle
  project is the largest program, 6,178 MB by tsc's own *Memory used* with 856,280 lines; the app
  part holds 1,661 MB resident and `tests-rest` 2,654 MB.
- **On a runner, cold, v2.8919's own queue build read** (2026-11-29, a 13,568 MB cap) `lowest` 1:23 at
  4,450 MB, `middle` 4:40 at 5,991 MB, the app part 0:34 at 1,621 MB, `tests-lib` 1:08 at 4,380 MB
  and `tests-rest` 0:59 at 2,608 MB: 8:44 where v2.8849's four took 13:50, and the largest holds 44%
  of the cap where it held 54%. The pull request's own run read 7:22, the middle project at 5,660 MB.
  The measure run of 2026-11-27 had put the middle project at 6,875 MB at most.
- **The first deploy after it** (`4a70917b9`) ran tsc three times: `lowest` 1:24 at 4,451 MB, `middle`
  4:47 at 6,040 MB, 45% of the cap, the app 0:33 at 1,580 MB. As two processes the most held was
  6,542 MB, 48%; as one, 10,078 MB, 74%.
- **The list of edge kernels is read one file at a time (v2.8919's last commit).** As first written
  for step 6a the reader built one TypeScript program over both projects' folders. That held about
  1.9 GB on the pull request's own run and went past Node's default 2 GB heap on the merge queue's
  build, where the abort took the type check down and dropped the pull request from the queue. It
  now parses a file, resolves its imports as tsc does and lets the tree go: the same 8,272 files and
  348 kernels, in about five seconds and 350 MB. A dev Mac's default heap is 4 GB, so no Mac showed it.
- **`scripts/layers-allowed.txt` is empty (#10333).** The hooks' 54 rows are mended: nine were import
  lines alone, 20 types and nine values moved to homes under `src/lib`, two hooks that lived under
  `src/components` moved up to `src/hooks`, and four hooks moved into the folder of what they draw.
  `src/lib/layers.test.ts` holds the list empty, so no import reaches up a layer anywhere in `src`.

## What was measured for the cut

On a runner (ubuntu-latest, Node 20, TypeScript 5.6.3), cold, cap 14,336 MB, a collection forced at
the end with `--expose-gc`. MB are V8's.

| Program | Files | Lines | Instantiations | In use at the end | Peak resident | Wall |
|---|---|---|---|---|---|---|
| the whole of `src`, as today | 21,677 | 2,624,994 | 31.4 M | 12,334 | 12,606 | 7:17 |
| `src` without `*.test.ts` and `*.test.tsx` | 15,539 | 1,748,658 | 29.5 M | 8,072 | 9,061 | 5:02 |
| the tests under `src/lib` and what they import | 9,647 | 1,341,199 | 12.4 M | 6,524 | 7,133 | 1:22 |
| the tests outside `src/lib` and what they import | 10,344 | 1,815,560 | 27.8 M | 8,578 | 9,085 | 6:37 |
| the whole of `src`, `incremental` off, cap 12,288 | 21,677 | 2,624,994 | 31.4 M | 12,305 | 12,470 | 12:21 |

What this says:

- **Three programs by plain `include` lists fit.** The largest needs 8.6 GB against 12.3 GB whole.
  That is 3.7 GB under the old cap, about three weeks of growth for that part, and the test parts
  can be cut again the same way.
- **No project references are needed for PR 1.** A program is its `include` list and everything that
  list imports. App code that tests import is checked again in the test programs, which costs time
  and not correctness.
- **The cost is time.** Cold, the three take 13 minutes one after the other against 7 for the whole
  with room. Warm, each is seconds.
- **Turning `incremental` off saves nothing** (12,305 against 12,334).
- **The weight is in the app, not the tests.** The app without tests is 29.5 of the 31.4 million
  instantiations. The `src/lib` tests and what they import are 12.4 million and check in 68 seconds.
  The tests outside `src/lib` pull in the components and pages and take 372 seconds.
- **The tests-outside-lib program printed `error TS` lines** the whole program does not. PR 1 found
  them: `window.__lens` was declared with a `declare global` inside `src/lib/lens/seal.ts`, a module
  that program did not load. It moved to `src/lib/lens/lensWindow.d.ts`, each test program takes
  every `.d.ts` under `src`, and a test refuses the next one.
- **A two-program split was measured and not taken.** The app and the tests outside `src/lib` as one
  program, beside the `src/lib` tests, is two minutes quicker cold (7:50 and 1:52 against 11:42 in
  all) but its larger program holds 9,384 MB, 0.8 GB more than the largest of three.

## Measured 2026-11-27

All from the `typecheck-434` thread of that day's run. MB are V8's. *Peak* is the peak resident size.

**TypeScript 5.6.3, the three parts cold, on a GitHub runner** (15,983 MB, cap 13,568 MB; the peaks
are the new memory line's), against 2026-11-24:

| Part | Time | Peak | Peak on 11-24 | Grew in three days |
|---|---|---|---|---|
| app | 5:35 | 8,857 | 8,778 | 79 |
| tests-lib | 1:49 | 7,363 | 7,197 | 166 |
| tests-rest | 6:17 | 9,337 | 9,137 | 200 |

- All three took 13:41 and were clean.
- That is 26 to 67 MB a day, under the 130 MB a day this card assumed. Three days is a short line
  to read a pace from: those days added about 11,000 lines a day, where the six days before
  2026-11-24 added about 37,000 a day.
- **The deploy's `tsc -b` of the app part**, cold, on a 15,701 MB runner: 5:49, 7,995 MB held after
  a collection, 9,357 MB peak. The same measure read 8,087 MB on 2026-11-24.

**TypeScript 7.0.2, the same three parts, on the same size of runner** (4 cores):

| Part | Time | Peak | On one thread: time, peak |
|---|---|---|---|
| app | 1:04 to 1:06 | 10,103 to 10,464 | 1:46, 8,612 |
| tests-lib | 0:36 to 0:38 | 7,060 to 7,639 | not run |
| tests-rest | 1:06 to 1:10 | 10,571 to 10,971 | 1:59, 9,118 |

- **Five times as fast, and no lighter.** By default it holds 1.1 to 1.6 GB more than 5.6 on the
  two largest parts. On one thread it holds about the same and is three times as fast.
- It has no heap cap of its own. Its limit is the machine, and its default peak leaves a runner
  about 4 GB, the room 5.6 has under its cap.
- The repo's config does not run as it stands: `baseUrl` is removed and `paths` must start with
  `./`. Without `types` named it prints 61 errors of a missing `google` name.
- With those set: 7 errors in 6 files in the app and 15 in 10 files in the tests under `src/lib`,
  about 20 lines in about 14 files. About 14 are a `Uint8Array` handed to a `Blob` or a
  `BufferSource`, 2 are a `??` whose right side is never reached, 1 is an expression that is
  always nullish.
- `typescript-eslint` 8.74 accepts TypeScript under 6.1, so eslint and the tests that import the
  compiler's API would stay on 5.6.

**The app program traced** (`--generateTrace`, a dev Mac, alone under the lock; the counts in the
first line are the plain run's of the same day, since a trace adds to them):

- 15,972 files, 1,781,836 lines, 3.36 million types, 12.2 million symbols, 29.8 million
  instantiations, 253 s of check.
- **No short list of files holds the time.** 14,708 files were checked. The 10 slowest hold 6%, the
  100 slowest 27%, the 1,000 slowest 72%. The slowest took 2.9 s.
- By folder: `components/jobs` 21%, `components/bids` 10%, `pages` 6%, `components/people` 5%,
  `components/gc` 5%. All of `src/lib` is about 12%.
- 12% of the types are declared inside the database client's library, 12% are arrays, 12% string
  literals, 35% have no declaration.

**The app program with the database client untyped** (the one client and the 117 files that name
its type, on a dev Mac, plain and then untyped, back to back):

| | Plain | Untyped | |
|---|---|---|---|
| Heap held after a collection | 8,011 | 7,934 | 77 less |
| Instantiations | 29.8 M | 23.1 M | 22% fewer |
| Check time | 253 s | 227 s | 10% less |
| Errors | 0 | 196 | |

- **The typed client holds about 80 MB of the 8 GB.** It costs time, not memory.

**What it adds up to.** The memory follows the lines of code in one program, about 4.5 KB a line.
A warm program that only parses holds about 3.2 GB of the 8, and the check adds the rest across
every file. No one shape, library or compiler takes it away. Only a program with fewer source files
holds less.

## The plan

**PR 1 (M): three programs behind the same two commands. Built, v2.8505.** What CI checks did not
change: every file under `src` is still checked, by `npm run typecheck`. As built:

- Three configs that extend `tsconfig.json`, each with its own `tsBuildInfoFile` under
  `.cache/typecheck/`: the app (`src` without tests), the tests under `src/lib`, the tests elsewhere.
  `tsconfig.json` stays the whole program for editors.
- `scripts/typecheck-queued.mjs` runs the three one after the other under the one lock, through
  `scripts/lib/runTsc.mjs`, and keeps going past a part that fails so every part's errors print. The
  exit code is the worst part's.
- A unit test holds that every `.ts` and `.tsx` file under `src` is in at least one of the three
  `include` sets, so a new folder cannot fall outside the check.
- The build's `scripts/tsc-build.mjs` checks the app program alone. The tests do not ship, and the
  merge queue's `checks` job has already checked them.
- `warm-caches.yml` and `ci.yml` cache `.cache` whole, so the three build-info files ride the one
  cache. The key's `hashFiles` list in both takes the three config files, and
  `scripts/check-workflow-parity.mjs` holds the two keys equal.
- `npm run typecheck:config` and the lint of the config files (#9621) are untouched.
- Measured with the script below on a throwaway branch: each part's peak, cold and warm.

**PR 2 (S): the peak on every CI run. Built, v2.8696.** The third way of the row on the type check's
memory in `to-dos/owner-decisions-pending.md`. As built:

- A hook preloaded into tsc (`scripts/lib/tscMemoryHook.cjs`) writes the heap in use and the peak
  resident size as tsc exits. `scripts/lib/runTsc.mjs` prints them as each part's last line, with the
  time, for `npm run typecheck` and for the build's `tsc -b`.
- CI forces a collection first. A dev machine does not, unless `TYPECHECK_COLLECT=1`.
- The heap number is the program's only where tsc still holds its program as it exits. The line
  leaves it out when it is under a quarter of the peak (v2.8707): three cold parts that had held
  7 to 9 GB read about 30 MB.
- It warns and does not fail, from 20% of the cap and not 10%. A fail would stop every merge and the
  deploy about ten days before the heap would, with a check that still passes. A fifth of a
  runner's cap is about three weeks at 130 MB a day.
- The deploy's `tsc -b` is cold on every merge, so its line is the app program's cold number, daily.
- The warning reads the larger of the two numbers, so it was right on every run measured.

**PR 3 (L): the app program itself.** It is 8.0 GB and grows with the app's lines. Its way is
project references, by layer first: the answer of 2026-11-27 to the four ways was *Start the split
now*, and the train is sized in *The split, sized 2026-11-27* below. What each way measured on
2026-11-27, with the numbers in the section above:

- **Find what is heavy: measured, and there is no short list.** The 10 slowest files hold 6% of the
  check time and the 1,000 slowest 72%. The typed query builders are 22% of the instantiations and
  10% of the check time, and 80 MB of the 8 GB held. A sweep of them would save time, not memory.
- **TypeScript 7: measured, five times as fast and no lighter.** It is not a way past the wall. It
  is a way to a 3 minute cold check and a 1 minute deploy check, for about 20 lines to mend in
  about 14 files and two lines of config, with eslint left on 5.6.
- **Project references: the one cut left.** The memory follows the lines of code in one program,
  about 4.5 KB a line, so only a program with fewer source files holds less. `src/lib` as a
  composite project that emits declarations, and the components and pages reading those
  declarations, takes 609,007 of the app's 1.78 million lines out of the larger program. That is
  not enough alone, since the components are where the check's time goes: the feature areas
  (`components/jobs` 21%, `components/bids` 10%) want to be projects of their own. It needs every
  exported type in a project to be nameable, and `src/lib` untangled first: 52 of its files import
  from `components` and 114 from `hooks`. A sweep, and the only way that stops the app's own growth
  from landing in one heap.
- **Buying room without a cut.** `tests-rest` is the largest part and has no single root, so it
  splits in two by plain include lists (S); after it the app part is the largest, about 480 MB
  under it. A larger runner raises the cap for money.

Also still open from v2.7134, the owner's decision 1: drop the deploy's `tsc -b`, since the merge
queue has checked the same content. PR 1 makes it the app program alone, which is the smaller ask.

## The split, sized 2026-11-27

Counted on `origin/main` that day with a read-only import map. Steps 1 and 2 are built.

**What the map says.**

- **The feature folders are one ring.** 62 of the 80 folders under `src/components`, with the 142
  files at its root, import each other in a ring that holds 728,583 of its 780,283 lines. So the
  split goes by layer first.
- **The lowest folders reach up from 168 files**: `src/lib`, `src/utils`, `src/types` and
  `src/constants` read hooks, components and contexts through 178 imports. 92 of them are one type,
  `UserRole`, read from the sign-in hook. 18 files import a value, the rest types alone.
- **The hooks reach into the components from 39 files**, and 50 hooks read 8 contexts. 10 of the 32
  contexts import components.
- **The edge kernels and `src/lib` import each other.** `src` reads 346 of the 897 files under
  `supabase/functions/_shared`, so the lowest project takes a generated list of them.
- **The big cut needs no ring cut.** Components, hooks and contexts as one project under `src/pages`
  need two files untangled. The test programs then read declarations where they read source today.

**The train.** *Would save* held estimates from this card's 4.5 KB a line. The measure run's numbers are in the next section, and where it measured a step the row now says so.

| Step | Touches | PRs | Size | Would save |
|---|---|---|---|---|
| 1. The layering check. **Built, v2.8749** | a script, its kernel, its test, a list of 232 rows | 1 | S | nothing; it holds the tangle where it is |
| 2. `UserRole`'s home. **Built, v2.8757** | 92 files, one line each; a sweep that merged alone | 1 | S | nothing; the lowest files reaching up fell from 168 to 79 |
| 3. The other lowest files that reach up. **Built in four PRs, v2.8788, v2.8793, v2.8804 and v2.8814**: 14 rows, then 22, then 21, then 29 | 79 files and 50 targets, 71 names, 767 lines of types and 97 of values; none left | 4 | M | nothing; it opens step 4 |
| 4a. The lowest project: `lib`, `utils`, `types`, `constants`, the kernels. **Built in two PRs, v2.8840 and v2.8849**: the config, its kernel list, the export mended, then the three programs and the build reading its declarations | 4,739 files, 745,913 lines; tooling of 13 files in the second PR; one export mended | 2 | M | measured on a runner before the build: 2.0 GB of peak off `tests-rest` and off the app part, 2.8 GB off `tests-lib`; on a dev Mac as built: the largest part holds 6.6 GB |
| 4b. `src/content` as a plain fourth part, any day | 6,551 files, 100,123 lines; tooling of about 8 files | 1 | S | 0.4 to 0.5 GB off the app part alone, so no room on the largest part |
| 5. The hooks as a project | 524 files; 39 files and 3 contexts to untangle | 3 to 4 | M | about 0.3 GB; it can be skipped, since the hooks fit inside 6a |
| 6a. Components, hooks and contexts as one project. **Built in two PRs, v2.8867 and v2.8919** | 3,352 files, 847,277 lines; 2 files to untangle; no export to mend, measured; read again 2026-11-29: 3,378 files, 853,831 lines, 3 imports in 3 files (two into `src/pages/Jobs.tsx`, one into `src/content/releaseNotes.ts`), still no export to mend | 1 to 2 | M | measured: `tests-rest` to 2.5 GB and from 5:07 to 0:50; the largest program is then this project, at most 6.9 GB |
| 6b. The components by feature area | at most 375 imports in 227 files to turn round, 360 of them values | 15 to 30 | L | not sizable; each area gets its own heap |

The short way to the big cut is 1, 2, 3, 4a, 6a, and it is built. No step owes anything on prod.

## Step 6b, planned 2026-11-30

The owner's word on 2026-11-29, asked *stop there, or go on to step 6b?*: **"go on to step 6b"**.

**The way.** A feature folder becomes part of a project **above** the rest of the components when no
file outside the lifted folders reads it. That project, `areas` (`tsconfig.areas.json`), reads the
lowest and the middle projects' declarations and writes its own, which the pages and the tests read.
One list names the folders, `AREA_FOLDERS` in `scripts/lib/layers.mjs`, and `check:layers` refuses an
import into one of them from outside them. The same folders are the config's `include` and the
middle config's `exclude`.

**What the import map says** (main `95f097294`: the middle project is 3,393 files, 857,508 lines,
with 9,221 imports inside it). The lifted set grown a folder at a time, by lines per import to turn
round:

| PR | Lifted | Lines above, of the middle's | Imports to turn round, in all |
|---|---|---|---|
| 1 | `banking`, `billing`, `bridge`, `moneyfill`, `punchList`, `subPortal`, `training`, `workflow`, `writeups` | 48,535 (5.7%) | 0 |
| 2 | + `quickfill`, `prospects` | 79,167 (9.2%) | 5 |
| 3 | + `bids`, `bidBoard`, `bidNotes` | 170,017 (19.8%) | 21 |
| 4 | + `settings`, `team-feedback` | 204,919 (23.9%) | 23 |
| 5 | + `projects`, `people`, `logbook` | 269,337 (31.4%) | 40 |
| 6, in several | + `jobs` | 464,632 (54.2%) | 110 |
| after | + twelve small folders (`documents`, `developments`, `trips` and others) | 490,078 (57.2%) | 97 |

- **An import to turn round is nearly always a value**: a component one area draws from another.
  Of the first 23, 21 are. Turning one round means moving the drawn file to where its reader lives,
  with its tests, so each costs more than a type's move did in step 3.
- **Each PR stands alone.** It turns its imports round and adds its folders to the one list; the
  type check is whole after each.
- **The ceiling.** The largest part is the middle project, 5,991 MB on a runner. The next is the
  lowest project, 4,450 MB, which this step does not touch. So step 6b takes the largest part down
  by about 1.5 GB at most, and it is there once about a third of the middle's lines are lifted: PR 5.
  Past that a cut of the components saves time and no peak, and only a cut of `src/lib` lowers the
  largest part again.
- **Cold time does not fall with it**: the parts run one after the other, so the same lines are
  checked in more processes. A warm run does less when a change touches one project.

**Where it stands.** PR 1 is on the branch `claude/434-6b-areas-project`, pushed and not opened,
on the managing session's word of 2026-11-30 00:25 UTC: no pull request for 6b until the contract
editor's are merged. On the branch: the config, the middle's `exclude`, the three readers'
`references`, the sixth part, the kernel reader, the layers rule and both workflows' cache keys.
`check:layers` and the workflow parity check pass, and the kernel list is current. **Left on it
before a pull request:** the whole type check with six parts (begun and stopped to free the
machine's lock), `src/lib/typecheckParts.test.ts`, `layers.test.ts` and `lowestKernels.test.ts`
brought to six parts, `docs/SESSIONS.md` and `CLAUDE.md`'s one line on layers, a release note and a
fragment, and then a runner's cold lines.

## The measure run of 2026-11-27

Run 46039016437 on a GitHub runner (15,983 MB, 4 cores, cap 13,568 MB, TypeScript 5.6.3), from a
throwaway branch deleted after. Five jobs, 48 runner minutes. MB are V8's. *Held* is tsc's own count
after a forced collection and *peak* the peak resident size.

**How it measured with nothing untangled.** One job emits declarations over the app program. Then,
in the runner's own checkout, each source under the folders of a would-be project is replaced by
its declaration, where it stood, and the parts run from configs that leave those folders out of
their roots. One program still resolves the imports that reach up, so the swap needs no untangle.

| Program | Held | Peak | Time |
|---|---|---|---|
| `tests-rest` as it is today | 8,686 | 9,328 | 5:07 |
| the app program, checked and its declarations emitted | 8,141 | 9,040 | 6:01 |
| the lowest folders alone, checked | 4,051 | 4,543 | 0:58 |
| the lowest folders alone, checked and emitted | 4,129 | 4,647 | 1:05 |
| the app part reading the lowest folders as declarations | 5,159 | 6,875 | 5:39 |
| `tests-lib` reading them as declarations | 4,250 | 4,605 | 1:26 |
| `tests-rest` reading them as declarations | 6,063 | 7,308 | 6:00 |
| the top program (pages, content), all below as declarations | 1,045 | 1,322 | 0:26 |
| `tests-rest`, all below as declarations | 2,266 | 2,506 | 0:50 |

What it answers:

- **Two exports cannot be named in a declaration**, in the whole app program, both TS7056 and both
  the typed database client: `src/lib/supabase.ts` and a test helper under `src/test`. One explicit
  annotation mends step 4a. Step 6a needs none.
- **The lowest project is the memory win.** As declarations it takes 2.0 GB of peak off `tests-rest`
  and off the app part, and 2.8 GB off `tests-lib`. The largest part goes from 9,328 to 7,308 MB,
  70% of a runner's cap to 55%. The project itself checks and emits in 1:05 at 4,647 MB.
- **The components project is the time win.** With it, `tests-rest` falls to 2,506 MB and 0:50. The
  largest program is then the components project itself, which was not measured alone: at most
  6,875 MB, the program that holds it with the pages and the content. After that only the ring cut
  lowers the largest program again.
- **Declaration emit is cheap.** 26 seconds and 146 MB held on the whole app program. 7 seconds and
  78 MB on the lowest folders alone.
- **An `@/` import reads a referenced project's declarations**, and so do a relative import and one
  that ends in `.ts`. A top config whose `include` also holds the lower project's folder still
  reads declarations. `tsc -b` works with a top that emits nothing. An import that reaches up is
  refused with TS6307.
- **The kernels come along clean.** The lowest folders alone load 341 files under
  `supabase/functions` and check with no error and no Deno-only file.
- Declarations by layer, in lines: `lib` 262,062 from 609,853 of source, `types` 59,989, the kernels
  37,015, `components` 63,093 from 780,283, `hooks` 13,713.

How far to trust it:

- The baseline agrees with CI: 9,328 MB here, 9,337 MB on CI's own line of the same day.
- The swap left the database client untyped, since its declaration is one of the two errors. This
  card measured an untyped client at 77 MB and 10% of check time, so the memory stands within about
  0.1 GB and the times read about 10% fast.
- The three times of the job that swapped the lowest folders alone are high: its runner took 8:06
  for the emit that took 6:01 and 5:36 on the other two.

## How to measure again

The 2026-11-24 runs came from a throwaway branch, deleted after. Push a branch named
`measure/<anything>` holding a workflow that triggers on `push` to that branch alone, runs
`actions/checkout`, `actions/setup-node` with Node 20, `npm ci`, and then this script once per job:

```bash
#!/usr/bin/env bash
# usage: measure.sh <capMB> <tsc args...>
cap="$1"; shift
set +e
/usr/bin/time -v -o time.log node --trace-gc ${EXPOSE_GC:+--expose-gc} "--max-old-space-size=${cap}" \
  node_modules/typescript/bin/tsc "$@" --extendedDiagnostics > tsc.log 2> err.log
echo "== exit code: $? (cap ${cap} MB)"
grep -v -E ' ms: (Scavenge|Mark-Compact|Minor)' tsc.log | tail -60
tail -40 err.log
grep -E 'Maximum resident|Elapsed|Swaps' time.log
grep -E ' ms: Mark-Compact' tsc.log | awk '{ for (i = 1; i <= NF; i++) if ($i == "->") { b = $(i-2) + 0; a = $(i+1) + 0; if (b > mb) mb = b; if (a > ma) ma = a } n++ } END { printf "full collections=%d largest before=%.1f largest left after=%.1f MB\n", n, mb, ma }'
free -m
exit 0
```

- **Read the job's log while the run is still going** with
  `gh api repos/<owner>/<repo>/actions/jobs/<job id>/logs`. `gh run view --log` answers nothing until
  the whole run ends.
- **Since v2.8696 the check prints its own numbers.** Each part's last line is its time and its
  peak, and the deploy's build log holds the app program's heap after a collection. A measurement
  branch is for what those lines do not say: another compiler, a trace, a changed program.
- **The number that matters is what is left after a full collection**, not the peak resident size.
  V8 lets the heap fill to its cap before it works hard, so the peak sits at the cap whether the
  program needs it or not.
- **With `EXPOSE_GC=1`** tsc forces a collection before it prints *Memory used*, so that line is the
  heap in use at the end.
- **For an old build-info file**, `git restore --source=<old sha> --worktree -- src`, run tsc once,
  then `git restore --source=HEAD --worktree -- src` and measure. Files deleted since stay behind as
  untracked files and print errors of their own. They do not change the memory.
- **On a Mac**, measure under the machine-wide lock (`scripts/lib/typecheckLock.mjs`) with
  `/usr/bin/time -l`, one run at a time, never beside vitest.

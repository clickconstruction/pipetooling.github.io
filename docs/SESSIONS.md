# Parallel-session coordination (advisory ledger)

---
file: docs/SESSIONS.md
type: Process / Tooling
purpose: How concurrent Claude sessions (and humans), on any machine or in the cloud, coordinate version numbers, migration stamps, punch-list numbers and surfaces through claims on GitHub (refs/claims/*) mirrored in the gitignored .claude/sessions/ ledger — claim scripts, session cards, the typecheck lock, staleness rules, the brief for an agent elsewhere.
audience: AI agents, developers
last_updated: 2026-12-26
---

## The problem this solves

Every PR ships a changelog pair (before the 2026-08-20 fragments cutover: prepends to two shared files; since then: one `docs/recent-features/v2.NNNN.md` + one `src/content/releaseNotes/v2.NNNN.ts` fragment each), so two sessions working at once race for the next `v2.NNN`: renumber cascades mid-rebase, drift-test failures, and commit titles on `main` that permanently disagree with the file contents (it happened three PRs in a row on 2026-08-03). Migration timestamps have collided the same way, and so have punch-list numbers (`to-dos/`, `number:`).

**The fix is a shared ledger outside the branches: GitHub itself.** Every machine already talks to origin, so a claim is a ref **`refs/claims/v2.NNNN`** (or `refs/claims/migration-<stamp>`, or `refs/claims/todo-<N>` for a punch-list number) pushed with `--force-with-lease=<ref>:`, which the server accepts only when the ref is absent — one winner, no commits on any branch, no merges, invisible to PRs, the queue and CI. The ref points at a parentless empty-tree commit whose message is the claim JSON (branch, time, description). The MAIN checkout's gitignored **`.claude/sessions/`** keeps a local mirror (worktrees resolve there via `git rev-parse --git-common-dir`) so the board still reads offline, and **a `v2.NNNN` on an open PR's title counts as a claim**, as does a card's `#N` on an open to-do PR's title (a `docs(to-dos):` title gives every `#N` it names, a range expanded; any other title only its `punch list #N` / `to-do #N`, so a PR number never counts), whether or not anyone ran the script — the allocation reads `gh pr list` too. Since v2.4844; before it the ledger was local only, and the night of 2026-10-07 showed why that was not enough: three PRs renumbered from the newest title, each onto a number another session held, two of them live duplicates.

**Advisory, not enforced.** Nothing breaks if a session ignores the ledger — you just fall back to today's race. Claims fix the *renumbering*; since the fragments cutover each PR's entries are new files named by the claimed version, so the old always-conflicting docs rebase is gone entirely — two sessions only collide if they claim (or hand-pick) the same number.

## Quickstart for a session shipping a PR

1. **Claim your version** right before writing docs entries (not at branch time):

   ```bash
   npm run claim
   ```

   Prints and reserves the next free `v2.NNN`, on GitHub and locally (an atomic ref create plus an atomic file create — two sessions on two machines can never win the same number). Use that number to name your two fragment files (`docs/recent-features/v2.NNNN.md` + `src/content/releaseNotes/v2.NNNN.ts`) and in your commit/PR title. Add a hint: `npm run claim -- dispatch schedule editing`. Claiming for a branch you are not on (a renumber of someone else's PR, a detached checkout): `npm run claim -- --branch claude/their-branch`. **Never derive a number** from the newest PR title or fragment: that is how every duplicate so far was made.

   **Writing a new punch-list card?** Its number is claimed the same way — `npm run claim -- --todo` (a hint after it, as above) reserves the next `#N` as `refs/claims/todo-<N>` and prints it: one past every card on disk or on main, every number git and the fragments remember, every other branch's claim and every `#N` on an open to-do PR's title. `npm run check:todos` prints the next free number past the claims but reserves nothing; four sessions that took its number within an hour of each other collided three times on 2026-10-27 (v2.5998). The claim releases itself once a card with that number is on main.

2. **Creating a migration?** Register the filename so parallel sessions dodge your stamp:

   ```bash
   npm run claim -- --migration supabase/migrations/<version>_<slug>.sql
   ```

   Errors if another session on any machine (or main) already holds that version — pick a later stamp.

3. **Drop a session card** when starting a work stream: `.claude/sessions/active/<branch-slug>.md` (template below). Update it if your scope changes; delete it when your PR merges.

4. **Before reworking a hot surface** (Bids, Jobs, Settings, the docs heads), skim the other cards:

   ```bash
   npm run sessions
   ```

   Version claims prevent number races, but only cards prevent two sessions redesigning the same component simultaneously. The board also lists every open PR by version and a **COLLISIONS** section (two PRs on one number; a PR on a number another branch holds) — fix those before either lands.

5. **Starting an agent on another machine, or in the cloud?** Hand it the output of:

   ```bash
   npm run sessions -- --brief
   ```

   The first paragraph is the rule (claim, never derive; arm and re-arm), the rest is the live board. Nothing on that machine needs setting up beyond the repo, `gh auth login` for the PR-title check, and push rights for the ref.

## What the scripts do

- `npm run claim` — fetches `origin/main` and `refs/claims/*` (pruned), reads the TRUE newest version **from the file contents** (never trust commit titles — rebases leave them stale), sweeps claims already merged onto main (local files and GitHub refs), then claims `max(main, GitHub claims, local claims, open PR titles) + 1`: the local file with the `wx` flag, then the ref with `--force-with-lease=<ref>:`. The loser of a simultaneous race on either step auto-retries with the next number. Offline, or when the push fails, the local claim stands and the output says LOCALLY ONLY — run it again when online. Without `gh` the PR-title check is skipped with a warning. `-- --todo [hint]` does the same for a punch-list number (`todo-<N>.json` and `refs/claims/todo-<N>`), clearing the cards on disk and on main, the numbers `check:todos` remembers (fragments, git history), the claims and the open to-do PR titles; it sweeps once a card with its number is on main.
- `npm run claim -- --release v2.NNN` (or `--release '#N'` for a punch-list number) — give a number back (abandoned work), locally and on GitHub. Merged claims release themselves; you rarely need this.
- `npm run sessions` — the at-a-glance board: main's newest version and newest card, claims on GitHub (versions, migrations, punch-list numbers), local claims (flagging any not on GitHub), open PRs by version and the ones writing a new card, with collisions, active session cards, staleness flags. `-- --brief` prefixes the paragraph for an agent elsewhere.
- The refs can be read with plain git from anywhere: `git ls-remote origin 'refs/claims/*'`; a claim's details with `git fetch origin '+refs/claims/*:refs/claims/*' && git log -1 --format=%B refs/claims/v2.NNNN`.

## One typecheck at a time on a machine

Sessions on one machine share its memory, and the full typecheck (three programs since v2.8505, `tsconfig.app.json`, `tsconfig.tests-lib.json` and `tsconfig.tests-rest.json`, and since v2.8849 a fourth that runs before them, `tsconfig.lowest.json`, the lowest layer as a project that writes its declarations under `.cache/typecheck/lowest` for the three to read in place of its source, and since v2.8919 a fifth between it and them, `tsconfig.middle.json`, the components, hooks and contexts as a project that reads the lowest one and writes its own declarations under `.cache/typecheck/middle`, one `tsc -p` after the other by `scripts/lib/typecheckParts.mjs`, where it was one `tsc -p tsconfig.json` before; each on TypeScript 7's native compiler since v2.9911, started by its path from `scripts/lib/nativeTsc.mjs`, which has no heap cap of its own, where TypeScript 5.6 ran under a heap sized from the machine) holds about 4 GB at its largest part, the middle project, and takes about 17 seconds cold on a dev Mac (2026-12-26; on TypeScript 5.6 about five minutes and 6 GB, and 12 GB as one program): two at once on 2026-11-08 took the Mac to a restart. So `npm run typecheck` runs through `scripts/typecheck-queued.mjs` (v2.6736), which takes a lock before `tsc` and releases it after: an atomic `mkdir` of `.claude/sessions/locks/typecheck.lock/` in the MAIN checkout (shared by every worktree, like the claims mirror), with a `holder.json` naming the holder's pid, folder and start time. A second typecheck waits, printing every 30 seconds who holds the lock, in which worktree, for how long, and how long it has waited, and runs when the holder lets go. A lock whose pid is dead (a killed typecheck) is taken over on the next try; the takeover renames the stale directory away first, so of two waiters only one wins. `TYPECHECK_NO_LOCK=1` runs `tsc` at once (CI sets it: a runner is its own machine), `TYPECHECK_LOCK_DIR` moves the lock, and outside a repo the lock sits under the OS temp folder. The kernel is `scripts/lib/typecheckLock.mjs`, pinned by `src/lib/typecheckLock.test.ts`. A part with errors does not stop the next, except that the parts after a project do not run when the lowest or the middle project left a declaration unwritten (tsc's exit 1, for an export no declaration can name, or a death), the last line says which parts were clean, and the exit code is the worst part's. The lowest project takes the edge kernels it and the middle project import from a generated list, `scripts/lowest-kernels.json`, which `npm run typecheck` and the build's `tsc -b` write before tsc reads it when it is behind, with one line that says so: commit the file with the change that moved it (`npm run gen:lowest-project` writes it alone, and `npm run check:lowest-project`, which CI runs as a warning, names what moved). A tsc that dies prints no `error TS` line, so the wrapper ends that part with one line, *NO VERDICT*, and exits 137 for a kill, which is how a machine out of memory stops it, or 134 for a crash of the compiler's own runtime, which would otherwise exit 2 as type errors do (`scripts/lib/typecheckDeath.mjs`, v2.9911; v2.8482 for the heap it replaced). Every tsc that answers ends with one line on its memory (v2.8696, `scripts/lib/typecheckMemory.mjs`): its time and the most it held resident against the machine's memory, read from outside the process four times a second since v2.9911 (the kernel's high-water mark on Linux, `ps` on a Mac), with a *NEAR THE MACHINE'S MEMORY* warning from four fifths of it that leaves the exit code alone. `tsconfig.json` is still the whole program, for editors, and TypeScript 5.6 reads it too (it stays installed as `typescript` for the scripts that use the compiler's API, for eslint and for `npm run typecheck:config`), so an option goes in only when both compilers take it; a name declared with `declare global` belongs in a `.d.ts` under `src`, which every part loads (`src/lib/typecheckParts.test.ts` refuses one inside a module). The lock covers `npm run typecheck` alone: `npm run build`'s `tsc -b` (the app part alone since v2.8505, with the lowest project since v2.8849 and the middle one since v2.8919 built first as its references, each by a `tsc -b` in a process of its own since v2.8901, on the same compiler and each with the same last line, through `scripts/tsc-build.mjs`) and `npm test` (thirteen vitest forks here, each with Node's default 4 GB heap limit and no cap) still run as many at once as sessions start them.

## Staleness rules (advisory)

- A claim **at or below** main's newest version auto-releases on the next `npm run claim` — its number is burned either way. **A released claim is NOT proof your PR merged**: another session's PR can take the same number while yours sits open (it happened to the PR that shipped this very ledger). Merge status comes from `gh pr view <n>` or finding your files on main — never from the ledger. In particular, never `git rebase --skip` a commit as "already merged" without `git ls-tree origin/main <one-of-its-files>` first.
- A claim outstanding **>24h** is flagged STALE — if no open PR references it, treat the number as free (release it with `--release`).
- A session card untouched **>3 days** is flagged — probably a finished session that forgot to clean up; delete it.
- Claim numbers may merge out of order (a later claim's PR can land first). That's fine — entries in the docs files stay newest-version-first regardless of merge order, and the drift test only pins the newest heading to the newest release note.

## Session card template

```markdown
# <branch-name>
- **Working on:** one line — surface + goal
- **Claimed:** v2.NNNN (and migration stamps or punch-list numbers, if any)
- **Touching:** files/surfaces where collisions would hurt
- **Started:** YYYY-MM-DD
```

## If you automate the merge wait ("shepherds")

A long-running script that watches a PR, renumbers it when a version race
lands, and re-pushes is tempting under contention. One was written on
2026-08-03; it corrupted the changelog twice in an afternoon. The rules below
are what it got wrong, and they apply to any agent or human doing this by hand.

- **Claim, never derive.** `npm run claim` allocates atomically. A script that
  computes `newest + 1` from its own snapshot will hand the same number to two
  PRs — that is exactly how v2.1368 was issued twice. (The first shepherd also
  grepped `v2\.[0-9]*` over a whole file and matched the literal `v2.NNN` in a
  code comment, producing "v2.1". Anchor to the structured field and reject a
  result that isn't strictly greater than the current version.)
- **Rebase; never `reset --hard` + `git apply`.** Rebasing gives git the real
  merge base, so a collision surfaces as a *conflict*. Rebuilding a branch from
  a patch throws that base away and turns the collision into a silent
  overwrite: that is how a merged PR's release-note entry disappeared while
  both PRs reported success.
- **Assert the outcome, not the PR state.** `MERGED` is a fact about GitHub. The
  post-condition worth checking is that your entry's text and your code marker
  are on `origin/main`, and that `npm test` still passes there.
- **Separate watching from mutating.** A loop that force-pushes unattended
  multiplies a bad computation across the branch, the PR title, and the
  changelog before anyone sees it. Report, then apply deliberately.
- **Prefer fewer, larger merge windows.** Under heavy contention, folding
  related tweaks into one PR beats shepherding a stack of three.

The guards in [`releaseNotes.ts`](../src/lib/releaseNotes.ts) (duplicate
headings, release notes with no `RECENT_FEATURES.md` entry) now fail `npm test`
when this class of damage reaches the files. Since v2.1373 they enforce a hard
zero — the historical cases are repaired and the allowlists are empty, so any
failure is damage from a live PR. Restore the missing entry; don't widen the list.

## Limitations

- **A machine without push rights to origin** claims locally only (the output says so); its numbers are still seen by others once its PR is open, because PR titles count. A cloud session without `gh` skips the PR-title check and relies on the refs.
- **The refs are advisory too.** Nothing stops a hand-typed number; the board's COLLISIONS section, `src/lib/releaseNotes.test.ts` (which fails CI on a version documented twice) and `npm run check:todos` (which fails CI on two to-dos carrying one punch-list number — in the merge queue's build, where a second PR's card meets the first's) are the backstops.
- **Humans race too.** The scripts work the same from a human shell — same ledger.
- The pure allocation/parsing logic lives in [`src/lib/sessionClaims.ts`](../src/lib/sessionClaims.ts) (unit-tested); the scripts ([`claim-version.ts`](../scripts/claim-version.ts), [`sessions-status.ts`](../scripts/sessions-status.ts)) are thin IO run via `vite-node`.

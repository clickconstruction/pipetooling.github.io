/**
 * The parts `npm run typecheck` checks `src` in, one tsc after the other, and the words it says about them.
 * Plain JS with no dependencies: scripts/typecheck-queued.mjs and scripts/tsc-build.mjs run it on bare Node,
 * and src/lib/typecheckParts.test.ts pins it.
 *
 * Why parts (punch list #434). One tsc over all of `src` needed 12.3 GB of heap on 2026-11-24 and grew about
 * 190 MB a day, and a GitHub runner can give about 13.3 GB. A program is its `include` list and everything
 * that list imports, so the same files checked as three programs by plain `include` lists needed 8.1, 6.5 and
 * 8.6 GB. `tsconfig.json` stays the whole program, for editors.
 *
 * Why a project under them (the split's step 4a). The memory follows the lines of source one program holds,
 * and all three held the lowest layer whole: `src/lib`, `src/utils`, `src/types`, `src/constants` and the edge
 * kernels they import, 746,000 lines. So that layer is a project of its own (`tsconfig.lowest.json`), checked
 * first and once, and it writes a declaration for each of its files under `.cache/typecheck/lowest`. The
 * three name it in `references`, and TypeScript then hands them the declaration wherever they import one of
 * its files, or name one in their own `include`. A program with `references` refuses to run before the
 * declarations are written (TS6305), which is why the project runs first and why the three do not run at all
 * when it left one unwritten. App code that tests import is still checked again in the test programs: that
 * costs time and not correctness.
 *
 * Why a second project over it (the split's step 6a). The components, the hooks and the contexts are 850,000
 * lines that the app part and the tests outside `src/lib` both held whole, and the check's time is spent there.
 * They are one project (`tsconfig.middle.json`): the feature folders import each other in a ring, so they do not
 * cut apart yet. It reads the lowest project's declarations and writes its own under `.cache/typecheck/middle`.
 * The app part is then the pages, the content and the files straight under `src`, and a test reads a component
 * as its declaration. A project reads nothing of a folder above it: `check:layers` refuses the import on the
 * pull request, and here it is TS6307.
 *
 * Every `.ts` and `.tsx` file under `src` is a root file of at least one part; the test holds that against
 * `tsconfig.json`'s own list, so a new folder cannot fall outside the check.
 */

/**
 * In the order they run. `name` is the handle in the words, `config` the tsconfig at the repo root.
 * `declarations` marks a project the parts after it read as declarations, lowest first: each such project
 * reads the ones before it. `homes` says where a file it may read lives, for the hint after a TS6307.
 */
export const PARTS = [
  {
    name: 'lowest',
    config: 'tsconfig.lowest.json',
    what: 'src/lib, utils, types and constants with the edge kernels they read, written out as declarations',
    declarations: true,
    homes: 'src/lib, src/utils, src/types or src/constants',
  },
  {
    name: 'middle',
    config: 'tsconfig.middle.json',
    what: 'src/components, hooks and contexts, written out as declarations',
    declarations: true,
    homes: 'src/components, src/hooks or src/contexts, or lower, under src/lib, src/utils, src/types or src/constants',
  },
  {
    name: 'areas',
    config: 'tsconfig.areas.json',
    what: 'the feature folders of src/components that nothing under them reads, written out as declarations',
    declarations: true,
    homes: 'the feature folders the config names, or lower: the rest of src/components, src/hooks, src/contexts, src/lib, src/utils, src/types or src/constants',
  },
  { name: 'app', config: 'tsconfig.app.json', what: 'the rest of src without its tests: the pages, the content and the files straight under src' },
  { name: 'tests-lib', config: 'tsconfig.tests-lib.json', what: 'the tests under src/lib and what they import' },
  { name: 'tests-rest', config: 'tsconfig.tests-rest.json', what: 'the tests outside src/lib and what they import' },
]

/**
 * The part the build's `tsc -b` checks: the tests do not ship, and the merge queue has checked them.
 * Build mode builds what a config names in `references` first, so the one command would check the projects
 * under it too, in the same process: `buildRuns` below gives each of them a process of its own first.
 */
export const BUILD_PART = PARTS.find((p) => p.name === 'app')

/** tsc's own words for "build every project, its build info ignored". */
function forces(arg) {
  return arg === '--force' || arg === '-f'
}

/**
 * The build's tsc runs, in order, each a process of its own (punch list #434). One `tsc -b` of the app part
 * builds every project it references first and then the app in the same process, and what the first program
 * held is still there while the next fills: 10,078 MB resident on a runner on 2026-11-29, 74% of its cap, with
 * the lowest project and the app, where the two apart hold 4,430 and 6,530 MB. So each declarations' project is
 * built by a `tsc -b` of its own, lowest first, and the app's `tsc -b` after them finds them up to date and
 * reads their declarations.
 *
 * `extra` is what the caller passed for tsc. `--force` goes to the first run alone: in a later one it would
 * build the projects before it again, in the same process. There `dropBuildInfo` says the same thing for that
 * run's own project: the runner removes its build info, so tsc checks it from nothing.
 */
export function buildRuns(extra = []) {
  const forced = extra.some(forces)
  const rest = extra.filter((a) => !forces(a))
  return [...PARTS.filter((p) => p.declarations === true), BUILD_PART].map((part, index) =>
    index === 0 ? { part, args: ['-b', part.config, ...extra], dropBuildInfo: false } : { part, args: ['-b', part.config, ...rest], dropBuildInfo: forced },
  )
}

/**
 * The line when a build run did not end clean and a run after it never starts, or null. In build mode tsc
 * skips a project whose reference has errors, so the app was never checked past a lowest project with errors.
 */
export function buildStopWords({ part, code, left }) {
  if (code === 0 || left < 1) return null
  return `build: ${part.name} (${part.config}) did not end clean (exit ${code}), so the ${left === 1 ? 'run' : `${left} runs`} after it did not start.`
}

/** The line before a part runs. */
export function partWords({ index, part, total = PARTS.length }) {
  return `typecheck: part ${index + 1} of ${total}, ${part.what} (${part.config}).`
}

/** The wrapper's exit code: the worst part's. 0 only when every part answered clean. */
export function worstExit(codes) {
  if (!codes.length) return 1
  return codes.reduce((worst, code) => Math.max(worst, Number.isFinite(code) ? code : 1), 0)
}

/** True when a part's exit says a person or the machine stopped the run (SIGINT, SIGTERM), so no later part starts. */
export function stoppedByHand(code) {
  return code === 130 || code === 143
}

/** A tsc exit of 0, 1 or 2 is an answer; anything else (a signal's 128 + n) is no verdict. */
function answered(code) {
  return code === 0 || code === 1 || code === 2
}

/**
 * True when the parts after this one have not all they read: it is the project they read as declarations, and
 * it ended with a declaration unwritten. tsc exits 0 when it wrote them all clean and 2 when it wrote them all
 * and found type errors, so the rest still runs past type errors in the lowest layer. It exits 1 when it left
 * one out: a file whose export a declaration cannot name (TS7056, TS4023) is skipped, and a config it cannot
 * read writes none. A heap death writes none either. On a cold machine the rest would then answer with one
 * TS6305 for every import of a file left out; on a warm one they would check against an older tree's
 * declaration. Both exit codes were read off real runs on 2026-11-29.
 */
export function leavesNothingToRead({ part, code }) {
  return part.declarations === true && code !== 0 && code !== 2
}

/** True when no later part starts after this one: stopped by hand, or a declaration they read is unwritten. */
export function stopsTheRest({ part, code }) {
  return stoppedByHand(code) || leavesNothingToRead({ part, code })
}

/**
 * The line after a declarations' project ends with errors, or null. A file the project imports and its config
 * does not name is refused with TS6307. The edge kernels it imports are written into the list before tsc runs
 * (scripts/lib/lowestKernels.mjs), so such a file is something else: most likely a file of a folder above.
 */
export function listHintWords({ part, code }) {
  if (part.declarations !== true || code === 0 || stoppedByHand(code) || !answered(code)) return null
  return `typecheck: if tsc named TS6307 above, a file of ${part.name} imports a file its project does not hold and that is no edge kernel: give what it reads a home under ${part.homes}.`
}

/**
 * The last line of a run. `results` is `[{ part, code }]` for the parts that ran, in order.
 * It names each part that had errors and each that gave no verdict, and says so when a part never ran.
 */
export function outcomeWords(results, total = PARTS.length) {
  const clean = results.filter((r) => r.code === 0)
  const errors = results.filter((r) => r.code !== 0 && answered(r.code))
  const dead = results.filter((r) => !answered(r.code))
  const notRun = total - results.length
  if (clean.length === total) return `typecheck: all ${total} parts are clean.`
  const pieces = [`typecheck: ${clean.length} of ${total} parts clean`]
  if (errors.length) pieces.push(`with errors: ${errors.map((r) => r.part.name).join(', ')}`)
  if (dead.length) pieces.push(`NO VERDICT: ${dead.map((r) => `${r.part.name} (exit ${r.code})`).join(', ')}`)
  if (notRun) pieces.push(`not run: ${notRun}`)
  return `${pieces.join('; ')}.`
}

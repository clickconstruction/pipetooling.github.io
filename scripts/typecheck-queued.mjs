#!/usr/bin/env node
/**
 * `npm run typecheck`: the full type check under one machine-wide lock, so two worktrees' typechecks run one
 * after the other instead of holding their programs at the same moment (scripts/lib/typecheckLock.mjs has the
 * story). tsc is TypeScript 7's native compiler since v2.9911 (scripts/lib/nativeTsc.mjs): the five parts take
 * about 17 seconds cold on a dev Mac where TypeScript 5.6 took about five minutes.
 *
 *   npm run typecheck                 # waits for the lock, prints who holds it every 30 s, then runs tsc
 *   TYPECHECK_NO_LOCK=1 npm run typecheck   # CI: no lock, each job is its own machine
 *   TYPECHECK_LOCK_DIR=/some/dir npm run typecheck   # the lock somewhere else
 *
 * `src` is checked in five parts, one tsc after the other under the one lock (scripts/lib/typecheckParts.mjs,
 * punch list #434): the lowest project and the middle one over it, which write their declarations under
 * .cache/typecheck/lowest and .cache/typecheck/middle, then the three that read them: the rest of the app
 * without its tests, the tests under src/lib, the tests elsewhere. One program over all of `src` needed 12.3 GB
 * on 2026-11-24, more than a runner would soon have. A part that fails does not stop the next, so every part's
 * errors print, and the last line says which parts were clean. The one exception is a project ending with a
 * declaration unwritten: everything after it reads every one of them.
 * Extra arguments go to every tsc. The exit code is the worst part's: tsc's own, or 128 + n when a signal
 * ended a part (137 for a kill, 134 for a crash).
 *
 * Each tsc runs through scripts/lib/runTsc.mjs, which says in one line when tsc died and gave no verdict
 * (scripts/lib/typecheckDeath.mjs). The compiler has no heap cap of its own: its limit is the machine.
 * The build's `tsc -b` (scripts/tsc-build.mjs) goes through the same runner.
 *
 * Each part ends with one line on its memory (scripts/lib/typecheckMemory.mjs): the time and the most it held
 * resident against what the machine has, with a warning from four fifths of the machine's memory.
 */
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { keepKernelListCurrent } from './lib/lowestKernels.mjs'
import { runTsc } from './lib/runTsc.mjs'
import { acquire, holderRecord, lockRoot, LOCK_DIR_NAME } from './lib/typecheckLock.mjs'
import { listHintWords, outcomeWords, partWords, PARTS, stopsTheRest, worstExit } from './lib/typecheckParts.mjs'

function gitCommonDir() {
  try {
    return execFileSync('git', ['rev-parse', '--git-common-dir'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim()
  } catch {
    return null
  }
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Every part in order, each its own tsc. A part with errors or a death does not stop the next; a Ctrl-C
 * does, and so does a project ending with a declaration unwritten that the rest read.
 * The lowest project's list of edge kernels is written first when it is behind (scripts/lib/lowestKernels.mjs),
 * so a kernel imported for the first time never fails the check.
 */
async function runParts() {
  keepKernelListCurrent({ root: ROOT, who: 'typecheck' })
  const results = []
  for (const [index, part] of PARTS.entries()) {
    console.error(partWords({ index, part }))
    const code = await runTsc('typecheck', ['-p', part.config, ...process.argv.slice(2)], { label: part.name })
    results.push({ part, code })
    const hint = listHintWords({ part, code })
    if (hint) console.error(hint)
    if (stopsTheRest({ part, code })) break
  }
  console.error(outcomeWords(results))
  return worstExit(results.map((r) => r.code))
}

async function main() {
  if (process.env.TYPECHECK_NO_LOCK === '1') return runParts()

  const lockDir = join(lockRoot({ env: process.env, gitCommonDir: gitCommonDir() }), LOCK_DIR_NAME)
  const record = holderRecord({ pid: process.pid, cwd: process.cwd(), startedAt: Date.now() })
  const release = await acquire(lockDir, record, { onWait: (line) => console.error(line) })
  // A signal while tsc runs is forwarded to tsc (scripts/lib/runTsc.mjs); its exit comes back here and the lock is released.
  // A kill -9 leaves the directory with a dead pid, and the next waiter takes it over.
  try {
    return await runParts()
  } finally {
    release()
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e && e.stack ? e.stack : String(e))
    process.exit(1)
  },
)

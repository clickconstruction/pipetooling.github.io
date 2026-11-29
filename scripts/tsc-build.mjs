#!/usr/bin/env node
/**
 * The build's `tsc -b`, the first half of `npm run build` and `npm run analyze`, under the heap the machine
 * can give it (scripts/lib/typecheckHeap.mjs) and with the one line that says a heap death was no verdict.
 * It checks the app part alone (scripts/lib/typecheckParts.mjs): the tests do not ship, and the merge queue's
 * `checks` job has checked them on the same content. The app part names the lowest project in `references`
 * (punch list #434, step 4a), and build mode builds a reference first, in the same process, where the two
 * programs together held 72% of a runner's cap. So this runs tsc twice, one process after the other
 * (`buildRuns`): the lowest project, which writes its declarations, and then the app, whose `tsc -b` finds
 * that project up to date and reads them. A run that does not end clean stops the ones after it.
 * The lowest project's list of edge kernels is written first when it is behind (scripts/lib/lowestKernels.mjs),
 * so the deploy never fails on it.
 * It takes no lock: the deploy runs it on a runner of its own. Extra arguments go to tsc; `--force` forces
 * both, the app by its build info removed. The exit code is tsc's, or 128 + n when a signal ended it.
 */
import { rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { keepKernelListCurrent } from './lib/lowestKernels.mjs'
import { runTsc } from './lib/runTsc.mjs'
import { buildRuns, buildStopWords } from './lib/typecheckParts.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Removes a config's build info, as tsc itself names it, so its `tsc -b` checks the project from nothing. */
function dropBuildInfo(config) {
  const parsed = ts.getParsedCommandLineOfConfigFile(resolve(ROOT, config), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} })
  const file = parsed && ts.getTsBuildInfoEmitOutputFilePath(parsed.options)
  if (file) rmSync(file, { force: true })
}

async function runBuild() {
  keepKernelListCurrent({ root: ROOT, who: 'build' })
  const runs = buildRuns(process.argv.slice(2))
  for (const [index, run] of runs.entries()) {
    if (run.dropBuildInfo) dropBuildInfo(run.part.config)
    const code = await runTsc('build', run.args, { label: run.part.name })
    if (code !== 0) {
      const words = buildStopWords({ part: run.part, code, left: runs.length - index - 1 })
      if (words) console.error(words)
      return code
    }
  }
  return 0
}

runBuild().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e && e.stack ? e.stack : String(e))
    process.exit(1)
  },
)

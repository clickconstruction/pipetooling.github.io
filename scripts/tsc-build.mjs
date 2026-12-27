#!/usr/bin/env node
/**
 * The build's `tsc -b`, the first half of `npm run build` and `npm run analyze`, on TypeScript 7's native
 * compiler (scripts/lib/runTsc.mjs) and with the one line that says a death was no verdict.
 * It checks the app part alone (scripts/lib/typecheckParts.mjs): the tests do not ship, and the merge queue's
 * `checks` job has checked them on the same content. The app part names the lowest project and the middle one
 * in `references` (punch list #434, steps 4a and 6a), and build mode builds a reference first, in the same
 * process, where two programs together held 74% of a runner's cap. So this runs tsc once for each, one
 * process after the other (`buildRuns`): the lowest project, the middle project, which each write their
 * declarations, and then the app, whose `tsc -b` finds both up to date and reads them. A run that does not end
 * clean stops the ones after it.
 * The lowest project's list of edge kernels is written first when it is behind (scripts/lib/lowestKernels.mjs),
 * so the deploy never fails on it.
 * It takes no lock: the deploy runs it on a runner of its own. Extra arguments go to tsc; `--force` forces
 * each, every run after the first by its build info removed. The exit code is tsc's, or 128 + n when a signal ended it.
 */
import { rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { keepKernelListCurrent } from './lib/lowestKernels.mjs'
import { runTsc } from './lib/runTsc.mjs'
import { buildRuns, buildStopWords } from './lib/typecheckParts.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Removes a config's build info, as tsc itself names it, so its `tsc -b` checks the project from nothing.
 * The name is read with TypeScript 5.6's API, which 7 does not have: it is the config's own `tsBuildInfoFile`.
 */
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

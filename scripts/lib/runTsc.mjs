/**
 * Runs tsc, TypeScript 7's native compiler (scripts/lib/nativeTsc.mjs says where it is), and says so in one
 * line when tsc dies instead of answering. `npm run typecheck` (scripts/typecheck-queued.mjs) and the build's
 * `tsc -b` (scripts/tsc-build.mjs) both go through here, so the two never drift apart on the compiler.
 *
 * tsc writes its diagnostics to stdout, which is inherited untouched. stderr is passed through as it comes
 * and watched for the Go runtime's words (scripts/lib/typecheckDeath.mjs). A signal sent to the wrapper is
 * forwarded to tsc.
 *
 * Every tsc that answers ends with one line on its memory (scripts/lib/typecheckMemory.mjs, punch list #434):
 * how long it took and the most it held resident, against what the machine has. The runner reads the process
 * from outside while it runs. A run that held four fifths of the machine gets a warning after it, and on
 * GitHub Actions an annotation; its exit code is tsc's.
 */
import { execFile, spawn } from 'node:child_process'
import { existsSync, readFile, readFileSync } from 'node:fs'
import { totalmem } from 'node:os'
import { fileURLToPath } from 'node:url'
import { missingWords, nativePackage, nativeTscPath } from './nativeTsc.mjs'
import { crashWatcher, deathWords, exitCodeFor, NOT_STARTED_EXIT } from './typecheckDeath.mjs'
import { machineMb, memoryWords, nearAnnotation, nearWords, peakKbFromProcStatus, peakKeeper, residentKbFromPs, SAMPLE_MS } from './typecheckMemory.mjs'

/** The repo root: tsc runs from the caller's folder, and the compiler is found from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** Whether package.json names this machine's compiler package, for the line when it is not installed. */
function listsThisPlatform(pkg) {
  try {
    return pkg in (JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).optionalDependencies ?? {})
  } catch {
    return false
  }
}

/**
 * Reads what a running process holds, in kB, and hands it to `take`: the kernel's high-water mark on Linux,
 * `ps` anywhere else but Windows. A process that has ended, or a read that fails, hands over nothing.
 */
function readResident(pid, take) {
  if (process.platform === 'linux') {
    readFile(`/proc/${pid}/status`, 'utf8', (e, text) => {
      if (!e) take(peakKbFromProcStatus(text))
    })
  } else if (process.platform !== 'win32') {
    execFile('ps', ['-o', 'rss=', '-p', String(pid)], { timeout: 2000 }, (e, stdout) => {
      if (!e) take(residentKbFromPs(stdout))
    })
  }
}

/**
 * Runs `tsc ...tscArgs` and resolves with the exit code. `who` names the caller in the lines printed:
 * `typecheck` or `build`. `label` names the run in its memory line, a part's name.
 */
export function runTsc(who, tscArgs, { label } = {}) {
  const here = { platform: process.platform, arch: process.arch }
  const exe = nativeTscPath({ root: ROOT, ...here })
  if (!existsSync(exe)) {
    console.error(missingWords({ who, ...here, listed: listsThisPlatform(nativePackage(here)) }))
    return Promise.resolve(NOT_STARTED_EXIT)
  }
  const startedAt = Date.now()
  return new Promise((resolveRun) => {
    const child = spawn(exe, tscArgs, { stdio: ['inherit', 'inherit', 'pipe'] })
    const sawCrash = crashWatcher()
    const peak = peakKeeper()
    let crashed = false
    const sampler = setInterval(() => {
      if (child.pid) readResident(child.pid, peak.take)
    }, SAMPLE_MS)
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      crashed = sawCrash(chunk)
      process.stderr.write(chunk)
    })
    const forward = (signal) => () => {
      child.kill(signal)
    }
    const onInt = forward('SIGINT')
    const onTerm = forward('SIGTERM')
    process.on('SIGINT', onInt)
    process.on('SIGTERM', onTerm)
    child.on('error', (e) => {
      clearInterval(sampler)
      console.error(`${who}: NO VERDICT. tsc did not start: ${e && e.message ? e.message : String(e)}`)
      resolveRun(NOT_STARTED_EXIT)
    })
    // 'close' and not 'exit': it comes after stderr has ended, so the lines below are the last ones printed.
    child.on('close', (code, signal) => {
      clearInterval(sampler)
      process.off('SIGINT', onInt)
      process.off('SIGTERM', onTerm)
      const words = deathWords({ who, code, signal, crashed })
      if (words) {
        console.error(words)
      } else {
        const peakMb = peak.peakMb()
        const totalMb = machineMb(totalmem())
        console.error(memoryWords({ who, label, peakMb, totalMb, wallMs: Date.now() - startedAt }))
        const near = nearWords({ who, label, peakMb, totalMb })
        if (near) console.error(near)
        // A workflow command is read from the step's output; stdout is the stream GitHub documents for it.
        const annotation = nearAnnotation({ words: near, label, env: process.env })
        if (annotation) console.log(annotation)
      }
      resolveRun(exitCodeFor({ code, signal, crashed }))
    })
  })
}

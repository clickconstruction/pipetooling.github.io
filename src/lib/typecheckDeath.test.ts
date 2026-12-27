import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error — scripts/lib/runTsc.mjs runs the kernel on bare Node, so it is plain JS with no types
import * as kernel from '../../scripts/lib/typecheckDeath.mjs'

/**
 * scripts/lib/typecheckDeath.mjs writes the one line a tsc that died gets, and its exit code. These pin the
 * watcher over the Go runtime's own words, the words for a kill, a signal and a crash, the exit code, and
 * that the typecheck and the build both go through the one runner. Until v2.9911 tsc ran on Node under a
 * heap this file sized (v2.8482); TypeScript 7's compiler has no heap cap, so that rule is gone.
 */
type Death = { who: string; code: number | null; signal: string | null; crashed?: boolean }
const k = kernel as {
  CARRY_CHARS: number
  CRASH_EXIT: number
  NOT_STARTED_EXIT: number
  CRASH_PATTERN: RegExp
  crashWatcher: () => (chunk: string | Uint8Array) => boolean
  exitCodeFor: (o: { code: number | null; signal: string | null; crashed?: boolean }) => number
  deathWords: (o: Death) => string | null
}

describe('typecheckDeath: a death is no verdict', () => {
  // What a Go program writes when it stops: out of memory, and on a panic.
  const OUT_OF_MEMORY = 'fatal error: runtime: out of memory\n'
  const PANIC = 'panic: runtime error: invalid memory address or nil pointer dereference\n'

  it("the watcher sees both of Go's words at the start of a line, whole or cut across chunks, and nothing in a clean stream", () => {
    for (const line of [OUT_OF_MEMORY, PANIC]) {
      const first = k.crashWatcher()
      expect(first(line), 'as the first thing written').toBe(true)
      const whole = k.crashWatcher()
      expect(whole('some words before it\n')).toBe(false)
      expect(whole(line)).toBe(true)
      expect(whole('goroutine 1 [running]:\n')).toBe(true)
      for (let cut = 1; cut < line.length; cut++) {
        const parts = k.crashWatcher()
        parts('a line\n' + line.slice(0, cut))
        expect(parts(line.slice(cut)), `cut at ${cut}`).toBe(true)
      }
    }
    const clean = k.crashWatcher()
    expect(clean('typecheck: waiting for the lock held by pid 1 in one, running 30 s; 30 s so far\n')).toBe(false)
    // Mid-line, the words are someone's sentence and not the runtime's.
    expect(clean('a note that says panic: never, and fatal error: neither\n')).toBe(false)
    expect(clean(new TextEncoder().encode('a heap of words about memory'))).toBe(false)
    expect('\nfatal error: '.length).toBeLessThanOrEqual(k.CARRY_CHARS)
  })

  it('a crash is no verdict whatever its exit code, since Go exits 2 as tsc does for type errors', () => {
    const words = k.deathWords({ who: 'typecheck', code: 2, signal: null, crashed: true })
    expect(words).toBe(
      'typecheck: NO VERDICT. tsc crashed (exit 2) and stopped before it finished: its own words are above. No "error TS" line above does not mean the code is clean. Run it again; if the words name memory, with fewer programs running on this machine.',
    )
    // A grep for tsc's errors over the whole output finds the line, so the run no longer reads as clean there either.
    expect(words).toContain('error TS')
    expect(words?.split('\n')).toHaveLength(1)
    expect(k.exitCodeFor({ code: 2, signal: null, crashed: true })).toBe(k.CRASH_EXIT)
    expect(k.CRASH_EXIT).toBe(134)
    expect(k.deathWords({ who: 'build', code: 134, signal: null })).toContain('build: NO VERDICT. tsc crashed (exit 134)')
  })

  it('a kill names the machine out of memory, and any other signal is named', () => {
    expect(k.deathWords({ who: 'typecheck', code: null, signal: 'SIGKILL' })).toBe(
      'typecheck: NO VERDICT. tsc was killed (SIGKILL) before it finished, which is how a machine that is out of memory stops it. No "error TS" line above does not mean the code is clean.',
    )
    expect(k.deathWords({ who: 'typecheck', code: 137, signal: null })).toContain('tsc was killed (exit 137)')
    expect(k.deathWords({ who: 'typecheck', code: null, signal: 'SIGTERM' })).toBe(
      'typecheck: NO VERDICT. tsc was stopped by SIGTERM before it finished. No "error TS" line above does not mean the code is clean.',
    )
    expect(k.deathWords({ who: 'build', code: null, signal: 'SIGABRT' })).toContain('tsc was stopped by SIGABRT')
  })

  it('says nothing when tsc answered: clean, or with its errors', () => {
    for (const code of [0, 1, 2]) expect(k.deathWords({ who: 'typecheck', code, signal: null })).toBeNull()
  })

  it("the exit code is tsc's own, and 128 + n for a signal, never 0", () => {
    expect(k.exitCodeFor({ code: 0, signal: null })).toBe(0)
    expect(k.exitCodeFor({ code: 2, signal: null })).toBe(2)
    expect(k.exitCodeFor({ code: null, signal: null })).toBe(1)
    expect(k.exitCodeFor({ code: null, signal: 'SIGABRT' })).toBe(134)
    expect(k.exitCodeFor({ code: null, signal: 'SIGKILL' })).toBe(137)
    expect(k.exitCodeFor({ code: null, signal: 'SIGINT' })).toBe(130)
    expect(k.exitCodeFor({ code: null, signal: 'SIGUSR2' })).toBe(1)
    expect(k.exitCodeFor({ code: 0, signal: null, crashed: true })).toBe(134)
  })
})

describe('typecheckDeath: the wiring', () => {
  const repo = join(__dirname, '..', '..')
  const read = (...parts: string[]) => readFileSync(join(repo, ...parts), 'utf8')

  it('the build and the typecheck both run tsc through the one runner', () => {
    expect(read('scripts', 'tsc-build.mjs')).toContain("runTsc('build', run.args, { label: run.part.name })")
    expect(read('scripts', 'typecheck-queued.mjs')).toContain("runTsc('typecheck', ['-p', part.config, ...process.argv.slice(2)], { label: part.name })")
  })

  it('a tsc that never started exits 127, which no part reads as an answer', () => {
    expect(k.NOT_STARTED_EXIT).toBe(127)
    const runner = read('scripts', 'lib', 'runTsc.mjs')
    expect(runner).toContain('return Promise.resolve(NOT_STARTED_EXIT)')
    expect(runner).toContain('resolveRun(NOT_STARTED_EXIT)')
    expect(runner).not.toMatch(/resolve(Run)?\(1\)/)
  })

  it('the runner watches stderr, prints the death line last and gives a crash its own exit code', () => {
    const runner = read('scripts', 'lib', 'runTsc.mjs')
    expect(runner).toContain("stdio: ['inherit', 'inherit', 'pipe']")
    expect(runner).toContain('crashed = sawCrash(chunk)')
    expect(runner).toContain("child.on('close'")
    expect(runner).toContain('deathWords({ who, code, signal, crashed })')
    expect(runner).toContain('resolveRun(exitCodeFor({ code, signal, crashed }))')
  })
})

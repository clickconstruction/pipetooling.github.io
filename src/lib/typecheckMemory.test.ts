import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error — scripts/lib/runTsc.mjs runs the kernel on bare Node, so it is plain JS with no types
import * as kernel from '../../scripts/lib/typecheckMemory.mjs'

/**
 * scripts/lib/typecheckMemory.mjs writes the one line every tsc ends with: its time and the most it held
 * resident against what the machine has, and a warning from four fifths of the machine (punch list #434,
 * PR 2; read from outside the process since v2.9911, when the compiler became a native program). These pin
 * the two readers, the keeper of the largest reading, the words, the warning and its GitHub annotation, and
 * the runner's wiring.
 */
type Keeper = { take: (kb: number | null) => void; peakMb: () => number | null }
type Words = { who: string; label?: string; peakMb: number | null; totalMb: number }
const k = kernel as {
  SAMPLE_MS: number
  NEAR_SHARE: number
  CARD: string
  peakKbFromProcStatus: (text: unknown) => number | null
  residentKbFromPs: (text: unknown) => number | null
  peakKeeper: () => Keeper
  machineMb: (totalMemBytes: number) => number
  nearMachine: (peakMb: number | null, totalMb: number) => boolean
  wallWords: (ms: number) => string
  memoryWords: (o: Words & { wallMs: number }) => string
  nearWords: (o: Words) => string | null
  nearAnnotation: (o: { words: string | null; label?: string; env?: Record<string, string | undefined> }) => string | null
}

const MB = 1024 * 1024
const repo = join(__dirname, '..', '..')
const read = (...parts: string[]) => readFileSync(join(repo, ...parts), 'utf8')

/** A GitHub runner's memory, as `os.totalmem()` gave it on 2026-11-24. */
const RUNNER_MB = 15701

describe('typecheckMemory: reading a running tsc from outside', () => {
  it("Linux gives the kernel's own high-water mark, which is the peak and not what is held now", () => {
    const status = ['Name:\ttsc', 'VmPeak:\t 9000000 kB', 'VmSize:\t 8000000 kB', 'VmHWM:\t 4194304 kB', 'VmRSS:\t 1048576 kB', 'Threads:\t16', ''].join('\n')
    expect(k.peakKbFromProcStatus(status)).toBe(4194304)
    expect(k.peakKbFromProcStatus('Name:\ttsc\nVmRSS:\t 12 kB\n')).toBeNull()
    expect(k.peakKbFromProcStatus('')).toBeNull()
  })

  it('a Mac gives what ps says the process holds now, and nothing for a process that has ended', () => {
    expect(k.residentKbFromPs('  5001792\n')).toBe(5001792)
    expect(k.residentKbFromPs('')).toBeNull()
    expect(k.residentKbFromPs('  RSS\n 123\n')).toBeNull()
    expect(k.residentKbFromPs('0\n')).toBeNull()
  })

  it('the keeper holds the largest reading in MB and answers null when there was none', () => {
    const none = k.peakKeeper()
    none.take(null)
    none.take(Number.NaN)
    expect(none.peakMb()).toBeNull()
    const some = k.peakKeeper()
    for (const kb of [1024, 4194304, null, 2048]) some.take(kb)
    expect(some.peakMb()).toBe(4096)
  })

  it('reads four times a second, so a part of a few seconds is read more than once', () => {
    expect(k.SAMPLE_MS).toBe(250)
    expect(k.machineMb(RUNNER_MB * MB)).toBe(RUNNER_MB)
    expect(k.machineMb(Number.NaN)).toBe(0)
  })
})

describe('typecheckMemory: the words', () => {
  it('the time reads as minutes and seconds', () => {
    expect(k.wallWords(0)).toBe('0:00')
    expect(k.wallWords(17_400)).toBe('0:17')
    expect(k.wallWords(397_000)).toBe('6:37')
    expect(k.wallWords(3_725_000)).toBe('1:02:05')
  })

  it("a run says its time and its peak against the machine's memory", () => {
    expect(k.memoryWords({ who: 'typecheck', label: 'middle', peakMb: 6014, totalMb: RUNNER_MB, wallMs: 41_000 })).toBe(
      "typecheck: middle's tsc took 0:41 and held 6,014 MB resident at most, 38% of this machine's 15,701 MB.",
    )
  })

  it('a run with no reading says its time alone, and a run with no label is plain tsc', () => {
    expect(k.memoryWords({ who: 'build', peakMb: null, totalMb: RUNNER_MB, wallMs: 400 })).toBe('build: tsc took 0:00.')
    expect(k.memoryWords({ who: 'build', label: 'app', peakMb: 900, totalMb: 0, wallMs: 4_000 })).toBe("build: app's tsc took 0:04 and held 900 MB resident at most.")
  })
})

describe('typecheckMemory: the warning', () => {
  it("starts at four fifths of the machine's memory", () => {
    expect(k.NEAR_SHARE).toBe(0.8)
    expect(k.nearMachine(12560, RUNNER_MB)).toBe(false)
    expect(k.nearMachine(12561, RUNNER_MB)).toBe(true)
    expect(k.nearMachine(null, RUNNER_MB)).toBe(false)
    expect(k.nearMachine(12561, 0)).toBe(false)
  })

  it('says nothing under it, and above it names the room left and the card', () => {
    expect(k.nearWords({ who: 'typecheck', label: 'middle', peakMb: 6014, totalMb: RUNNER_MB })).toBeNull()
    const words = k.nearWords({ who: 'typecheck', label: 'middle', peakMb: 13000, totalMb: RUNNER_MB })
    expect(words).toBe(
      "typecheck: NEAR THE MACHINE'S MEMORY. middle's tsc held 13,000 MB of this machine's 15,701 MB (83%), which leaves 2,701 MB for everything else. " +
        "This is a warning and the check's answer stands. The program grows with the code and a machine out of memory kills tsc with no verdict, so cut the program before then: " +
        'punch list #434, to-dos/type-check-in-parts.md.',
    )
    expect(words).toContain(k.CARD)
    expect(read('to-dos', 'type-check-in-parts.md')).toContain('number: 434')
  })

  it('is an annotation on GitHub Actions alone, with the percent sign escaped', () => {
    const words = k.nearWords({ who: 'build', label: 'app', peakMb: 13000, totalMb: RUNNER_MB })
    expect(k.nearAnnotation({ words, label: 'app', env: {} })).toBeNull()
    expect(k.nearAnnotation({ words: null, label: 'app', env: { GITHUB_ACTIONS: 'true' } })).toBeNull()
    const annotation = k.nearAnnotation({ words, label: 'app', env: { GITHUB_ACTIONS: 'true' } })
    expect(annotation).toMatch(/^::warning title=The type check is near the machine's memory \(app\)::build: NEAR THE MACHINE'S MEMORY\. /)
    expect(annotation).toContain('(83%25)')
    expect(annotation).not.toMatch(/\d%[^2]/)
    expect(annotation?.split('\n')).toHaveLength(1)
  })
})

describe('typecheckMemory: the wiring', () => {
  it('the runner reads the process as it runs and prints the words when tsc answered', () => {
    const runner = read('scripts', 'lib', 'runTsc.mjs')
    expect(runner).toContain('if (child.pid) readResident(child.pid, peak.take)')
    expect(runner).toContain('}, SAMPLE_MS)')
    expect(runner).toContain('memoryWords({ who, label, peakMb, totalMb, wallMs: Date.now() - startedAt })')
    expect(runner.indexOf('deathWords({ who, code, signal, crashed })')).toBeLessThan(runner.indexOf('memoryWords({ who, label'))
    // The warning never changes the answer: the exit code is tsc's own.
    expect(runner).toContain('resolveRun(exitCodeFor({ code, signal, crashed }))')
    expect(runner).not.toMatch(/near[^\n]*resolveRun\(1\)/)
  })

  it('each caller names its run, so the line says which part it was', () => {
    expect(read('scripts', 'typecheck-queued.mjs')).toContain('{ label: part.name }')
    expect(read('scripts', 'tsc-build.mjs')).toContain('{ label: run.part.name }')
  })
})

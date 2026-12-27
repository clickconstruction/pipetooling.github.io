/**
 * What the wrapper says when tsc dies instead of answering, and the exit code it gives.
 * Plain JS with no dependencies: scripts/lib/runTsc.mjs runs it on bare Node, and
 * src/lib/typecheckDeath.test.ts pins it.
 *
 * A tsc that dies prints no `error TS` line, so through a pipe that keeps the last lines, or a grep for
 * `error TS`, the run reads as clean. `deathWords` is the one line that says it was no verdict.
 *
 * TypeScript 7's compiler is a Go program (v2.9911). It has no heap cap of its own: out of memory, the machine
 * kills it (SIGKILL), or Go itself stops with `fatal error: runtime: out of memory`. A Go program that stops
 * that way, or on a `panic:`, exits 2, which is also tsc's own code for "type errors found". So the runner
 * watches stderr for Go's two words, and a run that printed one is no verdict whatever its exit code.
 * Until v2.9911 tsc ran on Node under a heap sized from the machine, and this file sized it (v2.8482).
 */

/** What the Go runtime writes at the start of a line on stderr when the program stops without finishing. */
export const CRASH_PATTERN = /(?:^|\n)(?:fatal error:|panic:) /

/** How much of the end of the stream so far is kept, so a line cut across two chunks is still seen. */
export const CARRY_CHARS = 16

/**
 * Watches a stream's text for the Go runtime's words without keeping the stream.
 * The function it returns takes each chunk in order and answers whether one has been seen so far.
 */
export function crashWatcher() {
  let carry = '\n'
  let seen = false
  return (chunk) => {
    if (seen) return true
    const text = carry + String(chunk)
    if (CRASH_PATTERN.test(text)) seen = true
    carry = text.slice(-CARRY_CHARS)
    return seen
  }
}

/** Signal numbers for the exit code, the shell's 128 + n. Only the ones a check meets. */
const SIGNAL_NUMBERS = { SIGHUP: 1, SIGINT: 2, SIGQUIT: 3, SIGABRT: 6, SIGKILL: 9, SIGSEGV: 11, SIGTERM: 15 }

/** The exit code of a run that crashed with an exit code of its own: an abort's, so nothing reads it as tsc's answer. */
export const CRASH_EXIT = 134

/** The exit code when tsc never started: the shell's "command not found", so nothing reads it as tsc's answer either. */
export const NOT_STARTED_EXIT = 127

/**
 * The wrapper's exit code: tsc's own, or 128 + n when a signal ended it (137 for a kill), or `CRASH_EXIT`
 * when the Go runtime stopped it. Never 0 for a signal or a crash.
 */
export function exitCodeFor({ code, signal, crashed = false }) {
  if (signal) return SIGNAL_NUMBERS[signal] ? 128 + SIGNAL_NUMBERS[signal] : 1
  if (crashed) return CRASH_EXIT
  return code ?? 1
}

const NOT_CLEAN = 'No "error TS" line above does not mean the code is clean.'

/**
 * One line for a tsc that ended without a verdict, or null when tsc answered (exit 0, or 1 or 2 with its errors).
 * `crashed` is the watcher's answer; `code` and `signal` are the child's; `who` is `typecheck` or `build`.
 */
export function deathWords({ who, code, signal, crashed = false }) {
  const killed = signal === 'SIGKILL' || code === 137
  if (killed) {
    return `${who}: NO VERDICT. tsc was killed (${signal ?? `exit ${code}`}) before it finished, which is how a machine that is out of memory stops it. ${NOT_CLEAN}`
  }
  if (signal) return `${who}: NO VERDICT. tsc was stopped by ${signal} before it finished. ${NOT_CLEAN}`
  if (crashed || code === CRASH_EXIT) {
    return `${who}: NO VERDICT. tsc crashed (exit ${code}) and stopped before it finished: its own words are above. ${NOT_CLEAN} Run it again; if the words name memory, with fewer programs running on this machine.`
  }
  return null
}

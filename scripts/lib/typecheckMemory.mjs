/**
 * What a type check says about its memory, and when it warns (punch list #434, PR 2).
 * Plain JS with no dependencies: scripts/lib/runTsc.mjs runs it on bare Node, and
 * src/lib/typecheckMemory.test.ts pins it.
 *
 * The memory tsc needs grows with the code, and TypeScript 7's compiler has no cap of its own: its limit
 * is the machine, which kills it with no verdict. So every run of tsc ends with one line: how long it took
 * and the most it held resident, against what the machine has. A run that held four fifths of the machine
 * gets a warning after it.
 *
 * Where the number comes from. The compiler is a native program since v2.9911, so nothing can be loaded
 * into it to report on itself, as the hook was into TypeScript 5.6. The runner reads the process from
 * outside while it runs, every `SAMPLE_MS`. On Linux it reads the kernel's own high-water mark (`VmHWM` in
 * `/proc/<pid>/status`), which is exact up to the last read. On a Mac it reads what `ps` says the process
 * holds at that moment and keeps the largest, so a peak between two reads can be missed by a little.
 * Windows has neither, and the line there is the time alone.
 */

/** How often the runner reads what tsc holds, in ms. */
export const SAMPLE_MS = 250
/** A run that held this share of the machine's memory or more is near it. */
export const NEAR_SHARE = 0.8
/** Where the numbers and the plan live. */
export const CARD = 'punch list #434, to-dos/type-check-in-parts.md'

const MB = 1024 * 1024
const KB = 1024

/** The peak resident size in kB out of Linux's `/proc/<pid>/status`, or null when the text does not hold one. */
export function peakKbFromProcStatus(text) {
  const found = /^VmHWM:\s+(\d+)\s+kB\s*$/m.exec(String(text))
  return found ? Number(found[1]) : null
}

/** The resident size in kB out of `ps -o rss= -p <pid>`, or null: a process that has ended prints nothing. */
export function residentKbFromPs(text) {
  const line = String(text).trim()
  return /^\d+$/.test(line) && Number(line) > 0 ? Number(line) : null
}

/**
 * Keeps the largest reading. `take(kb)` takes one, null and nonsense ignored; `peakMb()` answers the largest
 * so far in MB, or null when there was none: a run too short to be read once, or a platform with no reader.
 */
export function peakKeeper() {
  let peakKb = 0
  return {
    take(kb) {
      if (Number.isFinite(kb) && kb > peakKb) peakKb = kb
    },
    peakMb() {
      return peakKb > 0 ? Math.round(peakKb / KB) : null
    },
  }
}

/** `os.totalmem()` in MB. */
export function machineMb(totalMemBytes) {
  return Number.isFinite(totalMemBytes) && totalMemBytes > 0 ? Math.round(totalMemBytes / MB) : 0
}

/** True when the run held `NEAR_SHARE` of the machine's memory or more. */
export function nearMachine(peakMb, totalMb) {
  return peakMb !== null && totalMb > 0 && peakMb >= totalMb * NEAR_SHARE
}

const mb = (n) => `${Math.round(n).toLocaleString('en-US')} MB`
const share = (n, of) => `${Math.round((n / of) * 100)}%`

/** `m:ss`, or `h:mm:ss` past an hour. */
export function wallWords(ms) {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** What the words call the run: its label when the caller gave one (a part's name), else plain tsc. */
const named = (label) => (label ? `${label}'s tsc` : 'tsc')

/**
 * The last line of every tsc that answered. `who` is `typecheck` or `build`, `label` the part's name,
 * `peakMb` the keeper's answer and `totalMb` the machine's memory. With no reading it is the time alone.
 */
export function memoryWords({ who, label, peakMb, totalMb, wallMs }) {
  const start = `${who}: ${named(label)} took ${wallWords(wallMs)}`
  if (peakMb === null) return `${start}.`
  if (!(totalMb > 0)) return `${start} and held ${mb(peakMb)} resident at most.`
  return `${start} and held ${mb(peakMb)} resident at most, ${share(peakMb, totalMb)} of this machine's ${mb(totalMb)}.`
}

/** The line a run near the machine's memory gets after its memory line, or null. It is a warning: the check's answer stands. */
export function nearWords({ who, label, peakMb, totalMb }) {
  if (!nearMachine(peakMb, totalMb)) return null
  return (
    `${who}: NEAR THE MACHINE'S MEMORY. ${named(label)} held ${mb(peakMb)} of this machine's ${mb(totalMb)} (${share(peakMb, totalMb)}), which leaves ${mb(Math.max(0, totalMb - peakMb))} for everything else. ` +
    `This is a warning and the check's answer stands. The program grows with the code and a machine out of memory kills tsc with no verdict, so cut the program before then: ${CARD}.`
  )
}

/** A workflow command's message: GitHub reads `%`, a return and a line break as its own. */
function commandData(text) {
  return String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')
}

/**
 * The GitHub Actions line that puts the warning on the run's page and the pull request's checks, or null
 * anywhere else. The title holds no `:` and no `,`, which a command's property would need escaped.
 */
export function nearAnnotation({ words, label, env = {} }) {
  if (!words || env.GITHUB_ACTIONS !== 'true') return null
  const title = `The type check is near the machine's memory${label ? ` (${label})` : ''}`
  return `::warning title=${commandData(title)}::${commandData(words)}`
}

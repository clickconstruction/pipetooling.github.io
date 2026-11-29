/**
 * The edge kernels the lowest project reads, as a `files` list in `scripts/lowest-kernels.json` that
 * `tsconfig.lowest.json` takes through `extends` (punch list #434, the split's step 4a). Plain JS:
 * scripts/gen-lowest-project.mjs, scripts/typecheck-queued.mjs and scripts/tsc-build.mjs run it on bare Node,
 * and src/lib/lowestKernels.test.ts pins it on a small tree of its own.
 *
 * Why a list. The lowest project is `src/lib`, `src/utils`, `src/types` and `src/constants` without their
 * tests, and it emits declarations, so it is `composite`. A composite project refuses a file it imports that
 * its own config does not name (TS6307). The lowest folders import about 340 of the files under
 * `supabase/functions`, and the folder as a whole cannot be named: most of it runs on Deno alone. So the list
 * is what the folders import, followed all the way down, as TypeScript itself resolves it.
 *
 * Why a file of its own. A root `tsconfig*.json` is in the key of CI's typecheck cache, and a change to one
 * brings the whole suite back to a pull request's own run (scripts/lib/nearTests.mjs). A kernel joins the list
 * a few times a week, and neither is wanted for that: tsc takes one root file more from a restored build info
 * as it takes a new file under `src`. So the config holds the options and is hashed, and the list is not.
 * A path in an extended config is read from that config's own folder, hence the `../` on every line.
 *
 * Why the type check writes it. Two pull requests that each import a kernel for the first time would each
 * need the other's line, so whichever merged second would go red on a list it never touched. So
 * `npm run typecheck` and the build's `tsc -b` write the list before tsc reads it, and a list one kernel
 * behind never fails a run. The committed copy is what a plain `tsc -p` reads, and CI warns when it is behind.
 *
 * Why the project above is read too (step 6a). The middle project, the components, hooks and contexts, is
 * composite as well and imports kernels of its own, five of them on 2026-11-29 that no lowest folder reads.
 * They are written into this one list, so the lowest project holds every kernel and the middle one reads a
 * kernel as it reads any lowest file, by its declaration.
 *
 * It reads the two programs and checks no types: about six seconds.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import ts from 'typescript'

export const LOWEST_CONFIG = 'tsconfig.lowest.json'
/**
 * The composite projects above the lowest one (the split's step 6a). Their folders import edge kernels too, some
 * of them kernels no lowest folder reads, and a composite project refuses those the same way. They join the one
 * list: a kernel is the lowest project's file whoever reads it, and a project above reads its declaration.
 */
export const READER_CONFIGS = ['tsconfig.middle.json']
export const KERNEL_LIST = 'scripts/lowest-kernels.json'
const KERNELS = 'supabase/functions/'

const posix = (path) => path.split('\\').join('/')

/**
 * The list as it stands and as it should be, under `root`. Throws an Error whose message says what is wrong
 * when the config does not take its files from the list, or when TypeScript cannot read the config.
 * `added` and `gone` are repo-relative paths; `behind` is true when the file is not what `next` holds.
 */
export function readLowestKernels(root) {
  const configPath = resolve(root, LOWEST_CONFIG)
  const listPath = resolve(root, KERNEL_LIST)
  const listDir = dirname(listPath)

  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  const extended = [config.extends].flat()
  if (!extended.includes(`./${KERNEL_LIST}`) || config.files !== undefined) {
    throw new Error(`${LOWEST_CONFIG} must take its files from ./${KERNEL_LIST} through "extends" and name none itself.`)
  }

  let text = ''
  try {
    text = readFileSync(listPath, 'utf8')
  } catch {
    // No list yet: everything the folders import is to add.
  }
  let listedRaw = []
  try {
    listedRaw = text ? (JSON.parse(text).files ?? []) : []
  } catch {
    // A list that is not JSON (a conflict's markers left in it) is written again whole.
  }
  const listed = listedRaw.map((f) => posix(relative(root, resolve(listDir, f))))

  // The folders' own files are the roots; the list is left out so a kernel nobody imports any more falls off.
  const withoutList = { ...config, extends: extended.filter((e) => e !== `./${KERNEL_LIST}`) }
  const parsed = ts.parseJsonConfigFileContent(withoutList, ts.sys, root, undefined, configPath)
  if (parsed.errors.length) {
    throw new Error(parsed.errors.map((e) => ts.flattenDiagnosticMessageText(e.messageText, '\n')).join('\n'))
  }
  // And the files of each project above, where there is one: what they import of the kernels is listed too.
  const rootNames = [...parsed.fileNames]
  for (const reader of READER_CONFIGS) {
    const readerPath = resolve(root, reader)
    if (!existsSync(readerPath)) continue
    const raw = ts.readConfigFile(readerPath, ts.sys.readFile)
    const above = raw.error ? { errors: [raw.error], fileNames: [] } : ts.parseJsonConfigFileContent({ ...raw.config, references: undefined }, ts.sys, root, undefined, readerPath)
    if (above.errors.length) {
      throw new Error(`${reader}: ${above.errors.map((e) => ts.flattenDiagnosticMessageText(e.messageText, '\n')).join('\n')}`)
    }
    rootNames.push(...above.fileNames)
  }
  const program = ts.createProgram({
    rootNames,
    options: { ...parsed.options, composite: false, incremental: false, tsBuildInfoFile: undefined, noEmit: true },
  })
  const files = program
    .getSourceFiles()
    .map((f) => posix(relative(root, f.fileName)))
    .filter((f) => f.startsWith(KERNELS))
    .sort()

  const next = `${JSON.stringify({ files: files.map((f) => posix(relative(listDir, resolve(root, f)))) }, null, 2)}\n`
  const was = new Set(listed)
  const now = new Set(files)
  return {
    files,
    next,
    behind: next !== text,
    added: files.filter((f) => !was.has(f)),
    gone: listed.filter((f) => !now.has(f)),
  }
}

/** The same, and the file written again when it is behind. */
export function writeLowestKernels(root) {
  const result = readLowestKernels(root)
  if (result.behind) writeFileSync(resolve(root, KERNEL_LIST), result.next)
  return result
}

/**
 * The line a run prints when it wrote the list again, or null when the list was current. `who` names the
 * caller, `typecheck` or `build`.
 */
export function kernelListWords({ who, behind, added, gone }) {
  if (!behind) return null
  const lead = `${who}: ${KERNEL_LIST} was behind what the lowest project’s folders and the middle project’s import, so it is written again before tsc reads it`
  if (!added && !gone) return `${lead}: the same kernels, written as the script writes them. Commit it with your change.`
  const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`
  return `${lead}: ${counted(added, 'kernel', 'kernels')} added, ${counted(gone, 'kernel', 'kernels')} taken off. Commit it with your change.`
}

/**
 * Writes the list when it is behind and says so in one line through `log`. A list that cannot be read or
 * written is said in one line too and never throws: tsc then reads the list as it stands and says what is
 * wrong in its own words.
 */
export function keepKernelListCurrent({ root, who, log = console.error }) {
  try {
    const result = writeLowestKernels(root)
    const words = kernelListWords({ who, behind: result.behind, added: result.added.length, gone: result.gone.length })
    if (words) log(words)
    return result
  } catch (e) {
    log(`${who}: the lowest project's list of edge kernels could not be written, so tsc reads ${KERNEL_LIST} as it stands: ${e && e.message ? e.message : String(e)}`)
    return null
  }
}

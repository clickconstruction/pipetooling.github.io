#!/usr/bin/env node
/**
 * The edge kernels the lowest project reads, written into `scripts/lowest-kernels.json` as a `files` list that
 * `tsconfig.lowest.json` takes through `extends` (punch list #434, the split's step 4a).
 *
 *   npm run gen:lowest-project     # rewrites the list
 *   npm run check:lowest-project   # exits 1 when the list is behind, and names what moved (CI runs it)
 *
 * Why a list. The lowest project is `src/lib`, `src/utils`, `src/types` and `src/constants` without their
 * tests, and it emits declarations, so it is `composite`. A composite project refuses a file it imports
 * that its own config does not name (TS6307). The lowest folders import about 340 of the files under
 * `supabase/functions`, and the folder as a whole cannot be named: most of it runs on Deno alone. So the
 * list is what the folders import, followed all the way down, as TypeScript itself resolves it.
 *
 * Why a file of its own. A root `tsconfig*.json` is in the key of CI's typecheck cache, and a change to one
 * brings the whole suite back to a pull request's own run (scripts/lib/nearTests.mjs). A kernel joins the list
 * a few times a week, and neither is wanted for that: tsc takes one root file more from a restored build info
 * as it takes a new file under `src`. So the config holds the options and is hashed, and the list is not.
 * A path in an extended config is read from that config's own folder, hence the `../` on every line.
 *
 * It reads the program and checks no types: about 20 seconds.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CONFIG = 'tsconfig.lowest.json'
const LIST = 'scripts/lowest-kernels.json'
const KERNELS = 'supabase/functions/'
const configPath = resolve(root, CONFIG)
const listPath = resolve(root, LIST)
const listDir = dirname(listPath)

const config = JSON.parse(readFileSync(configPath, 'utf8'))
const extended = [config.extends].flat()
if (!extended.includes(`./${LIST}`) || config.files !== undefined) {
  console.error(`gen-lowest-project: ${CONFIG} must take its files from ./${LIST} through "extends" and name none itself.`)
  process.exit(1)
}

let text = ''
try {
  text = readFileSync(listPath, 'utf8')
} catch {
  // No list yet: everything the folders import is to add.
}
const listed = text ? (JSON.parse(text).files ?? []).map((f) => relative(root, resolve(listDir, f)).split('\\').join('/')) : []

// The folders' own files are the roots; the list is left out so a kernel nobody imports any more falls off.
const withoutList = { ...config, extends: extended.filter((e) => e !== `./${LIST}`) }
const parsed = ts.parseJsonConfigFileContent(withoutList, ts.sys, root, undefined, configPath)
if (parsed.errors.length) {
  for (const e of parsed.errors) console.error(`gen-lowest-project: ${ts.flattenDiagnosticMessageText(e.messageText, '\n')}`)
  process.exit(1)
}
const program = ts.createProgram({
  rootNames: parsed.fileNames,
  options: { ...parsed.options, composite: false, incremental: false, tsBuildInfoFile: undefined, noEmit: true },
})
const files = program
  .getSourceFiles()
  .map((f) => relative(root, f.fileName).split('\\').join('/'))
  .filter((f) => f.startsWith(KERNELS))
  .sort()

const next = `${JSON.stringify({ files: files.map((f) => relative(listDir, resolve(root, f)).split('\\').join('/')) }, null, 2)}\n`

if (process.argv.includes('--check')) {
  if (next === text) {
    console.log(`gen-lowest-project: ${LIST} names all ${files.length} edge kernels the lowest folders read.`)
    process.exit(0)
  }
  const was = new Set(listed)
  const now = new Set(files)
  const added = files.filter((f) => !was.has(f))
  const gone = listed.filter((f) => !now.has(f))
  console.error(`gen-lowest-project: ${LIST} is behind what src/lib, src/utils, src/types and src/constants import.`)
  for (const f of added) console.error(`  to add: ${f}`)
  for (const f of gone) console.error(`  to take off: ${f}`)
  if (!added.length && !gone.length) console.error('  the list is right and the file is not as this script writes it.')
  console.error(`Run: npm run gen:lowest-project, and commit ${LIST}. The type check refuses a kernel the list does not name (TS6307).`)
  process.exit(1)
}

writeFileSync(listPath, next)
console.log(`gen-lowest-project: wrote ${files.length} edge kernels into ${LIST}.`)

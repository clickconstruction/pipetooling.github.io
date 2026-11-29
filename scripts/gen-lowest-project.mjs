#!/usr/bin/env node
/**
 * The edge kernels the lowest project reads, written into `tsconfig.lowest.json` as its `files` list
 * (punch list #434, the split's step 4a).
 *
 *   node scripts/gen-lowest-project.mjs           # rewrites the list
 *   node scripts/gen-lowest-project.mjs --check   # exits 1 when the list is behind, and names what moved
 *
 * Why a list. The lowest project is `src/lib`, `src/utils`, `src/types` and `src/constants` without their
 * tests, and it emits declarations, so it is `composite`. A composite project refuses a file it imports
 * that its own config does not name (TS6307). The lowest folders import about 340 of the files under
 * `supabase/functions`, and the folder as a whole cannot be named: most of it runs on Deno alone. So the
 * list is what the folders import, followed all the way down, as TypeScript itself resolves it.
 *
 * It reads the program and checks no types: about 20 seconds.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const configPath = resolve(root, 'tsconfig.lowest.json')
const KERNELS = 'supabase/functions/'

const text = readFileSync(configPath, 'utf8')
const config = JSON.parse(text)
const { files: listed = [], ...withoutFiles } = config

// The folders' own files are the roots; `files` is left out so a kernel nobody imports any more falls off.
// A copy goes to the parser, which writes its own keys into what it is handed.
const parsed = ts.parseJsonConfigFileContent(structuredClone(withoutFiles), ts.sys, root, undefined, configPath)
const program = ts.createProgram({
  rootNames: parsed.fileNames,
  options: { ...parsed.options, composite: false, incremental: false, tsBuildInfoFile: undefined, noEmit: true },
})
const files = program
  .getSourceFiles()
  .map((f) => relative(root, f.fileName).split('\\').join('/'))
  .filter((f) => f.startsWith(KERNELS))
  .sort()

const next = `${JSON.stringify({ ...withoutFiles, files }, null, 2)}\n`

if (process.argv.includes('--check')) {
  if (next === text) {
    console.log(`gen-lowest-project: tsconfig.lowest.json names all ${files.length} edge kernels the lowest folders read.`)
    process.exit(0)
  }
  const was = new Set(listed)
  const now = new Set(files)
  const added = files.filter((f) => !was.has(f))
  const gone = listed.filter((f) => !now.has(f))
  console.error('gen-lowest-project: tsconfig.lowest.json is behind what the lowest folders import.')
  for (const f of added) console.error(`  to add: ${f}`)
  for (const f of gone) console.error(`  to take off: ${f}`)
  if (!added.length && !gone.length) console.error('  the list is right and the file is not as this script writes it.')
  console.error('Run: node scripts/gen-lowest-project.mjs')
  process.exit(1)
}

writeFileSync(configPath, next)
console.log(`gen-lowest-project: wrote ${files.length} edge kernels into tsconfig.lowest.json.`)

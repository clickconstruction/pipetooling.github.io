#!/usr/bin/env node
/**
 * The edge kernels the lowest project reads, written into `scripts/lowest-kernels.json` (punch list #434, the
 * split's step 4a). Why there is a list, why it is a file of its own and why the type check writes it too:
 * scripts/lib/lowestKernels.mjs.
 *
 *   npm run gen:lowest-project     # rewrites the list
 *   npm run check:lowest-project   # exits 1 when the list is behind, and names what moved (CI warns on it)
 *
 * `npm run typecheck` and the build's `tsc -b` write the list themselves before tsc reads it, so a run never
 * fails on it. This is for committing the list with the change that moved it.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { KERNEL_LIST, readLowestKernels, writeLowestKernels } from './lib/lowestKernels.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const check = process.argv.includes('--check')

let result
try {
  result = check ? readLowestKernels(root) : writeLowestKernels(root)
} catch (e) {
  console.error(`gen-lowest-project: ${e && e.message ? e.message : String(e)}`)
  process.exit(1)
}

if (!check) {
  console.log(`gen-lowest-project: wrote ${result.files.length} edge kernels into ${KERNEL_LIST}.`)
  process.exit(0)
}
if (!result.behind) {
  console.log(`gen-lowest-project: ${KERNEL_LIST} names all ${result.files.length} edge kernels the lowest project’s folders and the middle project’s read.`)
  process.exit(0)
}
console.error(`gen-lowest-project: ${KERNEL_LIST} is behind what the lowest project’s folders and the middle project’s import.`)
for (const f of result.added) console.error(`  to add: ${f}`)
for (const f of result.gone) console.error(`  to take off: ${f}`)
if (!result.added.length && !result.gone.length) console.error('  the list is right and the file is not as this script writes it.')
console.error(`Run: npm run gen:lowest-project, and commit ${KERNEL_LIST}. npm run typecheck writes it for its own run either way.`)
process.exit(1)

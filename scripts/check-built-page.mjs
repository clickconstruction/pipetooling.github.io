#!/usr/bin/env node
/**
 * The check a built page passes before it is deployed (punch list #480, step 2). It reads the built folder, prints
 * what is at its top and the page's index.html as the deploy's step always did, and fails with every rule the page
 * breaks. The rules and their words are `lib/builtPage.mjs`; deploy.yml's "Verify build output" step runs this.
 *
 *   node scripts/check-built-page.mjs [built-folder]    (default dist)
 *
 * Run it after `npm run build`. It reads files alone, so it takes under a second.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { builtPageRefusals, builtPageReport } from './lib/builtPage.mjs'

const dir = resolve(process.argv[2] ?? 'dist')
const annotate = process.env.GITHUB_ACTIONS === 'true'

console.log(`Verifying build output in ${dir}...`)

const files = existsSync(dir) ? readdirSync(dir).sort() : []
console.log(files.length > 0 ? `At its top: ${files.join('  ')}` : 'The folder is missing or empty.')

const indexPath = join(dir, 'index.html')
const indexHtml = existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : null
if (indexHtml !== null) {
  console.log('')
  console.log('Contents of index.html:')
  console.log(indexHtml)
}

const refusals = builtPageRefusals({ files, indexHtml })
console.log('')
for (const line of builtPageReport(refusals, { annotate })) console.log(line)
process.exit(refusals.length === 0 ? 0 : 1)

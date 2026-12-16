#!/usr/bin/env node
/**
 * Writes the small file beside the page that names the commit the deploy built (punch list #480, step 5).
 * deploy.yml runs it after the built page is checked; `npm run check:live` reads the file from the live site.
 *
 *   node scripts/write-build-stamp.mjs [built-folder]    (default dist)
 *
 * The commit is GITHUB_SHA on a runner, and `git rev-parse HEAD` anywhere else.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { BUILD_STAMP_FILE, buildStamp } from './lib/liveBuild.mjs'

const dir = resolve(process.argv[2] ?? 'dist')
if (!existsSync(dir)) {
  console.error(`::error::${dir} is not there: the stamp is written after the build`)
  process.exit(1)
}
const commit = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const stamp = buildStamp({ commit, builtAt: new Date(), run: process.env.GITHUB_RUN_ID ?? null })
writeFileSync(join(dir, BUILD_STAMP_FILE), `${JSON.stringify(stamp)}\n`)
console.log(`${BUILD_STAMP_FILE}: ${JSON.stringify(stamp)}`)

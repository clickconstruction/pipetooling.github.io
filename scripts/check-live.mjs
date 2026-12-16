#!/usr/bin/env node
/**
 * Which commit is live, and is mine (punch list #480, step 5). Reads the small file the deploy writes beside the
 * page (`lib/liveBuild.mjs`), from the site named in CNAME, and says how many merges behind main the site is.
 *
 *   npm run check:live                  the live commit, when it was built, and how many merges wait
 *   npm run check:live -- 10655         is pull request #10655's merge live? exit 0 yes, 1 not yet
 *   npm run check:live -- <commit>      the same for a commit or a ref
 *
 * A merge is not a deploy: after a client change merges, this is the read that says it reached the site. It
 * fetches main first, and names an open `deploy-failed` issue when there is one (deploy-issue.yml opens it).
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { BUILD_STAMP_FILE, askedLine, liveLines, parseBuildStamp } from './lib/liveBuild.mjs'

const quiet = { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
const git = (args) => execFileSync('git', args, quiet).trim()
const tryGit = (args) => {
  try {
    return git(args)
  } catch {
    return null
  }
}

// LIVE_SITE names another address to read, for a proof against a built folder served on this machine.
const site = process.env.LIVE_SITE || `https://${readFileSync(new URL('../CNAME', import.meta.url), 'utf8').trim()}`
const asked = process.argv[2] ?? null

// The time in the address keeps GitHub Pages' ten-minute cache out of the answer.
const url = `${site}/${BUILD_STAMP_FILE}?t=${Date.now()}`
let text
try {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) })
  text = res.ok ? await res.text() : null
} catch (e) {
  console.error(`${site} did not answer (${e?.message ?? e}).`)
  process.exit(2)
}
const stamp = text === null ? null : parseBuildStamp(text)
if (!stamp) {
  console.error(`${site}/${BUILD_STAMP_FILE} is not there or is not a stamp. The site was built before the deploy wrote one, or the deploy's stamp step did not run.`)
  process.exit(2)
}

tryGit(['fetch', '--quiet', 'origin', 'main'])
const has = (commit) => tryGit(['cat-file', '-e', `${commit}^{commit}`]) !== null
const subject = has(stamp.commit) ? tryGit(['log', '-1', '--format=%s', stamp.commit]) : null
const behindText = has(stamp.commit) ? tryGit(['rev-list', '--count', `${stamp.commit}..origin/main`]) : null
const behind = behindText === null ? null : Number(behindText)
for (const line of liveLines({ site, stamp, subject, behind, now: new Date() })) console.log(line)

// A failing deploy has an open issue; say so beside a site that is behind.
if (behind !== 0) {
  try {
    const open = JSON.parse(execFileSync('gh', ['issue', 'list', '--label', 'deploy-failed', '--state', 'open', '--json', 'number,url'], quiet))
    for (const issue of open) console.log(`The deploy is failing: issue #${issue.number}  ${issue.url}`)
  } catch {
    // no gh here, or not signed in: the lines above stand on their own
  }
}

if (asked === null) process.exit(0)

// A pull request's number is its merge commit; anything else is a commit or a ref of this clone.
let commit = null
if (/^#?\d{1,6}$/.test(asked)) {
  try {
    commit = execFileSync('gh', ['pr', 'view', asked.replace('#', ''), '--json', 'mergeCommit', '-q', '.mergeCommit.oid'], quiet).trim() || null
  } catch {
    commit = null
  }
  if (!commit) {
    console.error(`Pull request ${asked} has no merge commit: it has not merged, or gh could not read it.`)
    process.exit(2)
  }
  tryGit(['fetch', '--quiet', 'origin', commit])
} else {
  commit = tryGit(['rev-parse', '--verify', `${asked}^{commit}`])
  if (!commit) {
    console.error(`${asked} is not a commit this clone knows.`)
    process.exit(2)
  }
}
let isLive = null
if (has(commit) && has(stamp.commit)) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', commit, stamp.commit], quiet)
    isLive = true
  } catch (e) {
    isLive = e?.status === 1 ? false : null
  }
}
const answer = askedLine({ asked, commit, isLive })
console.log(answer.line)
process.exit(answer.code)

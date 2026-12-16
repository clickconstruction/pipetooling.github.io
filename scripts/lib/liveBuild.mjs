/**
 * Which commit is live (punch list #480, step 5, the owner's pick of 2026-12-02). The deploy writes a small file
 * beside the page with the commit it built and when, and `npm run check:live` reads it from the live site and says
 * how many merges behind main the site is. Until this file nothing on the live site named its commit: a thread
 * read its own change in the file names of the live sw.js, and on 2026-12-02 twenty-nine merges sat on main and
 * not on the site for two hours while every thread read its merge and none read the site.
 *
 * Plain JS with no imports: deploy.yml runs `scripts/write-build-stamp.mjs` on bare Node right after the build.
 */

/** The file beside the page. Written after the service worker's manifest is made, so no browser keeps a copy. */
export const BUILD_STAMP_FILE = 'build.json'

const SHA = /^[0-9a-f]{40}$/

/**
 * The stamp the deploy writes.
 *
 * @param {{ commit: string, builtAt: Date, run?: string | number | null }} build
 * @returns {{ commit: string, built_at: string, run: string | null }}
 */
export function buildStamp(build) {
  if (!SHA.test(build.commit)) throw new Error(`not a commit: ${JSON.stringify(build.commit)}`)
  return { commit: build.commit, built_at: build.builtAt.toISOString(), run: build.run ? String(build.run) : null }
}

/**
 * A stamp read back from the live site, or null when the text is not one: a page of HTML where the file should be
 * (the site's 404 page is its index), an old shape, or a commit that is not forty hex letters.
 *
 * @param {string} text
 * @returns {{ commit: string, builtAt: Date, run: string | null } | null}
 */
export function parseBuildStamp(text) {
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || typeof raw.commit !== 'string' || !SHA.test(raw.commit)) return null
  const builtAt = new Date(typeof raw.built_at === 'string' ? raw.built_at : NaN)
  if (Number.isNaN(builtAt.getTime())) return null
  return { commit: raw.commit, builtAt, run: typeof raw.run === 'string' && raw.run ? raw.run : null }
}

/** "3 minutes ago", "2 hours ago", "4 days ago". */
export function agoWords(from, now) {
  const minutes = Math.max(0, Math.round((now.getTime() - from.getTime()) / 60000))
  if (minutes < 1) return 'under a minute ago'
  if (minutes < 90) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hours ago`
  return `${Math.round(hours / 24)} days ago`
}

/**
 * The lines `check:live` prints for the site as a whole.
 *
 * @param {{
 *   site: string,
 *   stamp: { commit: string, builtAt: Date, run: string | null },
 *   subject: string | null,   the live commit's first line, when this clone has the commit
 *   behind: number | null,    commits on main that the live commit does not hold; null when it could not be counted
 *   now: Date,
 * }} live
 * @returns {string[]}
 */
export function liveLines(live) {
  const lines = [
    `${live.site} is at ${live.stamp.commit.slice(0, 10)}${live.subject ? `  ${live.subject}` : ''}`,
    `built ${live.stamp.builtAt.toISOString().replace('.000Z', 'Z')}, ${agoWords(live.stamp.builtAt, live.now)}`,
  ]
  if (live.behind === null) lines.push('How far behind main that is could not be counted: this clone does not have the live commit. Run `git fetch origin main`.')
  else if (live.behind === 0) lines.push("It is main's newest commit: every merge is live.")
  else lines.push(`${live.behind} merge${live.behind === 1 ? '' : 's'} on main ${live.behind === 1 ? 'is' : 'are'} not live yet. A deploy takes about 10 to 15 minutes from its merge.`)
  return lines
}

/**
 * The line for one commit a thread asks about, and the exit code: 0 when it is live, 1 when it is not yet.
 *
 * @param {{ asked: string, commit: string, isLive: boolean | null }} answer  `isLive` null when it could not be told
 * @returns {{ line: string, code: number }}
 */
export function askedLine(answer) {
  const what = answer.asked === answer.commit ? answer.commit.slice(0, 10) : `${answer.asked} (${answer.commit.slice(0, 10)})`
  if (answer.isLive === null) return { line: `Whether ${what} is live could not be told: this clone does not have both commits.`, code: 2 }
  return answer.isLive ? { line: `✓ ${what} is live.`, code: 0 } : { line: `✗ ${what} is not live yet.`, code: 1 }
}

/**
 * What a finished deploy run does to the one issue that says the client deploy is failing (punch list #480, step 4,
 * the owner's picks of 2026-12-02). On that day every deploy of main failed for two hours and nobody saw it: each
 * thread read that its pull request had merged and none read the deploy. Now a failed run opens one issue, a later
 * failed run adds a line to it, and the next green run of main closes it. A failed deploy does not stop the merge
 * queue, so the issue says how many merges wait.
 *
 * Plain JS with no imports: deploy-issue.yml runs `scripts/deploy-issue.mjs` on bare Node, with no install.
 */

/** The label the issue carries. A session reads it with `gh issue list --label deploy-failed --state open`. */
export const DEPLOY_ISSUE_LABEL = 'deploy-failed'

export const DEPLOY_ISSUE_TITLE = 'The client deploy is failing: merges are not reaching the live site'

/**
 * The minutes deploy.yml gives each job (`timeout-minutes`); src/lib/deployIssue.test.ts holds these to the file.
 * GitHub reads a job that ran out of its minutes as cancelled, the same word as a run replaced while it waited.
 */
export const DEPLOY_JOB_MINUTES = { build: 30, deploy: 15 }

/** How long a job ran, in minutes, or NaN when its times are not there. */
function minutesRun(job) {
  return job?.started_at && job?.completed_at ? (Date.parse(job.completed_at) - Date.parse(job.started_at)) / 60000 : NaN
}

/**
 * A job that failed, or a cancelled one that ran its whole budget: on 2026-09-30 a stalled install held the deploy
 * for four and a half hours, and a timeout is how such a run ends now. A job cancelled sooner was cancelled by a
 * person or by a newer run, and says nothing of the build.
 *
 * @param {{ name: string, conclusion?: string | null, started_at?: string | null, completed_at?: string | null }} job
 */
export function jobFailed(job) {
  if (job.conclusion === 'failure' || job.conclusion === 'timed_out') return true
  if (job.conclusion !== 'cancelled') return false
  const limit = DEPLOY_JOB_MINUTES[job.name]
  const ran = minutesRun(job)
  // Half a minute of grace: the runner stops the job a little before or after the minute.
  return typeof limit === 'number' && Number.isFinite(ran) && ran >= limit - 0.5
}

/** The name of the first job that failed, or null when none did or the jobs could not be read. */
export function failedJobName(jobs) {
  return jobs.find(jobFailed)?.name ?? null
}

/**
 * What a run came to, from its conclusion as GitHub gives it and its jobs.
 *  - 'green': the page was deployed.
 *  - 'failed': a job failed or ran out of its minutes, so this run's build did not go live.
 *  - 'none': the run was cancelled or replaced while it waited.
 *
 * @param {string} conclusion  `workflow_run.conclusion`
 * @param {{ name: string, conclusion?: string | null, started_at?: string | null, completed_at?: string | null }[]} jobs
 * @returns {'failed' | 'green' | 'none'}
 */
export function deployOutcome(conclusion, jobs) {
  if (conclusion === 'success') return 'green'
  if (conclusion === 'failure' || conclusion === 'timed_out' || conclusion === 'startup_failure') return 'failed'
  if (conclusion === 'cancelled' && jobs.some(jobFailed)) return 'failed'
  return 'none'
}

const short = (sha) => (sha ? String(sha).slice(0, 10) : 'an unknown commit')

/** "3 merges on main are not on the live site.", or the plain words when the count could not be read. */
export function waitingWords(waiting) {
  if (typeof waiting !== 'number' || !Number.isFinite(waiting) || waiting < 0) {
    return 'How many merges wait could not be read.'
  }
  if (waiting === 0) return 'No merge waits behind it yet.'
  if (waiting === 1) return '1 merge on `main` is not on the live site.'
  return `${waiting} merges on \`main\` are not on the live site.`
}

/** One line for a failed run: what failed, on which commit, where to read it, and what waits. */
function failedLine(run) {
  const what = run.failedJob ? `The **${run.failedJob}** job of [run ${run.runId}](${run.runUrl})` : `[Run ${run.runId}](${run.runUrl})`
  const where = run.ref === 'main' ? 'on `main`' : `on the branch \`${run.ref}\`, started by hand`
  return `${what} failed ${where}, at commit \`${short(run.sha)}\`. ${waitingWords(run.waiting)}`
}

/**
 * What to do with the issue after a run.
 *
 * @param {{
 *   outcome: 'failed' | 'green' | 'none',
 *   failedJob: string | null,
 *   ref: string,            the branch the run was on, 'main' for a merge's deploy
 *   sha: string,
 *   runId: string | number,
 *   runUrl: string,
 *   waiting: number | null, merges on main since the last green deploy, this run's own among them
 *   openIssues: number[],   the open issues that carry the label, oldest first
 * }} run
 * @returns {{ act: 'none' } | { act: 'open', title: string, body: string } | { act: 'comment', issue: number, body: string }
 *   | { act: 'close', issues: number[], body: string }}
 */
export function deployIssuePlan(run) {
  if (run.outcome === 'failed') {
    if (run.openIssues.length > 0) {
      return { act: 'comment', issue: run.openIssues[0], body: `Still failing. ${failedLine(run)}` }
    }
    const body = [
      failedLine(run),
      '',
      'Nothing merged since the last green deploy is on the live site. The merge queue is not stopped, so more merges may land behind this one.',
      '',
      '**To read it:**',
      '',
      '```',
      `gh run view ${run.runId} --log-failed`,
      '```',
      '',
      'A change that mends the build goes through the merge queue like any other. The next green deploy of `main` closes this issue by itself, and each failed run until then adds a line here.',
      '',
      `Opened by \`deploy-issue.yml\` (punch list #480). Open ones: \`gh issue list --label ${DEPLOY_ISSUE_LABEL} --state open\`.`,
    ].join('\n')
    return { act: 'open', title: DEPLOY_ISSUE_TITLE, body }
  }
  // Only a green deploy of main closes it: a run by hand on a branch cannot reach the live site.
  if (run.outcome === 'green' && run.ref === 'main' && run.openIssues.length > 0) {
    return {
      act: 'close',
      issues: [...run.openIssues],
      body: `Green again. [Run ${run.runId}](${run.runUrl}) deployed commit \`${short(run.sha)}\`, and every merge up to it is on the live site.`,
    }
  }
  return { act: 'none' }
}

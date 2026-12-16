#!/usr/bin/env node
/**
 * After a deploy run: open, add to or close the one issue that says the client deploy is failing (punch list #480,
 * step 4). deploy-issue.yml runs this when a run of deploy.yml finishes; the rules and the words are
 * `lib/deployIssue.mjs`. It talks to GitHub through `gh`, which every runner has, with the run's own token.
 *
 *   RUN_ID=123 RUN_CONCLUSION=failure RUN_BRANCH=main RUN_SHA=<sha> node scripts/deploy-issue.mjs [--dry-run]
 *
 * `--dry-run` reads and prints what it would do, and writes nothing. It always exits 0: when GitHub does not answer
 * it prints a warning, since this job is a messenger and its own red run would be one more thing to read.
 */

import { execFileSync } from 'node:child_process'
import { DEPLOY_ISSUE_LABEL, deployIssuePlan, deployOutcome, failedJobName } from './lib/deployIssue.mjs'

const dryRun = process.argv.includes('--dry-run')
const env = process.env
const repo = env.GITHUB_REPOSITORY ?? ''
const runId = env.RUN_ID ?? ''
const conclusion = env.RUN_CONCLUSION ?? ''
const runUrl = env.RUN_URL || `${env.GITHUB_SERVER_URL ?? 'https://github.com'}/${repo}/actions/runs/${runId}`

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const ghJson = (args) => JSON.parse(gh(args))
const firstLine = (e) => String(e?.stderr || e?.message || e).trim().split('\n')[0]
/** A read that may fail without stopping the rest: the plan is then made from what could be read. */
const attempt = (what, read, fallback) => {
  try {
    return read()
  } catch (e) {
    console.log(`::warning::${what} could not be read (${firstLine(e)})`)
    return fallback
  }
}

try {
  if (!repo || !runId) throw new Error('GITHUB_REPOSITORY and RUN_ID are not set: this runs inside deploy-issue.yml')
  // A green run needs no jobs read. Any other does: for the job that failed, and for a cancelled job that timed out.
  const jobs = conclusion === 'success' ? [] : attempt("The run's jobs", () => ghJson(['api', `repos/${repo}/actions/runs/${runId}/jobs`]).jobs ?? [], [])
  const outcome = deployOutcome(conclusion, jobs)
  console.log(`run ${runId} on ${env.RUN_BRANCH || 'an unknown branch'}: ${conclusion || 'no conclusion'} · read as: ${outcome}`)
  if (outcome === 'none') {
    console.log('Cancelled, replaced or not finished: the issue is left as it is.')
    process.exit(0)
  }

  const openIssues = ghJson(['issue', 'list', '--repo', repo, '--label', DEPLOY_ISSUE_LABEL, '--state', 'open', '--limit', '20', '--json', 'number'])
    .map((i) => i.number)
    .sort((a, b) => a - b)

  // Merges on main since the last green deploy: a squash merge is one commit, so the count of commits is the count.
  let waiting = null
  if (outcome === 'failed') {
    waiting = attempt(
      'How many merges wait',
      () => {
        const last = ghJson(['run', 'list', '--repo', repo, '--workflow', 'deploy.yml', '--branch', 'main', '--status', 'success', '--limit', '1', '--json', 'headSha'])
        if (!last[0]?.headSha) return null
        return ghJson(['api', `repos/${repo}/compare/${last[0].headSha}...main`]).ahead_by ?? null
      },
      null,
    )
  }

  const plan = deployIssuePlan({ outcome, failedJob: failedJobName(jobs), ref: env.RUN_BRANCH ?? '', sha: env.RUN_SHA ?? '', runId, runUrl, waiting, openIssues })
  console.log(`open issues with the label: ${openIssues.length ? openIssues.map((n) => `#${n}`).join(', ') : 'none'} · the plan: ${plan.act}`)
  if (plan.act !== 'none') console.log(`\n${plan.act === 'open' ? `${plan.title}\n\n` : ''}${plan.body}\n`)
  if (dryRun || plan.act === 'none') process.exit(0)

  if (plan.act === 'open') {
    // The label is made when it is not there. When it is, `gh` refuses, and that is the answer wanted.
    try {
      gh(['label', 'create', DEPLOY_ISSUE_LABEL, '--repo', repo, '--color', 'B60205', '--description', 'A deploy of the client failed; closed by the next green deploy'])
    } catch {
      // already there
    }
    console.log(gh(['issue', 'create', '--repo', repo, '--title', plan.title, '--body', plan.body, '--label', DEPLOY_ISSUE_LABEL]).trim())
  } else if (plan.act === 'comment') {
    console.log(gh(['issue', 'comment', String(plan.issue), '--repo', repo, '--body', plan.body]).trim())
  } else if (plan.act === 'close') {
    for (const issue of plan.issues) gh(['issue', 'close', String(issue), '--repo', repo, '--comment', plan.body])
    console.log(`closed ${plan.issues.map((n) => `#${n}`).join(', ')}`)
  }
} catch (e) {
  console.log(`::warning::The deploy's issue was not written (${firstLine(e)})`)
}
process.exit(0)

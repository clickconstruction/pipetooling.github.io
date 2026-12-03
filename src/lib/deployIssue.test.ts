import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error — deploy-issue.yml runs the kernel on bare Node with no install, so it is plain JS with no types
import * as kernel from '../../scripts/lib/deployIssue.mjs'

/**
 * scripts/lib/deployIssue.mjs decides what a finished deploy run does to the one issue that says the client deploy
 * is failing (punch list #480, step 4). These pin each outcome, the words of the issue, and that deploy-issue.yml
 * hands the script what it reads.
 */
type Job = { name: string; conclusion?: string | null; started_at?: string | null; completed_at?: string | null }
type Run = { outcome: 'failed' | 'green' | 'none'; failedJob: string | null; ref: string; sha: string; runId: string | number; runUrl: string; waiting: number | null; openIssues: number[] }
type Plan =
  | { act: 'none' }
  | { act: 'open'; title: string; body: string }
  | { act: 'comment'; issue: number; body: string }
  | { act: 'close'; issues: number[]; body: string }
const k = kernel as {
  DEPLOY_ISSUE_LABEL: string
  DEPLOY_ISSUE_TITLE: string
  DEPLOY_JOB_MINUTES: { build: number; deploy: number }
  jobFailed: (job: Job) => boolean
  failedJobName: (jobs: Job[]) => string | null
  deployOutcome: (conclusion: string, jobs: Job[]) => 'failed' | 'green' | 'none'
  waitingWords: (waiting: number | null) => string
  deployIssuePlan: (run: Run) => Plan
}
const ROOT = join(__dirname, '..', '..')

const run = (over: Partial<Run> = {}): Run => ({
  outcome: 'failed',
  failedJob: 'build',
  ref: 'main',
  sha: '0123456789abcdef0123456789abcdef01234567',
  runId: 4242,
  runUrl: 'https://github.com/example/app/actions/runs/4242',
  waiting: 3,
  openIssues: [],
  ...over,
})
/** A job that ran for so many minutes and ended as told. */
const job = (name: string, conclusion: string, minutes: number): Job => ({
  name,
  conclusion,
  started_at: '2026-12-02T14:00:00Z',
  completed_at: new Date(Date.parse('2026-12-02T14:00:00Z') + minutes * 60000).toISOString(),
})

describe('jobFailed', () => {
  it('reads a failed job as failed', () => {
    expect(k.jobFailed(job('build', 'failure', 9))).toBe(true)
    expect(k.jobFailed(job('deploy', 'timed_out', 15))).toBe(true)
  })

  it('reads a cancelled job that ran its whole budget as failed: it timed out', () => {
    expect(k.jobFailed(job('build', 'cancelled', 30.1))).toBe(true)
    expect(k.jobFailed(job('build', 'cancelled', 29.6))).toBe(true)
    expect(k.jobFailed(job('deploy', 'cancelled', 15))).toBe(true)
  })

  it('reads a job cancelled sooner, a skipped one and a green one as not failed', () => {
    expect(k.jobFailed(job('build', 'cancelled', 12))).toBe(false)
    expect(k.jobFailed({ name: 'deploy', conclusion: 'skipped' })).toBe(false)
    expect(k.jobFailed(job('build', 'success', 40))).toBe(false)
  })

  it('leaves a cancelled job alone when its times or its budget cannot be read', () => {
    expect(k.jobFailed({ name: 'build', conclusion: 'cancelled', started_at: null, completed_at: null })).toBe(false)
    expect(k.jobFailed(job('a job nobody budgeted', 'cancelled', 300))).toBe(false)
  })
})

describe('failedJobName', () => {
  it('names the first job that failed, or none', () => {
    expect(k.failedJobName([job('build', 'failure', 9), { name: 'deploy', conclusion: 'skipped' }])).toBe('build')
    expect(k.failedJobName([job('build', 'success', 9), job('deploy', 'failure', 1)])).toBe('deploy')
    expect(k.failedJobName([job('build', 'success', 9), job('deploy', 'success', 1)])).toBeNull()
    expect(k.failedJobName([])).toBeNull()
  })
})

describe('deployOutcome', () => {
  it('reads a successful run as green', () => {
    expect(k.deployOutcome('success', [])).toBe('green')
  })

  it('reads a failed run as failed, with or without its jobs', () => {
    expect(k.deployOutcome('failure', [job('build', 'failure', 9)])).toBe('failed')
    expect(k.deployOutcome('failure', [])).toBe('failed')
    expect(k.deployOutcome('timed_out', [])).toBe('failed')
    expect(k.deployOutcome('startup_failure', [])).toBe('failed')
  })

  it('reads a run replaced while it waited, or cancelled by hand, as saying nothing', () => {
    expect(k.deployOutcome('cancelled', [])).toBe('none')
    expect(k.deployOutcome('cancelled', [job('build', 'cancelled', 12), { name: 'deploy', conclusion: 'skipped' }])).toBe('none')
    expect(k.deployOutcome('skipped', [])).toBe('none')
    expect(k.deployOutcome('', [])).toBe('none')
  })

  it('reads a cancelled run whose job ran out of its minutes as failed', () => {
    expect(k.deployOutcome('cancelled', [job('build', 'cancelled', 30), { name: 'deploy', conclusion: 'skipped' }])).toBe('failed')
  })
})

describe('waitingWords', () => {
  it('counts the merges that are not live', () => {
    expect(k.waitingWords(0)).toBe('No merge waits behind it yet.')
    expect(k.waitingWords(1)).toBe('1 merge on `main` is not on the live site.')
    expect(k.waitingWords(29)).toBe('29 merges on `main` are not on the live site.')
  })

  it('says so when the count could not be read', () => {
    expect(k.waitingWords(null)).toBe('How many merges wait could not be read.')
    expect(k.waitingWords(Number.NaN)).toBe('How many merges wait could not be read.')
  })
})

describe('deployIssuePlan', () => {
  it('opens one issue on the first failed run, with the run, the commit, what waits and how to read it', () => {
    const plan = k.deployIssuePlan(run())
    expect(plan.act).toBe('open')
    if (plan.act !== 'open') return
    expect(plan.title).toBe(k.DEPLOY_ISSUE_TITLE)
    expect(plan.body).toContain('The **build** job of [run 4242](https://github.com/example/app/actions/runs/4242) failed on `main`, at commit `0123456789`.')
    expect(plan.body).toContain('3 merges on `main` are not on the live site.')
    expect(plan.body).toContain('gh run view 4242 --log-failed')
    expect(plan.body).toContain('The merge queue is not stopped')
    expect(plan.body).toContain('The next green deploy of `main` closes this issue by itself')
    expect(plan.body).toContain(`gh issue list --label ${k.DEPLOY_ISSUE_LABEL} --state open`)
  })

  it('names the run alone when the job that failed could not be read', () => {
    const plan = k.deployIssuePlan(run({ failedJob: null }))
    expect(plan.act === 'open' && plan.body).toContain('[Run 4242](https://github.com/example/app/actions/runs/4242) failed on `main`, at commit')
  })

  it('names the deploy job when the build passed and the deploy failed', () => {
    const plan = k.deployIssuePlan(run({ failedJob: 'deploy' }))
    expect(plan.act === 'open' && plan.body).toContain('The **deploy** job of')
  })

  it('adds a line to the open issue on a later failed run, and opens no second one', () => {
    const plan = k.deployIssuePlan(run({ openIssues: [77, 91], waiting: 12, runId: 4300, runUrl: 'https://github.com/example/app/actions/runs/4300' }))
    expect(plan).toEqual({
      act: 'comment',
      issue: 77,
      body: 'Still failing. The **build** job of [run 4300](https://github.com/example/app/actions/runs/4300) failed on `main`, at commit `0123456789`. 12 merges on `main` are not on the live site.',
    })
  })

  it('closes every open issue on a green deploy of main', () => {
    const plan = k.deployIssuePlan(run({ outcome: 'green', failedJob: null, openIssues: [77, 91] }))
    expect(plan.act).toBe('close')
    if (plan.act !== 'close') return
    expect(plan.issues).toEqual([77, 91])
    expect(plan.body).toContain('Green again. [Run 4242](https://github.com/example/app/actions/runs/4242) deployed commit `0123456789`')
  })

  it('does nothing on a green deploy with no issue open', () => {
    expect(k.deployIssuePlan(run({ outcome: 'green', failedJob: null }))).toEqual({ act: 'none' })
  })

  it('does nothing on a cancelled or replaced run, whatever is open', () => {
    expect(k.deployIssuePlan(run({ outcome: 'none', failedJob: null, openIssues: [77] }))).toEqual({ act: 'none' })
    expect(k.deployIssuePlan(run({ outcome: 'none', failedJob: null }))).toEqual({ act: 'none' })
  })

  it('opens the issue for a failed run by hand on a branch, and names the branch', () => {
    const plan = k.deployIssuePlan(run({ ref: 'claude/try-a-build' }))
    expect(plan.act === 'open' && plan.body).toContain('failed on the branch `claude/try-a-build`, started by hand, at commit')
  })

  it('never closes the issue from a branch', () => {
    expect(k.deployIssuePlan(run({ ref: 'claude/try-a-build', outcome: 'green', failedJob: null, openIssues: [77] }))).toEqual({ act: 'none' })
  })
})

describe('deploy-issue.yml', () => {
  const tell = readFileSync(join(ROOT, '.github', 'workflows', 'deploy-issue.yml'), 'utf8')
  const deploy = readFileSync(join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8')

  it('starts when a run of the deploy finishes, by the deploy\'s own name', () => {
    const name = /^name: (.+)$/m.exec(deploy)?.[1]
    expect(name).toBeTruthy()
    expect(tell).toContain(`\n  workflow_run:\n    workflows: ["${name}"]\n    types: [completed]\n`)
  })

  it('may write issues and read runs, and nothing more', () => {
    const block = tell.slice(tell.indexOf('\npermissions:\n'), tell.indexOf('\njobs:\n'))
    expect(block.trim().split('\n').slice(1).map((l) => l.trim())).toEqual(['contents: read', 'actions: read', 'issues: write'])
  })

  it('keeps no concurrency group, so a failed run\'s job is never replaced before it speaks', () => {
    expect(tell).not.toMatch(/^concurrency:/m)
  })

  it('hands the script the finished run as env, and the token', () => {
    expect(tell).toContain('run: node scripts/deploy-issue.mjs\n')
    for (const line of [
      'GH_TOKEN: ${{ github.token }}',
      'RUN_ID: ${{ github.event.workflow_run.id }}',
      'RUN_CONCLUSION: ${{ github.event.workflow_run.conclusion }}',
      'RUN_BRANCH: ${{ github.event.workflow_run.head_branch }}',
      'RUN_SHA: ${{ github.event.workflow_run.head_sha }}',
      'RUN_URL: ${{ github.event.workflow_run.html_url }}',
    ]) {
      expect(tell).toContain(`\n          ${line}\n`)
    }
    // A branch's name is free text: it reaches the script as env and never as part of a shell line.
    expect(tell.split('\n').filter((l) => /^\s+run:/.test(l) && l.includes('${{'))).toEqual([])
  })

  it('reads a timed-out job by the minutes deploy.yml gives each job', () => {
    const minutes = (id: string) => {
      const start = deploy.indexOf(`\n  ${id}:\n`)
      const m = /\n {4}timeout-minutes: (\d+)\n/.exec(deploy.slice(start))
      return m ? Number(m[1]) : null
    }
    expect(minutes('build')).toBe(k.DEPLOY_JOB_MINUTES.build)
    expect(minutes('deploy')).toBe(k.DEPLOY_JOB_MINUTES.deploy)
  })
})
